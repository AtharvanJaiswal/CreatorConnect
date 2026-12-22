'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../../components/auth/SplitAuthLayout';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ProfileModal } from '../../../../components/profile/ProfileModal';
import {
  clearBlockedAccountInfo,
  readBlockedAccountInfo,
  type BlockedAccountInfo,
} from '../../../../lib/onboarding-session';

/**
 * B10: Account Blocked Notice (SUSPENDED or DEACTIVATED) + DLG-99 Appeal sheet.
 */
export default function AccountBlockedPage() {
  const router = useRouter();
  const { accessToken, signOut } = useAuth();
  const [info, setInfo] = useState<BlockedAccountInfo | null>(null);
  const [appealOpen, setAppealOpen] = useState(false);
  const [appealText, setAppealText] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);
  const [appealResult, setAppealResult] = useState<string | null>(null);
  const [appealError, setAppealError] = useState<string | null>(null);

  useEffect(() => {
    setInfo(readBlockedAccountInfo());
  }, []);

  const isDeactivated = info?.status === 'DEACTIVATED';

  const handleSubmitAppeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (appealText.trim().length < 10) {
      setAppealError('Enter at least 10 characters explaining your appeal.');
      return;
    }

    if (!accessToken) {
      setAppealError(
        'No active appeal endpoint session token is available; please sign in or email support@creatorconnect.in with your registered account email.',
      );
      return;
    }

    setSubmittingAppeal(true);
    setAppealError(null);
    try {
      const res = await fetch('/api/v1/support/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          subject: 'Account Suspension Appeal (B10 / DLG-99)',
          category: 'SAFETY_APPEAL',
          message: appealText.trim().slice(0, 1000),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(
          err.detail ||
            'Support ticket endpoint unavailable while account is suspended. Please contact support@creatorconnect.in.',
        );
      }
      setAppealOpen(false);
      setAppealText('');
      setAppealResult('Appeal submitted. A different reviewer will inspect your case.');
    } catch (err: unknown) {
      setAppealError(err instanceof Error ? err.message : 'Unable to submit appeal.');
    } finally {
      setSubmittingAppeal(false);
    }
  };

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[460px]">
      <div className="w-12 h-12 rounded-[16px] bg-[#FDECEB] text-[#D8483C] grid place-items-center mb-4">
        <ShieldAlert className="w-6 h-6" aria-hidden="true" />
      </div>

      <h1 className="text-[24px] font-black text-[#14110F]">
        {isDeactivated ? 'Account Deactivated' : 'Account Suspended'}
      </h1>
      <p className="text-[13px] text-[#6F675E] mt-1.5 mb-4">
        {isDeactivated
          ? 'Your account is currently paused. You can reactivate it at any time.'
          : 'Access to your workspace is currently restricted under CreatorConnect safety rules.'}
      </p>

      <div className="rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5] p-4 space-y-2 text-[12.5px] mb-5">
        <div className="flex justify-between gap-2">
          <span className="text-[#6F675E]">Status</span>
          <strong className="text-[#D8483C]">{info?.status || 'SUSPENDED'}</strong>
        </div>
        <div className="text-[#6F675E] pt-1 border-t border-[#E7E0D5]">
          {info?.detail || 'No additional moderation detail was returned by the backend.'}
        </div>
      </div>

      {appealResult ? (
        <div className="mb-4 rounded-[12px] bg-[#E7F6EE] border border-[#B6E09B] p-3 text-[12.5px] font-semibold text-[#2E9E6B]">
          {appealResult}
        </div>
      ) : null}

      <div className="space-y-2.5">
        {isDeactivated ? (
          <AuthButton
            type="button"
            variant="primary"
            fullWidth
            onClick={() => router.push('/account/reactivate')}
          >
            Reactivate Account →
          </AuthButton>
        ) : (
          <AuthButton type="button" variant="primary" fullWidth onClick={() => setAppealOpen(true)}>
            Submit Appeal (DLG-99)
          </AuthButton>
        )}

        <AuthButton
          type="button"
          variant="outline"
          fullWidth
          onClick={async () => {
            clearBlockedAccountInfo();
            await signOut();
            router.replace('/login');
          }}
        >
          Back to Login
        </AuthButton>

        <div className="text-center pt-1">
          <Link href="/" className="text-[12px] font-bold text-[#6F675E] underline">
            Return Home
          </Link>
        </div>
      </div>

      <ProfileModal
        isOpen={appealOpen}
        onClose={() => setAppealOpen(false)}
        title="Submit Appeal"
        description="Explain why this decision should be reviewed (max 1,000 characters). A different moderator handles appeals."
      >
        <form onSubmit={handleSubmitAppeal} className="space-y-3">
          <textarea
            rows={4}
            maxLength={1000}
            value={appealText}
            onChange={(e) => {
              setAppealText(e.target.value);
              setAppealError(null);
            }}
            placeholder="Share context for the review team…"
            className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
          />

          {appealError ? (
            <div
              role="alert"
              className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
            >
              {appealError}
            </div>
          ) : null}

          <div className="flex gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => setAppealOpen(false)}
            >
              Cancel
            </AuthButton>
            <AuthButton
              type="submit"
              variant="primary"
              size="sm"
              className="flex-1"
              disabled={submittingAppeal}
            >
              {submittingAppeal ? 'Submitting…' : 'Submit appeal'}
            </AuthButton>
          </div>
        </form>
      </ProfileModal>
    </CenteredAuthStage>
  );
}
