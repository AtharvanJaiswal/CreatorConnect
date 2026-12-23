import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const mockListConversations = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => '/profile/basic-info',
  useRouter: () => ({
    replace: vi.fn(),
    push: vi.fn(),
  }),
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      email: 'creator@example.com',
      firstName: 'Aarav',
      lastName: 'Sharma',
      roles: ['CREATOR'],
      avatarUrl: null,
    },
    accessToken: 'jwt-token',
    signOut: vi.fn(),
  }),
}));

vi.mock('../../lib/messaging-workflow-service', () => ({
  messagingWorkflowService: {
    listConversations: (...args: unknown[]) => mockListConversations(...args),
  },
}));

import { CreatorUserNavbar, shouldAutoFetchInboxBadge } from './CreatorUserNavbar';

describe('CreatorUserNavbar deferred inbox fetch', () => {
  it('auto-fetches inbox badge only on /messages* routes and skips non-message routes', () => {
    expect(shouldAutoFetchInboxBadge('/profile/basic-info')).toBe(false);
    expect(shouldAutoFetchInboxBadge('/home')).toBe(false);
    expect(shouldAutoFetchInboxBadge('/discover')).toBe(false);
    expect(shouldAutoFetchInboxBadge(null)).toBe(false);

    expect(shouldAutoFetchInboxBadge('/messages')).toBe(true);
    expect(shouldAutoFetchInboxBadge('/messages/conv-1')).toBe(true);
    expect(shouldAutoFetchInboxBadge('/messages/requests')).toBe(true);
  });

  it('renders navbar on /profile/basic-info without triggering inbox conversation fetch on SSR/mount setup', () => {
    const html = renderToStaticMarkup(<CreatorUserNavbar />);
    expect(html).toContain('Messages');
    expect(html).toContain('href="/messages"');
    expect(html).toContain('aria-label="Open navigation menu"');
    expect(html).toContain('cc-drawer');
    expect(html).toContain('aria-label="Close navigation menu"');
    expect(html).toContain('Log Out');
    expect(mockListConversations).not.toHaveBeenCalled();
  });
});
