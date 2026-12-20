import sharp from 'sharp';
import {
  resolveImageCompressionProfile,
  type ImageCompressionProfile,
  type PolicyUploadPurpose,
} from '@creatorconnect/utils';

export const DEFAULT_LIMIT_INPUT_PIXELS = 40_000_000;
const MAX_QUALITY_SEARCH_ITERATIONS = 6;
const MAX_DOWNSCALE_PASSES = 4;
const DOWNSCALE_FACTOR = 0.8;
const MIN_DIMENSION_PX = 64;

export interface ImageCompressionInput {
  mimeType: string;
  purpose?: PolicyUploadPurpose | undefined;
  profile?: ImageCompressionProfile | undefined;
}

export interface CompressedImageResult {
  buffer: Buffer;
  mimeType: string;
  width: number | null;
  height: number | null;
  byteSize: number;
  originalByteSize: number;
  wasCompressed: boolean;
  qualityUsed: number | null;
}

interface OrientedRawImage {
  data: Buffer;
  width: number;
  height: number;
  channels: 1 | 2 | 3 | 4;
}

/**
 * Pure, dependency-free image compression utility enforcing:
 * - EXIF/GPS/XMP metadata stripping & auto-orientation via sharp.rotate()
 * - Aspect-ratio preserving bounding-box resize (withoutEnlargement: true)
 * - Early exit when source image is already in an allowed format, within dimensions,
 *   and <= targetMaxBytes (sanitized without lossy WebP transcode)
 * - Single-decode oriented raw buffer + binary search over quality [minQuality, maxQuality] to image/webp
 * - Proportional 0.8x dimensional downscale fallback if minQuality still exceeds targetMaxBytes
 */
export class ImageCompressionService {
  constructor(private readonly limitInputPixels = DEFAULT_LIMIT_INPUT_PIXELS) {}

  public async compressToBudget(
    buffer: Buffer,
    options: ImageCompressionInput,
  ): Promise<CompressedImageResult> {
    const profile = options.profile ?? resolveImageCompressionProfile(options.purpose);
    const originalByteSize = buffer.length;

    if (originalByteSize <= 0) {
      throw new Error('Cannot process empty image buffer.');
    }
    if (originalByteSize > profile.rawMaxBytes) {
      throw new Error(
        `Raw image (${originalByteSize} bytes) exceeds maximum ceiling (${profile.rawMaxBytes} bytes).`,
      );
    }

    // 1. Inspect metadata quickly without decoding/re-encoding the full raster yet
    const metadata = await sharp(buffer, { limitInputPixels: this.limitInputPixels }).metadata();
    const rawW = metadata.width ?? null;
    const rawH = metadata.height ?? null;

    if (!rawW || !rawH) {
      throw new Error('Unable to determine valid image dimensions.');
    }

    // EXIF orientations 5..8 rotate 90/270 degrees and swap visual width and height
    const swapsAxes = (metadata.orientation ?? 1) >= 5;
    const srcWidth = swapsAxes ? rawH : rawW;
    const srcHeight = swapsAxes ? rawW : rawH;

    const ratio = Math.min(1, profile.maxWidth / srcWidth, profile.maxHeight / srcHeight);
    const targetWidth = Math.max(1, Math.floor(srcWidth * ratio));
    const targetHeight = Math.max(1, Math.floor(srcHeight * ratio));
    const needsResize = ratio < 1;

    // 2. Early exit: already within dimension bounds & target byte budget -> sanitize in original format
    const normalizedMime = options.mimeType.trim().toLowerCase();
    if (!needsResize && originalByteSize <= profile.targetMaxBytes) {
      const sanitized = await this.encodeSanitizedOriginal(
        buffer,
        normalizedMime,
        profile.maxQuality,
      );
      if (sanitized.buffer.length <= profile.targetMaxBytes) {
        return {
          buffer: sanitized.buffer,
          mimeType: normalizedMime,
          width: sanitized.width ?? srcWidth,
          height: sanitized.height ?? srcHeight,
          byteSize: sanitized.buffer.length,
          originalByteSize,
          wasCompressed: false,
          qualityUsed: null,
        };
      }
    }

    // 3. Decode + orient + bounding-box resize ONCE before binary-searching WebP quality
    const preScaled = await sharp(buffer, { limitInputPixels: this.limitInputPixels })
      .rotate()
      .resize(targetWidth, targetHeight, { fit: 'inside', withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const baseRaw: OrientedRawImage = {
      data: preScaled.data,
      width: preScaled.info.width,
      height: preScaled.info.height,
      channels: preScaled.info.channels as 1 | 2 | 3 | 4,
    };

    const webpAttempt = await this.binarySearchWebpQuality(baseRaw, profile);
    if (webpAttempt) {
      return {
        buffer: webpAttempt.buffer,
        mimeType: profile.outputMimeType,
        width: webpAttempt.width,
        height: webpAttempt.height,
        byteSize: webpAttempt.buffer.length,
        originalByteSize,
        wasCompressed: true,
        qualityUsed: webpAttempt.quality,
      };
    }

    // 4. Proportional 0.8x dimensional downscale fallback if minQuality still exceeded targetMaxBytes
    let curWidth = baseRaw.width;
    let curHeight = baseRaw.height;
    for (let pass = 1; pass <= MAX_DOWNSCALE_PASSES; pass++) {
      curWidth = Math.max(MIN_DIMENSION_PX, Math.floor(curWidth * DOWNSCALE_FACTOR));
      curHeight = Math.max(MIN_DIMENSION_PX, Math.floor(curHeight * DOWNSCALE_FACTOR));

      const fallback = await this.encodeWebpFromRaw(
        baseRaw,
        curWidth,
        curHeight,
        profile.minQuality,
      );
      if (fallback.buffer.length <= profile.targetMaxBytes) {
        return {
          buffer: fallback.buffer,
          mimeType: profile.outputMimeType,
          width: fallback.width,
          height: fallback.height,
          byteSize: fallback.buffer.length,
          originalByteSize,
          wasCompressed: true,
          qualityUsed: profile.minQuality,
        };
      }

      if (curWidth <= MIN_DIMENSION_PX && curHeight <= MIN_DIMENSION_PX) {
        break;
      }
    }

    throw new Error(
      `Unable to compress image within ${profile.targetMaxBytes} byte budget for purpose ${profile.purpose}.`,
    );
  }

  private async encodeSanitizedOriginal(
    buffer: Buffer,
    normalizedMime: string,
    maxQuality: number,
  ): Promise<{ buffer: Buffer; width: number | null; height: number | null }> {
    const pipeline = sharp(buffer, { limitInputPixels: this.limitInputPixels }).rotate();
    let res: { data: Buffer; info: { width?: number; height?: number } };

    if (normalizedMime === 'image/jpeg') {
      res = await pipeline
        .jpeg({ quality: maxQuality, mozjpeg: true })
        .toBuffer({ resolveWithObject: true });
    } else if (normalizedMime === 'image/png') {
      res = await pipeline.png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true });
    } else if (normalizedMime === 'image/webp') {
      res = await pipeline
        .webp({ quality: maxQuality, alphaQuality: 90 })
        .toBuffer({ resolveWithObject: true });
    } else {
      res = await pipeline.toBuffer({ resolveWithObject: true });
    }

    return {
      buffer: res.data,
      width: res.info.width ?? null,
      height: res.info.height ?? null,
    };
  }

