'use client';

import React from 'react';
import { Check, Lock } from 'lucide-react';
import type { ProjectDeliverableResponse } from '@creatorconnect/contracts';
import { formatInrExact } from '../../lib/discovery-utils';
import { AuthButton } from '../auth/AuthButton';

export interface MilestoneProgressTrackProps {
  deliverables: ProjectDeliverableResponse[];
  isBrandClient: boolean;
  isTalent: boolean;
  busyId?: string | null | undefined;
  onSubmitWork?: ((deliverable: ProjectDeliverableResponse) => void) | undefined;
  onReviewWork?: ((deliverable: ProjectDeliverableResponse) => void) | undefined;
}

export function MilestoneProgressTrack({
  deliverables,
  isBrandClient,
  isTalent,
  busyId,
  onSubmitWork,
  onReviewWork,
}: MilestoneProgressTrackProps) {
  if (deliverables.length === 0) {
    return (
      <div className="rounded-[14px] border border-dashed border-[#E7E0D5] bg-[#FAF6EF] p-6 text-center text-[13px] text-[#6F675E]">
        No milestone deliverables added to this project yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Segmented Bar */}
      <div className="flex gap-1.5" aria-label="Milestone progress">
        {deliverables.map((d) => {
          const done = d.status === 'APPROVED';
          const active =
            d.status === 'SUBMITTED' ||
            d.status === 'IN_REVIEW' ||
            d.status === 'REVISION_REQUESTED';
          return (
            <div
              key={d.id}
              className={`h-2 flex-1 rounded-full ${
                done ? 'bg-[#2E9E6B]' : active ? 'bg-[#FFD64A]' : 'bg-[#EFE9DF]'
              }`}
            />
          );
        })}
      </div>

      {/* Milestone List */}
      <div className="space-y-2.5">
        {deliverables.map((d, index) => {
          const isApproved = d.status === 'APPROVED';
          const isSubmitted = d.status === 'SUBMITTED' || d.status === 'IN_REVIEW';
          const isPending = d.status === 'PENDING' || d.status === 'REVISION_REQUESTED';
          const prevApproved = index === 0 || deliverables[index - 1]?.status === 'APPROVED';
          const isLocked = isPending && !prevApproved;

          return (
            <div
              key={d.id}
              className={`rounded-[14px] p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                isSubmitted
                  ? 'bg-[#FFF9E6] border-[1.5px] border-[#FFD64A]'
                  : 'bg-[#FAF6EF] border border-[#E7E0D5]'
              } ${isLocked ? 'opacity-65' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-extrabold text-[#14110F]">
                  {index + 1}. {d.title}
                </div>
                <div
                  className={`text-[11.5px] font-semibold mt-0.5 ${
                    isApproved
                      ? 'text-[#2E9E6B]'
                      : isSubmitted
                        ? 'text-[#8C6A0A]'
                        : d.status === 'REVISION_REQUESTED'
                          ? 'text-[#D8483C]'
                          : 'text-[#A39A8F]'
                  }`}
                >
                  {isApproved && d.approvedAt
                    ? `Approved on ${new Date(d.approvedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                    : isSubmitted
                      ? 'Submitted · Pending brand review'
                      : d.status === 'REVISION_REQUESTED'
                        ? `Revision requested${d.revisionNotes ? `: ${d.revisionNotes}` : ''}`
                        : d.dueDate
                          ? `Due ${new Date(d.dueDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`
                          : 'Upcoming milestone'}
                  {d.amount > 0 ? ` · ${formatInrExact(Math.round(d.amount / 100))}` : ''}
                </div>
              </div>

              <div className="shrink-0">
                {isApproved ? (
                  <span
                    aria-label="Approved"
                    className="w-7 h-7 rounded-full bg-[#E7F6EE] text-[#2E9E6B] grid place-items-center"
                  >
                    <Check className="w-4 h-4 stroke-[2.75]" aria-hidden="true" />
                  </span>
                ) : isLocked ? (
                  <span
                    aria-label="Locked until prior milestone approves"
                    className="w-7 h-7 rounded-full bg-[#F2ECE1] text-[#6F675E] grid place-items-center"
                  >
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                ) : isSubmitted && isBrandClient && onReviewWork ? (
                  <AuthButton
                    variant="dark"
                    size="sm"
                    disabled={busyId === d.id}
                    onClick={() => onReviewWork(d)}
                  >
                    Review Work
                  </AuthButton>
                ) : isPending && isTalent && onSubmitWork ? (
                  <AuthButton
                    variant="primary"
                    size="sm"
                    disabled={busyId === d.id}
                    onClick={() => onSubmitWork(d)}
                  >
                    {d.status === 'REVISION_REQUESTED' ? 'Resubmit Work' : 'Submit Work'}
                  </AuthButton>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[11px] font-bold text-[#6F675E]">
                    {d.status.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
