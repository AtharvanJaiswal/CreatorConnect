'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Compass,
  Handshake,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Search,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { messagingWorkflowService } from '../../lib/messaging-workflow-service';
import { computeTotalUnreadCount } from '../../lib/messaging-utils';
import { NotificationBellDropdown } from '../notifications/NotificationBellDropdown';
import { NavbarSearchInput, buildDiscoverSearchHref } from './NavbarSearchInput';
import { NavbarUserMenu, USER_MENU_LINKS } from './NavbarUserMenu';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface NavbarItemConfig {
  id: 'home' | 'discover' | 'collab' | 'community' | 'profile';
  label: string;
  href: string;
  icon: LucideIcon;
  matchPrefixes: readonly string[];
  variant?: 'default' | 'pill';
}

export const NAV_ITEMS_CONFIG: readonly NavbarItemConfig[] = [
  {
    id: 'home',
    label: 'Home',
    href: '/home',
    icon: Home,
    matchPrefixes: ['/home', '/brand/home', '/welcome', '/dashboard'],
  },
  {
    id: 'discover',
    label: 'Discover',
    href: '/discover',
    icon: Compass,
    matchPrefixes: ['/discover'],
  },
  {
    id: 'collab',
    label: 'Collab',
    href: '/collabs',
    icon: Handshake,
    matchPrefixes: ['/collabs', '/collaborations', '/discover/collabs'],
    variant: 'pill',
  },
  {
    id: 'community',
    label: 'Community',
    href: '/community',
    icon: Users,
    matchPrefixes: ['/community'],
  },
  {
    id: 'profile',
    label: 'Profile',
    href: '/profile/setup',
    icon: User,
    matchPrefixes: ['/profile'],
  },
] as const;

export function buildNavItemsForRole(isBrand: boolean): NavbarItemConfig[] {
  return NAV_ITEMS_CONFIG.map((item) => {
    if (item.id === 'home') {
      return {
        ...item,
        href: isBrand ? '/brand/home' : '/home',
      };
    }
    return item;
  });
}

