'use client';

import React from 'react';
import Link from 'next/link';
import type { AssignmentResponse } from '@creatorconnect/contracts';
import { formatHashAssignmentCode } from '../../lib/assignments-utils';
import { formatDeadlineCountdown } from '../../lib/discovery-utils';
import { formatInrRangeFromPaise } from '../../lib/monetization/money-math';

export interface AssignmentCardProps {
  assignment: AssignmentResponse;
  categoryName?: string | undefined;
  brandName?: string | undefined;
  featured?: boolean | undefined;
  ctaLabel?: string | undefined;
}

export function AssignmentCard({
  assignment,
  categoryName,
  brandName = 'Brand Partner',
  featured = false,
  ctaLabel,
}: AssignmentCardProps) {
  const deadlineLabel = formatDeadlineCountdown(assignment.deadline);
  const isUrgent =
    deadlineLabel.includes('today') ||
    deadlineLabel.startsWith('1 ') ||
    deadlineLabel.startsWith('2 ');
  const budgetText = formatInrRangeFromPaise(assignment.budgetMin, assignment.budgetMax);
  const resolvedCta = ctaLabel || (featured ? 'Apply Now' : 'View Brief');

  return (
    <div
      className={`rounded-[20px] p-5 flex flex-col justify-between h-full transition-all duration-200 ${
        featured
          ? 'bg-[#FFFDF7] border-[1.5px] border-[#14110F] shadow-[0_3px_12px_rgba(20,17,15,0.05)]'
          : 'bg-white border border-[#E7E0D5] hover:border-[#D2C8B8] shadow-[0_2px_10px_rgba(20,17,15,0.035)]'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3 mb-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-10 h-10 rounded-[12px] grid place-items-center text-[15px] font-black shrink-0 ${
                featured ? 'bg-[#14110F] text-white' : 'bg-[#A6CCF7] text-[#14110F]'
              }`}
            >
              {brandName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="text-[13.5px] font-extrabold text-[#14110F] truncate">
                {brandName}
              </div>
              <div className="text-[11.5px] text-[#A39A8F] truncate">
                {assignment.location || (assignment.isRemote ? 'Remote · India' : 'India')}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="px-2 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[10px] font-mono font-bold text-[#6F675E]">
              {formatHashAssignmentCode(assignment.id, assignment.createdAt)}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                isUrgent ? 'bg-[#FDECEB] text-[#D8483C]' : 'bg-[#F2ECE1] text-[#14110F]'
              }`}
            >
              {deadlineLabel}
            </span>
          </div>
        </div>

        <h3 className="text-[17px] font-black text-[#14110F] leading-snug mb-1.5">
          {assignment.title}
        </h3>
        <p className="text-[12.5px] text-[#6F675E] line-clamp-2 mb-3">{assignment.description}</p>

        <div className="flex flex-wrap gap-1.5">
          {categoryName ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[11px] font-bold">
              {categoryName}
            </span>
          ) : null}
          {assignment.isRemote ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-bold">
              Remote
            </span>
          ) : null}
          {assignment.requirements.slice(0, 2).map((req) => (
            <span
              key={req.id}
              className="px-2.5 py-0.5 rounded-full bg-[#F2ECE1] text-[#14110F] text-[11px] font-bold"
            >
              {req.title}
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pt-3 mt-4 border-t border-[#EFE9DF]">
        <div>
          <div className="text-[16px] font-black text-[#14110F]">{budgetText}</div>
          <div className="text-[11px] text-[#A39A8F] font-semibold">
            {assignment.budgetType === 'FIXED'
              ? 'Fixed fee · Escrow protected'
              : 'Escrow protected'}
          </div>
        </div>

        <Link
          href={`/assignments/${encodeURIComponent(assignment.id)}`}
          className={`inline-flex items-center justify-center min-h-[34px] px-4 rounded-full text-[12px] font-extrabold transition-colors ${
            featured
              ? 'bg-[#FFD64A] hover:bg-[#F0C52F] text-[#14110F]'
              : 'bg-white border border-[#14110F] text-[#14110F] hover:bg-[#FAF6EF]'
          }`}
        >
          {resolvedCta}
        </Link>
      </div>
    </div>
  );
}
