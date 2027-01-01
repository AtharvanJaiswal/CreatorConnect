import { PrismaClient, Prisma } from '@prisma/client';
import { getPrismaClient } from './index.js';
import { generateUuidV7 } from '@creatorconnect/utils';
import {
  type NotificationType,
  type NotificationChannel,
  type NotificationItem,
  type NotificationPreferenceItem,
  type UpdateNotificationPreferenceItem,
  type DevicePlatform,
  type DeviceTokenResponse,
  type NotificationSettingsResponse,
  type RegisterDeviceTokenInput,
  type UpdateNotificationSettingsInput,
  encodeNotificationCursor,
  decodeNotificationCursor,
} from '@creatorconnect/contracts';
import { InvalidNotificationCursorError } from './errors.js';

export interface CreateNotificationParams {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  data?: Record<string, unknown> | null | undefined;
  eventId?: string | null | undefined;
  entityType?: string | null | undefined;
  entityId?: string | null | undefined;
  deepLink?: string | null | undefined;
  groupKey?: string | null | undefined;
  actorCount?: number | undefined;
  latestActorId?: string | null | undefined;
  idempotencyKey?: string | null | undefined;
}

export interface UpsertAggregateNotificationParams extends CreateNotificationParams {
  aggregationWindowSec: number;
  buildAggregatedCopy?: (actorCount: number) => { title: string; body: string };
}

export interface UpsertAggregateNotificationResult {
  notification: NotificationItem;
  created: boolean;
  aggregated: boolean;
  deduped: boolean;
}

export interface ListNotificationsParams {
  userId: string;
  limit?: number | undefined;
  cursor?: string | undefined;
  unreadOnly?: boolean | undefined;
}

export interface ListNotificationsResult {
  items: NotificationItem[];
  nextCursor: string | null;
  hasMore: boolean;
  unreadCount: number;
}

export interface INotificationRepository {
  createNotification(params: CreateNotificationParams): Promise<NotificationItem>;
  listNotifications(params: ListNotificationsParams): Promise<ListNotificationsResult>;
  markAsRead(notificationId: string, userId: string): Promise<NotificationItem | null>;
  markAllAsRead(userId: string): Promise<number>;
  getUnreadCount(userId: string): Promise<number>;
  getPreferences(userId: string): Promise<NotificationPreferenceItem[]>;
  updatePreferences(
    userId: string,
    updates: UpdateNotificationPreferenceItem[],
  ): Promise<NotificationPreferenceItem[]>;
  isChannelEnabled(
    userId: string,
    type: NotificationType,
    channel: NotificationChannel,
  ): Promise<boolean>;
  upsertOrAggregateNotification?(
    params: UpsertAggregateNotificationParams,
  ): Promise<UpsertAggregateNotificationResult>;
  registerDeviceToken?(
    userId: string,
    input: {
      token: string;
      platform: DevicePlatform;
      deviceLabel?: string | null | undefined;
    },
  ): Promise<DeviceTokenResponse>;
  deactivateDeviceToken?(userId: string, token: string): Promise<boolean>;
  deactivateTokensByTokenList?(tokens: string[]): Promise<number>;
  getActiveDeviceTokens?(userId: string): Promise<DeviceTokenResponse[]>;
  getNotificationSettings?(userId: string): Promise<NotificationSettingsResponse>;
  updateNotificationSettings?(
    userId: string,
    input: UpdateNotificationSettingsInput,
  ): Promise<NotificationSettingsResponse>;
}

export class NotificationRepository implements INotificationRepository {
  private prismaClient: PrismaClient | undefined;

  constructor(prismaClient?: PrismaClient) {
    this.prismaClient = prismaClient;
  }

  private get prisma(): PrismaClient {
    return this.prismaClient || getPrismaClient();
  }

