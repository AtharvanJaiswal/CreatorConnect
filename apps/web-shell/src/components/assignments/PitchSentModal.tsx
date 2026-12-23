'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Rocket } from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export interface PitchSentModalProps {
  isOpen: boolean;
  brandName: string;
  onClose: () => void;
}

export function PitchSentModal({ isOpen, brandName, onClose }: PitchSentModalProps) {
  const router = useRouter();

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Pitch Sent!"
      description={`${brandName} can now inspect your proposal, quoted fee, and profile proof inside their hiring pipeline.`}
    >
      <div className="text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#FFF5DD] text-[#C98A16] grid place-items-center mx-auto">
          <Rocket className="w-6 h-6" aria-hidden="true" />
        </div>

        <AuthButton
          variant="primary"
          size="sm"
          fullWidth
          onClick={() => {
            onClose();
            router.push('/assignments/applications');
          }}
        >
          Track in Applications →
        </AuthButton>
      </div>
    </ProfileModal>
  );
}
