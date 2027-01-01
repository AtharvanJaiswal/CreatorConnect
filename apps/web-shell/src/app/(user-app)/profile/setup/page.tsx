'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SocialVerificationListResponse } from '@creatorconnect/contracts';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService, type VerificationStatusResponse } from '../../../../lib/profile-service';
import {
  computeProfileCompletion,
  resolveProfileCompletion,
  type AggregatedProfilesResponse,
  type ProfileCompletionResult,
} from '../../../../lib/profile-completion';
import { formatInrCurrency } from '../../../../lib/profile-validation';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';
import { ProfileChecklistRow } from '../../../../components/profile/ProfileChecklistRow';
import { ProfilePreviewCard } from '../../../../components/profile/ProfilePreviewCard';

export default function ProfileSetupOverviewPage() {
  const router = useRouter();
  const { user, accessToken } = useAuth();

  const [profiles, setProfiles] = useState<AggregatedProfilesResponse | null>(null);
  const [socials, setSocials] = useState<SocialVerificationListResponse | null>(null);
  const [verifStatus, setVerifStatus] = useState<VerificationStatusResponse | null>(null);
  const [serverCompletion, setServerCompletion] = useState<ProfileCompletionResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    setLoading(true);
    Promise.all([
      profileService.getMeProfiles(accessToken),
      profileService.listSocialVerifications(accessToken).catch(() => null),
      profileService.getVerificationStatus(accessToken).catch(() => null),
    ])
      .then(async ([meProfiles, socialList, verification]) => {
        if (!active) return;
        setProfiles(meProfiles);
        setSocials(socialList);
        setVerifStatus(verification);
        const resolved = await resolveProfileCompletion({
          token: accessToken,
          preferServer: !user?.roles?.includes('BRAND'),
          fallbackInput: {
            user,
            profiles: meProfiles,
            socialVerifications: socialList,
            isLevel2Verified: Boolean(
              verification?.state === 'APPROVED' ||
              verification?.isVerified ||
              socialList?.isCreatorVerified ||
              meProfiles?.creator?.isVerified ||
              meProfiles?.brand?.isVerified,
            ),
          },
        });
        if (active) {
          setServerCompletion(resolved);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load profile overview.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken]);

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isBrand = roles.includes('BRAND');
  const isPro = roles.includes('PROFESSIONAL');
  const isPodcaster = roles.includes('PODCASTER');

  const roleDetailsHref = isBrand
    ? '/profile/company-details'
    : isPro && !roles.includes('CREATOR')
      ? '/profile/professional-details'
      : isPodcaster && !roles.includes('CREATOR')
        ? '/profile/podcast-details'
        : '/profile/creator-details';

  const roleDetailsTitle = isBrand
    ? 'Brand Company Details'
    : isPro && !roles.includes('CREATOR')
      ? 'Professional Details'
      : isPodcaster && !roles.includes('CREATOR')
        ? 'Podcast Details'
        : 'Creator Details';

  const isLevel2Verified = Boolean(
    verifStatus?.state === 'APPROVED' ||
    verifStatus?.isVerified ||
    socials?.isCreatorVerified ||
    profiles?.creator?.isVerified ||
    profiles?.brand?.isVerified,
  );

  const completion =
    serverCompletion ??
    computeProfileCompletion({
      user,
      profiles,
      socialVerifications: socials,
      isLevel2Verified,
    });

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    profiles?.brand?.companyName ||
    user?.email ||
    'Creator';

  const city = profiles?.creator?.locationCity || profiles?.professional?.locationCity || '';
  const bio =
    profiles?.creator?.bio ||
    profiles?.professional?.bio ||
    profiles?.brand?.bio ||
    profiles?.podcaster?.description ||
    '';

  const categories = (profiles?.creator?.categories || []).map((c) => c.name);
  const skillsCount = profiles?.skills?.length ?? 0;
  const linkedSocialCount =
    (socials?.accounts?.length ?? 0) + (profiles?.creator?.socialLinks?.length ?? 0);

  const roleSubtitle = isBrand
    ? profiles?.brand?.companyName
      ? `${profiles.brand.companyName}${profiles.brand.industry ? ` · ${profiles.brand.industry}` : ''}`
      : 'Add company name, industry & GST details'
    : profiles?.creator?.tagline
      ? `${profiles.creator.tagline}${
          profiles.creator.startingRate !== null
            ? ` · ${formatInrCurrency(profiles.creator.startingRate)}+`
            : ''
        }`
      : profiles?.professional?.headline ||
        profiles?.podcaster?.podcastName ||
        'Add role tagline, pricing & availability';

  const nextIncompleteHref = !completion.sections.basic
    ? '/profile/basic-info'
    : !completion.sections.taxonomy
      ? '/profile/category-skills'
      : !completion.sections.role
        ? roleDetailsHref
        : !completion.sections.social
          ? '/profile/social-accounts'
          : '/profile/verification';

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile / Setup"
        title="Profile Setup"
        subtitle="Complete your profile to apply for campaigns and unlock Level 2 verification."
        action={
          <AuthButton variant="primary" onClick={() => router.push(nextIncompleteHref)}>
            Continue Setup →
          </AuthButton>
        }
      />

      {errorMsg ? (
        <div
          role="alert"
          className="mb-5 rounded-[16px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading live profile checklist…</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
          <div>
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)] mb-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <div className="text-[22px] font-black text-[#14110F]">
                    {completion.percentage}% completed
                  </div>
                  <div className="text-[12.5px] text-[#6F675E]">
                    {isLevel2Verified
                      ? 'Your Level 2 Verified profile is active.'
                      : 'Finish your social account & verification to unlock Level 2.'}
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11.5px] font-bold ${
                    isLevel2Verified ? 'bg-[#EAF7F0] text-[#2E9E6B]' : 'bg-[#FFF8E6] text-[#C98A16]'
                  }`}
                >
                  {isLevel2Verified ? 'Level 2 Verified' : 'Level 1 Active'}
                </span>
              </div>

              <div className="h-[9px] rounded-full bg-[#F2ECE1] overflow-hidden mt-3">
                <div
                  className="h-full bg-[#2E9E6B] rounded-full transition-all duration-300"
                  style={{ width: `${completion.percentage}%` }}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <ProfileChecklistRow
                title="Basic Information"
                subtitle={
                  completion.sections.basic
                    ? `${displayName}${city ? `, ${city}` : ''}`
                    : 'Add display name, bio & hub city'
                }
                completed={Boolean(completion.sections.basic)}
                href="/profile/basic-info"
              />

              <ProfileChecklistRow
                title="Category & Skills"
                subtitle={
                  completion.sections.taxonomy
                    ? `${categories.length} categories, ${skillsCount} skills added`
                    : 'Choose 1–3 categories and up to 10 skills'
                }
                completed={Boolean(completion.sections.taxonomy)}
                href="/profile/category-skills"
              />

              <ProfileChecklistRow
                title={roleDetailsTitle}
                subtitle={roleSubtitle}
                completed={Boolean(completion.sections.role)}
                href={roleDetailsHref}
              />

              <ProfileChecklistRow
                title="Social Accounts"
                subtitle={
                  linkedSocialCount > 0
                    ? `${linkedSocialCount} social ${linkedSocialCount === 1 ? 'account' : 'accounts'} linked`
                    : 'Link Instagram, YouTube, LinkedIn, or X'
                }
                completed={Boolean(completion.sections.social)}
                href="/profile/social-accounts"
              />

              <ProfileChecklistRow
                title="Verification"
                subtitle={
                  isLevel2Verified
                    ? 'Level 2 Verified badge active (20 daily requests)'
                    : verifStatus?.state === 'UNDER_REVIEW'
                      ? 'Verification request under review (~48h SLA)'
                      : 'Verify bio code or business documents for Verified badge'
                }
                completed={Boolean(completion.sections.verified)}
                href="/profile/verification"
              />
            </div>

            {!isBrand ? (
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <AuthButton variant="outline" size="sm" onClick={() => router.push('/reviews')}>
                  Verified Reviews
                </AuthButton>
                <AuthButton variant="outline" size="sm" onClick={() => router.push('/settings')}>
                  Settings &amp; Privacy
                </AuthButton>
                <AuthButton variant="primary" size="sm" onClick={() => router.push('/portfolio')}>
                  Manage Portfolio →
                </AuthButton>
                <AuthButton
                  variant="outline"
                  size="sm"
                  onClick={() => router.push('/profile/add-role')}
                >
                  Manage / Add Roles →
                </AuthButton>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <AuthButton variant="outline" size="sm" onClick={() => router.push('/reviews')}>
                  Verified Reviews
                </AuthButton>
                <AuthButton variant="outline" size="sm" onClick={() => router.push('/settings')}>
                  Settings &amp; Privacy
                </AuthButton>
              </div>
            )}
          </div>

          <ProfilePreviewCard
            displayName={displayName}
            roleLabel={isBrand ? 'Brand' : roles[0] || 'Creator'}
            city={city}
            bio={bio}
            categories={categories}
            avatarUrl={user?.avatarUrl ?? null}
            isVerified={isLevel2Verified}
          />
        </div>
      )}
    </div>
  );
}
