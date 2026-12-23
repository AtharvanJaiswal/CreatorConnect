'use client';

import React, { useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import { AuthButton } from './AuthButton';

export interface SessionExpiredDialogProps {
  isOpen: boolean;
  onLogin: () => void;
}

/**
 * WEB-15: Non-Dismissible Session Expired Modal
 * Deliberately omits close buttons, Escape handling, and backdrop click dismissal.
 */
export function SessionExpiredDialog({ isOpen, onLogin }: SessionExpiredDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open && typeof dialog.showModal === 'function') {
        dialog.showModal();
      }
    } else if (dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'none' } as Record<string, string>)}
      aria-labelledby="web15-session-expired-title"
      aria-describedby="web15-session-expired-desc"
      onCancel={(e) => {
        // Non-dismissible: block Escape / close requests
        e.preventDefault();
      }}
      className="cc-modal m-auto w-[calc(100vw-2rem)] max-w-[380px] max-h-[85dvh] overflow-y-auto rounded-[28px] bg-white border-[1.5px] border-[#E7E0D5] p-6 sm:p-7 text-center shadow-[0_24px_60px_rgba(20,17,15,0.24)] font-auth-sans"
    >
      <div className="w-12 h-12 rounded-full bg-[#F2ECE1] text-[#14110F] mx-auto mb-3.5 flex items-center justify-center">
        <Clock className="w-5 h-5" aria-hidden="true" />
      </div>

      <h1
        id="web15-session-expired-title"
        className="text-[20px] font-black tracking-[-0.02em] text-[#14110F]"
      >
        Session expired
      </h1>

      <p
        id="web15-session-expired-desc"
        className="text-[12.5px] text-[#6F675E] leading-relaxed mt-2 mb-5"
      >
        For your security, please log in again.
      </p>

      <AuthButton variant="primary" fullWidth onClick={onLogin} autoFocus>
        Log In
      </AuthButton>
    </dialog>
  );
}
