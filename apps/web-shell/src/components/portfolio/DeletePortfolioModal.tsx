'use client';

import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export interface DeletePortfolioModalProps {
  isOpen: boolean;
  projectTitle: string;
  onClose: () => void;
  onConfirmDelete: () => Promise<void>;
}

export function DeletePortfolioModal({
  isOpen,
  projectTitle,
  onClose,
  onConfirmDelete,
}: DeletePortfolioModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      await onConfirmDelete();
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete portfolio project.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete this project?"
      description={`The link and metadata for "${projectTitle}" will be removed from your profile. This cannot be undone.`}
    >
      <div className="space-y-3 text-center">
        <div className="w-11 h-11 rounded-full bg-[#FDECEB] text-[#D8483C] grid place-items-center mx-auto">
          <Trash2 className="w-5 h-5" aria-hidden="true" />
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirm}
            className="w-full min-h-[40px] px-4 rounded-full bg-[#D8483C] hover:bg-[#B93A30] disabled:opacity-60 text-white text-[13px] font-extrabold transition-colors"
          >
            {deleting ? 'Deleting…' : 'Delete Project'}
          </button>
          <AuthButton type="button" variant="outline" size="sm" fullWidth onClick={onClose}>
            Cancel
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
