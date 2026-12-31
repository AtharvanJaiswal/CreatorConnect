export type PolicyMediaType = 'IMAGE' | 'AUDIO' | 'DOCUMENT';
export type PolicyUploadPurpose =
  | 'PROFILE_AVATAR'
  | 'PROFILE_BANNER'
  | 'PORTFOLIO_IMAGE'
  | 'DELIVERABLE'
  | 'CHAT_ATTACHMENT'
  | 'COLLABORATION_ATTACHMENT'
  | 'COMMUNITY_MEDIA'
  | 'GENERAL';
export type PurposeProcessingMode = 'SYNC_API_PROMOTE' | 'ASYNC_WORKER';

export interface ImageGeometryPolicy {
  minWidth: number;
  minHeight: number;
  maxWidth: number;
  maxHeight: number;
  minAspectRatio: number;
  maxAspectRatio: number;
  targetWidth: number;
  targetHeight: number;
  thumbWidth: number;
  thumbHeight: number;
}

export interface MimePolicy {
  mediaType: PolicyMediaType;
  extensions: readonly string[];
  canonicalExt: string;
  magicByteMimes: readonly string[];
}

export interface MediaPurposePolicy {
  purpose: PolicyUploadPurpose;
  allowedMediaTypes: readonly PolicyMediaType[];
  allowedMimeTypes?: readonly string[];
  maxBytesOverride?: number;
  imageGeometry?: ImageGeometryPolicy;
  processingMode: PurposeProcessingMode;
  generateImageDerivatives: boolean;
  allowPortfolioAttachment: boolean;
}

export interface DestinationKeyPlan {
  originalKey: string;
  thumbKey: string | null;
  previewKey: string | null;
  reencodeRasterImage: boolean;
}

export interface ExponentialBackoffOptions {
  baseDelayMs?: number;
  maxDelayMs?: number;
  randomFn?: () => number;
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
] as const;

export const ALLOWED_UPLOAD_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  ...ALLOWED_DOCUMENT_MIME_TYPES,
] as const;

export const ALLOWED_UPLOAD_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'pdf',
  'doc',
  'docx',
  'txt',
] as const;

export const DIRECT_UPLOAD_UNSUPPORTED_MESSAGE =
  'Only images (JPG, PNG, WebP) and documents (PDF, DOC, DOCX, TXT) can be uploaded directly. Please upload videos or other large files externally and share the link instead.';

export type ExternalMediaProvider = 'YOUTUBE' | 'VIMEO' | 'GOOGLE_DRIVE' | 'DROPBOX' | 'OTHER';

export type ExternalMediaValidationResult =
  | { valid: true; normalizedUrl: string; provider: ExternalMediaProvider }
  | { valid: false; error: string };

export const MIME_POLICY_REGISTRY: Record<string, MimePolicy> = {
  'image/jpeg': {
    mediaType: 'IMAGE',
    extensions: ['jpg', 'jpeg'],
    canonicalExt: 'jpg',
    magicByteMimes: ['image/jpeg'],
  },
  'image/png': {
    mediaType: 'IMAGE',
    extensions: ['png'],
    canonicalExt: 'png',
    magicByteMimes: ['image/png'],
  },
  'image/webp': {
    mediaType: 'IMAGE',
    extensions: ['webp'],
    canonicalExt: 'webp',
    magicByteMimes: ['image/webp'],
  },
  'application/pdf': {
    mediaType: 'DOCUMENT',
    extensions: ['pdf'],
    canonicalExt: 'pdf',
    magicByteMimes: ['application/pdf'],
  },
  'application/msword': {
    mediaType: 'DOCUMENT',
    extensions: ['doc'],
    canonicalExt: 'doc',
    magicByteMimes: ['application/msword', 'application/x-cfb'],
  },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    mediaType: 'DOCUMENT',
    extensions: ['docx'],
    canonicalExt: 'docx',
    magicByteMimes: [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/zip',
    ],
  },
  'text/plain': {
    mediaType: 'DOCUMENT',
    extensions: ['txt'],
    canonicalExt: 'txt',
    magicByteMimes: ['text/plain'],
  },
};

export interface ImageCompressionProfile {
  purpose: PolicyUploadPurpose;
  rawMaxBytes: number;
  targetMaxBytes: number;
  maxWidth: number;
  maxHeight: number;
  outputFormat: 'webp';
  outputMimeType: 'image/webp';
  outputExt: 'webp';
  minQuality: number;
  maxQuality: number;
}

