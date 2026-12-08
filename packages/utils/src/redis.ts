export interface NormalizedRedisTarget {
  url: string;
  host: string;
  port: number;
  username?: string;
  password?: string;
  tls?: { servername: string };
}

/**
 * Extracts and normalizes a Redis connection URI, upgrading managed TLS hosts
 * (e.g. `*.upstash.io`) or explicit `--tls` CLI snippets to `rediss://` and
 * attaching SNI `tls.servername` for `ioredis` / BullMQ connections.
 */
export function normalizeRedisTarget(rawUrl: string): NormalizedRedisTarget {
  const trimmed = rawUrl.trim();
  const uriMatch = trimmed.match(/rediss?:\/\/[^\s'"]+/i);
  let candidate = uriMatch ? uriMatch[0] : trimmed;

  let parsed = new URL(candidate);
  const isUpstash = parsed.hostname.toLowerCase().endsWith('.upstash.io');
  const cliTlsFlag = /\s--tls(?:\s|$)/i.test(trimmed);

  if (parsed.protocol === 'redis:' && (isUpstash || cliTlsFlag)) {
    candidate = candidate.replace(/^redis:\/\//i, 'rediss://');
    parsed = new URL(candidate);
  }

  const useTls = parsed.protocol === 'rediss:' || isUpstash;
  const target: NormalizedRedisTarget = {
    url: candidate,
    host: parsed.hostname,
    port: parsed.port ? Number(parsed.port) : 6379,
  };

  if (parsed.username) {
    target.username = decodeURIComponent(parsed.username);
  }
  if (parsed.password) {
    target.password = decodeURIComponent(parsed.password);
  }
  if (useTls && parsed.hostname) {
    target.tls = { servername: parsed.hostname };
  }

  return target;
}
