'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '../../../../providers/auth-provider';
import {
  applicationsInvitesService,
  mapInvitationToViewModel,
} from '../../../../lib/applications-invites-service';
import type { InvitationViewModel } from '../../../../types/applications-invites';
import { ModuleHSubnav } from '../../../../components/applications-invites/ModuleHSubnav';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { InviteCard } from '../../../../components/applications-invites/InviteCard';
import { ActionConfirmationModal } from '../../../../components/applications-invites/ActionConfirmationModal';

type OutboxFilter = 'ALL' | 'PENDING' | 'ACCEPTED' | 'CLOSED';

export default function SentInvitesOutboxPage() {
  const { accessToken } = useAuth();

  const [invites, setInvites] = useState<InvitationViewModel[]>([]);
  const [filter, setFilter] = useState<OutboxFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<InvitationViewModel | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadData = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await applicationsInvitesService.listSentInvitations({ limit: 50 }, accessToken);
      setInvites(res.items.map((item) => mapInvitationToViewModel(item)));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load sent invitations.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const counts = useMemo(
    () => ({
      ALL: invites.length,
      PENDING: invites.filter((i) => i.status === 'PENDING' && !i.expiryState.isExpired).length,
      ACCEPTED: invites.filter((i) => i.status === 'ACCEPTED').length,
      CLOSED: invites.filter(
        (i) =>
          i.status === 'DECLINED' ||
          i.status === 'WITHDRAWN' ||
          i.status === 'EXPIRED' ||
          (i.status === 'PENDING' && i.expiryState.isExpired),
      ).length,
    }),
    [invites],
  );

  const visibleInvites = useMemo(() => {
    if (filter === 'ALL') return invites;
    if (filter === 'PENDING') {
      return invites.filter((i) => i.status === 'PENDING' && !i.expiryState.isExpired);
    }
    if (filter === 'ACCEPTED') {
      return invites.filter((i) => i.status === 'ACCEPTED');
    }
    return invites.filter(
      (i) =>
        i.status === 'DECLINED' ||
        i.status === 'WITHDRAWN' ||
        i.status === 'EXPIRED' ||
        (i.status === 'PENDING' && i.expiryState.isExpired),
    );
  }, [filter, invites]);

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !accessToken || cancelling) return;
    setCancelling(true);
    try {
      await applicationsInvitesService.cancelInvitation(cancelTarget.id, accessToken);
      setInvites((prev) =>
        prev.map((inv) =>
          inv.id === cancelTarget.id
            ? { ...inv, status: 'WITHDRAWN', raw: { ...inv.raw, status: 'WITHDRAWN' } }
            : inv,
        ),
      );
      setCancelTarget(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel invitation.');
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="space-y-5">
      <ModuleHSubnav />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[25px] sm:text-[28px] font-black tracking-[-0.025em] text-[#14110F]">
            Sent Invites Outbox
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-0.5">
            Track pending direct headhunting offers, accepted collaborations, and expiry timers.
          </p>
        </div>

        <Link
          href="/invites/new"
          className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12.5px] font-extrabold text-[#14110F]"
        >
          + Send Private Invite
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'ALL', label: `All (${counts.ALL})` },
            { id: 'PENDING', label: `Pending (${counts.PENDING})` },
            { id: 'ACCEPTED', label: `Accepted (${counts.ACCEPTED})` },
            { id: 'CLOSED', label: `Closed (${counts.CLOSED})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3.5 py-1.5 rounded-full text-[11.5px] font-bold transition-colors ${
              filter === tab.id
                ? 'bg-[#14110F] text-white'
                : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={invites.length === 0}
        emptyTitle="No invitations sent yet"
        emptyDescription="Send private collaboration or hiring offers directly to verified creators."
        emptyAction={
          <Link
            href="/invites/new"
            className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] text-[13px] font-extrabold text-[#14110F]"
          >
            + Send Direct Invite
          </Link>
        }
        skeletonVariant="grid"
        onRetry={() => void loadData()}
      >
        {visibleInvites.length === 0 ? (
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-8 text-center text-[13px] text-[#6F675E]">
            No invitations match this filter right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {visibleInvites.map((invite) => (
              <InviteCard
                key={invite.id}
                invite={invite}
                variant="outbox"
                cancelling={cancelling && cancelTarget?.id === invite.id}
                onCancel={(item) => setCancelTarget(item)}
              />
            ))}
          </div>
        )}
      </ModuleStateView>

      <ActionConfirmationModal
        isOpen={cancelTarget !== null}
        dialogId="DLG-55"
        recipientName={cancelTarget?.inviteeName}
        busy={cancelling}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </div>
  );
}