export const RAW_IMAGE_MAX_BYTES = 25 * 1024 * 1024; // 25 MiB raw upload ceiling

export const MEDIA_TYPE_MAX_BYTES: Record<PolicyMediaType, number> = {
  IMAGE: RAW_IMAGE_MAX_BYTES, // 25 MiB raw upload ceiling prior to automatic compression
  AUDIO: 50 * 1024 * 1024, // 50 MiB
  DOCUMENT: 25 * 1024 * 1024, // 25 MiB
};

export const IMAGE_COMPRESSION_PROFILES: Record<PolicyUploadPurpose, ImageCompressionProfile> = {
  PROFILE_AVATAR: {
    purpose: 'PROFILE_AVATAR',
    rawMaxBytes: RAW_IMAGE_MAX_BYTES,
    targetMaxBytes: 1 * 1024 * 1024, // 1 MiB
    maxWidth: 1024,
    maxHeight: 1024,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
  PROFILE_BANNER: {
    purpose: 'PROFILE_BANNER',
    rawMaxBytes: 8 * 1024 * 1024, // 8 MiB strict banner upload limit
    targetMaxBytes: 2 * 1024 * 1024, // 2 MiB budget prior to 1584x396 cover WebP
    maxWidth: 4096,
    maxHeight: 2048,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
  CHAT_ATTACHMENT: {
    purpose: 'CHAT_ATTACHMENT',
    rawMaxBytes: RAW_IMAGE_MAX_BYTES,
    targetMaxBytes: 2 * 1024 * 1024, // 2 MiB
    maxWidth: 2048,
    maxHeight: 2048,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
  COLLABORATION_ATTACHMENT: {
    purpose: 'COLLABORATION_ATTACHMENT',
    rawMaxBytes: RAW_IMAGE_MAX_BYTES,
    targetMaxBytes: 3 * 1024 * 1024, // 3 MiB
    maxWidth: 2560,
    maxHeight: 2560,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
  PORTFOLIO_IMAGE: {
    purpose: 'PORTFOLIO_IMAGE',
    rawMaxBytes: RAW_IMAGE_MAX_BYTES,
    targetMaxBytes: 3 * 1024 * 1024, // 3 MiB
    maxWidth: 2560,
    maxHeight: 2560,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
  DELIVERABLE: {
    purpose: 'DELIVERABLE',
    rawMaxBytes: RAW_IMAGE_MAX_BYTES,
    targetMaxBytes: 3 * 1024 * 1024, // 3 MiB
    maxWidth: 2560,
    maxHeight: 2560,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
  GENERAL: {
    purpose: 'GENERAL',
    rawMaxBytes: RAW_IMAGE_MAX_BYTES,
    targetMaxBytes: 3 * 1024 * 1024, // 3 MiB
    maxWidth: 2560,
    maxHeight: 2560,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
  COMMUNITY_MEDIA: {
    purpose: 'COMMUNITY_MEDIA',
    rawMaxBytes: 10 * 1024 * 1024, // 10 MiB strict image limit
    targetMaxBytes: 2 * 1024 * 1024, // 2 MiB after EXIF-strip & WebP compression
    maxWidth: 2048,
    maxHeight: 2048,
    outputFormat: 'webp',
    outputMimeType: 'image/webp',
    outputExt: 'webp',
    minQuality: 50,
    maxQuality: 88,
  },
};

export const MEDIA_PURPOSE_POLICY_REGISTRY: Record<PolicyUploadPurpose, MediaPurposePolicy> = {
  PROFILE_AVATAR: {
    purpose: 'PROFILE_AVATAR',
    allowedMediaTypes: ['IMAGE'],
    maxBytesOverride: RAW_IMAGE_MAX_BYTES,
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: false,
  },
  PROFILE_BANNER: {
    purpose: 'PROFILE_BANNER',
    allowedMediaTypes: ['IMAGE'],
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytesOverride: 8 * 1024 * 1024, // 8 MiB
    imageGeometry: {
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
    },
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: false,
  },
  PORTFOLIO_IMAGE: {
    purpose: 'PORTFOLIO_IMAGE',
    allowedMediaTypes: ['IMAGE', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: true,
  },
  DELIVERABLE: {
    purpose: 'DELIVERABLE',
    allowedMediaTypes: ['IMAGE', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: false,
    allowPortfolioAttachment: true,
  },
  CHAT_ATTACHMENT: {
    purpose: 'CHAT_ATTACHMENT',
    allowedMediaTypes: ['IMAGE', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: false,
  },
  COLLABORATION_ATTACHMENT: {
    purpose: 'COLLABORATION_ATTACHMENT',
    allowedMediaTypes: ['IMAGE', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: false,
  },
  COMMUNITY_MEDIA: {
    purpose: 'COMMUNITY_MEDIA',
    allowedMediaTypes: ['IMAGE'],
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    maxBytesOverride: 10 * 1024 * 1024, // 10 MiB strict limit
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: false,
  },
  GENERAL: {
    purpose: 'GENERAL',
    allowedMediaTypes: ['IMAGE', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: true,
  },
};

export function resolveMimePolicy(mimeType: string): MimePolicy | undefined {
  return MIME_POLICY_REGISTRY[mimeType.trim().toLowerCase()];
}

export function resolveMediaPurposePolicy(purpose?: PolicyUploadPurpose): MediaPurposePolicy {
  return MEDIA_PURPOSE_POLICY_REGISTRY[purpose || 'GENERAL'];
}

export function resolveImageCompressionProfile(
  purpose?: PolicyUploadPurpose,
): ImageCompressionProfile {
  return IMAGE_COMPRESSION_PROFILES[purpose || 'GENERAL'];
}

export interface ImageGeometryValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Validates pixel dimensions and aspect ratio declaratively against the purpose's
 * imageGeometry bounds (e.g. LinkedIn-style 4:1 PROFILE_BANNER).
 */
export function validateImageGeometryForPurpose(
  purpose: PolicyUploadPurpose | undefined,
  width: number | null | undefined,
  height: number | null | undefined,
): ImageGeometryValidationResult {
  const geometry = resolveMediaPurposePolicy(purpose).imageGeometry;
  if (!geometry) {
    return { valid: true };
  }

  if (!width || !height || width <= 0 || height <= 0) {
    return { valid: false, reason: 'Unable to determine valid image dimensions.' };
  }

  if (width < geometry.minWidth || height < geometry.minHeight) {
    return {
      valid: false,
      reason: `Image dimensions (${width}x${height}) are below minimum required ${geometry.minWidth}x${geometry.minHeight} px.`,
    };
  }

  if (width > geometry.maxWidth || height > geometry.maxHeight) {
    return {
      valid: false,
      reason: `Image dimensions (${width}x${height}) exceed maximum allowed ${geometry.maxWidth}x${geometry.maxHeight} px.`,
    };
  }

  const ratio = width / height;
  if (ratio < geometry.minAspectRatio || ratio > geometry.maxAspectRatio) {
    return {
      valid: false,
      reason: `Image aspect ratio (${ratio.toFixed(2)}:1) must be between ${geometry.minAspectRatio.toFixed(1)}:1 and ${geometry.maxAspectRatio.toFixed(1)}:1.`,
    };
  }

  return { valid: true };
}

/**
 * Sanitizes a user-supplied filename into a safe S3 leaf filename with canonical extension.
 */
export function sanitizeDocumentStorageFilename(
  originalName: string | undefined,
  canonicalExt: string,
): string {
  const raw = (originalName || '').trim();
  const baseName = raw.split(/[/\\]/).pop() || '';
  const dotIdx = baseName.lastIndexOf('.');
  const rawStem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
  const sanitized = rawStem.replace(/[^a-zA-Z0-9._-]+/g, '_');
  let start = 0;
  while (
    start < sanitized.length &&
    (sanitized[start] === '.' || sanitized[start] === '_' || sanitized[start] === '-')
  ) {
    start++;
  }
  let end = sanitized.length;
  while (
    end > start &&
    (sanitized[end - 1] === '.' || sanitized[end - 1] === '_' || sanitized[end - 1] === '-')
  ) {
    end--;
  }
  const cleanStem = sanitized.slice(start, end).slice(0, 80);

  return `${cleanStem || 'document'}.${canonicalExt}`;
}

export function buildQuarantineObjectKey(params: {
  userId: string;
  assetId: string;
  purpose: PolicyUploadPurpose;
  canonicalExt: string;
  runtimeEnv: string;
}): string {
  if (params.purpose === 'PROFILE_AVATAR') {
    return `quarantine/${params.userId}/avatar/${params.assetId}.${params.canonicalExt}`;
  }
  if (params.purpose === 'PROFILE_BANNER') {
    return `quarantine/${params.userId}/banner/${params.assetId}.${params.canonicalExt}`;
  }
  if (params.purpose === 'PORTFOLIO_IMAGE') {
    return `quarantine/${params.userId}/portfolio/${params.assetId}.${params.canonicalExt}`;
  }
  if (params.purpose === 'CHAT_ATTACHMENT') {
    return `quarantine/${params.userId}/chat/${params.assetId}.${params.canonicalExt}`;
  }
  if (params.purpose === 'COLLABORATION_ATTACHMENT') {
    return `quarantine/${params.userId}/collab/${params.assetId}.${params.canonicalExt}`;
  }
  if (params.purpose === 'COMMUNITY_MEDIA') {
    return `quarantine/${params.userId}/community/${params.assetId}.${params.canonicalExt}`;
  }
  return `quarantine/${params.runtimeEnv}/${params.assetId}`;
}

export function buildProcessedDestinationKeys(params: {
  assetId: string;
  userId: string;
  storageKey: string;
  mimeType?: string | undefined;
  mediaType: PolicyMediaType;
  purpose?: PolicyUploadPurpose | undefined;
  targetEntityId?: string | undefined;
  originalName?: string | undefined;
  wasCompressed?: boolean | undefined;
}): DestinationKeyPlan {
  const mimePolicy = params.mimeType ? resolveMimePolicy(params.mimeType) : undefined;
  const fallbackExt = params.storageKey.includes('.')
    ? params.storageKey.split('.').pop() || 'bin'
    : 'bin';
  const ext = mimePolicy?.canonicalExt || fallbackExt;

  if (params.purpose === 'PROFILE_AVATAR') {
    const base = `profiles/${params.userId}/avatar/${params.assetId}`;
    return {
      originalKey: params.wasCompressed ? `${base}/original.${ext}` : `${base}/original`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/preview.webp`,
      reencodeRasterImage: params.mediaType === 'IMAGE',
    };
  }

  if (params.purpose === 'PROFILE_BANNER') {
    const base = `profiles/${params.userId}/banner/${params.assetId}`;
    return {
      originalKey: `${base}/original.${ext}`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/banner.webp`,
      reencodeRasterImage: params.mediaType === 'IMAGE',
    };
  }

  if (params.purpose === 'PORTFOLIO_IMAGE') {
    const scope = params.targetEntityId || 'library';
    const base = `portfolios/${params.userId}/${scope}/${params.assetId}`;
    if (params.mediaType === 'DOCUMENT') {
      const safeFile = sanitizeDocumentStorageFilename(params.originalName, ext);
      return {
        originalKey: `${base}/${safeFile}`,
        thumbKey: null,
        previewKey: null,
        reencodeRasterImage: false,
      };
    }
    if (params.mediaType === 'AUDIO') {
      return {
        originalKey: `${base}/original.${ext}`,
        thumbKey: null,
        previewKey: null,
        reencodeRasterImage: false,
      };
    }
    return {
      originalKey: params.wasCompressed ? `${base}/original.${ext}` : `${base}/original`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/preview.webp`,
      reencodeRasterImage: true,
    };
  }

  if (params.purpose === 'CHAT_ATTACHMENT') {
    const base = `chat/${params.userId}/${params.assetId}`;
    if (params.mediaType === 'DOCUMENT') {
      const safeFile = sanitizeDocumentStorageFilename(params.originalName, ext);
      return {
        originalKey: `${base}/${safeFile}`,
        thumbKey: null,
        previewKey: null,
        reencodeRasterImage: false,
      };
    }
    if (params.mediaType === 'AUDIO') {
      return {
        originalKey: `${base}/original.${ext}`,
        thumbKey: null,
        previewKey: null,
        reencodeRasterImage: false,
      };
    }
    return {
      originalKey: `${base}/original.${ext}`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/preview.webp`,
      reencodeRasterImage: true,
    };
  }

  if (params.purpose === 'COLLABORATION_ATTACHMENT') {
    const scope = params.targetEntityId || 'drafts';
    const base = `collab/${params.userId}/${scope}/${params.assetId}`;
    if (params.mediaType === 'DOCUMENT') {
      const safeFile = sanitizeDocumentStorageFilename(params.originalName, ext);
      return {
        originalKey: `${base}/${safeFile}`,
        thumbKey: null,
        previewKey: null,
        reencodeRasterImage: false,
      };
    }
    return {
      originalKey: params.wasCompressed ? `${base}/original.${ext}` : `${base}/original.${ext}`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/preview.webp`,
      reencodeRasterImage: true,
    };
  }

  if (params.purpose === 'COMMUNITY_MEDIA') {
    const base = `community/${params.userId}/${params.assetId}`;
    return {
      originalKey: `${base}/original.${ext}`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/preview.webp`,
      reencodeRasterImage: true,
    };
  }

  if (params.mediaType === 'DOCUMENT' || params.mediaType === 'AUDIO') {
    return {
      originalKey: `public-assets/${params.userId}/${params.assetId}.${ext}`,
      thumbKey: null,
      previewKey: null,
      reencodeRasterImage: false,
    };
  }

  return {
    originalKey: `public-assets/${params.userId}/${params.assetId}.${ext}`,
    thumbKey: `public-assets/${params.userId}/${params.assetId}_thumb.webp`,
    previewKey: `public-assets/${params.userId}/${params.assetId}_preview.webp`,
    reencodeRasterImage: false,
  };
}

/**
 * Bounded exponential backoff with jitter:
 * delay_n = min(baseDelayMs * 2^(n - 1) + jitter, maxDelayMs)
 */
export function computeBoundedBackoffDelayMs(
  attempt: number,
  options: ExponentialBackoffOptions = {},
): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const baseDelayMs = Math.max(1, options.baseDelayMs ?? 250);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 15_000);
  const randomFn = options.randomFn ?? Math.random;

  const exponential = baseDelayMs * Math.pow(2, safeAttempt - 1);
  const jitterWindow = Math.min(baseDelayMs, maxDelayMs);
  const jitter = Math.floor(Math.max(0, Math.min(1, randomFn())) * jitterWindow);

  return Math.min(exponential + jitter, maxDelayMs);
}

/**
 * Validates that a buffer represents safe UTF-8/ASCII plain text without NUL bytes
 * or unexpected binary control characters (permits TAB, LF, CR, FF).
 */
export function isValidPlainTextBuffer(buffer: Uint8Array): boolean {
  if (buffer.length === 0) return false;
  for (let i = 0; i < buffer.length; i++) {
    const byte = buffer[i]!;
    if (byte === 0x00) return false;
    if (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0d && byte !== 0x0c) {
      return false;
    }
  }
  return true;
}

/**
 * Validates external URLs safely by scheme, hostname, and absence of embedded credentials.
 */
export function isValidExternalHttpUrl(
  rawUrl: string,
  options: { allowHttp?: boolean } = {},
): boolean {
  try {
    if (typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 512) return false;
    const parsed = new URL(trimmed);
    const allowedSchemes = options.allowHttp ? ['http:', 'https:'] : ['https:'];
    if (!allowedSchemes.includes(parsed.protocol)) return false;
    if (!parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function detectExternalMediaProvider(hostname: string): ExternalMediaProvider {
  const host = hostname.toLowerCase();
  if (
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube-nocookie.com')
  ) {
    return 'YOUTUBE';
  }
  if (host === 'vimeo.com' || host.endsWith('.vimeo.com')) {
    return 'VIMEO';
  }
  if (host === 'drive.google.com' || host === 'docs.google.com') {
    return 'GOOGLE_DRIVE';
  }
  if (
    host === 'dropbox.com' ||
    host.endsWith('.dropbox.com') ||
    host === 'dl.dropboxusercontent.com'
  ) {
    return 'DROPBOX';
  }
  return 'OTHER';
}

/**
 * Validates and classifies shared external media links (e.g. YouTube, Vimeo, Google Drive, Dropbox).
 * Blocks dangerous schemes (javascript:, data:, file:, vbscript:) and embedded credentials.
 */
export function validateExternalMediaLink(
  rawUrl: string,
  options: { allowHttp?: boolean } = {},
): ExternalMediaValidationResult {
  if (typeof rawUrl !== 'string') {
    return { valid: false, error: 'External link URL must be a string.' };
  }
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1024) {
    return { valid: false, error: 'External link URL must be between 1 and 1024 characters.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Enter a valid external URL (e.g. https://youtu.be/...).' };
  }

  const allowHttp = options.allowHttp ?? process.env.NODE_ENV !== 'production';
  const allowedProtocols = allowHttp ? ['https:', 'http:'] : ['https:'];
  if (!allowedProtocols.includes(parsed.protocol)) {
    return {
      valid: false,
      error: allowHttp
        ? 'Only https:// or http:// external links are allowed.'
        : 'Only secure https:// external links are allowed.',
    };
  }
  if (!parsed.hostname || parsed.username || parsed.password) {
    return { valid: false, error: 'Invalid external link host or credentials.' };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
    provider: detectExternalMediaProvider(parsed.hostname),
  };
}
