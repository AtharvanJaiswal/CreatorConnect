'use client';

import React from 'react';
import Link from 'next/link';
import type { ApplicationViewModel } from '../../types/applications-invites';
import { APPLICATION_STATUS_META } from '../../lib/assignments-config';
import { formatPaiseToInr } from '../../lib/applications-invites-utils';
import { formatRelativeTime } from '../../lib/discovery-utils';
import { AuthButton } from '../auth/AuthButton';

export interface ApplicationCardProps {
  application: ApplicationViewModel;
  selected?: boolean | undefined;
  withdrawing?: boolean | undefined;
  openingChat?: boolean | undefined;
  onSelect?: ((application: ApplicationViewModel) => void) | undefined;
  onWithdraw?: ((application: ApplicationViewModel) => void) | undefined;
  onOpenChat?: ((application: ApplicationViewModel) => void) | undefined;
}

export function ApplicationCard({
  application,
  selected = false,
  withdrawing = false,
  openingChat = false,
  onSelect,
  onWithdraw,
  onOpenChat,
}: ApplicationCardProps) {
  const meta = APPLICATION_STATUS_META[application.status] || APPLICATION_STATUS_META.SUBMITTED;
  const brandInitial = application.brandName.trim().slice(0, 1).toUpperCase() || 'B';
  const pitchSnippet =
    application.coverLetter.length > 120
      ? `${application.coverLetter.slice(0, 120).trim()}…`
      : application.coverLetter;

  return (
    <article
      onClick={() => onSelect?.(application)}
      className={`rounded-[20px] p-5 border transition-all duration-200 ${
        onSelect ? 'cursor-pointer' : ''
      } ${
        selected
          ? 'bg-[#FFFDF7] border-[1.5px] border-[#14110F] shadow-[0_8px_24px_rgba(20,17,15,0.065)]'
          : 'bg-white border-[#E7E0D5] hover:border-[#D2C8B8] shadow-[0_2px_10px_rgba(20,17,15,0.035)]'
      }`}
    >
      <div className="flex items-start justify-between gap-2.5 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className={`w-10 h-10 rounded-[11px] grid place-items-center text-[15px] font-black shrink-0 ${
              application.status === 'SHORTLISTED' || application.status === 'ACCEPTED'
                ? 'bg-[#14110F] text-white'
                : 'bg-[#B6E09B] text-[#14110F]'
            }`}
          >
            {brandInitial}
          </span>
          <div className="min-w-0">
            <div className="text-[11.5px] font-bold text-[#A39A8F] truncate">
              {application.brandName} · {application.locationLabel}
            </div>
            <Link
              href={`/applications/${encodeURIComponent(application.id)}`}
              onClick={(e) => e.stopPropagation()}
              className="text-[15px] font-black text-[#14110F] hover:underline block truncate"
            >
              {application.briefTitle}
            </Link>
          </div>
        </div>

        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${meta.pillBgClass} ${meta.pillTextClass}`}
        >
          {meta.label}
        </span>
      </div>

      <p className="bg-[#FAF6EF] rounded-[11px] px-3 py-2 text-[12px] text-[#6F675E] mb-3 leading-relaxed">
        {pitchSnippet}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#EFE9DF]">
        <div className="text-[12.5px]">
          <strong className="text-[#14110F]">
            Quote: {formatPaiseToInr(application.proposedRatePaise)}
          </strong>
          <span className="text-[#A39A8F] ml-2 text-[11px]">
            {formatRelativeTime(application.updatedAt || application.createdAt)}
          </span>
        </div>

        <div className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
          {application.projectId ? (
            <Link
              href={`/projects/${encodeURIComponent(application.projectId)}`}
              className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
            >
              Open Workspace →
            </Link>
          ) : application.canOpenChat && onOpenChat ? (
            <AuthButton
              type="button"
              variant="dark"
              size="sm"
              loading={openingChat}
              onClick={() => onOpenChat(application)}
            >
              Open Chat →
            </AuthButton>
          ) : null}

          {application.canWithdraw && onWithdraw ? (
            <button
              type="button"
              disabled={withdrawing}
              onClick={() => onWithdraw(application)}
              className="text-[12px] font-extrabold text-[#D8483C] hover:underline disabled:opacity-50"
            >
              {withdrawing ? 'Withdrawing…' : 'Withdraw'}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
