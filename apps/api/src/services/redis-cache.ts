import { Redis, type RedisOptions } from 'ioredis';
import type { UserIdentity } from '@creatorconnect/auth';
import { normalizeRedisTarget } from '@creatorconnect/utils';

export interface CacheMetrics {
  hits: number;
  misses: number;
  invalidationFailures: number;
}

export class RedisCacheService {
  private client: Redis | null = null;
  private isConnected = false;
  private metrics: CacheMetrics = {
    hits: 0,
    misses: 0,
    invalidationFailures: 0,
  };

  // Local fallback tombstones if Redis invalidation fails
  private invalidationTombstones = new Set<string>();

  constructor(redisUrl?: string) {
    const url = redisUrl || process.env.REDIS_URL;
    if (url) {
      try {
        const target = normalizeRedisTarget(url);
        const options: RedisOptions = {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          commandTimeout: 500,
          connectTimeout: 2000,
          keepAlive: 30_000,
          retryStrategy: (times: number) => Math.min(times * 250, 5000),
          ...(target.tls ? { tls: target.tls } : {}),
        };

        this.client = new Redis(target.url, options);

        this.client.on('connect', () => {
          this.isConnected = true;
        });

        this.client.on('ready', () => {
          this.isConnected = true;
        });

        this.client.on('close', () => {
          this.isConnected = false;
        });

        this.client.on('end', () => {
          this.isConnected = false;
        });

        this.client.on('error', (err) => {
          this.isConnected = false;
          // Fail-closed resilience: log sanitized error message without credentials
          console.warn(
            '[RedisCacheService] Redis connection warning:',
            err?.message || 'unknown error',
          );
        });
      } catch {
        this.client = null;
        this.isConnected = false;
      }
    }
  }

  public async connect(): Promise<void> {
    if (this.client && !this.isConnected) {
      try {
        await this.client.connect();
        this.isConnected = true;
      } catch {
        this.isConnected = false;
      }
    }
  }

  public getClient(): Redis | null {
    return this.client;
  }

  public isRedisConnected(): boolean {
    if (!this.client) return false;
    return this.isConnected || this.client.status === 'ready' || this.client.status === 'connect';
  }

  public getMetrics(): Readonly<CacheMetrics> {
    return { ...this.metrics };
  }

  /**
   * Caches user identity metadata with a short TTL.
   * NOTE: Per architectural invariant, Redis is NEVER the sole authority for account status.
   */
  public async cacheUser(user: UserIdentity, ttlSeconds = 300): Promise<void> {
    await this.setCachedUserBySub(user.supabaseAuthId, user, ttlSeconds);
  }

  /**
   * Caches user identity metadata (including status and roles) under user:sub and user:id.
   * NOTE: Status/role mutations must call invalidateUser() immediately post-commit.
   */
  public async setCachedUserBySub(sub: string, user: UserIdentity, ttlSeconds = 60): Promise<void> {
    if (!this.client || !this.isConnected) return;

    try {
      const data = JSON.stringify(user);
      const pipeline = this.client.pipeline();
      pipeline.setex(`user:sub:${sub}`, ttlSeconds, data);
      pipeline.setex(`user:id:${user.id}`, ttlSeconds, data);
      await pipeline.exec();
      if (user.status === 'ACTIVE') {
        this.invalidationTombstones.delete(`sub:${sub}`);
        this.invalidationTombstones.delete(`id:${user.id}`);
      }
    } catch {
      // Ephemeral cache write failure: fail silently, DB remains authoritative
    }
  }

  /**
   * Retrieves cached user identity metadata if available and not marked with an invalidation tombstone.
   */
  public async getCachedUserBySub(sub: string): Promise<UserIdentity | null> {
    if (this.invalidationTombstones.has(`sub:${sub}`)) {
      return null; // Force DB check
    }

    if (!this.client || !this.isConnected) {
      this.metrics.misses++;
      return null;
    }

    try {
      const data = await this.client.get(`user:sub:${sub}`);
      if (!data) {
        this.metrics.misses++;
        return null;
      }
      this.metrics.hits++;
      return JSON.parse(data) as UserIdentity;
    } catch {
      this.metrics.misses++;
      return null;
    }
  }

  /**
   * Invalidate cached identity immediately upon status mutation.
   * If Redis eviction fails, emits failure metrics and records an in-memory tombstone
   * ensuring authorization falls back to PostgreSQL.
   */
  public async invalidateUser(userId: string, supabaseAuthId: string): Promise<boolean> {
    // Record in-memory tombstone as defense-in-depth
    this.invalidationTombstones.add(`sub:${supabaseAuthId}`);
    this.invalidationTombstones.add(`id:${userId}`);

    if (!this.client || !this.isConnected) {
      this.metrics.invalidationFailures++;
      return false;
    }

    try {
      await this.client.del(`user:sub:${supabaseAuthId}`, `user:id:${userId}`);
      return true;
    } catch (err) {
      this.metrics.invalidationFailures++;
      return false;
    }
  }

