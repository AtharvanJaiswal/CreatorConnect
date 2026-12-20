import crypto from 'node:crypto';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { compressImageToBudget, ImageCompressionService } from './image-compression.service.js';

async function createHighEntropyPng(
  width: number,
  height: number,
  channels: 3 | 4 = 3,
): Promise<Buffer> {
  const raw = crypto.randomBytes(width * height * channels);
  return sharp(raw, {
    raw: { width, height, channels },
  })
    .png({ compressionLevel: 0 })
    .toBuffer();
}

describe('ImageCompressionService (Adaptive Budget Compression & Safety)', () => {
  it('performs early exit for small within-bounds images while stripping EXIF/GPS metadata', async () => {
    const jpegWithExif = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 240, g: 180, b: 40 } },
    })
      .withMetadata({ exif: { IFD0: { Make: 'TestCam', Copyright: 'CreatorPII' } } })
      .jpeg({ quality: 90 })
      .toBuffer();

    const result = await compressImageToBudget(jpegWithExif, {
      mimeType: 'image/jpeg',
      purpose: 'PROFILE_AVATAR',
    });

    expect(result.wasCompressed).toBe(false);
    expect(result.mimeType).toBe('image/jpeg');
    expect(result.width).toBe(320);
    expect(result.height).toBe(240);
    expect(result.byteSize).toBeLessThanOrEqual(1 * 1024 * 1024);

    const meta = await sharp(result.buffer).metadata();
    expect(meta.exif).toBeUndefined();
  }, 15000);

  it('compresses oversized PROFILE_AVATAR (> 1 MiB) and resizes > 1024px to image/webp <= 1 MiB', async () => {
    // 1400x1050 high-entropy PNG (~4+ MiB) simulating an oversized smartphone avatar
    const hugePng = await createHighEntropyPng(1400, 1050, 3);
    expect(hugePng.length).toBeGreaterThan(1 * 1024 * 1024);

    const result = await compressImageToBudget(hugePng, {
      mimeType: 'image/png',
      purpose: 'PROFILE_AVATAR',
    });

    expect(result.wasCompressed).toBe(true);
    expect(result.mimeType).toBe('image/webp');
    expect(result.originalByteSize).toBe(hugePng.length);
    expect(result.byteSize).toBeLessThanOrEqual(1 * 1024 * 1024);
    expect(result.width).toBeLessThanOrEqual(1024);
    expect(result.height).toBeLessThanOrEqual(1024);

    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
  }, 15000);

  it('preserves alpha channel transparency when compressing oversized PNGs with alpha', async () => {
    const hugeRgbaPng = await createHighEntropyPng(1200, 900, 4);
    expect(hugeRgbaPng.length).toBeGreaterThan(1 * 1024 * 1024);

    const result = await compressImageToBudget(hugeRgbaPng, {
      mimeType: 'image/png',
      purpose: 'PROFILE_AVATAR',
    });

    expect(result.wasCompressed).toBe(true);
    expect(result.mimeType).toBe('image/webp');
    expect(result.byteSize).toBeLessThanOrEqual(1 * 1024 * 1024);

    const meta = await sharp(result.buffer).metadata();
    expect(meta.hasAlpha).toBe(true);
  }, 15000);

  it('triggers proportional 0.8x downscale fallback when minQuality still exceeds tight budget', async () => {
    const noisyPng = await createHighEntropyPng(800, 800, 3);

    const result = await compressImageToBudget(noisyPng, {
      mimeType: 'image/png',
      purpose: 'CHAT_ATTACHMENT',
      profile: {
        purpose: 'CHAT_ATTACHMENT',
        rawMaxBytes: 25 * 1024 * 1024,
        targetMaxBytes: 80 * 1024, // Very tight 80 KiB target forces downscale passes
        maxWidth: 800,
        maxHeight: 800,
        outputFormat: 'webp',
        outputMimeType: 'image/webp',
        outputExt: 'webp',
        minQuality: 50,
        maxQuality: 88,
      },
    });

    expect(result.wasCompressed).toBe(true);
    expect(result.mimeType).toBe('image/webp');
    expect(result.byteSize).toBeLessThanOrEqual(80 * 1024);
    expect(result.width).toBeLessThan(800);
  });

  it('rejects empty buffers, corrupt payloads, > rawMaxBytes, and decompression bombs', async () => {
    await expect(
      compressImageToBudget(Buffer.alloc(0), { mimeType: 'image/png', purpose: 'PROFILE_AVATAR' }),
    ).rejects.toThrow(/empty/i);

    await expect(
      compressImageToBudget(Buffer.from('not-an-image'), {
        mimeType: 'image/png',
        purpose: 'PROFILE_AVATAR',
      }),
    ).rejects.toThrow();

    await expect(
      compressImageToBudget(Buffer.alloc(2048, 0xff), {
        mimeType: 'image/png',
        profile: {
          purpose: 'PROFILE_AVATAR',
          rawMaxBytes: 1024,
          targetMaxBytes: 512,
          maxWidth: 1024,
          maxHeight: 1024,
          outputFormat: 'webp',
          outputMimeType: 'image/webp',
          outputExt: 'webp',
          minQuality: 50,
          maxQuality: 88,
        },
      }),
    ).rejects.toThrow(/exceeds maximum ceiling/i);

    // Decompression bomb guard via tight limitInputPixels
    const bombPng = await sharp({
      create: { width: 500, height: 500, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .png()
      .toBuffer();

    const strictService = new ImageCompressionService(10_000); // max 10,000 pixels vs 250,000 px input
    await expect(
      strictService.compressToBudget(bombPng, { mimeType: 'image/png', purpose: 'GENERAL' }),
    ).rejects.toThrow(/pixel limit/i);
  });
});
