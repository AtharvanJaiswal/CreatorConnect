export type PolicyMediaType = 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
export type PolicyUploadPurpose =
  | 'PROFILE_AVATAR'
  | 'PORTFOLIO_IMAGE'
  | 'DELIVERABLE'
  | 'CHAT_ATTACHMENT'
  | 'COLLABORATION_ATTACHMENT'
  | 'GENERAL';
export type PurposeProcessingMode = 'SYNC_API_PROMOTE' | 'ASYNC_WORKER';

export interface MimePolicy {
  mediaType: PolicyMediaType;
  extensions: readonly string[];
  canonicalExt: string;
  magicByteMimes: readonly string[];
}

export interface MediaPurposePolicy {
  purpose: PolicyUploadPurpose;
  allowedMediaTypes: readonly PolicyMediaType[];
  maxBytesOverride?: number;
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
  'video/mp4': {
    mediaType: 'VIDEO',
    extensions: ['mp4'],
    canonicalExt: 'mp4',
    magicByteMimes: ['video/mp4'],
  },
  'video/quicktime': {
    mediaType: 'VIDEO',
    extensions: ['mov'],
    canonicalExt: 'mov',
    magicByteMimes: ['video/quicktime'],
  },
  'audio/mpeg': {
    mediaType: 'AUDIO',
    extensions: ['mp3'],
    canonicalExt: 'mp3',
    magicByteMimes: ['audio/mpeg'],
  },
  'audio/wav': {
    mediaType: 'AUDIO',
    extensions: ['wav'],
    canonicalExt: 'wav',
    magicByteMimes: ['audio/wav', 'audio/vnd.wave', 'audio/x-wav'],
  },
  'audio/aac': {
    mediaType: 'AUDIO',
    extensions: ['aac'],
    canonicalExt: 'aac',
    magicByteMimes: ['audio/aac', 'audio/x-aac'],
  },
  'audio/ogg': {
    mediaType: 'AUDIO',
    extensions: ['ogg', 'oga', 'opus'],
    canonicalExt: 'ogg',
    magicByteMimes: ['audio/ogg', 'application/ogg', 'audio/opus'],
  },
  'audio/webm': {
    mediaType: 'AUDIO',
    extensions: ['webm'],
    canonicalExt: 'webm',
    magicByteMimes: ['audio/webm', 'video/webm'],
  },
  'audio/mp4': {
    mediaType: 'AUDIO',
    extensions: ['m4a', 'mp4'],
    canonicalExt: 'm4a',
    magicByteMimes: ['audio/mp4', 'audio/x-m4a', 'video/mp4'],
  },
  'application/pdf': {
    mediaType: 'DOCUMENT',
    extensions: ['pdf'],
    canonicalExt: 'pdf',
    magicByteMimes: ['application/pdf'],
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
  VIDEO: 500 * 1024 * 1024, // 500 MiB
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
  PORTFOLIO_IMAGE: {
    purpose: 'PORTFOLIO_IMAGE',
    allowedMediaTypes: ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: true,
  },
  DELIVERABLE: {
    purpose: 'DELIVERABLE',
    allowedMediaTypes: ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: false,
    allowPortfolioAttachment: true,
  },
  CHAT_ATTACHMENT: {
    purpose: 'CHAT_ATTACHMENT',
    allowedMediaTypes: ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: false,
  },
  COLLABORATION_ATTACHMENT: {
    purpose: 'COLLABORATION_ATTACHMENT',
    allowedMediaTypes: ['IMAGE', 'VIDEO', 'DOCUMENT'],
    processingMode: 'ASYNC_WORKER',
    generateImageDerivatives: true,
    allowPortfolioAttachment: false,
  },
  GENERAL: {
    purpose: 'GENERAL',
    allowedMediaTypes: ['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT'],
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
  const cleanStem = rawStem
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 80);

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
  if (params.purpose === 'PORTFOLIO_IMAGE') {
    return `quarantine/${params.userId}/portfolio/${params.assetId}.${params.canonicalExt}`;
  }
  if (params.purpose === 'CHAT_ATTACHMENT') {
    return `quarantine/${params.userId}/chat/${params.assetId}.${params.canonicalExt}`;
  }
  if (params.purpose === 'COLLABORATION_ATTACHMENT') {
    return `quarantine/${params.userId}/collab/${params.assetId}.${params.canonicalExt}`;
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
    if (params.mediaType === 'VIDEO') {
      return {
        originalKey: `${base}/original.${ext}`,
        thumbKey: `${base}/thumb.webp`,
        previewKey: `${base}/preview.webp`,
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
    if (params.mediaType === 'VIDEO') {
      return {
        originalKey: `${base}/original.${ext}`,
        thumbKey: `${base}/thumb.webp`,
        previewKey: `${base}/preview.webp`,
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
    if (params.mediaType === 'VIDEO') {
      return {
        originalKey: `${base}/original.${ext}`,
        thumbKey: `${base}/thumb.webp`,
        previewKey: `${base}/preview.webp`,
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
