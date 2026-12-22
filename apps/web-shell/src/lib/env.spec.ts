import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateApiProxyConfig, validateWebShellEnv } from './env';
import { calculateBackoffDelayMs } from './retry';

describe('Web Shell Environment & Retry Validation', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('rejects missing or localhost API_URL when hosted validation is enabled', () => {
    delete process.env.API_URL;
    delete process.env.NEXT_PUBLIC_API_URL;
    expect(() => validateApiProxyConfig({ requireNonLocal: true })).toThrow(
      /API_URL or NEXT_PUBLIC_API_URL must be configured/i,
    );

    process.env.API_URL = 'http://localhost:3000';
    expect(() => validateApiProxyConfig({ requireNonLocal: true })).toThrow(
      /localhost API fallbacks are prohibited/i,
    );
  });

  it('accepts AWS ALB API_URL and Supabase config in strict validation', () => {
    process.env.API_URL = 'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://jlmbsosbmhyafjlqvbgl.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_test_key';

    const validated = validateWebShellEnv({ requireNonLocal: true });
    expect(validated.api.apiBaseUrl).toBe(
      'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com',
    );
    expect(validated.supabase.supabaseUrl).toBe('https://jlmbsosbmhyafjlqvbgl.supabase.co');
  });

  it('bounds exponential backoff delay with min(500 * 2^n + jitter, 4000)', () => {
    expect(
      calculateBackoffDelayMs(0, {
        baseDelayMs: 500,
        maxDelayMs: 4000,
        jitterMs: 250,
        randomFn: () => 0.4,
      }),
    ).toBe(600);

    expect(
      calculateBackoffDelayMs(4, {
        baseDelayMs: 500,
        maxDelayMs: 4000,
        jitterMs: 250,
        randomFn: () => 0.9,
      }),
    ).toBe(4000);
  });
});
