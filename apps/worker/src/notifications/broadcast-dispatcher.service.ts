import type { Logger } from 'pino';
import {
  buildBroadcastAudienceWhere,
  computeBroadcastDeliveryRate,
  getPrismaClient,
  notificationRepository,
  type INotificationRepository,
  type PrismaClient,
} from '@creatorconnect/database';
import {
  chunkTokensForFcm,
  computeBroadcastRetryDelayMs,
  computeNotificationIdempotencyKey,
  generateUuidV7,
} from '@creatorconnect/utils';
import type { PushProvider, PushSendResult } from './push-provider.js';
import type {
  NotificationRealtimeEmitter,
  NotificationRedisClient,
} from './notification-processor.js';

const BROADCAST_USER_BATCH_SIZE = 500;
const MAX_TRANSIENT_CHUNK_RETRIES = 2;
const UNREAD_COUNT_CACHE_PREFIX = 'unread_notifications:';
const UNREAD_COUNT_TTL_SECONDS = 3600;

export interface BroadcastDispatcherOptions {
  prisma?: PrismaClient | undefined;
  pushProvider: PushProvider;
  notificationRepo?: INotificationRepository | undefined;
  getRedisClient?: (() => NotificationRedisClient | null) | undefined;
  getRealtimeEmitter?: (() => NotificationRealtimeEmitter | null) | undefined;
  sleepFn?: ((ms: number) => Promise<void>) | undefined;
  logger?: Logger | undefined;
}

export interface BroadcastDispatchSummary {
  campaignId: string;
  status: string;
  targetedUsers: number;
  deliveredUsers: number;
  failedUsers: number;
  prunedTokens: number;
  deliveryRate: number;
}

export class BroadcastDispatcherService {
  private readonly prisma: PrismaClient;
  private readonly pushProvider: PushProvider;
  private readonly notificationRepo: INotificationRepository;
  private readonly getRedisClient: (() => NotificationRedisClient | null) | undefined;
  private readonly getRealtimeEmitter: (() => NotificationRealtimeEmitter | null) | undefined;
  private readonly sleepFn: (ms: number) => Promise<void>;
  private readonly logger: Logger | undefined;

  constructor(options: BroadcastDispatcherOptions) {
    this.prisma = options.prisma || getPrismaClient();
    this.pushProvider = options.pushProvider;
    this.notificationRepo = options.notificationRepo || notificationRepository;
    this.getRedisClient = options.getRedisClient;
    this.getRealtimeEmitter = options.getRealtimeEmitter;
    this.sleepFn =
      options.sleepFn || ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.logger = options.logger;
  }

  private async incrementUnreadBadge(userIds: string[]): Promise<void> {
    const redis = this.getRedisClient?.();
    if (!redis || userIds.length === 0) return;
    await Promise.all(
      userIds.map(async (uid) => {
        try {
          const key = `${UNREAD_COUNT_CACHE_PREFIX}${uid}`;
          const existing = await redis.get(key);
          if (existing !== null) {
            await redis.incr(key);
            await redis.expire(key, UNREAD_COUNT_TTL_SECONDS);
          }
        } catch {
          // Non-critical badge cache update
        }
      }),
    );
  }

  private emitRealtimeNotifications(
    userIds: string[],
    payloadFactory: (userId: string) => Record<string, unknown>,
  ): void {
    const emitter = this.getRealtimeEmitter?.();
    if (!emitter) return;
    for (const uid of userIds) {
      try {
        emitter.to(`user:${uid}`).emit('notification:new', payloadFactory(uid));
      } catch {
        // Non-critical socket emission
      }
    }
  }