  /**
   * Idempotently creates an in-app notification.
   * If eventId is provided, the unique constraint (user_id, event_id) guarantees
   * that concurrent workers or retries cannot insert duplicate notifications.
   */
  public async createNotification(params: CreateNotificationParams): Promise<NotificationItem> {
    const {
      userId,
      type,
      title,
      body,
      data,
      eventId,
      entityType,
      entityId,
      deepLink,
      groupKey,
      actorCount,
      latestActorId,
      idempotencyKey,
    } = params;
    const notificationId = generateUuidV7();

    try {
      const created = await this.prisma.notification.create({
        data: {
          id: notificationId,
          userId,
          eventId: eventId ?? null,
          type: type as any,
          title,
          body,
          entityType: entityType ?? null,
          entityId: entityId ?? null,
          deepLink: deepLink ?? null,
          groupKey: groupKey ?? null,
          actorCount: actorCount ?? 1,
          latestActorId: latestActorId ?? null,
          idempotencyKey: idempotencyKey ?? null,
          isRead: false,
          data: (data as any) ?? Prisma.JsonNull,
        },
      });

      return this.formatNotification(created);
    } catch (err: unknown) {
      // If unique constraint on (user_id, event_id) or idempotency_key is violated, return existing notification
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        if (eventId) {
          const existingByEvent = await this.prisma.notification.findUnique({
            where: {
              userId_eventId: {
                userId,
                eventId,
              },
            },
          });
          if (existingByEvent) {
            return this.formatNotification(existingByEvent);
          }
        }
        if (idempotencyKey) {
          const existingByKey = await this.prisma.notification.findUnique({
            where: { idempotencyKey },
          });
          if (existingByKey) {
            return this.formatNotification(existingByKey);
          }
        }
      }
      throw err;
    }
  }

  /**
   * Instagram-style coalescing + SHA-256 idempotent persistence.
   * Within `aggregationWindowSec`, updates an active unread notification matching `groupKey`
   * by incrementing `actorCount` and updating copy/latestActorId.
   */
  public async upsertOrAggregateNotification(
    params: UpsertAggregateNotificationParams,
  ): Promise<UpsertAggregateNotificationResult> {
    if (params.idempotencyKey) {
      const existingByKey = await this.prisma.notification.findUnique({
        where: { idempotencyKey: params.idempotencyKey },
      });
      if (existingByKey) {
        return {
          notification: this.formatNotification(existingByKey),
          created: false,
          aggregated: false,
          deduped: true,
        };
      }
    }

    if (params.groupKey && params.aggregationWindowSec > 0) {
      const windowStart = new Date(Date.now() - params.aggregationWindowSec * 1000);
      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const existingGroup = await tx.notification.findFirst({
            where: {
              userId: params.userId,
              groupKey: params.groupKey!,
              isRead: false,
              updatedAt: { gte: windowStart },
            },
            orderBy: { updatedAt: 'desc' },
          });

          if (existingGroup) {
            const nextCount = existingGroup.actorCount + 1;
            const copy = params.buildAggregatedCopy
              ? params.buildAggregatedCopy(nextCount)
              : { title: params.title, body: params.body };

            const updated = await tx.notification.update({
              where: { id: existingGroup.id },
              data: {
                title: copy.title,
                body: copy.body,
                actorCount: nextCount,
                latestActorId: params.latestActorId ?? existingGroup.latestActorId,
                deepLink: params.deepLink ?? existingGroup.deepLink,
                data: (params.data as any) ?? existingGroup.data ?? Prisma.JsonNull,
              },
            });

            return {
              notification: this.formatNotification(updated),
              created: false,
              aggregated: true,
              deduped: false,
            };
          }

          const created = await tx.notification.create({
            data: {
              id: generateUuidV7(),
              userId: params.userId,
              eventId: params.eventId ?? null,
              type: params.type as any,
              title: params.title,
              body: params.body,
              entityType: params.entityType ?? null,
              entityId: params.entityId ?? null,
              deepLink: params.deepLink ?? null,
              groupKey: params.groupKey ?? null,
              actorCount: params.actorCount ?? 1,
              latestActorId: params.latestActorId ?? null,
              idempotencyKey: params.idempotencyKey ?? null,
              isRead: false,
              data: (params.data as any) ?? Prisma.JsonNull,
            },
          });

          return {
            notification: this.formatNotification(created),
            created: true,
            aggregated: false,
            deduped: false,
          };
        });
        return result;
      } catch (err: unknown) {
        if (
          params.idempotencyKey &&
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002'
        ) {
          const existing = await this.prisma.notification.findUnique({
            where: { idempotencyKey: params.idempotencyKey },
          });
          if (existing) {
            return {
              notification: this.formatNotification(existing),
              created: false,
              aggregated: false,
              deduped: true,
            };
          }
        }
        throw err;
      }
    }

    const existingBefore = params.idempotencyKey
      ? await this.prisma.notification.findUnique({
          where: { idempotencyKey: params.idempotencyKey },
        })
      : null;
    if (existingBefore) {
      return {
        notification: this.formatNotification(existingBefore),
        created: false,
        aggregated: false,
        deduped: true,
      };
    }

    const notification = await this.createNotification(params);
    return {
      notification,
      created: true,
      aggregated: false,
      deduped: false,
    };
  }

  /**
   * Lists notifications for the authenticated user using deterministic keyset pagination
   * on composite key (created_at DESC, id DESC).
   */
  public async listNotifications(
    params: ListNotificationsParams,
  ): Promise<ListNotificationsResult> {
    const { userId, unreadOnly } = params;
    const limit = Math.min(Math.max(params.limit || 20, 1), 50);

    let cursorFilter: { createdAt: Date; id: string } | null = null;
    if (params.cursor) {
      cursorFilter = decodeNotificationCursor(params.cursor);
      if (!cursorFilter) {
        throw new InvalidNotificationCursorError();
      }
    }

    // Build raw SQL query for exact composite keyset tuple comparison:
    // (created_at, id) < (cursorCreatedAt, cursorId)
    // with index scan on notifications_user_id_created_at_id_idx
    let rows: Array<{
      id: string;
      user_id: string;
      event_id: string | null;
      type: string;
      title: string;
      body: string;
      entity_type: string | null;
      entity_id: string | null;
      deep_link: string | null;
      group_key: string | null;
      actor_count: number;
      latest_actor_id: string | null;
      is_read: boolean;
      data: unknown;
      read_at: Date | null;
      created_at: Date;
      updated_at: Date;
    }>;

    const fetchLimit = limit + 1;

    if (cursorFilter) {
      if (unreadOnly) {
        rows = await this.prisma.$queryRaw`
          SELECT id, user_id, event_id, type, title, body, entity_type, entity_id, deep_link, group_key, actor_count, latest_actor_id, is_read, data, read_at, created_at, updated_at
          FROM notifications
          WHERE user_id = ${userId}::uuid
            AND type::text <> 'CHAT_MESSAGE'
            AND read_at IS NULL
            AND (created_at < ${cursorFilter.createdAt} OR (created_at = ${cursorFilter.createdAt} AND id < ${cursorFilter.id}::uuid))
          ORDER BY created_at DESC, id DESC
          LIMIT ${fetchLimit}
        `;
      } else {
        rows = await this.prisma.$queryRaw`
          SELECT id, user_id, event_id, type, title, body, entity_type, entity_id, deep_link, group_key, actor_count, latest_actor_id, is_read, data, read_at, created_at, updated_at
          FROM notifications
          WHERE user_id = ${userId}::uuid
            AND type::text <> 'CHAT_MESSAGE'
            AND (created_at < ${cursorFilter.createdAt} OR (created_at = ${cursorFilter.createdAt} AND id < ${cursorFilter.id}::uuid))
          ORDER BY created_at DESC, id DESC
          LIMIT ${fetchLimit}
        `;
      }
    } else {
      if (unreadOnly) {
        rows = await this.prisma.$queryRaw`
          SELECT id, user_id, event_id, type, title, body, entity_type, entity_id, deep_link, group_key, actor_count, latest_actor_id, is_read, data, read_at, created_at, updated_at
          FROM notifications
          WHERE user_id = ${userId}::uuid
            AND type::text <> 'CHAT_MESSAGE'
            AND read_at IS NULL
          ORDER BY created_at DESC, id DESC
          LIMIT ${fetchLimit}
        `;
      } else {
        rows = await this.prisma.$queryRaw`
          SELECT id, user_id, event_id, type, title, body, entity_type, entity_id, deep_link, group_key, actor_count, latest_actor_id, is_read, data, read_at, created_at, updated_at
          FROM notifications
          WHERE user_id = ${userId}::uuid
            AND type::text <> 'CHAT_MESSAGE'
          ORDER BY created_at DESC, id DESC
          LIMIT ${fetchLimit}
        `;
      }
    }

    const hasMore = rows.length > limit;
    const items = (hasMore ? rows.slice(0, limit) : rows).map((row) => ({
      id: row.id,
      userId: row.user_id,
      eventId: row.event_id,
      type: row.type as NotificationType,
      title: row.title,
      body: row.body,
      entityType: row.entity_type,
      entityId: row.entity_id,
      deepLink: row.deep_link,
      groupKey: row.group_key,
      actorCount: row.actor_count ?? 1,
      latestActorId: row.latest_actor_id,
      isRead: Boolean(row.is_read || row.read_at),
      data: (row.data as Record<string, unknown>) ?? null,
      readAt: row.read_at ? row.read_at.toISOString() : null,
      createdAt: row.created_at.toISOString(),
      updatedAt: (row.updated_at || row.created_at).toISOString(),
    }));

    const lastItem = items[items.length - 1];
    const nextCursor =
      hasMore && lastItem !== undefined
        ? encodeNotificationCursor(lastItem.createdAt, lastItem.id)
        : null;

    const unreadCount = await this.getUnreadCount(userId);

    return {
      items,
      nextCursor,
      hasMore,
      unreadCount,
    };
  }

  /**
   * Idempotently marks a single notification as read, ensuring ownership validation.
   * If notification does not belong to user or does not exist, returns null to avoid enumeration.
   */
  public async markAsRead(
    notificationId: string,
    userId: string,
  ): Promise<NotificationItem | null> {
    const existing = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });

    if (!existing || existing.userId !== userId) {
      return null;
    }

    if (existing.readAt !== null) {
      return this.formatNotification(existing);
    }

    const updated = await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date(), isRead: true },
    });

    return this.formatNotification(updated);
  }

  /**
   * Marks all unread notifications for a user as read in a single atomic update.
   */
  public async markAllAsRead(userId: string): Promise<number> {
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
        type: { not: 'CHAT_MESSAGE' },
      },
      data: {
        readAt: new Date(),
        isRead: true,
      },
    });

    return result.count;
  }

  /**
   * Returns count of unread in-app notifications for a user (excluding CHAT_MESSAGE).
   */
  public async getUnreadCount(userId: string): Promise<number> {
    return await this.prisma.notification.count({
      where: {
        userId,
        readAt: null,
        type: { not: 'CHAT_MESSAGE' },
      },
    });
  }

  /**
   * Lists all preferences for a user.
   */
  public async getPreferences(userId: string): Promise<NotificationPreferenceItem[]> {
    const preferences = await this.prisma.notificationPreference.findMany({
      where: { userId },
      orderBy: [{ type: 'asc' }, { channel: 'asc' }],
    });

    return preferences.map((p) => ({
      id: p.id,
      userId: p.userId,
      type: p.type as NotificationType,
      channel: p.channel as NotificationChannel,
      enabled: p.enabled,
    }));
  }

  /**
   * Atomically upserts user preferences.
   */
  public async updatePreferences(
    userId: string,
    updates: UpdateNotificationPreferenceItem[],
  ): Promise<NotificationPreferenceItem[]> {
    return await this.prisma.$transaction(async (tx) => {
      for (const update of updates) {
        await tx.notificationPreference.upsert({
          where: {
            userId_type_channel: {
              userId,
              type: update.type as any,
              channel: update.channel as any,
            },
          },
          create: {
            id: generateUuidV7(),
            userId,
            type: update.type as any,
            channel: update.channel as any,
            enabled: update.enabled,
          },
          update: {
            enabled: update.enabled,
          },
        });
      }

      const allPrefs = await tx.notificationPreference.findMany({
        where: { userId },
        orderBy: [{ type: 'asc' }, { channel: 'asc' }],
      });

      return allPrefs.map((p) => ({
        id: p.id,
        userId: p.userId,
        type: p.type as NotificationType,
        channel: p.channel as NotificationChannel,
        enabled: p.enabled,
      }));
    });
  }

  /**
   * Checks whether a specific notification type and channel are enabled for a user.
   * Defaults to true if no preference record exists (opt-out model).
   */
  public async isChannelEnabled(
    userId: string,
    type: NotificationType,
    channel: NotificationChannel,
  ): Promise<boolean> {
    const pref = await this.prisma.notificationPreference.findUnique({
      where: {
        userId_type_channel: {
          userId,
          type: type as any,
          channel: channel as any,
        },
      },
    });

    if (!pref) {
      return true; // Default enabled
    }

    return pref.enabled;
  }

  // ==============================================================================
  // FCM Device Tokens & Unified Settings
  // ==============================================================================

  public async registerDeviceToken(
    userId: string,
    input: RegisterDeviceTokenInput,
  ): Promise<DeviceTokenResponse> {
    const now = new Date();
    const record = await this.prisma.deviceToken.upsert({
      where: { token: input.token },
      create: {
        id: generateUuidV7(),
        userId,
        token: input.token,
        platform: input.platform as any,
        deviceLabel: input.deviceLabel ?? null,
        isActive: true,
        lastSeenAt: now,
      },
      update: {
        userId,
        platform: input.platform as any,
        ...(input.deviceLabel !== undefined ? { deviceLabel: input.deviceLabel } : {}),
        isActive: true,
        lastSeenAt: now,
      },
    });

    return this.formatDeviceToken(record);
  }

  public async deactivateDeviceToken(userId: string, token: string): Promise<boolean> {
    const res = await this.prisma.deviceToken.updateMany({
      where: { userId, token, isActive: true },
      data: { isActive: false },
    });
    return res.count > 0;
  }

  public async deactivateTokensByTokenList(tokens: string[]): Promise<number> {
    if (tokens.length === 0) return 0;
    const res = await this.prisma.deviceToken.updateMany({
      where: { token: { in: tokens }, isActive: true },
      data: { isActive: false },
    });
    return res.count;
  }

  public async getActiveDeviceTokens(userId: string): Promise<DeviceTokenResponse[]> {
    const rows = await this.prisma.deviceToken.findMany({
      where: { userId, isActive: true },
      orderBy: { lastSeenAt: 'desc' },
    });
    return rows.map((row) => this.formatDeviceToken(row));
  }

  public async getNotificationSettings(userId: string): Promise<NotificationSettingsResponse> {
    const existing = await this.prisma.notificationSettings.findUnique({
      where: { userId },
    });
    if (existing) {
      return this.formatNotificationSettings(existing);
    }

    return {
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
      updatedAt: new Date(0).toISOString(),
    };
  }

  public async updateNotificationSettings(
    userId: string,
    input: UpdateNotificationSettingsInput,
  ): Promise<NotificationSettingsResponse> {
    const record = await this.prisma.notificationSettings.upsert({
      where: { userId },
      create: {
        userId,
        pushEnabled: input.pushEnabled ?? true,
        followsEnabled: input.followsEnabled ?? true,
        chatsEnabled: input.chatsEnabled ?? true,
        communityEnabled: input.communityEnabled ?? true,
        collabsEnabled: input.collabsEnabled ?? true,
        quietHoursEnabled: input.quietHoursEnabled ?? false,
        quietHoursStart: input.quietHoursStart ?? null,
        quietHoursEnd: input.quietHoursEnd ?? null,
        timezone: input.timezone ?? 'Asia/Kolkata',
        mutedConversations: input.mutedConversations ?? [],
      },
      update: {
        ...(input.pushEnabled !== undefined ? { pushEnabled: input.pushEnabled } : {}),
        ...(input.followsEnabled !== undefined ? { followsEnabled: input.followsEnabled } : {}),
        ...(input.chatsEnabled !== undefined ? { chatsEnabled: input.chatsEnabled } : {}),
        ...(input.communityEnabled !== undefined
          ? { communityEnabled: input.communityEnabled }
          : {}),
        ...(input.collabsEnabled !== undefined ? { collabsEnabled: input.collabsEnabled } : {}),
        ...(input.quietHoursEnabled !== undefined
          ? { quietHoursEnabled: input.quietHoursEnabled }
          : {}),
        ...(input.quietHoursStart !== undefined ? { quietHoursStart: input.quietHoursStart } : {}),
        ...(input.quietHoursEnd !== undefined ? { quietHoursEnd: input.quietHoursEnd } : {}),
        ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
        ...(input.mutedConversations !== undefined
          ? { mutedConversations: input.mutedConversations }
          : {}),
      },
    });
    return this.formatNotificationSettings(record);
  }

  private formatDeviceToken(d: {
    id: string;
    userId: string;
    token: string;
    platform: string;
    deviceLabel: string | null;
    isActive: boolean;
    lastSeenAt: Date;
    createdAt: Date;
    updatedAt: Date;
  }): DeviceTokenResponse {
    return {
      id: d.id,
      userId: d.userId,
      token: d.token,
      platform: d.platform as DevicePlatform,
      deviceLabel: d.deviceLabel,
      isActive: d.isActive,
      lastSeenAt: d.lastSeenAt.toISOString(),
      createdAt: d.createdAt.toISOString(),
      updatedAt: d.updatedAt.toISOString(),
    };
  }

  private formatNotificationSettings(s: {
    userId: string;
    pushEnabled: boolean;
    followsEnabled: boolean;
    chatsEnabled: boolean;
    communityEnabled: boolean;
    collabsEnabled: boolean;
    quietHoursEnabled: boolean;
    quietHoursStart: number | null;
    quietHoursEnd: number | null;
    timezone: string;
    mutedConversations: string[];
    updatedAt: Date;
  }): NotificationSettingsResponse {
    return {
      userId: s.userId,
      pushEnabled: s.pushEnabled,
      followsEnabled: s.followsEnabled,
      chatsEnabled: s.chatsEnabled,
      communityEnabled: s.communityEnabled,
      collabsEnabled: s.collabsEnabled,
      quietHoursEnabled: s.quietHoursEnabled,
      quietHoursStart: s.quietHoursStart,
      quietHoursEnd: s.quietHoursEnd,
      timezone: s.timezone,
      mutedConversations: s.mutedConversations,
      updatedAt: s.updatedAt.toISOString(),
    };
  }

  private formatNotification(n: {
    id: string;
    userId: string;
    eventId: string | null;
    type: string;
    title: string;
    body: string;
    entityType: string | null;
    entityId: string | null;
    deepLink: string | null;
    groupKey: string | null;
    actorCount: number;
    latestActorId: string | null;
    isRead: boolean;
    data: unknown;
    readAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): NotificationItem {
    return {
      id: n.id,
      userId: n.userId,
      eventId: n.eventId,
      type: n.type as NotificationType,
      title: n.title,
      body: n.body,
      entityType: n.entityType,
      entityId: n.entityId,
      deepLink: n.deepLink,
      groupKey: n.groupKey,
      actorCount: n.actorCount ?? 1,
      latestActorId: n.latestActorId,
      isRead: Boolean(n.isRead || n.readAt),
      data: (n.data as Record<string, unknown>) ?? null,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      createdAt: n.createdAt.toISOString(),
      updatedAt: (n.updatedAt || n.createdAt).toISOString(),
    };
  }
}

