import { calculateBackoffDelayMs, isRetryableGetStatus } from './retry';

/**
 * CreatorConnect — Universal Typed API Client
 * Built for Admin Web Console & Public Platform
 * Features: RFC 7807 Problem Details parsing, Bearer Token injection, Parameter serialization,
 * and bounded GET retry with exponential backoff + jitter on 502/503/504.
 */

export interface ProblemDetails {
  type?: string | undefined;
  title: string;
  status: number;
  detail?: string | undefined;
  instance?: string | undefined;
  errors?: Record<string, string[]> | undefined;
  code?: string | undefined;
  [key: string]: unknown;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly problem: ProblemDetails | undefined;
  public readonly url: string;
  public readonly method: string;

  constructor(
    message: string,
    status: number,
    url: string,
    method: string,
    problem?: ProblemDetails | undefined,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.url = url;
    this.method = method;
    this.problem = problem;
  }
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  token?: string | null | undefined;
  params?: Record<string, string | number | boolean | undefined | null> | undefined;
  timeoutMs?: number | undefined;
  maxRetries?: number | undefined;
  retryBaseDelayMs?: number | undefined;
  retryMaxDelayMs?: number | undefined;
  retryJitterMs?: number | undefined;
}

const DEFAULT_GET_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 500;
const DEFAULT_RETRY_MAX_DELAY_MS = 4000;
const DEFAULT_RETRY_JITTER_MS = 250;
const ME_RESPONSE_CACHE_TTL_MS = 120_000;
const TAXONOMY_CACHE_TTL_MS = 600_000;
const DEDUPLICATED_ME_PATHS = new Set([
  '/api/v1/users/me',
  '/api/v1/profiles/me',
  '/api/v1/profiles/creator/me',
  '/api/v1/profiles/creator/completion',
]);
const TAXONOMY_PATHS = new Set([
  '/api/v1/discovery/categories',
  '/api/v1/discovery/skills',
  '/api/v1/categories',
  '/api/v1/skills',
]);

function extractApiPathname(pathOrUrl: string): string {
  try {
    if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
      return new URL(pathOrUrl).pathname;
    }
  } catch {
    // Fallback to string split below
  }
  return pathOrUrl.split('?')[0]?.split('#')[0] ?? pathOrUrl;
}

function shouldInvalidateMeCachesOnMutation(pathname: string): boolean {
  return pathname.startsWith('/api/v1/users/me') || pathname.startsWith('/api/v1/profiles');
}

function sleepWithAbort(ms: number, signal?: AbortSignal | null): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

const ENTITLEMENT_GATE_CODES = new Set([
  'ENTITLEMENT_REQUIRED',
  'FEATURE_LOCKED',
  'QUOTA_EXCEEDED',
]);

export interface EntitlementGatePayload {
  code: 'ENTITLEMENT_REQUIRED' | 'FEATURE_LOCKED' | 'QUOTA_EXCEEDED';
  featureKey?: string | undefined;
  usedCount?: number | undefined;
  limitValue?: number | boolean | string | undefined;
  resetAt?: string | undefined;
  upgradePlanCodes?: string[] | undefined;
  upgradePrompt?: string | undefined;
  detail?: string | undefined;
}

export type EntitlementGateListener = (payload: EntitlementGatePayload) => void;

class ApiClient {
  private baseUrl: string;
  private tokenGetter: (() => string | null) | null = null;
  private entitlementListeners = new Set<EntitlementGateListener>();
  private inflightMeRequests = new Map<string, Promise<unknown>>();
  private meResponseCache = new Map<string, { value: unknown; expiresAt: number }>();
  private meCacheEpoch = 0;
  private inflightTaxonomyRequests = new Map<string, Promise<unknown>>();
  private taxonomyResponseCache = new Map<string, { value: unknown; expiresAt: number }>();

  constructor(baseUrl?: string) {
    if (baseUrl !== undefined) {
      this.baseUrl = baseUrl;
    } else if (typeof window !== 'undefined') {
      // In browser contexts, use relative same-origin paths so Next.js rewrites
      // proxy /api/* cleanly without violating CSP connect-src 'self'.
      this.baseUrl = '';
    } else {
      this.baseUrl =
        typeof process !== 'undefined'
          ? process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || ''
          : '';
    }
  }

  public setTokenGetter(getter: () => string | null): void {
    this.tokenGetter = getter;
  }

  public onEntitlementBlocked(listener: EntitlementGateListener): () => void {
    this.entitlementListeners.add(listener);
    return () => {
      this.entitlementListeners.delete(listener);
    };
  }

