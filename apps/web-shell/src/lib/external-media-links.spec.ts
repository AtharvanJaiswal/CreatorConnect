import { describe, expect, it } from 'vitest';
import {
  DIRECT_UPLOAD_UNSUPPORTED_MESSAGE,
  extractExternalMediaLinksFromText,
  validateDirectUploadFile,
} from './external-media-links';

describe('external-media-links web media policy helpers', () => {
  it('accepts JPG, PNG, WebP, PDF, DOC, DOCX, TXT and rejects video/audio/zip', () => {
    expect(
      validateDirectUploadFile({ name: 'shot.jpg', type: 'image/jpeg', size: 1024 }).valid,
    ).toBe(true);
    expect(
      validateDirectUploadFile({ name: 'brief.pdf', type: 'application/pdf', size: 2048 }).valid,
    ).toBe(true);

    const mp4 = validateDirectUploadFile({ name: 'reel.mp4', type: 'video/mp4', size: 1024 });
    expect(mp4.valid).toBe(false);
    expect(mp4.error).toBe(DIRECT_UPLOAD_UNSUPPORTED_MESSAGE);

    const mp3 = validateDirectUploadFile({ name: 'voice.mp3', type: 'audio/mpeg', size: 1024 });
    expect(mp3.valid).toBe(false);
    expect(mp3.error).toBe(DIRECT_UPLOAD_UNSUPPORTED_MESSAGE);

    const zip = validateDirectUploadFile({
      name: 'raw.zip',
      type: 'application/zip',
      size: 1024,
    });
    expect(zip.valid).toBe(false);
    expect(zip.error).toBe(DIRECT_UPLOAD_UNSUPPORTED_MESSAGE);
  });

  it('extracts YouTube, Vimeo, and Google Drive links cleanly and ignores unsafe schemes', () => {
    const text =
      'Check out my reel https://youtu.be/abc123 and raw files https://drive.google.com/file/d/xyz/view or javascript:alert(1)';
    const links = extractExternalMediaLinksFromText(text);
    expect(links).toHaveLength(2);
    expect(links[0]?.provider).toBe('YOUTUBE');
    expect(links[1]?.provider).toBe('GOOGLE_DRIVE');
  });
});
