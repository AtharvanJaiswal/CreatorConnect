'use client';

import React from 'react';
import { CheckCircle2 } from 'lucide-react';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface PublicProfileBannerProps {
  variant: 'creator' | 'brand';
  name: string;
  handle: string;
  subtitle: string;
  avatarUrl?: string | null | undefined;
  coverUrl?: string | null | undefined;
  isVerified: boolean;
  badgeText?: string | undefined;
  actions?: React.ReactNode;
}

export function PublicProfileBanner({
  variant,
  name,
  handle,
  subtitle,
  avatarUrl,
  coverUrl,
  isVerified,
  badgeText,
  actions,
}: PublicProfileBannerProps) {
  const isBrand = variant === 'brand';
  const safeAvatarUrl = sanitizeRemoteImageUrl(avatarUrl);
  const safeCoverUrl = sanitizeRemoteImageUrl(coverUrl);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div>
      <div
        className="h-[140px] relative overflow-hidden"
        style={{
          background: isBrand
            ? 'linear-gradient(135deg, #14110F 0%, #26201B 60%, #3C3124 100%)'
            : 'linear-gradient(135deg, #FFD64A 0%, #FFE082 44%, #FFB6C8 100%)',
        }}
      >
        {safeCoverUrl ? (
          <img
            src={safeCoverUrl}
            alt={`${name} cover banner`}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : null}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 86% 24%, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0) 56%)',
          }}
        />

        {isVerified ? (
          <span
            className={`absolute right-6 bottom-4 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-extrabold ${
              isBrand
                ? 'bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F]'
                : 'bg-[#14110F] text-white'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{badgeText || (isBrand ? 'Brand Verified' : 'Verified Creator')}</span>
          </span>
        ) : null}
      </div>

      <div className="px-6 sm:px-8 pt-3.5 pb-5 flex flex-wrap items-start justify-between gap-4 relative z-10">
        <div className="flex items-start gap-4">
          {safeAvatarUrl ? (
            <img
              src={safeAvatarUrl}
              alt={name}
              className="w-24 h-24 rounded-full -mt-[62px] shrink-0 object-cover border-4 border-white shadow-[0_10px_26px_rgba(20,17,15,0.16)] bg-white"
            />
          ) : (
            <div
              className={`w-24 h-24 rounded-full -mt-[62px] shrink-0 grid place-items-center text-[30px] font-black border-4 border-white shadow-[0_10px_26px_rgba(20,17,15,0.18)] ${
                isBrand
                  ? 'bg-white text-[#14110F] ring-2 ring-[#14110F]'
                  : 'bg-[#FFD64A] text-[#14110F]'
              }`}
            >
              {initials || 'CP'}
            </div>
          )}

          <div>
            <h1 className="text-[24px] font-black tracking-[-0.025em] text-[#14110F] leading-tight">
              {name}
            </h1>
            <div className="text-[13px] font-medium text-[#6F675E] mt-0.5">
              {handle} {subtitle ? `· ${subtitle}` : ''}
            </div>
          </div>
        </div>

        {actions ? <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div> : null}
      </div>
    </div>
  );
}
