'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { archivo, instrumentSerif } from '../../styles/auth-fonts';
import '../../styles/public-auth.css';
import { useAuth } from '../../providers/auth-provider';
import { SessionExpiredDialog } from '../../components/auth/SessionExpiredDialog';
import { CreatorUserNavbar } from '../../components/profile/CreatorUserNavbar';
import { OfflineBanner } from '../../components/common/OfflineBanner';
import { PageContainer } from '../../components/layout/PageContainer';
import { EntitlementGateModal } from '../../components/monetization/EntitlementGateModal';
import { NotificationsProvider } from '../../providers/notifications-provider';
import { readBlockedAccountInfo } from '../../lib/onboarding-session';
import { isMessagingWorkspaceRoute } from '../../lib/messaging-utils';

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

  const lockMessagingViewport = isMessagingWorkspaceRoute(pathname);

  return (
    <NotificationsProvider>
      <div
        className={`${archivo.variable} ${instrumentSerif.variable} ${
          lockMessagingViewport ? 'h-dvh overflow-hidden flex flex-col' : 'min-h-screen'
        } bg-[#FAF6EF] text-[#14110F] font-auth-sans selection:bg-[#FFD64A] selection:text-[#14110F]`}
      >
        <OfflineBanner />
        <CreatorUserNavbar />

        <PageContainer
          as="main"
          variant={pathname?.startsWith('/messages') ? 'fluid' : 'default'}
          padded={!lockMessagingViewport}
          className={lockMessagingViewport ? 'flex-1 min-h-0 overflow-hidden' : ''}
        >
          {isLoading ? (
            <div aria-busy="true" aria-label="Loading workspace" className="space-y-4">
              <div className="h-28 rounded-[24px] bg-[#EFE9DF] animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="h-24 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
                <div className="h-24 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
                <div className="h-24 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
              </div>
            </div>
          ) : user ? (
            children
          ) : null}
        </PageContainer>

        <SessionExpiredDialog isOpen={sessionExpired} onLogin={handleSessionExpiredLogin} />
        <EntitlementGateModal />
      </div>
    </NotificationsProvider>
  );
}
