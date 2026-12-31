import { describe, it, expect, vi } from 'vitest';
import { AvatarUrlResolver } from './avatar-url.resolver.js';
import { CollaborationService } from '../collaboration/collaboration.service.js';
import { CollaborationRequestService } from '../creator-collaboration/collaboration-request.service.js';
import { CommunityService } from '../community/community.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';

describe('Cross-Module Batch Avatar Resolution (Community, Collab, Reviews)', () => {
  const userA = '11111111-1111-4111-8111-111111111111';
  const userB = '22222222-2222-4222-8222-222222222222';
  const mediaIdA = '33333333-3333-4333-8333-333333333333';

  function makeHarness() {
    const userFindMany = vi.fn().mockResolvedValue([
      {
        id: userA,
        avatarUrl: null,
        avatarMediaId: mediaIdA,
        avatarMedia: {
          id: mediaIdA,
          status: 'ACTIVE',
          storageKey: `profiles/${userA}/avatar/${mediaIdA}.webp`,
          thumbnailKey: `profiles/${userA}/avatar/${mediaIdA}/thumb.webp`,
          storageProvider: 'S3',
        },
      },
      {
        id: userB,
        avatarUrl: null,
        avatarMediaId: null,
        avatarMedia: null,
      },
    ]);

    const mockPrisma = {
      user: {
        findMany: userFindMany,
        findUnique: vi.fn().mockResolvedValue({ status: 'ACTIVE' }),
      },
      mediaAsset: { findMany: vi.fn().mockResolvedValue([]) },
      project: { findUnique: vi.fn() },
    } as any;

    const mockCache = {
      mgetMediaReadUrls: vi.fn().mockResolvedValue(new Map()),
      setMediaReadUrls: vi.fn().mockResolvedValue(undefined),
    } as any;

    const mockMediaSvc = {
      getSignedReadUrl: vi.fn(async (key: string) => `https://signed.example/${key}?sig=1`),
    } as any;

    const resolver = new AvatarUrlResolver({
      prisma: mockPrisma,
      mediaSvc: mockMediaSvc,
      cache: mockCache,
    });

    const expectedThumbA = `https://signed.example/profiles/${userA}/avatar/${mediaIdA}/thumb.webp?sig=1`;
    return { resolver, userFindMany, mockPrisma, expectedThumbA };
  }

  it('enriches CommunityService posts and events with resolved author/organizer avatarUrl', async () => {
    const { resolver, expectedThumbA } = makeHarness();
    const nowIso = '2026-12-31T10:00:00.000Z';

    const mockCommunityRepo = {
      feed: {
        listPosts: vi.fn().mockResolvedValue({
          items: [
            {
              id: 'post-1',
              author: { id: userA, avatarUrl: null, firstName: 'Atharvan', lastName: 'Jaiswal' },
              mediaAssetId: null,
              content: 'Hello Mumbai!',
              createdAt: nowIso,
            },
          ],
          nextCursor: null,
          hasMore: false,
        }),
      },
      events: {
        listEvents: vi.fn().mockResolvedValue({
          items: [
            {
              id: 'ev-1',
              organizer: { id: userA, avatarUrl: null, firstName: 'Atharvan', lastName: 'Jaiswal' },
              title: 'Creator Meetup',
            },
          ],
          nextCursor: null,
          hasMore: false,
        }),
      },
    } as any;

    const svc = new CommunityService(mockCommunityRepo, {} as any, resolver);
    const postsRes = await svc.listPosts({ city: 'Mumbai' });
    expect((postsRes.items[0] as any)?.author?.avatarUrl).toBe(expectedThumbA);

    const eventsRes = await svc.listEvents({ city: 'Mumbai' });
    expect((eventsRes.items[0] as any)?.organizer?.avatarUrl).toBe(expectedThumbA);
  });

  it('enriches CollaborationService saved creators and invitations cleanly', async () => {
    const { resolver, mockPrisma, expectedThumbA } = makeHarness();
    const now = new Date('2026-12-31T10:00:00.000Z');

    const mockCollabRepo = {
      listSavedCreators: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'saved-1',
            clientId: userB,
            creatorId: userA,
            createdAt: now,
            creator: {
              id: userA,
              firstName: 'Atharvan',
              lastName: 'Jaiswal',
              avatarUrl: null,
              creatorProfile: null,
            },
          },
        ],
        nextCursor: null,
        total: 1,
      }),
      listReceivedInvitations: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'inv-1',
            projectId: 'proj-1',
            inviterId: userB,
            inviteeId: userA,
            shortlistId: null,
            status: 'PENDING',
            message: 'Join project',
            expiresAt: null,
            respondedAt: null,
            createdAt: now,
            updatedAt: now,
            project: {
              id: 'proj-1',
              title: 'Shoot',
              totalAmount: 10000,
              currency: 'INR',
              status: 'ACTIVE',
            },
            inviter: { id: userB, firstName: 'Brand', lastName: 'User', avatarUrl: null },
            invitee: { id: userA, firstName: 'Atharvan', lastName: 'Jaiswal', avatarUrl: null },
          },
        ],
        nextCursor: null,
        total: 1,
      }),
    } as any;

    const svc = new CollaborationService(mockPrisma, mockCollabRepo, resolver);
    const savedRes = await svc.listSavedCreators(userB);
    expect(savedRes.items[0]?.creator.avatarUrl).toBe(expectedThumbA);

    const invRes = await svc.listReceivedInvitations(userA);
    expect(invRes.items[0]?.invitee.avatarUrl).toBe(expectedThumbA);
    expect(invRes.items[0]?.inviter.avatarUrl).toBeNull();
  });

  it('enriches CollaborationRequestService discovery authors and ReviewsService project reviews', async () => {
    const { resolver, mockPrisma, expectedThumbA } = makeHarness();
    const now = new Date('2026-12-31T10:00:00.000Z');

    const mockCollabReqRepo = {
      listDiscovery: vi.fn().mockResolvedValue({
        records: [
          {
            id: 'cr-1',
            authorUserId: userA,
            title: 'Podcast Co-host',
            summary: 'Weekly creator podcast',
            collaborationGoal: 'Grow reach',
            deliverableSummary: null,
            workMode: 'REMOTE',
            countryCode: 'IN',
            city: 'Mumbai',
            timezone: 'Asia/Kolkata',
            vibeTags: ['podcast'],
            status: 'PUBLISHED',
            responseDeadline: null,
            publishedAt: now,
            closedAt: null,
            cancelledAt: null,
            cancellationReason: null,
            version: 1,
            createdAt: now,
            updatedAt: now,
            author: {
              id: userA,
              firstName: 'Atharvan',
              lastName: 'Jaiswal',
              avatarUrl: null,
              creatorProfile: {
                isVerified: true,
                locationCity: 'Mumbai',
                locationCountry: 'IN',
                deletedAt: null,
              },
            },
            category: null,
            skills: [],
            roles: [],
            media: [],
            _count: { interests: 0 },
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
    } as any;

    const reqSvc = new CollaborationRequestService(
      mockCollabReqRepo,
      mockPrisma,
      {} as any,
      {} as any,
      { signAssetIds: vi.fn().mockResolvedValue(new Map()) } as any,
      {} as any,
      resolver,
    );
    const discRes = await reqSvc.listDiscovery(userB, {});
    expect(discRes.items[0]?.author.avatarUrl).toBe(expectedThumbA);

    const mockReviewsRepo = {
      findProjectById: vi.fn().mockResolvedValue({ id: 'proj-1' }),
      listProjectReviews: vi.fn().mockResolvedValue([
        {
          id: 'rev-1',
          status: 'PUBLISHED',
          reviewerId: userA,
          revieweeId: userB,
          reviewer: { id: userA, firstName: 'Atharvan', lastName: 'Jaiswal', avatarUrl: null },
          reviewee: { id: userB, firstName: 'Peer', lastName: 'Two', avatarUrl: null },
        },
      ]),
    } as any;

    const revSvc = new ReviewsService(mockReviewsRepo, {} as any, resolver);
    const reviews = await revSvc.listProjectReviews('proj-1', userA);
    expect(reviews[0]?.reviewer.avatarUrl).toBe(expectedThumbA);
    expect(reviews[0]?.reviewee.avatarUrl).toBeNull();
  });
});