export const notificationRepository = new NotificationRepository();

export function normalizeBroadcastAudience(raw?: string | null): string {
  const value = (raw || 'ALL_USERS').trim().toUpperCase();
  if (value === 'CREATORS' || value === 'CREATORS_ONLY') return 'CREATORS';
  if (value === 'BRANDS' || value === 'BRANDS_ONLY') return 'BRANDS';
  if (value === 'VERIFIED_ONLY') return 'VERIFIED_ONLY';
  if (value === 'CITY') return 'CITY';
  return 'ALL_USERS';
}

export function normalizeBroadcastChannels(
  channels?: ReadonlyArray<string> | null,
  channel?: string | null,
): string[] {
  const rawList =
    channels && channels.length > 0
      ? channels.map((c) => c.trim().toUpperCase())
      : channel
        ? [channel.trim().toUpperCase()]
        : ['PUSH'];

  const expanded = new Set<string>();
  for (const item of rawList) {
    if (item === 'BOTH') {
      expanded.add('PUSH');
      expanded.add('IN_APP');
    } else if (item === 'PUSH' || item === 'IN_APP' || item === 'EMAIL') {
      expanded.add(item);
    }
  }
  return expanded.size > 0 ? Array.from(expanded) : ['PUSH'];
}

export function buildBroadcastAudienceWhere(
  targetAudience: string,
  targetCity?: string | null,
): Prisma.UserWhereInput {
  const normalized = normalizeBroadcastAudience(targetAudience);
  switch (normalized) {
    case 'CREATORS':
      return {
        status: 'ACTIVE',
        userRoles: { some: { role: { name: 'CREATOR' } } },
      };
    case 'BRANDS':
      return {
        status: 'ACTIVE',
        userRoles: { some: { role: { name: 'BRAND' } } },
      };
    case 'VERIFIED_ONLY':
      return {
        status: 'ACTIVE',
        OR: [{ creatorProfile: { isVerified: true } }, { brandProfile: { isVerified: true } }],
      };
    case 'CITY': {
      const city = (targetCity || '').trim();
      if (!city) {
        return { status: 'ACTIVE', id: { in: [] } };
      }
      return {
        status: 'ACTIVE',
        OR: [
          { creatorProfile: { locationCity: { equals: city, mode: 'insensitive' } } },
          { professionalProfile: { locationCity: { equals: city, mode: 'insensitive' } } },
        ],
      };
    }
    case 'ALL_USERS':
    default:
      return { status: 'ACTIVE' };
  }
}

export function computeBroadcastDeliveryRate(
  deliveredCount: number,
  estimatedAudience: number,
): number {
  if (!estimatedAudience || estimatedAudience <= 0) return 0;
  return Math.min(100, Math.round((Math.max(0, deliveredCount) / estimatedAudience) * 100));
}