  private emitEntitlementBlocked(problem: ProblemDetails | undefined): void {
    const nestedError =
      problem && typeof problem === 'object' && 'error' in problem
        ? (problem as { error?: Record<string, unknown> }).error
        : undefined;
    const rawCode = String(nestedError?.code ?? problem?.code ?? '');
    if (!ENTITLEMENT_GATE_CODES.has(rawCode)) return;

    const payload: EntitlementGatePayload = {
      code: rawCode as EntitlementGatePayload['code'],
      featureKey:
        typeof (nestedError?.featureKey ?? problem?.featureKey) === 'string'
          ? String(nestedError?.featureKey ?? problem?.featureKey)
          : undefined,
      usedCount:
        typeof (nestedError?.usedCount ?? problem?.usedCount ?? problem?.currentUsage) === 'number'
          ? Number(nestedError?.usedCount ?? problem?.usedCount ?? problem?.currentUsage)
          : undefined,
      limitValue: (nestedError?.limitValue ?? problem?.limitValue ?? problem?.limit) as
        number | boolean | string | undefined,
      resetAt:
        typeof (nestedError?.resetAt ?? problem?.resetAt) === 'string'
          ? String(nestedError?.resetAt ?? problem?.resetAt)
          : undefined,
      upgradePlanCodes: Array.isArray(nestedError?.upgradePlanCodes ?? problem?.upgradePlanCodes)
        ? ((nestedError?.upgradePlanCodes ?? problem?.upgradePlanCodes) as string[])
        : undefined,
      upgradePrompt:
        typeof (nestedError?.upgradePrompt ?? problem?.upgradePrompt) === 'string'
          ? String(nestedError?.upgradePrompt ?? problem?.upgradePrompt)
          : undefined,
      detail: problem?.detail,
    };

    for (const listener of this.entitlementListeners) {
      listener(payload);
    }
  }

  public clearMeCache(): void {
    this.meCacheEpoch += 1;
    this.meResponseCache.clear();
    this.inflightMeRequests.clear();
  }

  public clearTaxonomyCache(): void {
    this.taxonomyResponseCache.clear();
    this.inflightTaxonomyRequests.clear();
  }

  public primeMeCache<T>(path: string, value: T, explicitToken?: string | null): void {
    const pathname = extractApiPathname(path);
    if (!DEDUPLICATED_ME_PATHS.has(pathname)) {
      return;
    }
    const url = this.buildUrl(path);
    const token = this.resolveToken(explicitToken);
    const cacheKey = `${token ?? 'anon'}::${url}`;
    this.meResponseCache.set(cacheKey, {
      value,
      expiresAt: Date.now() + ME_RESPONSE_CACHE_TTL_MS,
    });
  }

  private resolveToken(explicitToken?: string | null): string | null {
    if (explicitToken !== undefined) {
      return explicitToken;
    }
    if (this.tokenGetter) {
      return this.tokenGetter();
    }
    if (typeof window !== 'undefined') {
      const testToken =
        (window as { __TEST_ACCESS_TOKEN__?: string }).__TEST_ACCESS_TOKEN__ ||
        (typeof localStorage !== 'undefined'
          ? localStorage.getItem('creatorconnect_test_access_token')
          : null);
      if (testToken) return testToken;
    }
    return null;
  }

