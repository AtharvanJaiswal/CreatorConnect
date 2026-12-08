import { type PrismaClient, RoleType, UserStatus, getPrismaClient } from '@creatorconnect/database';
import { extractDigits, maskEmail, maskPhone } from '@creatorconnect/utils';
import type {
  AdminInternalTag,
  AdminUserEffectiveStatus,
  AdminUserListFacets,
  AdminUserListItem,
  AdminUserListQuery,
  AdminUserMembershipPlan,
  AdminUserVerificationStatus,
} from '@creatorconnect/contracts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const ROLE_FILTER_MAP: Record<string, RoleType> = {
  CREATOR: RoleType.CREATOR,
  PROFESSIONAL: RoleType.PROFESSIONAL,
  PRODUCTION_PRO: RoleType.PROFESSIONAL,
  BRAND: RoleType.BRAND,
  PODCASTER: RoleType.PODCASTER,
  ADMIN: RoleType.ADMIN,
};

export interface EnrichedUserRecord {
  user: any;
  isBanned: boolean;
  suspendedUntil: Date | null;
  reportsCount: number;
  adminTags: AdminInternalTag[];
  membershipPlan: AdminUserMembershipPlan;
}

export function normalizeRoleFilter(role?: string): RoleType | null {
  if (!role || role === 'ALL') return null;
  return ROLE_FILTER_MAP[role.toUpperCase()] ?? null;
}

export function extractSocialProfileFields(user: any): {
  handle: string;
  phone: string | null;
  cityState: string | null;
  categorySubtitle: string;
  membershipHint: AdminUserMembershipPlan | null;
} {
  const socialLinks = user.creatorProfile?.socialLinks;
  const meta =
    socialLinks && typeof socialLinks === 'object' && !Array.isArray(socialLinks)
      ? (socialLinks as Record<string, unknown>)
      : {};

  const emailLocal = typeof user.email === 'string' ? user.email.split('@')[0] || 'user' : 'user';
  const rawHandle =
    typeof meta.handle === 'string' && meta.handle.trim()
      ? meta.handle.trim()
      : emailLocal.replace(/[^a-zA-Z0-9._]/g, '_');
  const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;

  const phone =
    typeof meta.phone === 'string' && meta.phone.trim()
      ? meta.phone.trim()
      : typeof meta.phoneNumber === 'string' && meta.phoneNumber.trim()
        ? meta.phoneNumber.trim()
        : null;

  const city =
    user.creatorProfile?.locationCity ||
    user.professionalProfile?.locationCity ||
    (typeof meta.city === 'string' ? meta.city : null);
  const countryOrState =
    (typeof meta.state === 'string' ? meta.state : null) ||
    user.creatorProfile?.locationCountry ||
    user.professionalProfile?.locationCountry ||
    null;
  const cityState = [city, countryOrState].filter(Boolean).join(', ') || null;

  const firstCategory = user.creatorProfile?.categories?.[0]?.category?.name;
  const categorySubtitle =
    user.creatorProfile?.tagline ||
    user.professionalProfile?.headline ||
    user.brandProfile?.industry ||
    user.podcasterProfile?.podcastName ||
    firstCategory ||
    (user.roles?.includes('ADMIN') ? 'Platform Staff' : 'CreatorConnect Member');

  const rawPlan = typeof meta.membershipPlan === 'string' ? meta.membershipPlan.toUpperCase() : '';
  const membershipHint: AdminUserMembershipPlan | null =
    rawPlan === 'PREMIUM' || rawPlan === 'BRAND_PREMIUM' || rawPlan === 'FREE'
      ? (rawPlan as AdminUserMembershipPlan)
      : null;

  return { handle, phone, cityState, categorySubtitle, membershipHint };
}

export function calculateProfileCompleteness(user: any): number {
  let score = 20;
  if (user.firstName && user.lastName) score += 20;
  if (user.avatarUrl || user.avatarMediaId) score += 10;

  const profile =
    user.creatorProfile || user.professionalProfile || user.brandProfile || user.podcasterProfile;

  if (profile) {
    if (profile.bio || profile.description || profile.tagline) score += 25;
    if (
      (profile.categories && profile.categories.length > 0) ||
      profile.headline ||
      profile.industry
    ) {
      score += 15;
    }
  }

  if (
    (user.portfolioItems && user.portfolioItems.length > 0) ||
    (user._count?.portfolioItems ?? 0) > 0
  ) {
    score += 10;
  }
  return Math.min(score, 100);
}

