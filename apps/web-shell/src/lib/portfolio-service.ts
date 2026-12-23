import type {
  CreatePortfolioItemInput,
  DiscoverResponse,
  MediaAssetResponse,
  MediaType,
  ModuleDProfileCard,
  PortfolioItemResponse,
  PublicProfileResponse,
  UpdatePortfolioItemInput,
} from '@creatorconnect/contracts';
import { apiClient, ApiError } from './api-client';
import { discoveryService } from './discovery-service';
import type { InitiateUploadResult } from './media-upload';
import { estimateEtaSeconds } from './portfolio-utils';

export interface OwnerPortfolioResult {
  items: PortfolioItemResponse[];
  quotaUsed: number;
  /**
   * Backend GET /api/v1/portfolio/users/:id currently returns PortfolioItemResponse[]
   * without plan quota metadata. `quotaLimit` stays null unless a backend quota endpoint
   * or header provides it—zero invented limits.
   */
  quotaLimit: number | null;
}

export interface PublicPortfolioShowcaseResult {
  profile: PublicProfileResponse;
  items: PortfolioItemResponse[];
}

export interface UploadPortfolioMediaOptions {
  file: File;
  mediaType: MediaType;
  title: string;
  description?: string | undefined;
  visibility: 'PUBLIC' | 'UNLISTED' | 'PRIVATE';
  tags?: string[] | undefined;
  token?: string | null | undefined;
  signal?: AbortSignal | undefined;
  onProgress?:
    ((info: { loadedBytes: number; percent: number; etaSeconds: number }) => void) | undefined;
  onProcessing?: ((assetId: string) => void) | undefined;
}

/**
 * Bounded exponential backoff polling: 1s -> 2s -> 4s -> 8s -> 8s -> 8s (max 6 attempts).
 */
export async function pollMediaAssetUntilReady(
  assetId: string,
  token?: string | null,
  signal?: AbortSignal,
): Promise<MediaAssetResponse> {
  const backoffDelaysMs = [1000, 2000, 4000, 8000, 8000, 8000];

  for (let attempt = 0; attempt < backoffDelaysMs.length; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Upload polling cancelled', 'AbortError');
    }

    const asset = await apiClient.get<MediaAssetResponse>(
      `/api/v1/media/${encodeURIComponent(assetId)}`,
      {
        token,
        ...(signal ? { signal } : {}),
      },
    );

    if (asset.status === 'ACTIVE') {
      return asset;
    }

    if (asset.status === 'REJECTED_INVALID' || asset.status === 'DELETED') {
      throw new Error(asset.failureReason || 'Media failed security scan or format validation.');
    }

    if (attempt < backoffDelaysMs.length - 1) {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, backoffDelaysMs[attempt]!);
        signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            reject(new DOMException('Upload polling cancelled', 'AbortError'));
          },
          { once: true },
        );
      });
    }
  }

  throw new Error('Asset is still processing. Refresh your portfolio shortly to see completion.');
}

