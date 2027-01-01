'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import type { AssignmentResponse, AssignmentStatus } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { assignmentsWorkflowService } from '../../../../lib/assignments-workflow-service';
import { dashboardService } from '../../../../lib/dashboard-service';
import { BRIEF_STATUS_META } from '../../../../lib/assignments-config';
import { formatDeadlineCountdown } from '../../../../lib/discovery-utils';
import { formatInrRangeFromPaise } from '../../../../lib/monetization/money-math';
import { canPostAssignment } from '../../../../lib/catalogue-rules';
import { ConfirmActionDialog } from '../../../../components/common/ConfirmActionDialog';

type PosterStatusTab = 'ALL' | AssignmentStatus;

export default function BrandBriefsCockpitPage() {
  const { user, accessToken } = useAuth();
  const canPost = canPostAssignment(user?.roles);

  const [briefs, setBriefs] = useState<AssignmentResponse[]>([]);
  const [statusTab, setStatusTab] = useState<PosterStatusTab>('ALL');
  const [totalApplicants, setTotalApplicants] = useState(0);
  const [hiredCount, setHiredCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [closeTarget, setCloseTarget] = useState<AssignmentResponse | null>(null);

  const loadBriefs = useCallback(async () => {
    if (!canPost || !accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [mine, homeBundle] = await Promise.all([
        assignmentsWorkflowService.getBrandAssignments(accessToken),
        dashboardService.getBrandHomeBundle(accessToken).catch(() => null),
      ]);
      setBriefs(mine);
      const stats = homeBundle?.dashboard?.stats || {};
      setTotalApplicants(Number(stats.totalApplicants ?? 0));
      setHiredCount(Number(stats.hiredCount ?? 0));
      setErrorMsg(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load posted assignments.');
    } finally {
      setLoading(false);
    }
  }, [canPost, accessToken]);

  useEffect(() => {
    void loadBriefs();
  }, [loadBriefs]);

  const filteredBriefs = useMemo(() => {
    if (statusTab === 'ALL') return briefs;
    return briefs.filter((b) => b.status === statusTab);
  }, [briefs, statusTab]);

  if (!canPost) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 text-center space-y-3">
        <h1 className="text-[22px] font-black text-[#14110F]">Poster Access Required</h1>
        <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">
          Publishing paid briefs requires a Brand, Creator, or Podcaster account.
        </p>
        <Link
          href="/assignments"
          className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] font-extrabold text-[12.5px] text-[#14110F]"
        >
          Browse Creator Assignments
        </Link>
      </div>
    );
  }

  const activeBriefsCount = briefs.filter((b) => b.status === 'PUBLISHED').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-black tracking-[-0.025em] text-[#14110F]">
            My Paid Briefs
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Manage active hiring pipelines or launch creator matching to invite talent directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/discover/recommendations"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold hover:bg-[#2A2521]"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFD64A]" aria-hidden="true" />
            <span>Find Creators</span>
          </Link>
          <Link
            href="/brand/briefs/new"
            className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[#14110F] text-[12px] font-extrabold"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Post Paid Brief</span>
          </Link>
        </div>
      </div>

      {/* 3-Up Cockpit Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 text-center">
          <div className="text-[26px] font-black text-[#14110F]">{activeBriefsCount}</div>
          <div className="text-[11px] font-extrabold text-[#A39A8F] uppercase mt-1">
            Active Briefs
          </div>
        </div>
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 text-center">
          <div className="text-[26px] font-black text-[#C98A16]">{totalApplicants}</div>
          <div className="text-[11px] font-extrabold text-[#A39A8F] uppercase mt-1">Applicants</div>
        </div>
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 text-center">
          <div className="text-[26px] font-black text-[#2E9E6B]">{hiredCount}</div>
          <div className="text-[11px] font-extrabold text-[#A39A8F] uppercase mt-1">Hired</div>
        </div>
      </div>

      {/* Status Filter Tabs (G04: Draft | Published | In progress | Completed | Closed) */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'ALL', label: `All (${briefs.length})` },
            { id: 'DRAFT', label: `Draft (${briefs.filter((b) => b.status === 'DRAFT').length})` },
            {
              id: 'PUBLISHED',
              label: `Published (${briefs.filter((b) => b.status === 'PUBLISHED').length})`,
            },
            {
              id: 'IN_PROGRESS',
              label: `In progress (${briefs.filter((b) => b.status === 'IN_PROGRESS').length})`,
            },
            {
              id: 'COMPLETED',
              label: `Completed (${briefs.filter((b) => b.status === 'COMPLETED').length})`,
            },
            {
              id: 'CLOSED',
              label: `Closed (${briefs.filter((b) => b.status === 'CLOSED').length})`,
            },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusTab(tab.id)}
            className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold transition-colors ${
              statusTab === tab.id
                ? 'bg-[#14110F] text-white'
                : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[16px] border border-[#F6C4C0] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading your paid briefs…</span>
        </div>
      ) : briefs.length === 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 text-center space-y-3">
          <h2 className="text-[17px] font-black text-[#14110F]">No paid briefs posted yet</h2>
          <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">
            Launch our 5-step Paid Brief Wizard to start receiving verified creator pitches.
          </p>
          <Link
            href="/brand/briefs/new"
            className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
          >
            + Post Paid Brief
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredBriefs.map((brief, idx) => {
            const meta = BRIEF_STATUS_META[brief.status] || BRIEF_STATUS_META.PUBLISHED;
            return (
              <div
                key={brief.id}
                className={`rounded-[20px] p-5 flex flex-col justify-between gap-4 ${
                  idx === 0
                    ? 'bg-[#FFFDF7] border-[1.5px] border-[#14110F]'
                    : 'bg-white border border-[#E7E0D5]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${meta.pillClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-[12px] font-extrabold text-[#D8483C]">
                      {formatDeadlineCountdown(brief.deadline)}
                    </span>
                  </div>

                  <h2 className="text-[18px] font-black text-[#14110F]">{brief.title}</h2>
                  <div className="text-[12.5px] text-[#6F675E] mt-1">
                    Budget: {formatInrRangeFromPaise(brief.budgetMin, brief.budgetMax)} ·{' '}
                    {brief.requirements.length} Requirements ·{' '}
                    {brief.location || (brief.isRemote ? 'Remote' : 'India')}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#EFE9DF]">
                  {brief.status === 'PUBLISHED' ? (
                    <button
                      type="button"
                      onClick={() => setCloseTarget(brief)}
                      className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-full bg-white border border-[#E7E0D5] hover:border-[#D8483C] text-[12px] font-extrabold text-[#D8483C]"
                    >
                      Close Brief
                    </button>
                  ) : null}
                  <Link
                    href={`/brand/briefs/${encodeURIComponent(brief.id)}/applicants`}
                    className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-white border border-[#14110F] hover:bg-[#FAF6EF] text-[12px] font-extrabold text-[#14110F]"
                  >
                    Manage Applicants →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmActionDialog
        isOpen={Boolean(closeTarget)}
        title="Close assignment? (DLG-37)"
        description="Closing this brief stops new pitches and notifies open applicants that the role is closed."
        confirmLabel="Close Assignment"
        destructive
        onClose={() => setCloseTarget(null)}
        onConfirm={async () => {
          if (!closeTarget || !accessToken) return;
          await assignmentsWorkflowService.closeAssignment(
            closeTarget.id,
            closeTarget.version,
            accessToken,
          );
          await loadBriefs();
        }}
      />
    </div>
  );
}
