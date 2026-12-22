'use client';

import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export interface DriveAccessGuidanceModalProps {
  isOpen: boolean;
  url: string;
  onClose: () => void;
  onOpenLinkToCheck: () => void;
  onSaveAnyway: () => void;
}

export function DriveAccessGuidanceModal({
  isOpen,
  url,
  onClose,
  onOpenLinkToCheck,
  onSaveAnyway,
}: DriveAccessGuidanceModalProps) {
  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Check folder access"
      description="We can't verify this link automatically. Open the folder yourself to confirm it's accessible to anyone with the link."
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2.5 rounded-[12px] bg-[#FFF5DD] border border-[#F2D8A7] px-3 py-2.5 text-[12px] text-[#8A5D0A]">
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="truncate font-mono">{url}</span>
        </div>

        <div className="flex flex-col gap-2">
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            fullWidth
            onClick={onOpenLinkToCheck}
          >
            Open Link to Check
          </AuthButton>
          <div className="flex gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={onClose}
            >
              Change URL
            </AuthButton>
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={onSaveAnyway}
            >
              Save Anyway
            </AuthButton>
          </div>
        </div>
      </div>
    </ProfileModal>
  );
}
