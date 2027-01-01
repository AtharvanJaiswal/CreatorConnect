'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, Menu, MessageSquare, Settings, X } from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { CcLogoSquare } from '../ui/cc-brand';
import { AuthButton } from '../auth/AuthButton';
import { messagingWorkflowService } from '../../lib/messaging-workflow-service';
import { NotificationBellDropdown } from '../notifications/NotificationBellDropdown';
import { computeTotalUnreadCount } from '../../lib/messaging-utils';

export function shouldAutoFetchInboxBadge(pathname: string | null | undefined): boolean {
  return Boolean(pathname?.startsWith('/messages'));
}

export function CreatorUserNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, accessToken, signOut } = useAuth();
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement | null>(null);
  const inflightInboxCountRef = useRef<Promise<void> | null>(null);
  const lastInboxCountFetchAtRef = useRef<number>(0);

  const refreshUnreadMessagesCount = useCallback(
    (force = false) => {
      if (!accessToken) {
        setUnreadMessagesCount(0);
        return;
      }
      const now = Date.now();
      if (!force && now - lastInboxCountFetchAtRef.current < 30_000) {
        return;
      }
      if (inflightInboxCountRef.current) {
        return;
      }

      const fetchPromise = messagingWorkflowService
        .listConversations({ bucket: 'inbox', limit: 30 }, accessToken)
        .then((res) => {
          lastInboxCountFetchAtRef.current = Date.now();
          setUnreadMessagesCount(computeTotalUnreadCount(res.items));
        })
        .catch(() => {
          // Non-fatal badge fetch error
        })
        .finally(() => {
          if (inflightInboxCountRef.current === fetchPromise) {
            inflightInboxCountRef.current = null;
          }
        });

      inflightInboxCountRef.current = fetchPromise;
    },
    [accessToken],
  );

  useEffect(() => {
    if (!accessToken) {
      setUnreadMessagesCount(0);
      lastInboxCountFetchAtRef.current = 0;
      inflightInboxCountRef.current = null;
      return;
    }

    // Only auto-fetch inbox conversations on /messages* routes; non-message pages fetch lazily on intent.
    if (shouldAutoFetchInboxBadge(pathname)) {
      refreshUnreadMessagesCount(true);
    }
  }, [accessToken, pathname, refreshUnreadMessagesCount]);

  useEffect(() => {
    setMobileMenuOpen(false);
    drawerRef.current?.close();
  }, [pathname]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (mobileMenuOpen) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
    } else if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    }
  }, [mobileMenuOpen]);

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isBrand = roles.includes('BRAND');
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    user?.email?.split('@')[0] ||
    'Creator';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const homeHref = isBrand ? '/brand/home' : '/home';
  const isHomeActive =
    pathname === '/home' ||
    pathname === '/brand/home' ||
    pathname === '/welcome' ||
    pathname === '/dashboard';
  const isDiscoverActive =
    pathname?.startsWith('/discover') && !pathname?.startsWith('/discover/collabs');
  const isCommunityActive = pathname?.startsWith('/community');
  const isMembershipActive = pathname?.startsWith('/membership');
  const isMessagesActive = pathname?.startsWith('/messages');
  const isNotificationsActive = pathname === '/notifications';
  const isSettingsActive = pathname?.startsWith('/settings');
  const isProfileActive =
    (pathname?.startsWith('/profile') ||
      pathname?.startsWith('/onboarding') ||
      pathname?.startsWith('/portfolio')) &&
    !isHomeActive;

  return (
    <header className="border-b border-[#E7E0D5] bg-white/90 backdrop-blur-sm sticky top-0 z-30">
      <div className="max-w-[1600px] mx-auto px-[var(--page-pad-x,1rem)] h-16 flex items-center justify-between gap-2 sm:gap-4 min-w-0">
        <Link
          href={homeHref}
          className="inline-flex items-center gap-2 sm:gap-2.5 font-black text-[14px] sm:text-[15px] tracking-[-0.02em] text-[#14110F] min-w-0"
        >
          <CcLogoSquare size="sm" className="shrink-0" />
          <span className="truncate">CreatorPeep</span>
        </Link>

        <nav
          aria-label="Primary user navigation"
          className="hidden lg:flex items-center gap-5 text-[12.5px] font-bold shrink-0"
        >
          <Link
            href={homeHref}
            className={`transition-colors ${
              isHomeActive
                ? 'text-[#14110F] border-b-2 border-[#FFD64A] pb-0.5'
                : 'text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            Home
          </Link>

          <Link
            href="/discover"
            className={`transition-colors ${
              isDiscoverActive
                ? 'text-[#14110F] border-b-2 border-[#FFD64A] pb-0.5'
                : 'text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            Discover
          </Link>

          {isBrand ? (
            <Link
              href="/discover/recommendations"
              className="inline-flex items-center px-3 py-1 rounded-full bg-[#14110F] text-[#FFD64A] text-[12px] font-extrabold shadow-xs hover:bg-[#2A2521] transition-colors"
            >
              ✦ Matchmaking
            </Link>
          ) : (
            <Link
              href="/discover/collabs"
              className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[12px] font-extrabold hover:bg-[#F0C52F] transition-colors"
            >
              Collab
            </Link>
          )}

          <Link
            href="/community"
            className={`transition-colors ${
              isCommunityActive
                ? 'text-[#14110F] border-b-2 border-[#FFD64A] pb-0.5'
                : 'text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            Community
          </Link>

          <Link
            href="/profile/setup"
            className={`transition-colors ${
              isProfileActive
                ? 'text-[#14110F] border-b-2 border-[#FFD64A] pb-0.5'
                : 'text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            Profile
          </Link>

          <Link
            href="/membership"
            className={`transition-colors ${
              isMembershipActive
                ? 'text-[#14110F] border-b-2 border-[#FFD64A] pb-0.5'
                : 'text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            Plans
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <Link
            href="/messages"
            onMouseEnter={() => refreshUnreadMessagesCount()}
            onFocus={() => refreshUnreadMessagesCount()}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] sm:min-h-0 px-2.5 sm:px-3 py-1 rounded-full border-[1.5px] text-[11.5px] font-extrabold transition-colors ${
              isMessagesActive
                ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
                : 'bg-[#FAF6EF] border-[#14110F] text-[#14110F] hover:bg-[#F2ECE1]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 sm:hidden" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Messages</span>
            {unreadMessagesCount > 0 ? (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFD64A] text-[#14110F] text-[10.5px] font-black inline-grid place-items-center">
                {unreadMessagesCount}
              </span>
            ) : null}
          </Link>

          <NotificationBellDropdown />

          <Link
            href="/settings"
            aria-label="Account Settings"
            title="Account Settings"
            className={`hidden sm:inline-flex w-9 h-9 rounded-full border items-center justify-center transition-colors shrink-0 ${
              isSettingsActive
                ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
                : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#14110F] hover:border-[#14110F]'
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </Link>

          <Link
            href="/profile/setup"
            className="hidden sm:inline-flex items-center gap-2 text-[12.5px] font-bold text-[#14110F] hover:opacity-80"
          >
            <span className="w-7 h-7 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black">
              {initials || 'CC'}
            </span>
            <span className="hidden xl:inline max-w-[130px] truncate">{displayName}</span>
          </Link>

          {user ? (
            <div className="hidden md:inline-flex">
              <AuthButton
                variant="outline"
                size="sm"
                onClick={async () => {
                  await signOut();
                  router.replace('/login');
                }}
              >
                <span className="inline-flex items-center gap-1">
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Log Out</span>
                </span>
              </AuthButton>
            </div>
          ) : null}

          <button
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden w-10 h-10 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] text-[#14110F] flex items-center justify-center hover:border-[#14110F] transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <dialog
        ref={drawerRef}
        aria-label="Mobile navigation drawer"
        className="cc-drawer shadow-[0_24px_60px_rgba(20,17,15,0.28)]"
        onCancel={(event) => {
          event.preventDefault();
          setMobileMenuOpen(false);
        }}
        onClick={(event) => {
          if (event.target === drawerRef.current) {
            setMobileMenuOpen(false);
          }
        }}
      >
        <div className="flex flex-col h-full bg-white text-[#14110F]">
          <div className="px-4 h-16 border-b border-[#E7E0D5] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black shrink-0">
                {initials || 'CC'}
              </span>
              <span className="text-[13.5px] font-extrabold truncate">{displayName}</span>
            </div>

            <button
              type="button"
              autoFocus
              aria-label="Close navigation menu"
              onClick={() => setMobileMenuOpen(false)}
              className="w-10 h-10 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] flex items-center justify-center text-[#14110F] hover:border-[#14110F] shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <nav
            aria-label="Mobile navigation links"
            className="flex-1 overflow-y-auto px-4 py-4 space-y-1.5"
          >
            {[
              { href: homeHref, label: 'Home', active: isHomeActive },
              { href: '/discover', label: 'Discover', active: isDiscoverActive },
              isBrand
                ? {
                    href: '/discover/recommendations',
                    label: '✦ Matchmaking',
                    active: pathname === '/discover/recommendations',
                  }
                : {
                    href: '/discover/collabs',
                    label: 'Collab',
                    active: pathname?.startsWith('/discover/collabs'),
                  },
              { href: '/community', label: 'Community', active: isCommunityActive },
              {
                href: isBrand ? '/brand/briefs' : '/assignments',
                label: isBrand ? 'Briefs & Projects' : 'Assignments',
                active:
                  pathname?.startsWith('/assignments') ||
                  pathname?.startsWith('/brand/briefs') ||
                  pathname?.startsWith('/projects'),
              },
              {
                href: '/applications',
                label: 'Applications',
                active: pathname?.startsWith('/applications'),
              },
              {
                href: '/invites',
                label: 'Invites',
                active: pathname?.startsWith('/invites'),
              },
              {
                href: '/portfolio',
                label: 'Portfolio',
                active: pathname?.startsWith('/portfolio'),
              },
              { href: '/profile/setup', label: 'Profile', active: isProfileActive },
              {
                href: '/membership',
                label: isBrand ? 'Plans & Billing' : 'Membership & Payouts',
                active: isMembershipActive,
              },
              { href: '/messages', label: 'Messages', active: isMessagesActive },
              { href: '/notifications', label: 'Notifications', active: isNotificationsActive },
              { href: '/settings', label: 'Settings & Privacy', active: isSettingsActive },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between min-h-[44px] px-3.5 rounded-[14px] text-[13.5px] font-bold transition-colors ${
                  item.active
                    ? 'bg-[#FFD64A] text-[#14110F] border border-[#14110F]'
                    : 'bg-[#FAF6EF] text-[#14110F] border border-transparent hover:border-[#E7E0D5]'
                }`}
              >
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>

          {user ? (
            <div className="p-4 border-t border-[#E7E0D5] bg-[#FAF6EF] shrink-0">
              <button
                type="button"
                onClick={async () => {
                  setMobileMenuOpen(false);
                  await signOut();
                  router.replace('/login');
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border-[1.5px] border-[#14110F] bg-white text-[13px] font-extrabold text-[#14110F] hover:bg-[#F2ECE1] transition-colors"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </div>
          ) : null}
        </div>
      </dialog>
    </header>
  );
}
