'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, Lock } from 'lucide-react';
import type { SocialVerificationListResponse, UserResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import { profileService } from '../../../lib/profile-service';
import {
  computeProfileCompletion,
  type AggregatedProfilesResponse,
} from '../../../lib/profile-completion';

export default function WelcomeOnboardingHomePage() {
  const { user, accessToken } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;
  const [meUser, setMeUser] = useState<UserResponse | null>(null);
  const [profiles, setProfiles] = useState<AggregatedProfilesResponse | null>(null);
  const [socialVerifications, setSocialVerifications] =
    useState<SocialVerificationListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const userId = user?.id;

  useEffect(() => {
    if (!accessToken) return;
    let active = true;
    setLoading(true);
    Promise.all([
      userRef.current
        ? Promise.resolve(userRef.current)
        : profileService.getMeUser(accessToken).catch(() => null),
      profileService.getMeProfiles(accessToken).catch(() => null),
      profileService.listSocialVerifications(accessToken).catch(() => null),
    ])
      .then(([u, p, s]) => {
        if (active) {
          setMeUser(u);
          setProfiles(p);
          setSocialVerifications(s);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, userId]);

  const completion =
    meUser || profiles || socialVerifications
      ? computeProfileCompletion({
          user: meUser || user,
          profiles,
          socialVerifications,
        })
      : null;

  const percentage = completion?.percentage ?? 0;
  const isUnlocked = Boolean(completion?.sections.taxonomy && completion?.sections.basic);
  const isBrand = user?.roles?.includes('BRAND') ?? false;

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div>
        <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[11.5px] font-extrabold text-[#14110F]">
          Onboarding Home
        </span>
        <h1 className="text-[28px] font-black tracking-[-0.03em] text-[#14110F] mt-3">
          Get Ready to Collaborate
        </h1>
        <p className="text-[13.5px] text-[#6F675E] mt-1">
          Complete your profile foundation so CreatorConnect can match you with verified
          collaborators and paid briefs.
        </p>
      </div>

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Checking your onboarding progress…</span>
        </div>
      ) : (
        <div className="space-y-4">
          <div
            className="rounded-[22px] border-[1.5px] border-[#FFD64A] p-6"
            style={{ background: 'linear-gradient(135deg, #FFF5D9 0%, #FFFFFF 100%)' }}
          >
            <div className="flex items-center gap-4 mb-4">
              <div className="w-14 h-14 rounded-full border-4 border-[#14110F] bg-white grid place-items-center text-[13px] font-black text-[#14110F] shrink-0">
                {percentage}%
              </div>
              <div>
                <h2 className="text-[17px] font-black text-[#14110F]">Complete your profile</h2>
                <p className="text-[13px] text-[#6F675E]">
                  {isUnlocked
                    ? 'Your basics and taxonomy are live. Explore personalized recommendations or finish remaining verification steps.'
                    : 'Add skills, city, and connect socials to unlock brand briefs and rule-based discovery.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                href="/profile/setup"
                className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12.5px] font-extrabold text-[#14110F]"
              >
                Continue Profile Setup →
              </Link>
              <Link
                href={isBrand ? '/brand/home' : '/home'}
                className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12.5px] font-extrabold text-[#14110F]"
              >
                Open Home Dashboard
              </Link>
            </div>
          </div>

          {isUnlocked ? (
            <div className="rounded-[20px] border border-[#B6E09B] bg-[#EAF7F0] p-6 text-center space-y-2">
              <h3 className="text-[15px] font-black text-[#14110F]">Recommendations Unlocked</h3>
              <p className="text-[12.5px] text-[#6F675E]">
                Your niche and city are saved. Browse ranked collaborators matching your profile.
              </p>
              <div className="pt-1">
                <Link
                  href="/discover/recommendations"
                  className="inline-flex items-center justify-center min-h-[36px] px-5 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold"
                >
                  View Recommended Profiles →
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-[20px] border-[1.5px] border-dashed border-[#E7E0D5] bg-white p-8 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-[#F2ECE1] grid place-items-center mx-auto text-[#6F675E]">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <h3 className="text-[15px] font-extrabold text-[#14110F]">
                Recommendations unlock soon
              </h3>
              <p className="text-[12.5px] text-[#6F675E] max-w-md mx-auto">
                Select your category and city so our rule-based engine can match you with relevant
                brands, creators, and production pros.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
