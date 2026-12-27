'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import type { PayoutAccountResponse } from '@creatorconnect/contracts';
import { StatusPill, type StatusPillTone } from './StatusPill';

export interface PayoutAccountCardProps {
  account: PayoutAccountResponse;
  selected?: boolean | undefined;
  onSelect?: ((account: PayoutAccountResponse) => void) | undefined;
  onDelete?: ((accountId: string) => void) | undefined;
  deleting?: boolean | undefined;
}

const VERIFICATION_PILL: Record<
  PayoutAccountResponse['verificationStatus'],
  { label: string; tone: StatusPillTone }
> = {
  VERIFIED: { label: 'Verified', tone: 'ok' },
  PENDING: { label: 'Pending KYC', tone: 'warn' },
  REJECTED: { label: 'Rejected', tone: 'err' },
};

export function PayoutAccountCard({
  account,
  selected = false,
  onSelect,
  onDelete,
  deleting = false,
}: PayoutAccountCardProps) {
  const pill = VERIFICATION_PILL[account.verificationStatus];
  const title =
    account.accountType === 'BANK_ACCOUNT'
      ? `${account.bankName || 'Bank Account'} ${account.maskedAccountNumber || ''}`.trim()
      : account.maskedVpa || 'UPI VPA';

  return (
    <div
      onClick={onSelect ? () => onSelect(account) : undefined}
      className={`rounded-[16px] p-4 bg-white border transition-colors flex flex-col gap-1.5 ${
        onSelect ? 'cursor-pointer' : ''
      } ${
        selected
          ? 'border-2 border-[#161311] bg-[#FFFDF6]'
          : 'border-[#E8E1D6] hover:border-[#D8CFC2]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[14px] font-extrabold text-[#161311] truncate font-mono">
            {title}
          </div>
          <div className="text-[12px] text-[#6B635A] mt-0.5">
            {account.accountHolderName}
            {account.ifscCode ? ` · IFSC ${account.ifscCode}` : ''}
            {account.isPrimary ? ' · Primary' : ''}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <StatusPill tone={pill.tone}>{pill.label}</StatusPill>
          {onDelete ? (
            <button
              type="button"
              aria-label={`Remove ${title}`}
              disabled={deleting}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(account.id);
              }}
              className="w-7 h-7 rounded-full border border-[#E8E1D6] hover:border-[#C94236] hover:text-[#C94236] text-[#6B635A] inline-flex items-center justify-center transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      {account.verificationStatus === 'REJECTED' && account.rejectionReason ? (
        <div className="text-[11.5px] font-semibold text-[#C94236] bg-[#FCECEB] rounded-[10px] px-2.5 py-1.5 mt-1">
          Reason: {account.rejectionReason}
        </div>
      ) : null}
    </div>
  );
}
