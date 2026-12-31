import { describe, expect, it, vi, beforeEach } from 'vitest';
import { DiscoveryModuleDService } from '../discovery/discovery.module-d.service.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../errors/app-error.js';

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    user: { findUnique: vi.fn() },
    userBlock: { findFirst: vi.fn() },
    userFollow: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
      count: vi.fn(),
    },
    notification: { create: vi.fn() },
  },
}));

vi.mock('@creatorconnect/database', async (importOriginal) => {
  const actual = (await importOriginal()) as any;
  return {
    ...actual,
    getPrismaClient: () => mockPrisma,
  };
});

vi.mock('../notifications/notifications.service.js', () => ({
  notificationsService: {
    enqueueSafe: vi.fn().mockResolvedValue(undefined),
  },
}));

import { UsersService } from './users.service.js';

describe('Follow / Unfollow & Connection Guard Unit Tests', () => {
  let usersService: UsersService;

  beforeEach(() => {
    vi.clearAllMocks();
    usersService = new UsersService();
  });

  it('rejects self-follow and self-unfollow with BadRequestError (400)', async () => {
    await expect(usersService.followUser('user-1', 'user-1')).rejects.toThrow(BadRequestError);
    await expect(usersService.unfollowUser('user-1', 'user-1')).rejects.toThrow(BadRequestError);
  });

  it('rejects following a blocked user with ForbiddenError (403)', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ id: 'user-2', status: 'ACTIVE' })
      .mockResolvedValueOnce({ firstName: 'Riya', lastName: 'Shah' });
    mockPrisma.userBlock.findFirst.mockResolvedValueOnce({ id: 'blk-1' });

    await expect(usersService.followUser('user-1', 'user-2')).rejects.toThrow(ForbiddenError);
  });

  it('handles P2002 race idempotently during followUser and returns updated counts', async () => {
    mockPrisma.user.findUnique
      .mockResolvedValueOnce({ id: 'user-2', status: 'ACTIVE' })
      .mockResolvedValueOnce({ firstName: 'Riya', lastName: 'Shah' });
    mockPrisma.userBlock.findFirst.mockResolvedValueOnce(null);
    mockPrisma.userFollow.findUnique.mockResolvedValueOnce(null);
    mockPrisma.userFollow.create.mockRejectedValueOnce({ code: 'P2002' });
    mockPrisma.userFollow.count.mockResolvedValueOnce(12).mockResolvedValueOnce(4);

    const res = await usersService.followUser('user-1', 'user-2');
    expect(res).toEqual({
      following: true,
      followerId: 'user-1',
      followingId: 'user-2',
      created: false,
      followersCount: 12,
      followingCount: 4,
    });
  });

  it('unfollows idempotently and returns updated target counts', async () => {
    mockPrisma.userFollow.deleteMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.userFollow.count.mockResolvedValueOnce(11).mockResolvedValueOnce(4);

    const res = await usersService.unfollowUser('user-1', 'user-2');
    expect(res).toEqual({
      following: false,
      followerId: 'user-1',
      followingId: 'user-2',
      followersCount: 11,
      followingCount: 4,
    });
  });

  it('returns live follow status and counts from getFollowStatus', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'user-2', status: 'ACTIVE' });
    mockPrisma.userFollow.count.mockResolvedValueOnce(25).mockResolvedValueOnce(9);
    mockPrisma.userFollow.findUnique.mockResolvedValueOnce({ id: 'uf-1' });

    const status = await usersService.getFollowStatus('user-2', 'user-1');
    expect(status).toEqual({
      targetUserId: 'user-2',
      following: true,
      followersCount: 25,
      followingCount: 9,
    });
  });

  it('lists paginated followers cleanly', async () => {
    mockPrisma.user.findUnique.mockResolvedValueOnce({ id: 'user-2', status: 'ACTIVE' });
    mockPrisma.userFollow.count.mockResolvedValueOnce(1);
    mockPrisma.userFollow.findMany.mockResolvedValueOnce([
      {
        id: 'edge-1',
        createdAt: new Date('2026-12-30T10:00:00.000Z'),
        follower: {
          id: 'user-1',
          firstName: 'Aarav',
          lastName: 'Mehta',
          email: 'aarav@example.com',
          avatarUrl: 'https://cdn.example.com/aarav.jpg',
          avatarMedia: null,
          creatorProfile: { isVerified: true },
          brandProfile: null,
          professionalProfile: null,
          podcasterProfile: null,
        },
      },
    ]);

    const list = await usersService.listFollowRelation('user-2', 'followers', { limit: 20 });
    expect(list.totalCount).toBe(1);
    expect(list.hasMore).toBe(false);
    expect(list.items[0]).toMatchObject({
      userId: 'user-1',
      name: 'Aarav Mehta',
      handle: '@aarav',
      role: 'CREATOR',
      isVerified: true,
    });
  });

  it('DiscoveryModuleDService.requestConnection rejects self-connection (400) and non-existent target (404)', async () => {
    const modD = new DiscoveryModuleDService(mockPrisma as any);
    await expect(
      modD.requestConnection('user-1', { targetUserId: 'user-1', note: 'hi' }),
    ).rejects.toThrow(BadRequestError);

    mockPrisma.user.findUnique.mockResolvedValueOnce(null);
    mockPrisma.userBlock.findFirst.mockResolvedValueOnce(null);
    await expect(
      modD.requestConnection('user-1', { targetUserId: 'user-missing', note: 'hi' }),
    ).rejects.toThrow(NotFoundError);
  });

  it('DiscoveryModuleDService.getPublicProfile returns real followersCount, followingCount, and isFollowing', async () => {
    const modD = new DiscoveryModuleDService({
      user: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'creator-user-1',
          firstName: 'Zoya',
          lastName: 'Khan',
          email: 'zoya@example.com',
          avatarUrl: null,
          avatarMedia: null,
          bannerMedia: null,
          creatorProfile: {
            locationCity: 'Mumbai',
            locationCountry: 'IN',
            bio: 'Travel reels',
            startingRate: 15000,
            isVerified: true,
            categories: [],
            socialLinks: [],
          },
          brandProfile: null,
          professionalProfile: null,
          podcasterProfile: null,
          portfolioItems: [],
        }),
      },
      userFollow: {
        count: vi.fn().mockResolvedValueOnce(1420).mockResolvedValueOnce(38),
        findUnique: vi.fn().mockResolvedValueOnce({ id: 'uf-9' }),
      },
      assignment: { findMany: vi.fn().mockResolvedValue([]) },
    } as any);

    const profile = await modD.getPublicProfile('creator-user-1', 'viewer-1');
    expect(profile.followersCount).toBe(1420);
    expect(profile.followersFormatted).toBe('1.4K');
    expect(profile.followingCount).toBe(38);
    expect(profile.isFollowing).toBe(true);
  });
});
