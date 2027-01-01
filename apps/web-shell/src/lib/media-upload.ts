import type {
  MediaAssetResponse,
  MediaProcessingStage,
  MediaUploadPurpose,
  PortfolioItemResponse,
  PortfolioMediaResponse,
  UserResponse,
} from '@creatorconnect/contracts';
import { apiClient } from './api-client';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const MAX_IMAGE_BYTES_BY_PURPOSE: Record<'PROFILE_AVATAR' | 'PORTFOLIO_IMAGE', number> = {
  PROFILE_AVATAR: 5 * 1024 * 1024, // 5 MB
  PORTFOLIO_IMAGE: 10 * 1024 * 1024, // 10 MB
};

export interface ClientImageInspection {
  valid: boolean;
  error?: string | undefined;
  width?: number | undefined;
  height?: number | undefined;
  byteSize: number;
  mimeType: string;
}

export interface UploadProgressState {
  stage: MediaProcessingStage | 'IDLE' | 'CANCELLED';
  percent: number;
  assetId?: string | undefined;
  error?: string | undefined;
  asset?: MediaAssetResponse | undefined;
}

export interface InitiateUploadResult {
  uploadId: string;
  assetId: string;
  uploadUrl: string;
  method: 'PUT';
  requiredHeaders: Record<string, string>;
  storageKey: string;
  expiresAt: string;
  purpose: MediaUploadPurpose;
  status: MediaProcessingStage;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function resolveAuthToken(explicitToken?: string | null): string | null {
  if (explicitToken) return explicitToken;
  if (typeof window === 'undefined') return null;
  return (
    (window as { __TEST_ACCESS_TOKEN__?: string }).__TEST_ACCESS_TOKEN__ ||
    window.localStorage.getItem('creatorconnect_test_access_token')
  );
}

function buildAuthHeaders(token?: string | null, includeJson = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  const resolved = resolveAuthToken(token);
  if (resolved) headers['Authorization'] = `Bearer ${resolved}`;
  return headers;
}

async function parseErrorDetail(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (body?.detail) return String(body.detail);
    if (body?.title) return String(body.title);
    if (body?.message) return String(body.message);
  } catch {
    // Ignore non-JSON bodies
  }
  return `${fallback} (HTTP ${res.status})`;
}

/**
 * Inspects file size, extension/MIME allowlist, and browser-decoded pixel dimensions
 * before making any presigned URL request to S3.
 */
