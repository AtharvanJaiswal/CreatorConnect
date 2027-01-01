import { getPrismaClient } from '@creatorconnect/database';
import {
  FollowStateMachine,
  generateUuidV7,
  type FollowEdgeStatus,
  type RelationshipState,
} from '@creatorconnect/utils';
import type {
  FollowActionResponse,
  FollowDecisionResponse,
  FollowListQuery,
  FollowRequestsResponse,
  FollowStatusResponse,
} from '@creatorconnect/contracts';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../errors/app-error.js';
import { redisCache } from '../../services/redis-cache.js';
import { notificationsService } from '../notifications/notifications.service.js';
import { AvatarUrlResolver } from '../media/avatar-url.resolver.js';
import { toPublicUserSummary } from '../discovery/public-user-summary.mapper.js';
import { RelationshipStateResolver } from '../discovery/relationship-state.resolver.js';

export class FollowsService {
  private relationshipResolver: RelationshipStateResolver;
  private avatarResolver: AvatarUrlResolver;

  constructor(private readonly prisma = getPrismaClient()) {
    this.relationshipResolver = new RelationshipStateResolver(this.prisma);
    this.avatarResolver = new AvatarUrlResolver({ prisma: this.prisma, cache: redisCache });
  }

  private async getAcceptedCounts(targetUserId: string) {
    const [followersCount, followingCount] = await Promise.all([
      this.prisma.userFollow.count({ where: { followingId: targetUserId, status: 'ACCEPTED' } }),
      this.prisma.userFollow.count({ where: { followerId: targetUserId, status: 'ACCEPTED' } }),
    ]);
    return { followersCount, followingCount };
  }

  private isPrivateAccount(targetUser: {
    creatorProfile?: { visibility: string } | null;
    professionalProfile?: { visibility: string } | null;
    brandProfile?: { visibility: string } | null;
    podcasterProfile?: { visibility: string } | null;
  }): boolean {
    return (
      targetUser.creatorProfile?.visibility === 'PRIVATE' ||
      targetUser.professionalProfile?.visibility === 'PRIVATE' ||
      targetUser.brandProfile?.visibility === 'PRIVATE' ||
      targetUser.podcasterProfile?.visibility === 'PRIVATE'
    );
  }

