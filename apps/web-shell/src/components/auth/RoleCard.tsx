'use client';

import React from 'react';
import { Building2, Check, Mic, PenLine, Video } from 'lucide-react';
import type { SelfSelectableRole } from '@creatorconnect/contracts';
import { stitchTokens } from '@creatorconnect/design-system';

export interface RoleCardConfig {
  role: SelfSelectableRole;
  title: string;
  subtitle: string;
  iconBg: string;
  iconKey: 'creator' | 'professional' | 'podcaster' | 'brand';
}

export const ROLE_CARDS: readonly RoleCardConfig[] = [
  {
    role: 'CREATOR',
    title: 'Creator / Influencer',
    subtitle: 'Showcase content & collabs',
    iconBg: stitchTokens.colors.primary,
    iconKey: 'creator',
  },
  {
    role: 'PROFESSIONAL',
    title: 'Production Pro',
    subtitle: 'Offer skills to creators & brands',
    iconBg: stitchTokens.colors.accentSky,
    iconKey: 'professional',
  },
  {
    role: 'PODCASTER',
    title: 'Podcaster',
    subtitle: 'Connect with guests & audio pros',
    iconBg: stitchTokens.colors.accent,
    iconKey: 'podcaster',
  },
  {
    role: 'BRAND',
    title: 'Brand',
    subtitle: 'Discover talent for campaigns',
    iconBg: stitchTokens.colors.secondary,
    iconKey: 'brand',
  },
];

function RoleIcon({ iconKey }: { iconKey: RoleCardConfig['iconKey'] }) {
  switch (iconKey) {
    case 'creator':
      return <PenLine className="w-4 h-4 text-[#14110F]" aria-hidden="true" />;
    case 'professional':
      return <Video className="w-4 h-4 text-[#14110F]" aria-hidden="true" />;
    case 'podcaster':
      return <Mic className="w-4 h-4 text-[#14110F]" aria-hidden="true" />;
    case 'brand':
      return <Building2 className="w-4 h-4 text-[#14110F]" aria-hidden="true" />;
  }
}

export function RoleCard({
  config,
  selected,
  onSelect,
}: {
  config: RoleCardConfig;
  selected: boolean;
  onSelect: (role: SelfSelectableRole) => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onSelect(config.role)}
      className={[
        'w-full flex items-center gap-3 px-3.5 py-3.5 rounded-[18px] border-[1.5px] text-left font-auth-sans transition-all duration-150',
        'hover:-translate-y-0.5 hover:border-[#14110F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F]',
        selected
          ? 'border-[#14110F] bg-[#FFF8DF] shadow-[0_6px_18px_rgba(255,214,74,0.22)]'
          : 'border-[#E7E0D5] bg-white hover:shadow-[0_6px_16px_rgba(20,17,15,0.06)]',
      ].join(' ')}
    >
      <div
        className="w-[38px] h-[38px] rounded-[12px] flex items-center justify-center shrink-0"
        style={{ backgroundColor: config.iconBg }}
      >
        <RoleIcon iconKey={config.iconKey} />
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[12.5px] font-extrabold text-[#14110F] leading-tight">
          {config.title}
        </div>
        <div className="text-[10.5px] text-[#6F675E] leading-snug mt-0.5">{config.subtitle}</div>
      </div>

      <span
        aria-hidden="true"
        className={`w-5 h-5 rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-colors ${
          selected
            ? 'bg-[#14110F] border-[#14110F] text-[#FAF6EF]'
            : 'border-[#E7E0D5] text-transparent'
        }`}
      >
        <Check className="w-3 h-3 stroke-[3]" />
      </span>
    </button>
  );
}
