'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Flag, Loader2, MessageSquare } from 'lucide-react';
import type {
  AssignmentResponse,
  PortfolioItemResponse,
  PublicBrandProfileResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { apiClient } from '../../../../lib/api-client';
import { canApplyToAssignment } from '../../../../lib/catalogue-rules';
import { ConfirmActionDialog } from '../../../../components/common/ConfirmActionDialog';
import { assignmentsWorkflowService } from '../../../../lib/assignments-workflow-service';
import { messagingWorkflowService } from '../../../../lib/messaging-workflow-service';
import { formatDeadlineCountdown } from '../../../../lib/discovery-utils';
import { formatHashAssignmentCode } from '../../../../lib/assignments-utils';
import { formatInrRangeFromPaise } from '../../../../lib/monetization/money-math';
import { PitchSubmissionCard } from '../../../../components/assignments/PitchSubmissionCard';
import { PitchSentModal } from '../../../../components/assignments/PitchSentModal';
import { PitchLimitModal } from '../../../../components/assignments/PitchLimitModal';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function AssignmentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const assignmentId = params?.id ? decodeURIComponent(params.id) : '';
  const { user, accessToken } = useAuth();

  const [assignment, setAssignment] = useState<AssignmentResponse | null>(null);
  const [brand, setBrand] = useState<PublicBrandProfileResponse | null>(null);
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItemResponse[]>([]);
  const [alreadyApplied, setAlreadyApplied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pitchSentOpen, setPitchSentOpen] = useState(false);
  const [pitchLimitOpen, setPitchLimitOpen] = useState(false);
  const [limitDetail, setLimitDetail] = useState<string | null>(null);
  const [openingChat, setOpeningChat] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportToast, setReportToast] = useState<string | null>(null);

  const workerEligible = !user || canApplyToAssignment(user.roles);

  useEffect(() => {
    let active = true;
    if (!assignmentId) return;
    setLoading(true);
    setErrorMsg(null);

    assignmentsWorkflowService
      .getAssignment(assignmentId, accessToken ?? undefined)
      .then(async (brief) => {
        if (!active) return;
        setAssignment(brief);

        const [brandRes, portfolioRes, myAppsRes] = await Promise.all([
          apiClient
            .get<PublicBrandProfileResponse>(`/api/v1/profiles/public/brand/${brief.brandId}`, {
              token: accessToken,
            })
            .catch(() => null),
          user?.id
            ? apiClient
                .get<PortfolioItemResponse[]>(`/api/v1/portfolio/users/${user.id}`, {
                  token: accessToken,
                })
                .catch(() => [] as PortfolioItemResponse[])
            : Promise.resolve([] as PortfolioItemResponse[]),
          accessToken
            ? assignmentsWorkflowService.getMyApplications(accessToken).catch(() => [])
            : Promise.resolve([]),
        ]);

        if (!active) return;
        setBrand(brandRes);
        setPortfolioItems(portfolioRes);
        setAlreadyApplied(myAppsRes.some((a) => a.assignmentId === brief.id));
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load assignment brief.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [assignmentId, accessToken, user?.id]);

  const handleMessageBrand = async () => {
    if (!assignment || !accessToken || openingChat) return;
    setOpeningChat(true);
    try {
      const conv = await messagingWorkflowService.createDirectConversation(
        { recipientId: assignment.brandId, assignmentId: assignment.id },
        accessToken,
      );
      router.push(`/messages/${encodeURIComponent(conv.id)}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to message brand.');
    } finally {
      setOpeningChat(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
        <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
        <span>Loading campaign brief…</span>
      </div>
    );
  }

  if (errorMsg || !assignment) {
    return (
      <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 text-center space-y-3">
        <h1 className="text-[20px] font-black text-[#14110F]">Assignment Not Found</h1>
        <p className="text-[13px] text-[#6F675E]">
          {errorMsg || 'This assignment brief may have been closed or removed.'}
        </p>
        <Link
          href="/assignments"
          className="inline-flex items-center justify-center min-h-[36px] px-5 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
        >
          Back to Assignments
        </Link>
      </div>
    );
  }

  const brandName = brand?.companyName || 'Brand Partner';

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/assignments"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Assignments</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-5 items-start">
        {/* Left Brief Detail Card */}
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[12px] bg-[#14110F] text-white grid place-items-center text-[17px] font-black shrink-0">
                {brandName.slice(0, 1).toUpperCase()}
              </div>
              <div>
                <div className="text-[15px] font-extrabold text-[#14110F] flex items-center gap-1.5">
                  <span>{brandName}</span>
                  {brand?.isVerified ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2E9E6B]" aria-hidden="true" />
                  ) : null}
                </div>
                <div className="text-[12px] text-[#A39A8F]">
                  {assignment.location || (assignment.isRemote ? 'Remote' : 'India')} ·{' '}
                  {formatDeadlineCountdown(assignment.deadline)}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {workerEligible && !alreadyApplied ? (
                <Link
                  href={`/assignments/${encodeURIComponent(assignment.id)}/apply`}
                  className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
                >
                  Open Proposal Form →
                </Link>
              ) : null}
              {assignment.brandId === user?.id ? (
                <Link
                  href={`/brand/briefs/${encodeURIComponent(assignment.id)}/applicants`}
                  className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#FFD64A] text-[12px] font-extrabold text-[#14110F]"
                >
                  Manage Assignment →
                </Link>
              ) : (
                <>
                  <AuthButton
                    variant="outline"
                    size="sm"
                    disabled={openingChat}
                    onClick={handleMessageBrand}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{openingChat ? 'Opening…' : 'Message Brand'}</span>
                    </span>
                  </AuthButton>
                  {accessToken ? (
                    <AuthButton
                      variant="outline"
                      size="sm"
                      onClick={() => setReportOpen(true)}
                      aria-label="Report assignment"
                    >
                      <Flag className="w-3.5 h-3.5 text-[#D8483C]" aria-hidden="true" />
                    </AuthButton>
                  ) : null}
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11px] font-mono font-bold text-[#6F675E]">
              {formatHashAssignmentCode(assignment.id, assignment.createdAt)}
            </span>
            <h1 className="text-[22px] sm:text-[24px] font-black text-[#14110F] leading-tight">
              {assignment.title}
            </h1>
          </div>

          <div className="bg-[#FFF9E6] border-[1.5px] border-[#FFE486] rounded-[16px] px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#8C6A0A]">
                Project Budget
              </div>
              <div className="text-[20px] font-black text-[#14110F]">
                {formatInrRangeFromPaise(assignment.budgetMin, assignment.budgetMax)}
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[11.5px] font-extrabold">
              Escrow Protected
            </span>
          </div>

          <div>
            <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
              Deliverables &amp; Scope
            </div>
            <p className="text-[13.5px] text-[#6F675E] leading-relaxed whitespace-pre-wrap">
              {assignment.description}
            </p>
          </div>

          {assignment.requirements.length > 0 ? (
            <div>
              <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-2">
                Mandatory Requirements
              </div>
              <div className="flex flex-wrap gap-2">
                {assignment.requirements.map((req) => (
                  <span
                    key={req.id}
                    className="px-3 py-1 rounded-full bg-[#F2ECE1] text-[#14110F] text-[12px] font-bold"
                  >
                    {req.title}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Right Inline Pitch Submission (Worker Roles Only; Brands post instead of applying) */}
        {workerEligible ? (
          <PitchSubmissionCard
            assignmentId={assignment.id}
            brandName={brandName}
            budgetMin={assignment.budgetMin}
            budgetMax={assignment.budgetMax}
            portfolioItems={portfolioItems}
            alreadyApplied={alreadyApplied}
            onSubmitPitch={async ({
              proposedRate,
              coverLetter,
              idempotencyKey,
            }: {
              proposedRate: number;
              coverLetter: string;
              idempotencyKey: string;
            }) => {
              try {
                await assignmentsWorkflowService.submitPitchIdempotent(
                  assignment.id,
                  { proposedRate, coverLetter, currency: 'INR' },
                  idempotencyKey,
                  accessToken ?? undefined,
                );
                setAlreadyApplied(true);
                setPitchSentOpen(true);
              } catch (err: unknown) {
                const status = (err as { status?: number })?.status;
                if (status === 403 || status === 429) {
                  setLimitDetail(err instanceof Error ? err.message : null);
                  setPitchLimitOpen(true);
                  return;
                }
                throw err;
              }
            }}
          />
        ) : (
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 space-y-3 text-center">
            <h2 className="text-[17px] font-black text-[#14110F]">Brand Viewing Mode</h2>
            <p className="text-[12.5px] text-[#6F675E]">
              Brands post briefs and hire creators rather than submitting proposals.
            </p>
            <Link
              href="/brand/briefs/new"
              className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
            >
              + Post Your Own Brief
            </Link>
          </div>
        )}
      </div>

      {reportToast ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#B6E09B] bg-[#E7F6EE] px-4 py-2.5 text-[12.5px] font-bold text-[#2E9E6B]"
        >
          {reportToast}
        </div>
      ) : null}

      <ConfirmActionDialog
        isOpen={reportOpen}
        title="Report this assignment (DLG-95)"
        description="Describe what policy this brief violates (minimum 10 characters). Our moderation team will inspect it."
        confirmLabel="Submit Report"
        destructive
        requireReason
        minReasonLength={10}
        reasonPlaceholder="e.g., Suspicious external payment terms or spam brief…"
        onClose={() => setReportOpen(false)}
        onConfirm={async (reason) => {
          if (!accessToken || !reason) return;
          await apiClient.post(
            '/api/v1/reports',
            {
              targetType: 'ASSIGNMENT',
              targetId: assignment.id,
              category: 'SPAM',
              details: reason,
            },
            { token: accessToken },
          );
          setReportToast('Assignment report submitted for moderator review.');
        }}
      />

      <PitchSentModal
        isOpen={pitchSentOpen}
        brandName={brandName}
        onClose={() => setPitchSentOpen(false)}
      />

      <PitchLimitModal
        isOpen={pitchLimitOpen}
        detail={limitDetail}
        onClose={() => setPitchLimitOpen(false)}
      />
    </div>
  );
}
