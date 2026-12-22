'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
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
  const [isSubmitting, setIsSubmitting] = useState(false);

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
        setErrorMsg(res.error);
        return;
      }
      router.replace('/login');
    } finally {
      setIsSubmitting(false);
    }
  };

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
