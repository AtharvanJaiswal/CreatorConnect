import { describe, it, expect, vi } from 'vitest';
import { AvatarUrlResolver, computeSafeMediaUrlCacheTtl } from './avatar-url.resolver.js';

describe('AvatarUrlResolver', () => {
  it('computes Redis media URL cache TTL bounded by min(presignExpiry - 60, 1800)', () => {
    expect(computeSafeMediaUrlCacheTtl(900)).toBe(840);
    expect(computeSafeMediaUrlCacheTtl(3600)).toBe(1800);
    expect(computeSafeMediaUrlCacheTtl(45)).toBe(0);
  });

  it('performs O(1) batch MediaAsset lookup with zero N+1 queries, prefers thumbnailKey, and falls back gracefully', async () => {
    const findMany = vi.fn().mockResolvedValue([
      {
        id: 'media-thumb',
        status: 'ACTIVE',
        storageKey: 'profiles/u1/avatar/media-thumb/orig.webp',
        thumbnailKey: 'profiles/u1/avatar/media-thumb/thumb.webp',
        storageProvider: 'S3',
      },
      {
        id: 'media-orig-only',
        status: 'ACTIVE',
        storageKey: 'profiles/u2/avatar/media-orig-only.png',
        thumbnailKey: null,
        storageProvider: 'S3',
      },
      {
        id: 'media-quarantined',
        status: 'QUARANTINED',
        storageKey: 'quarantine/u3/q.png',
        thumbnailKey: null,
        storageProvider: 'S3',
      },
      {
        id: 'media-broken-signer',
        status: 'ACTIVE',
        storageKey: 'profiles/u4/avatar/broken.png',
        thumbnailKey: null,
        storageProvider: 'S3',
      },
    ]);

    const getSignedReadUrl = vi.fn(async (key: string) => {
      if (key.includes('broken')) {
        throw new Error('S3 presign failure');
      }
      return `https://s3.ap-south-1.amazonaws.com/bucket/${key}?X-Amz-Signature=sig`;
    });

    const mgetMediaReadUrls = vi.fn().mockResolvedValue(new Map());
    const setMediaReadUrls = vi.fn().mockResolvedValue(undefined);

    const resolver = new AvatarUrlResolver({
      prisma: { mediaAsset: { findMany } } as any,
      mediaSvc: { getSignedReadUrl } as any,
      cache: { mgetMediaReadUrls, setMediaReadUrls } as any,
    });

    const resolved = await resolver.resolveAvatarUrlMap(
      [
        { userId: 'u1', avatarMediaId: 'media-thumb', avatarUrl: null },
        { userId: 'u1-dup', avatarMediaId: 'media-thumb', avatarUrl: null },
        { userId: 'u2', avatarMediaId: 'media-orig-only', avatarUrl: null },
        { userId: 'u3', avatarMediaId: 'media-quarantined', avatarUrl: null },
        { userId: 'u4', avatarMediaId: 'media-broken-signer', avatarUrl: null },
        { userId: 'u5', avatarMediaId: null, avatarUrl: null },
        {
          userId: 'u6',
          avatarMediaId: null,
          avatarUrl: 'https://cdn.example.com/legacy-avatar.jpg',
        },
        { userId: 'u7', avatarMediaId: 'media-missing', avatarUrl: null },
      ],
      { ttlSeconds: 900, preferThumbnail: true },
    );

    // Strictly ONE Prisma batch query across all missing mediaIds
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: {
        id: {
          in: [
            'media-thumb',
            'media-orig-only',
            'media-quarantined',
            'media-broken-signer',
            'media-missing',
          ],
        },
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

    // Deduped signing: u1 and u1-dup share 1 signing call for thumbnailKey
    expect(resolved.get('u1')).toContain('profiles/u1/avatar/media-thumb/thumb.webp');
    expect(resolved.get('u1-dup')).toBe(resolved.get('u1'));
    expect(resolved.get('u2')).toContain('profiles/u2/avatar/media-orig-only.png');
    expect(resolved.get('u3')).toBeNull();
    expect(resolved.get('u4')).toBeNull();
    expect(resolved.get('u5')).toBeNull();
    expect(resolved.get('u6')).toBe('https://cdn.example.com/legacy-avatar.jpg');
    expect(resolved.get('u7')).toBeNull();

    // Presigned URLs cached with bounded TTL (840s for 900s presign)
    expect(setMediaReadUrls).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          mediaId: 'media-thumb',
          variant: 'thumb',
        }),
        expect.objectContaining({
          mediaId: 'media-orig-only',
          variant: 'orig',
        }),
      ]),
      840,
    );
  });

  it('serves cached media URLs from Redis without re-signing and invalidates discovery/media caches on update', async () => {
    const findMany = vi.fn();
    const getSignedReadUrl = vi.fn();
    const mgetMediaReadUrls = vi
      .fn()
      .mockResolvedValue(new Map([['media-cached:thumb', 'https://s3.local/cached-thumb.webp']]));
    const invalidateDiscoveryCaches = vi.fn().mockResolvedValue(undefined);
    const invalidateMediaUrls = vi.fn().mockResolvedValue(undefined);
    const invalidateUser = vi.fn().mockResolvedValue(true);

    const resolver = new AvatarUrlResolver({
      prisma: { mediaAsset: { findMany } } as any,
      mediaSvc: { getSignedReadUrl } as any,
      cache: {
        mgetMediaReadUrls,
        setMediaReadUrls: vi.fn(),
        invalidateDiscoveryCaches,
        invalidateMediaUrls,
        invalidateUser,
      } as any,
    });

    const url = await resolver.resolveAvatarUrl({
      avatarMedia: {
        id: 'media-cached',
        status: 'ACTIVE',
        storageKey: 'profiles/u1/avatar/media-cached/orig.webp',
        thumbnailKey: 'profiles/u1/avatar/media-cached/thumb.webp',
        storageProvider: 'S3',
      },
      avatarUrl: null,
    });

    expect(url).toBe('https://s3.local/cached-thumb.webp');
    expect(findMany).not.toHaveBeenCalled();
    expect(getSignedReadUrl).not.toHaveBeenCalled();

    await resolver.invalidateAvatarCaches({
      mediaId: 'media-cached',
      userId: 'u1',
      supabaseAuthId: 'sub-u1',
    });

    expect(invalidateDiscoveryCaches).toHaveBeenCalledTimes(1);
    expect(invalidateMediaUrls).toHaveBeenCalledWith('media-cached');
    expect(invalidateUser).toHaveBeenCalledWith('u1', 'sub-u1');
  });
});