  /**
   * O(1) Redis-cached unread notification counter helpers (TTL = 3600s).
   */
  public async getUnreadNotificationCount(userId: string): Promise<number | null> {
    if (!this.client || !this.isConnected) return null;
    try {
      const raw = await this.client.get(`unread_notifications:${userId}`);
      if (raw === null) return null;
      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
    } catch {
      return null;
    }
  }

  public async setUnreadNotificationCount(
    userId: string,
    count: number,
    ttlSeconds = 3600,
  ): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      await this.client.setex(
        `unread_notifications:${userId}`,
        ttlSeconds,
        String(Math.max(0, Math.floor(count))),
      );
    } catch {
      // Ephemeral cache write failure
    }
  }

  public async incrementUnreadNotificationCount(
    userId: string,
    delta = 1,
    ttlSeconds = 3600,
  ): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      const key = `unread_notifications:${userId}`;
      const next = await this.client.incrby(key, Math.max(1, Math.floor(delta)));
      if (next >= 0) {
        await this.client.expire(key, ttlSeconds);
      }
    } catch {
      // Ephemeral cache write failure
    }
  }

  public async decrementUnreadNotificationCount(
    userId: string,
    delta = 1,
    ttlSeconds = 3600,
  ): Promise<void> {
    if (!this.client || !this.isConnected) return;
    try {
      const key = `unread_notifications:${userId}`;
      const raw = await this.client.get(key);
      if (raw === null) return;
      const cur = Number.parseInt(raw, 10);
      if (!Number.isFinite(cur)) return;
      const next = Math.max(0, cur - Math.max(1, Math.floor(delta)));
      await this.client.setex(key, ttlSeconds, String(next));
    } catch {
      // Ephemeral cache write failure
    }
  }

  /**
   * Batched signed media read-URL cache keyed by `media:url:{mediaId}:{variant}`.
   */
  public async mgetMediaReadUrls(
    entries: ReadonlyArray<{ mediaId: string; variant: 'thumb' | 'orig' }>,
  ): Promise<Map<string, string>> {
    const result = new Map<string, string>();
    if (!this.client || !this.isRedisConnected() || entries.length === 0) {
      return result;
    }

    try {
      const keys = entries.map((e) => `media:url:${e.mediaId}:${e.variant}`);
      const values = await this.client.mget(...keys);
      for (let i = 0; i < entries.length; i += 1) {
        const val = values[i];
        if (typeof val === 'string' && val.length > 0) {
          result.set(`${entries[i]!.mediaId}:${entries[i]!.variant}`, val);
        }
      }
    } catch {
      // Fail-open to presigner on Redis read error
    }
    return result;
  }

  public async setMediaReadUrls(
    entries: ReadonlyArray<{ mediaId: string; variant: 'thumb' | 'orig'; url: string }>,
    ttlSeconds: number,
  ): Promise<void> {
    const safeTtl = Math.floor(ttlSeconds);
    if (!this.client || !this.isRedisConnected() || entries.length === 0 || safeTtl <= 0) {
      return;
    }

    try {
      const pipeline = this.client.pipeline();
      for (const entry of entries) {
        pipeline.setex(`media:url:${entry.mediaId}:${entry.variant}`, safeTtl, entry.url);
      }
      await pipeline.exec();
    } catch {
      // Ephemeral cache write failure
    }
  }

  public async invalidateMediaUrls(mediaId: string): Promise<void> {
    if (!mediaId || !this.client || !this.isRedisConnected()) return;
    try {
      await this.client.del(`media:url:${mediaId}:thumb`, `media:url:${mediaId}:orig`);
    } catch {
      // Fail silently
    }
  }

  /**
   * O(1) version token for Discovery/Recommendations caches.
   * Bumping the version on avatar updates immediately invalidates all cached pages
   * without expensive Redis KEYS scans.
   */
  public async getDiscoveryCacheVersion(): Promise<string> {
    if (!this.client || !this.isRedisConnected()) return '1';
    try {
      const val = await this.client.get('discover:cache_version');
      return val || '1';
    } catch {
      return '1';
    }
  }

  public async invalidateDiscoveryCaches(): Promise<void> {
    if (!this.client || !this.isRedisConnected()) return;
    try {
      await this.client.incr('discover:cache_version');
    } catch {
      // Fail silently
    }
  }

  /**
   * Gracefully disconnect the Redis client so tests and shutdown hooks release sockets cleanly.
   */
  public async disconnect(): Promise<void> {
    try {
      if (this.client && this.client.status !== 'wait' && this.client.status !== 'end') {
        await this.client.quit();
      }
    } catch {
      this.client?.disconnect();
    } finally {
      this.isConnected = false;
    }
  }

  /**
   * Test helper to simulate Redis failure.
   */
  public simulateFailure(shouldFail: boolean): void {
    if (shouldFail) {
      this.isConnected = false;
    } else {
      this.isConnected = true;
    }
  }
}

export const redisCache = new RedisCacheService();
