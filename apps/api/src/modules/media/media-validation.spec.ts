import { describe, expect, it } from 'vitest';
import { DIRECT_UPLOAD_UNSUPPORTED_MESSAGE } from '@creatorconnect/utils';
import { MediaValidationService } from './media-validation.service.js';

describe('MediaValidationService — Strict Images & Documents Only Policy', () => {
  const validator = new MediaValidationService();
  const userId = '11111111-1111-4111-8111-111111111111';

  it('rejects video/*, audio/*, gif, archives, and executables with clear HTTP 400 error message', () => {
    const blocked = [
      { originalName: 'reel.mp4', mimeType: 'video/mp4', mediaType: 'VIDEO' as any },
      { originalName: 'clip.webm', mimeType: 'video/webm' },
      { originalName: 'voice.mp3', mimeType: 'audio/mpeg', mediaType: 'AUDIO' as any },
      { originalName: 'note.ogg', mimeType: 'audio/ogg' },
      { originalName: 'meme.gif', mimeType: 'image/gif' },
      { originalName: 'bundle.zip', mimeType: 'application/zip' },
      { originalName: 'bundle.rar', mimeType: 'application/x-rar-compressed' },
      { originalName: 'tool.exe', mimeType: 'application/x-msdownload' },
    ];

    for (const entry of blocked) {
      expect(() =>
        validator.validateInitiation(userId, {
          originalName: entry.originalName,
          mimeType: entry.mimeType,
          byteSize: 2048,
          purpose: 'CHAT_ATTACHMENT',
          ...(entry.mediaType ? { mediaType: entry.mediaType } : {}),
        }),
      ).toThrow(DIRECT_UPLOAD_UNSUPPORTED_MESSAGE);
    }
  });

  it('accepts valid images (jpg, png, webp) and documents (pdf, doc, docx, txt)', () => {
    const allowed = [
      { originalName: 'photo.jpg', mimeType: 'image/jpeg', expectedType: 'IMAGE' },
      { originalName: 'poster.png', mimeType: 'image/png', expectedType: 'IMAGE' },
      { originalName: 'banner.webp', mimeType: 'image/webp', expectedType: 'IMAGE' },
      { originalName: 'contract.pdf', mimeType: 'application/pdf', expectedType: 'DOCUMENT' },
      { originalName: 'brief.doc', mimeType: 'application/msword', expectedType: 'DOCUMENT' },
      {
        originalName: 'scope.docx',
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        expectedType: 'DOCUMENT',
      },
      { originalName: 'notes.txt', mimeType: 'text/plain', expectedType: 'DOCUMENT' },
    ];

    for (const entry of allowed) {
      const res = validator.validateInitiation(userId, {
        originalName: entry.originalName,
        mimeType: entry.mimeType,
        byteSize: 4096,
        purpose: 'CHAT_ATTACHMENT',
      });
      expect(res.mediaType).toBe(entry.expectedType);
      expect(res.normalizedMime).toBe(entry.mimeType);
    }
  });
});
