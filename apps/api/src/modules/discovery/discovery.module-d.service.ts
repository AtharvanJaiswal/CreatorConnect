import { getPrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type {
  DiscoverQuery,
  DiscoverResponse,
  AutocompleteResponse,
  RecommendationsResponse,
  HomeDashboardResponse,
  PublicProfileResponse,
  ConnectionRequestInput,
  ConnectionRequestResponse,
  ModuleDProfileCard,
} from '@creatorconnect/contracts';
import { redisCache, RedisCacheService } from '../../services/redis-cache.js';
import { ForbiddenError, BadRequestError, NotFoundError } from '../../errors/app-error.js';
import { AvatarUrlResolver } from '../media/avatar-url.resolver.js';
import { mediaService } from '../media/media.service.js';
import { toPublicUserSummary } from './public-user-summary.mapper.js';
import { RelationshipStateResolver } from './relationship-state.resolver.js';

const AVATAR_MEDIA_SELECT = {
  id: true,
  status: true,
  storageKey: true,
  thumbnailKey: true,
  storageProvider: true,
} as const;

export class DiscoveryModuleDService {
  private avatarResolver: AvatarUrlResolver;
  private relationshipResolver: RelationshipStateResolver;

  constructor(
    private prisma = getPrismaClient(),
    avatarResolver?: AvatarUrlResolver,
    private cache: RedisCacheService = redisCache,
    relationshipResolver?: RelationshipStateResolver,
  ) {
    this.avatarResolver =
      avatarResolver || new AvatarUrlResolver({ prisma: this.prisma, cache: this.cache });
    this.relationshipResolver = relationshipResolver || new RelationshipStateResolver(this.prisma);
  }

  private formatCompactCount(count: number): string {
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
    return String(Math.max(0, count));
  }

  private async getFollowStatsMap(
    userIds: string[],
  ): Promise<{ followers: Map<string, number>; following: Map<string, number> }> {
    const followers = new Map<string, number>();
    const following = new Map<string, number>();
    const userFollow = (this.prisma as any)?.userFollow;
    if (userIds.length === 0 || !userFollow?.groupBy) return { followers, following };

    const [followerRows, followingRows] = await Promise.all([
      Promise.resolve(
        userFollow.groupBy({
          by: ['followingId'],
          where: { followingId: { in: userIds }, status: 'ACCEPTED' },
          _count: { _all: true },
        }),
      ).catch(() => []),
      Promise.resolve(
        userFollow.groupBy({
          by: ['followerId'],
          where: { followerId: { in: userIds }, status: 'ACCEPTED' },
          _count: { _all: true },
        }),
      ).catch(() => []),
    ]);

    for (const row of followerRows as Array<{ followingId: string; _count: { _all: number } }>) {
      followers.set(row.followingId, row._count?._all ?? 0);
    }
    for (const row of followingRows as Array<{ followerId: string; _count: { _all: number } }>) {
      following.set(row.followerId, row._count?._all ?? 0);
    }

    return { followers, following };
  }

  private async attachCallerFollowing(
    items: ModuleDProfileCard[],
    callerId?: string,
  ): Promise<ModuleDProfileCard[]> {
    if (items.length === 0) return items;
    if (!callerId) {
      return items.map((item) => ({
        ...item,
        relationshipState: 'NONE' as const,
        isFollowing: false,
      }));
    }

    const relationshipMap = await this.relationshipResolver.resolveRelationshipMap(
      callerId,
      items.map((i) => i.userId || i.id),
    );

    return items.map((item) => {
      const state = relationshipMap.get(item.userId || item.id) ?? 'NONE';
      return {
        ...item,
        relationshipState: state,
        isFollowing: state === 'FOLLOWING',
      };
    });
  }

  private filterViewerAndBlocked<T extends { id: string; userId?: string | undefined }>(
    items: readonly T[],
    callerId: string | undefined,
    blockedIds: ReadonlySet<string>,
  ): T[] {
    if (!callerId && blockedIds.size === 0) {
      return [...items];
    }
    return items.filter((item) => {
      const targetId = item.userId || item.id;
      if (callerId && targetId === callerId) return false;
      if (blockedIds.has(targetId)) return false;
      return true;
    });
  }

  private async resolveUserBannerUrl(user: {
    bannerMedia?: { status: string; storageKey: string; previewKey?: string | null } | null;
  }): Promise<string> {
    if (user.bannerMedia && user.bannerMedia.status === 'ACTIVE') {
      const readKey = user.bannerMedia.previewKey || user.bannerMedia.storageKey;
      if (readKey) {
        try {
          return (await mediaService.getSignedReadUrl(readKey, 900, true)) || '';
        } catch {
          return '';
        }
      }
    }
    return '';
  }

  // --------------------------------------------------------------------------
  // 1. GET /api/v1/home/dashboard
  // --------------------------------------------------------------------------
  async getHomeDashboard(userId?: string, requestedRole?: string): Promise<HomeDashboardResponse> {
    const role = (requestedRole || 'CREATOR').toUpperCase();

    const userPromise = userId
      ? this.prisma.user
          .findUnique({
            where: { id: userId },
            include: {
              creatorProfile: true,
              brandProfile: true,
            },
          })
          .catch(() => null)
      : Promise.resolve(null);

    const recommendationsPromise = this.getRealRecommendations(role, 4, userId);

    if (role === 'BRAND') {
      const [user, recommendations, totalApplicants, activeBriefs, hiredCount, realBriefs] =
        await Promise.all([
          userPromise,
          recommendationsPromise,
          userId
            ? this.prisma.application
                .count({
                  where: { assignment: { brand: { userId } } },
                })
                .catch(() => 0)
            : Promise.resolve(0),
          userId
            ? this.prisma.assignment
                .count({
                  where: { brand: { userId }, status: 'PUBLISHED', deletedAt: null },
                })
                .catch(() => 0)
            : Promise.resolve(0),
          userId
            ? this.prisma.application
                .count({
                  where: { assignment: { brand: { userId } }, status: 'ACCEPTED' },
                })
                .catch(() => 0)
            : Promise.resolve(0),
          userId
            ? this.prisma.assignment
                .findMany({
                  where: { brand: { userId }, deletedAt: null },
                  take: 5,
                  orderBy: { createdAt: 'desc' },
                  include: { applications: true },
                })
                .catch(() => [])
            : Promise.resolve([]),
        ]);

      let completionPercentage = 100;
      let greetingName = 'Creator';
      if (user) {
        const rawName = [user.firstName, user.lastName].filter(Boolean).join(' ');
        const emailPrefix = user.email ? (user.email.split('@')[0] ?? 'Creator') : 'Creator';
        greetingName = rawName || emailPrefix;
        if (user.brandProfile) {
          completionPercentage = 100;
        }
      }

      const campaignPipeline = realBriefs.map((b) => ({
        id: b.id,
        title: b.title,
        category: 'General',
        appliedCount: b.applications?.length || 0,
        maxApplicants: 50,
        daysLeft: Math.max(
          0,
          Math.ceil((new Date(b.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)),
        ),
        budgetFormatted: `₹${b.budgetMin.toLocaleString('en-IN')}–${b.budgetMax.toLocaleString('en-IN')}`,
        status: b.status,
      }));

      return {
        role: 'BRAND',
        completionPercentage,
        greeting: `Welcome back, ${greetingName} 👋`,
        stats: {
          totalApplicants,
          activeBriefs,
          hiredCount,
        },
        recommendations,
        campaignPipeline,
        featuredCreators: recommendations,
      };
    }

    // Default to CREATOR / PROFESSIONAL / PODCASTER dashboard
    const [user, recommendations, openBriefsCount, realOpps] = await Promise.all([
      userPromise,
      recommendationsPromise,
      this.prisma.assignment
        .count({
          where: { status: 'PUBLISHED', deletedAt: null },
        })
        .catch(() => 0),
      this.prisma.assignment
        .findMany({
          where: { status: 'PUBLISHED', deletedAt: null },
          take: 5,
          orderBy: { createdAt: 'desc' },
          include: {
            brand: {
              include: {
                user: {
                  include: {
                    avatarMedia: { select: AVATAR_MEDIA_SELECT },
                  },
                },
              },
            },
          },
        })
        .catch(() => []),
    ]);

    let completionPercentage = 100;
    let greetingName = 'Creator';
    if (user) {
      const rawName = [user.firstName, user.lastName].filter(Boolean).join(' ');
      const emailPrefix = user.email ? (user.email.split('@')[0] ?? 'Creator') : 'Creator';
      greetingName = rawName || emailPrefix;
      if (role === 'CREATOR' && user.creatorProfile) {
        completionPercentage = user.creatorProfile.completionScore || 100;
      }
    }

    const brandUsers = realOpps
      .map((b) => b.brand?.user)
      .filter((u): u is NonNullable<typeof u> => Boolean(u));
    const brandAvatarMap = await this.avatarResolver.resolveAvatarUrlMap(
      brandUsers.map((u) => ({
        userId: u.id,
        avatarUrl: u.avatarUrl,
        avatarMediaId: u.avatarMediaId,
        avatarMedia: u.avatarMedia,
      })),
      { preferThumbnail: true },
    );

    const opportunities = realOpps.map((b) => {
      const brandUserId = b.brand?.user?.id;
      const resolvedBrandAvatar = brandUserId ? brandAvatarMap.get(brandUserId) : null;
      return {
        id: b.id,
        brandName: b.brand?.companyName || 'Brand Partner',
        brandAvatar:
          resolvedBrandAvatar || 'https://images.unsplash.com/photo-1544441893-675973e31985?w=150',
        isVerified: b.brand?.isVerified || false,
        title: b.title,
        category: 'General',
        deliverable: b.description ? b.description.slice(0, 50) : 'Deliverable Brief',
        budget: `₹${b.budgetMin.toLocaleString('en-IN')}–₹${b.budgetMax.toLocaleString('en-IN')}`,
        location: b.location || 'Remote',
        daysLeft: `${Math.max(0, Math.ceil((new Date(b.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))} days left`,
      };
    });

    return {
      role: 'CREATOR',
      completionPercentage,
      greeting: `Good morning, ${greetingName} 👋`,
      stats: {
        profileViews: 0,
        profileViewsTrend: 'Active',
        rating: 5.0,
        reviewCount: 0,
        openBriefsCount,
      },
      recommendations,
      opportunities,
    };
  }

  // --------------------------------------------------------------------------
  // 2. GET /api/v1/discover (with per-viewer Redis 60s Caching + O(1) Relationship Overlay)
  // --------------------------------------------------------------------------
  async discover(query: DiscoverQuery, callerId?: string): Promise<DiscoverResponse> {
    const version = await this.cache.getDiscoveryCacheVersion();
    const viewerScope = callerId || 'anon';
    const cacheKey = `discover:v1:${version}:${viewerScope}:${JSON.stringify(query)}`;
    const redisClient = this.cache.getClient();
    const blockedIds = await this.relationshipResolver.getBlockedUserIds(callerId);

    if (redisClient && this.cache.isRedisConnected()) {
      try {
        const cached = await redisClient.get(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as DiscoverResponse;
          const filteredItems = this.filterViewerAndBlocked(parsed.items, callerId, blockedIds);
          const enrichedItems = await this.attachCallerFollowing(filteredItems, callerId);
          return {
            ...parsed,
            items: enrichedItems,
            totalCount: enrichedItems.length,
          };
        }
      } catch {
        // Fallback to query
      }
    }

    const allItems = await this.getRealDiscoveryItems(query, callerId, blockedIds);
    const filteredItems = this.filterViewerAndBlocked(allItems, callerId, blockedIds);
    const responseToCache: DiscoverResponse = {
      items: filteredItems,
      totalCount: filteredItems.length,
      nextCursor: null,
      hasMore: false,
    };

    if (redisClient && this.cache.isRedisConnected()) {
      try {
        await redisClient.setex(cacheKey, 60, JSON.stringify(responseToCache));
      } catch {
        // Silent fail
      }
    }

    const enrichedItems = await this.attachCallerFollowing(filteredItems, callerId);
    return {
      items: enrichedItems,
      totalCount: enrichedItems.length,
      nextCursor: null,
      hasMore: false,
    };
  }

  // --------------------------------------------------------------------------
  // 3. GET /api/v1/search/autocomplete?q={prefix}
  // --------------------------------------------------------------------------
  async autocomplete(prefix: string, callerId?: string): Promise<AutocompleteResponse> {
    const q = prefix.trim().toLowerCase();
    const allNiches = [
      'Fashion & Lifestyle',
      'Tech & AI',
      'Food & Dining',
      'Home & Decor',
      'Fitness & Wellness',
      'Travel & Adventure',
      'Beauty & Skincare',
      'Finance & Business',
    ];
    const allSkills = [
      'Reels Editing',
      'Cinematography',
      'Podcast Hosting',
      'Color Grading',
      'UGC Creation',
      'Voiceover',
      'Drone Pilot',
      'Thumbnail Design',
    ];
    const allLocations = [
      'Mumbai, Maharashtra',
      'Delhi NCR',
      'Bengaluru, Karnataka',
      'Hyderabad, Telangana',
      'Pune, Maharashtra',
      'Chennai, Tamil Nadu',
      'Kolkata, West Bengal',
    ];

    const niches = allNiches.filter((n) => n.toLowerCase().includes(q)).slice(0, 4);
    const skills = allSkills.filter((s) => s.toLowerCase().includes(q)).slice(0, 4);
    const locations = allLocations.filter((l) => l.toLowerCase().includes(q)).slice(0, 3);

    const [rawUserMatches, blockedIds] = await Promise.all([
      this.prisma.user
        .findMany({
          where: {
            status: 'ACTIVE',
            ...(callerId ? { id: { not: callerId } } : {}),
            adminUserRoles: { none: {} },
            userRoles: { none: { role: { name: 'ADMIN' } } },
            OR: [
              { firstName: { contains: q, mode: 'insensitive' } },
              { lastName: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { brandProfile: { companyName: { contains: q, mode: 'insensitive' } } },
            ],
          },
          take: 10,
          include: {
            avatarMedia: { select: AVATAR_MEDIA_SELECT },
            creatorProfile: true,
            brandProfile: true,
            professionalProfile: true,
            podcasterProfile: true,
          },
        })
        .catch(() => []),
      this.relationshipResolver.getBlockedUserIds(callerId),
    ]);

    const userMatches = this.filterViewerAndBlocked(rawUserMatches, callerId, blockedIds).slice(
      0,
      5,
    );

    const [avatarMap, relationshipMap] = await Promise.all([
      this.resolveAvatarsForUsers(userMatches),
      this.relationshipResolver.resolveRelationshipMap(
        callerId,
        userMatches.map((u) => u.id),
      ),
    ]);

    const profiles = userMatches.map((u) => {
      const summary = toPublicUserSummary({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        companyName: u.brandProfile?.companyName,
        isBrand: Boolean(u.brandProfile),
        isProfessional: Boolean(u.professionalProfile),
        isPodcaster: Boolean(u.podcasterProfile),
        isVerified: Boolean(u.creatorProfile?.isVerified || u.brandProfile?.isVerified),
        resolvedAvatarUrl: avatarMap.get(u.id) ?? null,
      });
      return {
        id: u.id,
        name: summary.displayName,
        handle: summary.handle,
        role: summary.role,
        avatarUrl: summary.avatarUrl,
        relationshipState: relationshipMap.get(u.id) ?? 'NONE',
      };
    });

    return {
      niches,
      skills,
      locations,
      profiles,
    };
  }

  // --------------------------------------------------------------------------
  // 4. GET /api/v1/discover/recommendations (Rule-based §13)
  // --------------------------------------------------------------------------
  async getRecommendations(role = 'CREATOR', callerId?: string): Promise<RecommendationsResponse> {
    const items = await this.getRealRecommendations(role, 8, callerId);
    return { items };
  }

  // --------------------------------------------------------------------------
  // 5. GET /api/v1/profile/:id
  // --------------------------------------------------------------------------
  async getPublicProfile(id: string, callerId?: string): Promise<PublicProfileResponse> {
    const resolvedId = (id === 'self' || id === 'me') && callerId ? callerId : id.trim();

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ id: resolvedId }, { supabaseAuthId: resolvedId }],
        status: 'ACTIVE',
      },
      include: {
        avatarMedia: { select: AVATAR_MEDIA_SELECT },
        bannerMedia: { select: { status: true, storageKey: true, previewKey: true } },
        creatorProfile: {
          include: {
            categories: { include: { category: true } },
          },
        },
        brandProfile: true,
        professionalProfile: true,
        podcasterProfile: true,
        portfolioItems: {
          include: { media: { include: { mediaAsset: true } } },
        },
      },
    });

    if (!user) {
      throw new NotFoundError(`Profile not found for ID: ${id}`);
    }

    const isBrand = !!user.brandProfile;
    const isPro = !!user.professionalProfile;
    const isPodcaster = !!user.podcasterProfile;

    const resolvedAvatarUrl = await this.avatarResolver.resolveAvatarUrl(
      {
        avatarUrl: user.avatarUrl,
        avatarMediaId: user.avatarMediaId,
        avatarMedia: user.avatarMedia,
      },
      { preferThumbnail: false },
    );

    const summary = toPublicUserSummary({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      companyName: user.brandProfile?.companyName,
      isBrand,
      isProfessional: isPro,
      isPodcaster,
      isVerified: Boolean(user.creatorProfile?.isVerified || user.brandProfile?.isVerified),
      resolvedAvatarUrl,
    });

    const city = user.creatorProfile?.locationCity || '';
    const state = user.creatorProfile?.locationCountry || '';
    const bio =
      user.creatorProfile?.bio || user.brandProfile?.bio || user.professionalProfile?.bio || '';
    const rating = 5.0;
    const reviewCount = 0;

    const portfolioItems = (user.portfolioItems || []).map((p: any) => ({
      id: p.id,
      title: p.title,
      description: p.description || '',
      mediaUrl: p.media?.[0]?.mediaAsset?.url || '',
      mediaType: 'IMAGE',
      likesCount: p.viewsCount || 0,
    }));

    const startingRateNum = user.creatorProfile?.startingRate || 0;
    const ratePerDeliverable =
      startingRateNum > 0 ? `₹${startingRateNum.toLocaleString('en-IN')}` : 'Contact for pricing';

    const rawSocials = (user.creatorProfile?.socialLinks as any[]) || [];
    const mappedSocials = rawSocials.map((s: any) => ({
      platform: s.platform || 'Social',
      handle: s.handle || s.url || '',
      followersFormatted: s.followers ? `${s.followers}` : '',
      url: s.url || '',
    }));

    const tags = (user.creatorProfile?.categories || [])
      .map((c: any) => c.category?.name)
      .filter(Boolean);

    const userFollow = (this.prisma as any)?.userFollow;
    const [resolvedBannerUrl, followersCount, followingCount, relationshipMap] = await Promise.all([
      this.resolveUserBannerUrl(user),
      userFollow?.count
        ? Promise.resolve(
            userFollow.count({ where: { followingId: user.id, status: 'ACCEPTED' } }),
          ).catch(() => 0)
        : Promise.resolve(0),
      userFollow?.count
        ? Promise.resolve(
            userFollow.count({ where: { followerId: user.id, status: 'ACCEPTED' } }),
          ).catch(() => 0)
        : Promise.resolve(0),
      this.relationshipResolver.resolveRelationshipMap(callerId, [user.id]),
    ]);

    const relationshipState = relationshipMap.get(user.id) ?? 'NONE';

    const res: PublicProfileResponse = {
      id: user.id,
      userId: user.id,
      name: summary.displayName,
      handle: summary.handle,
      role: summary.role,
      avatarUrl: summary.avatarUrl,
      coverUrl: resolvedBannerUrl,
      isVerified: summary.isVerified,
      city,
      state,
      bio,
      followersCount,
      followersFormatted: this.formatCompactCount(followersCount),
      followingCount,
      isFollowing: relationshipState === 'FOLLOWING',
      relationshipState,
      rating,
      reviewCount,
      collabsCompleted: 0,
      ratePerDeliverable,
      deliverableTags: tags,
      socialLinks: mappedSocials,
      portfolioItems,
    };

    if (isBrand) {
      const activeBriefs = await this.prisma.assignment
        .findMany({
          where: { brand: { userId: user.id }, status: 'PUBLISHED', deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 5,
        })
        .catch(() => []);

      res.activeBriefs = activeBriefs.map((b) => ({
        id: b.id,
        title: b.title,
        category: 'General',
        budgetFormatted: `₹${(b.budgetMin ?? 0).toLocaleString('en-IN')}${b.budgetMax ? `–₹${b.budgetMax.toLocaleString('en-IN')}` : ''}`,
        deadlineText: b.deadline ? `Due ${new Date(b.deadline).toLocaleDateString()}` : 'Open',
      }));
    }

    return res;
  }

  // --------------------------------------------------------------------------
  // 6. POST /api/v1/connections/request (with 5/day Free quota per SOW §17)
  // --------------------------------------------------------------------------
  async requestConnection(
    requesterId: string,
    input: ConnectionRequestInput,
  ): Promise<ConnectionRequestResponse> {
    if (requesterId === input.targetUserId) {
      throw new BadRequestError('You cannot send a connection request to yourself.');
    }

    const [targetUser, block] = await Promise.all([
      this.prisma.user
        .findUnique({ where: { id: input.targetUserId }, select: { id: true, status: true } })
        .catch(() => null),
      this.prisma.userBlock
        .findFirst({
          where: {
            OR: [
              { blockerId: requesterId, blockedId: input.targetUserId },
              { blockerId: input.targetUserId, blockedId: requesterId },
            ],
          },
          select: { id: true },
        })
        .catch(() => null),
    ]);

    if (!targetUser || targetUser.status !== 'ACTIVE') {
      throw new NotFoundError('Target user not found.');
    }
    if (block) {
      throw new ForbiddenError('Cannot connect with a blocked user.');
    }

    const today = new Date().toISOString().split('T')[0];
    const quotaKey = `quota:connections:${requesterId}:${today}`;
    const redisClient = redisCache.getClient();

    let count = 0;
    if (redisClient && redisCache.isRedisConnected()) {
      try {
        const val = await redisClient.get(quotaKey);
        count = val ? parseInt(val, 10) : 0;
      } catch {
        count = 0;
      }
    }

    const DAILY_LIMIT = 5;
    if (count >= DAILY_LIMIT) {
      throw new ForbiddenError(
        'Daily connection quota reached (5/day for Free accounts). Upgrade to Creator Pro for unlimited outreach.',
      );
    }

    // Increment quota in Redis with 24-hour expiration
    if (redisClient && redisCache.isRedisConnected()) {
      try {
        await redisClient.incr(quotaKey);
        await redisClient.expire(quotaKey, 86400);
      } catch {
        // Continue
      }
    }

    const connectionId = generateUuidV7();

    // Create notification event in DB for target user if exists
    try {
      await this.prisma.notification.create({
        data: {
          id: generateUuidV7(),
          userId: input.targetUserId,
          type: 'SYSTEM_ANNOUNCEMENT',
          title: 'New Connection Request',
          body: input.note || 'Someone wants to connect with your profile.',
          data: { actionUrl: `/profile/${requesterId}` },
        },
      });
    } catch {
      // Notification record optional
    }

    return {
      success: true,
      connectionId,
      remainingQuota: Math.max(0, DAILY_LIMIT - (count + 1)),
    };
  }

  // --------------------------------------------------------------------------
  // 7. POST /api/v1/users/block
  // --------------------------------------------------------------------------
  async blockUser(
    blockerId: string,
    targetUserId: string,
    reason?: string,
  ): Promise<{ success: boolean }> {
    if (blockerId === targetUserId) {
      throw new BadRequestError('You cannot block your own account.');
    }

    await this.prisma.userBlock.upsert({
      where: {
        blockerId_blockedId: {
          blockerId,
          blockedId: targetUserId,
        },
      },
      update: { reason: reason ?? null },
      create: {
        id: generateUuidV7(),
        blockerId,
        blockedId: targetUserId,
        reason: reason ?? null,
      },
    });

    void redisCache.invalidateDiscoveryCaches();

    return { success: true };
  }

  // --------------------------------------------------------------------------
  // 8. POST /api/v1/reports
  // --------------------------------------------------------------------------
  async createReport(
    reporterId: string,
    targetId: string,
    targetType: string,
    categoryStr: string,
    details: string,
  ): Promise<{ success: boolean; reportId: string }> {
    const reportId = generateUuidV7();

    // Map category string to schema enum or default OTHER
    const categoryEnum = ['SPAM', 'FAKE_PROFILE', 'HARASSMENT', 'OFF_PLATFORM_PAYMENT'].includes(
      categoryStr,
    )
      ? (categoryStr as any)
      : 'OTHER';

    await this.prisma.report.create({
      data: {
        id: reportId,
        reporterId,
        targetId,
        targetType: targetType.toUpperCase(),
        category: categoryEnum,
        details,
        status: 'PENDING',
      },
    });

    return { success: true, reportId };
  }

  // --------------------------------------------------------------------------
  // Helper: Curated / Real Profiles for Module D Discovery & Recommendations
  // --------------------------------------------------------------------------
  private async getRealRecommendations(
    role: string,
    limit = 8,
    callerId?: string,
  ): Promise<ModuleDProfileCard[]> {
    const normalizedRole = role.toUpperCase();
    const version = await this.cache.getDiscoveryCacheVersion();
    const viewerScope = callerId || 'anon';
    const cacheKey =
      limit === 4
        ? `recs:v1:${version}:${viewerScope}:${normalizedRole}`
        : `recs:v1:${version}:${viewerScope}:${normalizedRole}:${limit}`;
    const redisClient = this.cache.getClient();
    const blockedIds = await this.relationshipResolver.getBlockedUserIds(callerId);

    if (redisClient && this.cache.isRedisConnected()) {
      try {
        const cached = await redisClient.get(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as ModuleDProfileCard[];
          const filtered = this.filterViewerAndBlocked(parsed, callerId, blockedIds);
          return this.attachCallerFollowing(filtered, callerId);
        }
      } catch {
        // Fallback to DB query on Redis read error
      }
    }

    const excludeIds = Array.from(
      new Set([...(callerId ? [callerId] : []), ...Array.from(blockedIds)]),
    );

    const isBrand = normalizedRole === 'BRAND';
    const users = await this.prisma.user
      .findMany({
        where: {
          status: 'ACTIVE',
          ...(excludeIds.length === 1
            ? { id: { not: excludeIds[0]! } }
            : excludeIds.length > 1
              ? { id: { notIn: excludeIds } }
              : {}),
          adminUserRoles: { none: {} },
          userRoles: { none: { role: { name: 'ADMIN' } } },
          ...(isBrand
            ? {
                OR: [
                  { creatorProfile: { isNot: null } },
                  { professionalProfile: { isNot: null } },
                  { podcasterProfile: { isNot: null } },
                ],
              }
            : {}),
        },
        take: limit + (callerId ? 1 : 0),
        orderBy: { createdAt: 'desc' },
        include: {
          avatarMedia: { select: AVATAR_MEDIA_SELECT },
          creatorProfile: {
            include: {
              categories: { include: { category: true } },
            },
          },
          brandProfile: true,
          professionalProfile: true,
          podcasterProfile: true,
          portfolioItems: {
            take: 3,
            include: { media: { include: { mediaAsset: true } } },
          },
        },
      })
      .catch(() => []);

    const [avatarMap, followStats] = await Promise.all([
      this.resolveAvatarsForUsers(users),
      this.getFollowStatsMap(users.map((u) => u.id)),
    ]);
    const items = users.map((u) =>
      this.mapUserToProfileCard(u, avatarMap.get(u.id) ?? null, {
        followersCount: followStats.followers.get(u.id) ?? 0,
        followingCount: followStats.following.get(u.id) ?? 0,
      }),
    );

    const filtered = this.filterViewerAndBlocked(items, callerId, blockedIds).slice(0, limit);

    if (redisClient && this.cache.isRedisConnected()) {
      void redisClient.setex(cacheKey, 60, JSON.stringify(filtered)).catch(() => {});
    }

    return this.attachCallerFollowing(filtered, callerId);
  }

  private async getRealDiscoveryItems(
    query: DiscoverQuery,
    callerId?: string,
    blockedIds: ReadonlySet<string> = new Set(),
  ): Promise<ModuleDProfileCard[]> {
    const excludeIds = Array.from(
      new Set([...(callerId ? [callerId] : []), ...Array.from(blockedIds)]),
    );
    const where: any = {
      status: 'ACTIVE',
      ...(excludeIds.length === 1
        ? { id: { not: excludeIds[0]! } }
        : excludeIds.length > 1
          ? { id: { notIn: excludeIds } }
          : {}),
      adminUserRoles: { none: {} },
      userRoles: { none: { role: { name: 'ADMIN' } } },
    };

    if (query.role && query.role.toUpperCase() !== 'ALL') {
      const qRole = query.role.toUpperCase();
      if (qRole === 'BRAND') {
        where.brandProfile = { isNot: null };
      } else if (qRole === 'CREATOR') {
        where.creatorProfile = { isNot: null };
      } else if (qRole === 'PROFESSIONAL') {
        where.professionalProfile = { isNot: null };
      } else if (qRole === 'PODCASTER') {
        where.podcasterProfile = { isNot: null };
      }
    }

    if (query.city) {
      where.creatorProfile = { locationCity: { contains: query.city, mode: 'insensitive' } };
    }

    const searchParam = (query as any).search || (query as any).q;
    if (searchParam && typeof searchParam === 'string' && searchParam.trim()) {
      const s = searchParam.trim();
      where.OR = [
        { firstName: { contains: s, mode: 'insensitive' } },
        { lastName: { contains: s, mode: 'insensitive' } },
        { email: { contains: s, mode: 'insensitive' } },
        { brandProfile: { companyName: { contains: s, mode: 'insensitive' } } },
      ];
    }

    const users = await this.prisma.user
      .findMany({
        where,
        take: 50,
        orderBy: { createdAt: 'desc' },
        include: {
          avatarMedia: { select: AVATAR_MEDIA_SELECT },
          creatorProfile: {
            include: {
              categories: { include: { category: true } },
            },
          },
          brandProfile: true,
          professionalProfile: true,
          podcasterProfile: true,
          portfolioItems: {
            take: 3,
            include: { media: { include: { mediaAsset: true } } },
          },
        },
      })
      .catch(() => []);

    const [avatarMap, followStats] = await Promise.all([
      this.resolveAvatarsForUsers(users),
      this.getFollowStatsMap(users.map((u) => u.id)),
    ]);
    let items = users.map((u) =>
      this.mapUserToProfileCard(u, avatarMap.get(u.id) ?? null, {
        followersCount: followStats.followers.get(u.id) ?? 0,
        followingCount: followStats.following.get(u.id) ?? 0,
      }),
    );

    if (query.verifiedOnly) {
      items = items.filter((i) => i.isVerified);
    }
    if (query.minRate !== undefined) {
      items = items.filter((i) => i.startingRate >= query.minRate!);
    }
    if (query.maxRate !== undefined) {
      items = items.filter((i) => i.startingRate <= query.maxRate!);
    }
    if (query.category) {
      const cat = query.category.toLowerCase();
      items = items.filter((i) => i.category.toLowerCase().includes(cat));
    }

    return items;
  }

  private async resolveAvatarsForUsers(
    users: ReadonlyArray<any>,
  ): Promise<Map<string, string | null>> {
    return this.avatarResolver.resolveAvatarUrlMap(
      users.map((u) => ({
        userId: u.id,
        avatarUrl: u.avatarUrl,
        avatarMediaId: u.avatarMediaId,
        avatarMedia: u.avatarMedia,
      })),
      { preferThumbnail: true },
    );
  }

  private mapUserToProfileCard(
    u: any,
    resolvedAvatarUrl: string | null,
    stats?: { followersCount: number; followingCount: number },
  ): ModuleDProfileCard {
    const isBrand = !!u.brandProfile;
    const isPro = !!u.professionalProfile;
    const isPodcaster = !!u.podcasterProfile;

    const summary = toPublicUserSummary({
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      email: u.email,
      companyName: u.brandProfile?.companyName,
      isBrand,
      isProfessional: isPro,
      isPodcaster,
      isVerified: Boolean(u.creatorProfile?.isVerified || u.brandProfile?.isVerified),
      resolvedAvatarUrl,
    });

    const category =
      u.creatorProfile?.categories?.[0]?.category?.name ||
      u.creatorProfile?.categories?.[0]?.categoryName ||
      (isBrand ? 'Brand & Retail' : isPro ? 'Production' : 'General');

    const city = u.creatorProfile?.locationCity || '';
    const state = u.creatorProfile?.locationCountry || '';

    const startingRate = u.creatorProfile?.startingRate || 0;
    const rateRange = startingRate > 0 ? `₹${(startingRate / 1000).toFixed(0)}k+` : 'Custom';

    const deliverableTags = (u.creatorProfile?.categories || [])
      .map((c: any) => c.category?.name)
      .filter(Boolean);

    const thumbnails = (u.portfolioItems || [])
      .map((p: any) => p.media?.[0]?.mediaAsset?.url)
      .filter(Boolean)
      .slice(0, 2);

    return {
      id: u.id,
      userId: u.id,
      name: summary.displayName,
      handle: summary.handle,
      role: summary.role,
      avatarUrl: summary.avatarUrl,
      category,
      city,
      state,
      rating: 5.0,
      reviewCount: 0,
      startingRate,
      rateRange,
      deliverableTags,
      followersCount: stats?.followersCount ?? 0,
      followersFormatted: this.formatCompactCount(stats?.followersCount ?? 0),
      followingCount: stats?.followingCount ?? 0,
      isFollowing: false,
      relationshipState: 'NONE',
      isVerified: summary.isVerified,
      isOnline: true,
      bioSnippet: u.creatorProfile?.bio || u.brandProfile?.bio || '',
      portfolioThumbnails: thumbnails,
    };
  }
}

export const discoveryModuleDService = new DiscoveryModuleDService();
