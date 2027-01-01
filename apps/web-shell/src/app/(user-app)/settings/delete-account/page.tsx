'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { PrivacyRequestResponse } from '@creatorconnect/contracts';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { settingsService, type InitiateErasureResponse } from '../../../../lib/settings-service';
import { SettingsShell } from '../../../../components/settings/SettingsShell';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function DeleteAccountSettingsPage() {
  const { accessToken } = useAuth();
  const [activeRequest, setActiveRequest] = useState<PrivacyRequestResponse | null>(null);
  const [initiated, setInitiated] = useState<InitiateErasureResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const [reason, setReason] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [busyAction, setBusyAction] = useState<'request' | 'confirm' | 'cancel' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const status = await settingsService.getErasureStatus(accessToken);
      setActiveRequest(status);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check erasure request status.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleRequestErasure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setBusyAction('request');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await settingsService.requestErasure(reason, accessToken);
      setInitiated(res);
      setConfirmationCode(res.confirmationCode || '');
      setNoticeMsg(
        'Deletion request created. Enter or verify the confirmation code below to start the cooling-off period.',
      );
      await loadStatus();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to initiate erasure request.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmErasure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || confirmationCode.trim().length < 8) return;
    setBusyAction('confirm');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const updated = await settingsService.confirmErasure(confirmationCode, accessToken);
      setActiveRequest(updated);
      setInitiated(null);
      setNoticeMsg('Erasure request confirmed and cooling-off period started.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid or expired confirmation code.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancelErasure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !cancelReason.trim()) return;
    setBusyAction('cancel');
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const updated = await settingsService.cancelErasure(cancelReason, accessToken);
      setActiveRequest(updated);
      setInitiated(null);
      setCancelReason('');
      setNoticeMsg('Account deletion request cancelled. Your account remains active.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel deletion request.');
    } finally {
      setBusyAction(null);
    }
  };

  const showPendingConfirm = activeRequest?.status === 'PENDING_CONFIRMATION' || Boolean(initiated);
  const showCoolingOffCancel =
    activeRequest?.status === 'PENDING_CONFIRMATION' || activeRequest?.status === 'COOLING_OFF';

  return (
    <SettingsShell
      title="Delete Account (GDPR Erasure)"
      subtitle="Permanently erase your personal identity and stored media after a cooling-off verification window."
      badge="ERASURE"
    >
      <div className="space-y-4">
        <div className="rounded-[18px] border-[1.5px] border-[#F2BCB8] bg-[#FFF4F3] p-4 flex items-start gap-3 text-[12.5px] text-[#7D241C]">
          <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-[#D8483C]" aria-hidden="true" />
          <div className="space-y-1">
            <div className="font-black text-[#14110F]">Permanent Erasure Safeguard</div>
            <p>
              Requests go through confirmation and a cooling-off window. Active escrows, open
              disputes, or statutory payout records may place a legal hold until settled.
            </p>
          </div>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[12px] border border-[#F2BCB8] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] font-bold text-[#D8483C]"
          >
            {errorMsg}
          </div>
        ) : null}

        {noticeMsg ? (
          <div
            role="status"
            className="rounded-[12px] border border-[#B6E09B] bg-[#F2FAF3] px-3.5 py-2.5 text-[12.5px] font-bold text-[#2E9E6B]"
          >
            {noticeMsg}
          </div>
        ) : null}

        {loading ? (
          <div className="h-44 rounded-[24px] bg-white border border-[#E7E0D5] animate-pulse" />
        ) : (
          <>
            {activeRequest ? (
              <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[16px] font-black text-[#14110F]">Active Erasure Request</h2>
                  <span className="px-3 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11px] font-extrabold text-[#14110F]">
                    {activeRequest.status}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px] text-[#6F675E]">
                  <div>
                    <span className="font-bold text-[#14110F]">Stage:</span>{' '}
                    {activeRequest.currentStage}
                  </div>
                  {activeRequest.coolingOffEndsAt ? (
                    <div>
                      <span className="font-bold text-[#14110F]">Cooling-off ends:</span>{' '}
                      {new Date(activeRequest.coolingOffEndsAt).toLocaleString('en-IN')}
                    </div>
                  ) : null}
                  {activeRequest.scheduledPurgeAt ? (
                    <div>
                      <span className="font-bold text-[#14110F]">Scheduled purge:</span>{' '}
                      {new Date(activeRequest.scheduledPurgeAt).toLocaleString('en-IN')}
                    </div>
                  ) : null}
                  {activeRequest.rejectionReason ? (
                    <div className="sm:col-span-2 text-[#D8483C] font-bold">
                      Hold reason: {activeRequest.rejectionReason}
                    </div>
                  ) : null}
                </div>
              </section>
            ) : null}

            {!activeRequest ||
            activeRequest.status === 'CANCELLED' ||
            activeRequest.status === 'REJECTED_LEGAL_HOLD' ? (
              <form
                onSubmit={handleRequestErasure}
                className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 space-y-4"
              >
                <h2 className="text-[16px] font-black text-[#14110F]">
                  Step 1 · Request Account Deletion
                </h2>
                <div>
                  <label
                    htmlFor="erasure-reason"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
                  >
                    Reason (optional)
                  </label>
                  <textarea
                    id="erasure-reason"
                    rows={3}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="No longer using this account..."
                    className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-3 text-[13px] text-[#14110F]"
                  />
                </div>
                <div className="flex justify-end">
                  <AuthButton
                    type="submit"
                    variant="dark"
                    size="md"
                    loading={busyAction === 'request'}
                  >
                    Request Account Deletion
                  </AuthButton>
                </div>
              </form>
            ) : null}

            {showPendingConfirm ? (
              <form
                onSubmit={handleConfirmErasure}
                className="bg-white border-[1.5px] border-[#EED096] rounded-[24px] p-5 sm:p-6 space-y-4"
              >
                <h2 className="text-[16px] font-black text-[#14110F]">
                  Step 2 · Confirm Deletion Code
                </h2>
                {initiated?.confirmationCode ? (
                  <p className="text-[12.5px] text-[#6E5118] bg-[#FFF9EC] border border-[#EED096] rounded-[12px] p-3">
                    Save this confirmation code or submit below:{' '}
                    <code className="font-mono font-black text-[#14110F]">
                      {initiated.confirmationCode}
                    </code>
                  </p>
                ) : null}
                <div>
                  <label
                    htmlFor="erasure-code"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
                  >
                    Confirmation Code *
                  </label>
                  <input
                    id="erasure-code"
                    type="text"
                    required
                    minLength={8}
                    value={confirmationCode}
                    onChange={(e) => setConfirmationCode(e.target.value)}
                    placeholder="Enter your 8+ character confirmation code"
                    className="w-full rounded-[13px] border-[1.5px] border-[#14110F] bg-[#FAF6EF] px-3.5 py-2.5 text-[13px] font-mono font-bold text-[#14110F]"
                  />
                </div>
                <div className="flex justify-end">
                  <AuthButton
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={busyAction === 'confirm'}
                  >
                    Confirm Permanent Deletion
                  </AuthButton>
                </div>
              </form>
            ) : null}

            {showCoolingOffCancel ? (
              <form
                onSubmit={handleCancelErasure}
                className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-6 space-y-4"
              >
                <h2 className="text-[16px] font-black text-[#14110F]">
                  Changed your mind? Cancel Deletion
                </h2>
                <div>
                  <label
                    htmlFor="cancel-erasure-reason"
                    className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
                  >
                    Cancellation Reason *
                  </label>
                  <input
                    id="cancel-erasure-reason"
                    type="text"
                    required
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Decided to keep my CreatorPeep profile active"
                    className="w-full rounded-[13px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] px-3.5 py-2.5 text-[13px] text-[#14110F]"
                  />
                </div>
                <div className="flex justify-end">
                  <AuthButton
                    type="submit"
                    variant="outline"
                    size="sm"
                    loading={busyAction === 'cancel'}
                  >
                    Cancel Erasure Request
                  </AuthButton>
                </div>
              </form>
            ) : null}
          </>
        )}
      </div>
    </SettingsShell>
  );
}
