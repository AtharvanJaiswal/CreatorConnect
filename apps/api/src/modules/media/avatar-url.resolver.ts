import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import { PRESIGNED_READ_TTL_SECONDS } from './storage.service.js';
import { mediaService, type MediaService } from './media.service.js';
import { redisCache, type RedisCacheService } from '../../services/redis-cache.js';

export interface AvatarMediaRecord {
  id: string;
  status: string;
  storageKey: string;
  thumbnailKey?: string | null;
  storageProvider?: string | null;
}

export interface AvatarSource {
  avatarUrl?: string | null | undefined;
  avatarMediaId?: string | null | undefined;
  avatarMedia?: AvatarMediaRecord | null | undefined;
}

export interface AvatarBatchEntry extends AvatarSource {
  userId: string;
}

export interface ResolveAvatarOptions {
  ttlSeconds?: number;
  preferThumbnail?: boolean;
}

const DEFAULT_AVATAR_PRESIGN_TTL_SECONDS = PRESIGNED_READ_TTL_SECONDS;
const MAX_MEDIA_URL_CACHE_TTL_SECONDS = 1800;

export function computeSafeMediaUrlCacheTtl(presignExpirySec: number): number {
  return Math.max(0, Math.min(Math.floor(presignExpirySec) - 60, MAX_MEDIA_URL_CACHE_TTL_SECONDS));
}

export class AvatarUrlResolver {
  private readonly prisma: PrismaClient;
  private readonly mediaSvc: MediaService;
  private readonly cache: RedisCacheService;

  constructor(deps?: {
    prisma?: PrismaClient;
    mediaSvc?: MediaService;
    cache?: RedisCacheService;
  }) {
    this.prisma = deps?.prisma || getPrismaClient();
    this.mediaSvc = deps?.mediaSvc || mediaService;
    this.cache = deps?.cache || redisCache;
  }

  /**
   * Resolves a single user's effective avatar URL cleanly from `avatarMedia` / `avatarMediaId`,
   * falling back to `avatarUrl` or `null` if missing, non-active, or signing fails.
   */
  public async resolveAvatarUrl(
    source: AvatarSource,
    options?: ResolveAvatarOptions,
  ): Promise<string | null> {
    const resolvedMap = await this.resolveAvatarUrlMap(
      [{ userId: '__single__', ...source }],
      options,
    );
    return resolvedMap.get('__single__') ?? null;
  }

  /**
   * Fetches user avatar metadata and resolves effective avatar URLs for arbitrary user IDs
   * in O(1) batched DB + Redis round-trips. Ideal for chats, community feeds, collabs, and notifications.
   */
  public async resolveAvatarUrlMapByUserIds(
    userIds: ReadonlyArray<string>,
    options?: ResolveAvatarOptions,
  ): Promise<Map<string, string | null>> {
    const uniqueIds = Array.from(new Set(userIds.filter((id) => Boolean(id))));
    if (uniqueIds.length === 0) {
      return new Map();
    }

    try {
      const users = await this.prisma.user.findMany({
        where: { id: { in: uniqueIds } },
        select: {
          id: true,
          avatarUrl: true,
          avatarMediaId: true,
          avatarMedia: {
            select: {
              id: true,
              status: true,
              storageKey: true,
              thumbnailKey: true,
              storageProvider: true,
            },
          },
        },
      });

      return await this.resolveAvatarUrlMap(
        users.map((u) => ({
          userId: u.id,
          avatarUrl: u.avatarUrl,
          avatarMediaId: u.avatarMediaId,
          avatarMedia: u.avatarMedia,
        })),
        options,
      );
    } catch {
      return new Map();
    }
  }

