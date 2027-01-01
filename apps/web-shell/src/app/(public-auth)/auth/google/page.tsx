'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../../providers/auth-provider';
import { CenteredAuthStage } from '../../../../components/auth/SplitAuthLayout';
import { StepDotsIndicator } from '../../../../components/auth/StepDotsIndicator';
import { AuthButton } from '../../../../components/auth/AuthButton';
import type { UserResponse } from '@creatorconnect/contracts';
import { resolvePostLoginRoute, sanitizeInternalRedirectPath } from '../../../../lib/auth-redirect';
import { clearOAuthNextPath, readOAuthNextPath } from '../../../../lib/onboarding-session';

function parseHashCallbackParams(): { error: string | null; accessToken: string | null } {
  if (typeof window === 'undefined' || !window.location.hash) {
    return { error: null, accessToken: null };
  }
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return {
    error: hashParams.get('error_description') || hashParams.get('error'),
    accessToken: hashParams.get('access_token'),
  };
}

function GoogleAuthHandoffInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { signInWithGoogle, exchangeOAuthCode, session, user, isLoading, refreshUser } = useAuth();

  const code = searchParams.get('code');
  const queryError = searchParams.get('error_description') || searchParams.get('error');
  const requestedNext = sanitizeInternalRedirectPath(searchParams.get('next'), '/home');
  const safeRequestedNext = requestedNext;

  const initiatedRef = useRef(false);
  const handledCodeRef = useRef<string | null>(null);
  const timedOutRef = useRef(false);

  const [phase, setPhase] = useState<'connecting' | 'exchanging' | 'error'>(() =>
    queryError ? 'error' : code ? 'exchanging' : 'connecting',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(() => queryError || null);
  const [isRetrying, setIsRetrying] = useState(false);

  const routeAfterSync = useCallback(
    (isNewUser?: boolean, syncedUser?: UserResponse | null) => {
      const storedNext = readOAuthNextPath();
      clearOAuthNextPath();
      const effectiveUser = syncedUser ?? user;
      const target = resolvePostLoginRoute(
        { roles: effectiveUser?.roles, isNewUser },
        storedNext ?? safeRequestedNext,
      );
      router.replace(target);
    },
    [router, safeRequestedNext, user],
  );

  const launchOAuth = useCallback(async () => {
    timedOutRef.current = false;
    setErrorMsg(null);
    setPhase('connecting');
    setIsRetrying(true);
    try {
      const res = await signInWithGoogle(safeRequestedNext);
      if (timedOutRef.current) return;
      if (res.error) {
        setPhase('error');
        setErrorMsg(res.error);
      }
    } finally {
      setIsRetrying(false);
    }
  }, [signInWithGoogle, safeRequestedNext]);

  // Timeout guard covering both initial OAuth redirect handoff (12s) and PKCE/sync exchange (15s)
  useEffect(() => {
    if ((phase !== 'connecting' && phase !== 'exchanging') || errorMsg) return;
    const timeoutMs = phase === 'exchanging' ? 15_000 : 12_000;
    const message =
      phase === 'exchanging'
        ? 'Completing Google sign-in timed out. Please retry or return to login.'
        : 'Google sign-in redirect did not complete. Please retry or return to login.';
    const timer = setTimeout(() => {
      timedOutRef.current = true;
      setPhase('error');
      setErrorMsg(message);
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [phase, errorMsg]);

  useEffect(() => {
    const hashInfo = parseHashCallbackParams();
    const effectiveError = queryError || hashInfo.error;

    // 1. Callback error state: NEVER re-trigger signInWithOAuth automatically
    if (effectiveError) {
      setPhase('error');
      setErrorMsg(effectiveError);
      return;
    }

    // 2. PKCE callback code exchange (?code=...)
    if (code) {
      if (handledCodeRef.current === code) return;
      handledCodeRef.current = code;
      timedOutRef.current = false;
      setPhase('exchanging');
      setErrorMsg(null);

      void (async () => {
        const res = await exchangeOAuthCode(code);
        if (timedOutRef.current) return;
        if (res.error) {
          setPhase('error');
          setErrorMsg(res.error);
          return;
        }
        routeAfterSync(res.isNewUser, res.user);
      })();
      return;
    }

    // 3. Implicit/already-authenticated callback fallback (e.g. session present without ?code=)
    if (hashInfo.accessToken) {
      if (isLoading) return;
      if (user) {
        routeAfterSync(false, user);
        return;
      }
      if (session?.access_token) {
        setPhase('exchanging');
        void refreshUser().then(() => {
          setPhase('error');
          setErrorMsg('Google session could not be synced. Please try again or log in manually.');
        });
        return;
      }
    }

    // 4. Initial OAuth launch (strictly once per mount when no callback params are present)
    if (initiatedRef.current) return;
    initiatedRef.current = true;
    void launchOAuth();
  }, [
    code,
    queryError,
    isLoading,
    user,
    session,
    exchangeOAuthCode,
    launchOAuth,
    refreshUser,
    routeAfterSync,
  ]);

  const heading =
    phase === 'error'
      ? 'Google Sign-In Issue'
      : phase === 'exchanging'
        ? 'Completing Sign-In…'
        : 'Connecting to Google…';

  const subtitle =
    phase === 'error'
      ? 'We could not complete Google authentication.'
      : phase === 'exchanging'
        ? 'Verifying your session and syncing your CreatorPeep account.'
        : "You'll be returned to CreatorPeep once you've signed in.";

  return (
    <CenteredAuthStage cardMaxWidthClass="max-w-[380px]">
      <div className="text-center py-2">
        <div className="relative w-[62px] h-[62px] mx-auto mb-4 flex items-center justify-center">
          {phase !== 'error' ? (
            <div
              aria-hidden="true"
              className="cc-anim-pulse-ring absolute -inset-1 rounded-full border-2 border-[#FFD64A]"
            />
          ) : null}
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

        <h1 className="text-[20px] font-black tracking-[-0.02em] text-[#14110F]">{heading}</h1>
        <p className="text-[12.5px] text-[#6F675E] mt-2 mb-4 leading-relaxed">{subtitle}</p>

        {phase !== 'error' ? <StepDotsIndicator activeIndex={0} className="mb-5" /> : null}

        {errorMsg ? (
          <div className="space-y-3 mb-3">
            <p
              role="alert"
              className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
            >
              {errorMsg}
            </p>
            <AuthButton
              variant="primary"
              size="sm"
              fullWidth
              loading={isRetrying}
              onClick={() => void launchOAuth()}
            >
              Retry Google Sign-In
            </AuthButton>
          </div>
        ) : null}

        <AuthButton
          variant="ghost"
          size="sm"
          fullWidth
          onClick={() => {
            clearOAuthNextPath();
            router.replace('/login');
          }}
        >
          Back to Login
        </AuthButton>
      </div>
    </CenteredAuthStage>
  );
}

/**
 * WEB-10: Google Sign-In OAuth Handoff & PKCE Callback Handler
 */
export default function GoogleAuthHandoffPage() {
  return (
    <Suspense fallback={null}>
      <GoogleAuthHandoffInner />
    </Suspense>
  );
}
