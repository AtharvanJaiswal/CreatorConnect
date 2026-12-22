export interface RetryDelayOptions {
  baseDelayMs?: number | undefined;
  maxDelayMs?: number | undefined;
  jitterMs?: number | undefined;
  randomFn?: (() => number) | undefined;
}

export const TRANSIENT_GATEWAY_STATUSES = new Set([502, 503, 504]);

/**
 * Calculates bounded exponential backoff delay with jitter:
 * delay_n = min(baseDelayMs * 2^n + jitter, maxDelayMs)
 */
export function calculateBackoffDelayMs(attempt: number, options?: RetryDelayOptions): number {
  const d0 = Math.max(options?.baseDelayMs ?? 150, 10);
  const dMax = Math.max(options?.maxDelayMs ?? 3000, d0);
  const jitterMax = Math.max(options?.jitterMs ?? 100, 0);
  const random = options?.randomFn ?? Math.random;

  const normalizedAttempt = Math.max(0, Math.min(attempt, 10));
  const exponential = d0 * Math.pow(2, normalizedAttempt);
  const jitter = jitterMax > 0 ? Math.floor(random() * jitterMax) : 0;

  return Math.min(dMax, exponential + jitter);
}

/**
 * Parses HTTP Retry-After header into milliseconds delay.
 * Supports both integer seconds and HTTP-date strings with injectable clock.
 */
export function parseRetryAfterHeader(
  headerValue: string | null | undefined,
  nowFn: () => number = Date.now,
): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const sec = parseInt(trimmed, 10);
    return isNaN(sec) ? null : Math.max(0, sec * 1000);
  }
  const parsedDate = new Date(trimmed).getTime();
  if (!isNaN(parsedDate)) {
    return Math.max(0, parsedDate - nowFn());
  }
  return null;
}

export function isRetryableGetStatus(status: number): boolean {
  return TRANSIENT_GATEWAY_STATUSES.has(status);
}
