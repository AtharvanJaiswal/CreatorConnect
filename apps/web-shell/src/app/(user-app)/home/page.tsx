'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, Sparkles } from 'lucide-react';
import type {
  HomeDashboardResponse,
  ModuleDProfileCard,
  ProjectResponse,
  ReputationSummaryResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import { computeCreatorProjectMetrics, dashboardService } from '../../../lib/dashboard-service';
import { formatDeadlineCountdown, formatInrCompact } from '../../../lib/discovery-utils';
import { formatInrFromPaise } from '../../../lib/monetization/money-math';
import { HeroStatCard } from '../../../components/discovery/HeroStatCard';
import { ResponsiveActionBar } from '../../../components/layout/ResponsiveActionBar';
import { BriefSummaryCard } from '../../../components/discovery/BriefSummaryCard';
import { PersonDiscoveryCard } from '../../../components/discovery/PersonDiscoveryCard';
import { ConnectionRequestModal } from '../../../components/discovery/ConnectionRequestModal';
import { ConnectionLimitModal } from '../../../components/discovery/ConnectionLimitModal';
import { useConnectionOutreach } from '../../../components/discovery/useConnectionOutreach';
import { GateDialog } from '../../../components/common/GateDialog';
import { getRoleHomeSectionVariant } from '../../../lib/catalogue-rules';
import { portfolioService } from '../../../lib/portfolio-service';
import { discoveryService } from '../../../lib/discovery-service';
import {
  formatCompactFollowersCount,
  resolveCardRelationshipState,
} from '../../../lib/discovery-utils';
import { FollowStateMachine } from '@creatorconnect/utils';

export default function CreatorHomePage() {
  const { user, accessToken } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;

  const [dashboard, setDashboard] = useState<HomeDashboardResponse | null>(null);
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [reputation, setReputation] = useState<ReputationSummaryResponse | null>(null);
  const [computedCompletionPct, setComputedCompletionPct] = useState<number | null>(null);
  const [portfolioCount, setPortfolioCount] = useState<number | null>(null);

  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [reputationLoading, setReputationLoading] = useState(true);
  const [completionLoading, setCompletionLoading] = useState(true);

  const [l1NudgeOpen, setL1NudgeOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const outreach = useConnectionOutreach(accessToken);
  const homeVariant = getRoleHomeSectionVariant(user?.roles);
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !accessToken) return;
    let active = true;

    setDashboardLoading(true);
    setProjectsLoading(true);
    setReputationLoading(true);
    setCompletionLoading(true);
    setErrorMsg(null);

    dashboardService
      .getCreatorDashboard(accessToken)
      .then((res) => {
        if (active) {
          setDashboard(res);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load creator dashboard.');
        }
      })
      .finally(() => {
        if (active) setDashboardLoading(false);
      });

    dashboardService
      .getTalentProjects(accessToken)
      .then((res) => {
        if (active) setProjects(res);
      })
      .catch((err: unknown) => {
        console.warn('[home] Failed to load talent projects:', err);
        if (active) {
          setErrorMsg(
            (prev) =>
              prev || (err instanceof Error ? err.message : 'Unable to load active projects.'),
          );
        }
      })
      .finally(() => {
        if (active) setProjectsLoading(false);
      });

    dashboardService
      .getUserReputation(userId, accessToken)
      .then((res) => {
        if (active) setReputation(res);
      })
      .catch((err: unknown) => {
        console.warn('[home] Failed to load reputation summary:', err);
        if (active) {
          setErrorMsg(
            (prev) =>
              prev || (err instanceof Error ? err.message : 'Unable to load reputation metrics.'),
          );
        }
      })
      .finally(() => {
        if (active) setReputationLoading(false);
      });

    dashboardService
      .getCreatorCompletionPercentage(accessToken, userRef.current)
      .then((pct) => {
        if (active && pct !== null) {
          setComputedCompletionPct(pct);
        }
      })
      .finally(() => {
        if (active) setCompletionLoading(false);
      });

    if (homeVariant === 'PROFESSIONAL') {
      portfolioService
        .listOwnerItems(userId, accessToken)
        .then((ownerPortfolio) => {
          if (active && ownerPortfolio) {
            setPortfolioCount(ownerPortfolio.quotaUsed);
          }
        })
        .catch((err) => {
          console.warn('[home] Optional portfolio quota lookup failed:', err);
        });
    }

    return () => {
      active = false;
    };
  }, [userId, accessToken, homeVariant]);

  const { liveEarningsThisMonthInr, paidCampaignsThisMonth, activeDeliverableProject } = useMemo(
    () => computeCreatorProjectMetrics(projects),
    [projects],
  );

  const ratingAvg = reputation?.averageRating;
  const reviewCount = reputation?.totalReviews ?? 0;
  const completedProjects = reputation?.completedProjectCount ?? 0;
  const effectiveCompletionPct = computedCompletionPct ?? dashboard?.completionPercentage ?? 0;

  const activeDeliverable = activeDeliverableProject;
  const pendingDeliverable = activeDeliverable?.deliverables?.find(
    (d) => d.status === 'PENDING' || d.status === 'REVISION_REQUESTED',
  );

  const opportunities = Array.isArray(dashboard?.opportunities)
    ? (dashboard.opportunities as Array<Record<string, unknown>>)
    : [];

  return (
    <div className="space-y-6 min-w-0">
      {/* Header Row */}
      <ResponsiveActionBar
        eyebrow={
          <div className="inline-flex items-center gap-2 text-[12px] font-bold text-[#2E9E6B]">
            <span className="relative flex h-2.5 w-2.5">
              <span className="cc-live-dot absolute inline-flex h-full w-full rounded-full bg-[#2E9E6B] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#2E9E6B]" />
            </span>
            <span>Open for Collaborations</span>
          </div>
        }
        title={dashboard?.greeting || 'Creator Studio'}
        subtitle="Track live deliverables, curated brand briefs, and verified reputation metrics."
        actions={
          <>
            <Link
              href="/profile/creator-details"
              className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              Rate Card
            </Link>
            <Link
              href="/profile/setup"
              className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              Profile Setup
            </Link>
            <Link
              href="/notifications"
              className="inline-flex items-center gap-1.5 justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
            >
              <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Notifications</span>
            </Link>
          </>
        }
      />

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[16px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {/* 2-up Hero Stat Cards (Independent skeletons, zero page-wide blocking) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projectsLoading ? (
          <div
            aria-busy="true"
            aria-label="Loading earnings summary"
            className="rounded-[22px] bg-[#14110F] text-white p-5 sm:p-6 min-h-[126px] animate-pulse space-y-2.5"
          >
            <div className="h-3 w-28 rounded-full bg-white/15" />
            <div className="h-8 w-24 rounded-lg bg-white/20" />
            <div className="h-3 w-40 rounded-full bg-white/10" />
          </div>
        ) : (
          <HeroStatCard
            variant="dark"
            eyebrow="Earned This Month"
            value={formatInrCompact(liveEarningsThisMonthInr)}
            subtitle={`${paidCampaignsThisMonth} completed ${
              paidCampaignsThisMonth === 1 ? 'campaign' : 'campaigns'
            } this month`}
          />
        )}

        {reputationLoading ? (
          <div
            aria-busy="true"
            aria-label="Loading reputation summary"
            className="rounded-[22px] bg-white border border-[#E7E0D5] p-5 sm:p-6 min-h-[126px] animate-pulse space-y-2.5"
          >
            <div className="h-3 w-32 rounded-full bg-[#EFE9DF]" />
            <div className="h-8 w-28 rounded-lg bg-[#EFE9DF]" />
            <div className="h-3 w-44 rounded-full bg-[#F2ECE1]" />
          </div>
        ) : (
          <Link
            href="/reviews"
            className="block rounded-[22px] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14110F]"
          >
            <HeroStatCard
              variant="light"
              eyebrow="Verified Brand Rating"
              value={
                ratingAvg !== null && ratingAvg !== undefined && reviewCount > 0
                  ? `${ratingAvg.toFixed(1)} ★`
                  : 'No reviews yet'
              }
              subtitle={
                reviewCount > 0
                  ? `${reviewCount} published brand reviews · ${completedProjects} completed →`
                  : `${Number(dashboard?.stats?.openBriefsCount ?? 0)} open briefs · View Reviews →`
              }
            />
          </Link>
        )}
      </div>

      {/* Main 2-column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
        <div className="space-y-4">
          {/* Role-Specific Home Section (D02 Professional / D03 Podcaster) */}
          {homeVariant === 'PROFESSIONAL' ? (
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
                  Professional Showcase
                </div>
                <div className="text-[16px] font-extrabold text-[#14110F] mt-0.5">
                  {portfolioCount !== null
                    ? `${portfolioCount} portfolio ${portfolioCount === 1 ? 'sample' : 'samples'} published`
                    : 'Showcase your editing, DOP, or production craft'}
                </div>
                <p className="text-[12.5px] text-[#6F675E] mt-0.5">
                  Brands inspect your uploaded work samples before shortlisting.
                </p>
              </div>
              <Link
                href="/portfolio"
                className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
              >
                {portfolioCount === 0 ? '+ Add Work' : 'Manage Portfolio →'}
              </Link>
            </div>
          ) : null}

          {homeVariant === 'PODCASTER' ? (
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
                  Podcast Studio
                </div>
                <div className="text-[16px] font-extrabold text-[#14110F] mt-0.5">
                  Suggested editors, sound engineers &amp; guests
                </div>
                <p className="text-[12.5px] text-[#6F675E] mt-0.5">
                  Find production crew for your upcoming episodes or post an assignment brief.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/discover?role=PROFESSIONAL"
                  className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
                >
                  Find Editors
                </Link>
                <Link
                  href="/brand/briefs/new"
                  className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-[#FFD64A] text-[12px] font-extrabold text-[#14110F]"
                >
                  Post Brief
                </Link>
              </div>
            </div>
          ) : null}

          {/* Active Deliverable */}
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
                Active Deliverable
              </span>
              {activeDeliverable ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF8E6] text-[#C98A16] text-[11px] font-bold">
                  {activeDeliverable.status.replace(/_/g, ' ')}
                </span>
              ) : null}
            </div>

            {projectsLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading active deliverables"
                className="space-y-2 animate-pulse py-1"
              >
                <div className="h-5 w-48 rounded bg-[#EFE9DF]" />
                <div className="h-4 w-64 rounded bg-[#F2ECE1]" />
              </div>
            ) : activeDeliverable ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[16px] font-extrabold text-[#14110F]">
                      {pendingDeliverable?.title || activeDeliverable.title}
                    </div>
                    <div className="text-[12.5px] text-[#6F675E] mt-0.5">
                      {activeDeliverable.title} · Total{' '}
                      {formatInrFromPaise(activeDeliverable.totalAmount || 0)}
                      {pendingDeliverable?.dueDate
                        ? ` · ${formatDeadlineCountdown(pendingDeliverable.dueDate)}`
                        : ''}
                    </div>
                  </div>
                  <Link
                    href={`/projects/${encodeURIComponent(activeDeliverable.id)}`}
                    className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold hover:bg-[#2A2521]"
                  >
                    View Status
                  </Link>
                </div>
              </div>
            ) : (
              <div className="text-[13px] text-[#6F675E] py-2">
                No active deliverables assigned yet. Apply to open paid briefs below to start a
                milestone project.
              </div>
            )}
          </div>

          {/* Briefs Matching You */}
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
                Briefs Matching You
              </span>
              <Link
                href="/discover"
                className="text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
              >
                Browse all →
              </Link>
            </div>

            {dashboardLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading matching briefs"
                className="space-y-3 animate-pulse"
              >
                <div className="h-24 rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5]" />
                <div className="h-24 rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5]" />
              </div>
            ) : opportunities.length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-[#E7E0D5] p-6 text-center text-[13px] text-[#6F675E]">
                No published brand briefs matched right now. Explore creators and categories in
                Discover.
              </div>
            ) : (
              <div className="space-y-3">
                {opportunities.slice(0, 3).map((opp, idx) => (
                  <BriefSummaryCard
                    key={String(opp.id || idx)}
                    id={String(opp.id || idx)}
                    title={String(opp.title || 'Paid Brief')}
                    category={String(opp.category || 'Campaign')}
                    brandName={String(opp.brandName || 'Brand')}
                    location={String(opp.location || 'Remote')}
                    budgetFormatted={String(opp.budget || 'Custom')}
                    deadlineText={String(opp.daysLeft || 'Open')}
                    deliverableSummary={String(opp.deliverable || '')}
                    isVerifiedBrand={Boolean(opp.isVerified)}
                    highlighted={idx === 0}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Sidebar */}
        <div className="space-y-4">
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
                Recommended to Follow
              </span>
              <Link
                href="/discover/recommendations"
                className="text-[11.5px] font-bold text-[#6F675E] hover:text-[#14110F]"
              >
                See all
              </Link>
            </div>

            {dashboardLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading recommended profiles"
                className="space-y-2.5 animate-pulse"
              >
                <div className="h-16 rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5]" />
                <div className="h-16 rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5]" />
                <div className="h-16 rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5]" />
              </div>
            ) : dashboard?.recommendations && dashboard.recommendations.length > 0 ? (
              <div className="space-y-2.5">
                {dashboard.recommendations
                  .filter((person: ModuleDProfileCard) => (person.userId || person.id) !== userId)
                  .slice(0, 4)
                  .map((person: ModuleDProfileCard) => (
                    <PersonDiscoveryCard
                      key={person.id}
                      profile={person}
                      currentUserId={userId}
                      compact
                      onFollowToggle={async (target) => {
                        const targetId = target.userId || target.id;
                        const currentState = resolveCardRelationshipState(target);
                        const descriptor = FollowStateMachine.describeAction(currentState);
                        const isRemove =
                          descriptor.nextAction === 'UNFOLLOW' ||
                          descriptor.nextAction === 'CANCEL_REQUEST';
                        try {
                          const res = isRemove
                            ? await discoveryService.unfollowTarget(targetId, accessToken)
                            : await discoveryService.followTarget(targetId, accessToken);
                          const nextState =
                            res.relationshipState ?? (res.following ? 'FOLLOWING' : 'NONE');
                          setDashboard((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  recommendations: (prev.recommendations || []).map((rec) =>
                                    (rec.userId || rec.id) === targetId
                                      ? {
                                          ...rec,
                                          relationshipState: nextState,
                                          isFollowing: nextState === 'FOLLOWING',
                                          followersCount: res.followersCount,
                                          followersFormatted: formatCompactFollowersCount(
                                            res.followersCount,
                                          ),
                                        }
                                      : rec,
                                  ),
                                }
                              : prev,
                          );
                        } catch (err: unknown) {
                          setErrorMsg(
                            err instanceof Error
                              ? err.message
                              : 'Unable to update follow relationship.',
                          );
                        }
                      }}
                    />
                  ))}
              </div>
            ) : (
              <div className="text-[12.5px] text-[#6F675E]">
                Complete your categories &amp; city to unlock matched peers.
              </div>
            )}
          </div>

          <div className="rounded-[20px] border border-[#E7E0D5] p-5 bg-gradient-to-b from-white to-[#FAF6EF]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <strong className="text-[14px] font-black text-[#14110F]">
                Profile Strength ·{' '}
                {completionLoading && dashboardLoading ? '…' : `${effectiveCompletionPct}%`}
              </strong>
              <span className="px-2.5 py-0.5 rounded-full bg-[#EAF7F0] text-[#2E9E6B] text-[11px] font-bold">
                {completionLoading ? 'Syncing' : 'Live'}
              </span>
            </div>
            <p className="text-[12px] text-[#6F675E]">
              {typeof outreach.toast.remainingQuota === 'number'
                ? `${outreach.toast.remainingQuota} of 5 daily connection requests remaining today.`
                : 'Free tier includes 5 connection outreach requests per day.'}
            </p>

            {!completionLoading && effectiveCompletionPct < 100 ? (
              <button
                type="button"
                onClick={() => setL1NudgeOpen(true)}
                className="inline-flex items-center gap-1.5 mt-3 text-[12px] font-extrabold text-[#14110F] underline"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Complete Profile</span>
              </button>
            ) : null}
          </div>
        </div>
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

      <GateDialog
        isOpen={l1NudgeOpen}
        kind="L1_PROFILE"
        detailText={`Your profile is ${effectiveCompletionPct}% complete. Reach 100% of required fields to unlock Level 1 applying.`}
        onClose={() => setL1NudgeOpen(false)}
      />
    </div>
  );
}
