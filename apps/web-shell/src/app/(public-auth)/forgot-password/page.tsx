'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../components/auth/SplitAuthLayout';
import { AuthTextField } from '../../../components/auth/AuthTextField';
import { AuthButton } from '../../../components/auth/AuthButton';
import { isValidEmail } from '../../../lib/auth-validation';

/**
 * WEB-12: Forgot Password
 */
export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const emailError = touched && !isValidEmail(email) ? 'Enter a valid email address.' : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setErrorMsg(null);
    if (!isValidEmail(email)) return;

    setIsSubmitting(true);
    try {
      const res = await requestPasswordReset(email);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setSent(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[420px]">
      <div className="w-[42px] h-[42px] rounded-[12px] bg-[#FFF8DF] border border-[#F2D874] flex items-center justify-center mb-3.5 text-[#14110F]">
        <Lock className="w-[18px] h-[18px]" aria-hidden="true" />
      </div>

      <h1 className="text-[24px] font-black tracking-[-0.02em] leading-[1.1] text-[#14110F]">
        Forgot your <em className="font-auth-serif-italic text-[28px]">password?</em>
      </h1>

      <p className="text-[12.5px] text-[#6F675E] mt-2 mb-5 leading-relaxed">
        Enter your registered email address and we&apos;ll send you a reset link.
      </p>

      {sent ? (
        <div
          role="status"
          className="rounded-[16px] border border-[#BEE4D0] bg-[#E8F5EE] p-4 text-[12.5px] font-semibold text-[#2E9E6B] mb-5"
        >
          If an account exists for <strong>{email.trim().toLowerCase()}</strong>, a reset link has
          been sent to your inbox.
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <AuthTextField
            id="forgot-email"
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
            onBlur={() => setTouched(true)}
            error={errorMsg || emailError}
            required
          />

          <AuthButton type="submit" variant="primary" fullWidth loading={isSubmitting}>
            Send Reset Link
          </AuthButton>
        </form>
      )}

      <div className="text-center mt-4">
        <Link
          href="/login"
          className="inline-flex items-center justify-center text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] transition-colors"
        >
          ← Back to Login
        </Link>
      </div>
    </CenteredAuthStage>
  );
}
