'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Check, ExternalLink, Loader2, MessageSquare, Share2, ShieldAlert } from 'lucide-react';
import type {
  PublicProfileResponse,
  ReputationSummaryResponse,
  ReviewResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import {
  discoveryService,
  initiateProfileDirectMessage,
  resolveProfileRecipientId,
} from '../../../../lib/discovery-service';
import { PublicProfileBanner } from '../../../../components/discovery/PublicProfileBanner';
import { BlockReportModal } from '../../../../components/discovery/BlockReportModal';
import { ConnectionRequestModal } from '../../../../components/discovery/ConnectionRequestModal';
import { ConnectionLimitModal } from '../../../../components/discovery/ConnectionLimitModal';
import { useConnectionOutreach } from '../../../../components/discovery/useConnectionOutreach';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { formatReviewThresholdDisplay } from '../../../../lib/catalogue-rules';
import { PublicReviewsSection } from '../../../../components/reviews/PublicReviewsSection';
import { formatCompactFollowersCount } from '../../../../lib/discovery-utils';
import { FollowStateMachine } from '@creatorconnect/utils';

export default function PublicCreatorProfilePage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params?.slug || '';
  const { user, accessToken } = useAuth();

  const [profile, setProfile] = useState<PublicProfileResponse | null>(null);
  const [reputation, setReputation] = useState<ReputationSummaryResponse | null>(null);
  const [reviews, setReviews] = useState<ReviewResponse[]>([]);
  const [isBlocked, setIsBlocked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [chatError, setChatError] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);

  const outreach = useConnectionOutreach(accessToken);

  const handleToggleFollow = async () => {
    if (!profile || followBusy || isBlocked) return;
    const targetId = profile.userId || profile.id;
    const currentState = profile.relationshipState ?? (profile.isFollowing ? 'FOLLOWING' : 'NONE');
    if (currentState === 'SELF') return;
    const descriptor = FollowStateMachine.describeAction(currentState);
    const isRemove =
      descriptor.nextAction === 'UNFOLLOW' || descriptor.nextAction === 'CANCEL_REQUEST';
    setFollowBusy(true);
    try {
      const res = isRemove
        ? await discoveryService.unfollowTarget(targetId, accessToken)
        : await discoveryService.followTarget(targetId, accessToken);
      const nextState = res.relationshipState ?? (res.following ? 'FOLLOWING' : 'NONE');
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              relationshipState: nextState,
              isFollowing: nextState === 'FOLLOWING',
              followersCount: res.followersCount,
              followersFormatted: formatCompactFollowersCount(res.followersCount),
            }
          : prev,
      );
    } catch (err: unknown) {
      setChatNotice(err instanceof Error ? err.message : 'Unable to update follow relationship.');
    } finally {
      setFollowBusy(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!slug) return;
    setLoading(true);
    setErrorMsg(null);

    discoveryService
      .getPublicProfileBySlugOrId(slug, accessToken)
      .then(async (data) => {
        if (!active) return;
        setProfile(data.profile);
        setReputation(data.reputation);
        setReviews(data.reviews);
        const targetId = data.profile.userId || data.profile.id;
        if (accessToken && targetId !== user?.id) {
          const blocked = await discoveryService.isUserBlocked(targetId, accessToken);
          if (active) setIsBlocked(blocked);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load public profile.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, accessToken, user?.id]);

  const handleShare = async () => {
    if (typeof window !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(window.location.href).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleMessage = async () => {
    if (!profile || messageBusy) return;
    setChatNotice(null);
    setChatError(false);
    setMessageBusy(true);
    try {
      const outcome = await initiateProfileDirectMessage({
        profile,
        token: accessToken,
        onNavigate: (href) => router.push(href),
      });
      if (outcome.ok) {
        setChatNotice(outcome.notice);
      } else {
        setChatError(true);
        setChatNotice(outcome.error);
      }
    } finally {
      setMessageBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[28px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
        <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
        <span>Loading public profile…</span>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[28px] p-10 text-center space-y-3">
        <h1 className="text-[22px] font-black text-[#14110F]">Profile unavailable</h1>
        <p className="text-[13.5px] text-[#6F675E]">This profile cannot be viewed right now.</p>
        <div className="pt-2">
          <Link
            href="/discover"
            className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] font-extrabold text-[13px] text-[#14110F]"
          >
            Return to Discovery
          </Link>
        </div>
      </div>
    );
  }

  const targetUserId = resolveProfileRecipientId(profile) || profile.id;
  const isSelf = Boolean(user?.id && targetUserId === user.id);
  const followDescriptor = FollowStateMachine.describeAction(
    profile.relationshipState ?? (profile.isFollowing ? 'FOLLOWING' : 'NONE'),
  );
  const reviewCount = reputation?.totalReviews ?? profile.reviewCount;
  const avgRating = reputation?.averageRating ?? (reviewCount > 0 ? profile.rating : null);
  const collabsCount = reputation?.completedProjectCount ?? profile.collabsCompleted;

  return (
    <div className="bg-[#FAF6EF] border border-[#DFD7C9] rounded-[28px] overflow-hidden shadow-[0_20px_54px_rgba(20,17,15,0.085)]">
      <PublicProfileBanner
        variant="creator"
        name={profile.name}
        handle={profile.handle}
        subtitle={[profile.city, profile.state].filter(Boolean).join(', ')}
        avatarUrl={profile.avatarUrl}
        coverUrl={(profile as { bannerUrl?: string | null }).bannerUrl ?? profile.coverUrl}
        isVerified={profile.isVerified}
        badgeText={`Verified ${profile.role === 'CREATOR' ? 'Creator' : profile.role}`}
        actions={
          <>
            <AuthButton variant="outline" size="sm" onClick={handleShare}>
              <span className="inline-flex items-center gap-1.5">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Share'}</span>
              </span>
            </AuthButton>

            {!isSelf ? (
              <>
                <AuthButton
                  variant="outline"
                  size="sm"
                  disabled={isBlocked || messageBusy}
                  onClick={handleMessage}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{messageBusy ? 'Opening…' : 'Message'}</span>
                  </span>
                </AuthButton>

                <AuthButton
                  variant={followDescriptor.variant === 'primary' ? 'primary' : 'outline'}
                  size="sm"
                  disabled={isBlocked || followBusy}
                  onClick={handleToggleFollow}
                >
                  {followDescriptor.label || 'Follow'}
                </AuthButton>

                <AuthButton
                  variant="outline"
                  size="sm"
                  onClick={() => setSafetyModalOpen(true)}
                  className="text-[#D8483C]"
                >
                  <span className="inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isBlocked ? 'Blocked' : 'Safety'}</span>
                  </span>
                </AuthButton>
              </>
            ) : (
              <Link
                href="/profile/setup"
                className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold"
              >
                Edit My Profile
              </Link>
            )}
          </>
        }
      />

      <div className="px-6 sm:px-8 pb-8 space-y-5">
        {chatNotice ? (
          <div
            role={chatError ? 'alert' : 'status'}
            className={`rounded-[14px] border px-4 py-2.5 text-[12.5px] font-semibold ${
              chatError
                ? 'border-[#F6C4C0] bg-[#FDF0EE] text-[#D8483C]'
                : 'border-[#E7E0D5] bg-white text-[#14110F]'
            }`}
          >
            {chatNotice}
          </div>
        ) : null}

        {isBlocked ? (
          <div
            role="alert"
            className="rounded-[14px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
          >
            You have blocked this profile. Messaging and connection outreach are disabled.
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
          {/* Left Main Column */}
          <div className="space-y-4">
            {/* 4-up Metrics */}
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div>
                <div className="text-[18px] font-black text-[#14110F]">
                  {profile.followersCount > 0 ? profile.followersFormatted : '—'}
                </div>
                <div className="text-[10.5px] font-bold text-[#A39A8F] uppercase">Followers</div>
              </div>
              <div>
                <div className="text-[18px] font-black text-[#14110F]">
                  {formatReviewThresholdDisplay(avgRating, reviewCount)}
                </div>
                <div className="text-[10.5px] font-bold text-[#A39A8F] uppercase">
                  {reviewCount} {reviewCount === 1 ? 'Review' : 'Reviews'}
                </div>
              </div>
              <div>
                <div className="text-[18px] font-black text-[#14110F]">{collabsCount}</div>
                <div className="text-[10.5px] font-bold text-[#A39A8F] uppercase">Collabs</div>
              </div>
              <div>
                <div className="text-[18px] font-black text-[#14110F]">
                  {profile.ratePerDeliverable}
                </div>
                <div className="text-[10.5px] font-bold text-[#A39A8F] uppercase">
                  Starting Rate
                </div>
              </div>
            </div>

            {/* About & Tags */}
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5">
              <h2 className="text-[13px] font-extrabold text-[#14110F] mb-2">About</h2>
              <p className="text-[13.5px] text-[#6F675E] leading-relaxed mb-3">
                {profile.bio || 'No bio added yet.'}
              </p>
              {profile.deliverableTags.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {profile.deliverableTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-3 py-1 rounded-full bg-[#F2ECE1] text-[#14110F] text-[11.5px] font-bold"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Portfolio Showcase */}
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[13px] font-extrabold text-[#14110F]">
                  Portfolio Showcase ({profile.portfolioItems.length})
                </h2>
                <Link
                  href={`/portfolio/${encodeURIComponent(slug || profile.userId)}`}
                  className="text-[12px] font-extrabold text-[#14110F] hover:underline"
                >
                  View Full Showcase →
                </Link>
              </div>
              {profile.portfolioItems.length === 0 ? (
                <p className="text-[12.5px] text-[#6F675E]">
                  No public portfolio items published yet.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {profile.portfolioItems.map((item) => (
                    <Link
                      key={item.id}
                      href={`/portfolio/${encodeURIComponent(slug || profile.userId)}/${encodeURIComponent(item.id)}`}
                      className="rounded-[14px] border-[1.5px] border-[#14110F] bg-[#FAF6EF] overflow-hidden flex flex-col justify-between hover:-translate-y-0.5 transition-transform"
                    >
                      {item.mediaUrl ? (
                        <img
                          src={item.mediaUrl}
                          alt={item.title}
                          className="h-28 w-full object-cover"
                        />
                      ) : (
                        <div className="h-28 bg-[#F2ECE1] grid place-items-center text-[11px] font-bold text-[#6F675E]">
                          {item.mediaType}
                        </div>
                      )}
                      <div className="p-2.5 bg-white">
                        <div className="text-[12px] font-extrabold text-[#14110F] truncate">
                          {item.title}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar */}
          <div className="space-y-4">
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5">
              <h2 className="text-[13px] font-extrabold text-[#14110F] mb-3">Connected Socials</h2>
              {profile.socialLinks.length === 0 ? (
                <p className="text-[12.5px] text-[#6F675E]">No social channels linked publicly.</p>
              ) : (
                <div className="space-y-2">
                  {profile.socialLinks.map((soc, idx) => (
                    <div
                      key={`${soc.platform}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-[12px] bg-[#FAF6EF] text-[12.5px] font-bold text-[#14110F]"
                    >
                      <span className="truncate">
                        {soc.platform} {soc.handle ? `· ${soc.handle}` : ''}
                      </span>
                      {soc.url ? (
                        <a
                          href={soc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#2E9E6B] hover:underline inline-flex items-center gap-1 shrink-0"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <PublicReviewsSection
              reviews={reviews}
              currentUserId={user?.id}
              accessToken={accessToken}
              title={reviews.length > 1 ? `Verified Reviews (${reviews.length})` : 'Recent Review'}
              emptyMessage="No published brand reviews yet."
              reviewerLabel="Verified Brand Collaborator"
            />
          </div>
        </div>
      </div>

      <BlockReportModal
        isOpen={safetyModalOpen}
        onClose={() => setSafetyModalOpen(false)}
        targetUserId={targetUserId}
        targetName={profile.name}
        isBlocked={isBlocked}
        token={accessToken}
        onBlockStateChanged={setIsBlocked}
      />

      <ConnectionRequestModal
        targetName={outreach.toast.targetName}
        targetHandle={outreach.toast.targetHandle}
        state={outreach.toast.state}
        remainingQuota={outreach.toast.remainingQuota}
        errorMessage={outreach.toast.errorMessage}
        onUndo={outreach.undoPendingRequest}
        onDismiss={outreach.dismissToast}
      />

      <ConnectionLimitModal
        isOpen={outreach.limitModalOpen}
        detail={outreach.limitDetail}
        onClose={outreach.closeLimitModal}
      />
    </div>
  );
}
