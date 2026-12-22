'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export interface ConnectionLimitModalProps {
  isOpen: boolean;
  onClose: () => void;
  detail?: string | null | undefined;
}

export function ConnectionLimitModal({ isOpen, onClose, detail }: ConnectionLimitModalProps) {
  const router = useRouter();

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Connection Limit Reached"
      description={
        detail ||
        '5 daily free requests used. Upgrade to Creator Pro (₹499/mo) for unlimited outreach.'
      }
    >
      <div className="space-y-4">
        <div className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFF8E6] text-[#C98A16] text-[11px] font-extrabold uppercase tracking-wide">
          Daily Limit · 5/Day Free Quota
        </div>

        <p className="text-[12.5px] text-[#6F675E] leading-relaxed">
          Your free daily outreach allowance resets automatically after 24 hours. You can still
          browse public profiles, save items, and respond to incoming briefs.
        </p>

        <div className="flex flex-wrap items-center gap-2.5 pt-2">
          <AuthButton
            variant="primary"
            fullWidth
            onClick={() => {
              onClose();
              router.push('/profile/verification');
            }}
          >
            Upgrade / Verify Account
          </AuthButton>
          <AuthButton variant="outline" fullWidth onClick={onClose}>
            Close
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
