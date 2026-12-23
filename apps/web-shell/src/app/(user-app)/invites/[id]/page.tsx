'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import {
  applicationsInvitesService,
  mapInvitationToViewModel,
} from '../../../../lib/applications-invites-service';
import { formatPaiseToInr } from '../../../../lib/applications-invites-utils';
import type {
  DeclineReason,
  DialogId,
  InvitationViewModel,
} from '../../../../types/applications-invites';
import { ModuleHSubnav } from '../../../../components/applications-invites/ModuleHSubnav';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { ActionConfirmationModal } from '../../../../components/applications-invites/ActionConfirmationModal';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function InviteDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, accessToken } = useAuth();
  const invitationId = params?.id ? decodeURIComponent(params.id) : '';

  const [invite, setInvite] = useState<InvitationViewModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState<Extract<
    DialogId,
    'DLG-53' | 'DLG-54' | 'DLG-55'
  > | null>(null);
  const [mutating, setMutating] = useState(false);

  const loadData = useCallback(async () => {
    if (!accessToken || !invitationId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const raw = await applicationsInvitesService.getInvitationById(invitationId, accessToken);
      setInvite(mapInvitationToViewModel(raw));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load invitation details.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, invitationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const isInvitee = Boolean(user?.id && invite && user.id === invite.inviteeId);
  const isInviter = Boolean(user?.id && invite && user.id === invite.inviterId);
  const isPending = Boolean(invite && invite.status === 'PENDING' && !invite.expiryState.isExpired);

  const handleConfirm = async (reason?: DeclineReason | null) => {
    if (!invite || !accessToken || !activeDialog || mutating) return;
    setMutating(true);
    try {
      if (activeDialog === 'DLG-53') {
        await applicationsInvitesService.acceptInvitation(invite.id, accessToken);
        setActiveDialog(null);
        router.push(`/projects/${encodeURIComponent(invite.projectId)}`);
        return;
      }

      if (activeDialog === 'DLG-54') {
        await applicationsInvitesService.declineInvitation(invite.id, reason, accessToken);
        setInvite((prev) =>
          prev
            ? {
                ...prev,
                status: 'DECLINED',
                declineReason: reason ?? null,
                raw: { ...prev.raw, status: 'DECLINED' },
              }
            : null,
        );
      } else if (activeDialog === 'DLG-55') {
        await applicationsInvitesService.cancelInvitation(invite.id, accessToken);
        setInvite((prev) =>
          prev
            ? {
                ...prev,
                status: 'WITHDRAWN',
                raw: { ...prev.raw, status: 'WITHDRAWN' },
              }
            : null,
        );
      }
      setActiveDialog(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update invitation.');
      setActiveDialog(null);
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={isInviter ? '/invites/sent' : '/invites'}
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isInviter ? 'Back to Sent Invites' : 'Back to Invites Inbox'}</span>
        </Link>
        <ModuleHSubnav />
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!invite}
        emptyTitle="Invitation Not Found"
        emptyDescription="This private brief invitation may have expired or does not belong to your account."
        skeletonVariant="detail"
        onRetry={() => void loadData()}
      >
        {invite ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-5 items-start">
            <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]">
                    From {invite.inviterName} → {invite.inviteeName}
                  </div>
                  <h1 className="text-[22px] font-black text-[#14110F] mt-1">
                    {invite.projectTitle}
                  </h1>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#FFF4E5] text-[#B25E00] text-[11px] font-bold shrink-0">
                  {invite.status === 'PENDING' ? invite.expiryState.label : invite.status}
                </span>
              </div>

              <div>
                <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                  Scope of Work &amp; Private Brief
                </div>
                <p className="bg-[#FAF6EF] border border-[#E7E0D5] rounded-[13px] p-4 text-[13px] text-[#14110F] whitespace-pre-wrap leading-relaxed">
                  {invite.message}
                </p>
              </div>
            </div>

            <aside className="bg-[#FFFDF7] border-[1.5px] border-[#14110F] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#8C6A0A]">
                    Offered Compensation
                  </div>
                  <div className="text-[22px] font-black text-[#14110F]">
                    {formatPaiseToInr(invite.totalAmountPaise)}
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-bold">
                  Escrow Ready
                </span>
              </div>

              {invite.status === 'ACCEPTED' ? (
                <Link
                  href={`/projects/${encodeURIComponent(invite.projectId)}`}
                  className="inline-flex items-center justify-center w-full min-h-[42px] px-5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[13px] font-extrabold text-[#14110F]"
                >
                  Open Project Workspace →
                </Link>
              ) : isPending && isInvitee ? (
                <div className="flex flex-col gap-2">
                  <AuthButton
                    type="button"
                    variant="primary"
                    fullWidth
                    onClick={() => setActiveDialog('DLG-53')}
                  >
                    Accept &amp; Start Project →
                  </AuthButton>
                  <AuthButton
                    type="button"
                    variant="outline"
                    fullWidth
                    onClick={() => setActiveDialog('DLG-54')}
                  >
                    Decline
                  </AuthButton>
                </div>
              ) : isPending && isInviter ? (
                <AuthButton
                  type="button"
                  variant="outline"
                  fullWidth
                  onClick={() => setActiveDialog('DLG-55')}
                >
                  <span className="text-[#D8483C]">Cancel Pending Invite</span>
                </AuthButton>
              ) : (
                <div className="text-[12.5px] font-bold text-[#6F675E]">
                  Status: {invite.status}
                </div>
              )}
            </aside>
          </div>
        ) : null}
      </ModuleStateView>

      <ActionConfirmationModal
        isOpen={activeDialog !== null}
        dialogId={activeDialog ?? 'DLG-53'}
        recipientName={invite?.inviteeName}
        amountLabel={invite ? formatPaiseToInr(invite.totalAmountPaise) : undefined}
        busy={mutating}
        onClose={() => setActiveDialog(null)}
        onConfirm={(reason) => void handleConfirm(reason)}
      />
    </div>
  );
}
