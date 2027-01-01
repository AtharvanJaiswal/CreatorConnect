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
  Plus,
  Search,
  Settings,
  Sparkles,
  User,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { messagingWorkflowService } from '../../lib/messaging-workflow-service';
import { computeTotalUnreadCount } from '../../lib/messaging-utils';
import { CcLogoSquare } from '../ui/cc-brand';
import { NotificationBellDropdown } from '../notifications/NotificationBellDropdown';
import { NavbarSearchInput, buildDiscoverSearchHref } from './NavbarSearchInput';
import { NavbarUserMenu, USER_MENU_LINKS } from './NavbarUserMenu';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface NavbarItemConfig {
  id: 'home' | 'discover' | 'collab' | 'community' | 'profile' | 'plans';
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
  {
    id: 'plans',
    label: 'Plans',
    href: '/membership',
    icon: Sparkles,
    matchPrefixes: ['/membership', '/matchmaking'],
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
    if (item.id === 'plans' && isBrand) {
      return {
        ...item,
        label: 'Matchmaking',
        href: '/matchmaking',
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

export function getNavbarRoleCta(isBrand: boolean): { label: string; href: string } {
  return isBrand
    ? { label: 'Post Brief', href: '/brand/briefs/new' }
    : { label: 'Post Collab', href: '/collabs/new' };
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
  const roleCta = useMemo(() => getNavbarRoleCta(isBrand), [isBrand]);

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    user?.email?.split('@')[0] ||
    'Creator';
  const initial = displayName.charAt(0).toUpperCase();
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
  const isSettingsActive = Boolean(pathname?.startsWith('/settings'));

  return (
    <>
      <header className="sticky top-0 z-40 h-16 w-full whitespace-nowrap border-b border-[#E8DFCE] bg-[#FAF6EE]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full w-full max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-5 lg:px-6">
          {/* Left: Brand + Role Badge */}
          <div className="flex min-w-0 shrink-0 items-center gap-2.5">
            <Link
              href={homeHref}
              className="flex shrink-0 items-center gap-2 text-base font-bold tracking-tight text-[#1C1A16] transition hover:opacity-90"
            >
              <CcLogoSquare size="sm" />
              <span className="truncate font-extrabold">CreatorPeep</span>
            </Link>

            <span
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#F3ECE0] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A6D1D]"
              aria-label={`Active role: ${isBrand ? 'Brand' : 'Creator'}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#8A6D1D]" aria-hidden="true" />
              <span>{isBrand ? 'Brand' : 'Creator'}</span>
            </span>
          </div>

          {/* Center-Left: Desktop Primary Navigation (Single Line) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 lg:gap-2 xl:gap-3"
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
                    className={`inline-flex items-center gap-1.5 rounded-full border border-[#E5B82E] bg-[#F7CE46] px-3.5 py-1.5 text-xs font-semibold text-[#1C1A16] shadow-sm transition hover:bg-[#F3C42D] ${
                      active ? 'ring-2 ring-[#1C1A16]/15' : ''
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs transition ${
                    active
                      ? 'font-bold text-[#1C1A16]'
                      : 'font-medium text-[#5D5446] hover:bg-[#F2ECE1]/70 hover:text-[#1C1A16]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-[#F7CE46]"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Center-Right: Quick Search + Utility Actions + Role CTA */}
          <div className="hidden md:flex shrink-0 items-center gap-2 lg:gap-2.5">
            <NavbarSearchInput />

            <Link
              href="/messages"
              onMouseEnter={() => refreshUnreadMessagesCount(false)}
              onFocus={() => refreshUnreadMessagesCount(false)}
              aria-label={
                unreadMessagesCount > 0 ? `Messages (${unreadMessagesCount} unread)` : 'Messages'
              }
              className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition ${
                isMessagesActive
                  ? 'border-[#1C1A16] bg-[#1C1A16] text-white'
                  : 'border-[#E6DEC8] bg-[#FAF6EE] text-[#1C1A16] hover:bg-[#F2ECE1]'
              }`}
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              {unreadMessagesCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#F7CE46] px-1 text-[10px] font-bold text-[#1C1A16] ring-2 ring-[#FAF6EE]">
                  {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                </span>
              )}
            </Link>

            <NotificationBellDropdown />

            <Link
              href="/settings"
              aria-label="Settings"
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition ${
                isSettingsActive
                  ? 'border-[#1C1A16] bg-[#1C1A16] text-white'
                  : 'border-[#E6DEC8] bg-[#FAF6EE] text-[#1C1A16] hover:bg-[#F2ECE1]'
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </Link>

            <NavbarUserMenu
              pathname={pathname}
              userSummary={{
                displayName,
                initial,
                handle: emailHandle,
                avatarUrl: user?.avatarUrl ?? null,
              }}
            />

            <Link
              href={roleCta.href}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5B82E] bg-[#F7CE46] px-3.5 py-1.5 text-xs font-semibold text-[#1C1A16] shadow-sm transition hover:bg-[#F3C42D]"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{roleCta.label}</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Log Out"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E6DEC8] bg-white/80 px-3 py-1.5 text-xs font-semibold text-[#1C1A16] transition hover:border-[#D5C9AE] hover:bg-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Log Out</span>
            </button>
          </div>

          {/* Mobile Action Bar (< 768px) */}
          <div className="flex md:hidden shrink-0 items-center gap-1.5">
            <NotificationBellDropdown />

            <Link
              href="/messages"
              onMouseEnter={() => refreshUnreadMessagesCount(false)}
              onFocus={() => refreshUnreadMessagesCount(false)}
              aria-label="Messages"
              className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition ${
                isMessagesActive
                  ? 'border-[#1C1A16] bg-[#1C1A16] text-white'
                  : 'border-[#E6DEC8] bg-white/80 text-[#1C1A16] hover:bg-[#F2ECE1]'
              }`}
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              {unreadMessagesCount > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[16px] h-[16px] items-center justify-center rounded-full bg-[#F7CE46] px-1 text-[9px] font-bold text-[#1C1A16]">
                  {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                </span>
              )}
            </Link>

            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="cc-mobile-nav-drawer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#E6DEC8] bg-white/80 text-[#1C1A16] hover:bg-[#F2ECE1]"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer (< 768px) */}
      <dialog
        ref={drawerRef}
        id="cc-mobile-nav-drawer"
        aria-label="Navigation menu"
        className="cc-drawer ml-auto h-full max-h-screen w-full max-w-xs border-l border-[#E8DFCE] bg-[#FAF6EE] p-0 text-[#1C1A16] shadow-2xl"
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
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F7CE46] text-xs font-bold text-[#1C1A16]">
                    {initial}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#1C1A16]">{displayName}</p>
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
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6DEC8] bg-white text-[#1C1A16] hover:bg-[#F2ECE1]"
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
                className="ml-2 w-full min-w-0 bg-transparent text-xs text-[#1C1A16] placeholder:text-[#7C7263] focus:outline-none"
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
                        ? 'border border-[#E5B82E] bg-[#F7CE46] font-semibold text-[#1C1A16]'
                        : active
                          ? 'bg-[#1C1A16] font-semibold text-white'
                          : 'text-[#4C4539] hover:bg-[#F2ECE1] hover:text-[#1C1A16]'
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
                    ? 'bg-[#1C1A16] font-semibold text-white'
                    : 'text-[#4C4539] hover:bg-[#F2ECE1] hover:text-[#1C1A16]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Messages</span>
                </span>
                {unreadMessagesCount > 0 && (
                  <span className="rounded-full bg-[#F7CE46] px-2 py-0.5 text-xs font-bold text-[#1C1A16]">
                    {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
                  </span>
                )}
              </Link>

              <div className="my-2 border-t border-[#E8DFCE] pt-2">
                {USER_MENU_LINKS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[#5D5446] hover:bg-[#F2ECE1] hover:text-[#1C1A16]"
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
            <Link
              href={roleCta.href}
              onClick={() => setMobileMenuOpen(false)}
              className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E5B82E] bg-[#F7CE46] px-4 py-2.5 text-sm font-semibold text-[#1C1A16]"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{roleCta.label}</span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center justify-center gap-2 rounded-full border border-[#E6DEC8] bg-white px-4 py-2.5 text-sm font-semibold text-[#1C1A16] hover:bg-[#F2ECE1]"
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
