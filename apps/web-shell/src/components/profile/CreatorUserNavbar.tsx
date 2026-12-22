'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { CcLogoSquare } from '../ui/cc-brand';
import { AuthButton } from '../auth/AuthButton';

export function CreatorUserNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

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

  const isProfileActive = pathname?.startsWith('/profile') || pathname?.startsWith('/onboarding');
  const isDashboardActive = pathname === '/dashboard';

  return (
    <header className="border-b border-[#E7E0D5] bg-white/90 backdrop-blur-sm sticky top-0 z-30">
      <div className="max-w-[1020px] mx-auto px-4 sm:px-7 h-16 flex items-center justify-between gap-4">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2.5 font-black text-[15px] tracking-[-0.02em] text-[#14110F]"
        >
          <CcLogoSquare size="sm" className="bg-[#14110F] text-[#FFD64A]" />
          <span>CreatorConnect</span>
        </Link>

        <nav
          aria-label="Primary user navigation"
          className="hidden md:flex items-center gap-5 text-[12.5px] font-bold"
        >
          <Link
            href="/dashboard"
            className={`transition-colors ${
              isDashboardActive
                ? 'text-[#14110F] border-b-2 border-[#FFD64A] pb-0.5'
                : 'text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            Home
          </Link>

          <Link
            href="/profile/setup#preview"
            className="text-[#6F675E] hover:text-[#14110F] transition-colors"
          >
            Discover
          </Link>

          {isBrand ? (
            <Link
              href="/profile/company-details"
              className="inline-flex items-center px-3 py-1 rounded-full bg-[#14110F] text-[#FFD64A] text-[12px] font-extrabold shadow-xs hover:bg-[#2A2521] transition-colors"
            >
              ✦ Matchmaking
            </Link>
          ) : (
            <Link
              href="/profile/creator-details"
              className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[12px] font-extrabold hover:bg-[#F0C52F] transition-colors"
            >
              Collab
            </Link>
          )}

          <Link
            href="/profile/social-accounts"
            className="text-[#6F675E] hover:text-[#14110F] transition-colors"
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
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            href="/profile/setup"
            className="inline-flex items-center gap-2 text-[12.5px] font-bold text-[#14110F] hover:opacity-80"
          >
            <span className="w-7 h-7 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black">
              {initials || 'CC'}
            </span>
            <span className="hidden sm:inline max-w-[130px] truncate">{displayName}</span>
          </Link>

          {user ? (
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
                <span className="hidden sm:inline">Log Out</span>
              </span>
            </AuthButton>
          ) : null}
        </div>
      </div>
    </header>
  );
}
