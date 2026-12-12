import { computeBoundedBackoffDelayMs } from '@creatorconnect/utils';
import { AppError } from '../../errors/app-error.js';

export interface ResilientFetchOptions {
  timeoutMs?: number;
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  fetchFn?: typeof fetch;
  sleepFn?: (ms: number) => Promise<void>;
}

const DEFAULT_TIMEOUT_MS = 8_000;
const DEFAULT_MAX_ATTEMPTS = 3;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

/**
 * Executes an HTTP request with an 8s per-attempt timeout and bounded exponential backoff + jitter
 * on transient 429/5xx or network errors. Never logs or embeds sensitive query strings/tokens in errors.
 */
export async function fetchJsonWithBackoff<T = Record<string, unknown>>(
  url: string,
  init: RequestInit = {},
  options: ResilientFetchOptions = {},
): Promise<{ status: number; data: T }> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxAttempts = Math.max(1, options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS);
  const fetchImpl = options.fetchFn ?? fetch;
  const sleepImpl = options.sleepFn ?? defaultSleep;

  let lastError: unknown = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: controller.signal,
      });

      clearTimeout(timer);

      const rawText = await response.text();
      let parsed: unknown = {};
      if (rawText) {
        try {
          parsed = JSON.parse(rawText);
        } catch {
          parsed = { rawText: rawText.slice(0, 500) };
        }
      }

      if (response.ok) {
        return { status: response.status, data: parsed as T };
      }

      if (isRetryableStatus(response.status) && attempt < maxAttempts) {
        const delayMs = computeBoundedBackoffDelayMs(attempt, {
          baseDelayMs: options.baseDelayMs ?? 250,
          maxDelayMs: options.maxDelayMs ?? 4_000,
        });
        await sleepImpl(delayMs);
        continue;
      }

      throw new AppError(
        502,
        'SOCIAL_PROVIDER_HTTP_ERROR',
        'Social Provider Request Failed',
        `External social platform API returned HTTP ${response.status}.`,
      );
    } catch (error) {
      clearTimeout(timer);
      lastError = error;

      if (error instanceof AppError) {
        throw error;
      }

      if (attempt < maxAttempts) {
        const delayMs = computeBoundedBackoffDelayMs(attempt, {
          baseDelayMs: options.baseDelayMs ?? 250,
          maxDelayMs: options.maxDelayMs ?? 4_000,
        });
        await sleepImpl(delayMs);
        continue;
      }
    }
  }

  const reason = lastError instanceof Error ? lastError.name : 'UnknownError';
  throw new AppError(
    504,
    'SOCIAL_PROVIDER_UNAVAILABLE',
    'Social Provider Timeout Or Error',
    `Unable to complete request to external social platform (${reason}). Please retry or submit verification proof.`,
  );
}

/**
 * Fetches public HTML/text with bounded timeout and backoff without throwing on blocked 403/429 responses.
 */
export async function fetchTextBestEffort(
  url: string,
  options: ResilientFetchOptions = {},
): Promise<{ ok: boolean; status: number; text: string }> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxAttempts = Math.max(1, options.maxAttempts ?? 2);
  const fetchImpl = options.fetchFn ?? fetch;
  const sleepImpl = options.sleepFn ?? defaultSleep;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: {
          'User-Agent': 'CreatorConnectVerifier/1.0 (+https://creatorconnect.in)',
          Accept: 'text/html,application/xhtml+xml,application/json;q=0.9',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await response.text();
      if (isRetryableStatus(response.status) && attempt < maxAttempts) {
        await sleepImpl(
          computeBoundedBackoffDelayMs(attempt, {
            baseDelayMs: options.baseDelayMs ?? 200,
            maxDelayMs: options.maxDelayMs ?? 2_000,
          }),
        );
        continue;
      }
      return { ok: response.ok, status: response.status, text };
    } catch {
      clearTimeout(timer);
      if (attempt < maxAttempts) {
        await sleepImpl(
          computeBoundedBackoffDelayMs(attempt, {
            baseDelayMs: options.baseDelayMs ?? 200,
            maxDelayMs: options.maxDelayMs ?? 2_000,
          }),
        );
      }
    }
  }

  return { ok: false, status: 0, text: '' };
}
