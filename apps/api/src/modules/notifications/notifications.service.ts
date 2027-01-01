import { Queue } from 'bullmq';
import {
  notificationRepository,
  type INotificationRepository,
  type NotificationRepository,
  NotificationNotFoundError,
} from '@creatorconnect/database';
import { normalizeRedisTarget } from '@creatorconnect/utils';
import type {
  ListNotificationsQuery,
  ListNotificationsResponse,
  NotificationItem,
  MarkAllNotificationsReadResponse,
  ListNotificationPreferencesResponse,
  UpdateNotificationPreferencesInput,
  UpdateNotificationPreferencesResponse,
  RegisterDeviceTokenInput,
  DeviceTokenResponse,
  UnregisterDeviceTokenResponse,
  NotificationSettingsResponse,
  UpdateNotificationSettingsInput,
  NotificationIntentPayload,
} from '@creatorconnect/contracts';
import { redisCache, type RedisCacheService } from '../../services/redis-cache.js';
import { avatarUrlResolver, type AvatarUrlResolver } from '../media/avatar-url.resolver.js';

export interface NotificationQueueLike {
  add(
    name: string,
    data: NotificationIntentPayload,
    opts?: Record<string, unknown>,
  ): Promise<unknown>;
}

export class NotificationsService {
  private readonly notificationRepo: INotificationRepository;
  private readonly cache: RedisCacheService;
  private readonly queue: NotificationQueueLike | undefined;
  private readonly avatarResolver: AvatarUrlResolver;

  constructor(
    repo?: INotificationRepository,
    cacheSvc?: RedisCacheService,
    queue?: NotificationQueueLike,
    avatarResolver?: AvatarUrlResolver,
  ) {
    this.notificationRepo = repo || notificationRepository;
    this.cache = cacheSvc || redisCache;
    this.avatarResolver = avatarResolver || avatarUrlResolver;
    if (queue) {
      this.queue = queue;
    } else if (process.env.NODE_ENV !== 'test') {
      const redisUrl = process.env.REDIS_URL || 'redis://:redis_local_password@localhost:6379/0';
      try {
        const target = normalizeRedisTarget(redisUrl);
        this.queue = new Queue('notifications', {
          connection: {
            host: target.host,
            port: target.port,
            ...(target.username ? { username: target.username } : {}),
            ...(target.password ? { password: target.password } : {}),
            ...(target.tls ? { tls: target.tls } : {}),
          },
        });
      } catch {
        this.queue = undefined;
      }
    }
  }

  /**
   * Enqueues any typed job onto the shared BullMQ `notifications` queue (DIP).
   */
  public async enqueueJob(
    name: string,
    data: Record<string, unknown>,
    opts?: Record<string, unknown>,
  ): Promise<void> {
    if (!this.queue) return;
    const jobOpts: Record<string, unknown> = {
      attempts: 4,
      backoff: { type: 'fcm-backoff' },
      removeOnComplete: 1000,
      removeOnFail: 500,
      ...(opts || {}),
    };
    if (typeof jobOpts.jobId === 'string') {
      jobOpts.jobId = jobOpts.jobId.replace(/:/g, '_');
    }
    await (this.queue as any).add(name, data, jobOpts);
  }

  /**
   * Enqueues a typed notification intent onto the BullMQ `notifications` queue (DIP).
   * Retries up to 4 times using exponential backoff `min(1000 * 2^attempt, 60000)`.
   */
  public async enqueue(intent: NotificationIntentPayload): Promise<void> {
    if (!this.queue) return;
    await this.queue.add('dispatch-notification', intent, {
      attempts: 4,
      backoff: { type: 'fcm-backoff' },
      removeOnComplete: 1000,
      removeOnFail: 500,
    });
  }

  /**
   * Non-blocking wrapper for domain triggers post-DB-commit.
   */
  public async enqueueSafe(intent: NotificationIntentPayload): Promise<void> {
    try {
      await this.enqueue(intent);
    } catch {
      // Never block primary domain action if notification enqueueing encounters transient Redis issues
    }
  }

  private async enrichNotificationsWithAvatars(
    items: NotificationItem[],
  ): Promise<NotificationItem[]> {
    if (items.length === 0) return items;
    const actorIds = items
      .map((item) => {
        if (item.latestActorId) return item.latestActorId;
        const dataActor =
          item.data && typeof item.data.actorId === 'string' ? item.data.actorId : null;
        return dataActor;
      })
      .filter((id): id is string => Boolean(id));

    if (actorIds.length === 0) return items;
    const avatarMap = await this.avatarResolver.resolveAvatarUrlMapByUserIds(actorIds, {
      preferThumbnail: true,
    });

    return items.map((item) => {
      const actorId =
        item.latestActorId ||
        (item.data && typeof item.data.actorId === 'string' ? item.data.actorId : null);
      if (!actorId) return item;
      return {
        ...item,
        actorAvatarUrl: avatarMap.get(actorId) ?? null,
      };
    });
  }