  private async binarySearchWebpQuality(
    baseRaw: OrientedRawImage,
    profile: ImageCompressionProfile,
  ): Promise<{ buffer: Buffer; width: number; height: number; quality: number } | null> {
    let low = profile.minQuality;
    let high = profile.maxQuality;
    let best: { buffer: Buffer; width: number; height: number; quality: number } | null = null;

    for (let iter = 0; iter < MAX_QUALITY_SEARCH_ITERATIONS && low <= high; iter++) {
      const mid = Math.floor((low + high) / 2);
      const encoded = await this.encodeWebpFromRaw(baseRaw, baseRaw.width, baseRaw.height, mid);

      if (encoded.buffer.length <= profile.targetMaxBytes) {
        best = {
          buffer: encoded.buffer,
          width: encoded.width,
          height: encoded.height,
          quality: mid,
        };
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return best;
  }

  private async encodeWebpFromRaw(
    baseRaw: OrientedRawImage,
    width: number,
    height: number,
    quality: number,
  ): Promise<{ buffer: Buffer; width: number; height: number }> {
    let pipeline = sharp(baseRaw.data, {
      raw: {
        width: baseRaw.width,
        height: baseRaw.height,
        channels: baseRaw.channels,
      },
      limitInputPixels: this.limitInputPixels,
    });

    if (width !== baseRaw.width || height !== baseRaw.height) {
      pipeline = pipeline.resize(width, height, { fit: 'inside', withoutEnlargement: true });
    }

    const res = await pipeline
      .webp({ quality, alphaQuality: 90, effort: 3 })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: res.data,
      width: res.info.width ?? width,
      height: res.info.height ?? height,
    };
  }
}

export async function compressImageToBudget(
  buffer: Buffer,
  options: ImageCompressionInput,
): Promise<CompressedImageResult> {
  return new ImageCompressionService().compressToBudget(buffer, options);
}