export function isNavItemActive(
  pathname: string | null | undefined,
  item: Pick<NavbarItemConfig, 'href' | 'matchPrefixes'>,
): boolean {
  if (!pathname) return false;
  if (pathname === item.href) return true;
  return item.matchPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function shouldAutoFetchInboxBadge(pathname: string | null | undefined): boolean {
  return Boolean(pathname?.startsWith('/messages'));
}

export function CreatorUserNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, accessToken, signOut } = useAuth();
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchQuery, setMobileSearchQuery] = useState('');
  const drawerRef = useRef<HTMLDialogElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const inflightInboxCountRef = useRef<Promise<void> | null>(null);
  const lastInboxCountFetchAtRef = useRef<number>(0);

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isBrand = roles.includes('BRAND');
  const homeHref = isBrand ? '/brand/home' : '/home';
  const navLinks = useMemo(() => buildNavItemsForRole(isBrand), [isBrand]);

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    user?.email?.split('@')[0] ||
    'Creator';
  const initial = displayName.charAt(0).toUpperCase() || 'C';
  const emailHandle = user?.email ? `@${user.email.split('@')[0]}` : null;
  const safeAvatarUrl = sanitizeRemoteImageUrl(user?.avatarUrl);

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
      document.body.style.overflow = 'hidden';
    } else {
      if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      document.body.style.overflow = '';
    }

    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;

    const handleCancel = (event: Event) => {
      event.preventDefault();
      setMobileMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    const handleClickBackdrop = (event: MouseEvent) => {
      if (event.target === dialog) {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    dialog.addEventListener('cancel', handleCancel);
    dialog.addEventListener('click', handleClickBackdrop);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
      dialog.removeEventListener('click', handleClickBackdrop);
    };
  }, []);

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

    const handleUnreadSync = () => {
      refreshUnreadMessagesCount(true);
    };
    window.addEventListener('cc:messages-updated', handleUnreadSync);

    return () => {
      window.removeEventListener('cc:messages-updated', handleUnreadSync);
    };
  }, [accessToken, pathname, refreshUnreadMessagesCount]);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    await signOut();
    router.replace('/login');
  };

  const handleMobileSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const targetHref = buildDiscoverSearchHref(mobileSearchQuery);
    setMobileMenuOpen(false);
    router.push(targetHref);
  };

  const isMessagesActive = Boolean(pathname?.startsWith('/messages'));

  return (
    <>
      <header className="sticky top-0 z-50 h-[70px] w-full whitespace-nowrap bg-[#FAF6EF]/86 backdrop-blur-md border-b border-[#14110F]/[0.07] px-4 lg:px-7 grid grid-cols-[auto_1fr] min-[1020px]:grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* Left Column: Brand Logo Mark + Wordmark + Role Badge */}
        <div className="justify-self-start flex min-w-0 items-center gap-2.5">
          <Link
            href={homeHref}
            className="flex shrink-0 items-center gap-2.5 transition hover:opacity-90"
          >
            <div className="cc-logo-mark" aria-hidden="true">
              <span className="cc-logo-eye" />
              <span className="cc-logo-eye" />
            </div>
            <span className="text-[16.5px] font-black tracking-[-0.03em] text-[#14110F]">
              CreatorPeep
            </span>
          </Link>

          <span
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#EFE7D3] px-2.5 py-1 text-[11px] font-extrabold text-[#5C4E2E]"
            aria-label={`Active role: ${isBrand ? 'Brand' : 'Creator'}`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#B88A14]" aria-hidden="true" />
            <span>{isBrand ? 'Brand' : 'Creator'}</span>
          </span>
        </div>

        {/* Center Column: True Centered 5-Item Floating Pill Navigation */}
        <nav
          aria-label="Primary navigation"
          className="justify-self-center hidden min-[1020px]:inline-flex items-center gap-1 p-[5px] rounded-full bg-white/72 border border-[#E7E0D5] shadow-[0_4px_18px_rgba(20,17,15,0.04)]"
        >
          {navLinks.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(pathname, item);

            if (item.variant === 'pill') {
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`cc-collab-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-extrabold ${
                    active ? 'border-[1.5px] border-[#14110F]' : ''
                  }`}
                >
                  <Icon className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  <span className="cc-collab-dot shrink-0" aria-hidden="true" />
                </Link>
              );
            }

            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-bold transition ${
                  active
                    ? 'bg-white text-[#14110F] border-[1.5px] border-[#14110F] shadow-[0_4px_12px_rgba(20,17,15,0.08)]'
                    : 'text-[#5E554B] hover:bg-[#14110F]/[0.05] hover:text-[#14110F]'
                }`}
              >
                <Icon className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Column: Compact Search, Messages, Single Notification Bell & Profile Pill */}
        <div className="justify-self-end relative inline-flex items-center gap-2">
          <NavbarSearchInput />

          <Link
            href="/messages"
            onMouseEnter={() => refreshUnreadMessagesCount(false)}
            onFocus={() => refreshUnreadMessagesCount(false)}
            aria-label={
              unreadMessagesCount > 0 ? `Messages (${unreadMessagesCount} unread)` : 'Messages'
            }
            className={`relative grid h-[38px] w-[38px] shrink-0 place-items-center rounded-full border transition hover:-translate-y-px hover:border-[#14110F] ${
              isMessagesActive
                ? 'border-[#14110F] bg-[#14110F] text-white'
                : 'border-[#E7E0D5] bg-white/88 text-[#14110F] hover:bg-white'
            }`}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {unreadMessagesCount > 0 ? (
              <span className="absolute -right-[3px] -top-[3px] grid min-w-[17px] h-[17px] place-items-center rounded-full border-2 border-[#FAF6EF] bg-[#FFD64A] px-1 text-[10px] font-black text-[#14110F]">
                {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
              </span>
            ) : null}
          </Link>

          <NotificationBellDropdown />

          <div className="hidden min-[1020px]:block">
            <NavbarUserMenu
              pathname={pathname}
              onLogout={() => void handleLogout()}
              userSummary={{
                displayName,
                initial,
                handle: emailHandle,
                avatarUrl: user?.avatarUrl ?? null,
              }}
            />
          </div>

          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="cc-mobile-nav-drawer"
            className="grid min-[1020px]:hidden h-[38px] w-[38px] shrink-0 place-items-center rounded-full border border-[#E7E0D5] bg-white/88 text-[#14110F] hover:border-[#14110F] hover:bg-white"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Drawer (< 1020px) */}
      <dialog
        ref={drawerRef}
        id="cc-mobile-nav-drawer"
        aria-label="Navigation menu"
        className="cc-drawer ml-auto h-full max-h-screen w-full max-w-xs border-l border-[#E8DFCE] bg-[#FAF6EE] p-0 text-[#14110F] shadow-2xl"
      >
        <div className="flex h-full flex-col justify-between p-5">
          <div className="space-y-5 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E8DFCE] pb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                {safeAvatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={safeAvatarUrl}
                    alt={displayName}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#E6DEC8]"
                  />
                ) : (
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-black text-[#14110F]"
                    style={{
                      background: 'linear-gradient(135deg, #F8C952 0%, #E79C2B 100%)',
                    }}
                  >
                    {initial}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#14110F]">{displayName}</p>
                  <p className="text-[11px] font-medium text-[#8A6D1D]">
                    • {isBrand ? 'Brand' : 'Creator'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  menuButtonRef.current?.focus();
                }}
                aria-label="Close navigation menu"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6DEC8] bg-white text-[#14110F] hover:bg-[#F2ECE1]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form
              role="search"
              onSubmit={handleMobileSearchSubmit}
              className="flex items-center rounded-full border border-[#E6DEC8] bg-[#F2ECE1] px-3 py-2"
            >
              <Search className="h-4 w-4 shrink-0 text-[#7C7263]" aria-hidden="true" />
              <input
                type="search"
                value={mobileSearchQuery}
                onChange={(e) => setMobileSearchQuery(e.target.value)}
                placeholder="Search creators, briefs..."
                aria-label="Search creators, briefs"
                className="ml-2 w-full min-w-0 bg-transparent text-xs text-[#14110F] placeholder:text-[#7C7263] focus:outline-none"
              />
            </form>

            <nav aria-label="Mobile navigation" className="flex flex-col gap-1.5">
              {navLinks.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(pathname, item);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                      item.variant === 'pill'
                        ? 'border border-[#E5B91C] bg-[#FFD64A] font-extrabold text-[#14110F]'
                        : active
                          ? 'bg-[#14110F] font-semibold text-white'
                          : 'text-[#4C4539] hover:bg-[#F2ECE1] hover:text-[#14110F]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                  </Link>
                );
              })}

              <Link
                href="/messages"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isMessagesActive
                    ? 'bg-[#14110F] font-semibold text-white'
                    : 'text-[#4C4539] hover:bg-[#F2ECE1] hover:text-[#14110F]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Messages</span>
                </span>
                {unreadMessagesCount > 0 ? (
                  <span className="rounded-full bg-[#FFD64A] px-2 py-0.5 text-xs font-bold text-[#14110F]">
                    {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                  </span>
                ) : null}
              </Link>

              <div className="my-2 border-t border-[#E8DFCE] pt-2">
                {USER_MENU_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[#5D5446] hover:bg-[#F2ECE1] hover:text-[#14110F]"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>

          <div className="space-y-2.5 border-t border-[#E8DFCE] pt-4">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#E6DEC8] bg-white px-4 py-2.5 text-sm font-bold text-[#B42318] hover:bg-[#F2ECE1]"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