function putWithEtaTracking(params: {
  uploadUrl: string;
  file: File;
  requiredHeaders: Record<string, string>;
  signal?: AbortSignal | undefined;
  onProgress?:
    ((info: { loadedBytes: number; percent: number; etaSeconds: number }) => void) | undefined;
}): Promise<void> {
  const { uploadUrl, file, requiredHeaders, signal, onProgress } = params;
  const startedAtMs = Date.now();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);

    for (const [key, val] of Object.entries(requiredHeaders)) {
      if (key.toLowerCase() === 'content-length') continue;
      xhr.setRequestHeader(key, val);
    }

    const onAbort = () => {
      xhr.abort();
      reject(new DOMException('Upload cancelled by user', 'AbortError'));
    };

    if (signal) {
      if (signal.aborted) {
        reject(new DOMException('Upload cancelled by user', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.upload.onprogress = (evt) => {
      if (!evt.lengthComputable || evt.total <= 0) return;
      const elapsedSec = (Date.now() - startedAtMs) / 1000;
      const percent = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
      const etaSeconds = estimateEtaSeconds(evt.loaded, evt.total, elapsedSec);
      onProgress?.({ loadedBytes: evt.loaded, percent, etaSeconds });
    };

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.({ loadedBytes: file.size, percent: 100, etaSeconds: 0 });
        resolve();
      } else if (xhr.status === 403) {
        const err = new Error('Upload URL expired — retry from byte 0');
        (err as { code?: string }).code = 'UPLOAD_URL_EXPIRED';
        reject(err);
      } else {
        reject(new Error(`Object storage rejected upload (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Network error during direct S3 upload.'));
    };

    xhr.onabort = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new DOMException('Upload cancelled by user', 'AbortError'));
    };

    xhr.send(file);
  });
}

export const portfolioService = {
  async listOwnerItems(userId: string, token?: string | null): Promise<OwnerPortfolioResult> {
    const items = await apiClient.get<PortfolioItemResponse[]>(
      `/api/v1/portfolio/users/${encodeURIComponent(userId)}`,
      { token },
    );
    const sorted = [...items].sort((a, b) => a.displayOrder - b.displayOrder);
    return {
      items: sorted,
      quotaUsed: sorted.length,
      quotaLimit: null,
    };
  },

  async getPublicShowcaseBySlug(
    slug: string,
    token?: string | null,
  ): Promise<PublicPortfolioShowcaseResult> {
    const { profile } = await discoveryService.getPublicProfileBySlugOrId(slug, token);
    const rawItems = await apiClient.get<PortfolioItemResponse[]>(
      `/api/v1/portfolio/users/${encodeURIComponent(profile.userId)}`,
      { token },
    );
    const publicItems = rawItems
      .filter((item) => item.visibility === 'PUBLIC')
      .sort((a, b) => a.displayOrder - b.displayOrder);

    return {
      profile,
      items: publicItems,
    };
  },

  async getItem(itemId: string, token?: string | null): Promise<PortfolioItemResponse> {
    return apiClient.get<PortfolioItemResponse>(
      `/api/v1/portfolio/items/${encodeURIComponent(itemId)}`,
      { token },
    );
  },

  async createItem(
    input: CreatePortfolioItemInput,
    token?: string | null,
  ): Promise<PortfolioItemResponse> {
    return apiClient.post<PortfolioItemResponse>('/api/v1/portfolio/items', input, { token });
  },

  async updateItem(
    itemId: string,
    input: UpdatePortfolioItemInput,
    token?: string | null,
  ): Promise<PortfolioItemResponse> {
    return apiClient.put<PortfolioItemResponse>(
      `/api/v1/portfolio/items/${encodeURIComponent(itemId)}`,
      input,
      { token },
    );
  },

  async deleteItem(itemId: string, token?: string | null): Promise<void> {
    await apiClient.delete(`/api/v1/portfolio/items/${encodeURIComponent(itemId)}`, { token });
  },

  /**
   * Pins a portfolio item to hero slot (displayOrder: 0) via /api/v1/portfolio/items/reorder.
   */
  async pinHeroItem(
    items: readonly PortfolioItemResponse[],
    targetItemId: string,
    token?: string | null,
  ): Promise<void> {
    const target = items.find((it) => it.id === targetItemId);
    if (!target) return;
    const others = items.filter((it) => it.id !== targetItemId);
    const reordered = [target, ...others].map((it, index) => ({
      id: it.id,
      displayOrder: index,
    }));
    await apiClient.put('/api/v1/portfolio/items/reorder', { items: reordered }, { token });
  },

  async searchVerifiedBrands(query: string, token?: string | null): Promise<ModuleDProfileCard[]> {
    const res = await apiClient.get<DiscoverResponse>('/api/v1/discover', {
      token,
      params: {
        role: 'BRAND',
        verifiedOnly: true,
        limit: 25,
      },
    });
    const q = query.trim().toLowerCase();
    return (res.items || []).filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.handle.toLowerCase().includes(q) ||
        (item.city || '').toLowerCase().includes(q)
      );
    });
  },

  /**
   * Full direct S3 media portfolio upload pipeline:
   * 1. Create draft portfolio item (PRIVATE initially if asset still scanning)
   * 2. POST /api/v1/media/uploads/initiate (purpose: 'PORTFOLIO_IMAGE')
   * 3. Direct PUT via XHR with speed & ETA progress tracking
   * 4. POST /api/v1/media/uploads/:uploadId/complete
   * 5. Bounded backoff poll GET /api/v1/media/:assetId until ACTIVE
   * 6. POST /api/v1/portfolio/items/:itemId/media + update visibility if requested
   */
  async uploadAndCreatePortfolioItem(
    options: UploadPortfolioMediaOptions,
  ): Promise<{ asset: MediaAssetResponse; item: PortfolioItemResponse }> {
    const {
      file,
      mediaType,
      title,
      description,
      visibility,
      tags,
      token,
      signal,
      onProgress,
      onProcessing,
    } = options;

    const draftItem = await this.createItem(
      {
        title: title.trim(),
        ...(description?.trim() ? { description: description.trim() } : {}),
        visibility: 'PRIVATE',
        ...(tags && tags.length > 0 ? { tags } : {}),
      },
      token,
    );

    const initiated = await apiClient.post<InitiateUploadResult>(
      '/api/v1/media/uploads/initiate',
      {
        originalName: file.name,
        mimeType: file.type || 'application/octet-stream',
        byteSize: file.size,
        mediaType,
        purpose: 'PORTFOLIO_IMAGE',
        portfolioId: draftItem.id,
      },
      { token, ...(signal ? { signal } : {}) },
    );

    await putWithEtaTracking({
      uploadUrl: initiated.uploadUrl,
      file,
      requiredHeaders: initiated.requiredHeaders,
      signal,
      onProgress,
    });

    onProcessing?.(initiated.assetId);

    await apiClient.post<MediaAssetResponse>(
      `/api/v1/media/uploads/${encodeURIComponent(initiated.uploadId)}/complete`,
      {},
      { token, ...(signal ? { signal } : {}) },
    );

    const readyAsset = await pollMediaAssetUntilReady(initiated.assetId, token, signal);

    await apiClient.post(
      `/api/v1/portfolio/items/${encodeURIComponent(draftItem.id)}/media`,
      {
        mediaAssetId: readyAsset.id,
        displayOrder: 0,
      },
      { token },
    );

    let finalItem = draftItem;
    if (visibility !== 'PRIVATE') {
      finalItem = await this.updateItem(draftItem.id, { visibility }, token);
    } else {
      finalItem = await this.getItem(draftItem.id, token);
    }

    return {
      asset: readyAsset,
      item: finalItem,
    };
  },

  isQuotaLimitError(err: unknown): boolean {
    if (err instanceof ApiError) {
      return err.status === 403 && /quota|limit/i.test(err.message);
    }
    return false;
  },
};
