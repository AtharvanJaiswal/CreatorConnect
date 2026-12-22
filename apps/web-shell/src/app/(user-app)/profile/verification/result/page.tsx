'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SocialVerificationListResponse } from '@creatorconnect/contracts';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../../providers/auth-provider';
import {
  profileService,
  type VerificationStatusResponse,
} from '../../../../../lib/profile-service';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { ProfilePageHeader } from '../../../../../components/profile/ProfileHeader';

export default function VerificationResultPage() {
  const router = useRouter();
  const { accessToken } = useAuth();

  const [statusData, setStatusData] = useState<VerificationStatusResponse | null>(null);
  const [socialData, setSocialData] = useState<SocialVerificationListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    Promise.all([
      profileService.getVerificationStatus(accessToken),
      profileService.listSocialVerifications(accessToken).catch(() => null),
    ])
      .then(([statusRes, socialRes]) => {
        if (!active) return;
        setStatusData(statusRes);
        setSocialData(socialRes);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load verification decision.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken]);

  const latestReq = socialData?.verifications?.[0];
  const isApproved = Boolean(
    statusData?.state === 'APPROVED' || statusData?.isVerified || socialData?.isCreatorVerified,
  );
  const isUnderReview = statusData?.state === 'UNDER_REVIEW';
  const attemptsLeft =
    statusData?.attemptsRemaining ?? Math.max(0, 3 - (latestReq?.attemptsCount ?? 0));
  const reviewerNote = statusData?.decisionReason || latestReq?.decisionReason;

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Verification / Decision"
        title="Verification Decision"
        subtitle="Real-time Level 2 verification status and reviewer feedback."
      />

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Checking verification outcome…</span>
        </div>
      ) : isApproved ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-8 text-center max-w-lg mx-auto shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
          <div className="w-14 h-14 rounded-full bg-[#EAF7F0] text-[#2E9E6B] grid place-items-center text-[26px] font-black mx-auto mb-3">
            ✓
          </div>
          <h2 className="text-[20px] font-black text-[#14110F] mb-2">
            You&apos;re Level 2 Verified!
          </h2>
          <p className="text-[13px] text-[#6F675E] mb-5">
            Your Verified badge is live across CreatorConnect and daily message requests are now
            20/day.
          </p>
          <AuthButton variant="primary" onClick={() => router.push('/dashboard')}>
            Go to Dashboard →
          </AuthButton>
        </div>
      ) : isUnderReview ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-7 max-w-lg mx-auto shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
          <span className="inline-flex px-3 py-1 rounded-full bg-[#FFF8E6] text-[#C98A16] text-[11.5px] font-bold mb-3">
            Under Review · ~48h SLA
          </span>
          <h2 className="text-[19px] font-black text-[#14110F] mb-2">
            Submission received for review
          </h2>
          <p className="text-[13px] text-[#6F675E] mb-5">
            {statusData?.submittedAccount
              ? `Account ${statusData.submittedAccount} is currently queued for verification review.`
              : 'Your verification request is queued for trust team review.'}
          </p>
          <AuthButton variant="outline" onClick={() => router.push('/profile/setup')}>
            ← Back to Profile Setup
          </AuthButton>
        </div>
      ) : (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-7 max-w-lg mx-auto shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
          <span className="inline-flex px-3 py-1 rounded-full bg-[#FDF0EE] text-[#D8483C] text-[11.5px] font-bold mb-3">
            Changes Needed · {attemptsLeft} of 3 attempts left
          </span>
          <h2 className="text-[19px] font-black text-[#14110F] mb-2">
            {statusData?.state === 'NOT_STARTED'
              ? 'Verification not submitted yet'
              : 'Bio code or proof needs attention'}
          </h2>
          <div className="rounded-[13px] bg-[#FDF0EE] px-4 py-3 text-[12.5px] text-[#14110F] mb-5">
            <strong>Reviewer note:</strong>{' '}
            {reviewerNote ||
              'Ensure your verification code is visible on your public profile bio or upload clear business documents before resubmitting.'}
          </div>
          <AuthButton
            variant="primary"
            onClick={() => router.push('/profile/verification/request')}
          >
            Fix &amp; Resubmit →
          </AuthButton>
        </div>
      )}
    </div>
  );
}
