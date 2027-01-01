'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Ban, BellOff, CheckCircle2, Flag } from 'lucide-react';
import type {
  DirectConversationResponse,
  MessageAttachmentResponse,
  MessageResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import {
  categorizeMediaType,
  getPeerDisplayName,
  getPeerParticipant,
  getPeerParticipantId,
  messagingWorkflowService,
} from '../../../../../lib/messaging-workflow-service';
import { computeMuteUntilIso } from '../../../../../lib/messaging-utils';
import { sanitizeRemoteImageUrl } from '../../../../../lib/responsive-utils';
import type { MessagingDialogId, MuteDuration } from '../../../../../types/messaging';
import { ModuleStateView } from '../../../../../components/applications-invites/ModuleStateView';
import { MessagingActionModal } from '../../../../../components/messaging/MessagingActionModal';
import { AuthButton } from '../../../../../components/auth/AuthButton';

const MUTED_THREADS_STORE = 'muted_threads';

function readMutedUntil(conversationId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MUTED_THREADS_STORE);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    const val = map[conversationId];
    if (!val) return null;
    return new Date(val).getTime() > Date.now() ? val : null;
  } catch {
    return null;
  }
}

function writeMutedUntil(conversationId: string, untilIso: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(MUTED_THREADS_STORE);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    if (untilIso) {
      map[conversationId] = untilIso;
    } else {
      delete map[conversationId];
    }
    window.localStorage.setItem(MUTED_THREADS_STORE, JSON.stringify(map));
  } catch {
    // Ignore storage write failure
  }
}

const TILE_PASTELS = [
  'bg-[#B6E09B]',
  'bg-[#A6CCF7]',
  'bg-[#FFC9A3]',
  'bg-[#FFB6C8]',
  'bg-[#FFD64A]',
  'bg-[#C9B6F7]',
];

