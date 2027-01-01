import type { Logger } from 'pino';
import type { NotificationIntentPayload } from '@creatorconnect/contracts';
import { notificationRepository, type INotificationRepository } from '@creatorconnect/database';
import {
  computeNotificationIdempotencyKey,
  formatNotificationPayload,
  renderPolicyTemplate,
  resolveNotificationPolicy,
} from '@creatorconnect/utils';
import type { PushDispatcher } from './push-dispatcher.js';
import type { NotificationPreferenceService } from './notification-preference.service.js';
import type { NotificationAggregationService } from './notification-aggregation.service.js';

export interface NotificationRedisClient {
  set(
    key: string,
    value: string,
    mode: string,
    ttlSeconds: number,
    condition: string,
  ): Promise<string | null>;
  get(key: string): Promise<string | null>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

export interface NotificationRealtimeEmitter {
  to(room: string): {
    emit(event: string, payload: unknown): unknown;
  };
}

export interface NotificationProcessorOptions {
  notificationRepo?: INotificationRepository | undefined;
  preferenceService: NotificationPreferenceService;
  aggregationService: NotificationAggregationService;
  pushDispatcher: PushDispatcher;
  getRedisClient?: (() => NotificationRedisClient | null) | undefined;
  getRealtimeEmitter?: (() => NotificationRealtimeEmitter | null) | undefined;
  logger?: Logger | undefined;
}

export interface ProcessNotificationResult {
  deduped: boolean;
  persisted: boolean;
  aggregated: boolean;
  pushedTokens: number;
  suppressReason?: string | undefined;
}

const UNREAD_COUNT_CACHE_PREFIX = 'unread_notifications:';
const UNREAD_COUNT_TTL_SECONDS = 3600;
const IDEMPOTENCY_REDIS_TTL_SECONDS = 600;

export class NotificationProcessor {
  private readonly preferenceService: NotificationPreferenceService;
  private readonly aggregationService: NotificationAggregationService;
  private readonly pushDispatcher: PushDispatcher;
  private readonly getRedisClient: (() => NotificationRedisClient | null) | undefined;
  private readonly getRealtimeEmitter: (() => NotificationRealtimeEmitter | null) | undefined;
  private readonly logger: Logger | undefined;

  constructor(options: NotificationProcessorOptions) {
    this.preferenceService = options.preferenceService;
    this.aggregationService = options.aggregationService;
    this.pushDispatcher = options.pushDispatcher;
    this.getRedisClient = options.getRedisClient;
    this.getRealtimeEmitter = options.getRealtimeEmitter;
    this.logger = options.logger;
    void (options.notificationRepo || notificationRepository);
  }

  private async tryClaimRedisIdempotency(idempotencyKey: string): Promise<boolean> {
    const redis = this.getRedisClient?.();
    if (!redis) return true;
    try {
      const res = await redis.set(
        `notif:idem:${idempotencyKey}`,
        '1',
        'EX',
        IDEMPOTENCY_REDIS_TTL_SECONDS,
        'NX',
      );
      return res === 'OK';
    } catch {
      return true;
    }
  }

  private async incrementUnreadCounterCache(userId: string): Promise<void> {
    const redis = this.getRedisClient?.();
    if (!redis) return;
    try {
      const key = `${UNREAD_COUNT_CACHE_PREFIX}${userId}`;
      const existing = await redis.get(key);
      if (existing !== null) {
        await redis.incr(key);
        await redis.expire(key, UNREAD_COUNT_TTL_SECONDS);
      }
    } catch {
      // Cache increment is non-critical
    }
  }

  private emitRealtimeNotification(userId: string, aggregated: boolean, payload: unknown): void {
    const emitter = this.getRealtimeEmitter?.();
    if (!emitter) return;
    try {
      const eventName = aggregated ? 'notification:updated' : 'notification:new';
      emitter.to(`user:${userId}`).emit(eventName, payload);
    } catch {
      // Non-critical socket emission
    }
  }

