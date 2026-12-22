'use client';

import React, { useState } from 'react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import { formatInrExact } from '../../lib/discovery-utils';

export interface EscrowHireConfirmModalProps {
  isOpen: boolean;
  applicantName: string;
  proposedRate: number;
  onClose: () => void;
  onConfirmHire: () => Promise<void>;
}

export function EscrowHireConfirmModal({
  isOpen,
  applicantName,
  proposedRate,
  onClose,
  onConfirmHire,
}: EscrowHireConfirmModalProps) {
  const [hiring, setHiring] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    setHiring(true);
    setErrorMsg(null);
    try {
      await onConfirmHire();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to hire applicant.');
    } finally {
      setHiring(false);
    }
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Select & Hire ${applicantName}?`}
      description={`This initializes an active milestone workspace for ${formatInrExact(proposedRate)} and rejects competing pending proposals atomically.`}
    >
      <div className="space-y-4">
        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="flex gap-2.5 pt-1">
          <AuthButton
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="flex-1"
          >
            Cancel
          </AuthButton>
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            disabled={hiring}
            onClick={handleConfirm}
            className="flex-[1.6]"
          >
            {hiring ? 'Creating Contract…' : 'Confirm & Create Contract'}
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
