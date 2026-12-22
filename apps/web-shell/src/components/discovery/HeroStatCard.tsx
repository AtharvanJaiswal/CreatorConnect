'use client';

import React from 'react';

export interface HeroStatCardProps {
  variant: 'dark' | 'light';
  eyebrow: string;
  value: string;
  subtitle: string;
  subtitleTone?: 'mint' | 'muted';
}

export function HeroStatCard({
  variant,
  eyebrow,
  value,
  subtitle,
  subtitleTone = variant === 'dark' ? 'mint' : 'muted',
}: HeroStatCardProps) {
  const isDark = variant === 'dark';

  return (
    <div
      className={`relative overflow-hidden rounded-[22px] p-[22px] transition-transform duration-200 hover:-translate-y-0.5 ${
        isDark
          ? 'bg-[#14110F] text-white border border-[#2A2521]'
          : 'bg-[#FFFDF8] text-[#14110F] border-[1.5px] border-[#E7E0D5]'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-7 -right-7 w-[130px] h-[130px] rounded-full"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(255, 214, 74, 0.32) 0%, rgba(255, 214, 74, 0) 70%)'
            : 'radial-gradient(circle, rgba(255, 214, 74, 0.34) 0%, rgba(255, 214, 74, 0) 70%)',
        }}
      />

      <div
        className={`relative text-[11px] font-extrabold uppercase tracking-[0.08em] ${
          isDark ? 'text-white/65' : 'text-[#A39A8F]'
        }`}
      >
        {eyebrow}
      </div>
      <div className="relative text-[32px] sm:text-[34px] font-black tracking-[-0.03em] mt-1.5 mb-1 leading-tight">
        {value}
      </div>
      <div
        className={`relative text-[12.5px] font-bold ${
          subtitleTone === 'mint' && isDark
            ? 'text-[#B6E09B]'
            : isDark
              ? 'text-white/75'
              : 'text-[#6F675E]'
        }`}
      >
        {subtitle}
      </div>
    </div>
  );
}
