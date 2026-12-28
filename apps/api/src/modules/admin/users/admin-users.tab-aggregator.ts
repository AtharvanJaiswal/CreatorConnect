import { type PrismaClient, RoleType, getPrismaClient } from '@creatorconnect/database';
import {
  type AdminAuditNote,
  type AdminUserActivityTabResponse,
  type AdminUserAssignmentRow,
  type AdminUserAssignmentsTabResponse,
  type AdminUserPaymentsTabResponse,
  type AdminUserPortfolioTabResponse,
  type AdminUserProfileTabData,
  type AdminUserReportsTabResponse,
  type AdminUserReviewsTabResponse,
  type AdminUserRolesTabResponse,
  type AdminUserSocialAccountItem,
  type AdminUserSocialTabResponse,
  type AdminUserTabKey,
} from '@creatorconnect/contracts';
import { mediaService, MediaService } from '../../media/media.service.js';
import { sanitizeAuditMetadata } from '../audit/audit-sanitizer.js';
import {
  type EnrichedUserRecord,
  calculateProfileCompleteness,
  extractSocialProfileFields,
} from './admin-users.repository.js';

const PRESIGNED_ADMIN_TTL_SECONDS = 900;

const ROLE_DISPLAY_LABELS: Record<RoleType, string> = {
  CREATOR: 'Creator / Influencer',
  PROFESSIONAL: 'Production Professional',
  BRAND: 'Brand / Company',
  PODCASTER: 'Podcaster',
  ADMIN: 'Platform Administrator',
};

const TALENT_ROLES: readonly RoleType[] = [
  RoleType.CREATOR,
  RoleType.PROFESSIONAL,
  RoleType.PODCASTER,
];

export type TabLoaderResult =
  | AdminUserProfileTabData
  | AdminUserRolesTabResponse
  | AdminUserSocialTabResponse
  | AdminUserPortfolioTabResponse
  | AdminUserAssignmentsTabResponse
  | AdminUserReviewsTabResponse
  | AdminUserPaymentsTabResponse
  | AdminUserActivityTabResponse
  | AdminUserReportsTabResponse;

export type TabLoaderFn = (enriched: EnrichedUserRecord) => Promise<TabLoaderResult>;

/**
 * Open/Closed Strategy Registry resolving each ADM-06..ADM-14 User Detail Tab
 * via an isolated loader instead of a monolithic service switch.
 */
export class UserTabAggregator {
  private readonly prisma: PrismaClient;
  private readonly mediaSvc: MediaService;

  constructor(prismaClient?: PrismaClient, mediaSvcInstance?: MediaService) {
    this.prisma = prismaClient || getPrismaClient();
    this.mediaSvc = mediaSvcInstance || mediaService;
  }

  public isSupportedTab(tab: string): tab is AdminUserTabKey {
    switch (tab) {
      case 'profile':
      case 'roles':
      case 'social':
      case 'portfolio':
      case 'assignments':
      case 'reviews':
      case 'payments':
      case 'activity':
      case 'reports':
        return true;
      default:
        return false;
    }
  }

  public async loadTab(
    tab: AdminUserTabKey,
    enriched: EnrichedUserRecord,
  ): Promise<TabLoaderResult> {
    switch (tab) {
      case 'profile':
        return await this.loadProfileTab(enriched);
      case 'roles':
        return await this.loadRolesTab(enriched);
      case 'social':
        return await this.loadSocialTab(enriched);
      case 'portfolio':
        return await this.loadPortfolioTab(enriched);
      case 'assignments':
        return await this.loadAssignmentsTab(enriched);
      case 'reviews':
        return await this.loadReviewsTab(enriched);
      case 'payments':
        return await this.loadPaymentsTab(enriched);
      case 'activity':
        return await this.loadActivityTab(enriched);
      case 'reports':
        return await this.loadReportsTab(enriched);
      default:
        throw new Error(`Unsupported admin user detail tab: ${String(tab)}`);
    }
  }

