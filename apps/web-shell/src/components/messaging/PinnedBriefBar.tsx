'use client';

import React from 'react';
import Link from 'next/link';

export interface PinnedBriefBarProps {
  title: string;
  subtitle?: string | undefined;
  href: string;
}

export function PinnedBriefBar({ title, subtitle, href }: PinnedBriefBarProps) {
  return (
    <div className="px-5 sm:px-6 py-2.5 bg-[#FFFDF7] border-b border-[#E7E0D5] flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF0E4] text-[#A6521B] text-[11px] font-bold shrink-0">
          Pinned Brief
        </span>
        <strong className="text-[13.5px] font-extrabold text-[#14110F] truncate">{title}</strong>
        {subtitle ? <span className="text-[12px] text-[#6F675E] truncate">{subtitle}</span> : null}
      </div>

      <Link
        href={href}
        className="inline-flex items-center justify-center min-h-[30px] px-3 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F] shrink-0"
      >
        View Brief →
      </Link>
    </div>
  );
}
