'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../providers/auth-provider';
import { SplashHero } from '../../components/splash-hero';

/**
 * WEB-01: Brand Splash Launch
 * Renders warm yellow brand canvas for ~900ms before routing to /dashboard (if signed in)
 * or /welcome/1 (onboarding intro).
 */
export default function SplashPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (isLoading) return;
    const target = user ? '/dashboard' : '/welcome/1';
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
