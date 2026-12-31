import { describe, it, expect, vi } from 'vitest';
import { DiscoveryService } from './discovery.service.js';
import { DiscoveryModuleDService } from './discovery.module-d.service.js';
import { AvatarUrlResolver } from '../media/avatar-url.resolver.js';
import { toPublicUserSummary } from './public-user-summary.mapper.js';

describe('Discovery Avatar Resolution & Public User Summary Mapper', () => {
  it('maps normalized PublicUserSummary identically across creators and brands', () => {
    const creator = toPublicUserSummary({
      id: 'user-1',
      firstName: 'Atharvan',
      lastName: 'Jaiswal',
      email: '24f3000587@example.com',
      isVerified: true,
      resolvedAvatarUrl: 'https://s3.ap-south-1.amazonaws.com/bucket/thumb.webp?sig=1',
    });
    expect(creator).toEqual({
      userId: 'user-1',
      displayName: 'Atharvan Jaiswal',
      handle: '@24f3000587',
      role: 'CREATOR',
      avatarUrl: 'https://s3.ap-south-1.amazonaws.com/bucket/thumb.webp?sig=1',
      isVerified: true,
    });

    const brand = toPublicUserSummary({
      id: 'brand-1',
      email: 'ops@acmecorp.in',
      companyName: 'Acme Corp',
      isBrand: true,
      isVerified: false,
      resolvedAvatarUrl: null,
    });
    expect(brand).toEqual({
      userId: 'brand-1',
      displayName: 'Acme Corp',
      handle: '@ops',
      role: 'BRAND',
      avatarUrl: null,
      isVerified: false,
    });
  });

  it('batch-resolves S3 avatarMediaId URLs in DiscoveryService.searchCreators without N+1 queries', async () => {
    const creatorWithAvatarUserId = '11111111-1111-4111-8111-111111111111';
    const creatorNoAvatarUserId = '22222222-2222-4222-8222-222222222222';
    const mediaAssetId = '33333333-3333-4333-8333-333333333333';

    const mockRepo = {
      searchCreators: vi.fn().mockResolvedValue([
        {
          id: 'cp-1',
          user_id: creatorWithAvatarUserId,
          first_name: 'Atharvan',
          last_name: 'Jaiswal',
          avatar_url: null,
          avatar_media_id: mediaAssetId,
          tagline: 'Creator Filmmaker',
          bio: 'Bio',
          location_country: 'IN',
          location_city: 'Mumbai',
          is_remote: true,
          starting_rate: 15000,
          currency: 'INR',
          visibility: 'PUBLIC',
          is_verified: true,
          completion_score: 90,
          created_at: new Date('2026-12-01T00:00:00Z'),
          updated_at: new Date('2026-12-01T00:00:00Z'),
        },
        {
          id: 'cp-2',
          user_id: creatorNoAvatarUserId,
          first_name: 'NoPic',
          last_name: 'User',
          avatar_url: null,
          avatar_media_id: null,
          tagline: 'Creator Editor',
          bio: 'Bio 2',
          location_country: 'IN',
          location_city: 'Delhi',
          is_remote: true,
          starting_rate: 10000,
          currency: 'INR',
          visibility: 'PUBLIC',
          is_verified: false,
          completion_score: 60,
          created_at: new Date('2026-12-01T00:00:00Z'),
          updated_at: new Date('2026-12-01T00:00:00Z'),
        },
      ]),
    };

    const mediaAssetFindMany = vi.fn().mockResolvedValue([
      {
        id: mediaAssetId,
        status: 'ACTIVE',
        storageKey: `profiles/${creatorWithAvatarUserId}/avatar/${mediaAssetId}.webp`,
        thumbnailKey: `profiles/${creatorWithAvatarUserId}/avatar/${mediaAssetId}/thumb.webp`,
        storageProvider: 'S3',
      },
    ]);

    const mockPrisma = {
      creatorProfileCategory: { findMany: vi.fn().mockResolvedValue([]) },
      userSkill: { findMany: vi.fn().mockResolvedValue([]) },
      professionalProfile: { findMany: vi.fn().mockResolvedValue([]) },
      review: { groupBy: vi.fn().mockResolvedValue([]) },
      project: { groupBy: vi.fn().mockResolvedValue([]) },
      mediaAsset: { findMany: mediaAssetFindMany },
    };

    const getSignedReadUrl = vi.fn(
      async (key: string) => `https://s3.ap-south-1.amazonaws.com/cc/${key}?sig=ok`,
    );

    const resolver = new AvatarUrlResolver({
      prisma: mockPrisma as any,
      mediaSvc: { getSignedReadUrl } as any,
      cache: {
        mgetMediaReadUrls: vi.fn().mockResolvedValue(new Map()),
        setMediaReadUrls: vi.fn().mockResolvedValue(undefined),
      } as any,
    });

    const service = new DiscoveryService(mockRepo as any, mockPrisma as any, resolver);
    const res = await service.searchCreators({ limit: 20 });

    expect(mediaAssetFindMany).toHaveBeenCalledTimes(1);
    expect(getSignedReadUrl).toHaveBeenCalledTimes(1);

    const first = res.items.find((i) => i.userId === creatorWithAvatarUserId);
    const second = res.items.find((i) => i.userId === creatorNoAvatarUserId);
    expect(first?.avatarUrl).toContain(mediaAssetId);
    expect(first?.avatarUrl).toContain('/thumb.webp');
    expect(second?.avatarUrl).toBeNull();
  });

  it('resolves uploaded avatarMedia across Module D /discover, autocomplete, and /profile/:id and busts versioned cache', async () => {
    const assetId = '44444444-4444-4444-8444-444444444444';
    const usersData = [
      {
        id: 'u-with-avatar',
        firstName: 'Atharvan',
        lastName: 'Jaiswal',
        email: '24f3000587@ds.study.iitm.ac.in',
        avatarUrl: null,
        avatarMediaId: assetId,
        avatarMedia: {
          id: assetId,
          status: 'ACTIVE',
          storageKey: `profiles/u-with-avatar/avatar/${assetId}.webp`,
          thumbnailKey: `profiles/u-with-avatar/avatar/${assetId}/thumb.webp`,
          storageProvider: 'S3',
        },
        creatorProfile: {
          isVerified: true,
          locationCity: 'Mumbai',
          locationCountry: 'IN',
          startingRate: 15000,
          bio: 'Creator bio',
          categories: [],
          socialLinks: [],
        },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
      {
        id: 'u-no-avatar',
        firstName: 'Initials',
        lastName: 'Only',
        email: 'nopic@example.com',
        avatarUrl: null,
        avatarMediaId: null,
        avatarMedia: null,
        creatorProfile: {
          isVerified: false,
          locationCity: 'Delhi',
          locationCountry: 'IN',
          startingRate: 5000,
          bio: '',
          categories: [],
          socialLinks: [],
        },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
    ];

    const mockPrisma = {
      user: {
        findMany: vi.fn().mockResolvedValue(usersData),
        findFirst: vi.fn().mockResolvedValue(usersData[0]),
      },
    };

    const resolver = new AvatarUrlResolver({
      prisma: mockPrisma as any,
      mediaSvc: {
        getSignedReadUrl: vi.fn(
          async (key: string) => `https://s3.ap-south-1.amazonaws.com/cc/${key}?sig=live`,
        ),
      } as any,
      cache: {
        mgetMediaReadUrls: vi.fn().mockResolvedValue(new Map()),
        setMediaReadUrls: vi.fn().mockResolvedValue(undefined),
      } as any,
    });

    const mockCache = {
      getDiscoveryCacheVersion: vi.fn().mockResolvedValue('7'),
      getClient: vi.fn().mockReturnValue(null),
      isRedisConnected: vi.fn().mockReturnValue(false),
    };

    const moduleD = new DiscoveryModuleDService(mockPrisma as any, resolver, mockCache as any);

    const discoverRes = await moduleD.discover({ limit: 20 });
    expect(discoverRes.items[0]?.avatarUrl).toContain(assetId);
    expect(discoverRes.items[0]?.avatarUrl).toContain('/thumb.webp');
    expect(discoverRes.items[1]?.avatarUrl).toBeNull();
    expect(mockCache.getDiscoveryCacheVersion).toHaveBeenCalledTimes(1);

    const autoRes = await moduleD.autocomplete('atharvan');
    expect(autoRes.profiles[0]?.avatarUrl).toContain(assetId);
    expect(autoRes.profiles[1]?.avatarUrl).toBeNull();

    const pubRes = await moduleD.getPublicProfile('u-with-avatar');
    expect(pubRes.avatarUrl).toContain(`${assetId}.webp`);
    expect(pubRes.avatarUrl).not.toContain('/thumb.webp');
  });
});
