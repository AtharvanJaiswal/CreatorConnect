'use client';

import React, { useRef } from 'react';
import { Briefcase, Camera, FileText, Image as ImageIcon } from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export const SHARE_PICKER_OPTIONS = [
  {
    id: 'camera',
    title: 'Camera',
    subtitle: 'Capture photo',
    bgClass: 'bg-[#FFD64A]',
    icon: Camera,
  },
  {
    id: 'photos',
    title: 'Photos',
    subtitle: 'Reels & gallery',
    bgClass: 'bg-[#B6E09B]',
    icon: ImageIcon,
  },
  {
    id: 'document',
    title: 'Document',
    subtitle: 'PDF, deck, contract',
    bgClass: 'bg-[#A6CCF7]',
    icon: FileText,
  },
  {
    id: 'brief',
    title: 'Brief Link',
    subtitle: 'Reference brief link',
    bgClass: 'bg-[#C9B6F7]',
    icon: Briefcase,
  },
] as const;

export interface ShareContentPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectFile: (file: File) => void;
  onInsertBriefLink: () => void;
}

export function ShareContentPickerModal({
  isOpen,
  onClose,
  onSelectFile,
  onInsertBriefLink,
}: ShareContentPickerModalProps) {
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);

  const handleOptionClick = (id: (typeof SHARE_PICKER_OPTIONS)[number]['id']) => {
    if (id === 'camera') {
      cameraInputRef.current?.click();
      return;
    }
    if (id === 'photos') {
      photoInputRef.current?.click();
      return;
    }
    if (id === 'document') {
      docInputRef.current?.click();
      return;
    }
    onInsertBriefLink();
    onClose();
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Share Content"
      description="Attach encrypted S3 images, PDFs, or insert a campaign brief reference."
    >
      <div className="space-y-4">
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              onSelectFile(file);
              onClose();
            }
          }}
        />
        <input
          ref={photoInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              onSelectFile(file);
              onClose();
            }
          }}
        />
        <input
          ref={docInputRef}
          type="file"
          accept="application/pdf,.pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,text/plain"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              onSelectFile(file);
              onClose();
            }
          }}
        />

        <div className="grid grid-cols-2 gap-3">
          {SHARE_PICKER_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleOptionClick(opt.id)}
                className="text-left rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#14110F] p-3.5 flex items-center gap-3 transition-colors"
              >
                <span
                  className={`w-10 h-10 rounded-[12px] ${opt.bgClass} text-[#14110F] grid place-items-center shrink-0`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-[13px] font-extrabold text-[#14110F]">{opt.title}</div>
                  <div className="text-[11px] text-[#6F675E] truncate">{opt.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>

        <AuthButton variant="outline" size="sm" fullWidth onClick={onClose}>
          Cancel
        </AuthButton>
      </div>
    </ProfileModal>
  );
}
