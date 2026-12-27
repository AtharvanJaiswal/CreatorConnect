'use client';

import React, { useState } from 'react';
import { Globe, ShieldCheck, Users, X } from 'lucide-react';
import type { ManagedCommunity } from '../../types/community';
import { AuthButton } from '../auth/AuthButton';

export interface PanIndiaJoinDialogProps {
  isOpen: boolean;
  community: ManagedCommunity | null;
  joining?: boolean | undefined;
  errorMessage?: string | null | undefined;
  onJoin: (note?: string) => Promise<void> | void;
  onDismiss: () => void;
}

export function PanIndiaJoinDialog({
  isOpen,
  community,
  joining = false,
  errorMessage,
  onJoin,
  onDismiss,
}: PanIndiaJoinDialogProps) {
  const [note, setNote] = useState('');

  if (!isOpen || !community) return null;

  const leaderName = community.owner?.name || community.admins?.[0]?.name || null;
  const requiresApproval = community.joinPolicy === 'APPROVAL_REQUIRED';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14110F]/45 backdrop-blur-[2px] p-4"
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pan-india-join-title"
        data-testid="pan-india-join-dialog"
        className="w-full max-w-md rounded-[26px] border-[1.5px] border-[#14110F] bg-white p-6 shadow-[0_24px_64px_rgba(20,17,15,0.22)] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center shrink-0">
              <Globe className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
            </div>
            <div>
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#FFF5DD] border border-[#EED096] text-[10px] font-black text-[#9A6700] uppercase tracking-wider">
                Default All-India Hub
              </span>
              <h2
                id="pan-india-join-title"
                className="text-[19px] font-black text-[#14110F] leading-snug mt-0.5"
              >
                Join {community.name} Community
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close join prompt"
            className="p-1.5 rounded-full text-[#6F675E] hover:bg-[#FAF6EF] hover:text-[#14110F]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[13.5px] text-[#544F47] leading-relaxed">{community.description}</p>

        <div className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#14110F]">
            <Users className="w-4 h-4 text-[#C98A16]" aria-hidden="true" />
            <span>{community.membersCount.toLocaleString('en-IN')} members</span>
          </span>

          {leaderName ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#544F47]">
              <ShieldCheck className="w-4 h-4 text-[#2E9E6B]" aria-hidden="true" />
              <span>
                Admin: <strong className="text-[#14110F]">{leaderName}</strong>
              </span>
            </span>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[11px] font-bold text-[#6F675E]">
              {requiresApproval ? 'Approval Required' : 'Open Join'}
            </span>
          )}
        </div>

        {requiresApproval ? (
          <div className="space-y-1.5">
            <label
              htmlFor="pan-india-join-note"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]"
            >
              Optional Intro Note (for Admin Approval)
            </label>
            <textarea
              id="pan-india-join-note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Introduce yourself or share your city & creative craft..."
              className="w-full rounded-[14px] border border-[#E7E0D5] bg-[#FAF6EF] p-2.5 text-[12.5px] text-[#14110F]"
            />
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] px-3 py-2 text-[12px] font-bold text-[#D8483C]"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
          <AuthButton
            type="button"
            variant="primary"
            size="md"
            loading={joining}
            onClick={() => void onJoin(requiresApproval ? note : undefined)}
            className="flex-1"
          >
            {requiresApproval ? 'Request to Join PAN India' : 'Join PAN India'}
          </AuthButton>
          <AuthButton
            type="button"
            variant="outline"
            size="md"
            disabled={joining}
            onClick={onDismiss}
          >
            Maybe later
          </AuthButton>
        </div>
      </div>
    </div>
  );
}