export default function ConversationSettingsPage() {
  const params = useParams<{ conversationId: string }>();
  const router = useRouter();
  const { user, accessToken } = useAuth();
  const conversationId = params?.conversationId ? decodeURIComponent(params.conversationId) : '';

  const [conversation, setConversation] = useState<DirectConversationResponse | null>(null);
  const [messages, setMessages] = useState<MessageResponse[]>([]);
  const [isBlocked, setIsBlocked] = useState(false);
  const [mutedUntil, setMutedUntil] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [activeDialog, setActiveDialog] = useState<Extract<
    MessagingDialogId,
    'DLG-64' | 'DLG-29' | 'DLG-95'
  > | null>(null);
  const [mutating, setMutating] = useState(false);

  const loadData = useCallback(async () => {
    if (!accessToken || !conversationId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [conv, msgRes] = await Promise.all([
        messagingWorkflowService.getConversation(conversationId, accessToken),
        messagingWorkflowService.listMessages(
          conversationId,
          { limit: 60, direction: 'prev' },
          accessToken,
        ),
      ]);

      setConversation(conv);
      setMessages(msgRes.items);
      setMutedUntil(readMutedUntil(conversationId));

      const peerId = getPeerParticipantId(conv, user?.id);
      if (peerId) {
        const blk = await messagingWorkflowService
          .checkBlockStatus(peerId, accessToken)
          .catch(() => ({ isBlocked: false }));
        setIsBlocked(blk.isBlocked);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load conversation settings.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, conversationId, user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const peer = conversation ? getPeerParticipant(conversation, user?.id) : null;
  const peerId = conversation ? getPeerParticipantId(conversation, user?.id) : null;
  const peerName = conversation ? getPeerDisplayName(conversation, user?.id) : 'Participant';
  const isBrandPeer = peer?.profile?.role?.toUpperCase() === 'BRAND';

  const attachments = useMemo(() => {
    const byId = new Map<string, MessageAttachmentResponse>();
    for (const msg of messages) {
      if (msg.status === 'DELETED' || msg.deletedAt) continue;
      for (const att of msg.attachments || []) {
        if (!byId.has(att.id)) {
          byId.set(att.id, att);
        }
      }
    }
    return Array.from(byId.values());
  }, [messages]);

  const handleToggleMute = () => {
    if (mutedUntil) {
      writeMutedUntil(conversationId, null);
      setMutedUntil(null);
      setNoticeMsg('Notifications unmuted for this thread.');
    } else {
      setActiveDialog('DLG-64');
    }
  };

  const handleMuteConfirm = (duration: MuteDuration) => {
    const until = computeMuteUntilIso(duration);
    writeMutedUntil(conversationId, until);
    setMutedUntil(until);
    setNoticeMsg('Notifications muted for this device.');
    setActiveDialog(null);
  };

  const handleBlockConfirm = async () => {
    if (!peerId || !accessToken || mutating) return;
    setMutating(true);
    try {
      await messagingWorkflowService.blockUser(
        peerId,
        'Blocked from conversation settings',
        accessToken,
      );
      setIsBlocked(true);
      setNoticeMsg(`${peerName} has been blocked.`);
      setActiveDialog(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to block user.');
      setActiveDialog(null);
    } finally {
      setMutating(false);
    }
  };

  const handleUnblock = async () => {
    if (!peerId || !accessToken || mutating) return;
    setMutating(true);
    try {
      await messagingWorkflowService.unblockUser(peerId, accessToken);
      setIsBlocked(false);
      setNoticeMsg(`${peerName} has been unblocked.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to unblock user.');
    } finally {
      setMutating(false);
    }
  };

  const handleReportConfirm = async (payload: {
    reason: string;
    details: string;
    alsoBlock: boolean;
  }) => {
    if (!peerId || !accessToken || mutating) return;
    setMutating(true);
    try {
      const category =
        payload.reason === 'Harassment'
          ? 'HARASSMENT'
          : payload.reason === 'Fake brief' || payload.reason === 'Off-platform payment'
            ? 'SCAM'
            : 'SPAM';
      await messagingWorkflowService.submitReport(
        {
          targetType: 'USER',
          targetId: peerId,
          category,
          details: `${payload.reason}${payload.details ? `: ${payload.details}` : ''}`,
          conversationId,
          blockUser: payload.alsoBlock,
        },
        accessToken,
      );
      if (payload.alsoBlock) {
        setIsBlocked(true);
      }
      setNoticeMsg('Safety report submitted for moderator review.');
      setActiveDialog(null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit report.');
      setActiveDialog(null);
    } finally {
      setMutating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/messages/${encodeURIComponent(conversationId)}`}
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Chat Thread</span>
        </Link>
      </div>

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#B6E09B] bg-[#E7F6EE] px-4 py-2.5 text-[12.5px] font-bold text-[#2E9E6B]"
        >
          {noticeMsg}
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!conversation}
        emptyTitle="Conversation Not Found"
        emptyDescription="This conversation could not be loaded."
        skeletonVariant="grid"
        onRetry={() => void loadData()}
      >
        {conversation ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {/* Profile Summary Card */}
            <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col items-center text-center">
              {sanitizeRemoteImageUrl(peer?.profile?.avatarUrl) ? (
                <img
                  src={sanitizeRemoteImageUrl(peer?.profile?.avatarUrl)!}
                  alt={peerName}
                  className="w-16 h-16 rounded-[18px] object-cover border border-[#E7E0D5] mb-3 bg-white"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="w-16 h-16 rounded-[18px] bg-[#14110F] text-white grid place-items-center text-[24px] font-black mb-3"
                >
                  {peerName.trim().slice(0, 1).toUpperCase() || 'C'}
                </span>
              )}

              <h1 className="text-[18px] font-black text-[#14110F] inline-flex items-center gap-1.5">
                <span>{peerName}</span>
                {peer?.profile?.isVerified ? (
                  <CheckCircle2 className="w-4 h-4 text-[#2E9E6B]" aria-hidden="true" />
                ) : null}
              </h1>
              <p className="text-[12.5px] text-[#6F675E] mt-0.5">
                {peer?.profile?.role || 'CreatorPeep Member'}
                {peer?.profile?.location ? ` · ${peer.profile.location}` : ''}
              </p>

              <div className="flex flex-wrap justify-center gap-1.5 mt-3">
                {peer?.profile?.isVerified ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-bold">
                    Verified Account
                  </span>
                ) : null}
                {conversation.assignmentId ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#F2ECE1] text-[#6F675E] text-[11px] font-bold">
                    1 Brief Linked
                  </span>
                ) : null}
              </div>

              <div className="mt-auto pt-5 w-full">
                {peerId ? (
                  <Link
                    href={
                      isBrandPeer
                        ? `/brand/${encodeURIComponent(peerId)}`
                        : `/profile/${encodeURIComponent(peerId)}`
                    }
                    className="inline-flex items-center justify-center w-full h-9 px-4 rounded-full bg-white border-[1.5px] border-[#14110F] text-[12px] font-extrabold text-[#14110F] hover:bg-[#FAF6EF]"
                  >
                    View Full Profile →
                  </Link>
                ) : null}
              </div>
            </section>

            {/* Shared S3 Media Preview Card */}
            <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-[15px] font-black text-[#14110F]">Shared Media &amp; Files</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#F2ECE1] text-[#6F675E] text-[11px] font-bold">
                  {attachments.length} items
                </span>
              </div>

              {attachments.length === 0 ? (
                <div className="rounded-[14px] border border-dashed border-[#E7E0D5] bg-[#FAF6EF] p-6 text-center text-[12px] text-[#A39A8F]">
                  No media files exchanged yet.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {attachments.slice(0, 5).map((att, idx) => {
                    const cat = categorizeMediaType(att.mimeType, att.fileName);
                    const isAudio = (att.mimeType || '').toLowerCase().startsWith('audio/');
                    const badge = cat === 'pdf' ? 'PDF' : isAudio ? 'AUD' : 'IMG';
                    return (
                      <Link
                        key={att.id}
                        href={`/messages/${encodeURIComponent(conversationId)}/media`}
                        className={`aspect-square rounded-[10px] border-[1.5px] border-[#14110F] grid place-items-center text-[11px] font-black text-[#14110F] ${TILE_PASTELS[idx % TILE_PASTELS.length]}`}
                      >
                        {badge}
                      </Link>
                    );
                  })}
                  {attachments.length > 5 ? (
                    <Link
                      href={`/messages/${encodeURIComponent(conversationId)}/media`}
                      className="aspect-square rounded-[10px] border-[1.5px] border-[#14110F] bg-[#C9B6F7] grid place-items-center text-[11px] font-black text-[#14110F]"
                    >
                      +{attachments.length - 5}
                    </Link>
                  ) : null}
                </div>
              )}

              <div className="mt-auto pt-5">
                <Link
                  href={`/messages/${encodeURIComponent(conversationId)}/media`}
                  className="inline-flex items-center justify-center w-full h-9 px-4 rounded-full bg-[#F2ECE1] border border-[#E7E0D5] text-[12px] font-extrabold text-[#14110F] hover:border-[#14110F]"
                >
                  Open Full Media Archive
                </Link>
              </div>
            </section>

            {/* Controls & Safety Card */}
            <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-6 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col">
              <h2 className="text-[15px] font-black text-[#14110F] mb-3">
                Thread Controls &amp; Safety
              </h2>

              <div className="flex items-center justify-between py-3 border-b border-[#EFE9DF]">
                <div>
                  <div className="text-[13px] font-extrabold text-[#14110F]">
                    Mute Notifications
                  </div>
                  <div className="text-[11px] text-[#A39A8F]">
                    {mutedUntil ? 'Muted on this device' : 'Silence push & sound alerts'}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(mutedUntil)}
                  aria-label="Mute Notifications"
                  onClick={handleToggleMute}
                  className={`w-11 h-6 rounded-full relative transition-colors ${
                    mutedUntil ? 'bg-[#14110F]' : 'bg-[#E7E0D5]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${
                      mutedUntil ? 'right-0.5' : 'left-0.5'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-2.5 mt-4">
                <AuthButton
                  type="button"
                  variant="outline"
                  size="sm"
                  fullWidth
                  className="!justify-start !border-[#F2BCB8] !bg-[#FDECEB] !text-[#D8483C]"
                  onClick={() => setActiveDialog('DLG-95')}
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Report This Conversation</span>
                </AuthButton>

                {isBlocked ? (
                  <AuthButton
                    type="button"
                    variant="outline"
                    size="sm"
                    fullWidth
                    loading={mutating}
                    onClick={() => void handleUnblock()}
                  >
                    <BellOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Unblock {peerName}</span>
                  </AuthButton>
                ) : (
                  <AuthButton
                    type="button"
                    variant="outline"
                    size="sm"
                    fullWidth
                    className="!justify-start !border-[#F2BCB8] !bg-[#FDECEB] !text-[#D8483C]"
                    onClick={() => setActiveDialog('DLG-29')}
                  >
                    <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Block {peerName}</span>
                  </AuthButton>
                )}
              </div>

              <p className="mt-auto pt-4 text-[11px] text-[#A39A8F] font-semibold">
                Protected under CreatorPeep SafeChat moderation policy.
              </p>
            </section>
          </div>
        ) : null}
      </ModuleStateView>

      <MessagingActionModal
        isOpen={activeDialog !== null}
        dialogId={activeDialog ?? 'DLG-64'}
        peerName={peerName}
        busy={mutating}
        onClose={() => setActiveDialog(null)}
        onMuteConversation={handleMuteConfirm}
        onBlockUser={handleBlockConfirm}
        onReportConversation={handleReportConfirm}
        onSecondaryRoute={(href) => router.push(href)}
      />
    </div>
  );
}
