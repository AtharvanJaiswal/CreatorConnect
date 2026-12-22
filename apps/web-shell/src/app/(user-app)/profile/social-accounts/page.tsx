'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type {
  SocialAccountDto,
  SocialLinkItem,
  SocialVerificationListResponse,
} from '@creatorconnect/contracts';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService } from '../../../../lib/profile-service';
import { SOCIAL_PLATFORMS, type SocialPlatformConfig } from '../../../../lib/profile-config';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { ProfilePageHeader } from '../../../../components/profile/ProfileHeader';
import {
  SocialAccountCard,
  type SocialCardStatus,
} from '../../../../components/profile/SocialAccountCard';
import { ProfileModal } from '../../../../components/profile/ProfileModal';

function formatCompactCount(n: number | null | undefined): string | null {
  if (n === null || n === undefined) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export default function SocialAccountsPage() {
  const router = useRouter();
  const { user, accessToken } = useAuth();

  const [verifications, setVerifications] = useState<SocialVerificationListResponse | null>(null);
  const [manualLinks, setManualLinks] = useState<SocialLinkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [disconnectTarget, setDisconnectTarget] = useState<{
    id: string;
    platform: SocialPlatformConfig;
    handle: string;
    isVerifiedChannel: boolean;
  } | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);

  const loadData = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const [socialRes, meProfiles] = await Promise.all([
        profileService.listSocialVerifications(accessToken),
        profileService.getMeProfiles(accessToken).catch(() => null),
      ]);
      setVerifications(socialRes);
      setManualLinks(meProfiles?.creator?.socialLinks || []);
      setErrorMsg(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load social accounts.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const getCardProps = (platform: SocialPlatformConfig) => {
    if (platform.supportsVerificationOAuth) {
      const account: SocialAccountDto | undefined = verifications?.accounts.find(
        (a) => a.platform === platform.id,
      );
      if (!account) {
        return {
          status: 'NOT_CONNECTED' as SocialCardStatus,
          handle: null,
          followersLabel: null,
          postsLabel: null,
        };
      }
      const tokenExpired =
        account.hasOAuthToken &&
        account.tokenExpiresAt !== null &&
        new Date(account.tokenExpiresAt).getTime() <= Date.now();
      const status: SocialCardStatus = tokenExpired
        ? 'SESSION_EXPIRED'
        : account.verificationStatus === 'VERIFIED'
          ? 'VERIFIED'
          : 'CONNECTED';

      return {
        status,
        accountId: account.id,
        handle: account.handle,
        followersLabel: formatCompactCount(account.followersCount),
        postsLabel: formatCompactCount(account.mediaCount),
      };
    }

    const link = manualLinks.find((l) => l.platform.toUpperCase() === platform.id);
    if (!link) {
      return {
        status: 'NOT_CONNECTED' as SocialCardStatus,
        handle: null,
        followersLabel: null,
        postsLabel: null,
      };
    }
    return {
      status: 'CONNECTED' as SocialCardStatus,
      accountId: link.platform,
      handle: link.url,
      followersLabel: null,
      postsLabel: null,
      note: 'Public profile link saved (OAuth stats pending backend support).',
    };
  };

  const handleConfirmDisconnect = async () => {
    if (!disconnectTarget) return;
    setDisconnecting(true);
    setErrorMsg(null);
    try {
      if (disconnectTarget.isVerifiedChannel) {
        await profileService.disconnectSocialAccount(disconnectTarget.id, accessToken);
      } else {
        const nextLinks = manualLinks.filter(
          (l) => l.platform.toUpperCase() !== disconnectTarget.platform.id,
        );
        await profileService.updateCreatorProfile({ socialLinks: nextLinks }, accessToken);
      }
      setDisconnectTarget(null);
      await loadData();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to disconnect social account.');
    } finally {
      setDisconnecting(false);
    }
  };

  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const backRoleHref = roles.includes('BRAND')
    ? '/profile/company-details'
    : '/profile/creator-details';

  return (
    <div>
      <ProfilePageHeader
        crumb="Profile Setup / Social Accounts"
        title="Social Accounts"
        subtitle="Connect your public social profiles so brands can verify your reach and authenticity."
      />

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading social accounts…</span>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SOCIAL_PLATFORMS.map((platform) => {
              const info = getCardProps(platform);
              const isLinked = info.status !== 'NOT_CONNECTED';

              return (
                <SocialAccountCard
                  key={platform.id}
                  platform={platform}
                  status={info.status}
                  handle={info.handle}
                  followersLabel={info.followersLabel}
                  postsLabel={info.postsLabel}
                  note={info.note ?? null}
                  onPrimaryAction={() =>
                    router.push(`/profile/social-accounts/connect?platform=${platform.id}`)
                  }
                  {...(isLinked ? { secondaryLabel: 'Disconnect' } : {})}
                  {...(isLinked && info.accountId
                    ? {
                        onSecondaryAction: () =>
                          setDisconnectTarget({
                            id: info.accountId!,
                            platform,
                            handle: info.handle || platform.name,
                            isVerifiedChannel: platform.supportsVerificationOAuth,
                          }),
                      }
                    : {})}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-4 border-t border-[#E7E0D5]">
            <AuthButton variant="outline" onClick={() => router.push(backRoleHref)}>
              ← Role Details
            </AuthButton>
            <AuthButton variant="primary" onClick={() => router.push('/profile/verification')}>
              Continue to Verification →
            </AuthButton>
          </div>
        </div>
      )}

      <ProfileModal
        isOpen={Boolean(disconnectTarget)}
        title="Disconnect Social Account?"
        description={`Removing ${disconnectTarget?.handle || 'this account'} will unlink it from your public profile and require re-verification.`}
        onClose={() => setDisconnectTarget(null)}
      >
        <div className="flex items-center justify-end gap-2 mt-2">
          <AuthButton
            variant="outline"
            size="sm"
            disabled={disconnecting}
            onClick={() => setDisconnectTarget(null)}
          >
            Cancel
          </AuthButton>
          <button
            type="button"
            disabled={disconnecting}
            onClick={() => void handleConfirmDisconnect()}
            className="h-[38px] px-4 rounded-full bg-[#FDF0EE] border border-[#D8483C]/25 text-[#D8483C] text-[12.5px] font-extrabold hover:bg-[#FADCD8] transition-colors disabled:opacity-50"
          >
            {disconnecting ? 'Disconnecting…' : 'Disconnect'}
          </button>
        </div>
      </ProfileModal>
    </div>
  );
}
