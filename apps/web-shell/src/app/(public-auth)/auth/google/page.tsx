'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../../components/auth/SplitAuthLayout';
import { StepDotsIndicator } from '../../../../components/auth/StepDotsIndicator';
import { AuthButton } from '../../../../components/auth/AuthButton';

/**
 * WEB-10: Google Sign-In OAuth Handoff
 */
export default function GoogleAuthHandoffPage() {
  const router = useRouter();
  const { signInWithGoogle } = useAuth();
  const initiatedRef = useRef(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  const launchOAuth = async () => {
    setErrorMsg(null);
    setIsRetrying(true);
    try {
      const res = await signInWithGoogle('/onboarding/profile-setup');
      if (res.error) {
        setErrorMsg(res.error);
      }
    } finally {
      setIsRetrying(false);
    }
  };

  useEffect(() => {
    if (initiatedRef.current) return;
    initiatedRef.current = true;
    void launchOAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[380px]">
      <div className="text-center py-2">
        <div className="relative w-[62px] h-[62px] mx-auto mb-4 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="cc-anim-pulse-ring absolute -inset-1 rounded-full border-2 border-[#FFD64A]"
          />
          <div className="relative z-10 w-[54px] h-[54px] rounded-full bg-white border-[1.5px] border-[#E7E0D5] flex items-center justify-center">
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.4 7.4 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.4 0 3.3 2.6 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
              />
            </svg>
          </div>
        </div>

        <h1 className="text-[20px] font-black tracking-[-0.02em] text-[#14110F]">
          Connecting to Google…
        </h1>
        <p className="text-[12.5px] text-[#6F675E] mt-2 mb-4 leading-relaxed">
          You&apos;ll be returned to CreatorConnect once you&apos;ve signed in.
        </p>

        <StepDotsIndicator activeIndex={0} className="mb-5" />

        {errorMsg ? (
          <div className="space-y-3 mb-3">
            <p role="alert" className="text-[12px] font-semibold text-[#D8483C]">
              {errorMsg}
            </p>
            <AuthButton
              variant="primary"
              size="sm"
              fullWidth
              loading={isRetrying}
              onClick={launchOAuth}
            >
              Retry Google Sign-In
            </AuthButton>
          </div>
        ) : null}

        <AuthButton variant="ghost" size="sm" onClick={() => router.back()}>
          Cancel
        </AuthButton>
      </div>
    </CenteredAuthStage>
  );
}
