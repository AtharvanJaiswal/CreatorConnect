import { describe, expect, it } from 'vitest';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  ALLOWED_UPLOAD_MIME_TYPES,
  buildProcessedDestinationKeys,
  buildQuarantineObjectKey,
  computeBoundedBackoffDelayMs,
  DIRECT_UPLOAD_UNSUPPORTED_MESSAGE,
  isValidExternalHttpUrl,
  isValidPlainTextBuffer,
  MEDIA_TYPE_MAX_BYTES,
  RAW_IMAGE_MAX_BYTES,
  resolveImageCompressionProfile,
  resolveMediaPurposePolicy,
  resolveMimePolicy,
  sanitizeDocumentStorageFilename,
  validateExternalMediaLink,
  validateImageGeometryForPurpose,
} from './media-policy.js';

describe('media-policy shared strategy & formulas', () => {
  it('allows only images (jpg,png,webp) and documents (pdf,doc,docx,txt) and rejects video/audio', () => {
    const avatarPolicy = resolveMediaPurposePolicy('PROFILE_AVATAR');
    expect(avatarPolicy.allowedMediaTypes).toEqual(['IMAGE']);
    expect(avatarPolicy.maxBytesOverride).toBe(RAW_IMAGE_MAX_BYTES);
    expect(avatarPolicy.processingMode).toBe('ASYNC_WORKER');
    expect(MEDIA_TYPE_MAX_BYTES.IMAGE).toBe(25 * 1024 * 1024);

    const portfolioPolicy = resolveMediaPurposePolicy('PORTFOLIO_IMAGE');
    expect(portfolioPolicy.allowedMediaTypes).toEqual(['IMAGE', 'DOCUMENT']);
    expect(portfolioPolicy.processingMode).toBe('ASYNC_WORKER');
    expect(MEDIA_TYPE_MAX_BYTES.DOCUMENT).toBe(25 * 1024 * 1024);

    expect(ALLOWED_UPLOAD_MIME_TYPES).toEqual([
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ]);
    expect(ALLOWED_UPLOAD_EXTENSIONS).toEqual([
      'jpg',
      'jpeg',
      'png',
      'webp',
      'pdf',
      'doc',
      'docx',
      'txt',
    ]);
    expect(DIRECT_UPLOAD_UNSUPPORTED_MESSAGE).toContain(
      'Only images (JPG, PNG, WebP) and documents',
    );
    expect(resolveMimePolicy('application/pdf')?.mediaType).toBe('DOCUMENT');
    expect(resolveMimePolicy('image/png')?.mediaType).toBe('IMAGE');
    expect(resolveMimePolicy('image/gif')).toBeUndefined();
    expect(resolveMimePolicy('audio/mpeg')).toBeUndefined();
    expect(resolveMimePolicy('video/mp4')).toBeUndefined();
    expect(resolveMimePolicy('video/webm')).toBeUndefined();
    expect(resolveMimePolicy('video/quicktime')).toBeUndefined();
  });

  it('defines declarative compression budgets per purpose and appends .webp on compressed avatars/portfolios', () => {
    expect(resolveImageCompressionProfile('PROFILE_AVATAR')).toMatchObject({
      rawMaxBytes: 25 * 1024 * 1024,
      targetMaxBytes: 1 * 1024 * 1024,
      maxWidth: 1024,
      maxHeight: 1024,
      outputMimeType: 'image/webp',
    });
    expect(resolveImageCompressionProfile('CHAT_ATTACHMENT').targetMaxBytes).toBe(2 * 1024 * 1024);
    expect(resolveImageCompressionProfile('PORTFOLIO_IMAGE').targetMaxBytes).toBe(3 * 1024 * 1024);

    const userId = '018f0000-0000-7000-8000-000000000111';
    const assetId = '018f0000-0000-7000-8000-000000000222';
    expect(
      buildProcessedDestinationKeys({
        assetId,
        userId,
        storageKey: `quarantine/${userId}/avatar/${assetId}.png`,
        mimeType: 'image/webp',
        mediaType: 'IMAGE',
        purpose: 'PROFILE_AVATAR',
        wasCompressed: true,
      }).originalKey,
    ).toBe(`profiles/${userId}/avatar/${assetId}/original.webp`);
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

    expect(validateExternalMediaLink('https://youtu.be/dQw4w9WgXcQ')).toEqual({
      valid: true,
      normalizedUrl: 'https://youtu.be/dQw4w9WgXcQ',
      provider: 'YOUTUBE',
    });
    expect(validateExternalMediaLink('https://drive.google.com/file/d/abc/view')).toMatchObject({
      valid: true,
      provider: 'GOOGLE_DRIVE',
    });
    expect(validateExternalMediaLink('https://vimeo.com/123456')).toMatchObject({
      valid: true,
      provider: 'VIMEO',
    });
    expect(validateExternalMediaLink('https://www.dropbox.com/s/xyz/video.mp4')).toMatchObject({
      valid: true,
      provider: 'DROPBOX',
    });
    expect(validateExternalMediaLink('javascript:alert(1)').valid).toBe(false);
    expect(validateExternalMediaLink('data:text/html,hi').valid).toBe(false);
  });

  it('supports DOC/DOCX/TXT document policies and strict image-only COMMUNITY_MEDIA routing', () => {
    expect(resolveMimePolicy('application/msword')?.canonicalExt).toBe('doc');
    expect(
      resolveMimePolicy('application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        ?.canonicalExt,
    ).toBe('docx');
    expect(resolveMimePolicy('text/plain')?.canonicalExt).toBe('txt');

    expect(
      isValidPlainTextBuffer(Buffer.from('Hello CreatorConnect\r\nTerms & brief.', 'utf8')),
    ).toBe(true);
    expect(isValidPlainTextBuffer(Buffer.from([0x4d, 0x5a, 0x90, 0x00]))).toBe(false);
    expect(isValidPlainTextBuffer(Buffer.alloc(0))).toBe(false);

    const communityPolicy = resolveMediaPurposePolicy('COMMUNITY_MEDIA');
    expect(communityPolicy.allowedMediaTypes).toEqual(['IMAGE']);
    expect(communityPolicy.allowedMimeTypes).toEqual(['image/jpeg', 'image/png', 'image/webp']);
    expect(communityPolicy.maxBytesOverride).toBe(10 * 1024 * 1024);

    const userId = '018f0000-0000-7000-8000-000000000111';
    const assetId = '018f0000-0000-7000-8000-000000000222';
    expect(
      buildQuarantineObjectKey({
        userId,
        assetId,
        purpose: 'COMMUNITY_MEDIA',
        canonicalExt: 'jpg',
        runtimeEnv: 'staging',
      }),
    ).toBe(`quarantine/${userId}/community/${assetId}.jpg`);
    expect(
      buildProcessedDestinationKeys({
        assetId,
        userId,
        storageKey: `quarantine/${userId}/community/${assetId}.jpg`,
        mimeType: 'image/webp',
        mediaType: 'IMAGE',
        purpose: 'COMMUNITY_MEDIA',
        wasCompressed: true,
      }),
    ).toEqual({
      originalKey: `community/${userId}/${assetId}/original.webp`,
      thumbKey: `community/${userId}/${assetId}/thumb.webp`,
      previewKey: `community/${userId}/${assetId}/preview.webp`,
      reencodeRasterImage: true,
    });
  });

  it('enforces PROFILE_BANNER 4:1 geometry bounds, image-only MIME, 8 MiB limit, and profiles/{userId}/banner keys', () => {
    const bannerPolicy = resolveMediaPurposePolicy('PROFILE_BANNER');
    expect(bannerPolicy.allowedMediaTypes).toEqual(['IMAGE']);
    expect(bannerPolicy.allowedMimeTypes).toEqual(['image/jpeg', 'image/png', 'image/webp']);
    expect(bannerPolicy.maxBytesOverride).toBe(8 * 1024 * 1024);
    expect(bannerPolicy.imageGeometry).toMatchObject({
      minWidth: 800,
      minHeight: 200,
      maxWidth: 4096,
      maxHeight: 2048,
      minAspectRatio: 2.0,
      maxAspectRatio: 6.0,
      targetWidth: 1584,
      targetHeight: 396,
      thumbWidth: 792,
      thumbHeight: 198,
    });

    // Valid banner geometries (2.0 <= ratio <= 6.0, 800x200..4096x2048)
    expect(validateImageGeometryForPurpose('PROFILE_BANNER', 1584, 396)).toEqual({ valid: true });
    expect(validateImageGeometryForPurpose('PROFILE_BANNER', 1200, 400)).toEqual({ valid: true });

    // Below minimum dimensions
    expect(validateImageGeometryForPurpose('PROFILE_BANNER', 600, 200).valid).toBe(false);
    expect(validateImageGeometryForPurpose('PROFILE_BANNER', 800, 150).valid).toBe(false);

    // Above maximum dimensions
    expect(validateImageGeometryForPurpose('PROFILE_BANNER', 5000, 1000).valid).toBe(false);

    // Aspect ratio < 2.0 (square) and > 6.0 (extreme ultra-wide strip)
    expect(validateImageGeometryForPurpose('PROFILE_BANNER', 1000, 1000).valid).toBe(false);
    expect(validateImageGeometryForPurpose('PROFILE_BANNER', 2400, 300).valid).toBe(false);

    const userId = '018f0000-0000-7000-8000-000000000111';
    const assetId = '018f0000-0000-7000-8000-000000000222';
    expect(
      buildQuarantineObjectKey({
        userId,
        assetId,
        purpose: 'PROFILE_BANNER',
        canonicalExt: 'webp',
        runtimeEnv: 'staging',
      }),
    ).toBe(`quarantine/${userId}/banner/${assetId}.webp`);

    expect(
      buildProcessedDestinationKeys({
        assetId,
        userId,
        storageKey: `quarantine/${userId}/banner/${assetId}.png`,
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        purpose: 'PROFILE_BANNER',
      }),
    ).toEqual({
      originalKey: `profiles/${userId}/banner/${assetId}/original.png`,
      thumbKey: `profiles/${userId}/banner/${assetId}/thumb.webp`,
      previewKey: `profiles/${userId}/banner/${assetId}/banner.webp`,
      reencodeRasterImage: true,
    });
  });
});