  private buildUrl(
    path: string,
    params?: Record<string, string | number | boolean | undefined | null>,
  ): string {
    const isAbsolute = path.startsWith('http://') || path.startsWith('https://');
    let fullUrl = isAbsolute ? path : `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

    if (params) {
      const searchParams = new URLSearchParams();
      for (const [key, val] of Object.entries(params)) {
        if (val !== undefined && val !== null && val !== '') {
          searchParams.append(key, String(val));
        }
      }
      const queryString = searchParams.toString();
      if (queryString) {
        fullUrl += (fullUrl.includes('?') ? '&' : '?') + queryString;
      }
    }

    return fullUrl;
  }

  public async request<T = unknown>(
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    body?: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    const {
      token: explicitToken,
      params,
      timeoutMs = 30000,
      maxRetries = DEFAULT_GET_MAX_RETRIES,
      retryBaseDelayMs = DEFAULT_RETRY_BASE_DELAY_MS,
      retryMaxDelayMs = DEFAULT_RETRY_MAX_DELAY_MS,
      retryJitterMs = DEFAULT_RETRY_JITTER_MS,
      headers: customHeaders,
      signal: callerSignal,
      ...customInit
    } = options;
    const url = this.buildUrl(path, params);
    const pathname = extractApiPathname(path);
    const token = this.resolveToken(explicitToken);

    if (method !== 'GET' && shouldInvalidateMeCachesOnMutation(pathname)) {
      this.clearMeCache();
    }

    const isDeduplicatedMeGet = method === 'GET' && DEDUPLICATED_ME_PATHS.has(pathname);
    const isTaxonomyGet = method === 'GET' && TAXONOMY_PATHS.has(pathname);
    const isSharedCachedGet = isDeduplicatedMeGet || isTaxonomyGet;
    const responseCache = isTaxonomyGet ? this.taxonomyResponseCache : this.meResponseCache;
    const inflightMap = isTaxonomyGet ? this.inflightTaxonomyRequests : this.inflightMeRequests;
    const cacheTtlMs = isTaxonomyGet ? TAXONOMY_CACHE_TTL_MS : ME_RESPONSE_CACHE_TTL_MS;
    const cacheKey = isTaxonomyGet
      ? url
      : isDeduplicatedMeGet
        ? `${token ?? 'anon'}::${url}`
        : null;

    if (cacheKey) {
      const cached = responseCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.value as T;
      }
      if (cached) {
        responseCache.delete(cacheKey);
      }

      const inflight = inflightMap.get(cacheKey);
      if (inflight) {
        return inflight as Promise<T>;
      }
    }

    const executeRequest = async (): Promise<T> => {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        ...((customHeaders as Record<string, string>) || {}),
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      if (body !== undefined && !(body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
      }

      const canRetry = method === 'GET';
      const maxAttempts = canRetry ? Math.max(0, maxRetries) + 1 : 1;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        const onCallerAbort = () => controller.abort();
        // Do not tie a shared deduplicated GET network fetch to an individual mount's AbortSignal
        const activeCallerSignal = isSharedCachedGet ? undefined : callerSignal;
        if (activeCallerSignal) {
          if (activeCallerSignal.aborted) {
            clearTimeout(timeoutId);
            throw new DOMException('Aborted', 'AbortError');
          }
          activeCallerSignal.addEventListener('abort', onCallerAbort, { once: true });
        }

        const fetchInit: RequestInit = {
          method,
          headers,
          signal: controller.signal,
          ...customInit,
        };

        if (body !== undefined) {
          fetchInit.body = body instanceof FormData ? body : JSON.stringify(body);
        }

        try {
          const response = await fetch(url, fetchInit);

          if (!response.ok) {
            if (canRetry && isRetryableGetStatus(response.status) && attempt < maxAttempts - 1) {
              clearTimeout(timeoutId);
              activeCallerSignal?.removeEventListener('abort', onCallerAbort);
              const delayMs = calculateBackoffDelayMs(attempt, {
                baseDelayMs: retryBaseDelayMs,
                maxDelayMs: retryMaxDelayMs,
                jitterMs: retryJitterMs,
              });
              await sleepWithAbort(delayMs, activeCallerSignal);
              continue;
            }

            let problem: ProblemDetails | undefined;
            let errorMessage = `HTTP ${response.status} ${response.statusText}`;

            try {
              const contentType = response.headers.get('content-type');
              if (
                contentType &&
                (contentType.includes('application/json') ||
                  contentType.includes('application/problem+json'))
              ) {
                problem = await response.json();
                errorMessage = problem?.detail || problem?.title || errorMessage;
              } else {
                const text = await response.text();
                if (text) errorMessage = text;
              }
            } catch {
              // Failed to parse response body as JSON
            }

            if (response.status === 403) {
              this.emitEntitlementBlocked(problem);
            }

            throw new ApiError(errorMessage, response.status, url, method, problem);
          }

          if (response.status === 204) {
            return null as unknown as T;
          }

          const contentType = response.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            return (await response.json()) as T;
          }

          return (await response.text()) as unknown as T;
        } finally {
          clearTimeout(timeoutId);
          activeCallerSignal?.removeEventListener('abort', onCallerAbort);
        }
      }

      throw new ApiError('Request exhausted retry budget', 503, url, method);
    };

    if (!cacheKey) {
      return executeRequest();
    }

    const startEpoch = this.meCacheEpoch;
    const sharedPromise = executeRequest()
      .then((result) => {
        if (isTaxonomyGet || this.meCacheEpoch === startEpoch) {
          responseCache.set(cacheKey, {
            value: result,
            expiresAt: Date.now() + cacheTtlMs,
          });
        }
        return result;
      })
      .finally(() => {
        if (inflightMap.get(cacheKey) === sharedPromise) {
          inflightMap.delete(cacheKey);
        }
      });

    inflightMap.set(cacheKey, sharedPromise);
    return sharedPromise;
  }

  public get<T = unknown>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'GET', undefined, options);
  }

  public post<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'POST', body, options);
  }

  public put<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'PUT', body, options);
  }

  public patch<T = unknown>(path: string, body?: unknown, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'PATCH', body, options);
  }

  public delete<T = unknown>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, 'DELETE', undefined, options);
  }
}

export const apiClient = new ApiClient();