  /**
   * Batch-resolves avatar URLs across a list of user records in O(1) DB queries,
   * batched Redis lookups, and concurrent S3 URL signing (`Promise.all`).
   */
  public async resolveAvatarUrlMap(
    entries: ReadonlyArray<AvatarBatchEntry>,
    options?: ResolveAvatarOptions,
  ): Promise<Map<string, string | null>> {
    const result = new Map<string, string | null>();
    if (entries.length === 0) {
      return result;
    }

    const ttlSeconds = options?.ttlSeconds ?? DEFAULT_AVATAR_PRESIGN_TTL_SECONDS;
    const preferThumbnail = options?.preferThumbnail ?? true;

    // 1. Collect inline active media records and unique missing avatarMediaIds
    const mediaById = new Map<string, AvatarMediaRecord>();
    const missingMediaIds = new Set<string>();

    for (const entry of entries) {
      if (entry.avatarMedia) {
        const inlineId = entry.avatarMedia.id || entry.avatarMediaId || `__inline_${entry.userId}`;
        mediaById.set(inlineId, { ...entry.avatarMedia, id: inlineId });
      } else if (entry.avatarMediaId) {
        missingMediaIds.add(entry.avatarMediaId);
      }
    }

    // 2. Single O(1) batch Prisma lookup for all missing mediaIds on this page
    if (missingMediaIds.size > 0) {
      try {
        const fetched = await this.prisma.mediaAsset.findMany({
          where: {
            id: { in: Array.from(missingMediaIds) },
            deletedAt: null,
          },
          select: {
            id: true,
            status: true,
            storageKey: true,
            thumbnailKey: true,
            storageProvider: true,
          },
        });
        for (const asset of fetched) {
          mediaById.set(asset.id, asset);
        }
      } catch {
        // Safe fallback: individual items fall back to entry.avatarUrl / null
      }
    }

    // 3. Identify active media items and target variant (thumb vs orig)
    const activeTargets = new Map<
      string,
      { mediaId: string; variant: 'thumb' | 'orig'; key: string; isPrivate: boolean }
    >();

    for (const media of mediaById.values()) {
      if (media.status !== 'ACTIVE') continue;
      const useThumb = Boolean(preferThumbnail && media.thumbnailKey);
      const key = useThumb ? media.thumbnailKey! : media.storageKey;
      if (!key) continue;

      const variant: 'thumb' | 'orig' = useThumb ? 'thumb' : 'orig';
      const isPrivate = media.storageProvider !== 'PUBLIC';
      activeTargets.set(media.id, { mediaId: media.id, variant, key, isPrivate });
    }

    // 4. Batched Redis lookup for pre-signed URLs
    const targetList = Array.from(activeTargets.values());
    const cachedUrls = await this.cache.mgetMediaReadUrls(
      targetList.map((t) => ({ mediaId: t.mediaId, variant: t.variant })),
    );

    const urlByMediaId = new Map<string, string | null>();
    const uncachedTargets: typeof targetList = [];

    for (const target of targetList) {
      const cached = cachedUrls.get(`${target.mediaId}:${target.variant}`);
      if (cached) {
        urlByMediaId.set(target.mediaId, cached);
      } else {
        uncachedTargets.push(target);
      }
    }

    // 5. Concurrent presigned URL resolution for cache misses (never throw for a single broken asset)
    if (uncachedTargets.length > 0) {
      const newlySigned: Array<{ mediaId: string; variant: 'thumb' | 'orig'; url: string }> = [];

      await Promise.all(
        uncachedTargets.map(async (target) => {
          try {
            const signedUrl = await this.mediaSvc.getSignedReadUrl(
              target.key,
              ttlSeconds,
              target.isPrivate,
            );
            urlByMediaId.set(target.mediaId, signedUrl);
            if (signedUrl) {
              newlySigned.push({
                mediaId: target.mediaId,
                variant: target.variant,
                url: signedUrl,
              });
            }
          } catch {
            urlByMediaId.set(target.mediaId, null);
          }
        }),
      );

      const cacheTtl = computeSafeMediaUrlCacheTtl(ttlSeconds);
      if (newlySigned.length > 0 && cacheTtl > 0) {
        void this.cache.setMediaReadUrls(newlySigned, cacheTtl);
      }
    }

    // 6. Map each entry deterministically with safe fallback to static avatarUrl or null
    for (const entry of entries) {
      const mediaId =
        entry.avatarMedia?.id ||
        entry.avatarMediaId ||
        (entry.avatarMedia ? `__inline_${entry.userId}` : null);
      if (mediaId) {
        const media = mediaById.get(mediaId);
        if (media && media.status === 'ACTIVE') {
          const signed = urlByMediaId.get(mediaId) ?? null;
          result.set(entry.userId, signed || entry.avatarUrl || null);
          continue;
        }
      }
      result.set(entry.userId, entry.avatarUrl || null);
    }

    return result;
  }

  /**
   * Clears cached avatar read URLs and bumps discovery cache version in O(1)
   * whenever an avatar is uploaded, bound, replaced, or deleted.
   */
  public async invalidateAvatarCaches(params?: {
    mediaId?: string | null | undefined;
    userId?: string | null | undefined;
    supabaseAuthId?: string | null | undefined;
  }): Promise<void> {
    const tasks: Promise<unknown>[] = [this.cache.invalidateDiscoveryCaches()];

    if (params?.mediaId) {
      tasks.push(this.cache.invalidateMediaUrls(params.mediaId));
    }
    if (params?.userId && params?.supabaseAuthId) {
      tasks.push(this.cache.invalidateUser(params.userId, params.supabaseAuthId));
    }

    await Promise.all(tasks);
  }
}

export const avatarUrlResolver = new AvatarUrlResolver();
