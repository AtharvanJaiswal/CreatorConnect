'use client';

import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export interface ExternalLinkErrorModalProps {
  isOpen: boolean;
  url: string;
  onClose: () => void;
}

export function ExternalLinkErrorModal({ isOpen, url, onClose }: ExternalLinkErrorModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard && url) {
      await navigator.clipboard.writeText(url).catch(() => {});
      setCopied(true);
    }
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Could not open link"
      description="The browser couldn't launch this URL or blocked the popup. Verify access permissions or copy the link manually."
    >
      <div className="space-y-3 text-center">
        <div className="w-11 h-11 rounded-full bg-[#FDECEB] text-[#D8483C] grid place-items-center mx-auto">
          <ExternalLink className="w-5 h-5" aria-hidden="true" />
        </div>

        <div className="flex flex-col gap-2">
          <AuthButton type="button" variant="outline" size="sm" fullWidth onClick={handleCopy}>
            {copied ? 'Copied Link ✓' : 'Copy Link'}
          </AuthButton>
          <AuthButton type="button" variant="outline" size="sm" fullWidth onClick={onClose}>
            Dismiss
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
