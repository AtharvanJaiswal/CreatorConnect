import type { Server as SocketIOServer, Socket } from 'socket.io';
import type { PrismaClient } from '@creatorconnect/database';
import { getPrismaClient } from '@creatorconnect/database';
import {
  PRESENCE_DB_SYNC_MIN_INTERVAL_MS,
  PRESENCE_OFFLINE_DEBOUNCE_MS,
  RedisPresenceStore,
  type IPresenceRedisClient,
} from '@creatorconnect/utils';
import type { PresenceStatus } from '@creatorconnect/contracts';
import type { Logger } from 'pino';

export interface RealtimePresenceServiceOptions {
  io: SocketIOServer;
  getRedisClient: () => IPresenceRedisClient | null;
  prisma?: PrismaClient | undefined;
  logger?: Logger | undefined;
  offlineDebounceMs?: number | undefined;
}

/**
 * Multi-device Redis-backed Socket.IO Presence Coordinator.
 * - Tracks concurrent sockets per user via Redis ZSET (`presence:sockets:{userId}`).
 * - Publishes `presence:updated` only on 0->1 (online) and 1->0 (offline, debounced) transitions.
 * - Restricts presence visibility and subscriptions exclusively to accepted, unblocked contacts.
 */
export class RealtimePresenceService {
  private readonly io: SocketIOServer;
  private readonly store: RedisPresenceStore;
  private readonly prismaClient: PrismaClient | undefined;
  private readonly logger: Logger | undefined;
  private readonly offlineDebounceMs: number;
  private readonly offlineTimers = new Map<string, NodeJS.Timeout>();
  private readonly lastDbTouch = new Map<string, number>();
  private readonly inflightOps = new Set<Promise<unknown>>();
  private isClosed = false;

  constructor(options: RealtimePresenceServiceOptions) {
    this.io = options.io;
    this.store = new RedisPresenceStore(options.getRedisClient);
    this.prismaClient = options.prisma;
    this.logger = options.logger;
    this.offlineDebounceMs = options.offlineDebounceMs ?? PRESENCE_OFFLINE_DEBOUNCE_MS;
  }

  private get prisma(): PrismaClient {
    return this.prismaClient || getPrismaClient();
  }

  public getStore(): RedisPresenceStore {
    return this.store;
  }

  public async markConversationActive(
    userId: string,
    conversationId: string,
    ttlSeconds = 30,
  ): Promise<void> {
    if (this.isClosed) return;
    await this.store.markConversationActive(userId, conversationId, ttlSeconds);
  }

  public async clearConversationActive(userId: string, conversationId: string): Promise<void> {
    if (this.isClosed) return;
    await this.store.clearConversationActive(userId, conversationId);
  }

