'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Mail } from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../components/auth/SplitAuthLayout';
import { AuthButton } from '../../../components/auth/AuthButton';
import { clearPendingEmail, readPendingEmail } from '../../../lib/onboarding-session';

const RESEND_COOLDOWN_MS = 30_000;

function VerifyEmailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { resendVerificationEmail } = useAuth();

  const [email, setEmail] = useState('');
  const [resendDeadlineMs, setResendDeadlineMs] = useState<number>(
    () => Date.now() + RESEND_COOLDOWN_MS,
  );
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [isResending, setIsResending] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const resolved = searchParams.get('email') || readPendingEmail() || '';
    setEmail(resolved);
  }, [searchParams]);

  useEffect(() => {
    const tick = () => {
      setSecondsLeft(Math.max(0, Math.ceil((resendDeadlineMs - Date.now()) / 1000)));
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [resendDeadlineMs]);

  const handleResend = async () => {
    if (!email || secondsLeft > 0 || isResending) return;
    setIsResending(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await resendVerificationEmail(email);
      if (res.error) {
        setErrorMsg(res.error);
        return;
      }
      setResendDeadlineMs(Date.now() + RESEND_COOLDOWN_MS);
      setStatusMsg('Verification email resent. Please check your inbox and spam folder.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[420px]">
      <div className="text-center">
        <div className="cc-anim-float relative w-[68px] h-[68px] rounded-[20px] bg-[#A6CCF7] mx-auto mb-4 flex items-center justify-center">
          <Mail className="w-7 h-7 text-[#14110F]" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute -top-1.5 -right-1.5 w-[22px] h-[22px] rounded-full bg-[#FFD64A] border-[2.5px] border-white"
          />
        </div>

        <h1 className="text-[25px] font-black tracking-[-0.02em] text-[#14110F]">
          Check your <em className="font-auth-serif-italic text-[29px]">email</em>
        </h1>

        <p className="text-[13px] text-[#6F675E] mt-2 mb-3.5 leading-relaxed">
          We&apos;ve sent a verification link to
          <br />
          <strong className="text-[#14110F]">{email || 'your registered email'}</strong>
        </p>

        <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FBF2DE] text-[#C98A16] text-[10.5px] font-extrabold mb-5">
          Link expires in 24 hours
        </span>

        {statusMsg ? (
          <p className="mb-3 text-[12px] font-semibold text-[#2E9E6B]">{statusMsg}</p>
        ) : null}
        {errorMsg ? (
          <p role="alert" className="mb-3 text-[12px] font-semibold text-[#D8483C]">
            {errorMsg}
          </p>
        ) : null}

        <div className="space-y-2.5">
          <AuthButton variant="primary" fullWidth onClick={() => router.push('/login')}>
            Continue to Login
          </AuthButton>

          <AuthButton
            variant="ghost"
            size="sm"
            fullWidth
            disabled={!email || secondsLeft > 0 || isResending}
            onClick={handleResend}
          >
            {secondsLeft > 0 ? `Resend email (${secondsLeft}s)` : 'Resend email'}
          </AuthButton>
        </div>

        <p className="text-[11.5px] text-[#A39A8F] mt-3">
          Wrong address?{' '}
          <button
            type="button"
            onClick={() => {
              clearPendingEmail();
              router.push('/signup/email');
            }}
            className="font-extrabold text-[#14110F] underline underline-offset-2"
          >
            Change email
          </button>
        </p>
      </div>
    </CenteredAuthStage>
  );
}

/**
 * WEB-09: Email Verification Sent
 */
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailInner />
    </Suspense>
  );
}
