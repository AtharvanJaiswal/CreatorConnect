'use client';

import React, { useState } from 'react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export interface ConfirmActionDialogProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string | undefined;
  destructive?: boolean | undefined;
  requireReason?: boolean | undefined;
  reasonPlaceholder?: string | undefined;
  minReasonLength?: number | undefined;
  onClose: () => void;
  onConfirm: (reason?: string) => Promise<void> | void;
}

export function ConfirmActionDialog({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  requireReason = false,
  reasonPlaceholder = 'Enter reason…',
  minReasonLength = 5,
  onClose,
  onConfirm,
}: ConfirmActionDialogProps) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requireReason && reason.trim().length < minReasonLength) {
      setErrorMsg(`Please enter at least ${minReasonLength} characters.`);
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      await onConfirm(requireReason ? reason.trim() : undefined);
      setReason('');
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete action.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProfileModal isOpen={isOpen} onClose={onClose} title={title} description={description}>
      <form onSubmit={handleConfirm} className="space-y-3">
        {requireReason ? (
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrorMsg(null);
            }}
            placeholder={reasonPlaceholder}
            className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
          />
        ) : null}

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="flex gap-2 pt-1">
          <AuthButton
            type="button"
            variant="outline"
            size="sm"
            className="flex-1"
            onClick={onClose}
          >
            {cancelLabel}
          </AuthButton>
          {destructive ? (
            <button
              type="submit"
              disabled={busy}
              className="flex-[1.3] min-h-[36px] px-4 rounded-full bg-[#D8483C] hover:bg-[#B93A30] disabled:opacity-55 text-white text-[12.5px] font-extrabold transition-colors"
            >
              {busy ? 'Working…' : confirmLabel}
            </button>
          ) : (
            <AuthButton
              type="submit"
              variant="primary"
              size="sm"
              className="flex-[1.3]"
              disabled={busy}
            >
              {busy ? 'Working…' : confirmLabel}
            </AuthButton>
          )}
        </div>
      </form>
    </ProfileModal>
  );
}
