import pino from 'pino';
import { generateUuidV7, isValidExternalHttpUrl } from '@creatorconnect/utils';
import type { UserIdentity } from '@creatorconnect/auth';
import type {
  AdminPermission,
  RoleType,
  UpdateProfileRequest,
  UserResponse,
} from '@creatorconnect/contracts';
import { UserStatus, getPrismaClient } from '@creatorconnect/database';
import { IUserRepository, userRepository } from '../../repositories/user.repository.js';
import { redisCache, RedisCacheService } from '../../services/redis-cache.js';
import { mediaService, MediaService } from '../media/media.service.js';
import { AvatarUrlResolver } from '../media/avatar-url.resolver.js';
import { notificationsService } from '../notifications/notifications.service.js';
import {
  IdentityNotSyncedError,
  NotFoundError,
  ForbiddenError,
  InvalidMediaStateError,
  BadRequestError,
} from '../../errors/app-error.js';
import { loggerConfig } from '../../plugins/logger.js';
import { toUserResponse } from './user-response.mapper.js';

/**
 * Module-level structured logger for UsersService.
 * Reuses the application-wide Pino configuration (redaction rules, log level).
 */
const logger = pino(loggerConfig);

export class UsersService {
  private userRepo: IUserRepository;
  private cache: RedisCacheService;
  private mediaSvc: MediaService;
  private avatarResolver: AvatarUrlResolver;

  constructor(repo?: IUserRepository, cacheSvc?: RedisCacheService, media?: MediaService) {
    this.userRepo = repo || userRepository;
    this.cache = cacheSvc || redisCache;
    this.mediaSvc = media || mediaService;
    this.avatarResolver = new AvatarUrlResolver({
      mediaSvc: this.mediaSvc,
      cache: this.cache,
    });
  }

  private async mapEffectiveAvatarUrl(record: {
    avatarUrl: string | null;
    avatarMedia?: { id: string; status: string; storageKey: string } | null;
  }): Promise<string | null> {
    return this.avatarResolver.resolveAvatarUrl(record, {
      ttlSeconds: 900,
      preferThumbnail: false,
    });
  }

  private async mapEffectiveBanner(record: {
    bannerMediaAssetId?: string | null;
    bannerMedia?: {
      id: string;
      status: string;
      storageKey: string;
      previewKey: string | null;
    } | null;
  }): Promise<{ bannerUrl: string | null; bannerMediaAssetId: string | null }> {
    const bannerMediaAssetId = record.bannerMediaAssetId ?? null;
    if (record.bannerMedia && record.bannerMedia.status === 'ACTIVE') {
      const readKey = record.bannerMedia.previewKey || record.bannerMedia.storageKey;
      try {
        const bannerUrl = await this.mediaSvc.getSignedReadUrl(readKey, 900, true);
        return { bannerUrl, bannerMediaAssetId: record.bannerMedia.id };
      } catch {
        return { bannerUrl: null, bannerMediaAssetId };
      }
    }

    return { bannerUrl: null, bannerMediaAssetId };
  }

