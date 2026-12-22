'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../providers/auth-provider';
import { SplitAuthLayout } from '../../../../components/auth/SplitAuthLayout';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { PasswordStrengthMeter } from '../../../../components/auth/PasswordStrengthMeter';
import { AccountExistsDialog } from '../../../../components/ui/auth-dialogs';
import {
  isDuplicateAccountError,
  isValidEmail,
  scorePasswordStrength,
} from '../../../../lib/auth-validation';
import { readPreferredRole, savePendingEmail } from '../../../../lib/onboarding-session';

/**
 * WEB-08: Register — Email & Password
 */
export default function SignupEmailPage() {
  const router = useRouter();
  const { signUp } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<{
    email?: boolean;
    password?: boolean;
    confirm?: boolean;
  }>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateEmail, setDuplicateEmail] = useState<string | null>(null);

  const emailValid = isValidEmail(email);
  const strength = scorePasswordStrength(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const emailError = touched.email && !emailValid ? 'Enter a valid email address.' : null;
  const passwordError =
    touched.password && (!strength.rules.minLength8 || !strength.rules.hasNumber)
      ? 'Password must be at least 8 characters and include a number.'
      : null;
  const confirmError =
    touched.confirm && password !== confirmPassword ? 'Passwords do not match.' : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ email: true, password: true, confirm: true });
    setErrorMsg(null);

    if (!emailValid || !strength.rules.minLength8 || !strength.rules.hasNumber || !passwordsMatch) {
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await signUp(cleanEmail, password, readPreferredRole() || undefined);
      if (res.error) {
        if (isDuplicateAccountError(res.error, res.status)) {
          setDuplicateEmail(cleanEmail);
          return;
        }
        setErrorMsg(res.error);
        return;
      }

      savePendingEmail(cleanEmail);
      router.push(`/verify-email?email=${encodeURIComponent(cleanEmail)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <SplitAuthLayout
        heroBgClass="bg-[#F2ECE1]"
        heroFooter="Prefer mobile? Switch anytime."
        heroContent={
          <div>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#14110F] text-[#FFD64A] text-[10px] font-extrabold tracking-wider uppercase mb-3">
              LIVE STRENGTH CHECK
            </span>
            <h2 className="text-[26px] sm:text-[30px] font-black leading-[1.12] tracking-[-0.02em] text-[#14110F]">
              Secure email{' '}
              <em className="font-auth-serif-italic text-[30px] sm:text-[34px]">onboarding</em>
            </h2>
            <p className="text-[13px] text-[#6F675E] mt-2.5 max-w-sm">
              Real-time password strength meter and per-rule checklist update immediately as you
              type.
            </p>
          </div>
        }
      >
        <h1 className="text-[24px] sm:text-[26px] font-black tracking-[-0.02em] text-[#14110F] mb-4">
          Sign up with <em className="font-auth-serif-italic text-[28px]">email</em>
        </h1>

        {errorMsg ? (
          <div
            role="alert"
            className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
          <AuthTextField
            id="signup-email"
            name="email"
            label="Email"
            type="email"
            autoComplete="username"
            spellCheck={false}
            placeholder="you@creatorconnect.in"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setErrorMsg(null);
            }}
            onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            error={emailError}
            required
          />

          <div>
            <AuthTextField
              id="signup-new-password"
              name="new-password"
              label="Password"
              type="password"
              autoComplete="new-password"
              showPasswordToggle
              placeholder="Create a strong password"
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
            id="signup-confirm-password"
            name="confirm-password"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            showPasswordToggle
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
            error={confirmError}
            required
          />

          <AuthButton type="submit" variant="primary" fullWidth loading={isSubmitting}>
            Create Account
          </AuthButton>
        </form>

        <p className="text-center text-[12px] text-[#6F675E] mt-4">
          Prefer mobile?{' '}
          <Link
            href="/signup/mobile"
            className="font-extrabold text-[#14110F] underline underline-offset-2"
          >
            Continue with Mobile
          </Link>
        </p>
      </SplitAuthLayout>

      <AccountExistsDialog
        isOpen={Boolean(duplicateEmail)}
        onClose={() => setDuplicateEmail(null)}
        {...(duplicateEmail ? { phoneNumber: duplicateEmail } : {})}
        onSignInPassword={() => router.push('/login')}
        onSignInOtp={() => router.push('/signup/mobile')}
      />
    </>
  );
}
