'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';

export interface BriefSummaryCardProps {
  id: string;
  title: string;
  category?: string | undefined;
  brandName?: string | undefined;
  brandUserId?: string | undefined;
  location?: string | undefined;
  budgetFormatted: string;
  deadlineText: string;
  deliverableSummary?: string | undefined;
  isVerifiedBrand?: boolean | undefined;
  highlighted?: boolean | undefined;
  ctaLabel?: string | undefined;
  ctaHref?: string | undefined;
}

export function BriefSummaryCard({
  id,
  title,
  category = 'Campaign Brief',
  brandName,
  brandUserId,
  location,
  budgetFormatted,
  deadlineText,
  deliverableSummary,
  isVerifiedBrand = false,
  highlighted = false,
  ctaLabel = 'View Brief',
  ctaHref,
}: BriefSummaryCardProps) {
  const isUrgent = deadlineText.toLowerCase().includes('today') || deadlineText.startsWith('1 ');
  const resolvedHref = ctaHref || `/discover?q=${encodeURIComponent(title)}`;

  return (
    <div
      className={`rounded-[16px] p-4 flex flex-col justify-between h-full transition-colors ${
        highlighted
          ? 'bg-[#FFFDF7] border-[1.5px] border-[#FFD64A]'
          : 'bg-white border border-[#E7E0D5] hover:border-[#D2C8B8]'
      }`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[#14110F] text-[11px] font-extrabold">
            {category}
          </span>
          <span
            className={`text-[11.5px] font-bold ${isUrgent ? 'text-[#D8483C]' : 'text-[#6F675E]'}`}
          >
            {deadlineText}
          </span>
        </div>

        <h3 className="text-[15.5px] font-extrabold text-[#14110F] leading-snug">{title}</h3>

        <div className="text-[12px] text-[#6F675E] mt-1">
          {[brandName, location, deliverableSummary].filter(Boolean).join(' · ') ||
            'CreatorConnect Brief'}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-[#E7E0D5]">
        <div className="flex items-center gap-2 flex-wrap">
          <strong className="text-[14px] font-black text-[#14110F]">{budgetFormatted}</strong>
          {isVerifiedBrand ? (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#2E9E6B]">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Verified Brand</span>
            </span>
          ) : null}
        </div>

        {brandUserId ? (
          <Link
            href={`/brand/${encodeURIComponent(brandUserId)}?brief=${encodeURIComponent(id)}`}
            className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[#14110F] text-[12px] font-extrabold transition-colors"
          >
            {ctaLabel}
          </Link>
        ) : (
          <Link
            href={resolvedHref}
            className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[#14110F] text-[12px] font-extrabold transition-colors"
          >
            {ctaLabel}
          </Link>
        )}
      </div>
    </div>
  );
}
