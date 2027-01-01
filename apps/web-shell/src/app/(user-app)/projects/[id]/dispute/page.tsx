'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Paperclip, ShieldAlert } from 'lucide-react';
import type { DisputeReason, DisputeResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import {
  addDisputeEvidence,
  listDisputes,
  openDispute,
} from '../../../../../lib/disputes-workflow-service';
import { assignmentsWorkflowService } from '../../../../../lib/assignments-workflow-service';
import { StandardStateView } from '../../../../../components/common/StandardStateView';
import { ConfirmActionDialog } from '../../../../../components/common/ConfirmActionDialog';
import { AuthButton } from '../../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../../components/layout/PageContainer';

const DISPUTE_REASONS: Array<{ value: DisputeReason; label: string }> = [
  { value: 'DELIVERABLE_POOR_QUALITY', label: 'Deliverable does not match brief quality' },
  { value: 'MISSED_DEADLINE', label: 'Missed milestone deadline' },
  { value: 'UNRESPONSIVE_PARTY', label: 'Counterparty unresponsive' },
  { value: 'SCOPE_MISMATCH', label: 'Scope creep or changed requirements' },
  { value: 'UNAUTHORIZED_WORK', label: 'Unauthorized content / licensing issue' },
  { value: 'OTHER', label: 'Other contract issue' },
];

/**
 * G14 (Open a Dispute / DLG-46) & G15 (Dispute Status & Evidence Tracker).
 */
export default function ProjectDisputePage() {
  const params = useParams<{ id: string }>();
  const projectId = params?.id ? decodeURIComponent(params.id) : '';
  const { accessToken } = useAuth();

  const [disputes, setDisputes] = useState<DisputeResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [reason, setReason] = useState<DisputeReason>('DELIVERABLE_POOR_QUALITY');
  const [description, setDescription] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [evidenceTitle, setEvidenceTitle] = useState('');
  const [evidenceAssetId, setEvidenceAssetId] = useState<string | null>(null);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [addingEvidence, setAddingEvidence] = useState(false);

  const loadDisputes = useCallback(async () => {
    if (!projectId || !accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await listDisputes({ projectId }, accessToken);
      setDisputes(items);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load dispute records.');
    } finally {
      setLoading(false);
    }
  }, [projectId, accessToken]);

  useEffect(() => {
    void loadDisputes();
  }, [loadDisputes]);

  const activeDispute = disputes[0] || null;

  const handleOpenDisputeConfirm = async () => {
    if (!projectId || !accessToken) return;
    if (description.trim().length < 15) {
      throw new Error('Dispute description must be at least 15 characters.');
    }
    await openDispute(
      {
        projectId,
        reason,
        description: description.trim(),
      },
      accessToken,
    );
    setDescription('');
    await loadDisputes();
  };

  const handleUploadEvidenceFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !accessToken) return;
    setUploadingEvidence(true);
    try {
      const uploaded = await assignmentsWorkflowService.uploadMediaAsset(
        file,
        'DELIVERABLE',
        accessToken,
      );
      setEvidenceAssetId(uploaded.assetId);
      if (!evidenceTitle.trim()) setEvidenceTitle(file.name);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Evidence upload failed.');
    } finally {
      setUploadingEvidence(false);
    }
  };

  const handleSubmitEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDispute || !accessToken || !evidenceTitle.trim()) return;
    setAddingEvidence(true);
    setErrorMsg(null);
    try {
      await addDisputeEvidence(
        activeDispute.id,
        {
          title: evidenceTitle.trim(),
          ...(evidenceAssetId ? { mediaAssetId: evidenceAssetId } : {}),
        },
        accessToken,
      );
      setEvidenceTitle('');
      setEvidenceAssetId(null);
      await loadDisputes();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach dispute evidence.');
    } finally {
      setAddingEvidence(false);
    }
  };

  return (
    <PageContainer variant="narrow" padded={false} className="pb-12 space-y-5">
      <Link
        href={`/projects/${encodeURIComponent(projectId)}`}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#6F675E] hover:text-[#14110F]"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Project Workspace</span>
      </Link>

      <div>
        <h1 className="text-[24px] font-black text-[#14110F]">
          {activeDispute ? 'Dispute Status (G15)' : 'Open a Dispute (G14)'}
        </h1>
        <p className="text-[13px] text-[#6F675E]">
          Escrow stays frozen while Operations reviews project chat logs and submitted evidence.
        </p>
      </div>

      <StandardStateView loading={loading} error={errorMsg} onRetry={loadDisputes}>
        {activeDispute ? (
          <div className="space-y-5">
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-3 py-1 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[11.5px] font-extrabold">
                  Status: {activeDispute.status.replace(/_/g, ' ')}
                </span>
                <span className="text-[12px] text-[#A39A8F] font-mono">
                  Reason: {activeDispute.reason}
                </span>
              </div>

              <p className="text-[13.5px] text-[#14110F] whitespace-pre-wrap">
                {activeDispute.description}
              </p>

              {activeDispute.resolutionNotes ? (
                <div className="rounded-[14px] bg-[#E7F6EE] border border-[#B6E09B] p-3.5 text-[12.5px] text-[#2E9E6B] font-semibold">
                  Admin Decision: {activeDispute.resolutionReason || activeDispute.status} —{' '}
                  {activeDispute.resolutionNotes}
                </div>
              ) : null}

              {activeDispute.evidence && activeDispute.evidence.length > 0 ? (
                <div className="pt-2 border-t border-[#EFE9DF] space-y-1.5">
                  <div className="text-[11px] font-extrabold uppercase text-[#A39A8F]">
                    Submitted Evidence ({activeDispute.evidence.length})
                  </div>
                  {activeDispute.evidence.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-[10px] bg-[#FAF6EF] border border-[#E7E0D5] px-3 py-2 text-[12.5px] font-semibold text-[#14110F]"
                    >
                      {ev.title}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>

            {activeDispute.status !== 'CLOSED' &&
            activeDispute.status !== 'RESOLVED_FOR_CLIENT' &&
            activeDispute.status !== 'RESOLVED_FOR_CREATOR' ? (
              <form
                onSubmit={handleSubmitEvidence}
                className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 space-y-3"
              >
                <h2 className="text-[15px] font-black text-[#14110F]">Add Case Evidence</h2>
                <input
                  type="text"
                  required
                  value={evidenceTitle}
                  onChange={(e) => setEvidenceTitle(e.target.value)}
                  placeholder="Evidence title (e.g., Agreed milestone screenshot)"
                  className="w-full h-10 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
                />
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] text-[12px] font-bold text-[#14110F] cursor-pointer">
                  <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {uploadingEvidence
                      ? 'Uploading…'
                      : evidenceAssetId
                        ? 'Attachment uploaded ✓'
                        : 'Optional: Upload file'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.txt,text/plain"
                    disabled={uploadingEvidence}
                    onChange={handleUploadEvidenceFile}
                    className="sr-only"
                  />
                </label>

                <AuthButton
                  type="submit"
                  variant="dark"
                  size="sm"
                  disabled={addingEvidence || uploadingEvidence}
                >
                  {addingEvidence ? 'Attaching Evidence…' : 'Submit Evidence'}
                </AuthButton>
              </form>
            ) : null}
          </div>
        ) : (
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 space-y-4">
            <div className="flex items-start gap-3 rounded-[14px] bg-[#FFF5DD] border border-[#F2D8A7] p-3.5 text-[12.5px] text-[#8A5D0A]">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Opening a dispute pauses milestone releases and grants Operations admins audited
                read-only access to this project&apos;s chat thread.
              </span>
            </div>

            <div>
              <label
                htmlFor="dispute-reason"
                className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Dispute Reason *
              </label>
              <select
                id="dispute-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value as DisputeReason)}
                className="w-full h-11 px-3.5 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13.5px] text-[#14110F]"
              >
                {DISPUTE_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dispute-desc"
                className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Detailed Explanation (min 15 characters) *
              </label>
              <textarea
                id="dispute-desc"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain timeline, unmet deliverables, or agreement discrepancy…"
                className="w-full rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 text-[13px] text-[#14110F]"
              />
            </div>

            <AuthButton
              type="button"
              variant="primary"
              size="md"
              fullWidth
              onClick={() => {
                if (description.trim().length < 15) {
                  setErrorMsg('Enter at least 15 characters describing the issue.');
                  return;
                }
                setConfirmOpen(true);
              }}
            >
              Open Dispute Case
            </AuthButton>
          </div>
        )}
      </StandardStateView>

      <ConfirmActionDialog
        isOpen={confirmOpen}
        title="Confirm Dispute Submission (DLG-46)"
        description="Escrow will be frozen and Operations admins will review this project's chat and deliverables."
        confirmLabel="Submit Dispute"
        destructive
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleOpenDisputeConfirm}
      />
    </PageContainer>
  );
}
