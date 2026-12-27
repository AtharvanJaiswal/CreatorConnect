import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UserResponse } from '@creatorconnect/contracts';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement('a', { href, ...rest }, children),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
  }),
  usePathname: () => '/home',
}));

vi.mock('../../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'user-creator-1',
      email: 'creator@example.com',
      firstName: 'Aarav',
      lastName: 'Sharma',
      roles: ['CREATOR'],
      status: 'ACTIVE',
    },
    accessToken: 'jwt-token',
    isLoading: false,
  }),
}));

import { apiClient } from '../../../lib/api-client';
import { dashboardService } from '../../../lib/dashboard-service';
import CreatorHomePage from './page';

describe('CreatorHomePage progressive rendering & /me dedupe', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    apiClient.clearMeCache();
    globalThis.fetch = originalFetch;
  });

  it('renders independent card skeletons immediately without a monolithic blocking loader', () => {
    const html = renderToStaticMarkup(<CreatorHomePage />);

    expect(html).not.toContain('Loading live creator workspace');
    expect(html).toContain('aria-label="Loading earnings summary"');
    expect(html).toContain('aria-label="Loading reputation summary"');
    expect(html).toContain('aria-label="Loading active deliverables"');
    expect(html).toContain('aria-label="Loading matching briefs"');
    expect(html).toContain('aria-label="Loading recommended profiles"');
    expect(html).toContain('Profile Strength');
  });

  it('does not fetch /api/v1/users/me again when preloaded user from useAuth() is passed', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes('/api/v1/profiles/me')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ creator: null, skills: [] }),
        } as Response);
      }
      if (url.includes('/api/v1/social-verifications')) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: () => Promise.resolve({ accounts: [] }),
        } as Response);
      }
      return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
    });
    globalThis.fetch = fetchMock;

    const preloadedUser = {
      id: 'user-creator-1',
      email: 'creator@example.com',
      firstName: 'Aarav',
      lastName: 'Sharma',
      roles: ['CREATOR'],
      status: 'ACTIVE',
    } as unknown as UserResponse;

    const pct = await dashboardService.getCreatorCompletionPercentage('tok-home', preloadedUser);
    expect(typeof pct).toBe('number');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/api/v1/users/me'))).toBe(false);
  });
});
