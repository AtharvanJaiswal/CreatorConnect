import { describe, expect, it } from 'vitest';
import { normalizeRedisTarget } from './redis.js';

describe('normalizeRedisTarget', () => {
  it('keeps local plain redis:// URIs without TLS', () => {
    const target = normalizeRedisTarget('redis://:redis_local_password@localhost:6379/0');
    expect(target.url).toBe('redis://:redis_local_password@localhost:6379/0');
    expect(target.host).toBe('localhost');
    expect(target.port).toBe(6379);
    expect(target.password).toBe('redis_local_password');
    expect(target.tls).toBeUndefined();
  });

  it('upgrades plain redis:// Upstash URIs to rediss:// with SNI servername', () => {
    const target = normalizeRedisTarget(
      'redis://default:secret_token@mutual-gecko-161043.upstash.io:6379',
    );
    expect(target.url).toBe('rediss://default:secret_token@mutual-gecko-161043.upstash.io:6379');
    expect(target.host).toBe('mutual-gecko-161043.upstash.io');
    expect(target.port).toBe(6379);
    expect(target.username).toBe('default');
    expect(target.password).toBe('secret_token');
    expect(target.tls).toEqual({ servername: 'mutual-gecko-161043.upstash.io' });
  });

  it('extracts and upgrades redis-cli --tls -u snippets cleanly', () => {
    const target = normalizeRedisTarget(
      'redis-cli --tls -u redis://default:secret_token@mutual-gecko-161043.upstash.io:6379',
    );
    expect(target.url).toBe('rediss://default:secret_token@mutual-gecko-161043.upstash.io:6379');
    expect(target.tls).toEqual({ servername: 'mutual-gecko-161043.upstash.io' });
  });

  it('attaches SNI servername for explicit rediss:// URIs', () => {
    const target = normalizeRedisTarget('rediss://default:secret@cache.example.com:6380');
    expect(target.url).toBe('rediss://default:secret@cache.example.com:6380');
    expect(target.port).toBe(6380);
    expect(target.tls).toEqual({ servername: 'cache.example.com' });
  });
});
