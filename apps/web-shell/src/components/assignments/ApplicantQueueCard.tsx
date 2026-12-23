'use client';

import React from 'react';
import type { ApplicationResponse, PublicProfileResponse } from '@creatorconnect/contracts';
import { APPLICATION_STATUS_META } from '../../lib/assignments-config';
import { formatInrExact } from '../../lib/discovery-utils';
import { AuthButton } from '../auth/AuthButton';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface ApplicantQueueCardProps {
  application: ApplicationResponse;
  profile?: PublicProfileResponse | null | undefined;
  selected: boolean;
  onSelect: () => void;
  onShortlist?: (() => void) | undefined;
  busy?: boolean | undefined;
}

export function ApplicantQueueCard({
  application,
  profile,
  selected,
  onSelect,
  onShortlist,
  busy = false,
}: ApplicantQueueCardProps) {
  const name = profile?.name || `Applicant ${application.applicantId.slice(0, 8)}`;
  const meta = APPLICATION_STATUS_META[application.status] || APPLICATION_STATUS_META.SUBMITTED;
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`rounded-[20px] p-4 transition-all cursor-pointer ${
        selected
          ? 'bg-[#FFFDF7] border-[1.5px] border-[#14110F] shadow-[0_4px_14px_rgba(20,17,15,0.06)]'
          : 'bg-white border border-[#E7E0D5] hover:border-[#D2C8B8]'
      }`}
    >
      <div className="flex items-center justify-between gap-2.5 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {sanitizeRemoteImageUrl(profile?.avatarUrl) ? (
            <img
              src={sanitizeRemoteImageUrl(profile?.avatarUrl)!}
              alt={name}
              className="w-11 h-11 rounded-full object-cover border-2 border-white shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-[#FFB6C8] text-[#14110F] grid place-items-center text-[14px] font-black border-2 border-white shrink-0">
              {initials || 'CR'}
            </div>
          )}

          <div className="min-w-0">
            <div className="text-[14px] font-extrabold text-[#14110F] truncate">
              {name} {profile?.isVerified ? <span className="text-[#2E9E6B]">✓</span> : null}
            </div>
            <div className="text-[11.5px] text-[#A39A8F] truncate">
              {[profile?.role || 'Creator', profile?.city].filter(Boolean).join(' · ')}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="text-[15px] font-black text-[#14110F]">
            {formatInrExact(application.proposedRate)}
          </div>
          <span
            className={`inline-block px-2 py-0.5 rounded-full text-[10.5px] font-bold ${meta.pillBgClass} ${meta.pillTextClass}`}
          >
            {meta.label}
          </span>
        </div>
      </div>

      <div className="rounded-[11px] bg-[#F2ECE1] px-3 py-2 text-[12px] text-[#6F675E] line-clamp-2">
        &ldquo;{application.coverLetter}&rdquo;
      </div>

      {application.status === 'SUBMITTED' && onShortlist ? (
        <div className="flex justify-end mt-2.5">
          <AuthButton
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={(e) => {
              e.stopPropagation();
              onShortlist();
            }}
          >
            Shortlist ⭐
          </AuthButton>
        </div>
      ) : null}
    </div>
  );
}
