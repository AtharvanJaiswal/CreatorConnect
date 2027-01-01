'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, LogOut, Settings, Sparkles, User } from 'lucide-react';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface NavbarUserSummary {
  displayName: string;
  initial: string;
  handle: string | null;
  avatarUrl: string | null;
}

export const USER_MENU_LINKS = [
  { href: '/profile/setup', label: 'View Profile', icon: User },
  { href: '/membership', label: 'Plans & Billing', icon: Sparkles },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

export function NavbarUserMenu({
  userSummary,
  pathname,
  onLogout,
  initialOpen = false,
}: {
  userSummary: NavbarUserSummary;
  pathname: string | null;
  onLogout?: (() => void) | undefined;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const safeAvatarUrl = sanitizeRemoteImageUrl(userSummary.avatarUrl);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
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
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Open profile menu"
        className={`inline-flex items-center gap-2 rounded-full border bg-white/92 p-1 pr-2.5 sm:pr-3 text-left transition hover:-translate-y-px hover:border-[#14110F] hover:shadow-[0_6px_18px_rgba(20,17,15,0.08)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F] cursor-pointer ${
          open ? 'border-[#14110F] shadow-[0_6px_18px_rgba(20,17,15,0.08)]' : 'border-[#E7E0D5]'
        }`}
      >
        {safeAvatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={safeAvatarUrl}
            alt={userSummary.displayName}
            className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#E7E0D5]"
          />
        ) : (
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[12px] font-black text-[#14110F]"
            style={{
              background: 'linear-gradient(135deg, #F8C952 0%, #E79C2B 100%)',
            }}
          >
            {userSummary.initial}
          </span>
        )}
        <span className="hidden xl:block leading-[1.15] min-w-0 max-w-[120px]">
          <span className="block truncate text-[12px] font-extrabold text-[#14110F]">
            {userSummary.displayName}
          </span>
          {userSummary.handle ? (
            <span className="block truncate text-[10px] font-bold text-[#8E8477]">
              {userSummary.handle}
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#5E554B] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account menu"
          className="cc-nav-pop absolute right-0 top-[52px] z-[60] w-[210px] rounded-[18px] border-[1.5px] border-[#D8CEBE] bg-white p-2 shadow-[0_22px_48px_rgba(20,17,15,0.14)]"
        >
          <div className="border-b border-[#E7E0D5] px-2.5 py-2 mb-1 xl:hidden">
            <p className="truncate text-[12px] font-extrabold text-[#14110F]">
              {userSummary.displayName}
            </p>
            {userSummary.handle ? (
              <p className="truncate text-[10.5px] font-bold text-[#8E8477]">
                {userSummary.handle}
              </p>
            ) : null}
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
                className={`flex w-full items-center gap-2.5 rounded-[11px] px-2.5 py-2 text-[12.5px] font-bold transition ${
                  active ? 'bg-[#FAF6EF] text-[#14110F]' : 'text-[#14110F] hover:bg-[#FAF6EF]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#5E554B]" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {onLogout ? (
            <>
              <div className="my-1.5 mx-1.5 h-px bg-[#E7E0D5]" role="separator" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onLogout();
                }}
                className="flex w-full items-center gap-2.5 rounded-[11px] px-2.5 py-2 text-left text-[12.5px] font-bold text-[#B42318] transition hover:bg-[#FAF6EF] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Log Out</span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
