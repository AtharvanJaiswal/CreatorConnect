'use client';

import React from 'react';
import type { SocialPlatformConfig } from '../../lib/profile-config';
import { AuthButton } from '../auth/AuthButton';

export type SocialCardStatus = 'CONNECTED' | 'VERIFIED' | 'NOT_CONNECTED' | 'SESSION_EXPIRED';

export function SocialAccountCard({
  platform,
  status,
  handle,
  followersLabel,
  postsLabel,
  note,
  onPrimaryAction,
  onSecondaryAction,
  secondaryLabel,
}: {
  platform: SocialPlatformConfig;
  status: SocialCardStatus;
  handle?: string | null;
  followersLabel?: string | null;
  postsLabel?: string | null;
  note?: string | null;
  onPrimaryAction: () => void;
  onSecondaryAction?: () => void;
  secondaryLabel?: string;
}) {
  const pillMeta =
    status === 'VERIFIED'
      ? { cls: 'bg-[#EAF7F0] text-[#2E9E6B]', text: 'Verified' }
      : status === 'CONNECTED'
        ? { cls: 'bg-[#EAF7F0] text-[#2E9E6B]', text: 'Connected · Unverified' }
        : status === 'SESSION_EXPIRED'
          ? { cls: 'bg-[#FFF8E6] text-[#C98A16]', text: 'Session Expired' }
          : { cls: 'bg-[#F2ECE1] text-[#14110F]', text: 'Not Connected' };

  return (
    <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)] flex flex-col justify-between gap-3.5">
      <div>
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`w-[42px] h-[42px] rounded-[13px] grid place-items-center font-black text-[14px] shrink-0 ${platform.badgeBgClass} ${platform.badgeTextClass}`}
            >
              {platform.shortCode}
            </span>
            <div className="min-w-0">
              <div className="text-[15px] font-extrabold text-[#14110F]">{platform.name}</div>
              <div className="text-[12px] text-[#6F675E] truncate">
                {handle || 'Not linked yet'}
              </div>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${pillMeta.cls}`}
          >
            {pillMeta.text}
          </span>
        </div>

        {followersLabel || postsLabel ? (
          <div className="flex items-center gap-4 bg-[#FAF6EF] px-3 py-2.5 rounded-[12px] text-[12.5px] text-[#14110F]">
            {followersLabel ? (
              <div>
                <strong>{followersLabel}</strong> Followers
              </div>
            ) : null}
            {postsLabel ? (
              <div>
                <strong>{postsLabel}</strong> Posts
              </div>
            ) : null}
          </div>
        ) : (
          <p className="text-[12.5px] text-[#6F675E]">{note || platform.emptyDescription}</p>
        )}
      </div>

      <div className="flex items-center gap-2">
        <AuthButton
          variant={
            status === 'SESSION_EXPIRED'
              ? 'dark'
              : status === 'CONNECTED' || status === 'VERIFIED'
                ? 'outline'
                : 'primary'
          }
          size="sm"
          fullWidth
          onClick={onPrimaryAction}
        >
          {status === 'SESSION_EXPIRED'
            ? `Reconnect ${platform.name}`
            : status === 'CONNECTED' || status === 'VERIFIED'
              ? 'Manage Account'
              : `Connect ${platform.name}`}
        </AuthButton>

        {onSecondaryAction && secondaryLabel ? (
          <AuthButton variant="outline" size="sm" onClick={onSecondaryAction}>
            {secondaryLabel}
          </AuthButton>
        ) : null}
      </div>
    </div>
  );
}
