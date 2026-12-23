'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Bell, Sparkles } from 'lucide-react';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import { dashboardService, type CreatorDashboardBundle } from '../../../lib/dashboard-service';
import {
  formatDeadlineCountdown,
  formatInrCompact,
  formatInrExact,
} from '../../../lib/discovery-utils';
import { HeroStatCard } from '../../../components/discovery/HeroStatCard';
import { BriefSummaryCard } from '../../../components/discovery/BriefSummaryCard';
import { PersonDiscoveryCard } from '../../../components/discovery/PersonDiscoveryCard';
import { ConnectionRequestModal } from '../../../components/discovery/ConnectionRequestModal';
import { ConnectionLimitModal } from '../../../components/discovery/ConnectionLimitModal';
import { useConnectionOutreach } from '../../../components/discovery/useConnectionOutreach';
import { GateDialog } from '../../../components/common/GateDialog';
import { getRoleHomeSectionVariant } from '../../../lib/catalogue-rules';
import { portfolioService } from '../../../lib/portfolio-service';

export default function CreatorHomePage() {
  const { user, accessToken } = useAuth();
  const [bundle, setBundle] = useState<CreatorDashboardBundle | null>(null);
  const [portfolioCount, setPortfolioCount] = useState<number | null>(null);
  const [l1NudgeOpen, setL1NudgeOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const outreach = useConnectionOutreach(accessToken);
  const homeVariant = getRoleHomeSectionVariant(user?.roles);

  useEffect(() => {
    if (!user?.id || !accessToken) return;
    let active = true;
    setLoading(true);

    Promise.all([
      dashboardService.getCreatorHomeBundle(user.id, accessToken, user),
      homeVariant === 'PROFESSIONAL'
        ? portfolioService.listOwnerItems(user.id, accessToken).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([data, ownerPortfolio]) => {
        if (active) {
          setBundle(data);
          if (ownerPortfolio) setPortfolioCount(ownerPortfolio.quotaUsed);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load creator dashboard.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user, accessToken, homeVariant]);

  const dashboard = bundle?.dashboard;
  const ratingAvg = bundle?.reputation?.averageRating;
  const reviewCount = bundle?.reputation?.totalReviews ?? 0;
  const completedProjects = bundle?.reputation?.completedProjectCount ?? 0;

  const activeDeliverable = bundle?.activeDeliverableProject;
  const pendingDeliverable = activeDeliverable?.deliverables?.find(
    (d) => d.status === 'PENDING' || d.status === 'REVISION_REQUESTED',
  );

  const opportunities = Array.isArray(dashboard?.opportunities)
    ? (dashboard.opportunities as Array<Record<string, unknown>>)
    : [];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-[12px] font-bold text-[#2E9E6B] mb-1.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="cc-live-dot absolute inline-flex h-full w-full rounded-full bg-[#2E9E6B] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#2E9E6B]" />
            </span>
            <span>Open for Collaborations</span>
          </div>

          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.03em] text-[#14110F] leading-tight">
            {dashboard?.greeting || 'Creator Studio'}
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Track live deliverables, curated brand briefs, and verified reputation metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/profile/creator-details"
            className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
          >
            Rate Card
          </Link>
          <Link
            href="/profile/setup"
            className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
          >
            Profile Setup
          </Link>
          <Link
            href="/notifications"
            className="inline-flex items-center gap-1.5 justify-center min-h-[36px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Notifications</span>
          </Link>
        </div>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[16px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading live creator workspace…</span>
        </div>
      ) : bundle ? (
        <>
          {/* 2-up Hero Stat Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <HeroStatCard
              variant="dark"
              eyebrow="Earned This Month"
              value={formatInrCompact(bundle.liveEarningsThisMonthInr)}
              subtitle={`${bundle.paidCampaignsThisMonth} completed ${
                bundle.paidCampaignsThisMonth === 1 ? 'campaign' : 'campaigns'
              } this month`}
            />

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
                  ? `${reviewCount} published brand reviews · ${completedProjects} completed`
                  : `${Number(bundle.dashboard.stats?.openBriefsCount ?? 0)} open briefs live now`
              }
            />
          </div>

          {/* Main 2-column Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
            <div className="space-y-4">
              {/* Role-Specific Home Section (D02 Professional / D03 Podcaster) */}
              {homeVariant === 'PROFESSIONAL' ? (
                <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
                      D02 · Professional Showcase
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
                      D03 · Podcast Studio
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

                {activeDeliverable ? (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[16px] font-extrabold text-[#14110F]">
                          {pendingDeliverable?.title || activeDeliverable.title}
                        </div>
                        <div className="text-[12.5px] text-[#6F675E] mt-0.5">
                          {activeDeliverable.title} · Total{' '}
                          {formatInrExact(Math.round((activeDeliverable.totalAmount || 0) / 100))}
                          {pendingDeliverable?.dueDate
                            ? ` · ${formatDeadlineCountdown(pendingDeliverable.dueDate)}`
                            : ''}
                        </div>
                      </div>
                      <Link
                        href="/notifications"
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

                {opportunities.length === 0 ? (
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

                {dashboard?.recommendations && dashboard.recommendations.length > 0 ? (
                  <div className="space-y-2.5">
                    {dashboard.recommendations.slice(0, 4).map((person: ModuleDProfileCard) => (
                      <PersonDiscoveryCard
                        key={person.id}
                        profile={person}
                        compact
                        actionLabel="Connect"
                        actionVariant="outline"
                        onAction={(target) =>
                          outreach.sendConnection({
                            userId: target.userId || target.id,
                            name: target.name,
                            handle: target.handle,
                          })
                        }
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
                    Profile Strength · {bundle.computedCompletionPercentage}%
                  </strong>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EAF7F0] text-[#2E9E6B] text-[11px] font-bold">
                    Live
                  </span>
                </div>
                <p className="text-[12px] text-[#6F675E]">
                  {typeof outreach.toast.remainingQuota === 'number'
                    ? `${outreach.toast.remainingQuota} of 5 daily connection requests remaining today.`
                    : 'Free tier includes 5 connection outreach requests per day.'}
                </p>

                {bundle.computedCompletionPercentage < 100 ? (
                  <button
                    type="button"
                    onClick={() => setL1NudgeOpen(true)}
                    className="inline-flex items-center gap-1.5 mt-3 text-[12px] font-extrabold text-[#14110F] underline"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Complete L1 Profile (DLG-20)</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </>
      ) : null}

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
        detailText={`Your profile is ${bundle?.computedCompletionPercentage ?? 0}% complete. Reach 100% of required fields to unlock Level 1 applying.`}
        onClose={() => setL1NudgeOpen(false)}
      />
    </div>
  );
}
