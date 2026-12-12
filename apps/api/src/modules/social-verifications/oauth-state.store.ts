import type { Redis } from 'ioredis';
import { redisCache } from '../../services/redis-cache.js';
import { RateLimiterDegradedError } from '../../errors/app-error.js';
import type { OAuthStatePayload, OAuthStateStore } from './social-verification.types.js';

const STATE_KEY_PREFIX = 'social:oauth:state:';
const DEFAULT_OAUTH_STATE_TTL_SECONDS = 600;

export class RedisOAuthStateStore implements OAuthStateStore {
  constructor(private readonly getRedisClient: () => Redis | null = () => redisCache.getClient()) {}

  private resolveConnectedClient(): Redis {
    const client = this.getRedisClient();
    const isReady =
      client &&
      (client.status === 'ready' || client.status === 'connect' || redisCache.isRedisConnected());
    if (!client || !isReady) {
      throw new RateLimiterDegradedError(
        'OAuth state verification requires Redis and cannot proceed while cache store is unavailable.',
      );
    }
    return client;
  }

  public async save(
    state: string,
    payload: OAuthStatePayload,
    ttlSeconds = DEFAULT_OAUTH_STATE_TTL_SECONDS,
  ): Promise<void> {
    const client = this.resolveConnectedClient();
    await client.setex(`${STATE_KEY_PREFIX}${state}`, ttlSeconds, JSON.stringify(payload));
  }

  public async consume(state: string): Promise<OAuthStatePayload | null> {
    const client = this.resolveConnectedClient();
    const key = `${STATE_KEY_PREFIX}${state}`;

    let raw: string | null = null;
    if (typeof (client as any).getdel === 'function') {
      raw = await (client as any).getdel(key);
    } else {
      const tx = client.multi();
      tx.get(key);
      tx.del(key);
      const results = await tx.exec();
      raw = (results?.[0]?.[1] as string | null) ?? null;
    }

    if (!raw) return null;
    try {
      return JSON.parse(raw) as OAuthStatePayload;
    } catch {
      return null;
    }
  }
}
