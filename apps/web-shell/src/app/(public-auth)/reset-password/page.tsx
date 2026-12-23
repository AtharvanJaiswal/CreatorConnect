'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../components/auth/SplitAuthLayout';
import { AuthTextField } from '../../../components/auth/AuthTextField';
import { AuthButton } from '../../../components/auth/AuthButton';
import { PasswordStrengthMeter } from '../../../components/auth/PasswordStrengthMeter';
import { scorePasswordStrength } from '../../../lib/auth-validation';

/**
 * WEB-13: Reset Password
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const { updatePassword } = useAuth();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<{ password?: boolean; confirm?: boolean }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [linkExpired, setLinkExpired] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const raw = `${window.location.search}&${window.location.hash}`;
    if (
      raw.includes('otp_expired') ||
      raw.includes('access_denied') ||
      raw.toLowerCase().includes('expired')
    ) {
      setLinkExpired(true);
    }
  }, []);

  const strength = scorePasswordStrength(password);
  const passwordError =
    touched.password && (!strength.rules.minLength8 || !strength.rules.hasNumber)
      ? 'Password must be at least 8 characters and include a number.'
      : null;
  const confirmError =
    touched.confirm && password !== confirmPassword ? 'Passwords do not match.' : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ password: true, confirm: true });
    setErrorMsg(null);

    if (!strength.rules.minLength8 || !strength.rules.hasNumber || password !== confirmPassword) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await updatePassword(password);
      if (res.error) {
        if (/expired|invalid.*session|token/i.test(res.error)) {
          setLinkExpired(true);
        }
        setErrorMsg(res.error);
        return;
      }
      router.replace('/login');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (linkExpired) {
    return (
      <CenteredAuthStage cardMaxWidthClass="max-w-[420px]">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FFF5DD] text-[#C98A16] grid place-items-center mx-auto">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <h1 className="text-[22px] font-black text-[#14110F]">Reset link expired</h1>
          <p className="text-[13px] text-[#6F675E]">
            This password reset link is invalid or has expired. Request a new link to continue.
          </p>
          <div className="flex flex-col gap-2 pt-1">
            <Link
              href="/forgot-password"
              className="w-full h-11 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[#14110F] font-extrabold text-[13px] flex items-center justify-center"
            >
              Request New Reset Link
            </Link>
            <Link
              href="/login"
              className="text-[12px] font-bold text-[#6F675E] hover:text-[#14110F] underline"
            >
              Back to Login
            </Link>
          </div>
        </div>
      </CenteredAuthStage>
    );
  }

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[420px]">
      <h1 className="text-[24px] font-black tracking-[-0.02em] leading-[1.1] text-[#14110F]">
        Create new <em className="font-auth-serif-italic text-[28px]">password</em>
      </h1>
      <p className="text-[12.5px] text-[#6F675E] mt-1.5 mb-5">
        Your new password must be different from previous ones.
      </p>

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <AuthTextField
            id="reset-new-password"
            name="new-password"
            label="New password"
            type="password"
            autoComplete="new-password"
            showPasswordToggle
            placeholder="Enter new password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrorMsg(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
            error={passwordError}
            required
          />
          <PasswordStrengthMeter password={password} />
        </div>

        <AuthTextField
          id="reset-confirm-password"
          name="confirm-password"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          showPasswordToggle
          placeholder="Confirm new password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
          error={confirmError}
          required
        />

        <AuthButton type="submit" variant="primary" fullWidth loading={isSubmitting}>
          Reset Password
        </AuthButton>
      </form>
    </CenteredAuthStage>
  );
}
