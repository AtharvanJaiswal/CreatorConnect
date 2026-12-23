'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import type {
  ApplicationResponse,
  AssignmentResponse,
  PublicProfileResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../../../providers/auth-provider';
import { assignmentsWorkflowService } from '../../../../../../lib/assignments-workflow-service';
import { discoveryService } from '../../../../../../lib/discovery-service';
import { fetchUserProjects } from '../../../../../../lib/milestone-workflow-service';
import {
  computeApplicantMatchScore,
  generateAssignmentIdempotencyKey,
} from '../../../../../../lib/assignments-utils';
import { ApplicantQueueCard } from '../../../../../../components/assignments/ApplicantQueueCard';
import { ApplicantDeepDivePane } from '../../../../../../components/assignments/ApplicantDeepDivePane';
import { EscrowHireConfirmModal } from '../../../../../../components/assignments/EscrowHireConfirmModal';
import { PageContainer } from '../../../../../../components/layout/PageContainer';

type QueueFilter = 'ALL' | 'SHORTLISTED' | 'REVIEW' | 'ACCEPTED' | 'REJECTED';
type SortMode = 'match' | 'rate_asc' | 'rate_desc';

export default function BrandBriefApplicantsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const assignmentId = params?.id ? decodeURIComponent(params.id) : '';
  const { accessToken, isLoading: authLoading } = useAuth();

  const [assignment, setAssignment] = useState<AssignmentResponse | null>(null);
  const [applications, setApplications] = useState<ApplicationResponse[]>([]);
  const [profilesByUserId, setProfilesByUserId] = useState<Record<string, PublicProfileResponse>>(
    {},
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<QueueFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('match');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hireTarget, setHireTarget] = useState<ApplicationResponse | null>(null);

  const loadPipeline = useCallback(async () => {
    if (!assignmentId || !accessToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [briefData, appsData] = await Promise.all([
        assignmentsWorkflowService.getAssignment(assignmentId, accessToken),
        assignmentsWorkflowService.getAssignmentApplications(assignmentId, accessToken),
      ]);
      setAssignment(briefData);
      setApplications(appsData);
      if (appsData.length > 0 && !selectedId) {
        setSelectedId(appsData[0]!.id);
      }

      const uniqueIds = Array.from(new Set(appsData.map((a) => a.applicantId)));
      const loaded = await Promise.all(
        uniqueIds.map(async (uid) => {
          try {
            const res = await discoveryService.getPublicProfileBySlugOrId(uid, accessToken);
            return [uid, res.profile] as const;
          } catch {
            return null;
          }
        }),
      );
      const map: Record<string, PublicProfileResponse> = {};
      for (const entry of loaded) {
        if (entry) map[entry[0]] = entry[1];
      }
      setProfilesByUserId(map);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load applicant queue.');
    } finally {
      setLoading(false);
    }
  }, [assignmentId, accessToken, selectedId]);

  useEffect(() => {
    if (authLoading) return;
    if (!accessToken) {
      router.replace(
        `/login?redirect=/brand/briefs/${encodeURIComponent(assignmentId)}/applicants`,
      );
      return;
    }
    loadPipeline();
  }, [authLoading, accessToken, assignmentId, loadPipeline, router]);

  const enrichedApps = useMemo(() => {
    const reqTitles = (assignment?.requirements || []).map((r) => r.title.toLowerCase());
    const base = applications.map((app) => {
      const profile = profilesByUserId[app.applicantId] || null;
      const tags = (profile?.deliverableTags || []).map((t) => t.toLowerCase());
      const matchedSkillsCount =
        reqTitles.length > 0 && tags.length > 0
          ? tags.filter((t) => reqTitles.some((req) => req.includes(t) || t.includes(req))).length
          : tags.length > 0
            ? 1
            : 0;
      const sameCityOrRemote = Boolean(
        assignment?.isRemote ||
        (assignment?.location &&
          profile?.city &&
          profile.city.toLowerCase().includes(assignment.location.toLowerCase())),
      );
      const matchScore = assignment
        ? computeApplicantMatchScore({
            categoryMatch: Boolean(profile && profile.deliverableTags.length > 0),
            matchedSkillsCount,
            requiredSkillsCount: Math.max(1, reqTitles.length),
            sameCityOrRemote,
            isVerified: Boolean(profile?.isVerified),
          })
        : 70;
      return { app, profile, matchScore };
    });

    const filtered = base.filter(({ app }) => {
      if (filter === 'ALL') return true;
      if (filter === 'SHORTLISTED') return app.status === 'SHORTLISTED';
      if (filter === 'REVIEW') return app.status === 'SUBMITTED' || app.status === 'UNDER_REVIEW';
      if (filter === 'ACCEPTED') return app.status === 'ACCEPTED';
      return app.status === 'REJECTED' || app.status === 'WITHDRAWN';
    });

    return [...filtered].sort((a, b) => {
      if (sortMode === 'rate_asc') return a.app.proposedRate - b.app.proposedRate;
      if (sortMode === 'rate_desc') return b.app.proposedRate - a.app.proposedRate;
      return b.matchScore - a.matchScore;
    });
  }, [applications, profilesByUserId, assignment, filter, sortMode]);

  const activeItem = useMemo(
    () => enrichedApps.find((item) => item.app.id === selectedId) || enrichedApps[0] || null,
    [enrichedApps, selectedId],
  );

  const handleTransitionStatus = async (
    applicationId: string,
    status: 'SHORTLISTED' | 'REJECTED',
  ) => {
    if (!accessToken) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await assignmentsWorkflowService.transitionApplicationStatus(
        applicationId,
        { status },
        accessToken,
      );
      await loadPipeline();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update applicant status.');
    } finally {
      setBusy(false);
    }
  };

  const handleChatFirst = async (applicantId: string) => {
    if (!accessToken || !assignment) return;
    setBusy(true);
    try {
      const conv = await messagingWorkflowServiceCreateConversation(
        applicantId,
        assignment.id,
        accessToken,
      );
      router.push(`/messages/${encodeURIComponent(conv.id)}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start direct thread.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmHire = async () => {
    if (!accessToken || !assignment || !hireTarget) return;
    await assignmentsWorkflowService.hireApplicantForAssignment(
      assignment.id,
      {
        applicationId: hireTarget.id,
        expectedVersion: assignment.version,
        expectedApplicationVersion: hireTarget.version,
      },
      generateAssignmentIdempotencyKey(),
      accessToken,
    );

    try {
      const projects = await fetchUserProjects(accessToken);
      const created = projects.find(
        (p) => p.assignmentId === assignment.id || p.applicationId === hireTarget.id,
      );
      if (created) {
        router.push(`/projects/${encodeURIComponent(created.id)}`);
        return;
      }
    } catch {
      // Fallback to reload pipeline below
    }
    await loadPipeline();
  };

  return (
    <PageContainer padded={false} className="pb-12">
      <Link
        href="/brand/briefs"
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Briefs Dashboard</span>
      </Link>

      <div className="mb-5">
        <h1 className="text-[24px] font-black tracking-tight text-[#14110F]">
          {assignment?.title ? `Applicants · ${assignment.title}` : 'Applicant Pipeline'}
        </h1>
        <p className="text-[13px] text-[#6F675E]">
          Review proposals, shortlist standout talent, chat directly, or hire atomically.
        </p>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] p-3.5 text-[13px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'ALL', label: `All (${applications.length})` },
              {
                id: 'SHORTLISTED',
                label: `Shortlisted (${applications.filter((a) => a.status === 'SHORTLISTED').length})`,
              },
              {
                id: 'REVIEW',
                label: `Under Review (${applications.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW').length})`,
              },
              {
                id: 'ACCEPTED',
                label: `Hired (${applications.filter((a) => a.status === 'ACCEPTED').length})`,
              },
              {
                id: 'REJECTED',
                label: `Declined (${applications.filter((a) => a.status === 'REJECTED' || a.status === 'WITHDRAWN').length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold border transition-colors ${
                filter === tab.id
                  ? 'bg-[#14110F] text-white border-[#14110F]'
                  : 'bg-white text-[#6F675E] border-[#E7E0D5]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Sort applicants"
          value={sortMode}
          onChange={(e) => setSortMode(e.target.value as SortMode)}
          className="h-9 px-3 rounded-full border border-[#E7E0D5] bg-white text-[12px] font-bold text-[#14110F]"
        >
          <option value="match">Sort: Best Match %</option>
          <option value="rate_asc">Sort: Lowest Quote</option>
          <option value="rate_desc">Sort: Highest Quote</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 h-64 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
          <div className="lg:col-span-6 h-64 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
        </div>
      ) : enrichedApps.length === 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 text-center text-[13.5px] text-[#6F675E]">
          No applications match the selected pipeline filter yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-3">
            {enrichedApps.map(({ app, profile }) => (
              <ApplicantQueueCard
                key={app.id}
                application={app}
                profile={profile}
                selected={activeItem?.app.id === app.id}
                busy={busy}
                onSelect={() => setSelectedId(app.id)}
                onShortlist={() => handleTransitionStatus(app.id, 'SHORTLISTED')}
              />
            ))}
          </div>

          <div className="lg:col-span-6 lg:sticky lg:top-20">
            {activeItem ? (
              <ApplicantDeepDivePane
                application={activeItem.app}
                profile={activeItem.profile}
                matchScore={activeItem.matchScore}
                busy={busy}
                onShortlist={() => handleTransitionStatus(activeItem.app.id, 'SHORTLISTED')}
                onReject={() => handleTransitionStatus(activeItem.app.id, 'REJECTED')}
                onChatFirst={() => handleChatFirst(activeItem.app.applicantId)}
                onHire={() => setHireTarget(activeItem.app)}
              />
            ) : null}
          </div>
        </div>
      )}

      <EscrowHireConfirmModal
        isOpen={Boolean(hireTarget)}
        applicantName={
          hireTarget
            ? profilesByUserId[hireTarget.applicantId]?.name ||
              `Applicant ${hireTarget.applicantId.slice(0, 8)}`
            : ''
        }
        proposedRate={hireTarget?.proposedRate || 0}
        onClose={() => setHireTarget(null)}
        onConfirmHire={handleConfirmHire}
      />
    </PageContainer>
  );
}

async function messagingWorkflowServiceCreateConversation(
  recipientId: string,
  assignmentId: string,
  token: string,
) {
  const { messagingWorkflowService } =
    await import('../../../../../../lib/messaging-workflow-service');
  return messagingWorkflowService.createDirectConversation({ recipientId, assignmentId }, token);
}
