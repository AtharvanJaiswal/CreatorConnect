import { describe, expect, it, vi } from 'vitest';
import { BroadcastDispatcherService } from './broadcast-dispatcher.service.js';
import { computeBroadcastDeliveryRate } from '@creatorconnect/database';

describe('BroadcastDispatcherService Unit Tests', () => {
  it('computes deliveryRate safely and returns 0 when estimatedAudience is 0', () => {
    expect(computeBroadcastDeliveryRate(0, 0)).toBe(0);
    expect(computeBroadcastDeliveryRate(9, 12)).toBe(75);
    expect(computeBroadcastDeliveryRate(15, 12)).toBe(100);
  });

  it('fans out in keyset chunks, chunks FCM tokens <= 500, prunes invalid tokens, and records idempotent delivery logs', async () => {
    const campaignId = '018f0000-0000-7000-8000-00000000b001';
    const adminId = '018f0000-0000-7000-8000-00000000a001';

    // Simulate 505 matching active users (forces 2 keyset batches: 500 + 5)
    const users = Array.from({ length: 505 }, (_, i) => ({
      id: `018f0000-0000-7000-8000-${String(i + 1).padStart(12, '0')}`,
    }));

    const campaignState = {
      id: campaignId,
      title: 'Creators Update',
      message: 'New milestone payouts are live!',
      targetType: 'ALL_USERS',
      targetCity: null,
      deepLink: '/membership',
      channels: ['PUSH', 'IN_APP'],
      status: 'QUEUED',
      scheduledAt: null,
      dispatchedAt: null,
      estimatedRecipients: 505,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      createdById: adminId,
    };

    const userFindMany = vi.fn(async ({ where, take }: any) => {
      const gtId = where?.id?.gt as string | undefined;
      const filtered = gtId ? users.filter((u) => u.id > gtId) : users;
      return filtered.slice(0, take);
    });

    const deliveryLogs: any[] = [];
    const deactivatedTokens: string[][] = [];
    const socketEmits: Array<{ room: string; event: string }> = [];

    const mockPrisma = {
      notificationCampaign: {
        findUnique: vi.fn().mockResolvedValue(campaignState),
        update: vi.fn(async ({ data }: any) => {
          if (data.status) campaignState.status = data.status;
          if (data.dispatchedAt) campaignState.dispatchedAt = data.dispatchedAt;
          if (data.sentCount?.increment) campaignState.sentCount += data.sentCount.increment;
          if (data.deliveredCount?.increment) {
            campaignState.deliveredCount += data.deliveredCount.increment;
          }
          if (data.failedCount?.increment) campaignState.failedCount += data.failedCount.increment;
          return { ...campaignState };
        }),
      },
      user: { findMany: userFindMany },
      broadcastDeliveryLog: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn(async ({ data }: any) => {
          deliveryLogs.push(...data);
          return { count: data.length };
        }),
      },
      notification: {
        createMany: vi.fn(async ({ data }: any) => ({ count: data.length })),
      },
      deviceToken: {
        findMany: vi.fn(async ({ where }: any) => {
          // 1 valid token per user + 1 extra token on first user that is permanently invalid
          const ids: string[] = where.userId.in;
          const rows = ids.map((uid) => ({ userId: uid, token: `tok_${uid}` }));
          if (ids[0] === users[0]!.id) {
            rows.push({ userId: ids[0]!, token: 'tok_dead_1' });
          }
          return rows;
        }),
      },
    } as any;

    const sendBatch = vi.fn(async ({ tokens }: { tokens: string[] }) => {
      const invalid = tokens.filter((t) => t === 'tok_dead_1');
      return {
        successCount: tokens.length - invalid.length,
        failureCount: invalid.length,
        invalidTokens: invalid,
        transientFailedTokens: [],
        errors: invalid.map((t) => ({
          token: t,
          code: 'messaging/registration-token-not-registered',
          message: 'NotRegistered',
        })),
      };
    });

    const mockNotificationRepo = {
      deactivateTokensByTokenList: vi.fn(async (tokens: string[]) => {
        deactivatedTokens.push(tokens);
        return tokens.length;
      }),
    } as any;

    const dispatcher = new BroadcastDispatcherService({
      prisma: mockPrisma,
      pushProvider: {
        name: 'fcm',
        isConfigured: () => true,
        sendBatch,
      },
      notificationRepo: mockNotificationRepo,
      getRealtimeEmitter: () => ({
        to: (room: string) => ({
          emit: (event: string) => {
            socketEmits.push({ room, event });
          },
        }),
      }),
      sleepFn: async () => {},
    });

    const summary = await dispatcher.dispatchCampaign(campaignId);

    // Keyset batches: 500 -> 5 -> 0 (3 queries)
    expect(userFindMany).toHaveBeenCalledTimes(3);
    // First batch had 501 tokens -> split into 2 FCM chunks (500 + 1); second batch had 5 -> 1 chunk
    expect(sendBatch).toHaveBeenCalledTimes(3);
    expect(deactivatedTokens.flat()).toEqual(['tok_dead_1']);
    expect(deliveryLogs).toHaveLength(505);
    expect(socketEmits).toHaveLength(505);
    expect(summary).toEqual({
      campaignId,
      status: 'COMPLETED',
      targetedUsers: 505,
      deliveredUsers: 505,
      failedUsers: 0,
      prunedTokens: 1,
      deliveryRate: 100,
    });
  });

  it('tracks failed users when channel is PUSH-only and users lack active device tokens', async () => {
    const campaignId = '018f0000-0000-7000-8000-00000000b002';
    const campaignState = {
      id: campaignId,
      title: 'Push Alert',
      message: 'Maintenance window',
      targetType: 'VERIFIED_ONLY',
      targetCity: null,
      deepLink: '/notifications',
      channels: ['PUSH'],
      status: 'QUEUED',
      scheduledAt: null,
      dispatchedAt: null,
      estimatedRecipients: 2,
      sentCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      createdById: '018f0000-0000-7000-8000-00000000a001',
    };

    const mockUsers = [
      { id: '018f0000-0000-7000-8000-000000000001' },
      { id: '018f0000-0000-7000-8000-000000000002' },
    ];

    const mockPrisma = {
      notificationCampaign: {
        findUnique: vi.fn().mockResolvedValue(campaignState),
        update: vi.fn(async ({ data }: any) => {
          if (data.status) campaignState.status = data.status;
          if (data.sentCount?.increment) campaignState.sentCount += data.sentCount.increment;
          if (data.deliveredCount?.increment) {
            campaignState.deliveredCount += data.deliveredCount.increment;
          }
          if (data.failedCount?.increment) campaignState.failedCount += data.failedCount.increment;
          return { ...campaignState };
        }),
      },
      user: {
        findMany: vi.fn().mockResolvedValueOnce(mockUsers).mockResolvedValueOnce([]),
      },
      broadcastDeliveryLog: {
        findMany: vi.fn().mockResolvedValue([]),
        createMany: vi.fn(async ({ data }: any) => ({ count: data.length })),
      },
      deviceToken: {
        findMany: vi.fn().mockResolvedValue([{ userId: mockUsers[0]!.id, token: 'valid_token_1' }]),
      },
    } as any;

    const dispatcher = new BroadcastDispatcherService({
      prisma: mockPrisma,
      pushProvider: {
        name: 'fcm',
        isConfigured: () => true,
        sendBatch: vi.fn().mockResolvedValue({
          successCount: 1,
          failureCount: 0,
          invalidTokens: [],
          transientFailedTokens: [],
          errors: [],
        }),
      },
      sleepFn: async () => {},
    });

    const summary = await dispatcher.dispatchCampaign(campaignId);
    expect(summary.targetedUsers).toBe(2);
    expect(summary.deliveredUsers).toBe(1);
    expect(summary.failedUsers).toBe(1);
    expect(summary.deliveryRate).toBe(50);
  });
});
