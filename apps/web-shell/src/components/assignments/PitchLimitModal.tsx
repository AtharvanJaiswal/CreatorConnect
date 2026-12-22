'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Zap } from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export interface PitchLimitModalProps {
  isOpen: boolean;
  detail?: string | null | undefined;
  onClose: () => void;
}

export function PitchLimitModal({ isOpen, detail, onClose }: PitchLimitModalProps) {
  const router = useRouter();

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Pitch Limit Reached"
      description={
        detail ||
        'You have reached your current application rate limit. Upgrade or verify your profile to expand outreach.'
      }
    >
      <div className="text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#FFF5DD] text-[#C98A16] grid place-items-center mx-auto">
          <Zap className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-2">
          <AuthButton
            variant="primary"
            size="sm"
            fullWidth
            onClick={() => {
              onClose();
              router.push('/profile/verification');
            }}
          >
            Verify &amp; Upgrade Profile
          </AuthButton>
          <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
            Close
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
