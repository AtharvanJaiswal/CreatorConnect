'use client';

import React from 'react';

export type StatusPillTone = 'ok' | 'warn' | 'err' | 'info' | 'muted' | 'gold';

const TONE_CLASSES: Record<StatusPillTone, string> = {
  ok: 'bg-[#EAF6F0] text-[#1F8A59] border-[#1F8A59]/20',
  warn: 'bg-[#FCF4E3] text-[#A86F0A] border-[#A86F0A]/20',
  err: 'bg-[#FCECEB] text-[#C94236] border-[#C94236]/25',
  info: 'bg-[#EEF4FE] text-[#1D4ED8] border-[#1D4ED8]/20',
  muted: 'bg-[#F2EDE4] text-[#6B635A] border-[#E8E1D6]',
  gold: 'bg-[#FFD64A] text-[#161311] border-[#161311]/15',
};

export interface StatusPillProps {
  tone?: StatusPillTone | undefined;
  children: React.ReactNode;
  className?: string | undefined;
}

export function StatusPill({ tone = 'muted', children, className = '' }: StatusPillProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}