export function resolveVerificationStatus(user: any): {
  isVerified: boolean;
  verificationStatus: AdminUserVerificationStatus;
} {
  const isVerified = Boolean(user.creatorProfile?.isVerified || user.brandProfile?.isVerified);
  if (isVerified) {
    return { isVerified: true, verificationStatus: 'VERIFIED' };
  }
  const hasSubmittedProfile = Boolean(
    user.creatorProfile || user.professionalProfile || user.brandProfile || user.podcasterProfile,
  );
  return {
    isVerified: false,
    verificationStatus: hasSubmittedProfile ? 'PENDING' : 'UNVERIFIED',
  };
}

export class AdminUsersRepository {
  private readonly prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient || getPrismaClient();
  }

  private readonly userListInclude = {
    userRoles: { include: { role: true } },
    adminUserRoles: { include: { role: true } },
    avatarMedia: { select: { storageKey: true, thumbnailKey: true, status: true } },
    creatorProfile: {
      select: {
        isVerified: true,
        bio: true,
        tagline: true,
        locationCity: true,
        locationCountry: true,
        socialLinks: true,
        categories: { include: { category: { select: { name: true } } }, take: 1 },
      },
    },
    professionalProfile: {
      select: { bio: true, headline: true, locationCity: true, locationCountry: true },
    },
    brandProfile: {
      select: { isVerified: true, bio: true, companyName: true, industry: true },
    },
    podcasterProfile: {
      select: { description: true, podcastName: true },
    },
    _count: {
      select: {
        clientProjects: true,
        talentProjects: true,
        portfolioItems: true,
      },
    },
  } as const;

  public mapToListItem(
    enriched: EnrichedUserRecord,
    signedAvatarUrl?: string | null,
  ): AdminUserListItem {
    const u = enriched.user;
    const roles = (u.userRoles ?? []).map((ur: any) => ur.role.name as RoleType);
    const adminRoles = u.adminUserRoles ? u.adminUserRoles.map((aur: any) => aur.role.name) : [];
    const { isVerified, verificationStatus } = resolveVerificationStatus(u);
    const completeness = calculateProfileCompleteness({ ...u, roles });
    const totalProjects = (u._count?.clientProjects || 0) + (u._count?.talentProjects || 0);
    const socialFields = extractSocialProfileFields({ ...u, roles });
    const displayName =
      [u.firstName, u.lastName].filter(Boolean).join(' ') ||
      u.brandProfile?.companyName ||
      u.podcasterProfile?.podcastName ||
      u.email;

    const effectiveStatus: AdminUserEffectiveStatus = enriched.isBanned
      ? 'BANNED'
      : (u.status as AdminUserEffectiveStatus);

    return {
      id: u.id,
      email: u.email,
      maskedEmail: maskEmail(u.email),
      phone: socialFields.phone,
      maskedPhone: maskPhone(socialFields.phone),
      firstName: u.firstName,
      lastName: u.lastName,
      displayName,
      handle: socialFields.handle,
      categorySubtitle: socialFields.categorySubtitle,
      cityState: socialFields.cityState,
      avatarUrl: signedAvatarUrl ?? u.avatarUrl ?? null,
      status: u.status as UserStatus,
      effectiveStatus,
      roles,
      adminRoles: adminRoles.length > 0 ? adminRoles : undefined,
      isVerified,
      verificationStatus,
      membershipPlan: enriched.membershipPlan,
      profileCompleteness: completeness,
      totalProjects,
      reportsCount: enriched.reportsCount,
      hasActiveHold: false,
      isBanned: enriched.isBanned,
      suspendedUntil: enriched.suspendedUntil ? enriched.suspendedUntil.toISOString() : null,
      adminTags: enriched.adminTags,
      lastActiveAt: u.updatedAt.toISOString(),
      createdAt: u.createdAt.toISOString(),
      updatedAt: u.updatedAt.toISOString(),
    };
  }

  public async buildWhereClause(query: AdminUserListQuery): Promise<Record<string, unknown>> {
    const andFilters: Record<string, unknown>[] = [];

    const effectiveAccountStatus: string | undefined =
      query.accountStatus && query.accountStatus !== 'ALL' ? query.accountStatus : query.status;

    if (effectiveAccountStatus === 'BANNED') {
      andFilters.push({
        status: UserStatus.SUSPENDED,
        moderationActionsReceived: {
          some: { actionType: 'BAN' },
        },
      });
    } else if (effectiveAccountStatus && effectiveAccountStatus !== 'ALL') {
      andFilters.push({ status: effectiveAccountStatus as UserStatus });
    }

    const mappedRole = normalizeRoleFilter(query.role);
    if (mappedRole) {
      andFilters.push({
        userRoles: {
          some: { role: { name: mappedRole } },
        },
      });
    }

    if (query.verificationStatus === 'VERIFIED') {
      andFilters.push({
        OR: [{ creatorProfile: { isVerified: true } }, { brandProfile: { isVerified: true } }],
      });
    } else if (query.verificationStatus === 'PENDING') {
      andFilters.push({
        AND: [
          {
            OR: [{ creatorProfile: null }, { creatorProfile: { isVerified: false } }],
          },
          {
            OR: [{ brandProfile: null }, { brandProfile: { isVerified: false } }],
          },
          {
            OR: [
              { creatorProfile: { isNot: null } },
              { professionalProfile: { isNot: null } },
              { brandProfile: { isNot: null } },
              { podcasterProfile: { isNot: null } },
            ],
          },
        ],
      });
    } else if (query.verificationStatus === 'UNVERIFIED') {
      andFilters.push({
        creatorProfile: null,
        professionalProfile: null,
        brandProfile: null,
        podcasterProfile: null,
      });
    }

    if (query.membershipPlan === 'BRAND_PREMIUM') {
      andFilters.push({
        userRoles: { some: { role: { name: RoleType.BRAND } } },
        clientPaymentIntents: { some: { status: 'SUCCEEDED' } },
      });
    } else if (query.membershipPlan === 'PREMIUM') {
      andFilters.push({
        clientPaymentIntents: { some: { status: 'SUCCEEDED' } },
        userRoles: { none: { role: { name: RoleType.BRAND } } },
      });
    } else if (query.membershipPlan === 'FREE') {
      andFilters.push({
        clientPaymentIntents: { none: { status: 'SUCCEEDED' } },
      });
    }

    if (query.hasReports) {
      const reported = await this.prisma.report.findMany({
        where: { targetType: 'USER', status: { in: ['PENDING', 'INVESTIGATING'] } },
        select: { targetId: true },
        distinct: ['targetId'],
      });
      const reportedIds = reported.map((r) => r.targetId);
      andFilters.push({
        id: { in: reportedIds.length > 0 ? reportedIds : ['00000000-0000-0000-0000-000000000000'] },
      });
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      const handleClean = term.startsWith('@') ? term.slice(1) : term;
      const digits = extractDigits(term);

      if (UUID_REGEX.test(term)) {
        andFilters.push({ id: term });
      } else {
        const orConditions: Record<string, unknown>[] = [
          { email: { contains: handleClean, mode: 'insensitive' } },
          { firstName: { contains: term, mode: 'insensitive' } },
          { lastName: { contains: term, mode: 'insensitive' } },
          { creatorProfile: { tagline: { contains: term, mode: 'insensitive' } } },
          { brandProfile: { companyName: { contains: term, mode: 'insensitive' } } },
          { podcasterProfile: { podcastName: { contains: term, mode: 'insensitive' } } },
        ];

        // Support searching @handle or last-4 digits of phone persisted inside creatorProfile.socialLinks JSONB
        if (handleClean.length >= 2 || digits.length === 4) {
          const pattern = `%${handleClean}%`;
          const digitPattern = digits.length === 4 ? `%${digits}` : null;
          const socialMatches = await this.prisma.$queryRaw<Array<{ user_id: string }>>`
            SELECT user_id
            FROM creator_profiles
            WHERE social_links IS NOT NULL
              AND (
                social_links::text ILIKE ${pattern}
                OR (${digitPattern}::text IS NOT NULL AND social_links->>'phone' LIKE ${digitPattern})
              )
          `;
          if (socialMatches.length > 0) {
            orConditions.push({
              id: { in: socialMatches.map((m) => m.user_id) },
            });
          }
        }

        andFilters.push({ OR: orConditions });
      }
    }

    return andFilters.length > 0 ? { AND: andFilters } : {};
  }

  public async findPaginated(query: AdminUserListQuery): Promise<{
    total: number;
    items: EnrichedUserRecord[];
    facets: AdminUserListFacets;
  }> {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where = await this.buildWhereClause(query);
    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder || 'desc';
    const orderBy = { [sortBy]: sortOrder };

    const [total, users, withReportsGroup, verifiedCount, suspendedCount, bannedGroup] =
      await Promise.all([
        this.prisma.user.count({ where }),
        this.prisma.user.findMany({
          where,
          include: this.userListInclude,
          orderBy,
          skip,
          take: limit,
        }),
        this.prisma.report.findMany({
          where: { targetType: 'USER', status: { in: ['PENDING', 'INVESTIGATING'] } },
          select: { targetId: true },
          distinct: ['targetId'],
        }),
        this.prisma.user.count({
          where: {
            OR: [{ creatorProfile: { isVerified: true } }, { brandProfile: { isVerified: true } }],
          },
        }),
        this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
        this.prisma.moderationAction.findMany({
          where: { actionType: 'BAN' },
          select: { targetUserId: true },
          distinct: ['targetUserId'],
        }),
      ]);

    const enriched = await this.enrichUsersBatch(users);

    return {
      total,
      items: enriched,
      facets: {
        withReportsCount: withReportsGroup.length,
        verifiedCount,
        suspendedCount,
        bannedCount: bannedGroup.length,
      },
    };
  }

  public async enrichUsersBatch(users: any[]): Promise<EnrichedUserRecord[]> {
    if (users.length === 0) return [];
    const userIds = users.map((u) => u.id);

    const [reportsGrouped, modActions, tagLogs, paidGrouped] = await Promise.all([
      this.prisma.report.groupBy({
        by: ['targetId'],
        where: {
          targetType: 'USER',
          targetId: { in: userIds },
          status: { in: ['PENDING', 'INVESTIGATING'] },
        },
        _count: { _all: true },
      }),
      this.prisma.moderationAction.findMany({
        where: {
          targetUserId: { in: userIds },
          actionType: { in: ['BAN', 'SUSPEND'] },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.findMany({
        where: {
          entityId: { in: userIds },
          action: { in: ['ADMIN_USER_TAG_ADDED', 'ADMIN_USER_TAG_REMOVED'] },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.paymentIntent.groupBy({
        by: ['clientId'],
        where: { clientId: { in: userIds }, status: 'SUCCEEDED' },
        _count: { _all: true },
      }),
    ]);

    const reportsByUser = new Map<string, number>();
    for (const r of reportsGrouped) {
      reportsByUser.set(r.targetId, r._count._all);
    }

    const banByUser = new Set<string>();
    const suspendExpiryByUser = new Map<string, Date | null>();
    for (const m of modActions) {
      if (m.actionType === 'BAN') banByUser.add(m.targetUserId);
      if (m.actionType === 'SUSPEND' && !suspendExpiryByUser.has(m.targetUserId)) {
        suspendExpiryByUser.set(m.targetUserId, m.expiresAt ?? null);
      }
    }

    const tagsByUser = new Map<string, Map<string, AdminInternalTag>>();
    for (const log of tagLogs) {
      if (!log.entityId) continue;
      let tagMap = tagsByUser.get(log.entityId);
      if (!tagMap) {
        tagMap = new Map();
        tagsByUser.set(log.entityId, tagMap);
      }
      const meta = (log.metadata ?? {}) as Record<string, unknown>;
      const tagName = typeof meta.tag === 'string' ? meta.tag.trim() : '';
      if (!tagName) continue;
      if (log.action === 'ADMIN_USER_TAG_ADDED') {
        tagMap.set(tagName.toLowerCase(), {
          tag: tagName,
          color: typeof meta.color === 'string' ? meta.color : 'amber',
          addedById: log.userId ?? null,
          addedAt: log.createdAt.toISOString(),
        });
      } else {
        tagMap.delete(tagName.toLowerCase());
      }
    }

    const paidUsers = new Set<string>(paidGrouped.map((p) => p.clientId));

    return users.map((u) => {
      const roles = (u.userRoles ?? []).map((ur: any) => ur.role.name as RoleType);
      const socialFields = extractSocialProfileFields({ ...u, roles });
      let membershipPlan: AdminUserMembershipPlan = socialFields.membershipHint ?? 'FREE';
      if (!socialFields.membershipHint && paidUsers.has(u.id)) {
        membershipPlan = roles.includes(RoleType.BRAND) ? 'BRAND_PREMIUM' : 'PREMIUM';
      }

      const tagMap = tagsByUser.get(u.id);
      return {
        user: u,
        isBanned: banByUser.has(u.id) && u.status === UserStatus.SUSPENDED,
        suspendedUntil:
          u.status === UserStatus.SUSPENDED ? (suspendExpiryByUser.get(u.id) ?? null) : null,
        reportsCount: reportsByUser.get(u.id) ?? 0,
        adminTags: tagMap ? Array.from(tagMap.values()) : [],
        membershipPlan,
      };
    });
  }

  public async findEnrichedById(userId: string): Promise<EnrichedUserRecord | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        ...this.userListInclude,
        creatorProfile: {
          include: { categories: { include: { category: true } } },
        },
        professionalProfile: true,
        brandProfile: true,
        podcasterProfile: true,
        userSkills: { include: { skill: true } },
        portfolioItems: {
          where: { deletedAt: null },
          take: 25,
          orderBy: { displayOrder: 'asc' },
          include: { media: { include: { mediaAsset: true }, orderBy: { displayOrder: 'asc' } } },
        },
        reviewsReceived: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          include: {
            reviewer: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                userRoles: { include: { role: true } },
                brandProfile: { select: { companyName: true } },
              },
            },
            project: {
              select: {
                id: true,
                assignment: { select: { title: true } },
              },
            },
          },
        },
        _count: {
          select: {
            clientProjects: true,
            talentProjects: true,
            portfolioItems: true,
            reviewsReceived: true,
          },
        },
      },
    });

    if (!user) return null;
    const [enriched] = await this.enrichUsersBatch([user]);
    return enriched ?? null;
  }
}
