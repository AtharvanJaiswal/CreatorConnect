import { describe, expect, it } from 'vitest';
import {
  buildProcessedDestinationKeys,
  buildQuarantineObjectKey,
  computeBoundedBackoffDelayMs,
  isValidExternalHttpUrl,
  MEDIA_TYPE_MAX_BYTES,
  resolveMediaPurposePolicy,
  resolveMimePolicy,
  sanitizeDocumentStorageFilename,
} from './media-policy.js';

describe('media-policy shared strategy & formulas', () => {
  it('allows all portfolio media types for PORTFOLIO_IMAGE while keeping PROFILE_AVATAR image-only', () => {
    const avatarPolicy = resolveMediaPurposePolicy('PROFILE_AVATAR');
    expect(avatarPolicy.allowedMediaTypes).toEqual(['IMAGE']);
    expect(avatarPolicy.maxBytesOverride).toBe(5 * 1024 * 1024);
    expect(avatarPolicy.processingMode).toBe('SYNC_API_PROMOTE');

    const portfolioPolicy = resolveMediaPurposePolicy('PORTFOLIO_IMAGE');
    expect(portfolioPolicy.allowedMediaTypes).toEqual(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT']);
    expect(portfolioPolicy.processingMode).toBe('ASYNC_WORKER');
    expect(MEDIA_TYPE_MAX_BYTES.DOCUMENT).toBe(25 * 1024 * 1024);
    expect(resolveMimePolicy('application/pdf')?.mediaType).toBe('DOCUMENT');
  });

  it('builds isolated quarantine and destination keys for portfolio images and PDF documents', () => {
    const userId = '018f0000-0000-7000-8000-000000000111';
    const assetId = '018f0000-0000-7000-8000-000000000222';

    expect(
      buildQuarantineObjectKey({
        userId,
        assetId,
        purpose: 'PORTFOLIO_IMAGE',
        canonicalExt: 'pdf',
        runtimeEnv: 'staging',
      }),
    ).toBe(`quarantine/${userId}/portfolio/${assetId}.pdf`);

    const pdfPlan = buildProcessedDestinationKeys({
      assetId,
      userId,
      storageKey: `quarantine/${userId}/portfolio/${assetId}.pdf`,
      mimeType: 'application/pdf',
      mediaType: 'DOCUMENT',
      purpose: 'PORTFOLIO_IMAGE',
      originalName: 'Brand Pitch Deck (2026).pdf',
    });
    expect(pdfPlan).toEqual({
      originalKey: `portfolios/${userId}/library/${assetId}/Brand_Pitch_Deck_2026.pdf`,
      thumbKey: null,
      previewKey: null,
      reencodeRasterImage: false,
    });

    const imgPlan = buildProcessedDestinationKeys({
      assetId,
      userId,
      storageKey: `quarantine/${userId}/portfolio/${assetId}.png`,
      mimeType: 'image/png',
      mediaType: 'IMAGE',
      purpose: 'PORTFOLIO_IMAGE',
      targetEntityId: 'item-123',
    });
    expect(imgPlan).toEqual({
      originalKey: `portfolios/${userId}/item-123/${assetId}/original`,
      thumbKey: `portfolios/${userId}/item-123/${assetId}/thumb.webp`,
      previewKey: `portfolios/${userId}/item-123/${assetId}/preview.webp`,
      reencodeRasterImage: true,
    });

    expect(sanitizeDocumentStorageFilename('../../evil/deck.pdf', 'pdf')).toBe('deck.pdf');
  });

  it('computes bounded exponential backoff with jitter: min(base * 2^(n-1) + jitter, maxDelay)', () => {
    expect(
      computeBoundedBackoffDelayMs(1, { baseDelayMs: 200, maxDelayMs: 1000, randomFn: () => 0.5 }),
    ).toBe(300);
    expect(
      computeBoundedBackoffDelayMs(2, { baseDelayMs: 200, maxDelayMs: 1000, randomFn: () => 0.5 }),
    ).toBe(500);
    expect(
      computeBoundedBackoffDelayMs(5, { baseDelayMs: 200, maxDelayMs: 1000, randomFn: () => 1 }),
    ).toBe(1000);
  });

  it('validates external HTTP/HTTPS URLs safely and rejects dangerous schemes', () => {
    expect(isValidExternalHttpUrl('https://drive.google.com/file/d/123', { allowHttp: true })).toBe(
      true,
    );
    expect(isValidExternalHttpUrl('http://portfolio.example.com/work', { allowHttp: true })).toBe(
      true,
    );
    expect(isValidExternalHttpUrl('http://portfolio.example.com/work', { allowHttp: false })).toBe(
      false,
    );
    expect(isValidExternalHttpUrl('blob:http://localhost:8081/abc', { allowHttp: true })).toBe(
      false,
    );
    expect(isValidExternalHttpUrl('javascript:alert(1)', { allowHttp: true })).toBe(false);
    expect(isValidExternalHttpUrl('data:text/html,<script>', { allowHttp: true })).toBe(false);
    expect(isValidExternalHttpUrl('file:///etc/passwd', { allowHttp: true })).toBe(false);
    expect(isValidExternalHttpUrl('https://user:pass@example.com', { allowHttp: true })).toBe(
      false,
    );
  });
});
