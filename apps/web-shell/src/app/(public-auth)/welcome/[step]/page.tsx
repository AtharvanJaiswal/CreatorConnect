'use client';

import React from 'react';
import Link from 'next/link';
import { notFound, useParams, useRouter } from 'next/navigation';
import { PenLine } from 'lucide-react';
import { SplitAuthLayout } from '../../../../components/auth/SplitAuthLayout';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { StepDotsIndicator } from '../../../../components/auth/StepDotsIndicator';
import { WEB_ONBOARDING_STEPS } from '../../../../components/auth/onboarding-config';
import { saveOnboardingSeen } from '../../../../lib/onboarding-session';

function OnboardingHeroVisual({ step }: { step: 1 | 2 | 3 }) {
  if (step === 1) {
    return (
      <div className="relative h-[220px] flex items-center justify-center">
        <div
          aria-hidden="true"
          className="cc-anim-float absolute top-0 left-4 w-24 h-24 rounded-full bg-white/35"
        />
        <div
          aria-hidden="true"
          className="cc-anim-float-rev absolute bottom-2 right-2 w-24 h-24 rounded-[24px] bg-[#FFB6C8]"
        />
        <div
          aria-hidden="true"
          className="cc-anim-float absolute bottom-14 right-20 w-11 h-11 rounded-full bg-[#C9B6F7]"
        />
        <div className="cc-anim-float relative z-10 w-[72px] h-[72px] rounded-[20px] bg-white -rotate-6 flex items-center justify-center shadow-[0_12px_26px_rgba(20,17,15,0.12)]">
          <PenLine className="w-6 h-6 text-[#14110F]" aria-hidden="true" />
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="flex flex-col items-center gap-4">
        <div className="cc-anim-float flex items-center" aria-hidden="true">
          <div className="w-14 h-14 rounded-full bg-[#B6E09B] border-[3px] border-white" />
          <div className="w-14 h-14 rounded-full bg-[#FFD64A] border-[3px] border-white -ml-3.5" />
          <div className="w-14 h-14 rounded-full bg-[#FFB6C8] border-[3px] border-white -ml-3.5" />
        </div>
        <div className="bg-white px-4 py-1.5 rounded-full text-[11.5px] font-extrabold text-[#14110F] shadow-[0_6px_18px_rgba(20,17,15,0.1)]">
          Find your people
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center">
      <div className="cc-anim-float-rev bg-white rounded-[20px] p-5 w-[230px] shadow-[0_14px_28px_rgba(20,17,15,0.12)]">
        <div className="text-[9.5px] font-extrabold tracking-[0.09em] text-[#A39A8F]">
          NEW BRIEF
        </div>
        <div className="text-[16px] font-black text-[#14110F] mt-1">Summer Campaign</div>
        <div className="flex gap-1.5 mt-3">
          <span className="text-[10.5px] font-bold bg-[#F2ECE1] text-[#14110F] px-2.5 py-0.5 rounded-full">
            Reels
          </span>
          <span className="text-[10.5px] font-bold bg-[#F2ECE1] text-[#14110F] px-2.5 py-0.5 rounded-full">
            Delhi
          </span>
        </div>
      </div>
    </div>
  );
}

export default function WelcomeStepPage() {
  const params = useParams<{ step: string }>();
  const router = useRouter();
  const numericStep = Number(params?.step);

  if (numericStep !== 1 && numericStep !== 2 && numericStep !== 3) {
    notFound();
  }

  const config = WEB_ONBOARDING_STEPS[numericStep];

  return (
    <SplitAuthLayout
      heroBgClass={config.heroBgClass}
      heroFooter={config.footerLabel}
      heroContent={<OnboardingHeroVisual step={numericStep} />}
    >
      <div className="flex flex-col min-h-[380px] justify-between">
        <div className="flex justify-end">
          {config.showSkip ? (
            <AuthButton
              variant="ghost"
              size="sm"
              onClick={() => {
                saveOnboardingSeen();
                router.push('/signup/role');
              }}
            >
              Skip
            </AuthButton>
          ) : (
            <StepDotsIndicator activeIndex={2} />
          )}
        </div>

        <div className="my-auto py-6">
          {numericStep === 1 && (
            <h1 className="text-[36px] sm:text-[42px] font-black tracking-[-0.03em] leading-[1.06] text-[#14110F]">
              Create.
              <br />
              Connect.
              <br />
              <em className="font-auth-serif-italic text-[40px] sm:text-[46px]">Collaborate.</em>
            </h1>
          )}

          {numericStep === 2 && (
            <h1 className="text-[34px] sm:text-[40px] font-black tracking-[-0.03em] leading-[1.08] text-[#14110F]">
              Discover the{' '}
              <em className="font-auth-serif-italic text-[38px] sm:text-[44px]">right</em>{' '}
              collaborators
            </h1>
          )}

          {numericStep === 3 && (
            <h1 className="text-[36px] sm:text-[42px] font-black tracking-[-0.03em] leading-[1.08] text-[#14110F]">
              Find work.
              <br />
              Get <em className="font-auth-serif-italic text-[40px] sm:text-[46px]">hired.</em>
            </h1>
          )}

          <p className="text-[14.5px] text-[#6F675E] mt-4 leading-relaxed">{config.description}</p>
        </div>

        {numericStep < 3 ? (
          <div className="flex items-center justify-between pt-4">
            <StepDotsIndicator activeIndex={numericStep - 1} />
            <AuthButton variant="primary" size="sm" onClick={() => router.push(config.nextHref)}>
              {config.ctaLabel}
            </AuthButton>
          </div>
        ) : (
          <div className="space-y-3.5 pt-2">
            <AuthButton
              variant="primary"
              fullWidth
              onClick={() => {
                saveOnboardingSeen();
                router.push(config.nextHref);
              }}
            >
              {config.ctaLabel}
            </AuthButton>
            <p className="text-center text-[12.5px] text-[#6F675E]">
              Already have an account?{' '}
              <Link
                href="/login"
                className="font-extrabold text-[#14110F] underline underline-offset-2"
              >
                Log in
              </Link>
            </p>
          </div>
        )}
      </div>
    </SplitAuthLayout>
  );
}
