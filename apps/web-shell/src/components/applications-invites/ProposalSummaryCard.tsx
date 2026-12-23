'use client';

import React from 'react';
import { computeNetPayoutPaise, formatPaiseToInr } from '../../lib/applications-invites-utils';
import { AuthButton } from '../auth/AuthButton';

export interface ProposalSummaryCardProps {
  briefTitle: string;
  brandName: string;
  locationLabel: string;
  briefBudgetLabel: string;
  proposedRatePaise: number;
  submitting?: boolean | undefined;
  disabled?: boolean | undefined;
  submitLabel?: string | undefined;
  onSubmitClick?: (() => void) | undefined;
}

export function ProposalSummaryCard({
  briefTitle,
  brandName,
  locationLabel,
  briefBudgetLabel,
  proposedRatePaise,
  submitting = false,
  disabled = false,
  submitLabel = 'Submit Proposal →',
  onSubmitClick,
}: ProposalSummaryCardProps) {
  const breakdown = computeNetPayoutPaise(proposedRatePaise);

  return (
    <aside className="bg-[#FFFDF7] border-[1.5px] border-[#14110F] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col justify-between gap-5">
      <div>
        <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#8C6A0A] mb-1.5">
          Applying to Brief
        </div>
        <h2 className="text-[18px] font-black text-[#14110F] leading-snug">{briefTitle}</h2>
        <p className="text-[12.5px] text-[#6F675E] mt-1">
          {brandName} · {locationLabel} · {briefBudgetLabel}
        </p>

        <div className="mt-4 bg-white border border-[#E7E0D5] rounded-[14px] p-3.5 space-y-2 text-[12.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#6F675E]">Proposed Quote</span>
            <strong className="text-[#14110F] font-extrabold">
              {formatPaiseToInr(breakdown.proposedRatePaise)}
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#6F675E]">Platform Fee</span>
            <strong className="text-[#2E9E6B] font-extrabold">
              {formatPaiseToInr(breakdown.platformFeePaise)} (0%)
            </strong>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFE9DF] text-[14px]">
            <strong className="text-[#14110F]">Net Creator Payout</strong>
            <strong className="text-[#14110F] font-black">
              {formatPaiseToInr(breakdown.netPayoutPaise)}
            </strong>
          </div>
        </div>
      </div>

      <AuthButton
        type={onSubmitClick ? 'button' : 'submit'}
        variant="primary"
        fullWidth
        loading={submitting}
        disabled={disabled}
        onClick={onSubmitClick}
      >
        {submitLabel}
      </AuthButton>
    </aside>
  );
}
