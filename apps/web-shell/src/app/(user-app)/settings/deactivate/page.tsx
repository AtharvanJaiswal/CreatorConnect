'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { settingsService } from '../../../../lib/settings-service';
import { SettingsShell } from '../../../../components/settings/SettingsShell';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function DeactivateAccountSettingsPage() {
  const router = useRouter();
  const { accessToken, signOut } = useAuth();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleDeactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !confirmed) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await settingsService.deactivateAccount(reason, accessToken);
      await signOut();
      router.replace('/login?deactivated=1');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to deactivate account.');
      setSubmitting(false);
    }
  };

  return (
    <SettingsShell
      title="Deactivate Account"
      subtitle="Temporarily pause your CreatorPeep profile. Your work history, chats, and settlements stay preserved."
      badge="LIFECYCLE"
    >
      <form
        onSubmit={handleDeactivate}
        className="bg-white border-[1.5px] border-[#EED096] rounded-[24px] p-5 sm:p-6 shadow-[0_4px_18px_rgba(20,17,15,0.04)] space-y-5"
      >
        <div className="rounded-[16px] border border-[#EED096] bg-[#FFF9EC] p-4 flex items-start gap-3 text-[12.5px] text-[#6E5118]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#C98A16]" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-black text-[#14110F]">What happens when you deactivate</div>
            <p>
              Your profile is hidden from Discover and public recommendations immediately, and your
              active session will sign out. You can reactivate later when signing back in.
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="deactivate-reason"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
          >
            Reason (optional)
          </label>
          <textarea
            id="deactivate-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Taking a break between shoots, managing too many requests..."
            className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
          />
        </div>

        <label className="flex items-start gap-3 rounded-[14px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 cursor-pointer text-[13px] font-bold text-[#14110F]">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#14110F] shrink-0"
          />
          <span>I understand my profile will be hidden and I will be signed out now.</span>
        </label>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] font-bold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <AuthButton
            type="submit"
            variant="dark"
            size="md"
            loading={submitting}
            disabled={!confirmed}
          >
            Deactivate My Account
          </AuthButton>
        </div>
      </form>
    </SettingsShell>
  );
}
