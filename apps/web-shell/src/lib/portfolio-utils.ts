import type { PortfolioItemResponse } from '@creatorconnect/contracts';
import { DIRECT_UPLOAD_UNSUPPORTED_MESSAGE, resolveUploadFileMime } from './external-media-links';
import {
  CLOUD_PROVIDERS,
  MEDIA_CATEGORIES,
  type CloudProviderConfig,
  type CloudProviderId,
  type PortfolioFilterId,
} from './portfolio-config';
import { createNormalizedSnapshot, isSnapshotDirty } from './profile-validation';

export { createNormalizedSnapshot, isSnapshotDirty };

export const BRAND_TAG_PREFIX = 'brand:';
export const PINNED_TAG = 'pinned';

export interface CloudUrlClassification {
  valid: boolean;
  provider: CloudProviderId | null;
  providerConfig: CloudProviderConfig | null;
  hostname: string | null;
  normalizedUrl: string | null;
  isSupportedCloudHost: boolean;
  error: string | null;
}

/**
 * Classifies and validates an external portfolio / cloud drive URL.
 * Enforces strict https:// scheme without embedded userinfo credentials.
 */
export function classifyCloudProviderUrl(rawUrl: string): CloudUrlClassification {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      provider: null,
      providerConfig: null,
      hostname: null,
      normalizedUrl: null,
      isSupportedCloudHost: false,
      error: 'Enter a valid https:// URL.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      provider: null,
      providerConfig: null,
      hostname: null,
      normalizedUrl: null,
      isSupportedCloudHost: false,
      error: 'URL format is invalid.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      provider: null,
      providerConfig: null,
      hostname: parsed.hostname || null,
      normalizedUrl: null,
      isSupportedCloudHost: false,
      error:
        'Only secure https:// links are allowed (http://, javascript:, and data: are blocked).',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      provider: null,
      providerConfig: null,
      hostname: parsed.hostname || null,
      normalizedUrl: null,
      isSupportedCloudHost: false,
      error: 'Embedded URL credentials are not permitted.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  const matchedProvider = CLOUD_PROVIDERS.find((p) => p.hostnames.some((h) => h === host)) || null;

  return {
    valid: true,
    provider: matchedProvider?.id || null,
    providerConfig: matchedProvider,
    hostname: host,
    normalizedUrl: parsed.toString(),
    isSupportedCloudHost: Boolean(matchedProvider),
    error: null,
  };
}

export function isSafeHttpsLaunchUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl) return false;
  return classifyCloudProviderUrl(rawUrl).valid;
}

/**
 * Safely opens an external https:// URL with noopener,noreferrer.
 * Returns false if protocol validation fails or popup blocker rejects window.open.
 */
export function openSafeExternalUrl(rawUrl: string | null | undefined): boolean {
  if (!isSafeHttpsLaunchUrl(rawUrl) || typeof window === 'undefined') {
    return false;
  }
  const win = window.open(rawUrl!, '_blank', 'noopener,noreferrer');
  if (win) {
    win.opener = null;
    return true;
  }
  return false;
}

export type QuotaTone = 'ok' | 'warn' | 'err';

export interface PortfolioQuotaState {
  used: number;
  limit: number | null;
  percentage: number;
  isAtLimit: boolean;
  statusTone: QuotaTone;
}

/**
 * Server-driven quota ratio & tone formula:
 * percentage = limit <= 0 || limit == null ? 0 : min(100, round((used / limit) * 100))
 * < 70% -> 'ok', 70%-99% -> 'warn', >= 100% -> 'err'
 */
export function computePortfolioQuota(
  usedRaw: number,
  limitRaw: number | null,
): PortfolioQuotaState {
  const used = Math.max(0, Math.floor(Number.isFinite(usedRaw) ? usedRaw : 0));
  if (limitRaw === null || !Number.isFinite(limitRaw) || limitRaw <= 0) {
    return {
      used,
      limit: limitRaw !== null && Number.isFinite(limitRaw) && limitRaw <= 0 ? 0 : null,
      percentage: 0,
      isAtLimit: limitRaw === 0,
      statusTone: limitRaw === 0 ? 'err' : 'ok',
    };
  }

  const limit = Math.floor(limitRaw);
  const percentage = Math.min(100, Math.round((used / limit) * 100));
  const statusTone: QuotaTone = percentage >= 100 ? 'err' : percentage >= 70 ? 'warn' : 'ok';

  return {
    used,
    limit,
    percentage,
    isAtLimit: percentage >= 100,
    statusTone,
  };
}

export function formatPortfolioBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Estimates remaining upload seconds from real XHR byte progress:
 * speed = loadedBytes / max(0.1, elapsedSeconds)
 * ETA = ceil((totalBytes - loadedBytes) / max(1, speed))
 */
export function estimateEtaSeconds(
  loadedBytes: number,
  totalBytes: number,
  elapsedSeconds: number,
): number {
  if (totalBytes <= 0 || loadedBytes >= totalBytes) return 0;
  const safeLoaded = Math.max(0, loadedBytes);
  const safeElapsed = Math.max(0.1, elapsedSeconds);
  const speed = safeLoaded / safeElapsed;
  const remaining = Math.max(0, totalBytes - safeLoaded);
  return Math.ceil(remaining / Math.max(1, speed));
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s left';
  if (seconds < 60) return `~${Math.ceil(seconds)}s left`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.ceil(seconds % 60);
  return rem > 0 ? `~${mins}m ${rem}s left` : `~${mins}m left`;
}

export type UploadQueueStage =
  'QUEUED' | 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED' | 'EXPIRED';

