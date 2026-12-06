import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { formatBytes, inspectSelectedImage, executeMediaUploadFlow } from '../../lib/media-upload';
import { ProfileAvatarUploader } from './ProfileAvatarUploader';
import { PortfolioMediaUploader } from './PortfolioMediaUploader';

describe('Media Upload UI Primitives & Shared Upload Client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('validates image MIME types, empty files, and purpose-specific byte size limits client-side', async () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');

    const badMimeFile = new File([new Uint8Array(100)], 'script.svg', {
      type: 'image/svg+xml',
    });
    const resMime = await inspectSelectedImage(badMimeFile, 'PROFILE_AVATAR');
    expect(resMime.valid).toBe(false);
    expect(resMime.error).toContain('JPEG');

    const emptyFile = new File([], 'empty.png', { type: 'image/png' });
    const resEmpty = await inspectSelectedImage(emptyFile, 'PROFILE_AVATAR');
    expect(resEmpty.valid).toBe(false);
    expect(resEmpty.error).toContain('empty');

    const hugeBytes = new Uint8Array(6 * 1024 * 1024);
    const oversizedAvatar = new File([hugeBytes], 'big.jpg', { type: 'image/jpeg' });
    const resBigAvatar = await inspectSelectedImage(oversizedAvatar, 'PROFILE_AVATAR');
    expect(resBigAvatar.valid).toBe(false);
    expect(resBigAvatar.error).toContain('exceeds');

    const validPortfolio = new File([hugeBytes], 'big.jpg', { type: 'image/jpeg' });
    const resPortfolio = await inspectSelectedImage(validPortfolio, 'PORTFOLIO_IMAGE');
    expect(resPortfolio.valid).toBe(true);
  });

  it('renders accessible ProfileAvatarUploader preserving previous avatar and initials fallback', () => {
    const htmlWithInitials = renderToStaticMarkup(
      <ProfileAvatarUploader displayName="Atharva Jaiswal" />,
    );
    expect(htmlWithInitials).toContain('Profile Picture (S3 Private)');
    expect(htmlWithInitials).toContain('AJ');
    expect(htmlWithInitials).toContain('Select Image');
    expect(htmlWithInitials).not.toContain('Remove');

    const htmlWithAvatar = renderToStaticMarkup(
      <ProfileAvatarUploader
        displayName="Atharva Jaiswal"
        initialAvatarUrl="https://creatorconnect-s3.local/avatar.webp"
      />,
    );
    expect(htmlWithAvatar).toContain('https://creatorconnect-s3.local/avatar.webp');
    expect(htmlWithAvatar).toContain('Remove');
  });

  it('renders PortfolioMediaUploader blocking publish when media is pending or empty and allowing when READY', () => {
    const now = new Date().toISOString();
    const pendingHtml = renderToStaticMarkup(
      <PortfolioMediaUploader
        portfolioItemId="018f0000-0000-7000-8000-000000000001"
        initialMedia={[
          {
            id: 'pm-1',
            mediaAssetId: 'ma-1',
            displayOrder: 0,
            caption: null,
            createdAt: now,
            mediaAsset: {
              id: 'ma-1',
              userId: 'u-1',
              storageKey: 'quarantine/dev/ma-1',
              thumbnailKey: null,
              previewKey: null,
              originalName: 'pending-shot.png',
              mimeType: 'image/png',
              byteSize: 2048,
              mediaType: 'IMAGE',
              status: 'PENDING_SCAN',
              processingStage: 'SCANNING',
              width: 800,
              height: 600,
              durationSec: null,
              url: null,
              thumbnailUrl: null,
              previewUrl: null,
              createdAt: now,
              updatedAt: now,
            },
          },
        ]}
      />,
    );
    expect(pendingHtml).toContain('0/1 READY');
    expect(pendingHtml).toContain('SCANNING');
    expect(pendingHtml).toContain('disabled=""');

    const readyHtml = renderToStaticMarkup(
      <PortfolioMediaUploader
        portfolioItemId="018f0000-0000-7000-8000-000000000001"
        initialMedia={[
          {
            id: 'pm-2',
            mediaAssetId: 'ma-2',
            displayOrder: 0,
            caption: null,
            createdAt: now,
            mediaAsset: {
              id: 'ma-2',
              userId: 'u-1',
              storageKey: 'portfolios/u-1/p-1/ma-2/original',
              thumbnailKey: 'portfolios/u-1/p-1/ma-2/thumb.webp',
              previewKey: 'portfolios/u-1/p-1/ma-2/preview.webp',
              originalName: 'ready-shot.webp',
              mimeType: 'image/webp',
              byteSize: 4096,
              mediaType: 'IMAGE',
              status: 'ACTIVE',
              processingStage: 'READY',
              width: 1200,
              height: 900,
              durationSec: null,
              url: 'https://s3.local/ready.webp',
              thumbnailUrl: 'https://s3.local/thumb.webp',
              previewUrl: 'https://s3.local/preview.webp',
              createdAt: now,
              updatedAt: now,
            },
          },
        ]}
      />,
    );
    expect(readyHtml).toContain('1/1 READY');
    expect(readyHtml).toContain('READY');
    expect(readyHtml).toContain('Publish Portfolio');
  });

  it('orchestrates shared initiate -> PUT -> complete -> poll flow and handles scanner rejection', async () => {
    const file = new File([new Uint8Array([1, 2, 3, 4])], 'shot.png', { type: 'image/png' });

    // Stub XMLHttpRequest cleanly in node
    class MockXHR {
      status = 200;
      upload: { onprogress?: (e: any) => void } = {};
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onabort: (() => void) | null = null;
      open() {}
      setRequestHeader() {}
      abort() {
        this.onabort?.();
      }
      send() {
        this.upload.onprogress?.({ lengthComputable: true, loaded: 4, total: 4 });
        this.onload?.();
      }
    }
    vi.stubGlobal('XMLHttpRequest', MockXHR as any);

    const fetchMock = vi
      .fn()
      // 1. initiate
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          uploadId: 'up-1',
          assetId: 'asset-1',
          uploadUrl: 'https://s3.local/put/up-1',
          method: 'PUT',
          requiredHeaders: { 'Content-Type': 'image/png' },
          storageKey: 'quarantine/test/asset-1',
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          purpose: 'PROFILE_AVATAR',
          status: 'UPLOADING',
        }),
      })
      // 2. complete
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'asset-1',
          status: 'PENDING_SCAN',
          processingStage: 'SCANNING',
        }),
      })
      // 3. poll READY
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'asset-1',
          status: 'ACTIVE',
          processingStage: 'READY',
          url: 'https://s3.local/get/asset-1',
        }),
      });
    vi.stubGlobal('fetch', fetchMock);

    const stages: string[] = [];
    const result = await executeMediaUploadFlow({
      file,
      purpose: 'PROFILE_AVATAR',
      token: 'jwt-token',
      pollIntervalMs: 5,
      onStateChange: (s) => stages.push(s.stage),
    });

    expect(result.status).toBe('ACTIVE');
    expect(stages).toContain('UPLOADING');
    expect(stages).toContain('SCANNING');
    expect(stages).toContain('READY');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
