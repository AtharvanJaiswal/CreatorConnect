'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Smartphone } from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../components/auth/SplitAuthLayout';
import { OtpInput } from '../../../components/auth/OtpInput';
import { AuthButton } from '../../../components/auth/AuthButton';
import { OtpLimitReachedDialog } from '../../../components/ui/auth-dialogs';
import { isRateLimitedOtpError, normalizeIndianPhone } from '../../../lib/auth-validation';
import { resolvePostLoginRoute } from '../../../lib/auth-redirect';
import {
  clearOtpLockout,
  clearPendingPhone,
  readOtpLockoutUntil,
  readPendingPhone,
  readPreferredRole,
  saveOtpLockoutUntil,
} from '../../../lib/onboarding-session';

const RESEND_COOLDOWN_MS = 30_000;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

/**
 * WEB-07 / WEB-07b: 6-digit SMS OTP Verification & Error Shake State
 */
function VerifyOtpInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { verifyMobileOtp, sendMobileOtp } = useAuth();

  const rawParamPhone = searchParams.get('phone') || '';
  const [phoneE164, setPhoneE164] = useState<string>('');
  const [code, setCode] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState(3);
  const [shakeKey, setShakeKey] = useState(0);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [rateLimitedOpen, setRateLimitedOpen] = useState(false);
  const [lockoutSecondsLeft, setLockoutSecondsLeft] = useState(0);
  const [resendDeadlineMs, setResendDeadlineMs] = useState<number>(
    () => Date.now() + RESEND_COOLDOWN_MS,
  );
  const [secondsLeft, setSecondsLeft] = useState(30);

  useEffect(() => {
    const resolved = normalizeIndianPhone(rawParamPhone) || readPendingPhone();
    if (resolved) {
      setPhoneE164(resolved);
    }
    const existingLockout = readOtpLockoutUntil();
    if (existingLockout > Date.now()) {
      setRateLimitedOpen(true);
    }
  }, [rawParamPhone]);

  useEffect(() => {
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((resendDeadlineMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      const lockoutUntil = readOtpLockoutUntil();
      const lockSec = lockoutUntil > Date.now() ? Math.ceil((lockoutUntil - Date.now()) / 1000) : 0;
      setLockoutSecondsLeft(lockSec);
      if (lockSec === 0 && lockoutUntil > 0) {
        clearOtpLockout();
      }
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [resendDeadlineMs]);

  const handleVerify = useCallback(
    async (submittedCode: string) => {
      if (!phoneE164) {
        router.push('/signup/mobile');
        return;
      }
      if (submittedCode.length !== 6) {
        setErrorMsg('Enter the 6-digit verification code.');
        setShakeKey((k) => k + 1);
        return;
      }

      setIsVerifying(true);
      setErrorMsg(null);
      try {
        const res = await verifyMobileOtp(
          phoneE164,
          submittedCode,
          readPreferredRole() || undefined,
        );
        if (res.error) {
          if (isRateLimitedOtpError(res.error, res.status)) {
            saveOtpLockoutUntil(Date.now() + LOCKOUT_DURATION_MS);
            setRateLimitedOpen(true);
            return;
          }
          const nextAttempts = Math.max(0, attemptsRemaining - 1);
          setAttemptsRemaining(nextAttempts);
          if (nextAttempts === 0) {
            saveOtpLockoutUntil(Date.now() + LOCKOUT_DURATION_MS);
            setRateLimitedOpen(true);
            return;
          }
          setErrorMsg("That code isn't correct. Please try again.");
          setShakeKey((k) => k + 1);
          return;
        }

        clearOtpLockout();
        clearPendingPhone();
        router.replace(
          resolvePostLoginRoute({
            roles: res.user?.roles,
            isNewUser: res.isNewUser,
          }),
        );
      } finally {
        setIsVerifying(false);
      }
    },
    [phoneE164, router, verifyMobileOtp],
  );

  const handleResend = async () => {
    if (!phoneE164 || secondsLeft > 0 || isResending) return;
    setIsResending(true);
    setErrorMsg(null);
    try {
      const res = await sendMobileOtp(phoneE164);
      if (res.error) {
        if (isRateLimitedOtpError(res.error, res.status)) {
          saveOtpLockoutUntil(Date.now() + LOCKOUT_DURATION_MS);
          setRateLimitedOpen(true);
          return;
        }
        setErrorMsg(res.error);
        return;
      }
      setResendDeadlineMs(Date.now() + RESEND_COOLDOWN_MS);
    } finally {
      setIsResending(false);
    }
  };

  return (
    <>
      <CenteredAuthStage cardMaxWidthClass="max-w-[420px]">
        <div
          className={`w-[42px] h-[42px] rounded-[12px] flex items-center justify-center mb-3.5 ${
            errorMsg ? 'bg-[#FDECEB] text-[#D8483C]' : 'bg-[#B6E09B] text-[#14110F]'
          }`}
        >
          {errorMsg ? (
            <span className="font-black text-base" aria-hidden="true">
              !
            </span>
          ) : (
            <Smartphone className="w-[18px] h-[18px]" aria-hidden="true" />
          )}
        </div>

        <h1 className="text-[24px] font-black tracking-[-0.02em] leading-[1.1] text-[#14110F]">
          Verify your <em className="font-auth-serif-italic text-[28px]">number</em>
        </h1>

        <p className="text-[12.5px] text-[#6F675E] mt-1.5 mb-2">
          Enter the 6-digit code sent to{' '}
          <strong className="text-[#14110F]">{phoneE164 || '+91 ••••• •••••'}</strong> ·{' '}
          <button
            type="button"
            onClick={() => router.push('/signup/mobile')}
            className="font-bold text-[#14110F] underline underline-offset-2"
          >
            Change
          </button>
        </p>

        <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FBF2DE] text-[#C98A16] text-[10.5px] font-extrabold mb-4">
          Code valid for 5 minutes
        </span>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleVerify(code);
          }}
          className="space-y-4"
        >
          <OtpInput
            value={code}
            onChange={setCode}
            onKeyInteraction={() => {
              if (errorMsg) setErrorMsg(null);
            }}
            error={errorMsg}
            shakeKey={shakeKey}
            disabled={isVerifying}
          />

          {errorMsg ? (
            <p className="text-center text-[11.5px] text-[#A39A8F]">
              {attemptsRemaining} {attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining
            </p>
          ) : null}

          <div className="text-center text-[12px] text-[#A39A8F]">
            {secondsLeft > 0 ? (
              <span>
                Resend code in{' '}
                <strong className="text-[#14110F] font-auth-mono">
                  00:{String(secondsLeft).padStart(2, '0')}
                </strong>
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResend}
                disabled={isResending}
                className="font-extrabold text-[#14110F] underline underline-offset-2 disabled:opacity-50"
              >
                {isResending ? 'Sending new code…' : 'Resend verification code'}
              </button>
            )}
          </div>

          <AuthButton type="submit" variant="primary" fullWidth loading={isVerifying}>
            Verify
          </AuthButton>
        </form>
      </CenteredAuthStage>

      <OtpLimitReachedDialog
        isOpen={rateLimitedOpen}
        onClose={() => setRateLimitedOpen(false)}
        lockoutSecondsLeft={lockoutSecondsLeft}
        onChangeNumber={() => router.push('/signup/mobile')}
      />
    </>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense fallback={null}>
      <VerifyOtpInner />
    </Suspense>
  );
}
