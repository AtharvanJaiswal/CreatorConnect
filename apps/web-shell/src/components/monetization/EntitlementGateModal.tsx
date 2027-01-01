'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { apiClient, type EntitlementGatePayload } from '../../lib/api-client';
import { ProfileModal } from '../profile/ProfileModal';
import { StatusPill } from './StatusPill';

export interface EntitlementGateModalProps {
  /** Optional explicit override payload for previews (e.g. L04 Preview Quota Lock). */
  previewPayload?: EntitlementGatePayload | null | undefined;
  onClosePreview?: (() => void) | undefined;
}

export function EntitlementGateModal({
  previewPayload,
  onClosePreview,
}: EntitlementGateModalProps) {
  const router = useRouter();
  const [intercepted, setIntercepted] = useState<EntitlementGatePayload | null>(null);

  useEffect(() => {
    const unsubscribe = apiClient.onEntitlementBlocked((payload) => {
      setIntercepted(payload);
    });
    return unsubscribe;
  }, []);

  const activePayload = previewPayload ?? intercepted;
  const isOpen = Boolean(activePayload);

  const handleClose = () => {
    setIntercepted(null);
    onClosePreview?.();
  };

  if (!activePayload) return null;

  const featureName = activePayload.featureKey
    ? activePayload.featureKey.replace(/^[^.]+\./, '').replaceAll('_', ' ')
    : 'Plan quota reached';

  return (
    <ProfileModal isOpen={isOpen} onClose={handleClose} title="Plan Limit Reached">
      <div className="space-y-4">
        <p className="text-[12.5px] text-[#6B635A] m-0">
          Upgrade your CreatorPeep plan to unlock higher quotas and pro tools.
        </p>
        <div className="flex items-center gap-2" data-dialog-id="DLG-87">
          <StatusPill tone="gold">{activePayload.code}</StatusPill>
          {activePayload.featureKey ? (
            <span className="text-[11px] font-mono text-[#6B635A] truncate">
              {activePayload.featureKey}
            </span>
          ) : null}
        </div>

        <div className="rounded-[14px] border border-[#A86F0A]/25 bg-[#FCF4E3] p-3.5 text-[13px] text-[#7A5B00] space-y-1">
          <div className="font-extrabold capitalize text-[#161311]">{featureName}</div>
          <p className="m-0">
            {activePayload.upgradePrompt ||
              activePayload.detail ||
              'You have reached the active quota limit on your current plan.'}
          </p>
          {activePayload.usedCount !== undefined && activePayload.limitValue !== undefined ? (
            <div className="text-[12px] font-bold tabular-nums pt-1">
              Usage: {activePayload.usedCount} / {String(activePayload.limitValue)}
              {activePayload.resetAt
                ? ` · Resets ${new Date(activePayload.resetAt).toLocaleDateString('en-IN')}`
                : ''}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[40px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold text-[#161311] hover:border-[#161311]"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              handleClose();
              router.push('/membership?tab=plans');
            }}
            className="min-h-[40px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] hover:bg-[#F4C832] text-[12.5px] font-extrabold text-[#161311] shadow-[0_2px_0_#161311] inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upgrade Plan →</span>
          </button>
        </div>
      </div>
    </ProfileModal>
  );
}
