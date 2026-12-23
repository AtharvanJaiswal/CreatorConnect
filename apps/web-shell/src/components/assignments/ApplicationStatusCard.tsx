'use client';

import React from 'react';
import Link from 'next/link';
import type { ApplicationResponse, AssignmentResponse } from '@creatorconnect/contracts';
import { APPLICATION_STATUS_META } from '../../lib/assignments-config';
import { formatInrExact, formatRelativeTime } from '../../lib/discovery-utils';
import { AuthButton } from '../auth/AuthButton';

export interface ApplicationStatusCardProps {
  application: ApplicationResponse;
  assignment?: AssignmentResponse | undefined;
  projectId?: string | undefined;
  withdrawing?: boolean | undefined;
  openingChat?: boolean | undefined;
  onWithdraw?: ((applicationId: string) => void) | undefined;
  onOpenChat?:
    | ((assignment: AssignmentResponse | undefined, application: ApplicationResponse) => void)
    | undefined;
}

export function ApplicationStatusCard({
  application,
  assignment,
  projectId,
  withdrawing = false,
  openingChat = false,
  onWithdraw,
  onOpenChat,
}: ApplicationStatusCardProps) {
  const meta = APPLICATION_STATUS_META[application.status] || APPLICATION_STATUS_META.SUBMITTED;
  const canWithdraw =
    application.status === 'SUBMITTED' ||
    application.status === 'UNDER_REVIEW' ||
    application.status === 'SHORTLISTED';

  return (
    <div
      className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col justify-between gap-4"
      style={{ borderLeftWidth: '4px', borderLeftColor: meta.leftBorderColor }}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.pillBgClass} ${meta.pillTextClass}`}
          >
            {meta.label}
          </span>
          <span className="text-[11.5px] text-[#A39A8F] font-semibold">
            {formatRelativeTime(application.updatedAt || application.createdAt)}
          </span>
        </div>

        <Link
          href={`/assignments/${encodeURIComponent(application.assignmentId)}`}
          className="text-[16px] font-black text-[#14110F] hover:underline block leading-snug"
        >
          {assignment?.title || `Brief ${application.assignmentId.slice(0, 8)}`}
        </Link>

        <div className="text-[12.5px] text-[#6F675E] mt-0.5">
          Quoted {formatInrExact(application.proposedRate)}
          {assignment?.location ? ` · ${assignment.location}` : ''}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#EFE9DF]">
        {projectId ? (
          <Link
            href={`/projects/${encodeURIComponent(projectId)}`}
            className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
          >
            Open Project Workspace →
          </Link>
        ) : application.status === 'SHORTLISTED' || application.status === 'ACCEPTED' ? (
          <span className="text-[12px] font-bold text-[#2E9E6B]">✓ Brand reviewed pitch</span>
        ) : (
          <span className="text-[12px] text-[#A39A8F]">Awaiting brand triage</span>
        )}

        <div className="flex items-center gap-2.5">
          {canWithdraw && onWithdraw ? (
            <button
              type="button"
              disabled={withdrawing}
              onClick={() => onWithdraw(application.id)}
              className="text-[12px] font-extrabold text-[#D8483C] hover:underline disabled:opacity-50"
            >
              {withdrawing ? 'Withdrawing…' : 'Withdraw Pitch'}
            </button>
          ) : null}

          {assignment &&
          (application.status === 'SHORTLISTED' || application.status === 'ACCEPTED') &&
          onOpenChat ? (
            <AuthButton
              variant="dark"
              size="sm"
              disabled={openingChat}
              onClick={() => onOpenChat(assignment, application)}
            >
              {openingChat ? 'Opening…' : 'Open Chat'}
            </AuthButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}
