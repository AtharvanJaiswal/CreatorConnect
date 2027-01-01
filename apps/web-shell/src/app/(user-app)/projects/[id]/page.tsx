'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, FileText, MessageSquare, ShieldAlert, ShieldCheck, Star } from 'lucide-react';
import type {
  ProjectCancellationResponse,
  ProjectDeliverableResponse,
  ProjectResponse,
  PublicProfileResponse,
  ReviewResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import {
  canClientReview,
  canCreatorSubmit,
  canReleaseEscrow,
  createMilestone,
  fetchProjectDetails,
  fetchProjectMilestones,
  releaseEscrow,
  reviewDeliverable,
  submitDeliverable,
  validateReview,
  validateSubmission,
} from '../../../../lib/milestone-workflow-service';
import { assignmentsWorkflowService } from '../../../../lib/assignments-workflow-service';
import { discoveryService } from '../../../../lib/discovery-service';
import { messagingWorkflowService } from '../../../../lib/messaging-workflow-service';
import {
  canSubmitReview,
  isWithin48Hours,
  fetchProjectReviews,
} from '../../../../lib/reviews-workflow-service';
import { PublicReviewsSection } from '../../../../components/reviews/PublicReviewsSection';
import { PendingReviewsCard } from '../../../../components/reviews/pending-reviews-card';
import { ReviewSubmissionDialog } from '../../../../components/reviews/review-submission-dialog';
import {
  computeMilestoneProgress,
  formatHashAssignmentCode,
  generateAssignmentIdempotencyKey,
} from '../../../../lib/assignments-utils';
import {
  computeDeliveryReviewWindowDaysLeft,
  getRevisionBudgetState,
} from '../../../../lib/catalogue-rules';
import {
  canDecideCancellation,
  canRequestCancellation,
  canWithdrawCancellation,
  decideCancellation,
  listCancellations,
  requestCancellation,
  withdrawCancellation,
} from '../../../../lib/disputes-workflow-service';
import { escrowService } from '../../../../lib/monetization/escrow-service';
import {
  formatInrFromPaise,
  paiseToRupees,
  rupeesInputToPaise,
} from '../../../../lib/monetization/money-math';
import { EscrowQuoteCalculator } from '../../../../components/monetization/EscrowQuoteCalculator';
import { MilestoneProgressTrack } from '../../../../components/assignments/MilestoneProgressTrack';
import { ProfileModal } from '../../../../components/profile/ProfileModal';
import { ConfirmActionDialog } from '../../../../components/common/ConfirmActionDialog';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../components/layout/PageContainer';

export default function ProjectWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const projectId = params?.id ? decodeURIComponent(params.id) : '';
  const { user, accessToken, isLoading: authLoading } = useAuth();

  const [project, setProject] = useState<ProjectResponse | null>(null);
  const [deliverables, setDeliverables] = useState<ProjectDeliverableResponse[]>([]);
  const [escrow, setEscrow] = useState<{ balance: number; currency: string } | null>(null);
  const [counterparty, setCounterparty] = useState<PublicProfileResponse | null>(null);
  const [existingReview, setExistingReview] = useState<ReviewResponse | null>(null);
  const [counterpartyReviews, setCounterpartyReviews] = useState<ReviewResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  // Submit deliverable modal state
  const [submitTarget, setSubmitTarget] = useState<ProjectDeliverableResponse | null>(null);
  const [submissionNotes, setSubmissionNotes] = useState('');
  const [uploadedAssetId, setUploadedAssetId] = useState<string | null>(null);
  const [uploadedFilename, setUploadedFilename] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [reviewDialogOpen, setReviewDialogOpen] = useState(false);
  // Review deliverable modal state
  const [reviewTarget, setReviewTarget] = useState<ProjectDeliverableResponse | null>(null);
  const [reviewAction, setReviewAction] = useState<'APPROVE' | 'REQUEST_REVISION'>('APPROVE');
  const [reviewNotes, setReviewNotes] = useState('');

  // Add milestone modal state (Brand)
  const [addOpen, setAddOpen] = useState(false);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneInr, setMilestoneInr] = useState('');
  const [milestoneDue, setMilestoneDue] = useState('');

  // Cancellation & Dispute controls (G10 / DLG-47)
  const [cancellations, setCancellations] = useState<ProjectCancellationResponse[]>([]);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!projectId || !accessToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [proj, milestones, cancelHistory] = await Promise.all([
        fetchProjectDetails(projectId, accessToken),
        fetchProjectMilestones(projectId, accessToken),
        listCancellations(projectId, accessToken).catch(() => [] as ProjectCancellationResponse[]),
      ]);
      setProject(proj);
      setDeliverables(milestones);
      setCancellations(cancelHistory);

      const escrowData = await assignmentsWorkflowService
        .getProjectEscrow(projectId, accessToken)
        .catch(() => null);
      if (escrowData) {
        setEscrow({ balance: escrowData.balance, currency: escrowData.currency });
      }

      const peerId = user?.id === proj.clientId ? proj.talentId : proj.clientId;
      const [peerRes, projectReviews] = await Promise.all([
        peerId
          ? discoveryService.getPublicProfileBySlugOrId(peerId, accessToken).catch(() => null)
          : Promise.resolve(null),
        fetchProjectReviews(proj.id, accessToken).catch(() => [] as ReviewResponse[]),
      ]);
      if (peerRes) {
        setCounterparty(peerRes.profile);
      }
      const own = projectReviews.find((r) => r.reviewerId === user?.id);
      if (own) {
        setExistingReview(own);
      } else if (peerRes) {
        const fallbackOwn = peerRes.reviews.find(
          (r) => r.projectId === proj.id && r.reviewerId === user?.id,
        );
        if (fallbackOwn) setExistingReview(fallbackOwn);
      }
      setCounterpartyReviews(projectReviews.filter((r) => r.reviewerId !== user?.id));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load project workspace.');
    } finally {
      setLoading(false);
    }
  }, [projectId, accessToken, user?.id]);

  useEffect(() => {
    if (authLoading) return;
    if (!accessToken) {
      router.replace(`/login?redirect=/projects/${encodeURIComponent(projectId)}`);
      return;
    }
    loadWorkspace();
  }, [authLoading, accessToken, projectId, loadWorkspace, router]);

  const isBrandClient = Boolean(project && user?.id === project.clientId);
  const isTalent = Boolean(project && user?.id === project.talentId);
  const progressPct = computeMilestoneProgress(deliverables);
  const isCompleted = project?.status === 'COMPLETED' || project?.status === 'APPROVED';

  const handleOpenChat = async () => {
    if (!project || !accessToken) return;
    const recipientId = isBrandClient ? project.talentId : project.clientId;
    const conv = await messagingWorkflowService.createDirectConversation(
      { recipientId, assignmentId: project.assignmentId, applicationId: project.applicationId },
      accessToken,
    );
    router.push(`/messages/${encodeURIComponent(conv.id)}`);
  };

  const handleUploadDeliverableFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !accessToken) return;
    setUploadingFile(true);
    setErrorMsg(null);
    try {
      const uploaded = await assignmentsWorkflowService.uploadMediaAsset(
        file,
        'DELIVERABLE',
        accessToken,
      );
      setUploadedAssetId(uploaded.assetId);
      setUploadedFilename(uploaded.filename);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Deliverable upload failed.');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSubmitDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget || !project || !accessToken || !canCreatorSubmit(submitTarget.status)) return;

    const validation = validateSubmission({ submissionNotes, attachments: [] });
    if (!validation.valid) {
      setErrorMsg(validation.errors[0] || 'Please enter valid submission notes.');
      return;
    }

    setBusyId(submitTarget.id);
    setErrorMsg(null);
    try {
      await submitDeliverable(
        project.id,
        submitTarget.id,
        {
          submissionNotes: submissionNotes.trim(),
          ...(uploadedAssetId ? { submittedAssetId: uploadedAssetId } : {}),
          idempotencyKey: generateAssignmentIdempotencyKey(),
        },
        accessToken,
      );
      setSubmitTarget(null);
      setSubmissionNotes('');
      setUploadedAssetId(null);
      setUploadedFilename(null);
      setNoticeMsg('Deliverable submitted for brand review.');
      await loadWorkspace();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || !project || !accessToken || !canClientReview(reviewTarget.status)) return;

    const validation = validateReview({ action: reviewAction, notes: reviewNotes });
    if (!validation.valid) {
      setErrorMsg(validation.errors[0] || 'Revision feedback must be at least 10 characters.');
      return;
    }

    setBusyId(reviewTarget.id);
    setErrorMsg(null);
    try {
      await reviewDeliverable(
        project.id,
        reviewTarget.id,
        {
          action: reviewAction,
          ...(reviewNotes.trim() ? { notes: reviewNotes.trim() } : {}),
          idempotencyKey: generateAssignmentIdempotencyKey(),
        },
        accessToken,
      );
      setReviewTarget(null);
      setReviewNotes('');
      setNoticeMsg(
        reviewAction === 'APPROVE' ? 'Milestone approved.' : 'Revision requested cleanly.',
      );
      await loadWorkspace();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Review failed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !accessToken) return;
    const minorAmount = rupeesInputToPaise(milestoneInr);
    if (!milestoneTitle.trim() || !Number.isFinite(minorAmount) || minorAmount < 100) {
      setErrorMsg('Enter milestone title and valid INR amount.');
      return;
    }

    setBusyId('create');
    setErrorMsg(null);
    try {
      await createMilestone(
        project.id,
        {
          title: milestoneTitle.trim(),
          amount: minorAmount,
          ...(milestoneDue
            ? { dueDate: new Date(`${milestoneDue}T23:59:59.000Z`).toISOString() }
            : {}),
        },
        accessToken,
      );
      setAddOpen(false);
      setMilestoneTitle('');
      setMilestoneInr('');
      setMilestoneDue('');
      await loadWorkspace();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create milestone.');
    } finally {
      setBusyId(null);
    }
  };

  const handleFundEscrow = async () => {
    if (!project || !accessToken) return;
    const remainingPaise = Math.max(0, project.totalAmount - (escrow?.balance ?? 0));
    const amountToFund = remainingPaise >= 100 ? remainingPaise : project.totalAmount;
    if (amountToFund < 100) {
      setErrorMsg('Project contract value must be at least ₹1 to fund escrow.');
      return;
    }

    setBusyId('fund-escrow');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const { escrow: updatedEscrow } = await escrowService.fundProjectEscrow(
        {
          projectId: project.id,
          amountPaise: amountToFund,
          projectTitle: project.title,
          userName: [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || undefined,
          userEmail: user?.email || undefined,
        },
        accessToken,
      );
      setEscrow({ balance: updatedEscrow.balance, currency: updatedEscrow.currency });
      setNoticeMsg('Project escrow funded and verified.');
      await loadWorkspace();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete escrow funding.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReleaseEscrow = async () => {
    if (!project || !accessToken) return;
    setBusyId('escrow');
    setErrorMsg(null);
    try {
      await releaseEscrow(project.id, accessToken);
      setNoticeMsg('Escrow released to creator payout ledger.');
      await loadWorkspace();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to release escrow.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PageContainer padded={false} className="pb-12">
      <Link
        href={isBrandClient ? '/brand/briefs' : '/assignments/applications'}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F] mb-4"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to {isBrandClient ? 'Brand Briefs' : 'My Applications'}</span>
      </Link>

      {errorMsg ? (
        <div
          role="alert"
          className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] p-3.5 text-[13px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {noticeMsg ? (
        <div className="mb-4 rounded-[14px] border border-[#B6E09B] bg-[#E7F6EE] p-3.5 text-[13px] font-semibold text-[#2E9E6B]">
          {noticeMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-64 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
      ) : !project ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 text-center text-[13.5px] text-[#6F675E]">
          Project workspace not found or access denied.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Header Banner */}
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11px] font-mono font-bold text-[#6F675E]">
                  {formatHashAssignmentCode(project.assignmentId, project.createdAt)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-extrabold">
                  {project.status.replace(/_/g, ' ')}
                </span>
                <span className="text-[12px] text-[#6F675E]">
                  Contract Value: {formatInrFromPaise(project.totalAmount)}
                </span>
              </div>
              <h1 className="text-[22px] font-black text-[#14110F]">{project.title}</h1>
              <p className="text-[12.5px] text-[#6F675E]">
                Counterparty:{' '}
                {counterparty?.name || (isBrandClient ? 'Hired Talent' : 'Brand Client')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <AuthButton variant="outline" size="sm" onClick={handleOpenChat}>
                <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Open Deal Chat</span>
              </AuthButton>
              <Link
                href={`/projects/${encodeURIComponent(project.id)}/dispute`}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full bg-white border border-[#E7E0D5] hover:border-[#D8483C] text-[12px] font-extrabold text-[#D8483C]"
              >
                <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {project.status === 'DISPUTED' ? 'Dispute Status (G15)' : 'Open Dispute (G14)'}
                </span>
              </Link>
              {canRequestCancellation(
                project.status,
                isBrandClient ? 'client' : isTalent ? 'creator' : 'viewer',
                cancellations.some((c) => c.status === 'PENDING'),
                project.status === 'DISPUTED',
              ) ? (
                <AuthButton variant="outline" size="sm" onClick={() => setCancelModalOpen(true)}>
                  Cancel Project
                </AuthButton>
              ) : null}
              {isBrandClient && !isCompleted ? (
                <AuthButton variant="dark" size="sm" onClick={() => setAddOpen(true)}>
                  Add Milestone
                </AuthButton>
              ) : null}
            </div>
          </div>

          {/* Pending Mutual Cancellation Banner */}
          {cancellations.find((c) => c.status === 'PENDING')
            ? (() => {
                const pendingCancel = cancellations.find((c) => c.status === 'PENDING')!;
                const canDecide = user?.id
                  ? canDecideCancellation(
                      pendingCancel,
                      user.id,
                      Boolean(user.roles?.includes('ADMIN')),
                    )
                  : false;
                const canWithdraw = user?.id
                  ? canWithdrawCancellation(
                      pendingCancel,
                      user.id,
                      Boolean(user.roles?.includes('ADMIN')),
                    )
                  : false;
                return (
                  <div className="rounded-[16px] border border-[#F2D8A7] bg-[#FFF5DD] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[12.5px] text-[#8A5D0A]">
                      <strong>Mutual Cancellation Requested:</strong> {pendingCancel.reason}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {canDecide ? (
                        <>
                          <AuthButton
                            variant="dark"
                            size="sm"
                            onClick={async () => {
                              if (!accessToken) return;
                              await decideCancellation(
                                project.id,
                                pendingCancel.id,
                                { action: 'APPROVE' },
                                accessToken,
                              );
                              await loadWorkspace();
                            }}
                          >
                            Approve Cancellation
                          </AuthButton>
                          <AuthButton
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              if (!accessToken) return;
                              await decideCancellation(
                                project.id,
                                pendingCancel.id,
                                { action: 'REJECT' },
                                accessToken,
                              );
                              await loadWorkspace();
                            }}
                          >
                            Decline
                          </AuthButton>
                        </>
                      ) : null}
                      {canWithdraw ? (
                        <AuthButton
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            if (!accessToken) return;
                            await withdrawCancellation(project.id, pendingCancel.id, accessToken);
                            await loadWorkspace();
                          }}
                        >
                          Withdraw Request
                        </AuthButton>
                      ) : null}
                    </div>
                  </div>
                );
              })()
            : null}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Main Milestone Track */}
            <div className="lg:col-span-8 bg-white border border-[#E7E0D5] rounded-[20px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-black text-[#14110F]">
                    Milestone Progress ({deliverables.filter((d) => d.status === 'APPROVED').length}
                    /{deliverables.length})
                  </h2>
                  <p className="text-[12px] text-[#6F675E]">{progressPct}% deliverables approved</p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[12px] font-extrabold">
                  {progressPct}% Complete
                </span>
              </div>

              <MilestoneProgressTrack
                deliverables={deliverables}
                isBrandClient={isBrandClient}
                isTalent={isTalent}
                busyId={busyId}
                onSubmitWork={(d) => {
                  setSubmitTarget(d);
                  setSubmissionNotes('');
                }}
                onReviewWork={(d) => {
                  setReviewTarget(d);
                  setReviewAction('APPROVE');
                  setReviewNotes('');
                }}
              />
            </div>

            {/* Right Escrow & Completion Column */}
            <div className="lg:col-span-4 space-y-4">
              <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 space-y-3">
                <div className="flex items-center gap-2 text-[14px] font-black text-[#14110F]">
                  <ShieldCheck className="w-4 h-4 text-[#2E9E6B]" aria-hidden="true" />
                  <span>Escrow &amp; Payout Status</span>
                </div>

                <div className="rounded-[14px] bg-[#FAF6EF] border border-[#E7E0D5] p-3.5 space-y-2 text-[12.5px]">
                  <div className="flex justify-between">
                    <span className="text-[#6F675E]">Contract Total</span>
                    <strong className="text-[#14110F]">
                      {formatInrFromPaise(project.totalAmount)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6F675E]">Current Escrow Held</span>
                    <strong className="text-[#2E9E6B]">
                      {escrow ? formatInrFromPaise(escrow.balance) : 'Pending funding'}
                    </strong>
                  </div>
                </div>

                {isBrandClient && !isCompleted && (escrow?.balance ?? 0) < project.totalAmount ? (
                  <AuthButton
                    variant="primary"
                    size="sm"
                    fullWidth
                    loading={busyId === 'fund-escrow'}
                    disabled={Boolean(busyId)}
                    onClick={handleFundEscrow}
                  >
                    Fund Escrow (
                    {formatInrFromPaise(
                      Math.max(100, project.totalAmount - (escrow?.balance ?? 0)),
                    )}
                    )
                  </AuthButton>
                ) : null}

                {isBrandClient && canReleaseEscrow(deliverables, escrow?.balance ?? 0) ? (
                  <AuthButton
                    variant="primary"
                    size="sm"
                    fullWidth
                    disabled={busyId === 'escrow'}
                    onClick={handleReleaseEscrow}
                  >
                    {busyId === 'escrow' ? 'Releasing Escrow…' : 'Release Final Escrow'}
                  </AuthButton>
                ) : null}

                <button
                  type="button"
                  disabled
                  title="Backend invoice endpoint GET /api/v1/payments/projects/:id/invoice is pending implementation."
                  className="w-full min-h-[38px] px-3 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] text-[12px] font-bold text-[#A39A8F] flex items-center justify-center gap-1.5 cursor-not-allowed"
                >
                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download Tax Invoice (GST · Backend Pending)</span>
                </button>
              </div>

              <EscrowQuoteCalculator
                compact
                title="Fee & GST Breakdown"
                initialRupees={paiseToRupees(project.totalAmount)}
                defaultPerspective={isBrandClient ? 'BRAND' : 'CREATOR'}
                accessToken={accessToken}
              />

              {/* Post-completion Review Card */}
              <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 space-y-3">
                <div className="flex items-center gap-2 text-[14px] font-black text-[#14110F]">
                  <Star className="w-4 h-4 text-[#FFD64A] fill-[#FFD64A]" aria-hidden="true" />
                  <span>Verified Project Review</span>
                </div>

                {existingReview ? (
                  <div className="space-y-2.5">
                    <div className="rounded-[14px] bg-[#E7F6EE] p-3 text-[12.5px] text-[#2E9E6B] font-semibold">
                      You submitted {existingReview.rating}/5 ★ — &ldquo;{existingReview.feedback}
                      &rdquo;
                    </div>
                    {isWithin48Hours(existingReview.createdAt) ? (
                      <AuthButton
                        type="button"
                        variant="outline"
                        size="sm"
                        fullWidth
                        onClick={() => setReviewDialogOpen(true)}
                      >
                        Edit Verified Review (48h window)
                      </AuthButton>
                    ) : null}
                  </div>
                ) : canSubmitReview(
                    project.status,
                    project.status === 'DISPUTED',
                    existingReview,
                    isBrandClient || isTalent,
                  ) ? (
                  <div className="space-y-2.5">
                    <p className="text-[12px] text-[#6F675E]">
                      Share your overall rating, sub-ratings, and written collaboration feedback.
                    </p>
                    <AuthButton
                      type="button"
                      variant="dark"
                      size="sm"
                      fullWidth
                      onClick={() => setReviewDialogOpen(true)}
                    >
                      Write Verified Review
                    </AuthButton>
                  </div>
                ) : (
                  <p className="text-[12px] text-[#6F675E]">
                    Verified reviews unlock once all deliverables approve and the project reaches{' '}
                    <strong>COMPLETED</strong>.
                  </p>
                )}
              </div>

              <PendingReviewsCard
                accessToken={accessToken}
                onReviewSubmitted={() => void loadWorkspace()}
              />

              {counterpartyReviews.length > 0 ? (
                <PublicReviewsSection
                  reviews={counterpartyReviews}
                  currentUserId={user?.id}
                  accessToken={accessToken}
                  title="Review From Counterparty"
                  reviewerLabel={counterparty?.name || 'Verified Counterparty'}
                />
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Submit Deliverable Modal */}
      <ProfileModal
        isOpen={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title={`Submit ${submitTarget?.title || 'Deliverable'}`}
        description="Attach final deliverable proof via S3 presigned upload and add review notes."
      >
        <form onSubmit={handleSubmitDeliverable} className="space-y-3">
          <textarea
            rows={4}
            required
            value={submissionNotes}
            onChange={(e) => setSubmissionNotes(e.target.value)}
            placeholder="Describe what was delivered, revision notes, or asset links…"
            className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
          />

          <label className="block rounded-[12px] border border-dashed border-[#D8D1C6] bg-[#FAF6EF] p-3 text-center text-[12.5px] font-bold text-[#14110F] cursor-pointer">
            {uploadingFile
              ? 'Uploading Deliverable to S3…'
              : uploadedFilename
                ? `Uploaded: ${uploadedFilename} ✓`
                : 'Optional: Upload Deliverable File'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,text/plain"
              disabled={uploadingFile}
              onChange={handleUploadDeliverableFile}
              className="sr-only"
            />
          </label>

          <div className="flex gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => setSubmitTarget(null)}
            >
              Cancel
            </AuthButton>
            <AuthButton
              type="submit"
              variant="primary"
              size="sm"
              className="flex-1"
              disabled={Boolean(busyId) || uploadingFile}
            >
              {busyId ? 'Submitting…' : 'Submit Deliverable'}
            </AuthButton>
          </div>
        </form>
      </ProfileModal>

      {/* Review Deliverable Modal */}
      <ProfileModal
        isOpen={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Review ${reviewTarget?.title || 'Deliverable'}`}
        description="Approve to advance escrow progress or request concrete revisions."
      >
        <form onSubmit={handleReviewDeliverable} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setReviewAction('APPROVE')}
              className={`h-10 rounded-[12px] text-[12.5px] font-extrabold border ${
                reviewAction === 'APPROVE'
                  ? 'bg-[#E7F6EE] border-[#2E9E6B] text-[#2E9E6B]'
                  : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E]'
              }`}
            >
              Approve ✓
            </button>
            {(() => {
              const revUsed = deliverables.filter(
                (d) => d.status === 'REVISION_REQUESTED' || Boolean(d.revisionNotes),
              ).length;
              const revBudget = getRevisionBudgetState(revUsed);
              const daysLeft = computeDeliveryReviewWindowDaysLeft(reviewTarget?.submittedAt);
              return (
                <>
                  <button
                    type="button"
                    disabled={revBudget.exhausted}
                    onClick={() => setReviewAction('REQUEST_REVISION')}
                    className={`h-10 rounded-[12px] text-[12.5px] font-extrabold border disabled:opacity-45 disabled:cursor-not-allowed ${
                      reviewAction === 'REQUEST_REVISION'
                        ? 'bg-[#FDECEB] border-[#D8483C] text-[#D8483C]'
                        : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E]'
                    }`}
                  >
                    Request Revision ({revBudget.used}/{revBudget.max})
                  </button>
                  <div className="col-span-2 text-[11.5px] font-semibold text-[#6F675E]">
                    Review window: <strong>{daysLeft} days left</strong> (7-day limit) · Revisions
                    used: <strong>{revBudget.used}</strong> of {revBudget.max}
                  </div>
                </>
              );
            })()}
          </div>

          <textarea
            rows={3}
            required={reviewAction === 'REQUEST_REVISION'}
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
            placeholder={
              reviewAction === 'REQUEST_REVISION'
                ? 'Explain exact revisions required (min 10 characters)…'
                : 'Optional approval note…'
            }
            className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
          />

          <div className="flex gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => setReviewTarget(null)}
            >
              Cancel
            </AuthButton>
            <AuthButton
              type="submit"
              variant="dark"
              size="sm"
              className="flex-1"
              disabled={Boolean(busyId)}
            >
              {busyId
                ? 'Saving…'
                : reviewAction === 'APPROVE'
                  ? 'Confirm Approval'
                  : 'Send Revision'}
            </AuthButton>
          </div>
        </form>
      </ProfileModal>

      {/* Add Milestone Modal */}
      <ProfileModal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add Project Milestone"
        description="Define deliverable checkpoint and INR payout slice."
      >
        <form onSubmit={handleAddMilestone} className="space-y-3">
          <input
            type="text"
            required
            value={milestoneTitle}
            onChange={(e) => setMilestoneTitle(e.target.value)}
            placeholder="Milestone title (e.g., Raw Draft & Cut)"
            className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
          />
          <input
            type="number"
            required
            min={1}
            value={milestoneInr}
            onChange={(e) => setMilestoneInr(e.target.value)}
            placeholder="Amount in INR (e.g., 10000)"
            className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
          />
          <input
            type="date"
            value={milestoneDue}
            onChange={(e) => setMilestoneDue(e.target.value)}
            className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
          />
          <div className="flex gap-2">
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </AuthButton>
            <AuthButton
              type="submit"
              variant="primary"
              size="sm"
              className="flex-1"
              disabled={busyId === 'create'}
            >
              {busyId === 'create' ? 'Adding…' : 'Create Milestone'}
            </AuthButton>
          </div>
        </form>
      </ProfileModal>

      {/* Cancel Project Confirmation (DLG-47) */}
      <ConfirmActionDialog
        isOpen={cancelModalOpen}
        title="Cancel Project? (DLG-47)"
        description="State a clear reason for cancelling. The counterparty can accept cancellation or open a dispute."
        confirmLabel="Request Cancellation"
        destructive
        requireReason
        minReasonLength={5}
        reasonPlaceholder="Explain reason for mutual cancellation…"
        onClose={() => setCancelModalOpen(false)}
        onConfirm={async (reason) => {
          if (!project || !accessToken || !reason) return;
          await requestCancellation(project.id, { reason }, accessToken);
          setNoticeMsg('Cancellation request sent to counterparty.');
          await loadWorkspace();
        }}
      />

      {project ? (
        <ReviewSubmissionDialog
          isOpen={reviewDialogOpen}
          onClose={() => setReviewDialogOpen(false)}
          projectId={project.id}
          projectTitle={project.title}
          recipientName={counterparty?.name || (isBrandClient ? 'Hired Talent' : 'Brand Client')}
          existingReview={existingReview}
          accessToken={accessToken}
          onSuccess={(savedReview) => {
            setExistingReview(savedReview);
            setNoticeMsg(
              existingReview
                ? 'Review updated successfully.'
                : 'Verified review submitted. Reviews reveal once both parties submit or after 14 days.',
            );
            void loadWorkspace();
          }}
        />
      ) : null}
    </PageContainer>
  );
}