  /**
   * Retrieves paginated notifications for the authenticated user, hydrating unread badge count and actor avatars.
   */
  public async listNotifications(
    userId: string,
    query: ListNotificationsQuery,
  ): Promise<ListNotificationsResponse> {
    const [result, cachedUnread] = await Promise.all([
      this.notificationRepo.listNotifications({
        userId,
        cursor: query.cursor,
        limit: query.limit,
        unreadOnly: query.unreadOnly,
      }),
      this.cache.getUnreadNotificationCount(userId),
    ]);

    const enrichedItems = await this.enrichNotificationsWithAvatars(result.items);
    if (cachedUnread === null || cachedUnread !== result.unreadCount) {
      await this.cache.setUnreadNotificationCount(userId, result.unreadCount, 3600);
    }

    return {
      ...result,
      items: enrichedItems,
    };
  }

  /**
   * Marks a single notification owned by the user as read and updates Redis badge counter.
   * Throws NotificationNotFoundError if the notification does not exist or belongs to another user.
   */
  public async markAsRead(userId: string, notificationId: string): Promise<NotificationItem> {
    const updated = await this.notificationRepo.markAsRead(notificationId, userId);
    if (!updated) {
      throw new NotificationNotFoundError();
    }
    if (typeof this.notificationRepo.getUnreadCount === 'function') {
      const freshUnread = await this.notificationRepo.getUnreadCount(userId);
      await this.cache.setUnreadNotificationCount(userId, freshUnread, 3600);
    } else {
      await this.cache.decrementUnreadNotificationCount(userId, 1, 3600);
    }
    const [enriched] = await this.enrichNotificationsWithAvatars([updated]);
    return enriched || updated;
  }

  /**
   * Marks all unread notifications for the user as read.
   */
  public async markAllAsRead(userId: string): Promise<MarkAllNotificationsReadResponse> {
    const count = await this.notificationRepo.markAllAsRead(userId);
    await this.cache.setUnreadNotificationCount(userId, 0, 3600);
    return {
      success: true,
      count,
    };
  }

  /**
   * Lists the user's legacy per-type notification channel preferences.
   */
  public async getPreferences(userId: string): Promise<ListNotificationPreferencesResponse> {
    const items = await this.notificationRepo.getPreferences(userId);
    return { items };
  }

  /**
   * Updates the user's legacy per-type notification channel preferences.
   */
  public async updatePreferences(
    userId: string,
    input: UpdateNotificationPreferencesInput,
  ): Promise<UpdateNotificationPreferencesResponse> {
    const items = await this.notificationRepo.updatePreferences(userId, input.preferences);
    return { items };
  }

  /**
   * Registers or refreshes an FCM device token for push notifications.
   */
  public async registerDeviceToken(
    userId: string,
    input: RegisterDeviceTokenInput,
  ): Promise<DeviceTokenResponse> {
    const repo = this.notificationRepo as NotificationRepository;
    return repo.registerDeviceToken(userId, input);
  }

  /**
   * Deactivates an FCM device token cleanly on logout.
   */
  public async unregisterDeviceToken(
    userId: string,
    token: string,
  ): Promise<UnregisterDeviceTokenResponse> {
    const repo = this.notificationRepo as NotificationRepository;
    const deleted = await repo.deactivateDeviceToken(userId, token);
    return { deleted, token };
  }

  /**
   * Retrieves unified push & quiet-hours notification settings.
   */
  public async getNotificationSettings(userId: string): Promise<NotificationSettingsResponse> {
    const repo = this.notificationRepo as NotificationRepository;
    return repo.getNotificationSettings(userId);
  }

  /**
   * Updates unified push, category toggles, quiet hours, and muted conversations.
   */
  public async updateNotificationSettings(
    userId: string,
    input: UpdateNotificationSettingsInput,
  ): Promise<NotificationSettingsResponse> {
    const repo = this.notificationRepo as NotificationRepository;
    return repo.updateNotificationSettings(userId, input);
  }
}

export const notificationsService = new NotificationsService();
export { NotificationsService as NotificationService };