  private async sendChunkWithBackoff(
    tokens: string[],
    title: string,
    body: string,
    deepLink: string,
    campaignId: string,
  ): Promise<{
    succeededTokens: Set<string>;
    failedTokenErrors: Map<string, string>;
    invalidTokens: string[];
  }> {
    const succeededTokens = new Set<string>();
    const failedTokenErrors = new Map<string, string>();
    const invalidTokens: string[] = [];

    let remaining = [...tokens];
    let attempt = 0;

    while (remaining.length > 0) {
      const res: PushSendResult = await this.pushProvider.sendBatch({
        tokens: remaining,
        title,
        body,
        deepLink,
        collapseKey: `broadcast:${campaignId}`,
        tag: `broadcast:${campaignId}`,
        priority: 'HIGH',
        data: {
          type: 'BROADCAST_ANNOUNCEMENT',
          campaignId,
          deepLink,
        },
      });

      const errorByToken = new Map<string, string>();
      for (const err of res.errors) {
        errorByToken.set(err.token, err.code || 'FCM_ERROR');
      }

      const invalidSet = new Set(res.invalidTokens);
      const transientSet = new Set(res.transientFailedTokens);

      for (const tok of remaining) {
        if (!errorByToken.has(tok) && res.successCount > 0) {
          succeededTokens.add(tok);
        } else if (invalidSet.has(tok)) {
          invalidTokens.push(tok);
          failedTokenErrors.set(tok, errorByToken.get(tok) || 'TOKEN_INVALID');
        } else if (!transientSet.has(tok) && errorByToken.has(tok)) {
          failedTokenErrors.set(tok, errorByToken.get(tok) || 'FCM_PERMANENT_ERROR');
        }
      }

      if (res.transientFailedTokens.length === 0 || attempt >= MAX_TRANSIENT_CHUNK_RETRIES) {
        for (const tok of res.transientFailedTokens) {
          failedTokenErrors.set(tok, errorByToken.get(tok) || 'FCM_TRANSIENT_ERROR');
        }
        break;
      }

      const delayMs = computeBroadcastRetryDelayMs(attempt);
      await this.sleepFn(delayMs);
      remaining = [...res.transientFailedTokens];
      attempt += 1;
    }

    return { succeededTokens, failedTokenErrors, invalidTokens };
  }

  public async dispatchCampaign(campaignId: string): Promise<BroadcastDispatchSummary> {
    const campaign = await this.prisma.notificationCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!campaign) {
      throw new Error(`Broadcast campaign not found: ${campaignId}`);
    }

    if (
      campaign.status === 'CANCELLED' ||
      campaign.status === 'COMPLETED' ||
      campaign.status === 'SENT'
    ) {
      return {
        campaignId,
        status: campaign.status,
        targetedUsers: campaign.sentCount,
        deliveredUsers: campaign.deliveredCount,
        failedUsers: campaign.failedCount,
        prunedTokens: 0,
        deliveryRate: computeBroadcastDeliveryRate(
          campaign.deliveredCount,
          campaign.estimatedRecipients,
        ),
      };
    }

    const channels = new Set(campaign.channels.map((c) => c.toUpperCase()));
    const wantsBoth = channels.has('BOTH');
    const wantsInApp = wantsBoth || channels.has('IN_APP');
    const wantsPush = wantsBoth || channels.has('PUSH');
    const deepLink = campaign.deepLink || '/notifications';
    const dispatchedAt = campaign.dispatchedAt || new Date();

    await this.prisma.notificationCampaign.update({
      where: { id: campaignId },
      data: {
        status: 'PROCESSING',
        dispatchedAt,
      },
    });

    const audienceWhere = buildBroadcastAudienceWhere(campaign.targetType, campaign.targetCity);

    let lastId: string | undefined;
    let totalTargeted = 0;
    let totalDelivered = 0;
    let totalFailed = 0;
    let totalPrunedTokens = 0;
    const failureCounts: Record<string, number> = {};

