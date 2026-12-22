'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Plus, Sparkles } from 'lucide-react';
import type { AssignmentResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { assignmentsWorkflowService } from '../../../../lib/assignments-workflow-service';
import { dashboardService } from '../../../../lib/dashboard-service';
import { BRIEF_STATUS_META } from '../../../../lib/assignments-config';
import { formatDeadlineCountdown, formatInrRange } from '../../../../lib/discovery-utils';

export default function BrandBriefsCockpitPage() {
  const { user, accessToken } = useAuth();
  const isBrand = user?.roles?.includes('BRAND') ?? false;

  const [briefs, setBriefs] = useState<AssignmentResponse[]>([]);
  const [totalApplicants, setTotalApplicants] = useState(0);
  const [hiredCount, setHiredCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!isBrand || !accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([
      assignmentsWorkflowService.getBrandAssignments(accessToken),
      dashboardService.getBrandHomeBundle(accessToken).catch(() => null),
    ])
      .then(([mine, homeBundle]) => {
        if (!active) return;
        setBriefs(mine);
        const stats = homeBundle?.dashboard?.stats || {};
        setTotalApplicants(Number(stats.totalApplicants ?? 0));
        setHiredCount(Number(stats.hiredCount ?? 0));
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load brand briefs.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isBrand, accessToken]);

  if (!isBrand) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 text-center space-y-3">
        <h1 className="text-[22px] font-black text-[#14110F]">Brand Workspace Required</h1>
        <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">
          Publishing paid briefs and managing applicants requires a Brand role account.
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
      <div className="grid grid-cols-3 gap-3">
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
          {briefs.map((brief, idx) => {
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
                    Budget: {formatInrRange(brief.budgetMin, brief.budgetMax)} ·{' '}
                    {brief.requirements.length} Requirements ·{' '}
                    {brief.location || (brief.isRemote ? 'Remote' : 'India')}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFE9DF]">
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
    </div>
  );
}
