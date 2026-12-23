'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import type {
  ApplicationResponse,
  AssignmentResponse,
  ProjectResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { assignmentsWorkflowService } from '../../../../lib/assignments-workflow-service';
import { messagingWorkflowService } from '../../../../lib/messaging-workflow-service';
import { fetchUserProjects } from '../../../../lib/milestone-workflow-service';
import { ApplicationStatusCard } from '../../../../components/assignments/ApplicationStatusCard';

type AppTab = 'ALL' | 'SHORTLISTED' | 'ACCEPTED' | 'SUBMITTED';

export default function MyApplicationsPage() {
  const router = useRouter();
  const { accessToken } = useAuth();

  const [applications, setApplications] = useState<ApplicationResponse[]>([]);
  const [assignmentsById, setAssignmentsById] = useState<Record<string, AssignmentResponse>>({});
  const [projectByAssignmentId, setProjectByAssignmentId] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<AppTab>('ALL');
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const [openingChatId, setOpeningChatId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [apps, projects] = await Promise.all([
        assignmentsWorkflowService.getMyApplications(accessToken),
        fetchUserProjects(accessToken).catch(() => [] as ProjectResponse[]),
      ]);

      setApplications(apps);

      const projMap: Record<string, string> = {};
      for (const p of projects) {
        projMap[p.assignmentId] = p.id;
      }
      setProjectByAssignmentId(projMap);

      const uniqueAssignmentIds = Array.from(new Set(apps.map((a) => a.assignmentId)));
      const fetchedBriefs = await Promise.all(
        uniqueAssignmentIds.map((id) =>
          assignmentsWorkflowService.getAssignment(id, accessToken).catch(() => null),
        ),
      );
      const briefMap: Record<string, AssignmentResponse> = {};
      for (const brief of fetchedBriefs) {
        if (brief) briefMap[brief.id] = brief;
      }
      setAssignmentsById(briefMap);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load your applications.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(
    () => ({
      ALL: applications.length,
      SHORTLISTED: applications.filter((a) => a.status === 'SHORTLISTED').length,
      ACCEPTED: applications.filter((a) => a.status === 'ACCEPTED').length,
      SUBMITTED: applications.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW')
        .length,
    }),
    [applications],
  );

  const visibleApps = useMemo(() => {
    if (activeTab === 'ALL') return applications;
    if (activeTab === 'SUBMITTED') {
      return applications.filter((a) => a.status === 'SUBMITTED' || a.status === 'UNDER_REVIEW');
    }
    return applications.filter((a) => a.status === activeTab);
  }, [applications, activeTab]);

  const handleWithdraw = async (applicationId: string) => {
    if (!accessToken || withdrawingId) return;
    setWithdrawingId(applicationId);
    try {
      const updated = await assignmentsWorkflowService.withdrawApplication(
        applicationId,
        accessToken,
      );
      setApplications((prev) => prev.map((a) => (a.id === applicationId ? updated : a)));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to withdraw application.');
    } finally {
      setWithdrawingId(null);
    }
  };

  const handleOpenChat = async (
    assignment: AssignmentResponse | undefined,
    application: ApplicationResponse,
  ) => {
    if (!assignment || !accessToken || openingChatId) return;
    setOpeningChatId(application.id);
    try {
      const conv = await messagingWorkflowService.createDirectConversation(
        {
          recipientId: assignment.brandId,
          assignmentId: assignment.id,
          applicationId: application.id,
        },
        accessToken,
      );
      router.push(`/messages/${encodeURIComponent(conv.id)}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open brand chat.');
    } finally {
      setOpeningChatId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/assignments"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F] mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Browse Assignments</span>
        </Link>

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-black tracking-[-0.025em] text-[#14110F]">
              My Applications
            </h1>
            <p className="text-[13.5px] text-[#6F675E] mt-0.5">
              Track brand pitch reviews, shortlisted briefs, active projects, and direct chats.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'ALL', label: `All (${counts.ALL})` },
                { id: 'SHORTLISTED', label: `Shortlisted (${counts.SHORTLISTED})` },
                { id: 'ACCEPTED', label: `Active (${counts.ACCEPTED})` },
                { id: 'SUBMITTED', label: `Under Review (${counts.SUBMITTED})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-[#14110F] text-white'
                    : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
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
          <span>Loading your proposals…</span>
        </div>
      ) : visibleApps.length === 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 text-center space-y-3">
          <h2 className="text-[16px] font-black text-[#14110F]">No applications in this status</h2>
          <p className="text-[13px] text-[#6F675E]">
            Browse verified paid brand briefs and submit a tailored pitch.
          </p>
          <Link
            href="/assignments"
            className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] font-extrabold text-[12.5px] text-[#14110F]"
          >
            Browse Assignments →
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleApps.map((app) => (
            <ApplicationStatusCard
              key={app.id}
              application={app}
              assignment={assignmentsById[app.assignmentId]}
              projectId={projectByAssignmentId[app.assignmentId]}
              withdrawing={withdrawingId === app.id}
              openingChat={openingChatId === app.id}
              onWithdraw={handleWithdraw}
              onOpenChat={handleOpenChat}
            />
          ))}
        </div>
      )}
    </div>
  );
}
