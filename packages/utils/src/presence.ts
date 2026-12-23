export const PRESENCE_KEY_PREFIX = 'presence:sockets:';
export const PRESENCE_KEY_TTL_SECONDS = 120;
export const PRESENCE_STALE_THRESHOLD_MS = 60_000;
export const PRESENCE_HEARTBEAT_INTERVAL_MS = 25_000;
export const PRESENCE_OFFLINE_DEBOUNCE_MS = 4_000;
export const PRESENCE_DB_SYNC_MIN_INTERVAL_MS = 30_000;

export interface IPresenceRedisPipeline {
  zremrangebyscore(key: string, min: number | string, max: number | string): unknown;
  zcard(key: string): unknown;
  exec(): Promise<Array<[Error | null, unknown]> | null>;
}

export interface IPresenceRedisClient {
  zadd(key: string, score: number | string, member: string): Promise<number | string>;
  zrem(key: string, ...members: string[]): Promise<number>;
  zremrangebyscore(key: string, min: number | string, max: number | string): Promise<number>;
  zcard(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
  pipeline?(): IPresenceRedisPipeline;
}

export interface PresenceTransitionResult {
  activeCount: number;
  transitionedOnline: boolean;
  transitionedOffline: boolean;
}

export function buildPresenceSocketKey(userId: string): string {
  return `${PRESENCE_KEY_PREFIX}${userId}`;
}

/**
 * Multi-device Redis Sorted Set (ZSET) presence store.
 * Each active Socket.IO connection registers (score = lastHeartbeatEpochMs, member = socketId).
 * Stale connections older than T_stale (60s) are pruned on read/write, and the key TTL (120s)
 * self-cleans inactive users even after hard process crashes.
 */
export class RedisPresenceStore {
  constructor(
    private readonly getClient: () => IPresenceRedisClient | null,
    private readonly staleThresholdMs = PRESENCE_STALE_THRESHOLD_MS,
    private readonly keyTtlSeconds = PRESENCE_KEY_TTL_SECONDS,
  ) {}

  public async registerSocket(
    userId: string,
    socketId: string,
    nowMs = Date.now(),
  ): Promise<PresenceTransitionResult> {
    const client = this.getClient();
    if (!client) {
      return { activeCount: 0, transitionedOnline: false, transitionedOffline: false };
    }

    const key = buildPresenceSocketKey(userId);
    const staleBefore = nowMs - this.staleThresholdMs;

    await client.zremrangebyscore(key, '-inf', staleBefore);
    const prevCount = await client.zcard(key);
    await client.zadd(key, nowMs, socketId);
    await client.expire(key, this.keyTtlSeconds);
    const activeCount = await client.zcard(key);

    return {
      activeCount,
      transitionedOnline: prevCount === 0 && activeCount > 0,
      transitionedOffline: false,
    };
  }

  public async heartbeat(
    userId: string,
    socketId: string,
    nowMs = Date.now(),
  ): Promise<PresenceTransitionResult> {
    return this.registerSocket(userId, socketId, nowMs);
  }

  public async unregisterSocket(
    userId: string,
    socketId: string,
    nowMs = Date.now(),
  ): Promise<PresenceTransitionResult> {
    const client = this.getClient();
    if (!client) {
      return { activeCount: 0, transitionedOnline: false, transitionedOffline: false };
    }

    const key = buildPresenceSocketKey(userId);
    const staleBefore = nowMs - this.staleThresholdMs;

    await client.zremrangebyscore(key, '-inf', staleBefore);
    const prevCount = await client.zcard(key);
    await client.zrem(key, socketId);
    const activeCount = await client.zcard(key);
    if (activeCount > 0) {
      await client.expire(key, this.keyTtlSeconds);
    }

    return {
      activeCount,
      transitionedOnline: false,
      transitionedOffline: prevCount > 0 && activeCount === 0,
    };
  }

  public async isUserOnline(userId: string, nowMs = Date.now()): Promise<boolean> {
    const client = this.getClient();
    if (!client) return false;

    const key = buildPresenceSocketKey(userId);
    await client.zremrangebyscore(key, '-inf', nowMs - this.staleThresholdMs);
    const count = await client.zcard(key);
    return count > 0;
  }

  public async getBulkOnlineStatus(
    userIds: readonly string[],
    nowMs = Date.now(),
  ): Promise<Map<string, boolean>> {
    const result = new Map<string, boolean>();
    const uniqueIds = Array.from(new Set(userIds));
    for (const id of uniqueIds) {
      result.set(id, false);
    }

    const client = this.getClient();
    if (!client || uniqueIds.length === 0) {
      return result;
    }

    if (typeof client.pipeline === 'function') {
      try {
        const staleBefore = nowMs - this.staleThresholdMs;
        const pipeline = client.pipeline();
        for (const id of uniqueIds) {
          const key = buildPresenceSocketKey(id);
          pipeline.zremrangebyscore(key, '-inf', staleBefore);
          pipeline.zcard(key);
        }
        const execResults = await pipeline.exec();
        if (execResults && execResults.length === uniqueIds.length * 2) {
          for (let i = 0; i < uniqueIds.length; i++) {
            const zcardEntry = execResults[i * 2 + 1];
            const id = uniqueIds[i]!;
            if (zcardEntry && !zcardEntry[0]) {
              result.set(id, Number(zcardEntry[1] ?? 0) > 0);
            }
          }
          return result;
        }
      } catch {
        return result;
      }
    }

    const entries = await Promise.all(
      uniqueIds.map(async (id) => {
        try {
          const online = await this.isUserOnline(id, nowMs);
          return [id, online] as const;
        } catch {
          return [id, false] as const;
        }
      }),
    );

    for (const [id, online] of entries) {
      result.set(id, online);
    }
    return result;
  }
}
