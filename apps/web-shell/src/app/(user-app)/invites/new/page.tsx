'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock } from 'lucide-react';
import type { ModuleDProfileCard, ProjectResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { profileService } from '../../../../lib/profile-service';
import {
  applicationsInvitesService,
  mapInvitationToViewModel,
} from '../../../../lib/applications-invites-service';
import {
  INVITE_EXPIRY_DEFAULT_DAYS,
  INVITE_EXPIRY_MAX_DAYS,
  INVITE_EXPIRY_MIN_DAYS,
  INVITE_MESSAGE_MAX_CHARS,
  canUseInviteMode,
  formatPaiseToInr,
  rupeesToPaise,
  validateInviteInput,
} from '../../../../lib/applications-invites-utils';
import type {
  DialogId,
  InviteMode,
  InvitationViewModel,
} from '../../../../types/applications-invites';
import { ModuleHSubnav } from '../../../../components/applications-invites/ModuleHSubnav';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { InviteCard } from '../../../../components/applications-invites/InviteCard';
import { ActionConfirmationModal } from '../../../../components/applications-invites/ActionConfirmationModal';
import { AuthButton } from '../../../../components/auth/AuthButton';

export default function SendDirectInvitePage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, accessToken } = useAuth();

  const prefilledCreatorId = searchParams.get('creatorId') || '';
  const prefilledProjectId = searchParams.get('projectId') || '';
  const shortlistId = searchParams.get('shortlistId') || undefined;

  const roles = user?.roles ?? [];
  const allowPaidHire = canUseInviteMode(roles, 'PAID_HIRE');
  const allowPeerCollab = canUseInviteMode(roles, 'PEER_COLLAB');

  const [mode, setMode] = useState<InviteMode>(allowPaidHire ? 'PAID_HIRE' : 'PEER_COLLAB');
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [creators, setCreators] = useState<ModuleDProfileCard[]>([]);
  const [recentSent, setRecentSent] = useState<InvitationViewModel[]>([]);
  const [isSenderVerified, setIsSenderVerified] = useState(false);

  const [selectedProjectId, setSelectedProjectId] = useState(prefilledProjectId);
  const [selectedCreatorId, setSelectedCreatorId] = useState(prefilledCreatorId);
  const [message, setMessage] = useState('');
  const [expiresInDays, setExpiresInDays] = useState(INVITE_EXPIRY_DEFAULT_DAYS);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState<DialogId | null>(null);
  const [limitDetail, setLimitDetail] = useState<string | null>(null);
  const [dispatchedInvite, setDispatchedInvite] = useState<InvitationViewModel | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [ownedProjects, discoverRes, sentRes, verificationRes, profilesRes] = await Promise.all(
        [
          applicationsInvitesService
            .listProjects('client', accessToken)
            .catch(() => [] as ProjectResponse[]),
          applicationsInvitesService.listDiscoverCreators(accessToken).catch(() => null),
          applicationsInvitesService
            .listSentInvitations({ limit: 4 }, accessToken)
            .catch(() => null),
          profileService.getVerificationStatus(accessToken).catch(() => null),
          profileService.getMeProfiles(accessToken).catch(() => null),
        ],
      );

      setProjects(ownedProjects);
      setCreators(discoverRes?.items || []);
      setRecentSent((sentRes?.items || []).map((inv) => mapInvitationToViewModel(inv)));

      const verified = Boolean(
        verificationRes?.isVerified ||
        verificationRes?.state === 'APPROVED' ||
        profilesRes?.creator?.isVerified ||
        profilesRes?.brand?.isVerified,
      );
      setIsSenderVerified(verified);

      setSelectedProjectId((prev) => prev || ownedProjects[0]?.id || '');
      setSelectedCreatorId((prev) => prev || discoverRes?.items?.[0]?.userId || '');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load invitation workspace right now.',
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId],
  );
  const selectedCreator = useMemo(
    () =>
      creators.find((c) => c.userId === selectedCreatorId || c.id === selectedCreatorId) || null,
    [creators, selectedCreatorId],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || submitting) return;

    if (mode === 'PAID_HIRE' && !isSenderVerified) {
      setActiveDialog('DLG-21');
      return;
    }

    if (!selectedProject) {
      setFormError('Select or create an active campaign project before sending a direct invite.');
      return;
    }
    if (!selectedCreatorId.trim()) {
      setFormError('Select a verified creator to invite.');
      return;
    }

    const validation = validateInviteInput({ message, expiresInDays });
    if (!validation.valid) {
      setFormError(validation.errors[0] || 'Please review your invite details.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const created = await applicationsInvitesService.createInvitation(
        {
          projectId: selectedProject.id,
          creatorId: selectedCreatorId.trim(),
          ...(shortlistId ? { shortlistId } : {}),
          message: message.trim(),
          expiresInDays,
        },
        accessToken,
      );
      const vm = mapInvitationToViewModel(created);
      setDispatchedInvite(vm);
      setRecentSent((prev) => [vm, ...prev]);
      setMessage('');
      setActiveDialog('DLG-52');
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status;
      if (status === 429) {
        setLimitDetail(err instanceof Error ? err.message : null);
        setActiveDialog('DLG-36');
        return;
      }
      setFormError(err instanceof Error ? err.message : 'Unable to send private invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <ModuleHSubnav />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[25px] sm:text-[28px] font-black tracking-[-0.025em] text-[#14110F]">
            Send Private Invitation
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-0.5">
            Headhunt talent privately with fixed project terms and 7-day auto-expiry.
          </p>
        </div>

        <Link
          href="/invites/sent"
          className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#14110F] text-[12px] font-extrabold text-[#14110F] hover:bg-[#FAF6EF]"
        >
          View Outbox ({recentSent.length}) →
        </Link>
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        skeletonVariant="split"
        onRetry={() => void loadData()}
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
          {/* LEFT: INVITATION DISPATCH FORM */}
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4"
          >
            <div className="grid grid-cols-2 gap-1.5 bg-[#F2ECE1] p-1 rounded-full">
              <button
                type="button"
                disabled={!allowPaidHire}
                onClick={() => setMode('PAID_HIRE')}
                className={`py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
                  mode === 'PAID_HIRE'
                    ? 'bg-[#14110F] text-white'
                    : 'text-[#6F675E] hover:text-[#14110F]'
                } disabled:opacity-45`}
              >
                Paid Hire
              </button>
              <button
                type="button"
                disabled={!allowPeerCollab}
                onClick={() => setMode('PEER_COLLAB')}
                className={`py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
                  mode === 'PEER_COLLAB'
                    ? 'bg-[#14110F] text-white'
                    : 'text-[#6F675E] hover:text-[#14110F]'
                } disabled:opacity-45`}
              >
                Peer Collab
              </button>
            </div>

            {formError ? (
              <div
                role="alert"
                className="rounded-[13px] border border-[#F6C4C0] bg-[#FDECEB] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#D8483C]"
              >
                {formError}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="h04-creator-select"
                className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Target Creator *
              </label>
              {creators.length > 0 ? (
                <select
                  id="h04-creator-select"
                  value={selectedCreatorId}
                  onChange={(e) => setSelectedCreatorId(e.target.value)}
                  className="w-full h-[42px] bg-white border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] rounded-[13px] px-3.5 text-[13px] font-bold text-[#14110F]"
                >
                  {creators.map((c) => (
                    <option key={c.userId} value={c.userId}>
                      {c.name} · {c.category} {c.city ? `(${c.city})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="h04-creator-select"
                  type="text"
                  value={selectedCreatorId}
                  onChange={(e) => setSelectedCreatorId(e.target.value)}
                  placeholder="Enter target creator user UUID"
                  className="w-full h-[42px] bg-white border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] rounded-[13px] px-3.5 text-[13px] font-bold text-[#14110F]"
                />
              )}
              {selectedCreator ? (
                <div className="mt-2 bg-[#FAF6EF] border border-[#E7E0D5] rounded-[13px] px-3 py-2 flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-extrabold text-[#14110F] flex items-center gap-1">
                    {selectedCreator.name}
                    {selectedCreator.isVerified ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#2E9E6B]" aria-hidden="true" />
                    ) : null}
                  </span>
                  <span className="text-[#6F675E]">{selectedCreator.rateRange}</span>
                </div>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="h04-project-select"
                className="block text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F] mb-1.5"
              >
                Campaign Project *
              </label>
              {projects.length === 0 ? (
                <div className="rounded-[13px] border border-[#FFE486] bg-[#FFFDF7] p-3.5 text-[12.5px] text-[#6F675E] space-y-2">
                  <p>
                    Direct invitations attach to an active client project (`projectId`). Publish a
                    brief and initialize a project workspace before dispatching an invitation.
                  </p>
                  <Link
                    href="/brand/briefs/new"
                    className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#FFD64A] text-[12px] font-extrabold text-[#14110F]"
                  >
                    + Create Campaign Brief
                  </Link>
                </div>
              ) : (
                <>
                  <select
                    id="h04-project-select"
                    value={selectedProjectId}
                    onChange={(e) => setSelectedProjectId(e.target.value)}
                    className="w-full h-[42px] bg-white border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] rounded-[13px] px-3.5 text-[13px] font-bold text-[#14110F]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({formatPaiseToInr(rupeesToPaise(p.totalAmount))})
                      </option>
                    ))}
                  </select>
                  {selectedProject ? (
                    <div className="mt-1.5 text-[12px] text-[#6F675E]">
                      Offered Budget:{' '}
                      <strong className="text-[#14110F]">
                        {formatPaiseToInr(rupeesToPaise(selectedProject.totalAmount))}
                      </strong>
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <label
                  htmlFor="h04-message"
                  className="text-[10.5px] font-extrabold uppercase tracking-[0.08em] text-[#A39A8F]"
                >
                  Private Brief Message *
                </label>
                <span className="font-mono text-[11px] font-semibold text-[#A39A8F]">
                  {message.trim().length} / {INVITE_MESSAGE_MAX_CHARS}
                </span>
              </div>
              <textarea
                id="h04-message"
                rows={4}
                maxLength={INVITE_MESSAGE_MAX_CHARS}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe the deliverables, shooting dates, usage rights, and next steps…"
                className="w-full bg-white border-[1.5px] border-[#E7E0D5] focus:border-[#14110F] rounded-[13px] p-3.5 text-[13px] text-[#14110F] leading-relaxed focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[12px] font-bold text-[#6F675E]">
                <label htmlFor="h04-expiry-days">Expires after (days):</label>
                <input
                  id="h04-expiry-days"
                  type="number"
                  min={INVITE_EXPIRY_MIN_DAYS}
                  max={INVITE_EXPIRY_MAX_DAYS}
                  value={expiresInDays}
                  onChange={(e) =>
                    setExpiresInDays(
                      Math.min(
                        INVITE_EXPIRY_MAX_DAYS,
                        Math.max(INVITE_EXPIRY_MIN_DAYS, Number(e.target.value) || 7),
                      ),
                    )
                  }
                  className="w-16 h-9 rounded-[10px] border border-[#E7E0D5] px-2.5 text-center font-mono font-bold text-[#14110F]"
                />
              </div>
            </div>

            <div className="bg-[#FFF5DD] border border-[#FFE486] rounded-[11px] px-3 py-2 flex items-center gap-2 text-[11.5px] font-bold text-[#8C6A0A]">
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Invites auto-expire after {expiresInDays} days if unaccepted.</span>
            </div>

            <AuthButton
              type="submit"
              variant="primary"
              fullWidth
              loading={submitting}
              disabled={!selectedProject}
            >
              Send Private Invitation →
            </AuthButton>
          </form>

          {/* RIGHT: SENT OUTBOX SNAPSHOT */}
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 sm:p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[17px] font-black text-[#14110F]">Sent Invites Outbox</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-[#14110F] text-white text-[11px] font-bold">
                Sent ({recentSent.length})
              </span>
            </div>

            {recentSent.length === 0 ? (
              <div className="rounded-[14px] border border-dashed border-[#E7E0D5] bg-[#FAF6EF] p-6 text-center text-[13px] text-[#6F675E]">
                No invitations sent yet. Dispatched invites will show live acceptance status and
                expiry countdowns here.
              </div>
            ) : (
              <div className="space-y-3">
                {recentSent.slice(0, 3).map((inv) => (
                  <InviteCard key={inv.id} invite={inv} variant="outbox" />
                ))}
              </div>
            )}
          </div>
        </div>
      </ModuleStateView>

      <ActionConfirmationModal
        isOpen={activeDialog !== null}
        dialogId={activeDialog ?? 'DLG-52'}
        recipientName={dispatchedInvite?.inviteeName || selectedCreator?.name}
        amountLabel={
          dispatchedInvite ? formatPaiseToInr(dispatchedInvite.totalAmountPaise) : undefined
        }
        detailText={limitDetail ?? undefined}
        onClose={() => setActiveDialog(null)}
        onConfirm={() => {
          const dlg = activeDialog;
          setActiveDialog(null);
          if (dlg === 'DLG-52') {
            router.push('/invites/sent');
          } else if (dlg === 'DLG-21') {
            router.push('/profile/verification');
          } else if (dlg === 'DLG-36') {
            router.push('/membership');
          }
        }}
      />
    </div>
  );
}
