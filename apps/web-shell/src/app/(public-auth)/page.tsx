'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../providers/auth-provider';
import { SplashHero } from '../../components/splash-hero';
import {
  clearOAuthNextPath,
  hasSeenOnboarding,
  readOAuthNextPath,
} from '../../lib/onboarding-session';
import { sanitizeRedirectPath } from '../../lib/auth-validation';

/**
 * A01 / WEB-01: Brand Splash Launch
 * Handles post-OAuth routing after /auth/callback (?nextPath + isNewUser),
 * forwards fallback ?code=/?error= params safely, or renders the warm yellow
 * brand canvas briefly before routing guests to /login or /welcome/1.
 */
export default function SplashPage() {
  const router = useRouter();
  const { user, session, isLoading, isNewUser, authError } = useAuth();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.has('code')) {
        router.replace(`/auth/callback${window.location.search}`);
        return;
      }
      if (params.has('error') || params.has('error_description')) {
        router.replace(`/auth/google${window.location.search}`);
        return;
      }
    }

    // Never redirect to /welcome/1 or /login while AuthProvider is loading or /users/me is in-flight
    if (isLoading || (session?.access_token && !user && !authError)) {
      return;
    }

    const storedOAuthNext = readOAuthNextPath();

    if (user) {
      clearOAuthNextPath();
      const target = isNewUser
        ? '/signup/consent'
        : sanitizeRedirectPath(storedOAuthNext, '/dashboard');
      const safeTarget = target.startsWith('/admin') ? '/dashboard' : target;
      if (storedOAuthNext || isNewUser) {
        router.replace(safeTarget);
        return;
      }
      const timer = setTimeout(() => {
        router.replace(safeTarget);
      }, 900);
      return () => clearTimeout(timer);
    }

    if (authError && storedOAuthNext) {
      clearOAuthNextPath();
      router.replace(`/auth/google?error=${encodeURIComponent(authError)}`);
      return;
    }

    const target = hasSeenOnboarding() ? '/login' : '/welcome/1';
    const timer = setTimeout(() => {
      router.replace(target);
    }, 900);

    return () => clearTimeout(timer);
  }, [user, session, isLoading, isNewUser, authError, router]);

  return (
    <div className="min-h-screen bg-[#FFD64A] cc-anim-logo">
      <SplashHero onDismiss={() => router.push('/welcome/1')} />
    </div>
  );
}
