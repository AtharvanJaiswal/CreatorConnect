'use client';

import React from 'react';
import Link from 'next/link';
import type { ApplicationStatus, TimelineStepNode } from '../../types/applications-invites';
import { formatRelativeTime } from '../../lib/discovery-utils';
import { APPLICATION_STATUS_META } from '../../lib/assignments-config';
import { AuthButton } from '../auth/AuthButton';

export interface ApplicationStatusTimelineProps {
  briefTitle: string;
  brandName: string;
  status: ApplicationStatus;
  steps: ReadonlyArray<TimelineStepNode>;
  projectId?: string | null | undefined;
  canOpenChat?: boolean | undefined;
  openingChat?: boolean | undefined;
  onOpenChat?: (() => void) | undefined;
  detailHref?: string | undefined;
}

export function ApplicationStatusTimeline({
  briefTitle,
  brandName,
  status,
  steps,
  projectId,
  canOpenChat = false,
  openingChat = false,
  onOpenChat,
  detailHref,
}: ApplicationStatusTimelineProps) {
  const statusMeta = APPLICATION_STATUS_META[status] || APPLICATION_STATUS_META.SUBMITTED;

  return (
    <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col justify-between gap-5">
      <div>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-black text-[#14110F] truncate">{briefTitle}</h2>
            <p className="text-[12px] text-[#6F675E]">Application Lifecycle Timeline</p>
          </div>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${statusMeta.pillBgClass} ${statusMeta.pillTextClass}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <ol aria-label="Application status timeline" className="space-y-0">
          {steps.map((step, index) => {
            const isLast = index === steps.length - 1;
            const dotClass =
              step.status === 'done'
                ? 'bg-[#2E9E6B] border-[#2E9E6B] text-white'
                : step.status === 'active'
                  ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
                  : 'bg-white border-[#E7E0D5] border-dashed text-[#A39A8F]';
            const titleClass =
              step.status === 'active'
                ? 'font-black text-[#9A6700]'
                : step.status === 'done'
                  ? 'font-extrabold text-[#14110F]'
                  : 'font-bold text-[#A39A8F]';

            return (
              <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                {!isLast ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-[12px] top-[26px] bottom-0 w-[2px] bg-[#E7E0D5]"
                  />
                ) : null}
                <span
                  aria-hidden="true"
                  className={`w-[26px] h-[26px] rounded-full border-2 grid place-items-center text-[11px] font-black shrink-0 z-10 ${dotClass}`}
                >
                  {step.status === 'done' ? '✓' : step.status === 'active' ? '★' : step.stepNumber}
                </span>
                <div className="min-w-0 pt-0.5">
                  <div className={`text-[13px] ${titleClass}`}>{step.label}</div>
                  <div className="text-[11.5px] text-[#6F675E] leading-snug">
                    {step.timestamp ? `${formatRelativeTime(step.timestamp)} · ` : ''}
                    {step.description}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="flex flex-wrap gap-2.5 pt-2 border-t border-[#EFE9DF]">
        {projectId ? (
          <Link
            href={`/projects/${encodeURIComponent(projectId)}`}
            className="flex-1 min-w-[160px] inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12.5px] font-extrabold text-[#14110F] transition-colors"
          >
            Open Project Workspace →
          </Link>
        ) : canOpenChat && onOpenChat ? (
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            fullWidth
            loading={openingChat}
            onClick={onOpenChat}
          >
            Chat with {brandName} →
          </AuthButton>
        ) : null}

        {detailHref ? (
          <Link
            href={detailHref}
            className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F] transition-colors"
          >
            View Full Details
          </Link>
        ) : null}
      </div>
    </div>
  );
}