  /**
   * Idempotently follows or requests to follow an active, non-blocked user.
   * Uses FollowStateMachine + Postgres unique(followerId, followingId) to prevent duplicates.
   */
  public async followTarget(
    followerId: string,
    followingId: string,
    options?: { mode?: 'follow' | 'request' | undefined },
  ): Promise<FollowActionResponse> {
    if (followerId === followingId) {
      throw new BadRequestError('You cannot follow yourself.');
    }

    const [targetUser, actorUser, block, existing] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: followingId },
        select: {
          id: true,
          status: true,
          creatorProfile: { select: { visibility: true } },
          professionalProfile: { select: { visibility: true } },
          brandProfile: { select: { visibility: true } },
          podcasterProfile: { select: { visibility: true } },
        },
      }),
      this.prisma.user.findUnique({
        where: { id: followerId },
        select: { firstName: true, lastName: true },
      }),
      this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: followerId, blockedId: followingId },
            { blockerId: followingId, blockedId: followerId },
          ],
        },
        select: { id: true },
      }),
      this.prisma.userFollow.findUnique({
        where: { followerId_followingId: { followerId, followingId } },
        select: { id: true, status: true },
      }),
    ]);

    if (!targetUser || targetUser.status !== 'ACTIVE') {
      throw new NotFoundError('Target user not found.');
    }
    if (block) {
      throw new ForbiddenError('Cannot follow a blocked user.');
    }

    // Already FOLLOWING or REQUESTED: idempotent return with zero duplicate notifications
    if (existing) {
      const existingStatus: FollowEdgeStatus =
        existing.status === 'PENDING' ? 'PENDING' : 'ACCEPTED';
      const state: RelationshipState = existingStatus === 'PENDING' ? 'REQUESTED' : 'FOLLOWING';
      const counts = await this.getAcceptedCounts(followingId);
      return {
        following: existingStatus === 'ACCEPTED',
        followerId,
        followingId,
        created: false,
        status: existingStatus,
        relationshipState: state,
        ...counts,
      };
    }

    const requiresApproval = options?.mode === 'request' || this.isPrivateAccount(targetUser);
    const targetStatus: FollowEdgeStatus = requiresApproval ? 'PENDING' : 'ACCEPTED';
    const nextState = FollowStateMachine.transition(
      'NONE',
      targetStatus === 'PENDING' ? 'REQUEST' : 'FOLLOW',
    );

    let created = false;
    try {
      await this.prisma.userFollow.create({
        data: {
          id: generateUuidV7(),
          followerId,
          followingId,
          status: targetStatus,
          ...(targetStatus === 'ACCEPTED' ? { acceptedAt: new Date() } : {}),
        },
      });
      created = true;
    } catch (err: any) {
      if (err?.code !== 'P2002') {
        throw err;
      }
    }

    if (created) {
      const actorName =
        [actorUser?.firstName, actorUser?.lastName].filter(Boolean).join(' ').trim() || 'A creator';
      void notificationsService.enqueueSafe({
        recipientId: followingId,
        actorId: followerId,
        actorName,
        type: targetStatus === 'PENDING' ? 'FOLLOW_REQUEST' : 'FOLLOW',
        entityType: 'User',
        entityId: followingId,
        bucketTimestamp: Math.floor(Date.now() / 60_000),
      });
      void redisCache.invalidateDiscoveryCaches();
    }

    const resolvedMap = await this.relationshipResolver.resolveRelationshipMap(followerId, [
      followingId,
    ]);
    const finalState = resolvedMap.get(followingId) ?? nextState;
    const finalStatus: FollowEdgeStatus = finalState === 'REQUESTED' ? 'PENDING' : 'ACCEPTED';
    const counts = await this.getAcceptedCounts(followingId);

    return {
      following: finalState === 'FOLLOWING',
      followerId,
      followingId,
      created,
      status: finalStatus,
      relationshipState: finalState,
      ...counts,
    };
  }

  /**
   * Unfollows or cancels a pending follow request (-> NONE or FOLLOWS_YOU if reciprocal).
   */
  public async unfollowOrCancel(
    followerId: string,
    followingId: string,
  ): Promise<FollowActionResponse> {
    if (followerId === followingId) {
      throw new BadRequestError('You cannot unfollow yourself.');
    }

    const deleted = await this.prisma.userFollow.deleteMany({
      where: { followerId, followingId },
    });

    if (deleted.count > 0) {
      void redisCache.invalidateDiscoveryCaches();
    }

    const [resolvedMap, counts] = await Promise.all([
      this.relationshipResolver.resolveRelationshipMap(followerId, [followingId]),
      this.getAcceptedCounts(followingId),
    ]);

    return {
      following: false,
      followerId,
      followingId,
      relationshipState: resolvedMap.get(followingId) ?? 'NONE',
      ...counts,
    };
  }

  /**
   * Returns current relationship state & accepted follower/following counts for a user.
   */
  public async getFollowStatus(
    targetUserId: string,
    callerId?: string,
  ): Promise<FollowStatusResponse> {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, status: true },
    });
    if (!target || target.status !== 'ACTIVE') {
      throw new NotFoundError('Target user not found.');
    }

    const [counts, relationshipMap] = await Promise.all([
      this.getAcceptedCounts(targetUserId),
      this.relationshipResolver.resolveRelationshipMap(callerId, [targetUserId]),
    ]);

    const relationshipState = relationshipMap.get(targetUserId) ?? 'NONE';
    return {
      targetUserId,
      following: relationshipState === 'FOLLOWING',
      relationshipState,
      ...counts,
    };
  }

  /**
   * Lists pending incoming follow requests for the authenticated user.
   */
  public async listIncomingRequests(
    recipientId: string,
    query: FollowListQuery,
  ): Promise<FollowRequestsResponse> {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
    const whereClause = {
      followingId: recipientId,
      status: 'PENDING' as const,
      follower: { status: 'ACTIVE' as const },
    };

    const [totalCount, rows] = await Promise.all([
      this.prisma.userFollow.count({ where: whereClause }),
      this.prisma.userFollow.findMany({
        where: whereClause,
        take: limit + 1,
        ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          follower: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              avatarUrl: true,
              avatarMediaId: true,
              avatarMedia: {
                select: { id: true, status: true, storageKey: true, thumbnailKey: true },
              },
              creatorProfile: { select: { isVerified: true } },
              brandProfile: { select: { companyName: true, isVerified: true } },
              professionalProfile: { select: { id: true } },
              podcasterProfile: { select: { id: true } },
            },
          },
        },
      }),
    ]);

    const hasMore = rows.length > limit;
    const sliced = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? sliced[sliced.length - 1]!.id : null;

    const avatarMap = await this.avatarResolver.resolveAvatarUrlMap(
      sliced.map((row) => ({
        userId: row.follower.id,
        avatarUrl: row.follower.avatarUrl,
        avatarMediaId: row.follower.avatarMediaId,
        avatarMedia: row.follower.avatarMedia,
      })),
      { preferThumbnail: true },
    );

    const items = sliced.map((row) => {
      const u = row.follower;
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
        id: row.id,
        requesterId: u.id,
        name: summary.displayName,
        handle: summary.handle,
        avatarUrl: summary.avatarUrl ?? null,
        role: summary.role,
        isVerified: summary.isVerified,
        requestedAt: row.createdAt.toISOString(),
      };
    });

    return {
      items,
      nextCursor,
      hasMore,
      totalCount,
    };
  }

  /**
   * Accepts an incoming PENDING follow request (REQUESTED -> FOLLOWING) and emits FOLLOW_ACCEPTED.
   */
  public async acceptFollowRequest(
    recipientId: string,
    requesterId: string,
  ): Promise<FollowDecisionResponse> {
    if (recipientId === requesterId) {
      throw new BadRequestError('You cannot accept a follow request from yourself.');
    }

    const [edge, recipientUser] = await Promise.all([
      this.prisma.userFollow.findUnique({
        where: {
          followerId_followingId: { followerId: requesterId, followingId: recipientId },
        },
        select: { id: true, status: true },
      }),
      this.prisma.user.findUnique({
        where: { id: recipientId },
        select: { firstName: true, lastName: true },
      }),
    ]);

    if (!edge) {
      throw new NotFoundError('Follow request not found.');
    }

    if (edge.status === 'PENDING') {
      FollowStateMachine.transition('REQUESTED', 'ACCEPT');
      await this.prisma.userFollow.update({
        where: { id: edge.id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      });

      const actorName =
        [recipientUser?.firstName, recipientUser?.lastName].filter(Boolean).join(' ').trim() ||
        'A creator';
      void notificationsService.enqueueSafe({
        recipientId: requesterId,
        actorId: recipientId,
        actorName,
        type: 'FOLLOW_ACCEPTED',
        entityType: 'User',
        entityId: recipientId,
        bucketTimestamp: Math.floor(Date.now() / 60_000),
      });
      void redisCache.invalidateDiscoveryCaches();
    }

    const counts = await this.getAcceptedCounts(recipientId);
    return {
      success: true,
      requesterId,
      recipientId,
      status: 'ACCEPTED',
      relationshipState: 'FOLLOWING',
      ...counts,
    };
  }

  /**
   * Declines/removes an incoming PENDING follow request (REQUESTED -> NONE).
   */
  public async rejectFollowRequest(
    recipientId: string,
    requesterId: string,
  ): Promise<FollowDecisionResponse> {
    if (recipientId === requesterId) {
      throw new BadRequestError('Invalid follow request target.');
    }

    FollowStateMachine.transition('REQUESTED', 'REJECT');
    const deleted = await this.prisma.userFollow.deleteMany({
      where: {
        followerId: requesterId,
        followingId: recipientId,
        status: 'PENDING',
      },
    });

    if (deleted.count > 0) {
      void redisCache.invalidateDiscoveryCaches();
    }

    const counts = await this.getAcceptedCounts(recipientId);
    return {
      success: true,
      requesterId,
      recipientId,
      status: 'REJECTED',
      relationshipState: 'NONE',
      ...counts,
    };
  }
}

export const followsService = new FollowsService();
