import {
  getPrismaClient,
  type PrismaClient,
  type SocialPlatform,
  type SocialVerificationMethod,
  type SocialVerificationStatus,
} from '@creatorconnect/database';
import type { SocialAccountDto, SocialVerificationDto } from '@creatorconnect/contracts';
import { generateUuidV7 } from '@creatorconnect/utils';

export function mapSocialAccountDto(row: any): SocialAccountDto {
  return {
    id: row.id,
    platform: row.platform,
    platformUserId: row.platformUserId ?? null,
    handle: row.handle,
    normalizedHandle: row.normalizedHandle,
    displayName: row.displayName ?? null,
    profileUrl: row.profileUrl ?? null,
    avatarUrl: row.avatarUrl ?? null,
    accountType: row.accountType ?? null,
    followersCount: row.followersCount ?? null,
    mediaCount: row.mediaCount ?? null,
    viewCount:
      row.viewCount !== null && row.viewCount !== undefined ? row.viewCount.toString() : null,
    verificationMethod: row.verificationMethod ?? null,
    verificationStatus: row.verificationStatus,
    hasOAuthToken: Boolean(row.encryptedAccessToken),
    tokenExpiresAt: row.tokenExpiresAt ? new Date(row.tokenExpiresAt).toISOString() : null,
    verifiedAt: row.verifiedAt ? new Date(row.verifiedAt).toISOString() : null,
    lastSyncedAt: row.lastSyncedAt ? new Date(row.lastSyncedAt).toISOString() : null,
    cooldownUntil: row.cooldownUntil ? new Date(row.cooldownUntil).toISOString() : null,
    rejectionReason: row.rejectionReason ?? null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export function mapSocialVerificationDto(row: any): SocialVerificationDto {
  return {
    id: row.id,
    platform: row.platform,
    method: row.method,
    status: row.status,
    submittedHandle: row.submittedHandle,
    challengeCode: row.challengeCode ?? null,
    challengeExpiresAt: row.challengeExpiresAt
      ? new Date(row.challengeExpiresAt).toISOString()
      : null,
    followersSnapshot: row.followersSnapshot ?? null,
    proofMediaId: row.proofMediaId ?? null,
    proofUrl: row.proofUrl ?? null,
    attemptsCount: row.attemptsCount ?? 0,
    decisionReason: row.decisionReason ?? null,
    reviewedAt: row.reviewedAt ? new Date(row.reviewedAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export class SocialVerificationRepository {
  public readonly prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient || getPrismaClient();
  }

  public async findPlatformSettingValue(key: string): Promise<string | null> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key },
      select: { value: true },
    });
    if (!setting) return null;
    if (typeof setting.value === 'string' || typeof setting.value === 'number') {
      return String(setting.value);
    }
    if (setting.value && typeof setting.value === 'object' && 'value' in (setting.value as any)) {
      return String((setting.value as any).value);
    }
    return null;
  }

  public async listUserAccountsAndVerifications(userId: string) {
    const [accounts, verifications, creatorProfile] = await Promise.all([
      this.prisma.socialAccount.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.socialVerification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.creatorProfile.findUnique({
        where: { userId },
        select: { isVerified: true },
      }),
    ]);

    return {
      accounts,
      verifications,
      isCreatorVerified: Boolean(creatorProfile?.isVerified),
    };
  }

  public async findAccountByUserAndPlatform(userId: string, platform: SocialPlatform) {
    return this.prisma.socialAccount.findUnique({
      where: { userId_platform: { userId, platform } },
    });
  }

  public async findAccountById(id: string) {
    return this.prisma.socialAccount.findUnique({
      where: { id },
    });
  }

  public async findConflictingVerifiedAccount(params: {
    platform: SocialPlatform;
    excludeUserId: string;
    platformUserId?: string | null;
    normalizedHandle?: string | null;
  }) {
    const orFilters: any[] = [];
    if (params.platformUserId) {
      orFilters.push({ platformUserId: params.platformUserId });
    }
    if (params.normalizedHandle) {
      orFilters.push({ normalizedHandle: params.normalizedHandle });
    }
    if (orFilters.length === 0) return null;

    return this.prisma.socialAccount.findFirst({
      where: {
        platform: params.platform,
        verificationStatus: 'VERIFIED',
        userId: { not: params.excludeUserId },
        OR: orFilters,
      },
      select: {
        id: true,
        userId: true,
        handle: true,
        platformUserId: true,
      },
    });
  }

  public async findLatestChallengeForUser(
    userId: string,
    platform: SocialPlatform,
    normalizedHandle?: string,
  ) {
    return this.prisma.socialVerification.findFirst({
      where: {
        userId,
        platform,
        method: 'CODE_IN_BIO',
        ...(normalizedHandle ? { normalizedHandle } : {}),
        status: { in: ['CODE_ISSUED', 'PENDING_REVIEW', 'REJECTED'] },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  public async findMediaAssetForUser(mediaId: string, userId: string) {
    return this.prisma.mediaAsset.findFirst({
      where: { id: mediaId, userId, deletedAt: null },
      select: { id: true, storageKey: true, status: true },
    });
  }

  public async syncCreatorVerifiedFlag(tx: any, userId: string): Promise<boolean> {
    const verifiedCount = await tx.socialAccount.count({
      where: {
        userId,
        verificationStatus: 'VERIFIED',
      },
    });
    const isVerified = verifiedCount > 0;
    await tx.creatorProfile.updateMany({
      where: { userId },
      data: { isVerified },
    });
    return isVerified;
  }

  public async syncCreatorSocialLinksEntry(
    tx: any,
    userId: string,
    platform: SocialPlatform,
    entryData: {
      handle: string;
      profileUrl: string;
      followersCount: number | null;
      verified: boolean;
      method: string;
      lastVerifiedAt: string | null;
    },
  ): Promise<void> {
    const profile = await tx.creatorProfile.findUnique({
      where: { userId },
      select: { id: true, socialLinks: true },
    });
    if (!profile) return;

    const existingList: any[] = Array.isArray(profile.socialLinks) ? [...profile.socialLinks] : [];
    const platformLower = platform.toLowerCase();
    const filtered = existingList.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        String(item.platform || item.provider || '').toLowerCase() !== platformLower,
    );

    filtered.push({
      platform: platform === 'YOUTUBE' ? 'YouTube' : 'Instagram',
      url: entryData.profileUrl,
      handle: entryData.handle,
      followers: entryData.followersCount,
      verified: entryData.verified,
      method: entryData.method,
      lastVerifiedAt: entryData.lastVerifiedAt,
    });

    await tx.creatorProfile.update({
      where: { id: profile.id },
      data: { socialLinks: filtered },
    });
  }

  public async findVerificationByIdWithRelations(id: string) {
    return this.prisma.socialVerification.findUnique({
      where: { id },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
        socialAccount: {
          select: {
            id: true,
            handle: true,
            profileUrl: true,
            followersCount: true,
            verificationStatus: true,
          },
        },
        reviewedBy: {
          select: { id: true, email: true },
        },
        proofMedia: {
          select: { id: true, storageKey: true, status: true },
        },
      },
    });
  }

  public async listAdminVerifications(params: {
    platform?: SocialPlatform | undefined;
    method?: SocialVerificationMethod | undefined;
    status?: SocialVerificationStatus | undefined;
    search?: string | undefined;
    skip: number;
    take: number;
  }) {
    const where: any = {};
    if (params.platform) where.platform = params.platform;
    if (params.method) where.method = params.method;
    if (params.status) where.status = params.status;
    if (params.search?.trim()) {
      const term = params.search.trim();
      where.OR = [
        { submittedHandle: { contains: term, mode: 'insensitive' } },
        { challengeCode: { contains: term, mode: 'insensitive' } },
        { user: { email: { contains: term, mode: 'insensitive' } } },
        { user: { firstName: { contains: term, mode: 'insensitive' } } },
        { user: { lastName: { contains: term, mode: 'insensitive' } } },
      ];
    }

    const [total, items, pendingReview, codeIssued, verified, rejected] = await Promise.all([
      this.prisma.socialVerification.count({ where }),
      this.prisma.socialVerification.findMany({
        where,
        include: {
          user: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
          socialAccount: {
            select: {
              id: true,
              handle: true,
              profileUrl: true,
              followersCount: true,
              verificationStatus: true,
            },
          },
          reviewedBy: {
            select: { id: true, email: true },
          },
          proofMedia: {
            select: { id: true, storageKey: true, status: true },
          },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
        skip: params.skip,
        take: params.take,
      }),
      this.prisma.socialVerification.count({ where: { status: 'PENDING_REVIEW' } }),
      this.prisma.socialVerification.count({ where: { status: 'CODE_ISSUED' } }),
      this.prisma.socialVerification.count({ where: { status: 'VERIFIED' } }),
      this.prisma.socialVerification.count({ where: { status: 'REJECTED' } }),
    ]);

    return {
      total,
      items,
      counts: { pendingReview, codeIssued, verified, rejected },
    };
  }

  public async createAuditEntry(
    tx: any,
    params: {
      actorId: string;
      action: string;
      entityId: string;
      metadata: Record<string, unknown>;
      ipAddress?: string | undefined;
    },
  ) {
    return tx.auditLog.create({
      data: {
        id: generateUuidV7(),
        userId: params.actorId,
        action: params.action,
        entity: 'SocialVerification',
        entityId: params.entityId,
        ipAddress: params.ipAddress ?? null,
        metadata: params.metadata,
      },
    });
  }
}

export const socialVerificationRepository = new SocialVerificationRepository();
