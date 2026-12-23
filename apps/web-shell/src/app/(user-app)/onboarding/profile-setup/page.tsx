'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { apiClient } from '../../../../lib/api-client';
import { AuthTextField } from '../../../../components/auth/AuthTextField';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ProfileAvatarUploader } from '../../../../components/media/ProfileAvatarUploader';
import { PortfolioMediaUploader } from '../../../../components/media/PortfolioMediaUploader';
import { BrandProfileForm } from '../../../../components/brand-profile-form';

export default function OnboardingProfileSetupPage() {
  const router = useRouter();
  const { user, accessToken, refreshUser } = useAuth();

  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [portfolioItemId, setPortfolioItemId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.firstName) setFirstName(user.firstName);
    if (user?.lastName) setLastName(user.lastName);
  }, [user?.firstName, user?.lastName]);

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isBrand = roles.includes('BRAND');

  useEffect(() => {
    let active = true;
    if (!accessToken || isBrand) return;

    apiClient
      .get<{ portfolioItems?: Array<{ id?: string }> }>('/api/v1/profiles/creator/me', {
        token: accessToken,
      })
      .then((profile) => {
        const firstId = profile?.portfolioItems?.[0]?.id;
        if (active && firstId) {
          setPortfolioItemId(firstId);
        }
      })
      .catch(() => {
        // Profile or portfolio item not created yet during initial onboarding
      });

    return () => {
      active = false;
    };
  }, [accessToken, isBrand]);

  const handleSaveBasicInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(null);

    if (!firstName.trim()) {
      setErrorMsg('Please enter your first name.');
      return;
    }

    setIsSaving(true);
    try {
      const updatedUser = await apiClient.patch<typeof user>('/api/v1/users/me', {
        firstName: firstName.trim(),
        ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
      });
      await refreshUser(updatedUser);
      setSavedNotice('Profile details saved.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update profile.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FFF8DF] border border-[#F2D874] text-[10.5px] font-extrabold uppercase tracking-wider text-[#7C5804]">
            Step 2 of 2 · Profile Setup
          </span>
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.025em] text-[#14110F] mt-2">
            Complete your <em className="font-auth-serif-italic text-[34px]">profile</em>
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Add your name, avatar, and showcase details so partners can discover you.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <AuthButton variant="outline" onClick={() => router.push('/profile/setup')}>
            Full Profile Checklist
          </AuthButton>
          <AuthButton variant="primary" onClick={() => router.push('/dashboard')}>
            Continue to Dashboard →
          </AuthButton>
        </div>
      </div>

      <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-6 shadow-[0_4px_16px_rgba(20,17,15,0.04)]">
        <h2 className="text-[17px] font-extrabold text-[#14110F] mb-4">Basic Identity</h2>

        {errorMsg ? (
          <div
            role="alert"
            className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        {savedNotice ? (
          <div
            role="status"
            className="mb-4 rounded-[14px] border border-[#BEE4D0] bg-[#E8F5EE] px-3.5 py-2.5 text-[12px] font-semibold text-[#2E9E6B] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{savedNotice}</span>
          </div>
        ) : null}

        <form onSubmit={handleSaveBasicInfo} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <AuthTextField
            id="setup-first-name"
            name="given-name"
            label="First name"
            autoComplete="given-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
          />
          <AuthTextField
            id="setup-last-name"
            name="family-name"
            label="Last name"
            autoComplete="family-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
          />
          <div className="sm:col-span-2 flex justify-end">
            <AuthButton type="submit" variant="dark" size="sm" loading={isSaving}>
              Save Identity
            </AuthButton>
          </div>
        </form>
      </section>

      <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-6 shadow-[0_4px_16px_rgba(20,17,15,0.04)]">
        <h2 className="text-[17px] font-extrabold text-[#14110F] mb-4">Profile Avatar</h2>
        <ProfileAvatarUploader
          initialAvatarUrl={user?.avatarUrl ?? null}
          displayName={`${firstName} ${lastName}`.trim() || user?.email || 'User'}
          token={accessToken}
          onAvatarUpdated={() => {
            void refreshUser();
          }}
        />
      </section>

      {isBrand ? (
        <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-6 shadow-[0_4px_16px_rgba(20,17,15,0.04)]">
          <BrandProfileForm
            onSaved={() => {
              void refreshUser();
            }}
          />
        </section>
      ) : (
        <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-6 shadow-[0_4px_16px_rgba(20,17,15,0.04)]">
          <h2 className="text-[17px] font-extrabold text-[#14110F] mb-4">Portfolio Showcase</h2>
          {portfolioItemId ? (
            <PortfolioMediaUploader portfolioItemId={portfolioItemId} token={accessToken} />
          ) : (
            <p className="text-[13px] text-[#6F675E]">
              Save your creator profile first, then attach showcase images and deliverables from
              your dashboard.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
