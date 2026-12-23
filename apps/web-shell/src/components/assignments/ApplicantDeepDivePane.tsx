'use client';

import React from 'react';
import Link from 'next/link';
import { ExternalLink, FolderCheck } from 'lucide-react';
import type { ApplicationResponse, PublicProfileResponse } from '@creatorconnect/contracts';
import { formatInrExact } from '../../lib/discovery-utils';
import { AuthButton } from '../auth/AuthButton';

export interface ApplicantDeepDivePaneProps {
  application: ApplicationResponse;
  profile: PublicProfileResponse | null;
  matchScore: number;
  busy?: boolean | undefined;
  onShortlist: () => void;
  onReject: () => void;
  onChatFirst: () => void;
  onHire: () => void;
}

export function ApplicantDeepDivePane({
  application,
  profile,
  matchScore,
  busy = false,
  onShortlist,
  onReject,
  onChatFirst,
  onHire,
}: ApplicantDeepDivePaneProps) {
  const name = profile?.name || `Applicant ${application.applicantId.slice(0, 8)}`;
  const isTerminal =
    application.status === 'ACCEPTED' ||
    application.status === 'REJECTED' ||
    application.status === 'WITHDRAWN';
  const latestPortfolio = profile?.portfolioItems?.[0] || null;

  return (
    <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col justify-between gap-4">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-13 h-13 w-[52px] h-[52px] rounded-full bg-[#FFB6C8] text-[#14110F] grid place-items-center text-[18px] font-black border-2 border-white shadow-xs shrink-0">
              {name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-[16px] font-black text-[#14110F] truncate">
                {name} {profile?.isVerified ? <span className="text-[#2E9E6B]">✓</span> : null}
              </div>
              <div className="text-[12px] text-[#6F675E] truncate">
                {[
                  profile?.role || 'Creator',
                  profile?.city,
                  profile && profile.reviewCount > 0
                    ? `${profile.rating.toFixed(1)} ★ (${profile.reviewCount} reviews)`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[11.5px] font-extrabold">
            {matchScore}% Match Score
          </span>
        </div>

        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
            Cover Pitch
          </div>
          <p className="text-[13px] text-[#6F675E] bg-[#FAF6EF] border border-[#E7E0D5] rounded-[13px] p-3.5 leading-relaxed whitespace-pre-wrap">
            {application.coverLetter}
          </p>
        </div>

        <div>
          <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
            Public Portfolio &amp; Profile Proof
          </div>
          <div className="bg-[#FFF9E6] border-[1.5px] border-[#FFE486] rounded-[13px] p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FolderCheck className="w-5 h-5 text-[#8C6A0A] shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[13px] font-extrabold text-[#14110F] truncate">
                  {latestPortfolio?.title || `${name}'s Public Portfolio`}
                </div>
                <div className="text-[11px] font-bold text-[#8C6A0A]">
                  {profile?.portfolioItems?.length
                    ? `${profile.portfolioItems.length} published items`
                    : 'Inspect public profile credentials'}
                </div>
              </div>
            </div>

            <Link
              href={`/profile/${encodeURIComponent(application.applicantId)}`}
              className="inline-flex items-center gap-1 min-h-[32px] px-3 rounded-full bg-white border border-[#14110F] text-[11.5px] font-extrabold text-[#14110F] shrink-0"
            >
              <span>Inspect</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-[#EFE9DF]">
        <div className="flex flex-wrap gap-2">
          <AuthButton
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={onChatFirst}
            className="flex-1"
          >
            Chat First
          </AuthButton>

          {!isTerminal ? (
            <AuthButton
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={onHire}
              className="flex-[1.4]"
            >
              Hire {name.split(' ')[0]} ({formatInrExact(application.proposedRate)}) ✓
            </AuthButton>
          ) : null}
        </div>

        {!isTerminal ? (
          <div className="flex items-center justify-between gap-2 text-[12px]">
            {application.status !== 'SHORTLISTED' ? (
              <button
                type="button"
                disabled={busy}
                onClick={onShortlist}
                className="font-extrabold text-[#0F5298] hover:underline"
              >
                Move to Shortlisted ⭐
              </button>
            ) : (
              <span className="font-bold text-[#0F5298]">Already Shortlisted ⭐</span>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onReject}
              className="font-extrabold text-[#D8483C] hover:underline"
            >
              Decline Applicant
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