  public async processIntent(
    intent: NotificationIntentPayload,
  ): Promise<ProcessNotificationResult> {
    const idempotencyKey = computeNotificationIdempotencyKey({
      eventType: intent.type,
      actorId: intent.actorId ?? null,
      recipientId: intent.recipientId,
      entityId: intent.entityId || intent.conversationId || null,
      bucketTimestamp: intent.bucketTimestamp ?? 'default',
    });

    const claimed = await this.tryClaimRedisIdempotency(idempotencyKey);
    if (!claimed) {
      return {
        deduped: true,
        persisted: false,
        aggregated: false,
        pushedTokens: 0,
        suppressReason: 'REDIS_IDEMPOTENCY_HIT',
      };
    }

    const delivery = await this.preferenceService.evaluateDelivery({
      recipientId: intent.recipientId,
      actorId: intent.actorId,
      type: intent.type,
      conversationId: intent.conversationId,
    });

    const isChatMessagePushOnly = intent.type === 'CHAT_MESSAGE';

    if (!delivery.allowInApp && !delivery.allowPush) {
      return {
        deduped: false,
        persisted: false,
        aggregated: false,
        pushedTokens: 0,
        suppressReason: delivery.suppressReason || 'ALL_CHANNELS_DISABLED',
      };
    }

    if (isChatMessagePushOnly && !delivery.allowPush) {
      return {
        deduped: false,
        persisted: false,
        aggregated: false,
        pushedTokens: 0,
        suppressReason: delivery.suppressReason || 'PUSH_DISABLED',
      };
    }

    let persistedNotification: Awaited<
      ReturnType<NotificationAggregationService['persistWithAggregation']>
    > | null = null;

    // CHAT_MESSAGE alerts are push-only (FCM) and must not enter In-App Notifications or the Bell badge.
    if (delivery.allowInApp && !isChatMessagePushOnly) {
      persistedNotification = await this.aggregationService.persistWithAggregation(
        intent,
        idempotencyKey,
      );

      if (persistedNotification.result.deduped) {
        return {
          deduped: true,
          persisted: false,
          aggregated: false,
          pushedTokens: 0,
          suppressReason: 'DB_IDEMPOTENCY_HIT',
        };
      }

      if (persistedNotification.result.created) {
        await this.incrementUnreadCounterCache(intent.recipientId);
      }

      this.emitRealtimeNotification(
        intent.recipientId,
        persistedNotification.result.aggregated,
        persistedNotification.result.notification,
      );
    }

    let pushedTokens = 0;
    if (delivery.allowPush) {
      const policy = persistedNotification?.policy ?? resolveNotificationPolicy(intent.type);
      const conversationId =
        intent.conversationId ??
        (intent.data && typeof intent.data.conversationId === 'string'
          ? intent.data.conversationId
          : null) ??
        intent.entityId ??
        null;
      const messageId =
        intent.data && typeof intent.data.messageId === 'string' ? intent.data.messageId : null;
      const formatted = formatNotificationPayload({
        type: intent.type,
        actorName: intent.actorName,
        actorId: intent.actorId,
        entityId: intent.entityId ?? conversationId,
        entityTitle: intent.entityTitle,
        conversationId,
        messageId,
        title: persistedNotification?.result.notification.title || intent.title,
        body: persistedNotification?.result.notification.body || intent.body,
        preview: intent.preview,
        deepLink: persistedNotification?.deepLink || intent.deepLink,
        data: intent.data,
      });
      const title = formatted.title || policy.defaultTitle || 'CreatorPeep Notification';
      const body = formatted.body || 'You have a new update on CreatorPeep.';
      const deepLink = formatted.deepLink;
      const collapseKey =
        persistedNotification?.collapseKey ||
        renderPolicyTemplate(
          policy.collapseKeyTemplate,
          {
            recipientId: intent.recipientId,
            actorId: intent.actorId ?? null,
            entityId: intent.entityId ?? conversationId,
            assignmentId:
              (intent.data && typeof intent.data.assignmentId === 'string'
                ? intent.data.assignmentId
                : null) ||
              intent.entityId ||
              conversationId,
            conversationId,
          },
          '',
        ) ||
        undefined;
      const pushRes = await this.pushDispatcher.dispatchToUser({
        recipientId: intent.recipientId,
        title,
        body,
        deepLink,
        collapseKey,
        tag: collapseKey,
        priority: policy.priority ?? 'HIGH',
        data: {
          notificationId: persistedNotification?.result.notification.id,
          type: intent.type,
          deepLink,
          conversationId: conversationId ?? undefined,
          messageId: messageId ?? undefined,
          entityType: intent.entityType ?? undefined,
          entityId: intent.entityId ?? intent.conversationId ?? undefined,
        },
      });
      pushedTokens = pushRes.successCount;
    }

    this.logger?.debug(
      {
        recipientId: intent.recipientId,
        type: intent.type,
        persisted: Boolean(persistedNotification),
        aggregated: Boolean(persistedNotification?.result.aggregated),
        pushedTokens,
        suppressReason: delivery.suppressReason,
      },
      'Processed notification intent',
    );

    return {
      deduped: false,
      persisted: Boolean(persistedNotification),
      aggregated: Boolean(persistedNotification?.result.aggregated),
      pushedTokens,
      ...(delivery.suppressReason ? { suppressReason: delivery.suppressReason } : {}),
    };
  }
}
