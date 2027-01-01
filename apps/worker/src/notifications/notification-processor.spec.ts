import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  DeviceTokenResponse,
  NotificationItem,
  NotificationSettingsResponse,
} from '@creatorconnect/contracts';
import type {
  INotificationRepository,
  UpsertAggregateNotificationParams,
  UpsertAggregateNotificationResult,
} from '@creatorconnect/database';
import { MockPushProvider } from './push-provider.js';
import { PushDispatcher } from './push-dispatcher.js';
import { NotificationPreferenceService } from './notification-preference.service.js';
import { NotificationAggregationService } from './notification-aggregation.service.js';
import { NotificationProcessor } from './notification-processor.js';

function createMemoryNotificationRepo() {
  const notifications: NotificationItem[] = [];
  const devices: DeviceTokenResponse[] = [];
  const settingsMap = new Map<string, NotificationSettingsResponse>();
  const idempotencySet = new Set<string>();
  const groupWindowMap = new Map<string, { item: NotificationItem; actorCount: number }>();

  const repo: INotificationRepository = {
    async createNotification(params) {
      const now = new Date().toISOString();
      const item: NotificationItem = {
        id: `notif_${notifications.length + 1}`,
        userId: params.userId,
        type: params.type,
        title: params.title,
        body: params.body,
        data: (params.data as Record<string, unknown> | null) ?? null,
        readAt: null,
        createdAt: now,
        entityType: params.entityType ?? null,
        entityId: params.entityId ?? null,
        deepLink: params.deepLink ?? null,
        groupKey: params.groupKey ?? null,
        actorCount: params.actorCount ?? 1,
      };
      notifications.unshift(item);
      return item;
    },
    async upsertOrAggregateNotification(
      params: UpsertAggregateNotificationParams,
    ): Promise<UpsertAggregateNotificationResult> {
      if (params.idempotencyKey && idempotencySet.has(params.idempotencyKey)) {
        return {
          notification: notifications[0]!,
          created: false,
          aggregated: false,
          deduped: true,
        };
      }
      if (params.idempotencyKey) {
        idempotencySet.add(params.idempotencyKey);
      }

      if (params.groupKey && params.aggregationWindowSec > 0) {
        const existing = groupWindowMap.get(params.groupKey);
        if (existing) {
          existing.actorCount += 1;
          const copy = params.buildAggregatedCopy?.(existing.actorCount) ?? {
            title: params.title,
            body: params.body,
          };
          existing.item = {
            ...existing.item,
            title: copy.title,
            body: copy.body,
            actorCount: existing.actorCount,
            readAt: null,
          };
          return {
            notification: existing.item,
            created: false,
            aggregated: true,
            deduped: false,
          };
        }
      }

      const item = await repo.createNotification(params);
      if (params.groupKey && params.aggregationWindowSec > 0) {
        groupWindowMap.set(params.groupKey, { item, actorCount: 1 });
      }
      return {
        notification: item,
        created: true,
        aggregated: false,
        deduped: false,
      };
    },
    async listNotifications() {
      return {
        items: notifications,
        nextCursor: null,
        hasMore: false,
        unreadCount: notifications.length,
      };
    },
    async markAsRead() {
      return null;
    },
    async markAllAsRead() {
      return 0;
    },
    async getUnreadCount() {
      return notifications.filter((n) => !n.readAt).length;
    },
    async getPreferences() {
      return [];
    },
    async updatePreferences() {
      return [];
    },
    async isChannelEnabled() {
      return true;
    },
    async getActiveDeviceTokens(userId) {
      return devices.filter((d) => d.userId === userId && d.isActive);
    },
    async deactivateTokensByTokenList(tokens) {
      let count = 0;
      for (const dev of devices) {
        if (tokens.includes(dev.token) && dev.isActive) {
          dev.isActive = false;
          count += 1;
        }
      }
      return count;
    },
    async getNotificationSettings(userId) {
      return (
        settingsMap.get(userId) || {
          userId,
          pushEnabled: true,
          followsEnabled: true,
          chatsEnabled: true,
          communityEnabled: true,
          collabsEnabled: true,
          quietHoursEnabled: false,
          quietHoursStart: null,
          quietHoursEnd: null,
          timezone: 'Asia/Kolkata',
          mutedConversations: [],
          updatedAt: new Date().toISOString(),
        }
      );
    },
  };

  return { repo, notifications, devices, settingsMap };
}

