'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface ProfileModalProps {
  isOpen: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  dismissible?: boolean;
  children: React.ReactNode;
}

export function ProfileModal({
  isOpen,
  title,
  description,
  onClose,
  dismissible = true,
  children,
}: ProfileModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const descId = useId();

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
      {...({ closedby: dismissible ? 'any' : 'none' } as Record<string, string>)}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => {
        if (!dismissible) {
          e.preventDefault();
        } else {
          onClose();
        }
      }}
      onClick={(e) => {
        if (dismissible && e.target === dialogRef.current) {
          onClose();
        }
      }}
      className="cc-modal m-auto w-[calc(100vw-2rem)] max-w-[440px] max-h-[85dvh] overflow-y-auto rounded-[24px] bg-white border border-[#E7E0D5] p-5 sm:p-6 shadow-[0_20px_54px_rgba(20,17,15,0.2)] font-auth-sans"
    >
      <div className="flex items-start justify-between gap-3 mb-2">
        <h2 id={titleId} className="text-[17px] font-black text-[#14110F]">
          {title}
        </h2>
        {dismissible ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] flex items-center justify-center text-[#6F675E] hover:text-[#14110F]"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {description ? (
        <p id={descId} className="text-[12.5px] text-[#6F675E] mb-4">
          {description}
        </p>
      ) : null}

      <div>{children}</div>
    </dialog>
  );
}
