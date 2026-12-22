'use client';

import React from 'react';
import { ProfileModal } from './ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export function UnsavedChangesModal({
  isOpen,
  onKeepEditing,
  onDiscard,
}: {
  isOpen: boolean;
  onKeepEditing: () => void;
  onDiscard: () => void;
}) {
  return (
    <ProfileModal
      isOpen={isOpen}
      title="Unsaved Changes"
      description="You have unsaved edits on this page. Do you want to leave without saving?"
      onClose={onKeepEditing}
    >
      <div className="flex items-center justify-end gap-2 mt-2">
        <AuthButton variant="outline" size="sm" onClick={onKeepEditing}>
          Keep Editing
        </AuthButton>
        <button
          type="button"
          onClick={onDiscard}
          className="h-[38px] px-4 rounded-full bg-[#FDF0EE] border border-[#D8483C]/25 text-[#D8483C] text-[12.5px] font-extrabold hover:bg-[#FADCD8] transition-colors"
        >
          Discard
        </button>
      </div>
    </ProfileModal>
  );
}
