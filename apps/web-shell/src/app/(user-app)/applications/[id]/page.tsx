'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import type { ProjectResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import {
  applicationsInvitesService,
  mapApplicationToViewModel,
} from '../../../../lib/applications-invites-service';
import { formatPaiseToInr } from '../../../../lib/applications-invites-utils';
import type { ApplicationViewModel } from '../../../../types/applications-invites';
import { ModuleHSubnav } from '../../../../components/applications-invites/ModuleHSubnav';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { ApplicationStatusTimeline } from '../../../../components/applications-invites/ApplicationStatusTimeline';
import { ActionConfirmationModal } from '../../../../components/applications-invites/ActionConfirmationModal';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function ApplicationDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { accessToken } = useAuth();
  const applicationId = params?.id ? decodeURIComponent(params.id) : '';

  const [item, setItem] = useState<ApplicationViewModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [openingChat, setOpeningChat] = useState(false);

  const loadData = useCallback(async () => {
    if (!accessToken || !applicationId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [rawApp, projects] = await Promise.all([
        applicationsInvitesService.getApplicationById(applicationId, accessToken),
        applicationsInvitesService
          .listProjects('talent', accessToken)
          .catch(() => [] as ProjectResponse[]),
      ]);

      const assignment = await applicationsInvitesService
        .resolveAssignmentByIdOrSlug(rawApp.assignmentId, accessToken)
        .catch(() => null);
      const brandProfile = assignment
        ? await applicationsInvitesService
            .getPublicBrandProfile(assignment.brandId, accessToken)
            .catch(() => null)
        : null;
      const project = projects.find((p) => p.assignmentId === rawApp.assignmentId);

      setItem(
        mapApplicationToViewModel(rawApp, {
          assignment,
          brandName: brandProfile?.companyName,
          projectId: project?.id ?? null,
        }),
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load application details.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, applicationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleWithdraw = async () => {
    if (!item || !accessToken || withdrawing) return;
    setWithdrawing(true);
    try {
      const updated = await applicationsInvitesService.withdrawApplication(item.id, accessToken);
      setItem((prev) =>
        prev
          ? mapApplicationToViewModel(updated, {
              assignment: null,
              brandName: prev.brandName,
              projectId: prev.projectId,
            })
          : null,
      );
      setWithdrawOpen(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to withdraw proposal.');
      setWithdrawOpen(false);
    } finally {
      setWithdrawing(false);
    }
  };

  const handleOpenChat = async () => {
    if (!item?.brandId || !accessToken || openingChat) return;
    setOpeningChat(true);
    try {
      const conv = await applicationsInvitesService.startDirectChat(
        {
          recipientId: item.brandId,
          assignmentId: item.assignmentId,
          applicationId: item.id,
        },
        accessToken,
      );
      router.push(`/messages/${encodeURIComponent(conv.id)}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to open chat.');
    } finally {
      setOpeningChat(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/applications"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to My Applications</span>
        </Link>
        <ModuleHSubnav />
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!item}
        emptyTitle="Application Not Found"
        emptyDescription="This proposal does not exist or you do not have access to view it."
        skeletonVariant="detail"
        onRetry={() => void loadData()}
      >
        {item ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5 items-start">
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]">
                  {item.brandName} · {item.locationLabel}
                </div>
                <h1 className="text-[22px] font-black text-[#14110F] mt-1">{item.briefTitle}</h1>
              </div>

              <div className="bg-[#FFFDF7] border border-[#FFE486] rounded-[14px] p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#8C6A0A]">
                    Your Quoted Fee (0% Platform Fee)
                  </div>
                  <div className="text-[20px] font-black text-[#14110F]">
                    {formatPaiseToInr(item.proposedRatePaise)}
                  </div>
                </div>
                <Link
                  href={`/assignments/${encodeURIComponent(item.assignmentId)}`}
                  className="text-[12px] font-extrabold text-[#14110F] hover:underline"
                >
                  View Brief →
                </Link>
              </div>

              <div>
                <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                  Submitted Cover Letter
                </div>
                <p className="bg-[#FAF6EF] border border-[#E7E0D5] rounded-[13px] p-4 text-[13px] text-[#14110F] whitespace-pre-wrap leading-relaxed">
                  {item.coverLetter}
                </p>
              </div>

              {item.canWithdraw ? (
                <div className="pt-2 flex justify-end">
                  <AuthButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setWithdrawOpen(true)}
                  >
                    <span className="text-[#D8483C]">Withdraw Proposal</span>
                  </AuthButton>
                </div>
              ) : null}
            </div>

            <ApplicationStatusTimeline
              briefTitle={item.briefTitle}
              brandName={item.brandName}
              status={item.status}
              steps={item.timeline}
              projectId={item.projectId}
              canOpenChat={item.canOpenChat}
              openingChat={openingChat}
              onOpenChat={() => void handleOpenChat()}
            />
          </div>
        ) : null}
      </ModuleStateView>

      <ActionConfirmationModal
        isOpen={withdrawOpen}
        dialogId="DLG-50"
        brandName={item?.brandName}
        busy={withdrawing}
        onClose={() => setWithdrawOpen(false)}
        onConfirm={() => void handleWithdraw()}
      />
    </div>
  );
}
