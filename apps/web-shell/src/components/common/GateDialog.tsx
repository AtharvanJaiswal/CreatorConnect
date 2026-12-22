'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Lock, ShieldAlert, Sparkles } from 'lucide-react';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';

export type GateKind =
  | 'L1_PROFILE' // DLG-20
  | 'L2_VERIFICATION' // DLG-21
  | 'PLAN_LIMIT' // DLG-36
  | 'UNDER_18' // DLG-04
  | 'SUSPENDED' // DLG-05
  | 'BRAND_PORTFOLIO_LOCK'; // F01-F02 Brand guard

export interface GateDialogProps {
  isOpen: boolean;
  kind: GateKind;
  missingItems?: string[] | undefined;
  detailText?: string | undefined;
  primaryHref?: string | undefined;
  onClose: () => void;
  onPrimaryAction?: (() => void) | undefined;
}

const GATE_COPY: Record<
  GateKind,
  {
    title: string;
    description: string;
    ctaLabel: string;
    secondaryLabel: string;
    defaultHref: string;
  }
> = {
  L1_PROFILE: {
    title: 'Complete your profile first',
    description: 'Complete your Level 1 profile details before applying or sending pitches.',
    ctaLabel: 'Complete profile',
    secondaryLabel: 'Later',
    defaultHref: '/profile/setup',
  },
  L2_VERIFICATION: {
    title: 'Verification required',
    description:
      'Verify your account to unlock Level 2 publishing, brand hiring, and boosted limits.',
    ctaLabel: 'Start verification',
    secondaryLabel: 'Later',
    defaultHref: '/profile/verification',
  },
  PLAN_LIMIT: {
    title: 'Plan limit reached',
    description: 'You reached your current plan quota limit returned by the backend.',
    ctaLabel: 'Manage items',
    secondaryLabel: 'Close',
    defaultHref: '/brand/briefs',
  },
  UNDER_18: {
    title: '18+ Age Requirement',
    description: 'CreatorConnect is strictly for users 18 years and older. Nothing was saved.',
    ctaLabel: 'Close',
    secondaryLabel: '',
    defaultHref: '/',
  },
  SUSPENDED: {
    title: 'Account suspended',
    description: 'Your account cannot access normal workspace features right now.',
    ctaLabel: 'View details',
    secondaryLabel: 'Close',
    defaultHref: '/account/blocked',
  },
  BRAND_PORTFOLIO_LOCK: {
    title: 'Worker portfolio not available for Brands',
    description:
      'Personal portfolio showcases belong to Creator, Professional, and Podcaster accounts.',
    ctaLabel: 'Go to Brand Home',
    secondaryLabel: 'Close',
    defaultHref: '/brand/home',
  },
};

export function GateDialog({
  isOpen,
  kind,
  missingItems,
  detailText,
  primaryHref,
  onClose,
  onPrimaryAction,
}: GateDialogProps) {
  const router = useRouter();
  const cfg = GATE_COPY[kind];
  const targetHref = primaryHref || cfg.defaultHref;

  const icon =
    kind === 'SUSPENDED' || kind === 'UNDER_18' ? (
      <ShieldAlert className="w-5 h-5 text-[#D8483C]" aria-hidden="true" />
    ) : kind === 'BRAND_PORTFOLIO_LOCK' || kind === 'L2_VERIFICATION' ? (
      <Lock className="w-5 h-5 text-[#C98A16]" aria-hidden="true" />
    ) : kind === 'PLAN_LIMIT' ? (
      <Sparkles className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
    ) : (
      <AlertTriangle className="w-5 h-5 text-[#C98A16]" aria-hidden="true" />
    );

  const handlePrimary = () => {
    if (onPrimaryAction) {
      onPrimaryAction();
      return;
    }
    onClose();
    if (kind !== 'UNDER_18') {
      router.push(targetHref);
    }
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title={cfg.title}
      description={detailText || cfg.description}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] p-3">
          {icon}
          <div className="text-[12px] text-[#6F675E] space-y-1">
            {missingItems && missingItems.length > 0 ? (
              <ul className="list-disc pl-4 font-semibold text-[#14110F] space-y-0.5">
                {missingItems.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            ) : (
              <span>Follow the guided action below to continue cleanly.</span>
            )}
          </div>
        </div>

        <div className="flex gap-2">
          {cfg.secondaryLabel ? (
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={onClose}
            >
              {cfg.secondaryLabel}
            </AuthButton>
          ) : null}
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            className="flex-[1.4]"
            onClick={handlePrimary}
          >
            {cfg.ctaLabel}
          </AuthButton>
        </div>
      </div>
    </ProfileModal>
  );
}