    try {
      while (true) {
        const batchUsers = await this.prisma.user.findMany({
          where: {
            ...audienceWhere,
            ...(lastId ? { id: { gt: lastId } } : {}),
          },
          orderBy: { id: 'asc' },
          take: BROADCAST_USER_BATCH_SIZE,
          select: { id: true },
        });

        if (batchUsers.length === 0) break;
        lastId = batchUsers[batchUsers.length - 1]!.id;

        const batchIds = batchUsers.map((u) => u.id);

        // Idempotency: skip users already logged for this campaign (safe on worker retry)
        const existingLogs = await this.prisma.broadcastDeliveryLog.findMany({
          where: {
            campaignId,
            userId: { in: batchIds },
          },
          select: { userId: true },
        });
        const alreadyLoggedSet = new Set(existingLogs.map((l) => l.userId));
        const pendingIds = batchIds.filter((uid) => !alreadyLoggedSet.has(uid));

        if (pendingIds.length === 0) {
          continue;
        }

        const now = new Date();
        const inAppDeliveredUsers = new Set<string>();
        const pushDeliveredUsers = new Set<string>();
        const pushFailedReasonByUser = new Map<string, string>();
        let batchPruned = 0;

        // 1. In-App Bell & Realtime Socket.IO fan-out
        if (wantsInApp) {
          const notifRows = pendingIds.map((uid) => {
            const idempotencyKey = computeNotificationIdempotencyKey({
              eventType: 'BROADCAST_ANNOUNCEMENT',
              actorId: campaign.createdById,
              recipientId: uid,
              entityId: campaignId,
              bucketTimestamp: campaignId,
            });
            return {
              id: generateUuidV7(),
              userId: uid,
              type: 'BROADCAST_ANNOUNCEMENT' as any,
              title: campaign.title,
              body: campaign.message,
              entityType: 'NotificationCampaign',
              entityId: campaignId,
              deepLink,
              idempotencyKey,
              isRead: false,
              data: { campaignId, deepLink, actorId: campaign.createdById },
            };
          });

          await this.prisma.notification.createMany({
            data: notifRows,
            skipDuplicates: true,
          });

          for (const uid of pendingIds) {
            inAppDeliveredUsers.add(uid);
          }

          await this.incrementUnreadBadge(pendingIds);
          const notifByUserId = new Map(notifRows.map((row) => [row.userId, row]));
          this.emitRealtimeNotifications(pendingIds, (uid) => {
            const row = notifByUserId.get(uid)!;
            return {
              id: row.id,
              userId: uid,
              type: 'BROADCAST_ANNOUNCEMENT',
              title: row.title,
              body: row.body,
              deepLink,
              isRead: false,
              createdAt: now.toISOString(),
            };
          });
        }

        // 2. FCM Push multicast fan-out (<= 500 tokens per batch + invalid token pruning)
        if (wantsPush) {
          const tokenRows = await this.prisma.deviceToken.findMany({
            where: {
              userId: { in: pendingIds },
              isActive: true,
            },
            select: { userId: true, token: true },
          });

          const tokensByUser = new Map<string, string[]>();
          const usersByToken = new Map<string, string[]>();

          for (const row of tokenRows) {
            const userList = tokensByUser.get(row.userId) || [];
            userList.push(row.token);
            tokensByUser.set(row.userId, userList);

            const tokUsers = usersByToken.get(row.token) || [];
            tokUsers.push(row.userId);
            usersByToken.set(row.token, tokUsers);
          }

          const allTokens = Array.from(usersByToken.keys());
          const allInvalidTokens: string[] = [];
          const tokenErrors = new Map<string, string>();
          const tokenSuccesses = new Set<string>();

          if (this.pushProvider.isConfigured() && allTokens.length > 0) {
            const tokenChunks = chunkTokensForFcm(allTokens, 500);
            for (const chunk of tokenChunks) {
              const chunkRes = await this.sendChunkWithBackoff(
                chunk,
                campaign.title,
                campaign.message,
                deepLink,
                campaignId,
              );
              for (const tok of chunkRes.succeededTokens) {
                tokenSuccesses.add(tok);
              }
              for (const [tok, code] of chunkRes.failedTokenErrors.entries()) {
                tokenErrors.set(tok, code);
              }
              allInvalidTokens.push(...chunkRes.invalidTokens);
            }
          }

          if (allInvalidTokens.length > 0) {
            if (typeof this.notificationRepo.deactivateTokensByTokenList === 'function') {
              batchPruned =
                await this.notificationRepo.deactivateTokensByTokenList(allInvalidTokens);
            } else {
              const upd = await this.prisma.deviceToken.updateMany({
                where: { token: { in: allInvalidTokens } },
                data: { isActive: false },
              });
              batchPruned = upd.count;
            }
          }

          for (const uid of pendingIds) {
            const userTokens = tokensByUser.get(uid) || [];
            if (userTokens.length === 0) {
              if (!wantsInApp) {
                pushFailedReasonByUser.set(uid, 'NO_ACTIVE_DEVICE');
              }
              continue;
            }
            if (!this.pushProvider.isConfigured()) {
              pushFailedReasonByUser.set(uid, 'FCM_NOT_CONFIGURED');
              continue;
            }

            const anySucceeded = userTokens.some((tok) => tokenSuccesses.has(tok));
            if (anySucceeded) {
              pushDeliveredUsers.add(uid);
            } else {
              const firstErr =
                userTokens.map((tok) => tokenErrors.get(tok)).find(Boolean) || 'FCM_FAILED';
              pushFailedReasonByUser.set(uid, firstErr);
            }
          }
        }

        // 3. Persist idempotent per-user delivery logs & increment campaign counters atomically
        let batchDelivered = 0;
        let batchFailed = 0;
        const deliveryLogs = pendingIds.map((uid) => {
          const delivered = inAppDeliveredUsers.has(uid) || pushDeliveredUsers.has(uid);
          const errCode = delivered ? null : pushFailedReasonByUser.get(uid) || 'DELIVERY_FAILED';
          if (delivered) {
            batchDelivered += 1;
          } else {
            batchFailed += 1;
            failureCounts[errCode!] = (failureCounts[errCode!] || 0) + 1;
          }
          return {
            id: generateUuidV7(),
            campaignId,
            userId: uid,
            status: delivered ? 'DELIVERED' : 'FAILED',
            errorCode: errCode,
            deliveredAt: delivered ? now : null,
          };
        });

        await this.prisma.broadcastDeliveryLog.createMany({
          data: deliveryLogs,
          skipDuplicates: true,
        });

        await this.prisma.notificationCampaign.update({
          where: { id: campaignId },
          data: {
            sentCount: { increment: pendingIds.length },
            deliveredCount: { increment: batchDelivered },
            failedCount: { increment: batchFailed },
          },
        });

        totalTargeted += pendingIds.length;
        totalDelivered += batchDelivered;
        totalFailed += batchFailed;
        totalPrunedTokens += batchPruned;
      }

      const finalCampaign = await this.prisma.notificationCampaign.update({
        where: { id: campaignId },
        data: {
          status: 'COMPLETED',
          failureBreakdown: failureCounts,
        },
      });

      const deliveryRate = computeBroadcastDeliveryRate(
        finalCampaign.deliveredCount,
        finalCampaign.estimatedRecipients,
      );

      this.logger?.info(
        {
          campaignId,
          totalTargeted,
          totalDelivered,
          totalFailed,
          totalPrunedTokens,
          deliveryRate,
        },
        'Completed broadcast campaign fan-out',
      );

      return {
        campaignId,
        status: finalCampaign.status,
        targetedUsers: finalCampaign.sentCount,
        deliveredUsers: finalCampaign.deliveredCount,
        failedUsers: finalCampaign.failedCount,
        prunedTokens: totalPrunedTokens,
        deliveryRate,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger?.error({ campaignId, err: msg }, 'Broadcast campaign dispatch failed');
      await this.prisma.notificationCampaign
        .update({
          where: { id: campaignId },
          data: {
            status: 'FAILED',
            failureBreakdown: { ...failureCounts, FATAL_DISPATCH_ERROR: 1 },
          },
        })
        .catch(() => {});
      throw err;
    }
  }
}
