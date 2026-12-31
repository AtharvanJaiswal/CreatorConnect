import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  FollowStateMachine,
  InvalidFollowTransitionError,
  computePairRelationshipState,
} from '@creatorconnect/utils';
import { BadRequestError } from '../../errors/app-error.js';
import { RelationshipStateResolver } from './relationship-state.resolver.js';
import { DiscoveryModuleDService } from './discovery.module-d.service.js';
import { DiscoveryService } from './discovery.service.js';
import { FollowsService } from '../follows/follows.service.js';

vi.mock('../notifications/notifications.service.js', () => ({
  notificationsService: {
    enqueueSafe: vi.fn().mockResolvedValue(undefined),
  },
}));

import { notificationsService } from '../notifications/notifications.service.js';

describe('RelationshipStateResolver, FollowStateMachine & Self/Blocked Exclusion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('FollowStateMachine enforces declarative Instagram transitions', () => {
    expect(FollowStateMachine.transition('NONE', 'FOLLOW')).toBe('FOLLOWING');
    expect(FollowStateMachine.transition('NONE', 'REQUEST')).toBe('REQUESTED');
    expect(FollowStateMachine.transition('FOLLOWS_YOU', 'FOLLOW')).toBe('FOLLOWING');
    expect(FollowStateMachine.transition('REQUESTED', 'ACCEPT')).toBe('FOLLOWING');
    expect(FollowStateMachine.transition('REQUESTED', 'CANCEL_REQUEST')).toBe('NONE');
    expect(FollowStateMachine.transition('REQUESTED', 'REJECT')).toBe('NONE');
    expect(FollowStateMachine.transition('FOLLOWING', 'UNFOLLOW')).toBe('NONE');

    expect(() => FollowStateMachine.transition('SELF', 'FOLLOW')).toThrow(
      InvalidFollowTransitionError,
    );
    expect(() => FollowStateMachine.transition('FOLLOWING', 'ACCEPT')).toThrow(
      InvalidFollowTransitionError,
    );
  });

  it('computePairRelationshipState prioritizes SELF > FOLLOWING > REQUESTED > FOLLOWS_YOU > NONE', () => {
    expect(
      computePairRelationshipState({
        viewerId: 'u1',
        targetId: 'u1',
        outgoingStatus: 'ACCEPTED',
      }),
    ).toBe('SELF');
    expect(
      computePairRelationshipState({
        viewerId: 'u1',
        targetId: 'u2',
        outgoingStatus: 'ACCEPTED',
        incomingStatus: 'ACCEPTED',
      }),
    ).toBe('FOLLOWING');
    expect(
      computePairRelationshipState({
        viewerId: 'u1',
        targetId: 'u2',
        outgoingStatus: 'PENDING',
        incomingStatus: 'ACCEPTED',
      }),
    ).toBe('REQUESTED');
    expect(
      computePairRelationshipState({
        viewerId: 'u1',
        targetId: 'u2',
        outgoingStatus: null,
        incomingStatus: 'ACCEPTED',
      }),
    ).toBe('FOLLOWS_YOU');
    expect(
      computePairRelationshipState({
        viewerId: 'u1',
        targetId: 'u2',
        outgoingStatus: null,
        incomingStatus: 'PENDING',
      }),
    ).toBe('NONE');
  });

  it('RelationshipStateResolver fetches all edges in a single O(1) batched query', async () => {
    const findMany = vi.fn().mockResolvedValue([
      { followerId: 'viewer-1', followingId: 'u-following', status: 'ACCEPTED' },
      { followerId: 'viewer-1', followingId: 'u-requested', status: 'PENDING' },
      { followerId: 'u-follows-you', followingId: 'viewer-1', status: 'ACCEPTED' },
      { followerId: 'u-following', followingId: 'viewer-1', status: 'ACCEPTED' },
    ]);

    const resolver = new RelationshipStateResolver({ userFollow: { findMany } } as any);
    const map = await resolver.resolveRelationshipMap('viewer-1', [
      'viewer-1',
      'u-following',
      'u-requested',
      'u-follows-you',
      'u-none',
    ]);

    expect(findMany).toHaveBeenCalledTimes(1);
    expect(map.get('viewer-1')).toBe('SELF');
    expect(map.get('u-following')).toBe('FOLLOWING');
    expect(map.get('u-requested')).toBe('REQUESTED');
    expect(map.get('u-follows-you')).toBe('FOLLOWS_YOU');
    expect(map.get('u-none')).toBe('NONE');
  });

  it('DiscoveryModuleDService excludes self & blocked users in discover and recommendations and overlays relationshipState', async () => {
    const userFindMany = vi.fn().mockResolvedValue([
      {
        id: 'viewer-1',
        firstName: 'Viewer',
        lastName: 'Self',
        email: 'viewer@gmail.com',
        avatarUrl: null,
        avatarMedia: null,
        creatorProfile: { categories: [], completionScore: 100, isVerified: true },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
      {
        id: 'blocked-1',
        firstName: 'Blocked',
        lastName: 'User',
        email: 'blocked@gmail.com',
        avatarUrl: null,
        avatarMedia: null,
        creatorProfile: { categories: [], completionScore: 100, isVerified: false },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
      {
        id: 'creator-2',
        firstName: 'Aarav',
        lastName: 'Sen',
        email: 'aarav@gmail.com',
        avatarUrl: null,
        avatarMedia: null,
        creatorProfile: { categories: [], completionScore: 100, isVerified: true },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
      {
        id: 'creator-3',
        firstName: 'Riya',
        lastName: 'Kapur',
        email: 'riya@gmail.com',
        avatarUrl: null,
        avatarMedia: null,
        creatorProfile: { categories: [], completionScore: 95, isVerified: false },
        brandProfile: null,
        professionalProfile: null,
        podcasterProfile: null,
        portfolioItems: [],
      },
    ]);

    const userBlockFindMany = vi
      .fn()
      .mockResolvedValue([{ blockerId: 'viewer-1', blockedId: 'blocked-1' }]);

    const userFollowFindMany = vi.fn().mockResolvedValue([
      { followerId: 'viewer-1', followingId: 'creator-2', status: 'PENDING' },
      { followerId: 'creator-3', followingId: 'viewer-1', status: 'ACCEPTED' },
    ]);

    const mockPrisma = {
      user: { findMany: userFindMany },
      userBlock: { findMany: userBlockFindMany },
      userFollow: {
        findMany: userFollowFindMany,
        groupBy: vi.fn().mockResolvedValue([]),
      },
    } as any;

    const svc = new DiscoveryModuleDService(mockPrisma);

    const discoverRes = await svc.discover({} as any, 'viewer-1');
    expect(discoverRes.items.map((i) => i.userId)).toEqual(['creator-2', 'creator-3']);
    expect(discoverRes.items[0]?.relationshipState).toBe('REQUESTED');
    expect(discoverRes.items[0]?.isFollowing).toBe(false);
    expect(discoverRes.items[1]?.relationshipState).toBe('FOLLOWS_YOU');
    expect(discoverRes.items[1]?.isFollowing).toBe(false);

    const where = userFindMany.mock.calls[0]?.[0]?.where;
    expect(where.id).toEqual({ notIn: ['viewer-1', 'blocked-1'] });

    const recsRes = await svc.getRecommendations('CREATOR', 'viewer-1');
    expect(recsRes.items.map((i) => i.userId)).toEqual(['creator-2', 'creator-3']);
    expect(recsRes.items[0]?.relationshipState).toBe('REQUESTED');
  });

  it('DiscoveryService.searchCreators excludes self & blocked users and attaches relationshipState', async () => {
    const searchCreators = vi.fn().mockResolvedValue([
      {
        id: 'cp-self',
        user_id: 'viewer-1',
        first_name: 'Self',
        last_name: 'Creator',
        avatar_url: null,
        tagline: 'Self',
        bio: null,
        location_country: 'IN',
        location_city: 'Mumbai',
        is_remote: true,
        starting_rate: 10000,
        currency: 'INR',
        visibility: 'PUBLIC',
        is_verified: true,
        completion_score: 90,
        created_at: new Date('2026-12-01T00:00:00.000Z'),
        updated_at: new Date('2026-12-01T00:00:00.000Z'),
      },
      {
        id: 'cp-2',
        user_id: 'creator-2',
        first_name: 'Rohan',
        last_name: 'Verma',
        avatar_url: null,
        tagline: 'Editor',
        bio: null,
        location_country: 'IN',
        location_city: 'Delhi',
        is_remote: true,
        starting_rate: 12000,
        currency: 'INR',
        visibility: 'PUBLIC',
        is_verified: true,
        completion_score: 95,
        created_at: new Date('2026-12-02T00:00:00.000Z'),
        updated_at: new Date('2026-12-02T00:00:00.000Z'),
      },
    ]);

    const mockPrisma = {
      creatorProfileCategory: { findMany: vi.fn().mockResolvedValue([]) },
      userSkill: { findMany: vi.fn().mockResolvedValue([]) },
      professionalProfile: { findMany: vi.fn().mockResolvedValue([]) },
      review: { groupBy: vi.fn().mockResolvedValue([]) },
      project: { groupBy: vi.fn().mockResolvedValue([]) },
      userBlock: { findMany: vi.fn().mockResolvedValue([]) },
      userFollow: {
        findMany: vi
          .fn()
          .mockResolvedValue([
            { followerId: 'viewer-1', followingId: 'creator-2', status: 'ACCEPTED' },
          ]),
      },
    };

    const svc = new DiscoveryService({ searchCreators } as any, mockPrisma as any);
    const res = await svc.searchCreators({ q: 'Editor' } as any, 'viewer-1');
    expect(res.items.map((i) => i.userId)).toEqual(['creator-2']);
    expect(res.items[0]?.relationshipState).toBe('FOLLOWING');
  });

  it('FollowsService rejects self-follow, avoids duplicate follow notifications, and transitions REQUESTED -> FOLLOWING -> NONE', async () => {
    const userFollowState: Array<{
      id: string;
      followerId: string;
      followingId: string;
      status: 'PENDING' | 'ACCEPTED';
      acceptedAt?: Date | null;
    }> = [];

    const mockPrisma = {
      user: {
        findUnique: vi.fn(async ({ where }: any) => {
          if (where.id === 'u-private') {
            return {
              id: 'u-private',
              status: 'ACTIVE',
              firstName: 'Private',
              lastName: 'Creator',
              creatorProfile: { visibility: 'PRIVATE' },
              professionalProfile: null,
              brandProfile: null,
              podcasterProfile: null,
            };
          }
          return {
            id: where.id,
            status: 'ACTIVE',
            firstName: 'Viewer',
            lastName: 'One',
            creatorProfile: { visibility: 'PUBLIC' },
            professionalProfile: null,
            brandProfile: null,
            podcasterProfile: null,
          };
        }),
      },
      userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
      userFollow: {
        findUnique: vi.fn(async ({ where }: any) => {
          const k = where.followerId_followingId;
          return (
            userFollowState.find(
              (r) => r.followerId === k.followerId && r.followingId === k.followingId,
            ) ?? null
          );
        }),
        findMany: vi.fn(async ({ where }: any) => {
          if (where?.OR) {
            return userFollowState;
          }
          return userFollowState;
        }),
        create: vi.fn(async ({ data }: any) => {
          userFollowState.push({ ...data });
          return data;
        }),
        update: vi.fn(async ({ where, data }: any) => {
          const row = userFollowState.find((r) => r.id === where.id);
          if (row) Object.assign(row, data);
          return row;
        }),
        deleteMany: vi.fn(async ({ where }: any) => {
          let count = 0;
          for (let i = userFollowState.length - 1; i >= 0; i--) {
            const r = userFollowState[i]!;
            const matchesStatus = !where.status || r.status === where.status;
            if (
              r.followerId === where.followerId &&
              r.followingId === where.followingId &&
              matchesStatus
            ) {
              userFollowState.splice(i, 1);
              count += 1;
            }
          }
          return { count };
        }),
        count: vi.fn(
          async ({ where }: any) =>
            userFollowState.filter((r) => {
              if (where.followingId && r.followingId !== where.followingId) return false;
              if (where.followerId && r.followerId !== where.followerId) return false;
              if (where.status && r.status !== where.status) return false;
              return true;
            }).length,
        ),
      },
    } as any;

    const svc = new FollowsService(mockPrisma);

    // 1. Self-follow rejected with 400
    await expect(svc.followTarget('viewer-1', 'viewer-1')).rejects.toThrow(BadRequestError);

    // 2. Request private user -> REQUESTED + emits FOLLOW_REQUEST
    const req1 = await svc.followTarget('viewer-1', 'u-private');
    expect(req1.relationshipState).toBe('REQUESTED');
    expect(req1.following).toBe(false);
    expect(req1.created).toBe(true);
    expect(notificationsService.enqueueSafe).toHaveBeenCalledTimes(1);

    // 3. Duplicate request -> idempotent REQUESTED + NO duplicate notification
    const reqDup = await svc.followTarget('viewer-1', 'u-private');
    expect(reqDup.relationshipState).toBe('REQUESTED');
    expect(reqDup.created).toBe(false);
    expect(notificationsService.enqueueSafe).toHaveBeenCalledTimes(1);

    // 4. Target accepts -> FOLLOWING + emits FOLLOW_ACCEPTED
    const accepted = await svc.acceptFollowRequest('u-private', 'viewer-1');
    expect(accepted.status).toBe('ACCEPTED');
    expect(accepted.relationshipState).toBe('FOLLOWING');
    expect(accepted.followersCount).toBe(1);
    expect(notificationsService.enqueueSafe).toHaveBeenCalledTimes(2);

    // 5. Duplicate follow after acceptance -> idempotent FOLLOWING, zero duplicate row/notification
    const followDup = await svc.followTarget('viewer-1', 'u-private');
    expect(followDup.relationshipState).toBe('FOLLOWING');
    expect(followDup.created).toBe(false);
    expect(followDup.followersCount).toBe(1);
    expect(notificationsService.enqueueSafe).toHaveBeenCalledTimes(2);

    // 6. Unfollow -> NONE
    const unfollowed = await svc.unfollowOrCancel('viewer-1', 'u-private');
    expect(unfollowed.relationshipState).toBe('NONE');
    expect(unfollowed.following).toBe(false);
    expect(unfollowed.followersCount).toBe(0);
  });
});
