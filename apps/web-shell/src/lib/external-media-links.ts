import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_UPLOAD_EXTENSIONS,
  ALLOWED_UPLOAD_MIME_TYPES,
  DIRECT_UPLOAD_UNSUPPORTED_MESSAGE,
  validateExternalMediaLink,
  type ExternalMediaProvider,
} from '@creatorconnect/utils';

export {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_UPLOAD_EXTENSIONS,
  ALLOWED_UPLOAD_MIME_TYPES,
  DIRECT_UPLOAD_UNSUPPORTED_MESSAGE,
};

export const WEB_DIRECT_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp';
export const WEB_DIRECT_DOC_ACCEPT =
  'application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,text/plain';
export const WEB_DIRECT_UPLOAD_ACCEPT = `${WEB_DIRECT_IMAGE_ACCEPT},${WEB_DIRECT_DOC_ACCEPT}`;

export const DIRECT_UPLOAD_HELPER_NOTE =
  'Only images & docs can be uploaded. For videos, upload to YouTube/Drive and paste the link.';

const EXTENSION_MIME_FALLBACK: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

export function resolveUploadFileMime(file: Pick<File, 'name' | 'type'>): string {
  const declared = (file.type || '').trim().toLowerCase();
  if (declared && declared !== 'application/octet-stream') {
    return declared === 'image/jpg' ? 'image/jpeg' : declared;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return EXTENSION_MIME_FALLBACK[ext] || declared;
}

export function validateDirectUploadFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  options: { maxBytes?: number; imagesOnly?: boolean } = {},
): { valid: boolean; mimeType: string; error: string | null } {
  const maxBytes = options.maxBytes ?? 25 * 1024 * 1024;
  const resolvedMime = resolveUploadFileMime(file);
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  const allowedMimes: readonly string[] = options.imagesOnly
    ? ALLOWED_IMAGE_MIME_TYPES
    : ALLOWED_UPLOAD_MIME_TYPES;

  if (
    resolvedMime.startsWith('video/') ||
    resolvedMime.startsWith('audio/') ||
    !allowedMimes.includes(resolvedMime)
  ) {
    return {
      valid: false,
      mimeType: resolvedMime,
      error: DIRECT_UPLOAD_UNSUPPORTED_MESSAGE,
    };
  }

  if (
    ext &&
    !ALLOWED_UPLOAD_EXTENSIONS.includes(ext as (typeof ALLOWED_UPLOAD_EXTENSIONS)[number])
  ) {
    return {
      valid: false,
      mimeType: resolvedMime,
      error: DIRECT_UPLOAD_UNSUPPORTED_MESSAGE,
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      mimeType: resolvedMime,
      error: 'Selected file is empty.',
    };
  }

  if (file.size > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      mimeType: resolvedMime,
      error: `File exceeds the ${limitMb} MB direct upload limit.`,
    };
  }

  return { valid: true, mimeType: resolvedMime, error: null };
}

export interface ExtractedExternalMediaLink {
  url: string;
  provider: ExternalMediaProvider;
  label: string;
  hostname: string;
}

const URL_TOKEN_REGEX = /https?:\/\/[^\s<>()]+/gi;

function formatProviderLabel(provider: ExternalMediaProvider): string {
  switch (provider) {
    case 'YOUTUBE':
      return 'YouTube Video';
    case 'VIMEO':
      return 'Vimeo Video';
    case 'GOOGLE_DRIVE':
      return 'Google Drive';
    case 'DROPBOX':
      return 'Dropbox File';
    case 'OTHER':
    default:
      return 'External Link';
  }
}

/**
 * Extracts validated https:// external media links (YouTube, Vimeo, Drive, Dropbox, etc.)
 * from plain text messages or community posts, deduplicated by canonical URL.
 */
export function extractExternalMediaLinksFromText(
  text: string | null | undefined,
): ExtractedExternalMediaLink[] {
  if (!text || typeof text !== 'string') return [];
  const matches = text.match(URL_TOKEN_REGEX);
  if (!matches || matches.length === 0) return [];

  const seen = new Set<string>();
  const out: ExtractedExternalMediaLink[] = [];

  for (const raw of matches) {
    const stripped = raw.replace(/[.,!?;:]+$/, '');
    const checked = validateExternalMediaLink(stripped, { allowHttp: true });
    if (!checked.valid) continue;
    if (seen.has(checked.normalizedUrl)) continue;
    seen.add(checked.normalizedUrl);

    try {
      const parsed = new URL(checked.normalizedUrl);
      out.push({
        url: checked.normalizedUrl,
        provider: checked.provider,
        label: formatProviderLabel(checked.provider),
        hostname: parsed.hostname.replace(/^www\./, ''),
      });
    } catch {
      // Skip malformed match
    }
  }

  return out;
}