  private async touchLastSeen(userId: string, nowMs: number, force = false): Promise<void> {
    const prev = this.lastDbTouch.get(userId) ?? 0;
    if (!force && nowMs - prev < PRESENCE_DB_SYNC_MIN_INTERVAL_MS) {
      return;
    }
    this.lastDbTouch.set(userId, nowMs);
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { lastSeenAt: new Date(nowMs) },
      });
    } catch {
      // Best-effort telemetry update
    }
  }

  private async getAuthorizedContactIds(userId: string): Promise<{
    showOnlineStatus: boolean;
    contactIds: string[];
  }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { showOnlineStatus: true },
    });
    if (!user || !user.showOnlineStatus) {
      return { showOnlineStatus: false, contactIds: [] };
    }

    const [conversations, blocks] = await Promise.all([
      this.prisma.conversation.findMany({
        where: {
          deletedAt: null,
          requestStatus: { in: ['ACCEPTED', 'NONE'] },
          participants: { some: { userId, leftAt: null } },
        },
        select: {
          participants: {
            where: { userId: { not: userId }, leftAt: null },
            select: { userId: true },
          },
        },
      }),
      this.prisma.userBlock.findMany({
        where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
        select: { blockerId: true, blockedId: true },
      }),
    ]);

    const blockedSet = new Set(
      blocks.map((b) => (b.blockerId === userId ? b.blockedId : b.blockerId)),
    );
    const contactSet = new Set<string>();
    for (const c of conversations) {
      for (const p of c.participants) {
        if (!blockedSet.has(p.userId)) {
          contactSet.add(p.userId);
        }
      }
    }

    return { showOnlineStatus: true, contactIds: Array.from(contactSet) };
  }

  private trackOp<T>(promise: Promise<T>): Promise<T> {
    this.inflightOps.add(promise);
    return promise.finally(() => {
      this.inflightOps.delete(promise);
    });
  }

  private async broadcastPresenceUpdate(userId: string, isOnline: boolean, nowMs: number) {
    if (this.isClosed) return;
    const { showOnlineStatus, contactIds } = await this.getAuthorizedContactIds(userId);
    if (this.isClosed || !showOnlineStatus) {
      return;
    }

    const payload: PresenceStatus = {
      userId,
      isOnline,
      lastSeenAt: new Date(nowMs).toISOString(),
    };

    try {
      this.io.to(`presence:watch:${userId}`).emit('presence:updated', payload);
      for (const contactId of contactIds) {
        if (this.isClosed) return;
        this.io.to(`user:${contactId}`).emit('presence:updated', payload);
      }
    } catch {
      // Transport may close concurrently during shutdown
    }
  }

  public handleConnect(userId: string, socketId: string, nowMs = Date.now()): Promise<void> {
    if (this.isClosed) return Promise.resolve();
    const pendingTimer = this.offlineTimers.get(userId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      this.offlineTimers.delete(userId);
    }

    return this.trackOp(
      (async () => {
        try {
          const transition = await this.store.registerSocket(userId, socketId, nowMs);
          if (this.isClosed) return;
          await this.touchLastSeen(userId, nowMs);
          if (transition.transitionedOnline && !this.isClosed) {
            await this.broadcastPresenceUpdate(userId, true, nowMs);
          }
        } catch (err: any) {
          if (!this.isClosed) {
            this.logger?.warn({ userId, err: err?.message }, 'Presence connect tracking failed');
          }
        }
      })(),
    );
  }

  public async handleHeartbeat(
    userId: string,
    socketId: string,
    nowMs = Date.now(),
  ): Promise<{ isOnline: boolean; activeCount: number }> {
    if (this.isClosed) return { isOnline: false, activeCount: 0 };
    return await this.trackOp(
      (async () => {
        const transition = await this.store.heartbeat(userId, socketId, nowMs);
        if (!this.isClosed) {
          await this.touchLastSeen(userId, nowMs);
        }
        if (transition.transitionedOnline && !this.isClosed) {
          await this.broadcastPresenceUpdate(userId, true, nowMs);
        }
        return { isOnline: transition.activeCount > 0, activeCount: transition.activeCount };
      })(),
    );
  }

  public handleDisconnect(userId: string, socketId: string, nowMs = Date.now()): Promise<void> {
    if (this.isClosed) return Promise.resolve();
    return this.trackOp(
      (async () => {
        try {
          const transition = await this.store.unregisterSocket(userId, socketId, nowMs);
          if (this.isClosed || !transition.transitionedOffline) {
            return;
          }

          const existingTimer = this.offlineTimers.get(userId);
          if (existingTimer) {
            clearTimeout(existingTimer);
          }

          const runOfflineTransition = async () => {
            this.offlineTimers.delete(userId);
            if (this.isClosed) return;
            const stillOnline = await this.store.isUserOnline(userId).catch(() => false);
            if (!stillOnline && !this.isClosed) {
              const ts = Date.now();
              await this.touchLastSeen(userId, ts, true);
              await this.broadcastPresenceUpdate(userId, false, ts);
            }
          };

          if (this.offlineDebounceMs <= 0) {
            await runOfflineTransition();
            return;
          }

          const timer = setTimeout(() => {
            void this.trackOp(runOfflineTransition());
          }, this.offlineDebounceMs);
          timer.unref?.();
          this.offlineTimers.set(userId, timer);
        } catch (err: any) {
          if (!this.isClosed) {
            this.logger?.warn({ userId, err: err?.message }, 'Presence disconnect tracking failed');
          }
        }
      })(),
    );
  }

  /**
   * Subscribes a socket to `presence:watch:<targetId>` rooms exclusively for
   * accepted, non-blocked contacts and returns current snapshot statuses.
   */
  public async subscribeToContacts(
    socket: Socket,
    viewerUserId: string,
    targetUserIds: readonly string[],
  ): Promise<PresenceStatus[]> {
    const uniqueTargets = Array.from(new Set(targetUserIds)).slice(0, 50);
    if (uniqueTargets.length === 0) return [];

    const [sharedConversations, blocks] = await Promise.all([
      this.prisma.conversation.findMany({
        where: {
          deletedAt: null,
          requestStatus: { in: ['ACCEPTED', 'NONE'] },
          AND: [
            { participants: { some: { userId: viewerUserId, leftAt: null } } },
            { participants: { some: { userId: { in: uniqueTargets }, leftAt: null } } },
          ],
        },
        select: {
          participants: {
            where: { userId: { in: uniqueTargets }, leftAt: null },
            select: { userId: true },
          },
        },
      }),
      this.prisma.userBlock.findMany({
        where: {
          OR: [
            { blockerId: viewerUserId, blockedId: { in: uniqueTargets } },
            { blockerId: { in: uniqueTargets }, blockedId: viewerUserId },
          ],
        },
        select: { blockerId: true, blockedId: true },
      }),
    ]);

    const blockedSet = new Set(
      blocks.map((b) => (b.blockerId === viewerUserId ? b.blockedId : b.blockerId)),
    );
    const authorizedSet = new Set<string>();
    for (const conv of sharedConversations) {
      for (const p of conv.participants) {
        if (!blockedSet.has(p.userId)) {
          authorizedSet.add(p.userId);
        }
      }
    }

    const authorizedIds = Array.from(authorizedSet);
    for (const id of authorizedIds) {
      await socket.join(`presence:watch:${id}`);
    }

    const users =
      authorizedIds.length > 0
        ? await this.prisma.user.findMany({
            where: { id: { in: authorizedIds }, status: 'ACTIVE' },
            select: { id: true, showOnlineStatus: true, lastSeenAt: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u]));
    const visibleIds = users.filter((u) => u.showOnlineStatus).map((u) => u.id);
    const onlineMap = await this.store.getBulkOnlineStatus(visibleIds);

    return uniqueTargets.map((id) => {
      const u = userMap.get(id);
      if (!u || !u.showOnlineStatus) {
        return { userId: id, isOnline: false, lastSeenAt: null };
      }
      return {
        userId: id,
        isOnline: onlineMap.get(id) ?? false,
        lastSeenAt: u.lastSeenAt ? u.lastSeenAt.toISOString() : null,
      };
    });
  }

  public async shutdown(): Promise<void> {
    this.isClosed = true;
    for (const timer of this.offlineTimers.values()) {
      clearTimeout(timer);
    }
    this.offlineTimers.clear();
    if (this.inflightOps.size > 0) {
      await Promise.allSettled(Array.from(this.inflightOps));
    }
  }
}
