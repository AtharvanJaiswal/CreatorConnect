'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, MessageSquare, ShieldAlert } from 'lucide-react';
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
import { BriefSummaryCard } from '../../../../components/discovery/BriefSummaryCard';
import { BlockReportModal } from '../../../../components/discovery/BlockReportModal';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { PublicReviewsSection } from '../../../../components/reviews/PublicReviewsSection';
import { FollowStateMachine } from '@creatorconnect/utils';
import type { RelationshipState } from '@creatorconnect/contracts';

export default function PublicBrandProfilePage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = params?.slug || '';
  const { user, accessToken } = useAuth();

  const [profile, setProfile] = useState<PublicProfileResponse | null>(null);
  const [reputation, setReputation] = useState<ReputationSummaryResponse | null>(null);
  const [reviews, setReviews] = useState<ReviewResponse[]>([]);
  const [relationshipState, setRelationshipState] = useState<RelationshipState>('NONE');
  const [isBlocked, setIsBlocked] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [chatError, setChatError] = useState(false);
  const [messageBusy, setMessageBusy] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);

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
        setRelationshipState(
          data.profile.relationshipState ?? (data.profile.isFollowing ? 'FOLLOWING' : 'NONE'),
        );
        const targetId = data.profile.userId || data.profile.id;
        if (accessToken && targetId !== user?.id) {
          const blocked = await discoveryService.isUserBlocked(targetId, accessToken);
          if (active) {
            setIsBlocked(blocked);
          }
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load brand profile.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, accessToken, user?.id]);

  const handleToggleFollow = async () => {
    if (!profile || followBusy || isBlocked) return;
    const targetId = profile.userId || profile.id;
    const descriptor = FollowStateMachine.describeAction(relationshipState);
    const isRemove =
      descriptor.nextAction === 'UNFOLLOW' || descriptor.nextAction === 'CANCEL_REQUEST';
    setFollowBusy(true);
    try {
      const res = isRemove
        ? await discoveryService.unfollowTarget(targetId, accessToken)
        : await discoveryService.followTarget(targetId, accessToken);
      setRelationshipState(res.relationshipState ?? (res.following ? 'FOLLOWING' : 'NONE'));
    } catch {
      // Non-fatal follow error
    } finally {
      setFollowBusy(false);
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
        <span>Loading brand profile…</span>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[28px] p-10 text-center space-y-3">
        <h1 className="text-[22px] font-black text-[#14110F]">Brand Not Found</h1>
        <p className="text-[13.5px] text-[#6F675E]">
          {errorMsg || 'This brand profile does not exist or is set to private.'}
        </p>
        <div className="pt-2">
          <Link
            href="/discover?role=BRAND"
            className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] font-extrabold text-[13px] text-[#14110F]"
          >
            Browse Brands
          </Link>
        </div>
      </div>
    );
  }

  const targetUserId = resolveProfileRecipientId(profile) || profile.id;
  const isSelf = Boolean(user?.id && targetUserId === user.id);
  const completedCount = reputation?.completedProjectCount ?? profile.collabsCompleted;
  const ratingText =
    reputation?.averageRating && reputation.totalReviews > 0
      ? `${reputation.averageRating.toFixed(1)} ★`
      : null;

  const subtitle = [
    'Brand Partner',
    profile.city,
    completedCount > 0 ? `${completedCount} Completed Campaigns` : null,
    ratingText,
  ]
    .filter(Boolean)
    .join(' · ');

  const activeBriefs = profile.activeBriefs || [];

  return (
    <div className="bg-[#FAF6EF] border border-[#DFD7C9] rounded-[28px] overflow-hidden shadow-[0_20px_54px_rgba(20,17,15,0.085)]">
      <PublicProfileBanner
        variant="brand"
        name={profile.name}
        handle={profile.handle}
        subtitle={subtitle}
        avatarUrl={profile.avatarUrl}
        coverUrl={(profile as { bannerUrl?: string | null }).bannerUrl ?? profile.coverUrl}
        isVerified={profile.isVerified}
        badgeText="Brand Verified ✓"
        actions={
          !isSelf ? (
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
                variant={
                  FollowStateMachine.describeAction(relationshipState).variant === 'primary'
                    ? 'dark'
                    : 'outline'
                }
                size="sm"
                disabled={followBusy || isBlocked}
                onClick={handleToggleFollow}
              >
                {FollowStateMachine.describeAction(relationshipState).label || 'Follow'}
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
              href="/profile/company-details"
              className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#FFD64A] text-[#14110F] text-[12px] font-extrabold"
            >
              Edit Company Profile
            </Link>
          )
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
            You have blocked this brand. Messaging and follow actions are disabled.
          </div>
        ) : null}

        {profile.bio ? (
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5">
            <h2 className="text-[13px] font-extrabold text-[#14110F] mb-1.5">
              About {profile.name}
            </h2>
            <p className="text-[13.5px] text-[#6F675E] leading-relaxed">{profile.bio}</p>
          </div>
        ) : null}

        <div>
          <h2 className="text-[14px] font-black text-[#14110F] mb-3">
            Open Paid Briefs ({activeBriefs.length})
          </h2>

          {activeBriefs.length === 0 ? (
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-8 text-center text-[13px] text-[#6F675E]">
              No open paid briefs published by {profile.name} right now.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeBriefs.map((brief) => (
                <BriefSummaryCard
                  key={brief.id}
                  id={brief.id}
                  title={brief.title}
                  category={brief.category}
                  brandName={profile.name}
                  location={profile.city || 'India'}
                  budgetFormatted={brief.budgetFormatted}
                  deadlineText={brief.deadlineText}
                  isVerifiedBrand={profile.isVerified}
                  ctaLabel="View Brief →"
                />
              ))}
            </div>
          )}
        </div>

        <PublicReviewsSection
          reviews={reviews}
          currentUserId={user?.id}
          accessToken={accessToken}
          title={reviews.length > 0 ? `Creator Reviews (${reviews.length})` : 'Creator Reviews'}
          emptyMessage={`No published creator reviews for ${profile.name} yet.`}
          reviewerLabel="Verified Creator Collaborator"
        />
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
    </div>
  );
}
