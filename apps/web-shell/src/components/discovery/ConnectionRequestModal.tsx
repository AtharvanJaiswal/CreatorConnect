'use client';

import React from 'react';
import { Check, Undo2, X } from 'lucide-react';
import { AuthButton } from '../auth/AuthButton';

export interface ConnectionRequestModalProps {
  targetName: string | null;
  targetHandle?: string | undefined;
  state: 'idle' | 'undoable' | 'sending' | 'confirmed' | 'error';
  remainingQuota?: number | null | undefined;
  errorMessage?: string | null | undefined;
  onUndo: () => void;
  onDismiss: () => void;
}

export function ConnectionRequestModal({
  targetName,
  targetHandle,
  state,
  remainingQuota,
  errorMessage,
  onUndo,
  onDismiss,
}: ConnectionRequestModalProps) {
  if (state === 'idle' || !targetName) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-40 w-[min(360px,calc(100vw-2rem))] rounded-[22px] bg-white border-[1.5px] border-[#14110F] p-5 shadow-[0_18px_46px_rgba(20,17,15,0.18)] text-center"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss notification"
        className="absolute top-3 right-3 w-7 h-7 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] flex items-center justify-center text-[#6F675E] hover:text-[#14110F]"
      >
        <X className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {state === 'error' ? (
        <div className="space-y-2 pt-1">
          <div className="text-[15px] font-black text-[#D8483C]">Request Failed</div>
          <p className="text-[12.5px] text-[#6F675E]">
            {errorMessage || 'Unable to send connection request.'}
          </p>
        </div>
      ) : (
        <>
          <div className="w-11 h-11 rounded-full bg-[#FFD64A] border-2 border-[#14110F] grid place-items-center mx-auto mb-2.5 text-[#14110F]">
            <Check className="w-5 h-5 stroke-[2.75]" aria-hidden="true" />
          </div>

          <div className="text-[15px] font-black text-[#14110F]">Connection Request Sent</div>
          <p className="text-[12px] text-[#6F675E] mt-1">
            {state === 'undoable'
              ? `Preparing invite for ${targetHandle || targetName}…`
              : state === 'sending'
                ? `Sending notification to ${targetHandle || targetName}…`
                : `We've notified ${targetHandle || targetName} of your interest.${
                    typeof remainingQuota === 'number'
                      ? ` (${remainingQuota} daily requests remaining)`
                      : ''
                  }`}
          </p>

          {state === 'undoable' ? (
            <div className="mt-3.5">
              <AuthButton variant="outline" size="sm" fullWidth onClick={onUndo}>
                <span className="inline-flex items-center gap-1.5">
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Undo request (2s)</span>
                </span>
              </AuthButton>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
