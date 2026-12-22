'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService, type VerificationStatusResponse } from '../../../../lib/profile-service';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';

export default function VerificationCentrePage() {
  const router = useRouter();
  const { accessToken } = useAuth();

  const [statusData, setStatusData] = useState<VerificationStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    profileService
      .getVerificationStatus(accessToken)
      .then((res) => {
        if (active) {
          setStatusData(res);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load verification status.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken]);

  const currentState = statusData?.state || 'NOT_STARTED';
  const isUnderReview = currentState === 'UNDER_REVIEW';
  const isApproved = currentState === 'APPROVED' || Boolean(statusData?.isVerified);
  const needsChanges = currentState === 'CHANGES_REQUIRED' || currentState === 'REJECTED';

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Verification"
        title="Verification Centre"
        subtitle="Earn the Level 2 Verified badge to build trust and unlock 20 daily message requests."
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
          <span>Loading verification status…</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
            <span className="inline-flex px-3 py-1 rounded-full bg-[#C9B6F7]/25 text-[#4A377D] text-[11.5px] font-bold mb-3">
              {isApproved ? 'Verified' : needsChanges ? 'Action Required' : 'Not Started'}
            </span>
            <h2 className="text-[18px] font-black text-[#14110F] mb-3">
              Unlock Level 2 Verified Badge
            </h2>
            <div className="space-y-2 text-[13px] text-[#14110F] mb-5">
              <div>
                <strong>✓ Verified Badge:</strong> Highlighted across search &amp; applications.
              </div>
              <div>
                <strong>✓ 4× Daily Outreach:</strong> Raises daily requests from 5 to 20.
              </div>
              <div>
                <strong>✓ ~48 Hour Review:</strong> Up to 3 attempts every 30 days.
              </div>
            </div>

            {isApproved || needsChanges ? (
              <AuthButton
                variant="primary"
                onClick={() => router.push('/profile/verification/result')}
              >
                View Decision →
              </AuthButton>
            ) : (
              <AuthButton
                variant="primary"
                onClick={() => router.push('/profile/verification/request')}
              >
                Start Verification →
              </AuthButton>
            )}
          </div>

          <div className="bg-[#F2ECE1] border border-[#E7E0D5] rounded-[20px] p-6">
            <span className="inline-flex px-3 py-1 rounded-full bg-[#FFF8E6] text-[#C98A16] text-[11.5px] font-bold mb-3">
              {isUnderReview ? 'Under Review · ~48h SLA' : 'Review Timeline · ~48h SLA'}
            </span>
            <h2 className="text-[18px] font-black text-[#14110F] mb-2">
              {isUnderReview ? 'Review in Progress' : 'How Review Works'}
            </h2>
            <p className="text-[12.5px] text-[#6F675E] mb-4">
              {isUnderReview
                ? `Submitted${statusData?.submittedAccount ? ` for ${statusData.submittedAccount}` : ''}. Keep your verification code in your bio until our trust team completes the check.`
                : 'Submit your bio code or official business documents for review by our trust team.'}
            </p>
            <div className="space-y-2 text-[12.5px] text-[#14110F]">
              <div>
                <strong>{isUnderReview || isApproved ? '✓' : '○'} Submitted</strong>
                {statusData?.submittedAt
                  ? ` — ${new Date(statusData.submittedAt).toLocaleString()}`
                  : ''}
              </div>
              <div>
                <strong>{isUnderReview ? '●' : isApproved ? '✓' : '○'} In Review</strong> — Checking
                account ownership
              </div>
              <div className={isApproved ? 'text-[#2E9E6B] font-bold' : 'text-[#A39A8F]'}>
                {isApproved
                  ? '✓ Decision — Level 2 Approved'
                  : '○ Decision — Expected within 48 hours'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
