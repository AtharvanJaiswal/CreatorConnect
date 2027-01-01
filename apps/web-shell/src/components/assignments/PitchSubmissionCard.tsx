'use client';

import React, { useMemo, useRef, useState } from 'react';
import { FolderCheck } from 'lucide-react';
import type { PortfolioItemResponse } from '@creatorconnect/contracts';
import { AuthButton } from '../auth/AuthButton';
import {
  checkProposedFeeBounds,
  generateAssignmentIdempotencyKey,
} from '../../lib/assignments-utils';
import {
  formatInrRangeFromPaise,
  paiseToRupees,
  rupeesInputToPaise,
} from '../../lib/monetization/money-math';

export interface PitchSubmissionCardProps {
  assignmentId: string;
  brandName: string;
  budgetMin: number;
  budgetMax: number;
  portfolioItems: PortfolioItemResponse[];
  matchesProfile?: boolean | undefined;
  alreadyApplied?: boolean | undefined;
  onSubmitPitch: (payload: {
    proposedRate: number;
    coverLetter: string;
    idempotencyKey: string;
  }) => Promise<void>;
}

export function PitchSubmissionCard({
  assignmentId,
  brandName,
  budgetMin,
  budgetMax,
  portfolioItems,
  matchesProfile = true,
  alreadyApplied = false,
  onSubmitPitch,
}: PitchSubmissionCardProps) {
  const budgetMinInr = paiseToRupees(budgetMin);
  const budgetMaxInr = paiseToRupees(budgetMax);

  const [feeRaw, setFeeRaw] = useState(
    budgetMinInr > 0
      ? String(Math.round((budgetMinInr + Math.max(budgetMinInr, budgetMaxInr)) / 2))
      : '',
  );
  const [coverLetter, setCoverLetter] = useState('');
  const [selectedPortfolioId, setSelectedPortfolioId] = useState(portfolioItems[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const idempotencyKeyRef = useRef<string>(generateAssignmentIdempotencyKey());

  const feeCheck = useMemo(
    () => checkProposedFeeBounds(feeRaw, budgetMinInr, budgetMaxInr),
    [feeRaw, budgetMinInr, budgetMaxInr],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || alreadyApplied) return;

    if (!feeCheck.valid) {
      setErrorMsg(feeCheck.error);
      return;
    }
    if (coverLetter.trim().length < 10) {
      setErrorMsg('Please write at least 10 characters explaining your fit and deliverables plan.');
      return;
    }

    const selectedPortfolio = portfolioItems.find((p) => p.id === selectedPortfolioId);
    const enrichedCover = selectedPortfolio
      ? `${coverLetter.trim()}\n\nPortfolio reference: ${selectedPortfolio.title}${
          selectedPortfolio.externalUrl ? ` (${selectedPortfolio.externalUrl})` : ''
        }`
      : coverLetter.trim();

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onSubmitPitch({
        proposedRate: rupeesInputToPaise(feeRaw),
        coverLetter: enrichedCover,
        idempotencyKey: idempotencyKeyRef.current,
      });
      idempotencyKeyRef.current = generateAssignmentIdempotencyKey();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send pitch.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-assignment-id={assignmentId}
      className="bg-[#FFFDF8] border-[1.5px] border-[#14110F] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col justify-between gap-4"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[17px] font-black text-[#14110F]">Submit Your Pitch</h2>
          {matchesProfile ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-bold">
              Matches Profile
            </span>
          ) : null}
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F6C4C0] bg-[#FDECEB] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="pitch-fee-input"
            className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
          >
            Your Proposed Fee (INR) *
          </label>
          <div className="h-[42px] bg-white border-[1.5px] border-[#14110F] rounded-[13px] px-3.5 flex items-center gap-2">
            <span className="text-[13.5px] font-extrabold text-[#14110F]">₹</span>
            <input
              id="pitch-fee-input"
              type="text"
              inputMode="numeric"
              disabled={alreadyApplied}
              value={feeRaw}
              onChange={(e) => {
                setFeeRaw(e.target.value.replace(/\D/g, ''));
                idempotencyKeyRef.current = generateAssignmentIdempotencyKey();
              }}
              placeholder="12000"
              className="flex-1 bg-transparent text-[13.5px] font-bold text-[#14110F] focus:outline-none"
            />
          </div>
          <div className="text-[11px] text-[#A39A8F] mt-1">
            Client budget: {formatInrRangeFromPaise(budgetMin, budgetMax)}
          </div>
          {feeRaw && feeCheck.warning ? (
            <div className="text-[11.5px] font-semibold text-[#C98A16] mt-1">
              {feeCheck.warning}
            </div>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="pitch-cover-input"
            className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
          >
            Why are you the right fit? *
          </label>
          <textarea
            id="pitch-cover-input"
            rows={4}
            disabled={alreadyApplied}
            value={coverLetter}
            onChange={(e) => {
              setCoverLetter(e.target.value);
              idempotencyKeyRef.current = generateAssignmentIdempotencyKey();
            }}
            placeholder={`Introduce your relevant reels, shoot availability, and turnaround timeline for ${brandName}…`}
            className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] bg-white p-3 text-[12.5px] text-[#14110F] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="pitch-portfolio-select"
            className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
          >
            Attach Portfolio Proof
          </label>

          {portfolioItems.length > 0 ? (
            <div className="bg-white border-[1.5px] border-[#14110F] rounded-[13px] p-2.5 flex items-center gap-2.5">
              <FolderCheck className="w-4 h-4 text-[#2E9E6B] shrink-0" aria-hidden="true" />
              <select
                id="pitch-portfolio-select"
                disabled={alreadyApplied}
                value={selectedPortfolioId}
                onChange={(e) => setSelectedPortfolioId(e.target.value)}
                className="flex-1 bg-transparent text-[12.5px] font-extrabold text-[#14110F] focus:outline-none"
              >
                <option value="">None attached</option>
                {portfolioItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="rounded-[13px] bg-[#FAF6EF] border border-[#E7E0D5] px-3 py-2 text-[11.5px] text-[#6F675E]">
              No published portfolio items yet (optional).
            </div>
          )}
        </div>
      </div>

      <AuthButton
        type="submit"
        variant="primary"
        size="sm"
        fullWidth
        disabled={alreadyApplied || submitting}
      >
        {alreadyApplied
          ? 'Already Applied ✓'
          : submitting
            ? 'Sending Pitch…'
            : `Send Pitch to ${brandName} →`}
      </AuthButton>
    </form>
  );
}
