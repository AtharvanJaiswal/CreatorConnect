'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { HOW_MATCHING_WORKS_RULES } from '../../../../lib/discovery-config';
import { discoveryService } from '../../../../lib/discovery-service';
import { profileService } from '../../../../lib/profile-service';
import {
  extractMatchContext,
  rankRecommendationsByRules,
  type AnnotatedMatchCard,
} from '../../../../lib/discovery-utils';
import { PersonDiscoveryCard } from '../../../../components/discovery/PersonDiscoveryCard';
import { ConnectionRequestModal } from '../../../../components/discovery/ConnectionRequestModal';
import { ConnectionLimitModal } from '../../../../components/discovery/ConnectionLimitModal';
import { useConnectionOutreach } from '../../../../components/discovery/useConnectionOutreach';
import { useFollowRelationship } from '../../../../components/discovery/useFollowRelationship';

export default function DiscoverRecommendationsPage() {
  const { user, accessToken, isLoading: authLoading } = useAuth();
  const [ranked, setRanked] = useState<AnnotatedMatchCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const outreach = useConnectionOutreach(accessToken);
  const followRel = useFollowRelationship(ranked, setRanked, accessToken);
  const viewerUserId = user?.id ?? null;
  const primaryRole = user?.roles?.includes('BRAND') ? 'BRAND' : user?.roles?.[0] || 'CREATOR';

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    setLoading(true);

    Promise.all([
      discoveryService.getRecommendations(primaryRole, accessToken),
      profileService.getMeProfiles(accessToken).catch(() => null),
    ])
      .then(([recRes, myProfiles]) => {
        if (!active) return;
        const context = extractMatchContext(myProfiles?.creator ?? null);
        const visibleItems = viewerUserId
          ? recRes.items.filter((i) => (i.userId || i.id) !== viewerUserId)
          : recRes.items;
        setRanked(rankRecommendationsByRules(visibleItems, context));
        setErrorMsg(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load recommendations.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [primaryRole, accessToken, authLoading, viewerUserId]);

  return (
    <div className="space-y-5 min-w-0">
      <div>
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F] mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Discovery</span>
        </Link>
        <h1 className="cc-h1 font-black tracking-[-0.03em] text-[#14110F]">Recommended for You</h1>
        <p className="text-[13.5px] text-[#6F675E] mt-1">
          Transparent rule-based matching ranked by niche overlap, city proximity, and verified
          reviews.
        </p>
      </div>

      {errorMsg || followRel.followError ? (
        <div
          role="alert"
          className="rounded-[16px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg || followRel.followError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-stretch">
        <div>
          {loading ? (
            <div className="bg-white border border-[#E7E0D5] rounded-[22px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
              <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
              <span>Ranking recommended profiles…</span>
            </div>
          ) : ranked.length === 0 ? (
            <div className="bg-white border border-[#E7E0D5] rounded-[22px] p-8 text-center text-[13.5px] text-[#6F675E]">
              No active recommendations available yet. Complete your niche and city in{' '}
              <Link href="/profile/setup" className="font-bold text-[#14110F] underline">
                Profile Setup
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-3">
              {ranked.map((item, idx) => (
                <PersonDiscoveryCard
                  key={item.id}
                  profile={item}
                  currentUserId={viewerUserId}
                  highlighted={idx === 0}
                  matchReasons={item.computedMatchReasons}
                  actionBusy={followRel.busyUserIds.has(item.userId || item.id)}
                  onFollowToggle={followRel.toggleFollow}
                />
              ))}
            </div>
          )}
        </div>

        <aside className="rounded-[22px] border border-[#E7E0D5] bg-[#F2ECE1] p-6 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <h2 className="text-[16px] font-black text-[#14110F]">How Matching Works</h2>
            <div className="space-y-3 text-[12.5px] text-[#14110F]">
              {HOW_MATCHING_WORKS_RULES.map((rule) => (
                <div key={rule.step}>
                  <strong className="font-extrabold">{rule.step}:</strong>{' '}
                  <span className="text-[#6F675E]">{rule.detail}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-[#DFD7C9] text-[12px] text-[#6F675E]">
            No opaque AI ranking: every match pill above corresponds directly to verified profile
            attributes.
          </div>
        </aside>
      </div>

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
