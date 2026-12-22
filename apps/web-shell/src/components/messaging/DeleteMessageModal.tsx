'use client';

import React, { useState } from 'react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import type { ChatMessageItem } from '../../lib/messaging-utils';
import { getMessageEditTimeRemainingMinutes } from '../../lib/messaging-workflow-service';

export interface DeleteMessageModalProps {
  isOpen: boolean;
  message: ChatMessageItem | null;
  onClose: () => void;
  onConfirmDeleteForEveryone: (messageId: string) => Promise<void>;
}

export function DeleteMessageModal({
  isOpen,
  message,
  onClose,
  onConfirmDeleteForEveryone,
}: DeleteMessageModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!message) return null;

  const minsRemaining = getMessageEditTimeRemainingMinutes(message.createdAt);

  const handleDeleteAll = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      await onConfirmDeleteForEveryone(message.id);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to retract message.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Delete Message?"
      description="Retract this message from the thread within the 15-minute window."
    >
      <div className="space-y-4">
        <div className="rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] px-3 py-2.5 text-[12px] text-[#6F675E] italic truncate">
          &ldquo;{message.content || 'Attachment message'}&rdquo;
        </div>

        <div className="text-[11.5px] font-bold text-[#6F675E]">
          {minsRemaining > 0
            ? `${minsRemaining} minutes remaining to delete for everyone.`
            : 'The 15-minute retraction window may have expired.'}
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F6C4C0] bg-[#FDF0EE] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <AuthButton
            type="button"
            variant="dark"
            size="sm"
            fullWidth
            disabled={deleting}
            onClick={handleDeleteAll}
            className="bg-[#D8483C] hover:bg-[#b5372d] text-white"
          >
            {deleting ? 'Deleting…' : 'Delete for Everyone'}
          </AuthButton>

          <button
            type="button"
            disabled
            title="Per-user local hiding is not supported yet by apps/api"
            className="w-full min-h-[34px] px-4 rounded-full border border-[#E7E0D5] bg-[#F2ECE1] text-[12px] font-bold text-[#A39A8F] cursor-not-allowed"
          >
            Delete for Me (Backend endpoint unavailable)
          </button>

          <AuthButton type="button" variant="outline" size="sm" fullWidth onClick={onClose}>
            Cancel
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
