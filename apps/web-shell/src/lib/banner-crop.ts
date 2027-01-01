export const BANNER_TARGET_WIDTH = 1584;
export const BANNER_TARGET_HEIGHT = 396;
export const BANNER_ASPECT_RATIO = BANNER_TARGET_WIDTH / BANNER_TARGET_HEIGHT; // 4:1
export const BANNER_MAX_BYTES = 8 * 1024 * 1024; // 8 MiB
export const BANNER_ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface BannerCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface BannerValidationResult {
  valid: boolean;
  mimeType: string;
  error: string | null;
}

/**
 * Validates that a selected profile banner file is strictly an allowed raster image
 * (JPEG, PNG, or WebP) and within the 8 MiB backend cap.
 */
export function validateBannerSourceFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
): BannerValidationResult {
  const rawMime = (file.type || '').trim().toLowerCase();
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;

  if (
    !BANNER_ALLOWED_MIME_TYPES.includes(
      normalizedMime as (typeof BANNER_ALLOWED_MIME_TYPES)[number],
    )
  ) {
    return {
      valid: false,
      mimeType: normalizedMime,
      error:
        'Only JPEG (.jpg/.jpeg), PNG (.png), and WebP (.webp) images are supported for banners.',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      mimeType: normalizedMime,
      error: 'Selected image file is empty.',
    };
  }

  if (file.size > BANNER_MAX_BYTES) {
    return {
      valid: false,
      mimeType: normalizedMime,
      error: 'Banner image must be 8 MB or smaller before cropping.',
    };
  }

  return { valid: true, mimeType: normalizedMime, error: null };
}

/**
 * Computes a lossless-aspect 4:1 cover crop rectangle from any source dimensions.
 * Supports optional focal offset (0..100, default 50 = centered).
 */
export function computeBannerCropRect(
  sourceWidth: number,
  sourceHeight: number,
  focalYPercent = 50,
  focalXPercent = 50,
): BannerCropRect {
  const swOrig = Math.max(1, Math.round(sourceWidth));
  const shOrig = Math.max(1, Math.round(sourceHeight));
  const clampedX = Math.max(0, Math.min(100, focalXPercent)) / 100;
  const clampedY = Math.max(0, Math.min(100, focalYPercent)) / 100;

  const sourceRatio = swOrig / shOrig;
  if (Math.abs(sourceRatio - BANNER_ASPECT_RATIO) < 0.001) {
    return { sx: 0, sy: 0, sw: swOrig, sh: shOrig };
  }

  if (sourceRatio > BANNER_ASPECT_RATIO) {
    // Source is wider than 4:1 -> crop horizontally
    const sw = Math.max(1, Math.round(shOrig * BANNER_ASPECT_RATIO));
    const maxOffset = Math.max(0, swOrig - sw);
    return {
      sx: Math.round(maxOffset * clampedX),
      sy: 0,
      sw,
      sh: shOrig,
    };
  }

  // Source is taller than 4:1 -> crop vertically
  const sh = Math.max(1, Math.round(swOrig / BANNER_ASPECT_RATIO));
  const maxOffset = Math.max(0, shOrig - sh);
  return {
    sx: 0,
    sy: Math.round(maxOffset * clampedY),
    sw: swOrig,
    sh,
  };
}

async function decodeImageDimensions(file: File): Promise<{
  width: number;
  height: number;
  drawToContext: (
    ctx: CanvasRenderingContext2D,
    rect: BannerCropRect,
    dw: number,
    dh: number,
  ) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      drawToContext: (ctx, rect, dw, dh) => {
        ctx.drawImage(bitmap, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, dw, dh);
      },
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new window.Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode banner image.'));
    el.src = objectUrl;
  });
  return {
    width: img.naturalWidth,
    height: img.naturalHeight,
    drawToContext: (ctx, rect, dw, dh) => {
      ctx.drawImage(img, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, dw, dh);
    },
    cleanup: () => URL.revokeObjectURL(objectUrl),
  };
}

/**
 * Crops any valid JPEG/PNG/WebP image client-side into an exact 1584x396 (4:1)
 * WebP (or JPEG fallback) File via HTML5 Canvas without third-party dependencies.
 */
export async function cropImageToBannerBlob(
  file: File,
  options: {
    focalYPercent?: number | undefined;
    focalXPercent?: number | undefined;
    targetWidth?: number | undefined;
    targetHeight?: number | undefined;
    outputMimeType?: 'image/webp' | 'image/jpeg' | undefined;
    quality?: number | undefined;
  } = {},
): Promise<File> {
  const check = validateBannerSourceFile(file);
  if (!check.valid) {
    throw new Error(check.error || 'Unsupported banner image file.');
  }

  if (typeof document === 'undefined') {
    throw new Error('Banner cropping requires a browser canvas environment.');
  }

  const targetWidth = options.targetWidth ?? BANNER_TARGET_WIDTH;
  const targetHeight = options.targetHeight ?? BANNER_TARGET_HEIGHT;
  const outputMimeType = options.outputMimeType ?? 'image/webp';
  const quality = options.quality ?? 0.9;

  const decoded = await decodeImageDimensions(file);
  try {
    const rect = computeBannerCropRect(
      decoded.width,
      decoded.height,
      options.focalYPercent ?? 50,
      options.focalXPercent ?? 50,
    );

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    ctx.fillStyle = '#FAF6EF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    decoded.drawToContext(ctx, rect, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), outputMimeType, quality);
    });

    const finalBlob =
      blob ||
      (await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), 'image/jpeg', quality);
      }));

    if (!finalBlob) {
      throw new Error('Failed to encode cropped banner image.');
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'profile-banner';
    const ext = finalBlob.type === 'image/jpeg' ? 'jpg' : 'webp';
    return new File([finalBlob], `${baseName}-1584x396.${ext}`, {
      type: finalBlob.type || outputMimeType,
    });
  } finally {
    decoded.cleanup();
  }
}