function createFakeRedis() {
  const store = new Map<string, string>();
  return {
    store,
    async set(key: string, value: string, _mode: string, _ttl: number, condition?: string) {
      if (condition === 'NX' && store.has(key)) return null;
      store.set(key, value);
      return 'OK';
    },
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async incr(key: string) {
      const next = Number(store.get(key) ?? '0') + 1;
      store.set(key, String(next));
      return next;
    },
    async expire() {
      return 1;
    },
  };
}

describe('NotificationProcessor & PushDispatcher SOLID stack', () => {
  let provider: MockPushProvider;
  let fakeRedis: ReturnType<typeof createFakeRedis>;

  beforeEach(() => {
    provider = new MockPushProvider();
    fakeRedis = createFakeRedis();
  });

  it('aggregates multiple FOLLOW alerts within window, updates Redis unread cache once, and emits Socket.IO', async () => {
    const { repo, devices } = createMemoryNotificationRepo();
    devices.push({
      id: 'dev-1',
      userId: '11111111-1111-4111-8111-111111111111',
      token: 'fcm-token-user-1',
      platform: 'WEB',
      deviceLabel: 'Chrome',
      isActive: true,
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    fakeRedis.store.set('unread_notifications:11111111-1111-4111-8111-111111111111', '2');

    const emitted: Array<{ room: string; event: string; payload: any }> = [];
    const emitter = {
      to(room: string) {
        return {
          emit(event: string, payload: unknown) {
            emitted.push({ room, event, payload });
          },
        };
      },
    };

    const processor = new NotificationProcessor({
      notificationRepo: repo,
      preferenceService: new NotificationPreferenceService({
        notificationRepo: repo,
        prisma: { userBlock: { findFirst: vi.fn().mockResolvedValue(null) } } as any,
        getRedisClient: () => fakeRedis,
      }),
      aggregationService: new NotificationAggregationService({ notificationRepo: repo }),
      pushDispatcher: new PushDispatcher({ provider, notificationRepo: repo }),
      getRedisClient: () => fakeRedis,
      getRealtimeEmitter: () => emitter,
    });

    const first = await processor.processIntent({
      recipientId: '11111111-1111-4111-8111-111111111111',
      actorId: '22222222-2222-4222-8222-222222222221',
      actorName: 'Aarav',
      type: 'FOLLOW',
      entityId: '11111111-1111-4111-8111-111111111111',
      bucketTimestamp: 1,
    });

    expect(first.persisted).toBe(true);
    expect(first.aggregated).toBe(false);
    expect(first.pushedTokens).toBe(1);
    expect(fakeRedis.store.get('unread_notifications:11111111-1111-4111-8111-111111111111')).toBe(
      '3',
    );
    expect(emitted[0]!.event).toBe('notification:new');

    // Duplicate retry with identical bucket must be deduped by Redis SET NX
    const duplicate = await processor.processIntent({
      recipientId: '11111111-1111-4111-8111-111111111111',
      actorId: '22222222-2222-4222-8222-222222222221',
      actorName: 'Aarav',
      type: 'FOLLOW',
      entityId: '11111111-1111-4111-8111-111111111111',
      bucketTimestamp: 1,
    });
    expect(duplicate.deduped).toBe(true);

    // Distinct second follower aggregates into "Diya and 1 other started following you."
    const second = await processor.processIntent({
      recipientId: '11111111-1111-4111-8111-111111111111',
      actorId: '33333333-3333-4333-8333-333333333331',
      actorName: 'Diya',
      type: 'FOLLOW',
      entityId: '11111111-1111-4111-8111-111111111111',
      bucketTimestamp: 2,
    });

    expect(second.aggregated).toBe(true);
    expect(fakeRedis.store.get('unread_notifications:11111111-1111-4111-8111-111111111111')).toBe(
      '3',
    );
    expect(emitted[1]!.event).toBe('notification:updated');
    expect(emitted[1]!.payload.body).toBe('Diya and 1 other started following you.');
  });

  it('chunks > 500 device tokens and immediately prunes permanently unregistered tokens', async () => {
    const { repo, devices } = createMemoryNotificationRepo();
    const userId = '11111111-1111-4111-8111-111111111111';
    for (let i = 0; i < 502; i++) {
      devices.push({
        id: `d-${i}`,
        userId,
        token: `tok_${i}`,
        platform: 'ANDROID',
        deviceLabel: null,
        isActive: true,
        lastSeenAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    provider.setTokenError('tok_10', 'messaging/registration-token-not-registered');
    provider.setTokenError('tok_501', 'messaging/invalid-registration-token');

    const dispatcher = new PushDispatcher({ provider, notificationRepo: repo });
    const res = await dispatcher.dispatchToUser({
      recipientId: userId,
      title: 'Test',
      body: 'Batch check',
      collapseKey: 'chat:conv-1',
    });

    expect(provider.sentBatches).toHaveLength(2);
    expect(provider.sentBatches[0]!.tokens).toHaveLength(500);
    expect(provider.sentBatches[1]!.tokens).toHaveLength(2);
    expect(res.prunedCount).toBe(2);
    expect(devices.filter((d) => d.isActive)).toHaveLength(500);
  });

  it('suppresses push during active conversation presence and quiet hours while preserving in-app delivery', async () => {
    const { repo, devices, settingsMap } = createMemoryNotificationRepo();
    const recipientId = '11111111-1111-4111-8111-111111111111';
    const conversationId = '44444444-4444-4444-8444-444444444444';

    devices.push({
      id: 'd-active',
      userId: recipientId,
      token: 'tok-active',
      platform: 'WEB',
      deviceLabel: null,
      isActive: true,
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    fakeRedis.store.set(`presence:conv:${recipientId}:${conversationId}`, '1');

    const processor = new NotificationProcessor({
      notificationRepo: repo,
      preferenceService: new NotificationPreferenceService({
        notificationRepo: repo,
        prisma: {
          userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
          conversationParticipant: { findUnique: vi.fn().mockResolvedValue(null) },
        } as any,
        getRedisClient: () => fakeRedis,
        nowProvider: () => new Date('2026-05-01T18:00:00.000Z'), // 23:30 IST
      }),
      aggregationService: new NotificationAggregationService({ notificationRepo: repo }),
      pushDispatcher: new PushDispatcher({ provider, notificationRepo: repo }),
      getRedisClient: () => fakeRedis,
    });

    const activeChatRes = await processor.processIntent({
      recipientId,
      actorId: '22222222-2222-4222-8222-222222222221',
      actorName: 'Riya',
      type: 'CHAT_MENTION',
      conversationId,
      entityId: conversationId,
      preview: '@user check this brief',
      bucketTimestamp: 1,
    });

    expect(activeChatRes.persisted).toBe(true);
    expect(activeChatRes.pushedTokens).toBe(0);
    expect(activeChatRes.suppressReason).toBe('ACTIVE_CONVERSATION');

    fakeRedis.store.delete(`presence:conv:${recipientId}:${conversationId}`);
    settingsMap.set(recipientId, {
      userId: recipientId,
      pushEnabled: true,
      followsEnabled: true,
      chatsEnabled: true,
      communityEnabled: true,
      collabsEnabled: true,
      quietHoursEnabled: true,
      quietHoursStart: 1320,
      quietHoursEnd: 420,
      timezone: 'Asia/Kolkata',
      mutedConversations: [],
      updatedAt: new Date().toISOString(),
    });

    const quietHoursRes = await processor.processIntent({
      recipientId,
      actorId: '22222222-2222-4222-8222-222222222221',
      actorName: 'Riya',
      type: 'FOLLOW',
      entityId: recipientId,
      bucketTimestamp: 2,
    });

    expect(quietHoursRes.persisted).toBe(true);
    expect(quietHoursRes.pushedTokens).toBe(0);
    expect(quietHoursRes.suppressReason).toBe('QUIET_HOURS');
  });

  it('delivers CHAT_MESSAGE via FCM push without persisting in-app notification or incrementing Bell unread cache', async () => {
    const { repo, notifications, devices } = createMemoryNotificationRepo();
    const recipientId = '11111111-1111-4111-8111-111111111111';
    const conversationId = '55555555-5555-4555-8555-555555555555';

    devices.push({
      id: 'd-chat',
      userId: recipientId,
      token: 'tok-chat-1',
      platform: 'ANDROID',
      deviceLabel: 'moto',
      isActive: true,
      lastSeenAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    fakeRedis.store.set(`unread_notifications:${recipientId}`, '4');

    const emitted: Array<{ room: string; event: string; payload: any }> = [];
    const emitter = {
      to(room: string) {
        return {
          emit(event: string, payload: unknown) {
            emitted.push({ room, event, payload });
          },
        };
      },
    };

    const processor = new NotificationProcessor({
      notificationRepo: repo,
      preferenceService: new NotificationPreferenceService({
        notificationRepo: repo,
        prisma: {
          userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
          conversationParticipant: { findUnique: vi.fn().mockResolvedValue(null) },
        } as any,
        getRedisClient: () => fakeRedis,
      }),
      aggregationService: new NotificationAggregationService({ notificationRepo: repo }),
      pushDispatcher: new PushDispatcher({ provider, notificationRepo: repo }),
      getRedisClient: () => fakeRedis,
      getRealtimeEmitter: () => emitter,
    });

    // 1. Offline / not actively viewing conversation -> sends FCM push, skips in-app/Bell/Socket
    const offlineChatRes = await processor.processIntent({
      recipientId,
      actorId: '22222222-2222-4222-8222-222222222221',
      actorName: 'Aarav',
      type: 'CHAT_MESSAGE',
      conversationId,
      entityId: conversationId,
      title: 'New message from Aarav',
      body: 'Hey, sent the secret OTP!',
      preview: 'Hey, sent the secret OTP!',
      bucketTimestamp: 'msg-1',
      data: { conversationId, messageId: 'msg-uuid-1' },
    });

    expect(offlineChatRes.pushedTokens).toBe(1);
    expect(offlineChatRes.persisted).toBe(false);
    expect(notifications).toHaveLength(0);
    expect(emitted).toHaveLength(0);
    expect(fakeRedis.store.get(`unread_notifications:${recipientId}`)).toBe('4');
    expect(provider.sentBatches[0]!.deepLink).toBe(
      `/messages/${conversationId}?messageId=msg-uuid-1`,
    );
    expect(provider.sentBatches[0]!.body).toBe('You have a new message. Tap to view.');
    expect(provider.sentBatches[0]!.body).not.toContain('secret OTP');

    // 2. Actively viewing conversation -> push suppressed via presence:conv key too
    fakeRedis.store.set(`presence:conv:${recipientId}:${conversationId}`, '1');
    const activeChatRes = await processor.processIntent({
      recipientId,
      actorId: '22222222-2222-4222-8222-222222222221',
      actorName: 'Aarav',
      type: 'CHAT_MESSAGE',
      conversationId,
      entityId: conversationId,
      title: 'Aarav',
      body: 'Another msg',
      bucketTimestamp: 'msg-2',
    });
    expect(activeChatRes.pushedTokens).toBe(0);
    expect(activeChatRes.suppressReason).toBe('ACTIVE_CONVERSATION');
  });
});