  private async resolveEffectiveMediaUrls(userId: string): Promise<{
    avatarUrl: string | null;
    bannerUrl: string | null;
    bannerMediaAssetId: string | null;
  }> {
    const prisma = getPrismaClient();
    const record = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        avatarUrl: true,
        avatarMediaId: true,
        avatarMedia: {
          select: {
            id: true,
            status: true,
            storageKey: true,
          },
        },
        bannerMediaAssetId: true,
        bannerMedia: {
          select: {
            id: true,
            status: true,
            storageKey: true,
            previewKey: true,
          },
        },
      },
    });
    if (!record) return { avatarUrl: null, bannerUrl: null, bannerMediaAssetId: null };

    const [avatarUrl, banner] = await Promise.all([
      this.mapEffectiveAvatarUrl(record),
      this.mapEffectiveBanner(record),
    ]);
    return {
      avatarUrl,
      bannerUrl: banner.bannerUrl,
      bannerMediaAssetId: banner.bannerMediaAssetId,
    };
  }

  public async getProfile(userId: string, hydratedUser?: UserIdentity): Promise<UserResponse> {
    const prisma = getPrismaClient();

    if (hydratedUser && hydratedUser.id === userId) {
      const record = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          avatarUrl: true,
          avatarMedia: {
            select: {
              id: true,
              status: true,
              storageKey: true,
            },
          },
          bannerMediaAssetId: true,
          bannerMedia: {
            select: {
              id: true,
              status: true,
              storageKey: true,
              previewKey: true,
            },
          },
        },
      });
      if (!record) {
        throw new IdentityNotSyncedError('User profile not found.');
      }

      const [avatarUrl, banner] = await Promise.all([
        this.mapEffectiveAvatarUrl(record),
        this.mapEffectiveBanner(record),
      ]);
      return toUserResponse(
        {
          ...hydratedUser,
          firstName: record.firstName,
          lastName: record.lastName,
        },
        avatarUrl,
        banner,
      );
    }

    const record = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: { include: { role: true } },
        adminUserRoles: {
          include: {
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
        avatarMedia: {
          select: {
            id: true,
            status: true,
            storageKey: true,
          },
        },
        bannerMedia: {
          select: {
            id: true,
            status: true,
            storageKey: true,
            previewKey: true,
          },
        },
      },
    });
    if (!record) {
      throw new IdentityNotSyncedError('User profile not found.');
    }

    const roles = record.userRoles.map((ur) => ur.role.name as RoleType);
    let adminRoles: string[] | undefined;
    let adminPermissions: AdminPermission[] | undefined;
    if (roles.includes('ADMIN')) {
      if (record.adminUserRoles.length > 0) {
        adminRoles = record.adminUserRoles.map((aur) => aur.role.name);
        const perms = new Set<AdminPermission>();
        for (const aur of record.adminUserRoles) {
          for (const rp of aur.role.permissions || []) {
            if (rp.permission?.name) perms.add(rp.permission.name as AdminPermission);
          }
        }
        adminPermissions = Array.from(perms);
      } else {
        adminRoles = [];
        adminPermissions = [];
      }
    }

    const [avatarUrl, banner] = await Promise.all([
      this.mapEffectiveAvatarUrl(record),
      this.mapEffectiveBanner(record),
    ]);
    return toUserResponse(
      {
        id: record.id,
        supabaseAuthId: record.supabaseAuthId,
        email: record.email,
        firstName: record.firstName,
        lastName: record.lastName,
        status: record.status,
        roles,
        adminRoles,
        adminPermissions,
      },
      avatarUrl,
      banner,
    );
  }

  public async updateProfile(userId: string, input: UpdateProfileRequest): Promise<UserResponse> {
    const updateData: {
      firstName?: string;
      lastName?: string;
      avatarUrl?: string | null;
      avatarMediaId?: string | null;
      bannerMediaAssetId?: string | null;
    } = {};

    if (input.firstName !== undefined) updateData.firstName = input.firstName;
    if (input.lastName !== undefined) updateData.lastName = input.lastName;

    if (input.avatarMediaId !== undefined) {
      if (input.avatarMediaId === null) {
        updateData.avatarMediaId = null;
        updateData.avatarUrl = null;
      } else {
        const prisma = getPrismaClient();
        const asset = await prisma.mediaAsset.findUnique({
          where: { id: input.avatarMediaId },
        });
        if (!asset) {
          throw new NotFoundError('Referenced avatar media asset not found.');
        }
        if (asset.userId !== userId) {
          throw new ForbiddenError('Cannot use another user media asset as your avatar.');
        }
        if (asset.purpose !== 'PROFILE_AVATAR') {
          throw new BadRequestError('Only PROFILE_AVATAR media assets can be used as user avatar.');
        }
        if (asset.status !== 'ACTIVE') {
          throw new InvalidMediaStateError(
            `Avatar media must be ACTIVE before binding (current state: ${asset.status}).`,
          );
        }
        updateData.avatarMediaId = asset.id;
        updateData.avatarUrl = null;
      }
    } else if (input.avatarUrl !== undefined) {
      if (!isValidExternalHttpUrl(input.avatarUrl, { allowHttp: true })) {
        throw new BadRequestError('avatarUrl must be a valid http:// or https:// URL.');
      }
      updateData.avatarUrl = input.avatarUrl;
    }

    if (input.bannerMediaAssetId !== undefined) {
      if (input.bannerMediaAssetId === null) {
        updateData.bannerMediaAssetId = null;
      } else {
        const prisma = getPrismaClient();
        const bannerAsset = await prisma.mediaAsset.findUnique({
          where: { id: input.bannerMediaAssetId },
        });
        if (!bannerAsset) {
          throw new NotFoundError('Referenced banner media asset not found.');
        }
        if (bannerAsset.userId !== userId) {
          throw new ForbiddenError('Cannot use another user media asset as your banner.');
        }
        if (bannerAsset.purpose !== 'PROFILE_BANNER') {
          throw new BadRequestError(
            'Only PROFILE_BANNER media assets can be used as profile banner.',
          );
        }
        if (bannerAsset.status !== 'ACTIVE') {
          throw new InvalidMediaStateError(
            `Banner media must be ACTIVE before binding (current state: ${bannerAsset.status}).`,
          );
        }
        updateData.bannerMediaAssetId = bannerAsset.id;
      }
    }

    let previousAvatarMediaId: string | null = null;
    if (input.avatarMediaId !== undefined || input.avatarUrl !== undefined) {
      const prev = await getPrismaClient().user.findUnique({
        where: { id: userId },
        select: { avatarMediaId: true },
      });
      previousAvatarMediaId = prev?.avatarMediaId ?? null;
    }

    const updated = await this.userRepo.updateProfile(userId, updateData);

    // Invalidate cached identity, avatar URLs, and discovery caches immediately
    await this.avatarResolver.invalidateAvatarCaches({
      userId,
      supabaseAuthId: updated.supabaseAuthId,
      mediaId: previousAvatarMediaId || input.avatarMediaId,
    });
    if (input.avatarMediaId && input.avatarMediaId !== previousAvatarMediaId) {
      await this.avatarResolver.invalidateAvatarCaches({ mediaId: input.avatarMediaId });
    }

    const media = await this.resolveEffectiveMediaUrls(userId);
    return toUserResponse(updated, media.avatarUrl, {
      bannerUrl: media.bannerUrl,
      bannerMediaAssetId: media.bannerMediaAssetId,
    });
  }

  /**
   * Idempotently clears the user's current profile picture reference and deletes
   * the underlying active PROFILE_AVATAR asset when not protected by a legal hold.
   */
  public async removeAvatar(userId: string): Promise<UserResponse> {
    const prisma = getPrismaClient();
    const record = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarMediaId: true },
    });
    if (!record) {
      throw new IdentityNotSyncedError('User profile not found.');
    }

    if (record.avatarMediaId) {
      await this.mediaSvc.deleteAsset(userId, record.avatarMediaId, false);
    } else {
      await this.userRepo.updateProfile(userId, { avatarUrl: null, avatarMediaId: null });
    }

    const updated = await this.userRepo.findById(userId);
    if (!updated) {
      throw new IdentityNotSyncedError('User profile not found.');
    }
    await this.avatarResolver.invalidateAvatarCaches({
      userId,
      supabaseAuthId: updated.supabaseAuthId,
      mediaId: record.avatarMediaId,
    });
    return toUserResponse(updated, null);
  }

  /**
   * Concurrency-safe status update enforcing the last active admin invariant.
   * Transactionally executes row locking in PostgreSQL, then invalidates Redis post-commit.
   */
  public async updateUserStatus(
    targetUserId: string,
    newStatus: UserStatus,
    adminUserId: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<UserResponse> {
    const updated = await this.userRepo.updateStatus(
      targetUserId,
      newStatus,
      adminUserId,
      ipAddress,
      userAgent,
    );

    // Immediate post-commit Redis invalidation
    const evicted = await this.cache.invalidateUser(targetUserId, updated.supabaseAuthId);
    if (!evicted) {
      // Invalidation failure is recorded in metrics and local tombstones.
      // PostgreSQL remains the sole authorization authority — stale Redis state cannot grant access.
      logger.warn(
        {
          event: 'CACHE_INVALIDATION_FAILED',
          metric: 'auth_cache_invalidation_failure_total',
          userId: targetUserId,
          note: 'Redis eviction failed post status-mutation. DB remains authoritative.',
        },
        'Cache invalidation failure: PostgreSQL remains authoritative for account status.',
      );
    }

    return toUserResponse(updated);
  }

  /**
   * Idempotently follows another active, non-blocked user and enqueues a FOLLOW notification.
   */
  public async followUser(
    followerId: string,
    followingId: string,
  ): Promise<{ following: boolean; followerId: string; followingId: string; created: boolean }> {
    if (followerId === followingId) {
      throw new BadRequestError('You cannot follow yourself.');
    }

    const prisma = getPrismaClient();
    const [targetUser, actorUser, block] = await Promise.all([
      prisma.user.findUnique({ where: { id: followingId }, select: { id: true, status: true } }),
      prisma.user.findUnique({
        where: { id: followerId },
        select: { firstName: true, lastName: true },
      }),
      prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: followerId, blockedId: followingId },
            { blockerId: followingId, blockedId: followerId },
          ],
        },
        select: { id: true },
      }),
    ]);

    if (!targetUser || targetUser.status !== 'ACTIVE') {
      throw new NotFoundError('Target user not found.');
    }
    if (block) {
      throw new ForbiddenError('Cannot follow a blocked user.');
    }

    const existing = await prisma.userFollow.findUnique({
      where: { followerId_followingId: { followerId, followingId } },
      select: { id: true },
    });

    if (!existing) {
      await prisma.userFollow.create({
        data: { id: generateUuidV7(), followerId, followingId },
      });

      const actorName =
        [actorUser?.firstName, actorUser?.lastName].filter(Boolean).join(' ').trim() || 'A creator';
      void notificationsService.enqueueSafe({
        recipientId: followingId,
        actorId: followerId,
        actorName,
        type: 'FOLLOW',
        entityType: 'User',
        entityId: followingId,
        bucketTimestamp: Math.floor(Date.now() / 60_000),
      });
    }

    return {
      following: true,
      followerId,
      followingId,
      created: !existing,
    };
  }

  /**
   * Idempotently unfollows another user.
   */
  public async unfollowUser(
    followerId: string,
    followingId: string,
  ): Promise<{ following: boolean; followerId: string; followingId: string }> {
    const prisma = getPrismaClient();
    await prisma.userFollow.deleteMany({
      where: { followerId, followingId },
    });
    return { following: false, followerId, followingId };
  }
}

export const usersService = new UsersService();
