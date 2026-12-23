'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../providers/auth-provider';
import {
  applicationsInvitesService,
  mapInvitationToViewModel,
} from '../../../lib/applications-invites-service';
import { formatPaiseToInr } from '../../../lib/applications-invites-utils';
import type {
  DeclineReason,
  DialogId,
  InvitationViewModel,
} from '../../../types/applications-invites';
import { ModuleHSubnav } from '../../../components/applications-invites/ModuleHSubnav';
import { ModuleStateView } from '../../../components/applications-invites/ModuleStateView';
import { InviteCard } from '../../../components/applications-invites/InviteCard';
import { ActionConfirmationModal } from '../../../components/applications-invites/ActionConfirmationModal';
import { AuthButton } from '../../../components/auth/AuthButton';

export default function InvitesInboxPage() {
  const router = useRouter();
  const { accessToken } = useAuth();

  const [invites, setInvites] = useState<InvitationViewModel[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState<Extract<DialogId, 'DLG-53' | 'DLG-54'> | null>(
    null,
  );
  const [mutating, setMutating] = useState(false);

  const loadData = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await applicationsInvitesService.listReceivedInvitations(
        { limit: 50 },
        accessToken,
      );
      const mapped = res.items.map((inv) => mapInvitationToViewModel(inv));
      setInvites(mapped);
      setSelectedId((prev) => prev || mapped[0]?.id || null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load your invitations.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedInvite = useMemo(
    () => invites.find((i) => i.id === selectedId) || invites[0] || null,
    [invites, selectedId],
  );

  const handleConfirmAction = async (reason?: DeclineReason | null) => {
    if (!selectedInvite || !accessToken || !activeDialog || mutating) return;
    setMutating(true);
    try {
      if (activeDialog === 'DLG-53') {
        await applicationsInvitesService.acceptInvitation(selectedInvite.id, accessToken);
        setInvites((prev) =>
          prev.map((inv) =>
            inv.id === selectedInvite.id
              ? { ...inv, status: 'ACCEPTED', raw: { ...inv.raw, status: 'ACCEPTED' } }
              : inv,
          ),
        );
        setActiveDialog(null);
        router.push(`/projects/${encodeURIComponent(selectedInvite.projectId)}`);
        return;
      }

      await applicationsInvitesService.declineInvitation(selectedInvite.id, reason, accessToken);
      setInvites((prev) =>
        prev.map((inv) =>
          inv.id === selectedInvite.id
            ? {
                ...inv,
                status: 'DECLINED',
                declineReason: reason ?? null,
                raw: { ...inv.raw, status: 'DECLINED' },
              }
            : inv,
        ),
      );
      setActiveDialog(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to respond to invitation.');
      setActiveDialog(null);
    } finally {
      setMutating(false);
    }
  };

  const canRespond =
    selectedInvite !== null &&
    selectedInvite.status === 'PENDING' &&
    !selectedInvite.expiryState.isExpired;

  return (
    <div className="space-y-5">
      <ModuleHSubnav />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[25px] sm:text-[28px] font-black tracking-[-0.025em] text-[#14110F]">
            Direct Invites Inbox
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-0.5">
            Review private briefs, escrow-ready compensation, and 7-day response deadlines.
          </p>
        </div>

        <span className="px-3 py-1 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[11.5px] font-bold">
          {invites.filter((i) => i.status === 'PENDING' && !i.expiryState.isExpired).length}{' '}
          awaiting reply
        </span>
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={invites.length === 0}
        emptyTitle="No direct invitations yet"
        emptyDescription="When brands or fellow creators invite you to collaborate privately, their briefs will appear here."
        emptyAction={
          <Link
            href="/assignments"
            className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] text-[13px] font-extrabold text-[#14110F]"
          >
            Browse Open Briefs
          </Link>
        }
        skeletonVariant="split"
        onRetry={() => void loadData()}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(320px,1fr)_1.3fr] gap-5 items-start">
          {/* LEFT: RECEIVED INVITES LIST */}
          <div className="space-y-3.5">
            {invites.map((invite) => (
              <InviteCard
                key={invite.id}
                invite={invite}
                variant="inbox"
                selected={selectedInvite?.id === invite.id}
                onSelect={(item) => setSelectedId(item.id)}
              />
            ))}
          </div>

          {/* RIGHT: PRIVATE BRIEF DETAIL PANE (H06 PREVIEW) */}
          {selectedInvite ? (
            <aside className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[19px] font-black text-[#14110F] leading-snug">
                    {selectedInvite.projectTitle}
                  </h2>
                  <p className="text-[12.5px] text-[#6F675E] mt-0.5">
                    From {selectedInvite.inviterName}
                  </p>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF4E5] text-[#B25E00] text-[11px] font-bold shrink-0">
                  {selectedInvite.status === 'PENDING'
                    ? selectedInvite.expiryState.label
                    : selectedInvite.status}
                </span>
              </div>

              <div className="bg-[#FFFDF7] border-[1.5px] border-[#FFE486] rounded-[14px] px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#8C6A0A]">
                    Offered Compensation
                  </div>
                  <div className="text-[20px] font-black text-[#14110F]">
                    {formatPaiseToInr(selectedInvite.totalAmountPaise)}
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-bold">
                  Escrow Ready
                </span>
              </div>

              <div>
                <div className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5">
                  Scope of Work &amp; Private Brief
                </div>
                <p className="bg-[#FAF6EF] border border-[#E7E0D5] rounded-[13px] p-3.5 text-[12.5px] text-[#6F675E] whitespace-pre-wrap leading-relaxed">
                  {selectedInvite.message}
                </p>
              </div>

              {selectedInvite.status === 'ACCEPTED' ? (
                <Link
                  href={`/projects/${encodeURIComponent(selectedInvite.projectId)}`}
                  className="inline-flex items-center justify-center w-full min-h-[40px] px-5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[13px] font-extrabold text-[#14110F]"
                >
                  Open Project Workspace →
                </Link>
              ) : canRespond ? (
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <AuthButton
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveDialog('DLG-54')}
                  >
                    Decline
                  </AuthButton>
                  <AuthButton
                    type="button"
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    onClick={() => setActiveDialog('DLG-53')}
                  >
                    Accept &amp; Start Project →
                  </AuthButton>
                </div>
              ) : null}

              <div className="pt-1 text-right">
                <Link
                  href={`/invites/${encodeURIComponent(selectedInvite.id)}`}
                  className="text-[12px] font-extrabold text-[#14110F] hover:underline"
                >
                  Open Dedicated Invite View →
                </Link>
              </div>
            </aside>
          ) : null}
        </div>
      </ModuleStateView>

      <ActionConfirmationModal
        isOpen={activeDialog !== null}
        dialogId={activeDialog ?? 'DLG-53'}
        amountLabel={selectedInvite ? formatPaiseToInr(selectedInvite.totalAmountPaise) : undefined}
        busy={mutating}
        onClose={() => setActiveDialog(null)}
        onConfirm={(reason) => void handleConfirmAction(reason)}
      />
    </div>
  );
}
