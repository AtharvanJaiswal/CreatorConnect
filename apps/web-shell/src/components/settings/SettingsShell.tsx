'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Settings } from 'lucide-react';
import { PageContainer } from '../layout/PageContainer';

export interface SettingsShellProps {
  title: string;
  subtitle: string;
  badge?: string;
  backHref?: string;
  backLabel?: string;
  children: React.ReactNode;
}

export function SettingsShell({
  title,
  subtitle,
  badge,
  backHref = '/settings',
  backLabel = 'Back to Settings',
  children,
}: SettingsShellProps) {
  return (
    <PageContainer variant="narrow" className="space-y-5">
      {backHref ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#14110F] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
          {badge ? (
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[10.5px] font-mono font-bold text-[#6F675E]">
              {badge}
            </span>
          ) : null}
        </div>
      ) : null}

      <header className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 shadow-[0_4px_18px_rgba(20,17,15,0.04)] flex items-start gap-3.5">
        <div className="w-11 h-11 rounded-[14px] bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center shrink-0">
          <Settings className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h1 className="text-[22px] sm:text-[26px] font-black text-[#14110F] leading-tight">
            {title}
          </h1>
          <p className="text-[13px] text-[#6F675E] mt-1">{subtitle}</p>
        </div>
      </header>

      {children}
    </PageContainer>
  );
}
