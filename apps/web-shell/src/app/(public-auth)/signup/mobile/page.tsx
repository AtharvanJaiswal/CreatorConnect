'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../providers/auth-provider';
import { SplitAuthLayout } from '../../../../components/auth/SplitAuthLayout';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { AccountExistsDialog, OtpLimitReachedDialog } from '../../../../components/ui/auth-dialogs';
import {
  isDuplicateAccountError,
  isRateLimitedOtpError,
  normalizeIndianPhone,
} from '../../../../lib/auth-validation';
import { savePendingPhone } from '../../../../lib/onboarding-session';

/**
 * WEB-06: Register — Mobile (+91 India OTP)
 */
export default function SignupMobilePage() {
  const router = useRouter();
  const { sendMobileOtp } = useAuth();

  const [digits, setDigits] = useState('');
  const [touched, setTouched] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicatePhone, setDuplicatePhone] = useState<string | null>(null);
  const [rateLimitedOpen, setRateLimitedOpen] = useState(false);

  const normalizedPhone = normalizeIndianPhone(digits);
  const validationError =
    touched && !normalizedPhone ? 'Enter a valid 10-digit Indian mobile number.' : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setErrorMsg(null);

    if (!normalizedPhone) {
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await sendMobileOtp(normalizedPhone);
      if (res.error) {
        if (isDuplicateAccountError(res.error, res.status)) {
          setDuplicatePhone(normalizedPhone);
          return;
        }
        if (isRateLimitedOtpError(res.error, res.status)) {
          setRateLimitedOpen(true);
          return;
        }
        setErrorMsg(res.error);
        return;
      }

      savePendingPhone(normalizedPhone);
      router.push(`/verify-otp?phone=${encodeURIComponent(normalizedPhone)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <SplitAuthLayout
        heroBgClass="bg-[#14110F]"
        heroDark
        heroFooter="Encrypted · Zero spam guarantee"
        heroContent={
          <div className="relative">
            <div
              aria-hidden="true"
              className="cc-anim-float absolute -top-10 -right-8 w-40 h-40 rounded-full"
              style={{
                background:
                  'radial-gradient(circle, rgba(255,214,74,0.28) 0%, rgba(255,214,74,0) 70%)',
              }}
            />
            <h2 className="text-[28px] sm:text-[32px] font-black leading-[1.12] tracking-[-0.025em]">
              Start creating with{' '}
              <em className="font-auth-serif-italic text-[#FFD64A] text-[32px] sm:text-[36px]">
                verified
              </em>{' '}
              partners.
            </h2>
            <p className="text-[13px] text-[#FAF6EF]/70 mt-3 max-w-sm">
              Fast +91 OTP signup, Google OAuth, or Email registration.
            </p>
          </div>
        }
      >
        <h1 className="text-[26px] sm:text-[28px] font-black tracking-[-0.02em] leading-[1.1] text-[#14110F]">
          Create your <em className="font-auth-serif-italic text-[30px]">account</em>
        </h1>
        <p className="text-[13px] text-[#6F675E] mt-1.5 mb-5">
          Enter your mobile number to continue.
        </p>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <AuthTextField
            id="signup-mobile-number"
            name="phone"
            label="Mobile number"
            labelRight={<span className="text-[#A39A8F] font-semibold">India (+91)</span>}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            prefixNode="+91"
            placeholder="98765 43210"
            value={digits}
            onChange={(e) => {
              setDigits(e.target.value.replace(/\D/g, '').slice(0, 10));
              setErrorMsg(null);
            }}
            onBlur={() => setTouched(true)}
            error={errorMsg || validationError}
            required
          />

          <AuthButton type="submit" variant="primary" fullWidth loading={isSubmitting}>
            Send OTP
          </AuthButton>
        </form>

        <div className="flex items-center gap-2.5 my-4 text-[11px] font-bold text-[#A39A8F]">
          <span className="h-px flex-1 bg-[#EFE9DF]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[#EFE9DF]" />
        </div>

        <div className="space-y-2.5">
          <AuthButton
            variant="google"
            size="sm"
            fullWidth
            onClick={() => router.push('/auth/google')}
          >
            Continue with Google
          </AuthButton>
          <AuthButton
            variant="outline"
            size="sm"
            fullWidth
            onClick={() => router.push('/signup/email')}
          >
            Continue with Email
          </AuthButton>
        </div>

        <p className="text-center text-[12px] text-[#6F675E] mt-5">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-extrabold text-[#14110F] underline underline-offset-2"
          >
            Log in
          </Link>
        </p>
      </SplitAuthLayout>

      <AccountExistsDialog
        isOpen={Boolean(duplicatePhone)}
        onClose={() => setDuplicatePhone(null)}
        {...(duplicatePhone ? { phoneNumber: duplicatePhone } : {})}
        onSignInPassword={() => router.push('/login')}
        onSignInOtp={() => {
          if (duplicatePhone) {
            savePendingPhone(duplicatePhone);
            router.push(`/verify-otp?phone=${encodeURIComponent(duplicatePhone)}`);
          }
        }}
      />

      <OtpLimitReachedDialog isOpen={rateLimitedOpen} onClose={() => setRateLimitedOpen(false)} />
    </>
  );
}
