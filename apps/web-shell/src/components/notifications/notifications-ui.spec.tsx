import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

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
  usePathname: () => '/notifications',
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'user-notif-1',
      email: 'creator@creatorpeep.in',
      firstName: 'Aarav',
      lastName: 'Sharma',
      roles: ['CREATOR'],
      status: 'ACTIVE',
    },
    accessToken: 'jwt-token',
    isLoading: false,
  }),
}));

vi.mock('../../hooks/useFirebaseNotifications', () => ({
  useFirebaseNotifications: () => ({
    isConfigured: true,
    permission: 'default',
    fcmToken: null,
    registering: false,
    pushError: null,
    foregroundToast: null,
    dismissToast: vi.fn(),
    enableBrowserPush: vi.fn(),
    unregisterWebPush: vi.fn(),
  }),
  isFirebaseWebPushConfigured: () => true,
}));

import { NotificationBellDropdown } from './NotificationBellDropdown';
import { NotificationPreferencesPanel } from './NotificationPreferencesPanel';
import { getStoredPushToken, setStoredPushToken } from '../../lib/notifications-client';

describe('Notifications Web UI components', () => {
  it('renders NotificationBellDropdown trigger button safely on SSR', () => {
    const html = renderToStaticMarkup(<NotificationBellDropdown />);
    expect(html).toContain('aria-label="Notifications"');
    expect(html).toContain('aria-haspopup="menu"');
  });

  it('renders NotificationPreferencesPanel loading state without throwing', () => {
    const html = renderToStaticMarkup(<NotificationPreferencesPanel />);
    expect(html).toContain('Loading notification preferences');
  });

  it('safely handles push token storage helpers in non-browser SSR env', () => {
    expect(getStoredPushToken()).toBeNull();
    expect(() => setStoredPushToken('tok-abc')).not.toThrow();
  });
});
