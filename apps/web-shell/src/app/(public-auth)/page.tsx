'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../providers/auth-provider';
import { SplashHero } from '../../components/splash-hero';
import { hasSeenOnboarding } from '../../lib/onboarding-session';

/**
 * A01 / WEB-01: Brand Splash Launch
 * Renders warm yellow brand canvas briefly before routing to /dashboard (if signed in),
 * /login (if onboarding already seen), or /welcome/1 (first launch).
 */
export default function SplashPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.has('code') || params.has('error') || params.has('error_description')) {
        router.replace(`/auth/google${window.location.search}`);
        return;
      }
    }

    if (isLoading) return;
    const target = user ? '/dashboard' : hasSeenOnboarding() ? '/login' : '/welcome/1';
    const timer = setTimeout(() => {
      router.replace(target);
    }, 900);

    return () => clearTimeout(timer);
  }, [user, isLoading, router]);

  return (
    <div className="min-h-screen bg-[#FFD64A] cc-anim-logo">
      <SplashHero onDismiss={() => router.push('/welcome/1')} />
    </div>
  );
}