export async function inspectSelectedImage(
  file: File,
  purpose: 'PROFILE_AVATAR' | 'PORTFOLIO_IMAGE',
): Promise<ClientImageInspection> {
  const mime = (file.type || '').toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(mime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: 'Only JPEG (.jpg/.jpeg), PNG (.png), and WebP (.webp) images are supported.',
      byteSize: file.size,
      mimeType: mime,
    };
  }

  const maxBytes = MAX_IMAGE_BYTES_BY_PURPOSE[purpose];
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected file is empty (0 bytes).',
      byteSize: file.size,
      mimeType: mime,
    };
  }
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `Image size (${formatBytes(file.size)}) exceeds the ${formatBytes(maxBytes)} limit.`,
      byteSize: file.size,
      mimeType: mime,
    };
  }

  // Read natural pixel dimensions when running in a browser DOM
  let width: number | undefined;
  let height: number | undefined;
  if (
    typeof window !== 'undefined' &&
    typeof URL !== 'undefined' &&
    typeof URL.createObjectURL === 'function'
  ) {
    const objectUrl = URL.createObjectURL(file);
    try {
      const dims = await new Promise<{ width: number; height: number } | null>((resolve) => {
        const img = new window.Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve(null);
        img.src = objectUrl;
      });
      if (!dims || dims.width <= 0 || dims.height <= 0) {
        return {
          valid: false,
          error: 'Could not decode image dimensions. The file may be corrupted.',
          byteSize: file.size,
          mimeType: mime,
        };
      }
      width = dims.width;
      height = dims.height;
      if (width < 64 || height < 64) {
        return {
          valid: false,
          width,
          height,
          error: `Image resolution (${width}x${height}) is too small; minimum 64x64 px required.`,
          byteSize: file.size,
          mimeType: mime,
        };
      }
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  return {
    valid: true,
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    byteSize: file.size,
    mimeType: mime,
  };
}

/**
 * Uploads binary payload to presigned S3 PUT URL using XMLHttpRequest so upload
 * byte progress events and AbortSignal cancellation work identically across browsers.
 */
export function putToPresignedUrl(params: {
  uploadUrl: string;
  file: File;
  requiredHeaders: Record<string, string>;
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { uploadUrl, file, requiredHeaders, onProgress, signal } = params;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);

    for (const [key, val] of Object.entries(requiredHeaders)) {
      // Browsers manage Content-Length automatically; setting it triggers Refused unsafe header warning
      if (key.toLowerCase() === 'content-length') continue;
      xhr.setRequestHeader(key, val);
    }

    const abortHandler = () => {
      xhr.abort();
      reject(new DOMException('Upload cancelled by user', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Upload cancelled by user', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', abortHandler, { once: true });
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', abortHandler);
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Object storage rejected upload (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', abortHandler);
      reject(new Error('Network error during direct S3 upload.'));
    };

    xhr.onabort = () => {
      signal?.removeEventListener('abort', abortHandler);
      reject(new DOMException('Upload cancelled by user', 'AbortError'));
    };

    xhr.send(file);
  });
}

/**
 * Shared DRY upload orchestrator for both PROFILE_AVATAR and PORTFOLIO_IMAGE:
 * 1. POST /api/v1/media/uploads/initiate
 * 2. Direct PUT to presigned S3 URL with progress & abort cancellation
 * 3. POST /api/v1/media/uploads/:uploadId/complete
 * 4. Poll GET /api/v1/media/:mediaId until READY (ACTIVE) or REJECTED/FAILED
 */
export async function executeMediaUploadFlow(params: {
  file: File;
  purpose: 'PROFILE_AVATAR' | 'PORTFOLIO_IMAGE';
  portfolioId?: string;
  token?: string | null;
  signal?: AbortSignal;
  pollIntervalMs?: number;
  pollTimeoutMs?: number;
  onStateChange?: (state: UploadProgressState) => void;
}): Promise<MediaAssetResponse> {
  const {
    file,
    purpose,
    portfolioId,
    token,
    signal,
    pollIntervalMs = 800,
    pollTimeoutMs = 45_000,
    onStateChange,
  } = params;

  onStateChange?.({ stage: 'UPLOADING', percent: 5 });

  // 1. Initiate upload session
  const initRes = await fetch('/api/v1/media/uploads/initiate', {
    method: 'POST',
    headers: buildAuthHeaders(token, true),
    ...(signal ? { signal } : {}),
    body: JSON.stringify({
      originalName: file.name,
      mimeType: file.type,
      byteSize: file.size,
      mediaType: 'IMAGE',
      purpose,
      ...(portfolioId ? { portfolioId } : {}),
    }),
  });

  if (!initRes.ok) {
    throw new Error(await parseErrorDetail(initRes, 'Failed to initiate upload'));
  }

  const initiated: InitiateUploadResult = await initRes.json();

  // 2. Direct PUT to S3 presigned URL
  await putToPresignedUrl({
    uploadUrl: initiated.uploadUrl,
    file,
    requiredHeaders: initiated.requiredHeaders,
    ...(signal ? { signal } : {}),
    onProgress: (pct) => {
      onStateChange?.({
        stage: 'UPLOADING',
        percent: Math.max(5, Math.min(95, pct)),
        assetId: initiated.assetId,
      });
    },
  });

  onStateChange?.({
    stage: 'SCANNING',
    percent: 96,
    assetId: initiated.assetId,
  });

  // 3. Complete & verify upload
  const completeRes = await fetch(`/api/v1/media/uploads/${initiated.uploadId}/complete`, {
    method: 'POST',
    headers: buildAuthHeaders(token, true),
    ...(signal ? { signal } : {}),
    body: JSON.stringify({}),
  });

  if (!completeRes.ok) {
    throw new Error(await parseErrorDetail(completeRes, 'Upload verification failed'));
  }

  const deadline = Date.now() + pollTimeoutMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) {
      throw new DOMException('Upload cancelled by user', 'AbortError');
    }

    const assetRes = await fetch(`/api/v1/media/${initiated.assetId}`, {
      method: 'GET',
      headers: buildAuthHeaders(token, false),
      ...(signal ? { signal } : {}),
    });

    if (!assetRes.ok) {
      throw new Error(await parseErrorDetail(assetRes, 'Failed to check media processing state'));
    }

    const asset: MediaAssetResponse = await assetRes.json();
    if (asset.status === 'ACTIVE') {
      onStateChange?.({
        stage: 'READY',
        percent: 100,
        assetId: asset.id,
        asset,
      });
      return asset;
    }

    if (asset.status === 'REJECTED_INVALID' || asset.status === 'DELETED') {
      throw new Error(
        asset.failureReason ||
          'Uploaded file was rejected by security scanning or format validation.',
      );
    }

    onStateChange?.({
      stage: asset.processingStage || 'SCANNING',
      percent: asset.processingStage === 'PROCESSING' ? 98 : 96,
      assetId: asset.id,
      asset,
    });

    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }

  throw new Error('Media scanning is taking longer than expected. Refresh momentarily to confirm.');
}

