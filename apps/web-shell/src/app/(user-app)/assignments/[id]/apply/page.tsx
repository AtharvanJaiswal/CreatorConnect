'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, Film, Link2 } from 'lucide-react';
import type {
  ApplicationResponse,
  AssignmentResponse,
  PortfolioItemResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import { profileService } from '../../../../../lib/profile-service';
import { applicationsInvitesService } from '../../../../../lib/applications-invites-service';
import {
  COVER_LETTER_MAX_CHARS,
  COVER_LETTER_MIN_CHARS,
  DEFAULT_MONTHLY_QUOTA_LIMIT,
  MAX_PORTFOLIO_SAMPLES,
  canApplyRole,
  computeQuotaState,
  countApplicationsInCurrentMonth,
  getBudgetFitMeta,
  getBudgetFitStatus,
  isLevel1ProfileComplete,
  rupeesToPaise,
  validateProposalInput,
} from '../../../../../lib/applications-invites-utils';
import { createClientMessageId } from '../../../../../lib/messaging-utils';
import {
  formatInrRangeFromPaise,
  formatInrWholeFromPaise,
  paiseToRupees,
} from '../../../../../lib/monetization/money-math';
import { ModuleHSubnav } from '../../../../../components/applications-invites/ModuleHSubnav';
import { ModuleStateView } from '../../../../../components/applications-invites/ModuleStateView';
import { ProposalSummaryCard } from '../../../../../components/applications-invites/ProposalSummaryCard';
import { ActionConfirmationModal } from '../../../../../components/applications-invites/ActionConfirmationModal';
import type { DialogId } from '../../../../../types/applications-invites';

export default function ApplyAssignmentPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, accessToken } = useAuth();
  const idOrSlug = params?.id ? decodeURIComponent(params.id) : '';

  const [assignment, setAssignment] = useState<AssignmentResponse | null>(null);
  const [brandName, setBrandName] = useState('Brand Partner');
  const [portfolioItems, setPortfolioItems] = useState<PortfolioItemResponse[]>([]);
  const [existingApp, setExistingApp] = useState<ApplicationResponse | null>(null);
  const [monthlyUsedCount, setMonthlyUsedCount] = useState(0);
  const [l1Complete, setL1Complete] = useState(true);

  const [coverLetter, setCoverLetter] = useState('');
  const [feeInrRaw, setFeeInrRaw] = useState('');
  const [selectedSampleIds, setSelectedSampleIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState<DialogId | null>(null);
  const [quotaDetail, setQuotaDetail] = useState<string | null>(null);

  const idempotencyKeyRef = useRef<string>(createClientMessageId());
  const canApply = !user || canApplyRole(user.roles);

  const loadData = useCallback(async () => {
    if (!idOrSlug || !accessToken || !user?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [brief, meProfiles, myApps, ownerPortfolio] = await Promise.all([
        applicationsInvitesService.resolveAssignmentByIdOrSlug(idOrSlug, accessToken),
        profileService.getMeProfiles(accessToken).catch(() => null),
        applicationsInvitesService
          .listMyApplications(accessToken)
          .catch(() => [] as ApplicationResponse[]),
        applicationsInvitesService
          .listUserPortfolioItems(user.id, accessToken)
          .catch(() => [] as PortfolioItemResponse[]),
      ]);

      setAssignment(brief);
      setPortfolioItems(ownerPortfolio);
      setL1Complete(isLevel1ProfileComplete(user, meProfiles));

      const matchedExisting = myApps.find((app) => app.assignmentId === brief.id) ?? null;
      setExistingApp(matchedExisting);
      setMonthlyUsedCount(countApplicationsInCurrentMonth(myApps));

      const budgetInr = paiseToRupees(brief.budgetMax > 0 ? brief.budgetMax : brief.budgetMin);
      const defaultFee = budgetInr > 0 ? budgetInr : 15000;
      setFeeInrRaw((prev) => prev || String(defaultFee));

      const brandProfile = await applicationsInvitesService
        .getPublicBrandProfile(brief.brandId, accessToken)
        .catch(() => null);
      if (brandProfile?.companyName) {
        setBrandName(brandProfile.companyName);
      }

      if (matchedExisting) {
        setActiveDialog('DLG-51');
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to load this campaign brief right now. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken, idOrSlug, user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const proposedRatePaise = useMemo(() => rupeesToPaise(feeInrRaw), [feeInrRaw]);
  const briefBudgetPaise = useMemo(
    () =>
      assignment
        ? Math.max(
            0,
            Math.trunc(assignment.budgetMax > 0 ? assignment.budgetMax : assignment.budgetMin),
          )
        : 0,
    [assignment],
  );
  const budgetFit = useMemo(
    () => getBudgetFitStatus(proposedRatePaise, briefBudgetPaise),
    [proposedRatePaise, briefBudgetPaise],
  );
  const budgetFitMeta = getBudgetFitMeta(budgetFit);
  const quotaState = useMemo(
    () => computeQuotaState(monthlyUsedCount, DEFAULT_MONTHLY_QUOTA_LIMIT),
    [monthlyUsedCount],
  );

  const toggleSample = (itemId: string) => {
    setSelectedSampleIds((prev) => {
      if (prev.includes(itemId)) {
        return prev.filter((id) => id !== itemId);
      }
      if (prev.length >= MAX_PORTFOLIO_SAMPLES) {
        return prev;
      }
      return [...prev, itemId];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignment || !accessToken || submitting) return;

    if (!l1Complete) {
      setActiveDialog('DLG-20');
      return;
    }
    if (existingApp) {
      setActiveDialog('DLG-51');
      return;
    }
    if (quotaState.isExhausted) {
      setActiveDialog('DLG-49');
      return;
    }

    const validation = validateProposalInput({
      coverLetter,
      proposedRatePaise,
      portfolioSampleIds: selectedSampleIds,
    });
    if (!validation.valid) {
      setFormError(validation.errors[0] || 'Please review your proposal details.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const created = await applicationsInvitesService.submitApplication(
        assignment.id,
        {
          coverLetter,
          proposedRateInr: Number(feeInrRaw),
          portfolioSampleIds: selectedSampleIds,
        },
        portfolioItems,
        accessToken,
        idempotencyKeyRef.current,
      );
      idempotencyKeyRef.current = createClientMessageId();
      setExistingApp(created);
      setMonthlyUsedCount((c) => c + 1);
      setActiveDialog('DLG-48');
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 409) {
        setActiveDialog('DLG-51');
        return;
      }
      if (status === 429 || status === 403) {
        setQuotaDetail(err instanceof Error ? err.message : null);
        setActiveDialog('DLG-49');
        return;
      }
      setFormError(err instanceof Error ? err.message : 'Unable to submit your proposal.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!canApply) {
    return (
      <div className="space-y-5">
        <ModuleHSubnav />
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-8 text-center space-y-3">
          <h1 className="text-[22px] font-black text-[#14110F]">Creator or Pro Account Required</h1>
          <p className="text-[13.5px] text-[#6F675E] max-w-md mx-auto">
            Brand accounts post campaign briefs and send direct invitations rather than applying to
            assignments.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <Link
              href="/brand/briefs/new"
              className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] text-[13px] font-extrabold text-[#14110F]"
            >
              + Post Campaign Brief
            </Link>
            <Link
              href="/invites/new"
              className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-white border border-[#14110F] text-[13px] font-extrabold text-[#14110F]"
            >
              Send Direct Invite
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={assignment ? `/assignments/${encodeURIComponent(assignment.id)}` : '/assignments'}
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Brief</span>
        </Link>
        <ModuleHSubnav />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[25px] sm:text-[28px] font-black tracking-[-0.025em] text-[#14110F]">
            Submit Proposal
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-0.5">
            Pitch with a clear INR quote and up to {MAX_PORTFOLIO_SAMPLES} verified portfolio
            samples.
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-[11.5px] font-bold ${
            quotaState.isExhausted ? 'bg-[#FDECEB] text-[#D8483C]' : 'bg-[#F2ECE1] text-[#14110F]'
          }`}
        >
          Monthly Quota · {quotaState.remaining} / {quotaState.limit} remaining
        </span>
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!assignment}
        emptyTitle="Assignment Not Available"
        emptyDescription="This brief could not be loaded or is no longer accepting proposals."
        skeletonVariant="detail"
        onRetry={() => void loadData()}
      >
        {assignment ? (
          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 lg:grid-cols-[1.35fr_1fr] gap-5 items-start"
          >
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4">
              {formError ? (
                <div
                  role="alert"
                  className="rounded-[13px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#D8483C]"
                >
                  {formError}
                </div>
              ) : null}

              <div>
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="h01-cover-letter"
                    className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]"
                  >
                    Your Pitch / Proposal *
                  </label>
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      coverLetter.trim().length >= COVER_LETTER_MIN_CHARS &&
                      coverLetter.trim().length <= COVER_LETTER_MAX_CHARS
                        ? 'text-[#2E9E6B]'
                        : 'text-[#A39A8F]'
                    }`}
                  >
                    {coverLetter.trim().length} / {COVER_LETTER_MAX_CHARS}
                  </span>
                </div>
                <textarea
                  id="h01-cover-letter"
                  rows={5}
                  maxLength={COVER_LETTER_MAX_CHARS}
                  value={coverLetter}
                  onChange={(e) => {
                    setCoverLetter(e.target.value);
                    idempotencyKeyRef.current = createClientMessageId();
                  }}
                  placeholder="Share how you will execute the deliverables, timeline milestones, and licensing readiness (minimum 50 characters)…"
                  className="w-full bg-white border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] rounded-[13px] p-3.5 text-[13px] text-[#14110F] leading-relaxed focus:outline-none"
                />
                <div className="text-[11px] text-[#A39A8F] mt-1">
                  Minimum {COVER_LETTER_MIN_CHARS} characters required for brand review.
                </div>
              </div>

              <div>
                <label
                  htmlFor="h01-fee-inr"
                  className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
                >
                  Your Proposed Fee (₹ INR) *
                </label>
                <div className="h-[44px] bg-white border-[1.5px] border-[#14110F] rounded-[13px] px-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-[14px] font-extrabold text-[#14110F]">₹</span>
                    <input
                      id="h01-fee-inr"
                      type="text"
                      inputMode="numeric"
                      value={feeInrRaw}
                      onChange={(e) => {
                        setFeeInrRaw(e.target.value.replace(/\D/g, ''));
                        idempotencyKeyRef.current = createClientMessageId();
                      }}
                      placeholder="15000"
                      className="w-full bg-transparent text-[14px] font-extrabold text-[#14110F] focus:outline-none"
                    />
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${budgetFitMeta.pillClass}`}
                  >
                    {budgetFitMeta.label}
                  </span>
                </div>
                <div className="text-[11px] text-[#A39A8F] mt-1">
                  Client budget:{' '}
                  {formatInrRangeFromPaise(assignment.budgetMin, assignment.budgetMax)}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]">
                    Portfolio Samples ({selectedSampleIds.length} / {MAX_PORTFOLIO_SAMPLES})
                  </span>
                  <Link
                    href="/portfolio/upload"
                    className="text-[12px] font-extrabold text-[#14110F] hover:underline"
                  >
                    + Add Sample
                  </Link>
                </div>

                {portfolioItems.length === 0 ? (
                  <div className="rounded-[13px] border border-dashed border-[#E7E0D5] bg-[#FAF6EF] px-4 py-3 text-[12px] text-[#6F675E]">
                    No portfolio items attached yet. Add samples in your portfolio to boost brand
                    confidence.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {portfolioItems.map((item) => {
                      const checked = selectedSampleIds.includes(item.id);
                      const disabled =
                        !checked && selectedSampleIds.length >= MAX_PORTFOLIO_SAMPLES;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleSample(item.id)}
                          className={`rounded-[13px] border px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                            checked
                              ? 'bg-[#FFFDF7] border-[1.5px] border-[#14110F]'
                              : 'bg-[#FAF6EF] border-[#E7E0D5] hover:border-[#14110F]'
                          } disabled:opacity-45`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-[9px] bg-[#B6E09B] border border-[#14110F] grid place-items-center shrink-0">
                              {item.externalUrl ? (
                                <Link2 className="w-3.5 h-3.5 text-[#14110F]" aria-hidden="true" />
                              ) : (
                                <Film className="w-3.5 h-3.5 text-[#14110F]" aria-hidden="true" />
                              )}
                            </span>
                            <span className="text-[12.5px] font-extrabold text-[#14110F] truncate">
                              {item.title}
                            </span>
                          </div>
                          {checked ? (
                            <Check className="w-4 h-4 text-[#2E9E6B] shrink-0" aria-hidden="true" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <ProposalSummaryCard
              briefTitle={assignment.title}
              brandName={brandName}
              locationLabel={assignment.location || (assignment.isRemote ? 'Remote' : 'India')}
              briefBudgetLabel={formatInrRangeFromPaise(assignment.budgetMin, assignment.budgetMax)}
              proposedRatePaise={proposedRatePaise}
              submitting={submitting}
              disabled={Boolean(existingApp)}
              submitLabel={existingApp ? 'Already Applied' : 'Submit Proposal →'}
            />
          </form>
        ) : null}
      </ModuleStateView>

      <ActionConfirmationModal
        isOpen={activeDialog !== null}
        dialogId={activeDialog ?? 'DLG-48'}
        brandName={brandName}
        daysUntilReset={quotaState.daysUntilReset}
        appliedDateLabel={
          existingApp ? new Date(existingApp.createdAt).toLocaleDateString('en-IN') : undefined
        }
        amountLabel={existingApp ? formatInrWholeFromPaise(existingApp.proposedRate) : undefined}
        detailText={quotaDetail ?? undefined}
        onClose={() => setActiveDialog(null)}
        onConfirm={() => {
          const dlg = activeDialog;
          setActiveDialog(null);
          if (dlg === 'DLG-48' || dlg === 'DLG-51') {
            router.push(
              existingApp ? `/applications/${encodeURIComponent(existingApp.id)}` : '/applications',
            );
          } else if (dlg === 'DLG-49') {
            router.push('/membership');
          } else if (dlg === 'DLG-20') {
            router.push('/profile/setup');
          }
        }}
        onSecondaryAction={() => {
          const dlg = activeDialog;
          setActiveDialog(null);
          if (dlg === 'DLG-48') {
            router.push('/assignments');
          }
        }}
      />
    </div>
  );
}
