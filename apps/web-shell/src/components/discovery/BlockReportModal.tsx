'use client';

import React, { useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import type { CreateReportInput } from '@creatorconnect/contracts';
import { ProfileModal } from '../profile/ProfileModal';
import { AuthButton } from '../auth/AuthButton';
import { REPORT_CATEGORIES } from '../../lib/discovery-config';
import { discoveryService } from '../../lib/discovery-service';

import { messagingWorkflowService } from '../../lib/messaging-workflow-service';

export interface BlockReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetUserId: string;
  targetName: string;
  isBlocked: boolean;
  token?: string | null | undefined;
  conversationId?: string | undefined;
  initialMode?: 'block' | 'report' | undefined;
  onBlockStateChanged?: ((blocked: boolean) => void) | undefined;
  onReportSubmitted?: (() => void) | undefined;
}

export function BlockReportModal({
  isOpen,
  onClose,
  targetUserId,
  targetName,
  isBlocked,
  token,
  conversationId,
  initialMode = 'report',
  onBlockStateChanged,
  onReportSubmitted,
}: BlockReportModalProps) {
  const [mode, setMode] = useState<'block' | 'report'>(initialMode);
  const [category, setCategory] = useState<CreateReportInput['category']>('SCAM');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [details, setDetails] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleBlockToggle = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (isBlocked) {
        await discoveryService.unblockUser(targetUserId, token);
        onBlockStateChanged?.(false);
        setSuccessMsg(`${targetName} has been unblocked.`);
      } else {
        await discoveryService.blockUser(targetUserId, blockReason, token);
        onBlockStateChanged?.(true);
        setSuccessMsg(`${targetName} has been blocked across chat and discovery.`);
      }
      setTimeout(() => {
        onClose();
        setSuccessMsg(null);
      }, 900);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update block status.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (details.trim().length < 10) {
      setErrorMsg('Please describe the issue (at least 10 characters).');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await messagingWorkflowService.submitReport(
        {
          targetType: 'USER',
          targetId: targetUserId,
          category,
          details: details.trim(),
          ...(conversationId ? { conversationId } : {}),
          ...(alsoBlock ? { blockUser: true } : {}),
        },
        token ?? undefined,
      );
      if (alsoBlock) {
        onBlockStateChanged?.(true);
      }
      onReportSubmitted?.();
      setSuccessMsg('Moderation report submitted for Trust & Safety review.');
      setDetails('');
      setTimeout(() => {
        onClose();
        setSuccessMsg(null);
      }, 900);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit moderation report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ProfileModal
      isOpen={isOpen}
      onClose={onClose}
      title="Block or Report Profile"
      description={`Manage safety preferences for ${targetName}.`}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMode('report');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
              mode === 'report'
                ? 'bg-[#14110F] text-white'
                : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
            }`}
          >
            Report Abuse
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('block');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
              mode === 'block'
                ? 'bg-[#D8483C] text-white'
                : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
            }`}
          >
            {isBlocked ? 'Unblock User' : 'Block User'}
          </button>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F6C4C0] bg-[#FDF0EE] px-3 py-2 text-[12px] font-semibold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        {successMsg ? (
          <div
            role="status"
            className="rounded-[12px] border border-[#B6E09B] bg-[#EAF7F0] px-3 py-2 text-[12px] font-semibold text-[#2E9E6B]"
          >
            {successMsg}
          </div>
        ) : null}

        {mode === 'report' ? (
          <form onSubmit={handleSubmitReport} className="space-y-3">
            <div>
              <label
                htmlFor="report-category"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Category
              </label>
              <select
                id="report-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as CreateReportInput['category'])}
                className="w-full h-10 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-[13px] font-semibold text-[#14110F]"
              >
                {REPORT_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
              >
                Details
              </label>
              <textarea
                id="report-details"
                rows={3}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe what happened (minimum 10 characters)…"
                className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
              />
            </div>

            {!isBlocked ? (
              <label className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#6F675E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(e) => setAlsoBlock(e.target.checked)}
                  className="rounded border-[#D8D1C6]"
                />
                <span>Also block {targetName} immediately</span>
              </label>
            ) : null}

            <div className="flex items-center justify-end gap-2 pt-1">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                type="submit"
                variant="outline"
                size="sm"
                disabled={submitting}
                className="bg-[#FDF0EE] text-[#D8483C] border-[#F6C4C0]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{submitting ? 'Submitting…' : 'Submit Report'}</span>
                </span>
              </AuthButton>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            {!isBlocked ? (
              <div>
                <label
                  htmlFor="block-reason"
                  className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1"
                >
                  Optional Reason
                </label>
                <input
                  id="block-reason"
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Optional personal note…"
                  className="w-full h-10 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-[13px] text-[#14110F]"
                />
              </div>
            ) : null}

            <p className="text-[12.5px] text-[#6F675E]">
              {isBlocked
                ? `Unblocking ${targetName} allows messaging and future collaboration requests.`
                : `Blocking ${targetName} immediately prevents messaging, connection requests, and presence visibility.`}
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <AuthButton type="button" variant="outline" size="sm" onClick={onClose}>
                Cancel
              </AuthButton>
              <AuthButton
                type="button"
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={handleBlockToggle}
                className={
                  isBlocked
                    ? 'bg-[#EAF7F0] text-[#2E9E6B] border-[#B6E09B]'
                    : 'bg-[#FDF0EE] text-[#D8483C] border-[#F6C4C0]'
                }
              >
                {submitting ? 'Updating…' : isBlocked ? 'Confirm Unblock' : 'Confirm Block'}
              </AuthButton>
            </div>
          </div>
        )}
      </div>
    </ProfileModal>
  );
}
