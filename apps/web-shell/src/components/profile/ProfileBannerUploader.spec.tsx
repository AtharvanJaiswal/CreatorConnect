import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  BANNER_TARGET_HEIGHT,
  BANNER_TARGET_WIDTH,
  computeBannerCropRect,
  cropImageToBannerBlob,
  validateBannerSourceFile,
} from '../../lib/banner-crop';
import { ProfileBannerUploader } from './ProfileBannerUploader';

describe('ProfileBannerUploader & cropImageToBannerBlob', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('rejects non-image MIME types and oversized banner files cleanly', () => {
    const videoRes = validateBannerSourceFile({
      name: 'reel.mp4',
      type: 'video/mp4',
      size: 1024 * 1024,
    });
    expect(videoRes.valid).toBe(false);
    expect(videoRes.error).toContain('JPEG');

    const pdfRes = validateBannerSourceFile({
      name: 'deck.pdf',
      type: 'application/pdf',
      size: 512 * 1024,
    });
    expect(pdfRes.valid).toBe(false);

    const oversized = validateBannerSourceFile({
      name: 'huge.png',
      type: 'image/png',
      size: 9 * 1024 * 1024,
    });
    expect(oversized.valid).toBe(false);
    expect(oversized.error).toContain('8 MB');

    const valid = validateBannerSourceFile({
      name: 'cover.webp',
      type: 'image/webp',
      size: 500 * 1024,
    });
    expect(valid.valid).toBe(true);
  });

  it('computes 4:1 crop rectangles cleanly for tall and ultra-wide source dimensions', () => {
    const from16by9 = computeBannerCropRect(1600, 900, 50, 50);
    expect(from16by9.sw).toBe(1600);
    expect(from16by9.sh).toBe(400);
    expect(from16by9.sy).toBe(250);

    const fromUltraWide = computeBannerCropRect(4000, 500, 50, 50);
    expect(fromUltraWide.sw).toBe(2000);
    expect(fromUltraWide.sh).toBe(500);
    expect(fromUltraWide.sx).toBe(1000);
  });

  it('crops valid raster image onto a 1584x396 canvas and rejects invalid files', async () => {
    const badFile = new File(['bad'], 'clip.mp4', { type: 'video/mp4' });
    await expect(cropImageToBannerBlob(badFile)).rejects.toThrow(/JPEG|Unsupported/i);

    const mockCtx = {
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => mockCtx),
      toBlob: vi.fn((cb: (blob: Blob | null) => void, mime: string) => {
        cb(new Blob(['webp-bytes'], { type: mime }));
      }),
    };

    vi.stubGlobal('document', {
      createElement: vi.fn(() => mockCanvas),
    });
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({
        width: 2000,
        height: 1000,
        close: vi.fn(),
      })),
    );

    const goodFile = new File(['img'], 'cover.jpg', { type: 'image/jpeg' });
    const cropped = await cropImageToBannerBlob(goodFile);
    expect(mockCanvas.width).toBe(BANNER_TARGET_WIDTH);
    expect(mockCanvas.height).toBe(BANNER_TARGET_HEIGHT);
    expect(cropped.name).toContain('1584x396');
    expect(cropped.type).toBe('image/webp');
  });

  it('renders 4:1 preview container and reset/upload controls cleanly', () => {
    const html = renderToStaticMarkup(
      React.createElement(ProfileBannerUploader, {
        initialBannerUrl: 'https://cdn.example.com/banner.webp',
      }),
    );

    expect(html).toContain('aspect-[4/1]');
    expect(html).toContain('1584×396');
    expect(html).toContain('Change Banner');
    expect(html).toContain('Reset Default');
    expect(html).toContain('src="https://cdn.example.com/banner.webp"');

    const unsafeHtml = renderToStaticMarkup(
      React.createElement(ProfileBannerUploader, {
        initialBannerUrl: 'javascript:alert(1)',
      }),
    );
    expect(unsafeHtml).not.toContain('javascript:');
    expect(unsafeHtml).not.toContain('<img');
  });
});
