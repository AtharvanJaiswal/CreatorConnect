'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { SocialAccountDto, SocialPlatformType } from '@creatorconnect/contracts';
import { AlertTriangle, CheckCircle2, Link2, Loader2 } from 'lucide-react';
import { useAuth } from '../../../../../providers/auth-provider';
import { profileService } from '../../../../../lib/profile-service';
import {
  SOCIAL_PLATFORMS,
  type SupportedSocialPlatformId,
} from '../../../../../lib/profile-config';
import { isValidHttpsUrl } from '../../../../../lib/brand-profile-service';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { AuthTextField } from '../../../../../components/auth/AuthTextField';
import { ProfilePageHeader } from '../../../../../components/profile/ProfileHeader';

function ConnectSocialInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { accessToken } = useAuth();

  const rawPlatform = (searchParams.get('platform') || 'YOUTUBE').toUpperCase();
  const platformCfg = SOCIAL_PLATFORMS.find((p) => p.id === rawPlatform) || SOCIAL_PLATFORMS[1]!;

  const oauthCode = searchParams.get('code');
  const oauthState = searchParams.get('state');
  const oauthError = searchParams.get('error');

  const [status, setStatus] = useState<'idle' | 'connecting' | 'linked' | 'error'>(
    oauthError ? 'error' : oauthCode && oauthState ? 'connecting' : 'idle',
  );
  const [linkedAccount, setLinkedAccount] = useState<SocialAccountDto | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(
    oauthError ? 'Authorization was cancelled or timed out. No changes were saved.' : null,
  );
  const [profileUrl, setProfileUrl] = useState('');
  const [savingUrl, setSavingUrl] = useState(false);

  useEffect(() => {
    let active = true;
    if (!accessToken) return;

    if (oauthCode && oauthState && platformCfg.supportsVerificationOAuth) {
      setStatus('connecting');
      const redirectUri = `${window.location.origin}/profile/social-accounts/connect?platform=${platformCfg.id}`;
      profileService
        .completeSocialOAuth(
          {
            platform: platformCfg.id as SocialPlatformType,
            code: oauthCode,
            state: oauthState,
            redirectUri,
          },
          accessToken,
        )
        .then((result) => {
          if (!active) return;
          setLinkedAccount(result.account);
          setStatus('linked');
        })
        .catch((err: unknown) => {
          if (!active) return;
          setStatus('error');
          setErrorDetail(
            err instanceof Error
              ? err.message
              : 'Authorization failed or expired. No changes were saved.',
          );
        });
      return () => {
        active = false;
      };
    }

    profileService
      .listSocialVerifications(accessToken)
      .then((res) => {
        if (!active) return;
        const found = res.accounts.find((a) => a.platform === platformCfg.id);
        if (found) {
          setLinkedAccount(found);
          setStatus('linked');
        }
      })
      .catch(() => {
        // Ignore initial lookup failures
      });

    return () => {
      active = false;
    };
  }, [accessToken, oauthCode, oauthState, platformCfg.id, platformCfg.supportsVerificationOAuth]);

  const handleStartOAuth = async () => {
    if (!platformCfg.supportsVerificationOAuth) return;
    setStatus('connecting');
    setErrorDetail(null);
    try {
      const redirectUri = `${window.location.origin}/profile/social-accounts/connect?platform=${platformCfg.id}`;
      const res = await profileService.initiateSocialOAuth(
        platformCfg.id as SocialPlatformType,
        redirectUri,
        accessToken,
      );
      window.location.assign(res.authorizationUrl);
    } catch (err: unknown) {
      setStatus('error');
      setErrorDetail(
        err instanceof Error
          ? err.message
          : 'Could not start OAuth connection. Check platform configuration.',
      );
    }
  };

  const handleSaveManualLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorDetail(null);
    const trimmed = profileUrl.trim();
    if (!trimmed || !isValidHttpsUrl(trimmed)) {
      setErrorDetail('Enter a valid https:// profile URL.');
      return;
    }

    setSavingUrl(true);
    try {
      const me = await profileService.getMeProfiles(accessToken);
      const existing = (me.creator?.socialLinks || []).filter(
        (item) => item.platform.toUpperCase() !== (platformCfg.id as SupportedSocialPlatformId),
      );
      await profileService.updateCreatorProfile(
        {
          socialLinks: [...existing, { platform: platformCfg.id, url: trimmed }],
        },
        accessToken,
      );
      setStatus('linked');
    } catch (err: unknown) {
      setStatus('error');
      setErrorDetail(err instanceof Error ? err.message : 'Unable to save profile link.');
    } finally {
      setSavingUrl(false);
    }
  };

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Social Accounts / Connect"
        title={`Connect ${platformCfg.name}`}
        subtitle={
          platformCfg.supportsVerificationOAuth
            ? `Authorize ${platformCfg.name} via official OAuth or link via bio verification.`
            : `Attach your public ${platformCfg.name} profile URL.`
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          className={`bg-white border rounded-[20px] p-5 text-center ${
            status === 'connecting' ? 'border-[#14110F]' : 'border-[#E7E0D5]'
          }`}
        >
          <span className="inline-flex px-3 py-1 rounded-full bg-[#C9B6F7]/25 text-[#4A377D] text-[11px] font-bold mb-3">
            Connecting
          </span>
          <div className="w-10 h-10 rounded-full bg-[#FAF6EF] mx-auto mb-2 grid place-items-center">
            {status === 'connecting' ? (
              <Loader2 className="w-5 h-5 animate-spin text-[#14110F]" />
            ) : (
              <Link2 className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
            )}
          </div>
          <h2 className="text-[15px] font-extrabold text-[#14110F] mb-1">
            Authorizing {platformCfg.name}…
          </h2>
          <p className="text-[12.5px] text-[#6F675E] mb-4">
            We only read public handle and channel stats.
          </p>

          {platformCfg.supportsVerificationOAuth ? (
            <AuthButton variant="primary" size="sm" fullWidth onClick={handleStartOAuth}>
              Launch {platformCfg.name} OAuth
            </AuthButton>
          ) : (
            <form onSubmit={handleSaveManualLink} className="space-y-3 text-left">
              <AuthTextField
                id="manual-social-url"
                label={`${platformCfg.name} Profile URL`}
                type="url"
                value={profileUrl}
                onChange={(e) => setProfileUrl(e.target.value)}
                placeholder={`https://${platformCfg.id.toLowerCase()}.com/yourhandle`}
                required
              />
              <AuthButton type="submit" variant="primary" size="sm" fullWidth loading={savingUrl}>
                Save Profile Link
              </AuthButton>
            </form>
          )}
        </div>

        <div
          className={`bg-white border rounded-[20px] p-5 ${
            status === 'linked' ? 'border-[#2E9E6B]' : 'border-[#E7E0D5]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[14.5px] font-extrabold text-[#14110F] truncate">
              {linkedAccount?.handle || profileUrl || `@${platformCfg.id.toLowerCase()}`}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF7F0] text-[#2E9E6B] text-[11px] font-bold">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              {status === 'linked' ? 'Linked' : 'Pending'}
            </span>
          </div>

          <div className="space-y-2 text-[12.5px] text-[#6F675E] mb-4">
            <div className="rounded-[12px] bg-[#FAF6EF] px-3 py-2">
              Followers:{' '}
              <strong className="text-[#14110F]">
                {linkedAccount?.followersCount ?? 'Synced on verify'}
              </strong>
            </div>
            <div className="rounded-[12px] bg-[#FAF6EF] px-3 py-2">
              Posts / Media:{' '}
              <strong className="text-[#14110F]">
                {linkedAccount?.mediaCount ?? 'Synced on verify'}
              </strong>
            </div>
          </div>

          <AuthButton
            variant="primary"
            size="sm"
            fullWidth
            onClick={() => router.push('/profile/verification/request')}
          >
            Request Verification →
          </AuthButton>
        </div>

        <div
          className={`bg-white border rounded-[20px] p-5 text-center ${
            status === 'error' ? 'border-[#D8483C]' : 'border-[#E7E0D5]'
          }`}
        >
          <span className="inline-flex px-3 py-1 rounded-full bg-[#FDF0EE] text-[#D8483C] text-[11px] font-bold mb-3">
            Connection Error
          </span>
          <AlertTriangle className="w-6 h-6 text-[#D8483C] mx-auto mb-2" aria-hidden="true" />
          <h2 className="text-[15px] font-extrabold text-[#14110F] mb-1">
            Could not connect account
          </h2>
          <p className="text-[12.5px] text-[#6F675E] mb-4">
            {errorDetail || 'If authorization is cancelled or times out, no changes will be saved.'}
          </p>
          <div className="flex flex-col gap-2">
            {platformCfg.supportsVerificationOAuth ? (
              <AuthButton variant="outline" size="sm" onClick={handleStartOAuth}>
                Try Again
              </AuthButton>
            ) : null}
            <AuthButton
              variant="ghost"
              size="sm"
              onClick={() => router.push('/profile/social-accounts')}
            >
              ← Back to Social Accounts
            </AuthButton>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SocialAccountConnectPage() {
  return (
    <Suspense fallback={null}>
      <ConnectSocialInner />
    </Suspense>
  );
}
