import { describe, it, expect, vi } from 'vitest';
import { MessagingService } from './messaging.service.js';
import { AvatarUrlResolver } from '../media/avatar-url.resolver.js';
import { NotificationsService } from '../notifications/notifications.service.js';

describe('Messaging & Notifications Avatar Resolution (Zero N+1)', () => {
  const viewerId = '11111111-1111-4111-8111-111111111111';
  const peerWithAvatarId = '22222222-2222-4222-8222-222222222222';
  const peerNoAvatarId = '33333333-3333-4333-8333-333333333333';
  const mediaAssetId = '44444444-4444-4444-8444-444444444444';

  function createResolverHarness() {
    const userFindMany = vi.fn().mockResolvedValue([
      {
        id: viewerId,
        avatarUrl: null,
        avatarMediaId: null,
        avatarMedia: null,
      },
      {
        id: peerWithAvatarId,
        avatarUrl: null,
        avatarMediaId: mediaAssetId,
        avatarMedia: {
          id: mediaAssetId,
          status: 'ACTIVE',
          storageKey: `profiles/${peerWithAvatarId}/avatar/${mediaAssetId}.webp`,
          thumbnailKey: `profiles/${peerWithAvatarId}/avatar/${mediaAssetId}/thumb.webp`,
          storageProvider: 'S3',
        },
      },
      {
        id: peerNoAvatarId,
        avatarUrl: null,
        avatarMediaId: null,
        avatarMedia: null,
      },
    ]);

    const mockPrisma = {
      user: { findMany: userFindMany },
      mediaAsset: { findMany: vi.fn().mockResolvedValue([]) },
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

    return { resolver, userFindMany, mockPrisma, mockMediaSvc };
  }

  it('batch-resolves participant profile.avatarUrl across conversations, getConversationById, messages, and requests', async () => {
    const { resolver, userFindMany, mockPrisma } = createResolverHarness();
    const nowIso = '2026-12-31T10:00:00.000Z';

    const conv = {
      id: '55555555-5555-4555-8555-555555555555',
      type: 'DIRECT' as const,
      title: null,
      assignmentId: null,
      applicationId: null,
      currentSequence: '2',
      requestStatus: 'ACCEPTED' as const,
      participants: [
        {
          id: '66666666-6666-4666-8666-666666666661',
          conversationId: '55555555-5555-4555-8555-555555555555',
          userId: viewerId,
          role: 'MEMBER' as const,
          lastReadSequence: '2',
          mutedUntil: null,
          leftAt: null,
          joinedAt: nowIso,
          updatedAt: nowIso,
          profile: { displayName: 'Viewer', avatarUrl: null },
        },
        {
          id: '66666666-6666-4666-8666-666666666662',
          conversationId: '55555555-5555-4555-8555-555555555555',
          userId: peerWithAvatarId,
          role: 'MEMBER' as const,
          lastReadSequence: '1',
          mutedUntil: null,
          leftAt: null,
          joinedAt: nowIso,
          updatedAt: nowIso,
          profile: { displayName: 'Peer One', avatarUrl: null },
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const mockRepo = {
      listUserConversations: vi.fn().mockResolvedValue({
        items: [conv],
        nextCursor: null,
        hasMore: false,
      }),
      getConversationById: vi.fn().mockResolvedValue(conv),
      listMessages: vi.fn().mockResolvedValue({
        items: [
          {
            id: '77777777-7777-4777-8777-777777777771',
            conversationId: conv.id,
            senderId: peerWithAvatarId,
            sequence: '1',
            clientMessageId: '88888888-8888-4888-8888-888888888881',
            content: 'Hello!',
            status: 'SENT',
            attachments: [],
            deletedAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {
            id: '77777777-7777-4777-8777-777777777772',
            conversationId: conv.id,
            senderId: viewerId,
            sequence: '2',
            clientMessageId: '88888888-8888-4888-8888-888888888882',
            content: 'Hi there!',
            status: 'SENT',
            attachments: [],
            deletedAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
      listMessageRequests: vi.fn().mockResolvedValue({
        items: [
          {
            id: '99999999-9999-4999-8999-999999999991',
            senderId: peerWithAvatarId,
            recipientId: viewerId,
            conversationId: null,
            initialMessage: 'Collab invite',
            status: 'PENDING',
            declinedReason: null,
            expiresAt: nowIso,
            respondedAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
            senderProfile: { displayName: 'Peer One', avatarUrl: null },
          },
        ],
        nextCursor: null,
        hasMore: false,
      }),
    } as any;

    const mockAuth = {
      assertCanAccessConversation: vi.fn().mockResolvedValue(undefined),
      assertCanReadMessages: vi.fn().mockResolvedValue(undefined),
    } as any;

    const mockPresence = {
      getPresenceForContacts: vi.fn().mockResolvedValue(new Map()),
    } as any;

    const svc = new MessagingService(
      mockRepo,
      mockAuth,
      mockPrisma,
      {} as any,
      mockPresence,
      resolver,
    );

    const expectedThumb = `https://signed.example/profiles/${peerWithAvatarId}/avatar/${mediaAssetId}/thumb.webp?sig=1`;

    // 1. listUserConversations
    const listRes = await svc.listUserConversations(viewerId, {});
    expect(userFindMany).toHaveBeenCalledTimes(1);
    expect(listRes.items[0]?.participants[1]?.profile?.avatarUrl).toBe(expectedThumb);
    expect(listRes.items[0]?.participants[0]?.profile?.avatarUrl).toBeNull();

    // 2. getConversationById
    const convRes = await svc.getConversationById(conv.id, viewerId);
    expect(convRes.participants[1]?.profile?.avatarUrl).toBe(expectedThumb);

    // 3. listMessages
    userFindMany.mockClear();
    const msgRes = await svc.listMessages(conv.id, viewerId, {});
    expect(userFindMany).toHaveBeenCalledTimes(1);
    expect(msgRes.items[0]?.senderAvatarUrl).toBe(expectedThumb);
    expect(msgRes.items[1]?.senderAvatarUrl).toBeNull();

    // 4. listMessageRequests
    const reqRes = await svc.listMessageRequests(viewerId, { direction: 'incoming' });
    expect(reqRes.items[0]?.senderProfile?.avatarUrl).toBe(expectedThumb);
  });

  it('populates actorAvatarUrl in NotificationsService.listNotifications from latestActorId and data.actorId', async () => {
    const { resolver, userFindMany } = createResolverHarness();
    const now = new Date('2026-12-31T10:00:00.000Z');

    const mockNotifRepo = {
      listNotifications: vi.fn().mockResolvedValue({
        items: [
          {
            id: 'notif-1',
            type: 'FOLLOW_CREATED',
            category: 'SOCIAL',
            title: 'New follower',
            body: 'Peer followed you',
            data: null,
            groupKey: 'follow:1',
            aggregationCount: 1,
            latestActorId: peerWithAvatarId,
            readAt: null,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          },
          {
            id: 'notif-2',
            type: 'MESSAGE_RECEIVED',
            category: 'CHAT',
            title: 'New message',
            body: 'Hello',
            data: { actorId: peerNoAvatarId },
            groupKey: 'msg:1',
            aggregationCount: 1,
            latestActorId: null,
            readAt: null,
            archivedAt: null,
            createdAt: now,
            updatedAt: now,
          },
        ],
        nextCursor: null,
        hasMore: false,
        unreadCount: 2,
      }),
    } as any;

    const mockCache = {
      getUnreadNotificationCount: vi.fn().mockResolvedValue(2),
      setUnreadNotificationCount: vi.fn().mockResolvedValue(undefined),
    } as any;
    const notifSvc = new NotificationsService(mockNotifRepo, mockCache, undefined, resolver);
    const res = await notifSvc.listNotifications(viewerId, {});

    expect(userFindMany).toHaveBeenCalledTimes(1);
    expect(res.items[0]?.actorAvatarUrl).toBe(
      `https://signed.example/profiles/${peerWithAvatarId}/avatar/${mediaAssetId}/thumb.webp?sig=1`,
    );
    expect(res.items[1]?.actorAvatarUrl).toBeNull();
  });
});
