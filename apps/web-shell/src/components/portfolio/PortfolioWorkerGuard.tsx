'use client';

import React from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { canAccessPersonalPortfolio } from '../../lib/catalogue-rules';
import { PageContainer } from '../layout/PageContainer';

/**
 * Catalogue F01-F02 Role Guard: Personal Portfolio screens are hidden/locked for Brand-only accounts.
 */
export function PortfolioWorkerGuard({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (!isLoading && user && !canAccessPersonalPortfolio(user.roles)) {
    return (
      <PageContainer as="main" variant="narrow" className="py-10">
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-6 sm:p-8 text-center space-y-3 shadow-[0_2px_10px_rgba(20,17,15,0.035)]">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF5DD] text-[#C98A16] grid place-items-center mx-auto">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-[21px] font-black text-[#14110F]">
            Personal Portfolio Is for Workers Only
          </h1>
          <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">
            Brand accounts publish paid briefs and hire talent instead of maintaining a personal
            worker portfolio.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <Link
              href="/brand/home"
              className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
            >
              Go to Brand Home →
            </Link>
            <Link
              href="/discover"
              className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] text-[12.5px] font-extrabold text-[#14110F]"
            >
              Browse Talent
            </Link>
          </div>
        </div>
      </PageContainer>
    );
  }

  return <>{children}</>;
}
