'use client';

import React from 'react';

export interface BrandTagBadgeProps {
  brandName: string;
  className?: string | undefined;
}

export function BrandTagBadge({ brandName, className = '' }: BrandTagBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 bg-[#FFF9E6] border border-[#FFE486] text-[#8C6A0A] text-[11px] font-extrabold px-2.5 py-0.5 rounded-full whitespace-nowrap ${className}`}
    >
      <span>{brandName}</span>
      <span aria-hidden="true">✓</span>
    </span>
  );
}