export async function bindAvatarToUser(
  mediaId: string,
  token?: string | null,
): Promise<UserResponse> {
  const res = await fetch('/api/v1/users/me', {
    method: 'PATCH',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify({ avatarMediaId: mediaId }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to bind avatar to profile'));
  }
  const updated: UserResponse = await res.json();
  apiClient.clearMeCache();
  return updated;
}

export async function removeUserAvatar(token?: string | null): Promise<UserResponse> {
  const res = await fetch('/api/v1/users/me/avatar', {
    method: 'DELETE',
    headers: buildAuthHeaders(token, false),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to remove avatar'));
  }
  const updated: UserResponse = await res.json();
  apiClient.clearMeCache();
  return updated;
}

export async function bindBannerToUser(
  mediaId: string,
  token?: string | null,
): Promise<UserResponse> {
  const res = await fetch('/api/v1/users/me', {
    method: 'PATCH',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify({ bannerMediaAssetId: mediaId }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to bind profile banner'));
  }
  const updated: UserResponse = await res.json();
  apiClient.clearMeCache();
  return updated;
}

export async function removeProfileBanner(
  token?: string | null,
): Promise<{ deleted: boolean; mediaId: string | null; bannerMediaAssetId: null }> {
  const res = await fetch('/api/v1/profiles/banner', {
    method: 'DELETE',
    headers: buildAuthHeaders(token, false),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to remove profile banner'));
  }
  apiClient.clearMeCache();
  return res.json();
}

/**
 * Orchestrates PROFILE_BANNER S3 upload via:
 * 1. POST /api/v1/profiles/banner/upload-url
 * 2. Direct PUT to presigned S3 URL
 * 3. POST /api/v1/profiles/banner/:mediaId/confirm
 * 4. Poll GET /api/v1/media/:mediaId until ACTIVE
 */
export async function executeBannerUploadFlow(params: {
  file: File;
  token?: string | null | undefined;
  signal?: AbortSignal | undefined;
  pollIntervalMs?: number | undefined;
  pollTimeoutMs?: number | undefined;
  onStateChange?: ((state: UploadProgressState) => void) | undefined;
}): Promise<MediaAssetResponse> {
  const {
    file,
    token,
    signal,
    pollIntervalMs = 800,
    pollTimeoutMs = 45_000,
    onStateChange,
  } = params;

  onStateChange?.({ stage: 'UPLOADING', percent: 5 });

  const initRes = await fetch('/api/v1/profiles/banner/upload-url', {
    method: 'POST',
    headers: buildAuthHeaders(token, true),
    ...(signal ? { signal } : {}),
    body: JSON.stringify({
      originalName: file.name,
      mimeType: file.type,
      byteSize: file.size,
    }),
  });

  if (!initRes.ok) {
    throw new Error(await parseErrorDetail(initRes, 'Failed to initiate banner upload'));
  }

  const initiated: InitiateUploadResult = await initRes.json();

  await putToPresignedUrl({
    uploadUrl: initiated.uploadUrl,
    file,
    requiredHeaders: initiated.requiredHeaders,
    ...(signal ? { signal } : {}),
    onProgress: (pct) => {
      onStateChange?.({
        stage: 'UPLOADING',
        percent: Math.max(5, Math.min(95, pct)),
        assetId: initiated.assetId,
      });
    },
  });

  onStateChange?.({
    stage: 'SCANNING',
    percent: 96,
    assetId: initiated.assetId,
  });

  const confirmRes = await fetch(
    `/api/v1/profiles/banner/${encodeURIComponent(initiated.assetId)}/confirm`,
    {
      method: 'POST',
      headers: buildAuthHeaders(token, true),
      ...(signal ? { signal } : {}),
      body: JSON.stringify({}),
    },
  );

  if (!confirmRes.ok) {
    throw new Error(await parseErrorDetail(confirmRes, 'Banner upload confirmation failed'));
  }

  const deadline = Date.now() + pollTimeoutMs;
  while (Date.now() < deadline) {
    if (signal?.aborted) {
      throw new DOMException('Upload cancelled by user', 'AbortError');
    }

    const assetRes = await fetch(`/api/v1/media/${encodeURIComponent(initiated.assetId)}`, {
      method: 'GET',
      headers: buildAuthHeaders(token, false),
      ...(signal ? { signal } : {}),
    });

    if (!assetRes.ok) {
      throw new Error(await parseErrorDetail(assetRes, 'Failed to check banner processing status'));
    }

    const asset: MediaAssetResponse = await assetRes.json();
    if (asset.status === 'ACTIVE') {
      onStateChange?.({
        stage: 'READY',
        percent: 100,
        assetId: asset.id,
        asset,
      });
      return asset;
    }

    if (asset.status === 'REJECTED_INVALID' || asset.status === 'DELETED') {
      throw new Error(
        asset.failureReason ||
          'Uploaded banner image was rejected by security scanning or validation.',
      );
    }

    onStateChange?.({
      stage: asset.processingStage || 'SCANNING',
      percent: asset.processingStage === 'PROCESSING' ? 98 : 96,
      assetId: asset.id,
      asset,
    });

    await new Promise((r) => setTimeout(r, pollIntervalMs));
  }

  throw new Error(
    'Banner processing is taking longer than expected. Refresh momentarily to verify.',
  );
}

export async function deleteMediaAsset(
  mediaId: string,
  token?: string | null,
): Promise<{ deleted: boolean }> {
  const res = await fetch(`/api/v1/media/${mediaId}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(token, false),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to delete media asset'));
  }
  return res.json();
}

export async function attachMediaToPortfolio(
  portfolioItemId: string,
  mediaAssetId: string,
  displayOrder: number,
  token?: string | null,
): Promise<PortfolioMediaResponse> {
  const res = await fetch(`/api/v1/portfolio/items/${portfolioItemId}/media`, {
    method: 'POST',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify({ mediaAssetId, displayOrder }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to attach image to portfolio item'));
  }
  return res.json();
}

export async function reorderPortfolioMediaItems(
  portfolioItemId: string,
  items: Array<{ id: string; displayOrder: number }>,
  token?: string | null,
): Promise<void> {
  const res = await fetch(`/api/v1/portfolio/items/${portfolioItemId}/media/reorder`, {
    method: 'PUT',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify({ items }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to save portfolio image order'));
  }
}

export async function detachPortfolioMediaItem(
  portfolioItemId: string,
  mediaAssetId: string,
  token?: string | null,
): Promise<void> {
  const res = await fetch(`/api/v1/portfolio/items/${portfolioItemId}/media/${mediaAssetId}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(token, false),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to detach image from portfolio item'));
  }
}

export async function updatePortfolioVisibility(
  portfolioItemId: string,
  visibility: 'PUBLIC' | 'UNLISTED' | 'PRIVATE',
  token?: string | null,
): Promise<PortfolioItemResponse> {
  const res = await fetch(`/api/v1/portfolio/items/${portfolioItemId}`, {
    method: 'PUT',
    headers: buildAuthHeaders(token, true),
    body: JSON.stringify({ visibility }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorDetail(res, 'Failed to update portfolio visibility'));
  }
  return res.json();
}