  public async loadProfileTab(enriched: EnrichedUserRecord): Promise<AdminUserProfileTabData> {
    const u = enriched.user;
    const roles = (u.userRoles ?? []).map((ur: any) => ur.role.name as RoleType);
    const fields = extractSocialProfileFields({ ...u, roles });
    const fullName =
      [u.firstName, u.lastName].filter(Boolean).join(' ') ||
      u.brandProfile?.companyName ||
      u.podcasterProfile?.podcastName ||
      u.email;

    const noteLogs = await this.prisma.auditLog.findMany({
      where: {
        entityId: u.id,
        action: 'ADMIN_USER_NOTE',
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            adminUserRoles: { include: { role: true } },
          },
        },
      },
    });

    const categories: string[] = (u.creatorProfile?.categories ?? [])
      .map((c: any) => c.category?.name)
      .filter(Boolean);

    const socialMeta =
      u.creatorProfile?.socialLinks &&
      typeof u.creatorProfile.socialLinks === 'object' &&
      !Array.isArray(u.creatorProfile.socialLinks)
        ? (u.creatorProfile.socialLinks as Record<string, unknown>)
        : {};

    const languages = Array.isArray(socialMeta.languages)
      ? socialMeta.languages.filter((l): l is string => typeof l === 'string')
      : [];

    const pricingParts: string[] = [];
    if (u.creatorProfile?.startingRate) {
      pricingParts.push(`₹${u.creatorProfile.startingRate.toLocaleString('en-IN')} starting rate`);
    }
    if (u.professionalProfile?.dayRate) {
      pricingParts.push(`₹${u.professionalProfile.dayRate.toLocaleString('en-IN')} / day`);
    }

    const adminNotes: AdminAuditNote[] = noteLogs.map((log) => {
      const meta = (log.metadata ?? {}) as Record<string, unknown>;
      const authorName =
        [log.user?.firstName, log.user?.lastName].filter(Boolean).join(' ') ||
        log.user?.email ||
        'Admin Staff';
      const authorRole = log.user?.adminUserRoles?.[0]?.role?.name || 'ADMIN';
      return {
        id: log.id,
        authorId: log.userId ?? null,
        authorName,
        authorRole,
        note: typeof meta.note === 'string' ? meta.note : '',
        createdAt: log.createdAt.toISOString(),
      };
    });

    const skills: string[] = (u.userSkills ?? [])
      .map((us: any) => us.skill?.name)
      .filter((n: unknown): n is string => typeof n === 'string');

    return {
      fullName,
      handle: fields.handle,
      email: u.email,
      emailVerified: true,
      phone: fields.phone,
      phoneVerified: Boolean(fields.phone),
      location: fields.cityState,
      languages,
      primaryCategory: categories[0] ?? u.brandProfile?.industry ?? null,
      subcategories: categories.slice(1),
      commercialPricing: pricingParts.join(' · ') || null,
      profileCompleteness: calculateProfileCompleteness({ ...u, roles }),
      registeredAt: u.createdAt.toISOString(),
      authMethod: u.supabaseAuthId ? 'Supabase Auth (Email / Phone OTP)' : 'Email Auth',
      bio:
        u.creatorProfile?.bio ||
        u.professionalProfile?.bio ||
        u.brandProfile?.bio ||
        u.podcasterProfile?.description ||
        null,
      skills,
      adminTags: enriched.adminTags,
      adminNotes,
    };
  }

  public async loadRolesTab(enriched: EnrichedUserRecord): Promise<AdminUserRolesTabResponse> {
    const u = enriched.user;
    const sortedUserRoles = [...(u.userRoles ?? [])].sort(
      (a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );
    const activeRoles: RoleType[] = sortedUserRoles.map((ur: any) => ur.role.name as RoleType);
    const hasBrand = activeRoles.includes(RoleType.BRAND);
    const hasTalentRole = TALENT_ROLES.some((tr) => activeRoles.includes(tr));

    const availableRolesToAdd: RoleType[] = [];
    if (!hasBrand) {
      for (const candidate of TALENT_ROLES) {
        if (!activeRoles.includes(candidate)) {
          availableRolesToAdd.push(candidate);
        }
      }
      if (!hasTalentRole) {
        availableRolesToAdd.push(RoleType.BRAND);
      }
    }

    return {
      userId: u.id,
      roles: sortedUserRoles.map((ur: any, idx: number) => ({
        role: ur.role.name as RoleType,
        label: ROLE_DISPLAY_LABELS[ur.role.name as RoleType] ?? ur.role.name,
        isPrimary: idx === 0,
        activatedAt: ur.createdAt.toISOString(),
        method: idx === 0 ? 'Initial Registration' : 'Admin / Account Role Assignment',
        canRemove: sortedUserRoles.length > 1 && ur.role.name !== RoleType.ADMIN,
      })),
      availableRolesToAdd,
      brandIsolationBlocked: hasBrand || hasTalentRole,
      businessRuleNote:
        'Brand accounts represent legal corporate entities and cannot be merged into Creator, Production Pro, or Podcaster multi-role accounts.',
    };
  }

  public async loadSocialTab(enriched: EnrichedUserRecord): Promise<AdminUserSocialTabResponse> {
    const u = enriched.user;
    const rawSocial = u.creatorProfile?.socialLinks;
    const accounts: AdminUserSocialAccountItem[] = [];
    const seenPlatforms = new Set<string>();

    const dbSocialAccounts = await this.prisma.socialAccount.findMany({
      where: { userId: u.id },
      orderBy: { createdAt: 'asc' },
    });

    for (const sa of dbSocialAccounts) {
      seenPlatforms.add(sa.platform.toLowerCase());
      accounts.push({
        id: sa.id,
        platform: sa.platform === 'YOUTUBE' ? 'YouTube' : 'Instagram',
        handleOrUrl: sa.profileUrl || `@${sa.handle}`,
        followersCount: sa.followersCount ?? null,
        method:
          sa.verificationMethod === 'OAUTH'
            ? 'OAuth 2.0'
            : sa.verificationMethod === 'CODE_IN_BIO'
              ? 'Code in Bio'
              : 'Connected',
        verificationStatus:
          sa.verificationStatus === 'VERIFIED'
            ? 'VERIFIED'
            : sa.verificationStatus === 'PENDING_REVIEW' || sa.verificationStatus === 'CODE_ISSUED'
              ? 'PENDING'
              : 'UNVERIFIED',
        lastVerifiedAt: sa.verifiedAt ? sa.verifiedAt.toISOString() : null,
        rawProof: {
          platformUserId: sa.platformUserId,
          handle: sa.handle,
          accountType: sa.accountType,
          mediaCount: sa.mediaCount,
          lastSyncedAt: sa.lastSyncedAt ? sa.lastSyncedAt.toISOString() : null,
          rejectionReason: sa.rejectionReason,
        },
      });
    }

    if (Array.isArray(rawSocial)) {
      rawSocial.forEach((entry: any, idx: number) => {
        if (!entry || typeof entry !== 'object') return;
        const platform = String(entry.platform || entry.provider || 'Social');
        if (seenPlatforms.has(platform.toLowerCase())) return;
        const handleOrUrl = String(entry.handle || entry.username || entry.url || '—');
        accounts.push({
          id: String(entry.id || `social-${idx}`),
          platform,
          handleOrUrl,
          followersCount: typeof entry.followers === 'number' ? entry.followers : null,
          method: String(entry.method || 'Connected Link'),
          verificationStatus: entry.verified
            ? 'VERIFIED'
            : u.creatorProfile?.isVerified
              ? 'VERIFIED'
              : 'PENDING',
          lastVerifiedAt:
            typeof entry.verifiedAt === 'string'
              ? entry.verifiedAt
              : (u.creatorProfile?.updatedAt?.toISOString() ?? null),
          rawProof: entry,
        });
      });
    } else if (rawSocial && typeof rawSocial === 'object') {
      const reservedKeys = new Set([
        'handle',
        'phone',
        'phoneNumber',
        'city',
        'state',
        'languages',
        'membershipPlan',
      ]);
      for (const [key, value] of Object.entries(rawSocial as Record<string, unknown>)) {
        if (reservedKeys.has(key) || !value) continue;
        const obj =
          typeof value === 'object' && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : null;
        accounts.push({
          id: `social-${key}`,
          platform: key.charAt(0).toUpperCase() + key.slice(1),
          handleOrUrl: obj ? String(obj.handle || obj.username || obj.url || '—') : String(value),
          followersCount: obj && typeof obj.followers === 'number' ? obj.followers : null,
          method: obj && typeof obj.method === 'string' ? obj.method : 'Profile Social Link',
          verificationStatus:
            obj?.verified === true || u.creatorProfile?.isVerified ? 'VERIFIED' : 'UNVERIFIED',
          lastVerifiedAt:
            obj && typeof obj.verifiedAt === 'string'
              ? obj.verifiedAt
              : u.creatorProfile?.isVerified
                ? u.creatorProfile.updatedAt.toISOString()
                : null,
          rawProof: obj ?? { url: value },
        });
      }
    }

    if (u.brandProfile?.websiteUrl) {
      accounts.push({
        id: 'brand-website',
        platform: 'Website',
        handleOrUrl: u.brandProfile.websiteUrl,
        followersCount: null,
        method: 'Brand Profile Domain',
        verificationStatus: u.brandProfile.isVerified ? 'VERIFIED' : 'PENDING',
        lastVerifiedAt: u.brandProfile.isVerified ? u.brandProfile.updatedAt.toISOString() : null,
      });
    }

    return {
      userId: u.id,
      accounts,
    };
  }

  public async loadPortfolioTab(
    enriched: EnrichedUserRecord,
  ): Promise<AdminUserPortfolioTabResponse> {
    const u = enriched.user;
    const items = await this.prisma.portfolioItem.findMany({
      where: { userId: u.id, deletedAt: null },
      orderBy: { displayOrder: 'asc' },
      include: {
        media: {
          orderBy: { displayOrder: 'asc' },
          include: { mediaAsset: true },
        },
      },
    });

    const mapped = await Promise.all(
      items.map(async (item) => {
        const primaryAsset = item.media?.[0]?.mediaAsset ?? null;
        let presignedUrl: string | null = null;
        let thumbnailUrl: string | null = null;

        if (primaryAsset?.storageKey) {
          try {
            presignedUrl = await this.mediaSvc.getSignedReadUrl(
              primaryAsset.storageKey,
              PRESIGNED_ADMIN_TTL_SECONDS,
              true,
            );
          } catch {
            presignedUrl = null;
          }
        }
        if (primaryAsset?.thumbnailKey) {
          try {
            thumbnailUrl = await this.mediaSvc.getSignedReadUrl(
              primaryAsset.thumbnailKey,
              PRESIGNED_ADMIN_TTL_SECONDS,
              true,
            );
          } catch {
            thumbnailUrl = presignedUrl;
          }
        } else {
          thumbnailUrl = presignedUrl;
        }

        const mediaType = primaryAsset
          ? primaryAsset.mediaType
          : item.externalUrl
            ? 'LINK'
            : 'DOCUMENT';

        return {
          id: item.id,
          title: item.title,
          description: item.description ?? null,
          mediaType,
          mimeType: primaryAsset?.mimeType ?? null,
          presignedUrl,
          thumbnailUrl,
          externalUrl: item.externalUrl ?? null,
          visibility: item.visibility,
          tags: item.tags ?? [],
          createdAt: item.createdAt.toISOString(),
        };
      }),
    );

    return {
      userId: u.id,
      membershipPlan: enriched.membershipPlan,
      items: mapped,
    };
  }

  public async loadAssignmentsTab(
    enriched: EnrichedUserRecord,
  ): Promise<AdminUserAssignmentsTabResponse> {
    const userId = enriched.user.id;
    const [applications, postedAssignments] = await Promise.all([
      this.prisma.application.findMany({
        where: { applicantId: userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          assignment: {
            select: {
              id: true,
              title: true,
              currency: true,
              brand: { select: { companyName: true } },
            },
          },
        },
      }),
      this.prisma.assignment.findMany({
        where: { brand: { userId }, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          _count: { select: { applications: true } },
        },
      }),
    ]);

    const rows: AdminUserAssignmentRow[] = [
      ...applications.map((app) => ({
        id: app.id,
        kind: 'APPLICATION' as const,
        assignmentId: app.assignmentId,
        title: app.assignment.title,
        counterparty: `${app.assignment.brand.companyName} (Brand)`,
        budgetMinor: app.proposedRate,
        currency: app.currency,
        date: app.createdAt.toISOString(),
        status: app.status,
      })),
      ...postedAssignments.map((asn) => ({
        id: asn.id,
        kind: 'POSTED' as const,
        assignmentId: asn.id,
        title: asn.title,
        counterparty: `${asn._count.applications} Applicant${asn._count.applications === 1 ? '' : 's'} Received`,
        budgetMinor: asn.budgetMax || asn.budgetMin,
        currency: asn.currency,
        date: asn.createdAt.toISOString(),
        status: asn.status,
      })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return {
      userId,
      items: rows,
    };
  }

  public async loadReviewsTab(enriched: EnrichedUserRecord): Promise<AdminUserReviewsTabResponse> {
    const userId = enriched.user.id;
    const reviews = await this.prisma.review.findMany({
      where: { revieweeId: userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        reviewer: {
          select: {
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
    });

    const totalReviews = reviews.length;
    const averageRating =
      totalReviews > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(2))
        : 0;

    return {
      userId,
      averageRating,
      totalReviews,
      items: reviews.map((r) => {
        const reviewerName =
          r.reviewer.brandProfile?.companyName ||
          [r.reviewer.firstName, r.reviewer.lastName].filter(Boolean).join(' ') ||
          r.reviewer.email;
        const reviewerRole = r.reviewer.userRoles?.[0]?.role?.name ?? 'CREATOR';
        return {
          id: r.id,
          reviewerName,
          reviewerRole,
          rating: r.rating,
          feedback: r.feedback,
          assignmentTitle: r.project?.assignment?.title || 'Project',
          projectId: r.projectId,
          createdAt: r.createdAt.toISOString(),
          status: r.status,
        };
      }),
    };
  }

  public async loadPaymentsTab(
    enriched: EnrichedUserRecord,
  ): Promise<AdminUserPaymentsTabResponse> {
    const userId = enriched.user.id;
    const [intents, succeededSum] = await Promise.all([
      this.prisma.paymentIntent.findMany({
        where: {
          OR: [{ clientId: userId }, { project: { talentId: userId } }],
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          project: { select: { title: true } },
        },
      }),
      this.prisma.paymentIntent.aggregate({
        where: {
          status: 'SUCCEEDED',
          OR: [{ clientId: userId }, { project: { talentId: userId } }],
        },
        _sum: { amount: true },
      }),
    ]);

    return {
      userId,
      currentPlan: enriched.membershipPlan,
      planStatus: enriched.user.status === 'ACTIVE' ? 'Active' : enriched.user.status,
      nextRenewalAt: null,
      lifetimeValueMinor: (succeededSum._sum?.amount || 0).toString(),
      transactions: intents.map((pi) => {
        const meta = (pi.metadata ?? {}) as Record<string, unknown>;
        return {
          id: pi.id,
          description:
            typeof meta.description === 'string'
              ? meta.description
              : pi.project?.title || 'Platform Escrow Payment',
          amountMinor: pi.amount,
          currency: pi.currency,
          method: typeof meta.method === 'string' ? meta.method : pi.provider,
          providerPaymentId: pi.providerPaymentId ?? pi.providerOrderId ?? null,
          status: pi.status,
          createdAt: pi.createdAt.toISOString(),
        };
      }),
    };
  }

  public async loadActivityTab(
    enriched: EnrichedUserRecord,
  ): Promise<AdminUserActivityTabResponse> {
    const userId = enriched.user.id;
    const logs = await this.prisma.auditLog.findMany({
      where: {
        OR: [{ entityId: userId }, { userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return {
      userId,
      items: logs.map((l) => ({
        id: l.id,
        userId: l.userId ?? null,
        action: l.action,
        entity: l.entity,
        entityId: l.entityId ?? null,
        ipAddress: l.ipAddress ?? null,
        userAgent: l.userAgent ?? null,
        metadata: sanitizeAuditMetadata(l.metadata),
        createdAt: l.createdAt.toISOString(),
      })),
    };
  }

  public async loadReportsTab(enriched: EnrichedUserRecord): Promise<AdminUserReportsTabResponse> {
    const userId = enriched.user.id;
    const reports = await this.prisma.report.findMany({
      where: {
        OR: [{ targetType: 'USER', targetId: userId }, { reporterId: userId }],
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: {
        reporter: {
          select: { email: true, firstName: true, lastName: true },
        },
      },
    });

    const activeReportsCount = reports.filter(
      (r) => r.targetId === userId && (r.status === 'PENDING' || r.status === 'INVESTIGATING'),
    ).length;

    return {
      userId,
      isGoodStanding:
        activeReportsCount === 0 && !enriched.isBanned && enriched.user.status === 'ACTIVE',
      activeReportsCount,
      items: reports.map((r) => ({
        id: r.id,
        targetContent: `${r.targetType}${r.targetId === userId ? ' Profile' : ` (${r.targetId.slice(0, 8)})`}`,
        reporterName:
          [r.reporter?.firstName, r.reporter?.lastName].filter(Boolean).join(' ') ||
          r.reporter?.email ||
          'Anonymous',
        reason: r.category,
        details: r.details,
        createdAt: r.createdAt.toISOString(),
        status: r.status,
      })),
    };
  }
}
