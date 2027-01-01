'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, FolderKanban, Settings, Star, User } from 'lucide-react';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface NavbarUserSummary {
  displayName: string;
  initial: string;
  handle: string | null;
  avatarUrl: string | null;
}

export const USER_MENU_LINKS = [
  { href: '/profile/setup', label: 'My Profile', icon: User },
  { href: '/projects', label: 'Projects', icon: FolderKanban },
  { href: '/reviews', label: 'Reviews', icon: Star },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export function NavbarUserMenu({
  userSummary,
  pathname,
}: {
  userSummary: NavbarUserSummary;
  pathname: string | null;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const safeAvatarUrl = sanitizeRemoteImageUrl(userSummary.avatarUrl);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open account menu"
        className="flex items-center gap-2 rounded-full border border-[#E6DEC8] bg-white/80 py-1 pl-1.5 pr-2.5 text-left transition hover:border-[#D5C9AE] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1C1A16]"
      >
        {safeAvatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={safeAvatarUrl}
            alt={userSummary.displayName}
            className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-[#E6DEC8]"
          />
        ) : (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F7CE46] text-xs font-bold text-[#1C1A16]">
            {userSummary.initial}
          </span>
        )}
        <span className="hidden xl:flex flex-col leading-tight min-w-0 max-w-[120px]">
          <span className="truncate text-xs font-semibold text-[#1C1A16]">
            {userSummary.displayName}
          </span>
          {userSummary.handle && (
            <span className="truncate text-[10px] text-[#7C7263]">{userSummary.handle}</span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#7C7263] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account menu"
          className="absolute right-0 top-11 z-50 w-52 rounded-2xl border border-[#E8DFCE] bg-[#FAF6EE] p-1.5 shadow-xl"
        >
          <div className="border-b border-[#E8DFCE] px-3 py-2 xl:hidden">
            <p className="truncate text-xs font-semibold text-[#1C1A16]">
              {userSummary.displayName}
            </p>
            {userSummary.handle && (
              <p className="truncate text-[11px] text-[#7C7263]">{userSummary.handle}</p>
            )}
          </div>
          {USER_MENU_LINKS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || Boolean(pathname?.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                role="menuitem"
                onClick={() => setOpen(false)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  active
                    ? 'bg-[#F7CE46]/30 font-semibold text-[#1C1A16]'
                    : 'text-[#4C4539] hover:bg-[#F2ECE1] hover:text-[#1C1A16]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
