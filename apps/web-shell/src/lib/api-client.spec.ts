import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { apiClient, ApiError } from './api-client';

describe('ApiClient', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    apiClient.clearMeCache();
    apiClient.clearTaxonomyCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it('builds relative URL and serializes query parameters correctly', async () => {
    let capturedUrl = '';
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      capturedUrl = url;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ success: true }),
      } as Response);
    });

    const result = await apiClient.get<{ success: boolean }>('/api/v1/test', {
      params: { page: 1, search: 'editor', empty: undefined, nil: null },
    });

    expect(capturedUrl).toContain('/api/v1/test?page=1&search=editor');
    expect(result).toEqual({ success: true });
  });

  it('injects Bearer token into Authorization header when provided', async () => {
    let capturedHeaders: Record<string, string> = {};
    globalThis.fetch = vi.fn().mockImplementation((_url: string, init: RequestInit) => {
      capturedHeaders = init.headers as Record<string, string>;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ ok: true }),
      } as Response);
    });

    await apiClient.post('/api/v1/secure', { action: 'test' }, { token: 'jwt-token-xyz' });

    expect(capturedHeaders['Authorization']).toBe('Bearer jwt-token-xyz');
    expect(capturedHeaders['Content-Type']).toBe('application/json');
  });

  it('parses RFC 7807 Problem Details on HTTP error responses', async () => {
    globalThis.fetch = vi.fn().mockImplementation(() => {
      return Promise.resolve({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () =>
          Promise.resolve({
            type: 'https://creatorconnect.in/errors/forbidden',
            title: 'Insufficient Permissions',
            status: 403,
            detail: 'You do not have users.suspend administrative capability.',
          }),
      } as Response);
    });

    try {
      await apiClient.post('/api/v1/admin/users/123/suspend', {});
      expect.fail('Should have failed');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(403);
      expect((err as ApiError).message).toBe(
        'You do not have users.suspend administrative capability.',
      );
    }
  });

  it('parses RFC 7807 application/problem+json error responses into ApiError.problem', async () => {
    globalThis.fetch = vi.fn().mockImplementation(() => {
      return Promise.resolve({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
        headers: new Headers({ 'content-type': 'application/problem+json; charset=utf-8' }),
        json: () =>
          Promise.resolve({
            type: 'https://api.creatorconnect.com/errors/forbidden',
            title: 'Forbidden',
            status: 403,
            detail: 'Missing required permission: audit.read',
            code: 'FORBIDDEN',
          }),
      } as Response);
    });

    try {
      await apiClient.get('/api/v1/admin/audit');
      expect.fail('Should have failed');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError);
      expect((err as ApiError).status).toBe(403);
      expect((err as ApiError).problem?.code).toBe('FORBIDDEN');
      expect((err as ApiError).message).toBe('Missing required permission: audit.read');
    }
  });

  it('handles 204 No Content without attempting JSON parsing', async () => {
    globalThis.fetch = vi.fn().mockImplementation(() => {
      return Promise.resolve({
        ok: true,
        status: 204,
        statusText: 'No Content',
        headers: new Headers(),
      } as Response);
    });

    const res = await apiClient.delete('/api/v1/admin/roles/role-1');
    expect(res).toBeNull();
  });

  it('uses relative same-origin URL in browser even when NEXT_PUBLIC_API_URL is set', async () => {
    const prevEnv = process.env.NEXT_PUBLIC_API_URL;
    const prevWin = (globalThis as { window?: unknown }).window;
    process.env.NEXT_PUBLIC_API_URL = 'http://localhost:3000';
    if (!prevWin) {
      (globalThis as { window?: unknown }).window = { __TEST_ACCESS_TOKEN__: 'tok' };
    }

    let capturedUrl = '';
    globalThis.fetch = vi.fn().mockImplementation((url: string) => {
      capturedUrl = url;
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ items: [] }),
      } as Response);
    });

    try {
      const { apiClient: freshClient } = await import('./api-client?browser-test=' + Date.now());
      await freshClient.get('/api/v1/admin/audit');
      expect(capturedUrl).toBe('/api/v1/admin/audit');
    } finally {
      process.env.NEXT_PUBLIC_API_URL = prevEnv;
      if (!prevWin) {
        delete (globalThis as { window?: unknown }).window;
      }
    }
  });

  it('retries idempotent GET requests up to 2 times on 502/503/504 and succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 502,
        statusText: 'Bad Gateway',
        headers: new Headers(),
        text: () => Promise.resolve('Bad Gateway'),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        statusText: 'Service Unavailable',
        headers: new Headers(),
        text: () => Promise.resolve('Service Unavailable'),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ recovered: true }),
      } as Response);
    globalThis.fetch = fetchMock;

    const result = await apiClient.get<{ recovered: boolean }>('/api/v1/health', {
      retryBaseDelayMs: 10,
      retryMaxDelayMs: 20,
      retryJitterMs: 0,
    });

    expect(result).toEqual({ recovered: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('does not retry permanent 4xx errors on GET or transient 503 on POST', async () => {
    for (const status of [400, 401, 403, 404, 409, 422]) {
      const fetchMock = vi.fn().mockResolvedValueOnce({
        ok: false,
        status,
        statusText: 'Error',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ title: 'Error', status, detail: `Status ${status}` }),
      } as Response);
      globalThis.fetch = fetchMock;

      await expect(
        apiClient.get('/api/v1/admin/users', { retryBaseDelayMs: 10, retryJitterMs: 0 }),
      ).rejects.toBeInstanceOf(ApiError);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }

    const postMock = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
      statusText: 'Service Unavailable',
      headers: new Headers(),
      text: () => Promise.resolve('Unavailable'),
    } as Response);
    globalThis.fetch = postMock;

    await expect(
      apiClient.post('/api/v1/admin/users', {}, { retryBaseDelayMs: 10, retryJitterMs: 0 }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it('deduplicates concurrent and short-lived /api/v1/users/me and /api/v1/profiles/me GET requests per token', async () => {
    let resolveUserFetch: ((res: Response) => void) | null = null;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith('/api/v1/users/me')) {
        return new Promise<Response>((resolve) => {
          resolveUserFetch = resolve;
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ creator: { id: 'cp-1' }, skills: [] }),
      } as Response);
    });
    globalThis.fetch = fetchMock;

    const p1 = apiClient.get<{ id: string }>('/api/v1/users/me', { token: 'tok-a' });
    const p2 = apiClient.get<{ id: string }>('/api/v1/users/me', { token: 'tok-a' });
    const p3 = apiClient.get<{ creator: { id: string } }>('/api/v1/profiles/me', {
      token: 'tok-a',
    });
    const p4 = apiClient.get<{ creator: { id: string } }>('/api/v1/profiles/me', {
      token: 'tok-a',
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    resolveUserFetch!({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ id: 'u-1' }),
    } as Response);

    const [r1, r2, r3, r4] = await Promise.all([p1, p2, p3, p4]);
    expect(r1).toEqual({ id: 'u-1' });
    expect(r2).toEqual({ id: 'u-1' });
    expect(r3).toEqual({ creator: { id: 'cp-1' }, skills: [] });
    expect(r4).toEqual({ creator: { id: 'cp-1' }, skills: [] });

    // Sequential follow-up within TTL hits short-lived cache cleanly
    const r5 = await apiClient.get<{ id: string }>('/api/v1/users/me', { token: 'tok-a' });
    expect(r5).toEqual({ id: 'u-1' });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Different token maintains strict isolation
    await apiClient.get('/api/v1/profiles/me', { token: 'tok-b' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('invalidates cached /me responses automatically after /users/me or /profiles mutations and primeMeCache works', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ id: 'u-1', firstName: 'Old' }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ id: 'u-1', firstName: 'New' }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ id: 'u-1', firstName: 'New' }),
      } as Response);
    globalThis.fetch = fetchMock;

    apiClient.primeMeCache('/api/v1/users/me', { id: 'u-1', firstName: 'Primed' }, 'tok-a');
    const primed = await apiClient.get<{ firstName: string }>('/api/v1/users/me', {
      token: 'tok-a',
    });
    expect(primed.firstName).toBe('Primed');
    expect(fetchMock).toHaveBeenCalledTimes(0);

    apiClient.clearMeCache();
    const initial = await apiClient.get<{ firstName: string }>('/api/v1/users/me', {
      token: 'tok-a',
    });
    expect(initial.firstName).toBe('Old');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await apiClient.patch('/api/v1/users/me', { firstName: 'New' }, { token: 'tok-a' });
    const afterPatch = await apiClient.get<{ firstName: string }>('/api/v1/users/me', {
      token: 'tok-a',
    });
    expect(afterPatch.firstName).toBe('New');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('deduplicates and caches /api/v1/profiles/creator/me and /completion for 120s until /profiles mutation', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T10:00:00.000Z'));

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ id: 'cp-1', tagline: 'Updated' }),
        } as Response);
      }
      if (url.endsWith('/api/v1/profiles/creator/completion')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ score: 85 }),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve({ id: 'cp-1', tagline: 'Initial' }),
      } as Response);
    });
    globalThis.fetch = fetchMock;

    const [c1, c2, comp1, comp2] = await Promise.all([
      apiClient.get('/api/v1/profiles/creator/me', { token: 'tok-a' }),
      apiClient.get('/api/v1/profiles/creator/me', { token: 'tok-a' }),
      apiClient.get('/api/v1/profiles/creator/completion', { token: 'tok-a' }),
      apiClient.get('/api/v1/profiles/creator/completion', { token: 'tok-a' }),
    ]);

    expect(c1).toEqual(c2);
    expect(comp1).toEqual(comp2);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Still cached at 90s (< 120s TTL)
    vi.advanceTimersByTime(90_000);
    await apiClient.get('/api/v1/profiles/creator/me', { token: 'tok-a' });
    await apiClient.get('/api/v1/profiles/creator/completion', { token: 'tok-a' });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Expires after 120s total
    vi.advanceTimersByTime(31_000);
    await apiClient.get('/api/v1/profiles/creator/me', { token: 'tok-a' });
    expect(fetchMock).toHaveBeenCalledTimes(3);

    // Mutation on /api/v1/profiles/creator invalidates immediately
    await apiClient.put('/api/v1/profiles/creator', { tagline: 'Updated' }, { token: 'tok-a' });
    await apiClient.get('/api/v1/profiles/creator/me', { token: 'tok-a' });
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('caches static taxonomy /categories and /skills for 10 minutes across tokens and survives /profiles mutations', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-23T10:00:00.000Z'));

    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve([]),
        } as Response);
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: () => Promise.resolve([{ id: url, name: 'Item' }]),
      } as Response);
    });
    globalThis.fetch = fetchMock;

    const [cats1, cats2, skills1, skills2] = await Promise.all([
      apiClient.get('/api/v1/discovery/categories'),
      apiClient.get('/api/v1/discovery/categories', { token: 'tok-a' }),
      apiClient.get('/api/v1/discovery/skills'),
      apiClient.get('/api/v1/discovery/skills', { token: 'tok-b' }),
    ]);

    expect(cats1).toEqual(cats2);
    expect(skills1).toEqual(skills2);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Profile save (clearMeCache) does NOT wipe 10-minute taxonomy cache
    await apiClient.put('/api/v1/profiles/skills', { skills: [] }, { token: 'tok-a' });
    vi.advanceTimersByTime(540_000); // 9 minutes
    await Promise.all([
      apiClient.get('/api/v1/discovery/categories', { token: 'tok-b' }),
      apiClient.get('/api/v1/discovery/skills', { token: 'tok-a' }),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(3); // 2 initial GETs + 1 PUT

    // Expires after 10 minutes total
    vi.advanceTimersByTime(61_000);
    await apiClient.get('/api/v1/discovery/categories');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('shares the exact same in-flight promise for /api/v1/users/me even when AuthProvider passes maxRetries: 0 and timeoutMs', async () => {
    let resolveMe: ((res: Response) => void) | null = null;
    const fetchMock = vi.fn().mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          resolveMe = resolve;
        }),
    );
    globalThis.fetch = fetchMock;

    const authProviderCall = apiClient.get<{ id: string }>('/api/v1/users/me', {
      token: 'tok-shared',
      timeoutMs: 12_000,
      maxRetries: 0,
    });
    const childPageCall = apiClient.get<{ id: string }>('/api/v1/users/me', {
      token: 'tok-shared',
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    resolveMe!({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: () => Promise.resolve({ id: 'u-shared' }),
    } as Response);

    const [a, b] = await Promise.all([authProviderCall, childPageCall]);
    expect(a).toEqual({ id: 'u-shared' });
    expect(b).toEqual({ id: 'u-shared' });
  });
});
