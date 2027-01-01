'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserCheck } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { createClient } from '../../../../lib/supabase';
import { CenteredAuthStage } from '../../../../components/auth/SplitAuthLayout';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { clearBlockedAccountInfo } from '../../../../lib/onboarding-session';
import { resolvePostLoginRoute } from '../../../../lib/auth-redirect';

/**
 * B11: Reactivate Deactivated Account (POST /api/v1/users/me/reactivate).
 */
export default function ReactivateAccountPage() {
  const router = useRouter();
  const { user, accessToken, refreshUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail(data.user.email);
    });
  }, []);

  const handleReactivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      let token = accessToken;
      if (!token) {
        if (!email.trim() || !password) {
          setErrorMsg('Enter your registered email and password to confirm reactivation (DLG-92).');
          setSubmitting(false);
          return;
        }
        const supabase = createClient();
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error || !data.session?.access_token) {
          setErrorMsg(error?.message || 'Unable to verify credentials.');
          setSubmitting(false);
          return;
        }
        token = data.session.access_token;
      }

      const res = await fetch('/api/v1/users/me/reactivate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ confirmation: true }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Unable to reactivate account.');
      }

      clearBlockedAccountInfo();
      await refreshUser();
      router.replace(resolvePostLoginRoute(user));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Reactivation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[430px]">
      <div className="w-12 h-12 rounded-[16px] bg-[#E7F6EE] text-[#2E9E6B] grid place-items-center mb-4">
        <UserCheck className="w-6 h-6" aria-hidden="true" />
      </div>

      <h1 className="text-[24px] font-black text-[#14110F]">Reactivate Account</h1>
      <p className="text-[13px] text-[#6F675E] mt-1.5 mb-5">
        Confirm your identity to restore your CreatorPeep profile and active workspace.
      </p>

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleReactivate} className="space-y-4">
        {!accessToken ? (
          <>
            <AuthTextField
              id="reactivate-email"
              label="Account Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              required
            />
            <AuthTextField
              id="reactivate-password"
              label="Password (DLG-92 Re-authenticate)"
              type="password"
              showPasswordToggle
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />
          </>
        ) : (
          <div className="rounded-[12px] bg-[#FAF6EF] border border-[#E7E0D5] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#14110F]">
            Signed in as {email || 'verified session'}. Ready to reactivate.
          </div>
        )}

        <AuthButton type="submit" variant="primary" fullWidth disabled={submitting}>
          {submitting ? 'Reactivating…' : 'Confirm & Reactivate Account'}
        </AuthButton>

        <div className="text-center">
          <Link href="/login" className="text-[12px] font-bold text-[#6F675E] underline">
            Back to Login
          </Link>
        </div>
      </form>
    </CenteredAuthStage>
  );
}
