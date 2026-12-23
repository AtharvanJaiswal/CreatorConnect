'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  titleVariant?: 'default' | 'danger';
}

export function AdminModal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'md',
  titleVariant = 'default',
}: AdminModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && typeof dialog.showModal === 'function' && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open && typeof dialog.close === 'function') {
      dialog.close();
    }

    return () => {
      if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const maxWidthStyles = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-3xl',
    '2xl': 'max-w-4xl',
  };

  const isPointerOutside = (
    e: React.PointerEvent<HTMLDialogElement>,
    dialog: HTMLDialogElement,
  ) => {
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const dialog = dialogRef.current;
        pressedOutsideRef.current = Boolean(dialog && isPointerOutside(e, dialog));
      }}
      onPointerUp={(e) => {
        const dialog = dialogRef.current;
        if (pressedOutsideRef.current && dialog && isPointerOutside(e, dialog)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className={`m-auto w-[calc(100vw-2rem)] ${maxWidthStyles[maxWidth]} p-0 bg-white rounded-3xl border border-[#E7E0D5] shadow-[0_24px_64px_rgba(20,17,15,0.16)] flex flex-col max-h-[85dvh] overflow-hidden text-left`}
    >
      {/* Header */}
      <div className="flex items-start justify-between p-6 pb-4 border-b border-[#EFE9DF] bg-[#FAF6EF]">
        <div>
          <h2
            id={titleId}
            className={`text-xl font-bold font-sans-body tracking-tight ${
              titleVariant === 'danger' ? 'text-[#D8483C]' : 'text-[#14110F]'
            }`}
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#6F675E] font-sans-body mt-1">{subtitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-[#6F675E] hover:text-[#14110F] hover:bg-[#F2ECE1] rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD64A]"
          aria-label="Close modal"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Content Body */}
      <div className="p-6 overflow-y-auto custom-scrollbar font-sans-body flex-1">{children}</div>

      {/* Footer */}
      {footer && (
        <div className="p-6 pt-4 border-t border-[#EFE9DF] bg-[#FAF6EF] flex items-center justify-end gap-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}
