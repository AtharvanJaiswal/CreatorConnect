import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import {
  PRESENCE_DB_SYNC_MIN_INTERVAL_MS,
  RedisPresenceStore,
  type IPresenceRedisClient,
} from '@creatorconnect/utils';
import type {
  MessagingPrivacyResponse,
  PresenceStatus,
  UpdateMessagingPrivacyInput,
} from '@creatorconnect/contracts';
import { redisCache } from './redis-cache.js';

export class PresenceService {
  private readonly store: RedisPresenceStore;
  private readonly prisma: PrismaClient;
  private readonly lastDbSyncMap = new Map<string, number>();

  constructor(
    getRedisClient: () => IPresenceRedisClient | null = () =>
      redisCache.getClient() as unknown as IPresenceRedisClient | null,
    prismaClient?: PrismaClient,
  ) {
    this.store = new RedisPresenceStore(getRedisClient);
    this.prisma = prismaClient || getPrismaClient();
  }

  public getStore(): RedisPresenceStore {
    return this.store;
  }

  /**
   * Throttled persistence of last_seen_at into PostgreSQL.
   */
  public async touchLastSeenInDb(userId: string, nowMs = Date.now(), force = false): Promise<void> {
    const prev = this.lastDbSyncMap.get(userId) ?? 0;
    if (!force && nowMs - prev < PRESENCE_DB_SYNC_MIN_INTERVAL_MS) {
      return;
    }
    this.lastDbSyncMap.set(userId, nowMs);
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { lastSeenAt: new Date(nowMs) },
      });
    } catch {
      // Non-critical telemetry write should never crash caller
    }
  }

  /**
   * Resolves presence exclusively for authorized contacts (users sharing an ACCEPTED
   * direct/group conversation and not blocked) while honouring showOnlineStatus privacy.
   */
  public async getPresenceForContacts(
    viewerUserId: string,
    targetUserIds: readonly string[],
    options?: {
      skipConversationCheck?: boolean;
      preloadedUsers?: ReadonlyMap<
        string,
        { isActive: boolean; showOnlineStatus: boolean; lastSeenAt: Date | null }
      >;
    },
  ): Promise<Map<string, PresenceStatus>> {
    const result = new Map<string, PresenceStatus>();
    const uniqueTargets = Array.from(new Set(targetUserIds)).slice(0, 50);
    if (uniqueTargets.length === 0) {
      return result;
    }

    // Default fail-closed offline response for unauthorized/hidden targets
    for (const id of uniqueTargets) {
      result.set(id, { userId: id, isOnline: false, lastSeenAt: null });
    }

    const nonSelfTargets = uniqueTargets.filter((id) => id !== viewerUserId);
    const skipConvCheck = Boolean(options?.skipConversationCheck);

    // 1. Find which non-self targets share an ACCEPTED non-deleted conversation and are not blocked
    const [sharedConversations, blocks] = await Promise.all([
      nonSelfTargets.length > 0 && !skipConvCheck
        ? this.prisma.conversation.findMany({
            where: {
              deletedAt: null,
              requestStatus: { in: ['ACCEPTED', 'NONE'] },
              AND: [
                { participants: { some: { userId: viewerUserId, leftAt: null } } },
                { participants: { some: { userId: { in: nonSelfTargets }, leftAt: null } } },
              ],
            },
            select: {
              participants: {
                where: { userId: { in: nonSelfTargets }, leftAt: null },
                select: { userId: true },
              },
            },
          })
        : Promise.resolve([]),
      nonSelfTargets.length > 0
        ? this.prisma.userBlock.findMany({
            where: {
              OR: [
                { blockerId: viewerUserId, blockedId: { in: nonSelfTargets } },
                { blockerId: { in: nonSelfTargets }, blockedId: viewerUserId },
              ],
            },
            select: { blockerId: true, blockedId: true },
          })
        : Promise.resolve([]),
    ]);

    const blockedSet = new Set<string>();
    for (const b of blocks) {
      blockedSet.add(b.blockerId === viewerUserId ? b.blockedId : b.blockerId);
    }

    const authorizedSet = new Set<string>();
    if (uniqueTargets.includes(viewerUserId)) {
      authorizedSet.add(viewerUserId);
    }
    if (skipConvCheck) {
      for (const id of nonSelfTargets) {
        if (!blockedSet.has(id)) {
          authorizedSet.add(id);
        }
      }
    } else {
      for (const conv of sharedConversations) {
        for (const p of conv.participants) {
          if (!blockedSet.has(p.userId)) {
            authorizedSet.add(p.userId);
          }
        }
      }
    }

    const authorizedIds = Array.from(authorizedSet);
    if (authorizedIds.length === 0) {
      return result;
    }

    // 2. Load privacy preferences and lastSeenAt (reusing preloaded conversation user rows when available)
    const preloadedUsers = options?.preloadedUsers;
    const users: Array<{ id: string; showOnlineStatus: boolean; lastSeenAt: Date | null }> = [];
    const missingIds: string[] = [];

    for (const id of authorizedIds) {
      const pre = preloadedUsers?.get(id);
      if (pre) {
        if (pre.isActive) {
          users.push({ id, showOnlineStatus: pre.showOnlineStatus, lastSeenAt: pre.lastSeenAt });
        }
      } else {
        missingIds.push(id);
      }
    }

    if (missingIds.length > 0) {
      const fetchedUsers = await this.prisma.user.findMany({
        where: { id: { in: missingIds }, status: 'ACTIVE' },
        select: { id: true, showOnlineStatus: true, lastSeenAt: true },
      });
      users.push(...fetchedUsers);
    }

    const visibleIds = users.filter((u) => u.showOnlineStatus).map((u) => u.id);
    const onlineMap = await this.store.getBulkOnlineStatus(visibleIds);

    for (const u of users) {
      if (!u.showOnlineStatus) {
        result.set(u.id, { userId: u.id, isOnline: false, lastSeenAt: null });
      } else {
        result.set(u.id, {
          userId: u.id,
          isOnline: onlineMap.get(u.id) ?? false,
          lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
        });
      }
    }

    return result;
  }

  public async getMessagingPrivacy(userId: string): Promise<MessagingPrivacyResponse> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, showOnlineStatus: true, readReceiptsEnabled: true },
    });
    return {
      userId: user.id,
      showOnlineStatus: user.showOnlineStatus,
      readReceiptsEnabled: user.readReceiptsEnabled,
    };
  }

  public async updateMessagingPrivacy(
    userId: string,
    input: UpdateMessagingPrivacyInput,
  ): Promise<MessagingPrivacyResponse> {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.showOnlineStatus !== undefined
          ? { showOnlineStatus: input.showOnlineStatus }
          : {}),
        ...(input.readReceiptsEnabled !== undefined
          ? { readReceiptsEnabled: input.readReceiptsEnabled }
          : {}),
      },
      select: { id: true, showOnlineStatus: true, readReceiptsEnabled: true },
    });
    return {
      userId: updated.id,
      showOnlineStatus: updated.showOnlineStatus,
      readReceiptsEnabled: updated.readReceiptsEnabled,
    };
  }
}

export const presenceService = new PresenceService();
