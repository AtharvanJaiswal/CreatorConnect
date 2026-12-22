'use client';

import React from 'react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import { computePortfolioQuota } from '../../lib/portfolio-utils';

export interface PortfolioQuotaModalProps {
  isOpen: boolean;
  used: number;
  limit: number | null;
  onClose: () => void;
  onViewUpgradeOptions?: (() => void) | undefined;
}

export function PortfolioQuotaModal({
  isOpen,
  used,
  limit,
  onClose,
  onViewUpgradeOptions,
}: PortfolioQuotaModalProps) {
  const quota = computePortfolioQuota(used, limit);

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Portfolio Limit Reached"
      description="You've used all available slots returned by your current server plan. Manage existing items or check upgrade availability."
    >
      <div className="space-y-4">
        <div className="rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] px-3.5 py-2.5">
          <div className="flex justify-between text-[11.5px] font-extrabold mb-1.5">
            <span className="text-[#A39A8F]">Items used</span>
            <span className="text-[#14110F]">
              {quota.limit !== null
                ? `${quota.used} / ${quota.limit} (from server)`
                : `${quota.used} / — (from server)`}
            </span>
          </div>
          <div className="w-full h-[7px] rounded-full bg-[#F2ECE1] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#C98A16]"
              style={{ width: `${quota.limit !== null ? quota.percentage : 100}%` }}
            />
          </div>
        </div>

        <p className="text-[11.5px] text-[#A39A8F]">
          Note: Automated plan upgrade checkout is not yet exposed by the backend billing API.
        </p>

        <div className="flex flex-col gap-2">
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            fullWidth
            disabled={!onViewUpgradeOptions}
            onClick={onViewUpgradeOptions || onClose}
          >
            {onViewUpgradeOptions ? 'View Upgrade Options' : 'Upgrade Options (Backend Pending)'}
          </AuthButton>
          <AuthButton type="button" variant="outline" size="sm" fullWidth onClick={onClose}>
            Not Now
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
