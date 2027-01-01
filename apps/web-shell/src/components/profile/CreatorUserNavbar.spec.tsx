import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const navMock = vi.hoisted(() => ({
  pathname: '/profile/basic-info',
  replace: vi.fn(),
  push: vi.fn(),
  roles: ['CREATOR'] as string[],
  listConversations: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  usePathname: () => navMock.pathname,
  useRouter: () => ({
    replace: navMock.replace,
    push: navMock.push,
  }),
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      email: 'creator@example.com',
      firstName: 'Aarav',
      lastName: 'Sharma',
      roles: navMock.roles,
      avatarUrl: null,
    },
    accessToken: 'jwt-token',
    signOut: vi.fn(),
  }),
}));

vi.mock('../../lib/messaging-workflow-service', () => ({
  messagingWorkflowService: {
    listConversations: (...args: unknown[]) => navMock.listConversations(...args),
  },
}));

vi.mock('../notifications/NotificationBellDropdown', () => ({
  NotificationBellDropdown: () => <div data-testid="notification-bell" />,
}));

import {
  CreatorUserNavbar,
  buildNavItemsForRole,
  getNavbarRoleCta,
  isNavItemActive,
  shouldAutoFetchInboxBadge,
} from './CreatorUserNavbar';
import { buildDiscoverSearchHref } from './NavbarSearchInput';

describe('CreatorUserNavbar redesigned single-line navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    navMock.pathname = '/profile/basic-info';
    navMock.roles = ['CREATOR'];
  });

  it('auto-fetches inbox badge only on /messages* routes and skips non-message routes', () => {
    expect(shouldAutoFetchInboxBadge('/profile/basic-info')).toBe(false);
    expect(shouldAutoFetchInboxBadge('/home')).toBe(false);
    expect(shouldAutoFetchInboxBadge('/discover')).toBe(false);
    expect(shouldAutoFetchInboxBadge(null)).toBe(false);

    expect(shouldAutoFetchInboxBadge('/messages')).toBe(true);
    expect(shouldAutoFetchInboxBadge('/messages/conv-1')).toBe(true);
    expect(shouldAutoFetchInboxBadge('/messages/requests')).toBe(true);
  });

  it('renders single-line Creator navbar with expected items, CTA, drawer, and zero inbox fetch on SSR', () => {
    navMock.pathname = '/home';
    const html = renderToStaticMarkup(<CreatorUserNavbar />);

    expect(html).toContain('CreatorPeep');
    expect(html).toContain('Creator');
    expect(html).toContain('Home');
    expect(html).toContain('Discover');
    expect(html).toContain('Collab');
    expect(html).toContain('Community');
    expect(html).toContain('Profile');
    expect(html).toContain('Plans');
    expect(html).toContain('href="/membership"');
    expect(html).toContain('href="/collabs/new"');
    expect(html).toContain('Post Collab');
    expect(html).toContain('Search creators, briefs...');
    expect(html).toContain('Messages');
    expect(html).toContain('href="/messages"');
    expect(html).toContain('aria-label="Open navigation menu"');
    expect(html).toContain('cc-drawer');
    expect(html).toContain('aria-label="Close navigation menu"');
    expect(html).toContain('Log Out');
    expect(navMock.listConversations).not.toHaveBeenCalled();
  });

  it('renders Brand navigation (Matchmaking + Post Brief) when user holds BRAND role', () => {
    navMock.roles = ['BRAND'];
    navMock.pathname = '/brand/home';

    const html = renderToStaticMarkup(<CreatorUserNavbar />);

    expect(html).toContain('Brand');
    expect(html).toContain('Matchmaking');
    expect(html).toContain('href="/matchmaking"');
    expect(html).toContain('Post Brief');
    expect(html).toContain('href="/brand/briefs/new"');
  });

  it('builds encoded /discover search URLs and computes active / role helpers cleanly', () => {
    expect(buildDiscoverSearchHref('tech creators')).toBe('/discover?q=tech%20creators');
    expect(buildDiscoverSearchHref('  ')).toBe('/discover');

    expect(getNavbarRoleCta(false)).toEqual({ label: 'Post Collab', href: '/collabs/new' });
    expect(getNavbarRoleCta(true)).toEqual({ label: 'Post Brief', href: '/brand/briefs/new' });

    const creatorNav = buildNavItemsForRole(false);
    expect(creatorNav.find((item) => item.id === 'home')?.href).toBe('/home');
    expect(creatorNav.find((item) => item.id === 'plans')?.href).toBe('/membership');

    const brandNav = buildNavItemsForRole(true);
    expect(brandNav.find((item) => item.id === 'home')?.href).toBe('/brand/home');
    expect(brandNav.find((item) => item.id === 'plans')?.href).toBe('/matchmaking');

    expect(
      isNavItemActive('/discover/collabs', {
        href: '/collabs',
        matchPrefixes: ['/collabs', '/discover/collabs'],
      }),
    ).toBe(true);
    expect(
      isNavItemActive('/settings', {
        href: '/discover',
        matchPrefixes: ['/discover'],
      }),
    ).toBe(false);
  });
});
