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
  NAV_ITEMS_CONFIG,
  buildNavItemsForRole,
  isNavItemActive,
  shouldAutoFetchInboxBadge,
} from './CreatorUserNavbar';
import { NavbarSearchInput, buildDiscoverSearchHref } from './NavbarSearchInput';
import { NavbarUserMenu } from './NavbarUserMenu';

describe('CreatorUserNavbar 3-column centered CreatorPeep navigation', () => {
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

  it('renders 5-item center nav without Plans and keeps Settings/Log Out out of top-level <header>', () => {
    navMock.pathname = '/home';
    const html = renderToStaticMarkup(<CreatorUserNavbar />);
    const headerHtml = html.slice(0, html.indexOf('</header>') + '</header>'.length);

    expect(NAV_ITEMS_CONFIG.map((item) => item.label)).toEqual([
      'Home',
      'Discover',
      'Collab',
      'Community',
      'Profile',
    ]);
    expect(headerHtml).toContain('CreatorPeep');
    expect(headerHtml).toContain('cc-logo-mark');
    expect(headerHtml).toContain('cc-logo-eye');
    expect(headerHtml).toContain('Creator');
    expect(headerHtml).toContain('Home');
    expect(headerHtml).toContain('Discover');
    expect(headerHtml).toContain('Collab');
    expect(headerHtml).toContain('cc-collab-pill');
    expect(headerHtml).toContain('cc-collab-dot');
    expect(headerHtml).toContain('Community');
    expect(headerHtml).toContain('Profile');
    expect(headerHtml).not.toContain('Plans');
    expect(headerHtml).not.toContain('Post Collab');
    expect(headerHtml).not.toContain('Post Brief');
    expect(headerHtml).not.toContain('aria-label="Settings"');
    expect(headerHtml).not.toContain('Log Out');
    expect(headerHtml).toContain('aria-label="Search creators and briefs"');
    expect(headerHtml).toContain('href="/messages"');
    expect(headerHtml).toContain('aria-label="Open profile menu"');
    expect(navMock.listConversations).not.toHaveBeenCalled();
  });

  it('moves Plans & Billing, Settings, and Log Out into the profile dropdown menu', () => {
    const html = renderToStaticMarkup(
      <NavbarUserMenu
        pathname="/home"
        onLogout={vi.fn()}
        initialOpen={true}
        userSummary={{
          displayName: 'Nikhil kumar',
          initial: 'N',
          handle: '@nikhilabc860',
          avatarUrl: null,
        }}
      />,
    );

    expect(html).toContain('role="menu"');
    expect(html).toContain('View Profile');
    expect(html).toContain('href="/profile/setup"');
    expect(html).toContain('Plans &amp; Billing');
    expect(html).toContain('href="/membership"');
    expect(html).toContain('Settings');
    expect(html).toContain('href="/settings"');
    expect(html).toContain('Log Out');
    expect(html).toContain('text-[#B42318]');
  });

  it('renders Brand Home href and role badge cleanly when user holds BRAND role', () => {
    navMock.roles = ['BRAND'];
    navMock.pathname = '/brand/home';

    const html = renderToStaticMarkup(<CreatorUserNavbar />);

    expect(html).toContain('Brand');
    expect(html).toContain('href="/brand/home"');
    expect(html).not.toContain('Post Brief');
  });

  it('renders expanding Search Popover with hint chips and submits encoded /discover?q=... URLs', () => {
    expect(buildDiscoverSearchHref('tech creators')).toBe('/discover?q=tech%20creators');
    expect(buildDiscoverSearchHref('  ')).toBe('/discover');

    const popoverHtml = renderToStaticMarkup(<NavbarSearchInput initialOpen={true} />);
    expect(popoverHtml).toContain('id="cc-navbar-search-popover"');
    expect(popoverHtml).toContain('Search creators, briefs, brands...');
    expect(popoverHtml).toContain('Skincare Reels');
    expect(popoverHtml).toContain('Delhi NCR');
    expect(popoverHtml).toContain('VelvetBloom');
    expect(popoverHtml).toContain('Editors');

    const creatorNav = buildNavItemsForRole(false);
    expect(creatorNav).toHaveLength(5);
    expect(creatorNav.find((item) => item.id === 'home')?.href).toBe('/home');

    const brandNav = buildNavItemsForRole(true);
    expect(brandNav).toHaveLength(5);
    expect(brandNav.find((item) => item.id === 'home')?.href).toBe('/brand/home');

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
