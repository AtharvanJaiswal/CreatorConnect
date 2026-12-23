import pino from 'pino';
import { isValidExternalHttpUrl } from '@creatorconnect/utils';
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

  constructor(repo?: IUserRepository, cacheSvc?: RedisCacheService, media?: MediaService) {
    this.userRepo = repo || userRepository;
    this.cache = cacheSvc || redisCache;
    this.mediaSvc = media || mediaService;
  }

  private async mapEffectiveAvatarUrl(record: {
    avatarUrl: string | null;
    avatarMedia?: { id: string; status: string; storageKey: string } | null;
  }): Promise<string | null> {
    if (record.avatarMedia && record.avatarMedia.status === 'ACTIVE') {
      try {
        return await this.mediaSvc.getSignedReadUrl(record.avatarMedia.storageKey, 900, true);
      } catch {
        return null;
      }
    }

    return record.avatarUrl || null;
  }

  private async resolveEffectiveAvatarUrl(userId: string): Promise<string | null> {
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
      },
    });
    if (!record) return null;

    return this.mapEffectiveAvatarUrl(record);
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
        },
      });
      if (!record) {
        throw new IdentityNotSyncedError('User profile not found.');
      }

      const avatarUrl = await this.mapEffectiveAvatarUrl(record);
      return toUserResponse(
        {
          ...hydratedUser,
          firstName: record.firstName,
          lastName: record.lastName,
        },
        avatarUrl,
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

    const avatarUrl = await this.mapEffectiveAvatarUrl(record);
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
    );
  }

  public async updateProfile(userId: string, input: UpdateProfileRequest): Promise<UserResponse> {
    const updateData: {
      firstName?: string;
      lastName?: string;
      avatarUrl?: string | null;
      avatarMediaId?: string | null;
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

    const updated = await this.userRepo.updateProfile(userId, updateData);

    // Invalidate cached identity to keep profile up to date
    await this.cache.invalidateUser(userId, updated.supabaseAuthId);

    const avatarUrl = await this.resolveEffectiveAvatarUrl(userId);
    return toUserResponse(updated, avatarUrl);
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
    await this.cache.invalidateUser(userId, updated.supabaseAuthId);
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
}

export const usersService = new UsersService();
