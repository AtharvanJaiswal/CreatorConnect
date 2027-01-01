'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { dashboardService, type BrandDashboardBundle } from '../../../../lib/dashboard-service';
import { fetchPendingReviews } from '../../../../lib/reviews-workflow-service';
import { formatInrRangeFromPaise } from '../../../../lib/monetization/money-math';
import { PersonDiscoveryCard } from '../../../../components/discovery/PersonDiscoveryCard';
import { ConnectionRequestModal } from '../../../../components/discovery/ConnectionRequestModal';
import { ConnectionLimitModal } from '../../../../components/discovery/ConnectionLimitModal';
import { useConnectionOutreach } from '../../../../components/discovery/useConnectionOutreach';
import { GateDialog } from '../../../../components/common/GateDialog';
import { ResponsiveActionBar } from '../../../../components/layout/ResponsiveActionBar';
import { getResponsiveGridCols } from '../../../../lib/responsive-utils';

export default function BrandHomePage() {
  const { user, accessToken } = useAuth();
  const [bundle, setBundle] = useState<BrandDashboardBundle | null>(null);
  const [pendingReviewsCount, setPendingReviewsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const outreach = useConnectionOutreach(accessToken);
  const [l2GateOpen, setL2GateOpen] = useState(false);
  const isBrandRole = user?.roles?.includes('BRAND') ?? false;

  useEffect(() => {
    let active = true;
    if (!isBrandRole) {
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      dashboardService.getBrandHomeBundle(accessToken),
      fetchPendingReviews(accessToken).catch((err) => {
        console.warn('[brand/home] Pending reviews lookup failed:', err);
        return [];
      }),
    ])
      .then(([data, pendingRevs]) => {
        if (active) {
          setBundle(data);
          setPendingReviewsCount(Array.isArray(pendingRevs) ? pendingRevs.length : 0);
          setErrorMsg(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load brand dashboard.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [accessToken, isBrandRole]);

  if (!isBrandRole) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-8 text-center space-y-3">
        <h1 className="text-[22px] font-black text-[#14110F]">Brand Workspace Required</h1>
        <p className="text-[13.5px] text-[#6F675E] max-w-md mx-auto">
          Your signed-in account does not hold the Brand role. Use Creator Home to manage briefs,
          discover peers, and track deliverables.
        </p>
        <div className="pt-2">
          <Link
            href="/home"
            className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] font-extrabold text-[13px] text-[#14110F]"
          >
            Go to Creator Home
          </Link>
        </div>
      </div>
    );
  }

  const stats = bundle?.dashboard?.stats || {};
  const openBriefsCount =
    bundle?.myAssignments?.filter((a) => a.status === 'PUBLISHED').length ??
    Number(stats.activeBriefs ?? 0);
  const activeProjectsCount =
    bundle?.clientProjects?.filter((p) => p.status !== 'COMPLETED' && p.status !== 'CANCELLED')
      .length ?? Number(stats.hiredCount ?? 0);
  const pipeline = Array.isArray(bundle?.dashboard?.campaignPipeline)
    ? (bundle!.dashboard!.campaignPipeline as Array<Record<string, unknown>>)
    : [];
  const featured = bundle?.dashboard?.featuredCreators || bundle?.dashboard?.recommendations || [];

  return (
    <div className="space-y-6 min-w-0">
      <ResponsiveActionBar
        eyebrow={<div className="text-[12px] font-bold text-[#6F675E]">Brand Dashboard</div>}
        title="Campaign Overview"
        subtitle={
          bundle?.dashboard?.greeting ||
          'Manage live briefs, applicants, and rule-based creator discovery.'
        }
        actions={
          <>
            <Link
              href="/brand/briefs/new"
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] border border-[#14110F] text-[13px] font-extrabold text-[#14110F]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Post Paid Brief</span>
            </Link>
            <button
              type="button"
              onClick={() => setL2GateOpen(true)}
              className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12.5px] font-extrabold text-[#14110F]"
            >
              Verification Status
            </button>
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

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading campaign pipeline…</span>
        </div>
      ) : (
        <>
          {/* Matchmaking Banner + 3-up Live Counters */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-4 items-stretch">
            <div
              className="rounded-[22px] border border-[#C9B6F7] p-6 flex flex-wrap items-center justify-between gap-4"
              style={{
                background: 'linear-gradient(135deg, #FFFDF7 0%, #F4EEFD 62%, #E8DDFC 100%)',
              }}
            >
              <div className="flex-1 min-w-0">
                <div className="inline-flex items-center gap-1 text-[10.5px] font-extrabold tracking-[0.08em] text-[#4A377D] mb-1 uppercase">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  <span>Smart Creator Finder</span>
                </div>
                <h2 className="text-[19px] font-black text-[#14110F]">AI &amp; Rule Matchmaking</h2>
                <p className="text-[13px] text-[#6F675E] mt-1">
                  Search creators in plain English, compare side-by-side, and add matches straight
                  to your shortlists.
                </p>
              </div>

              <Link
                href="/matchmaking"
                className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#14110F] hover:bg-[#2A2521] text-white text-[13px] font-extrabold shrink-0"
              >
                Open Matchmaking →
              </Link>
            </div>

            <div className={`grid ${getResponsiveGridCols('stats-3')} gap-2.5`}>
              <Link
                href="/brand/briefs"
                className="bg-white border border-[#E7E0D5] hover:border-[#14110F] rounded-[20px] p-4 flex flex-col items-center justify-center text-center transition-colors"
              >
                <div className="text-[22px] font-black text-[#14110F] tabular-nums">
                  {openBriefsCount}
                </div>
                <div className="text-[10.5px] font-bold text-[#A39A8F] mt-0.5 uppercase">
                  Open Briefs
                </div>
              </Link>
              <Link
                href="/projects"
                className="bg-white border border-[#E7E0D5] hover:border-[#14110F] rounded-[20px] p-4 flex flex-col items-center justify-center text-center transition-colors"
              >
                <div className="text-[22px] font-black text-[#14110F] tabular-nums">
                  {activeProjectsCount}
                </div>
                <div className="text-[10.5px] font-bold text-[#A39A8F] mt-0.5 uppercase">
                  Active Projects
                </div>
              </Link>
              <Link
                href="/reviews"
                className="bg-white border border-[#E7E0D5] hover:border-[#14110F] rounded-[20px] p-4 flex flex-col items-center justify-center text-center transition-colors"
              >
                <div className="text-[22px] font-black text-[#14110F] tabular-nums">
                  {pendingReviewsCount}
                </div>
                <div className="text-[10.5px] font-bold text-[#A39A8F] mt-0.5 uppercase">
                  Pending Reviews
                </div>
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/matchmaking"
              className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              Matchmaking
            </Link>
            <Link
              href="/projects"
              className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              Projects ({activeProjectsCount})
            </Link>
            <Link
              href="/discover/saved"
              className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              Saved Shortlists
            </Link>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Active Briefs Pipeline */}
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F] mb-3">
                  Your Campaign Pipeline
                </div>

                {pipeline.length > 0 ? (
                  <div className="space-y-4">
                    {pipeline.slice(0, 3).map((b) => {
                      const applied = Number(b.appliedCount ?? 0);
                      const maxApplicants = Math.max(1, Number(b.maxApplicants ?? 50));
                      const pct = Math.min(100, Math.round((applied / maxApplicants) * 100));
                      return (
                        <div
                          key={String(b.id)}
                          className="rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5] p-4"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="px-2.5 py-0.5 rounded-full bg-[#EAF7F0] text-[#2E9E6B] text-[11px] font-bold">
                              {String(b.status || 'PUBLISHED')}
                            </span>
                            <span className="text-[12px] font-bold text-[#6F675E]">
                              {String(b.budgetFormatted || 'Budget set')}
                            </span>
                          </div>
                          <div className="text-[15.5px] font-extrabold text-[#14110F]">
                            {String(b.title)}
                          </div>
                          <div className="flex items-center justify-between text-[11.5px] font-bold text-[#6F675E] mt-2">
                            <span>{applied} Applicants</span>
                            <span>{Number(b.daysLeft ?? 0)} days left</span>
                          </div>
                          <div className="h-2 rounded-full bg-[#E7E0D5] overflow-hidden mt-2">
                            <div
                              className="h-full bg-[#14110F] rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : bundle?.myAssignments && bundle.myAssignments.length > 0 ? (
                  <div className="space-y-3">
                    {bundle.myAssignments.slice(0, 3).map((a) => (
                      <div
                        key={a.id}
                        className="rounded-[16px] bg-[#FAF6EF] border border-[#E7E0D5] p-4"
                      >
                        <div className="text-[15px] font-extrabold text-[#14110F]">{a.title}</div>
                        <div className="text-[12px] text-[#6F675E] mt-0.5">
                          {formatInrRangeFromPaise(a.budgetMin, a.budgetMax)} · {a.status}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[13px] text-[#6F675E]">
                    No active paid briefs yet for your brand account.
                  </p>
                )}
              </div>

              <div>
                <Link
                  href="/discover"
                  className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full border border-[#E7E0D5] bg-white hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
                >
                  Browse Creators →
                </Link>
              </div>
            </div>

            {/* Featured Creators */}
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-[0.07em] text-[#A39A8F]">
                  Featured Creators Available
                </span>
                <Link
                  href="/discover?role=CREATOR"
                  className="text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
                >
                  Explore all →
                </Link>
              </div>

              {featured.length > 0 ? (
                <div className="space-y-2.5">
                  {featured
                    .filter(
                      (creator: ModuleDProfileCard) => (creator.userId || creator.id) !== user?.id,
                    )
                    .slice(0, 3)
                    .map((creator: ModuleDProfileCard) => (
                      <PersonDiscoveryCard
                        key={creator.id}
                        profile={creator}
                        currentUserId={user?.id}
                        actionLabel="Invite"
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
                <p className="text-[13px] text-[#6F675E]">
                  No active creators found in discovery directory yet.
                </p>
              )}
            </div>
          </div>
        </>
      )}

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
        isOpen={l2GateOpen}
        kind="L2_VERIFICATION"
        detailText="Brand accounts need Level 2 Verification to publish unlimited assignments and unlock priority hiring."
        onClose={() => setL2GateOpen(false)}
      />
    </div>
  );
}
