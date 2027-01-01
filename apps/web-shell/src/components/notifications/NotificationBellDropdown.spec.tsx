import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { NotificationItem } from '@creatorconnect/contracts';

vi.mock('next/navigation', () => ({
  usePathname: () => '/home',
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({ user: { id: 'u1' }, accessToken: 'tok-1' }),
}));

vi.mock('../../hooks/useFirebaseNotifications', () => ({
  useFirebaseNotifications: () => ({
    isConfigured: false,
    permission: 'default',
    registering: false,
    foregroundToast: null,
    dismissToast: vi.fn(),
    enableBrowserPush: vi.fn(),
  }),
}));

import {
  getPrivacySafeNotificationCopy,
  isSafeInternalPath,
  resolveNotificationDeepLink,
} from '../discovery/NotificationRow';
import {
  applyIncomingNotificationToBellState,
  filterBellNotifications,
  NotificationBellDropdown,
  shouldIncludeInNotificationBell,
} from './NotificationBellDropdown';

function makeNotification(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: 'n-1',
    userId: 'u1',
    type: 'FOLLOW',
    title: 'New follower',
    body: 'Someone followed you',
    data: {},
    readAt: null,
    createdAt: '2027-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('NotificationBellDropdown filtering, deduplication, and deep link fallback', () => {
  it('filters out CHAT_MESSAGE notifications from bell state', () => {
    const chatNotif = makeNotification({ id: 'n-chat', type: 'CHAT_MESSAGE' });
    const appNotif = makeNotification({ id: 'n-app', type: 'APPLICATION_ACCEPTED' });

    expect(shouldIncludeInNotificationBell(chatNotif)).toBe(false);
    expect(shouldIncludeInNotificationBell(appNotif)).toBe(true);
    expect(filterBellNotifications([chatNotif, appNotif]).map((n) => n.id)).toEqual(['n-app']);
  });

  it('does not double-increment unreadCount on duplicate notification:new or CHAT_MESSAGE', () => {
    const knownIds = new Set<string>();
    const first = makeNotification({ id: 'n-10', type: 'APPLICATION_SUBMITTED' });

    const s1 = applyIncomingNotificationToBellState([], 2, first, knownIds);
    expect(s1.unreadCount).toBe(3);
    expect(s1.items.map((n) => n.id)).toEqual(['n-10']);

    // Duplicate delivery of same notification id must NOT increment unreadCount again
    const s2 = applyIncomingNotificationToBellState(s1.items, s1.unreadCount, first, knownIds);
    expect(s2.unreadCount).toBe(3);

    // CHAT_MESSAGE event must not change bell items or unreadCount
    const chat = makeNotification({ id: 'n-chat', type: 'CHAT_MESSAGE' });
    const s3 = applyIncomingNotificationToBellState(s2.items, s2.unreadCount, chat, knownIds);
    expect(s3.unreadCount).toBe(3);
    expect(s3.items.map((n) => n.id)).toEqual(['n-10']);
  });

  it('resolves deepLink using explicit deepLink first and NotificationType fallback map otherwise', () => {
    expect(
      resolveNotificationDeepLink(
        makeNotification({ type: 'ESCROW_RELEASED', data: { deepLink: '/projects/p1' } }),
      ),
    ).toBe('/projects/p1');

    expect(
      resolveNotificationDeepLink(makeNotification({ type: 'ESCROW_RELEASED', data: {} })),
    ).toBe('/membership?tab=wallet');

    expect(
      resolveNotificationDeepLink(
        makeNotification({ type: 'PROJECT_CREATED', data: { projectId: 'proj-42' } }),
      ),
    ).toBe('/projects/proj-42');

    expect(
      resolveNotificationDeepLink(
        makeNotification({
          type: 'CHAT_MESSAGE',
          data: { conversationId: 'conv-7', messageId: 'msg-99' },
        }),
      ),
    ).toBe('/messages/conv-7?messageId=msg-99');

    // Reject open redirects (external origin and protocol-relative //evil.com)
    expect(isSafeInternalPath('https://evil.com/phish')).toBe(false);
    expect(isSafeInternalPath('//evil.com/phish')).toBe(false);
    expect(isSafeInternalPath('/messages/conv-7?messageId=msg-99')).toBe(true);
    expect(
      resolveNotificationDeepLink(
        makeNotification({
          type: 'SYSTEM_ANNOUNCEMENT',
          data: { deepLink: '//evil.com/phish' },
        }),
      ),
    ).toBe('/notifications');
    expect(
      resolveNotificationDeepLink(
        makeNotification({
          type: 'FOLLOW',
          data: { deepLink: 'https://evil.com/phish' },
        }),
      ),
    ).toBe('/discover');
  });

  it('masks chat notification body in UI display helpers', () => {
    const safe = getPrivacySafeNotificationCopy({
      type: 'CHAT_MESSAGE',
      title: 'New message from Rhea',
      body: 'Private OTP 998877',
    });
    expect(safe.title).toBe('New message from Rhea');
    expect(safe.body).toBe('You have a new message. Tap to view.');
    expect(safe.body).not.toContain('998877');
  });

  it('renders bell trigger cleanly', () => {
    const html = renderToStaticMarkup(<NotificationBellDropdown />);
    expect(html).toContain('aria-label="Notifications"');
  });
});
