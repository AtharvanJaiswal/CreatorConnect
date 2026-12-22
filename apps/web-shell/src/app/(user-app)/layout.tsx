'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { archivo, instrumentSerif } from '../../styles/auth-fonts';
import '../../styles/public-auth.css';
import { useAuth } from '../../providers/auth-provider';
import { SessionExpiredDialog } from '../../components/auth/SessionExpiredDialog';
import { CreatorUserNavbar } from '../../components/profile/CreatorUserNavbar';
import { OfflineBanner } from '../../components/common/OfflineBanner';
import { readBlockedAccountInfo } from '../../lib/onboarding-session';

export default function UserAppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, sessionExpired, signOut } = useAuth();

  useEffect(() => {
    if (!isLoading && !user && !sessionExpired) {
      if (readBlockedAccountInfo()) {
        router.replace('/account/blocked');
        return;
      }
      const target = pathname ? `/login?next=${encodeURIComponent(pathname)}` : '/login';
      router.replace(target);
    }
  }, [isLoading, user, sessionExpired, pathname, router]);

  const handleSessionExpiredLogin = async () => {
    await signOut();
    router.replace('/login');
  };

  if (isLoading) {
    return (
      <div
        className={`${archivo.variable} ${instrumentSerif.variable} min-h-screen bg-[#FAF6EF] font-auth-sans flex flex-col items-center justify-center p-4`}
      >
        <Loader2 className="w-8 h-8 animate-spin text-[#FFD64A] mb-3" />
        <p className="text-sm font-semibold text-[#6F675E]">Loading your workspace…</p>
      </div>
    );
  }

  return (
    <div
      className={`${archivo.variable} ${instrumentSerif.variable} min-h-screen bg-[#FAF6EF] text-[#14110F] font-auth-sans selection:bg-[#FFD64A] selection:text-[#14110F]`}
    >
      <OfflineBanner />
      <CreatorUserNavbar />

      <main className="max-w-[1020px] mx-auto px-4 sm:px-7 py-7">{user ? children : null}</main>

      <SessionExpiredDialog isOpen={sessionExpired} onLogin={handleSessionExpiredLogin} />
    </div>
  );
}