export interface UploadQueueItem {
  id: string;
  fileName: string;
  byteSize: number;
  mimeType: string;
  mediaType: 'IMAGE' | 'AUDIO' | 'DOCUMENT';
  title: string;
  visibility: 'PUBLIC' | 'UNLISTED' | 'PRIVATE';
  stage: UploadQueueStage;
  percent: number;
  loadedBytes: number;
  etaSeconds: number | null;
  assetId?: string | undefined;
  portfolioItemId?: string | undefined;
  error?: string | undefined;
}

export type UploadQueueAction =
  | { type: 'START' }
  | { type: 'PROGRESS'; loadedBytes: number; percent: number; etaSeconds: number | null }
  | { type: 'PROCESSING'; assetId: string }
  | { type: 'COMPLETE'; assetId: string; portfolioItemId?: string | undefined }
  | { type: 'FAIL'; error: string }
  | { type: 'EXPIRE'; error?: string | undefined }
  | { type: 'RETRY' };

export function transitionUploadQueueItem(
  item: UploadQueueItem,
  action: UploadQueueAction,
): UploadQueueItem {
  switch (action.type) {
    case 'START':
    case 'RETRY':
      return {
        ...item,
        stage: 'UPLOADING',
        percent: 0,
        loadedBytes: 0,
        etaSeconds: null,
        error: undefined,
      };
    case 'PROGRESS':
      if (item.stage !== 'UPLOADING' && item.stage !== 'QUEUED') return item;
      return {
        ...item,
        stage: 'UPLOADING',
        loadedBytes: Math.min(item.byteSize, Math.max(0, action.loadedBytes)),
        percent: Math.min(99, Math.max(0, Math.round(action.percent))),
        etaSeconds: action.etaSeconds,
      };
    case 'PROCESSING':
      return {
        ...item,
        stage: 'PROCESSING',
        loadedBytes: item.byteSize,
        percent: 100,
        etaSeconds: 0,
        assetId: action.assetId,
        error: undefined,
      };
    case 'COMPLETE':
      return {
        ...item,
        stage: 'READY',
        loadedBytes: item.byteSize,
        percent: 100,
        etaSeconds: 0,
        assetId: action.assetId,
        ...(action.portfolioItemId ? { portfolioItemId: action.portfolioItemId } : {}),
        error: undefined,
      };
    case 'EXPIRE':
      return {
        ...item,
        stage: 'EXPIRED',
        etaSeconds: null,
        error: action.error || 'Upload URL expired — retry from byte 0',
      };
    case 'FAIL':
      return {
        ...item,
        stage: 'FAILED',
        etaSeconds: null,
        error: action.error,
      };
  }
}

/**
 * Classifies a portfolio item into Drive, Video/Reel, or Image bucket for UI filtering.
 */
export function classifyPortfolioItemBucket(
  item: PortfolioItemResponse,
): Exclude<PortfolioFilterId, 'ALL'> {
  if (item.externalUrl) {
    return 'DRIVE';
  }
  const primaryType = item.media?.[0]?.mediaAsset?.mediaType;
  if (primaryType === 'AUDIO') {
    return 'VIDEO';
  }
  return 'IMAGE';
}

export function filterPortfolioItems(
  items: readonly PortfolioItemResponse[],
  filter: PortfolioFilterId,
): PortfolioItemResponse[] {
  if (filter === 'ALL') return [...items];
  return items.filter((item) => classifyPortfolioItemBucket(item) === filter);
}

export function extractBrandTags(tags: readonly string[]): string[] {
  return tags
    .filter((t) => t.toLowerCase().startsWith(BRAND_TAG_PREFIX))
    .map((t) => t.slice(BRAND_TAG_PREFIX.length).trim())
    .filter(Boolean);
}

export function setBrandTagInTags(tags: readonly string[], brandName: string | null): string[] {
  const nonBrand = tags.filter((t) => !t.toLowerCase().startsWith(BRAND_TAG_PREFIX));
  if (!brandName || !brandName.trim()) {
    return nonBrand;
  }
  return [`${BRAND_TAG_PREFIX}${brandName.trim()}`, ...nonBrand].slice(0, 20);
}

export function extractRegularTags(tags: readonly string[]): string[] {
  return tags.filter(
    (t) => !t.toLowerCase().startsWith(BRAND_TAG_PREFIX) && t.toLowerCase() !== PINNED_TAG,
  );
}

export function validateUploadFileForCategory(
  file: Pick<File, 'name' | 'size' | 'type'>,
  mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT',
): { valid: boolean; error: string | null } {
  const cfg = MEDIA_CATEGORIES.find((c) => c.id === mediaType);
  if (!cfg) {
    return { valid: false, error: DIRECT_UPLOAD_UNSUPPORTED_MESSAGE };
  }
  if (file.size <= 0) {
    return { valid: false, error: `${file.name} is empty.` };
  }
  const mime = resolveUploadFileMime(file);
  if (mime.startsWith('video/') || mime.startsWith('audio/')) {
    return { valid: false, error: DIRECT_UPLOAD_UNSUPPORTED_MESSAGE };
  }
  const allowedMimes =
    mediaType === 'IMAGE'
      ? ['image/jpeg', 'image/png', 'image/webp']
      : [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'text/plain',
        ];
  if (!allowedMimes.includes(mime)) {
    return { valid: false, error: DIRECT_UPLOAD_UNSUPPORTED_MESSAGE };
  }
  if (file.size > cfg.maxBytes) {
    return {
      valid: false,
      error: `${file.name} (${formatPortfolioBytes(file.size)}) exceeds the ${cfg.limitLabel} server limit.`,
    };
  }
  return { valid: true, error: null };
}
