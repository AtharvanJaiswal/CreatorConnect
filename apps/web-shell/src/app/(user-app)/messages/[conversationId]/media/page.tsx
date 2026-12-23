'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Download, FileText, Film, Image as ImageIcon, Mic } from 'lucide-react';
import type {
  DirectConversationResponse,
  MessageAttachmentResponse,
  MessageResponse,
} from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import {
  categorizeMediaType,
  formatFileSize,
  getPeerDisplayName,
  messagingWorkflowService,
} from '../../../../../lib/messaging-workflow-service';
import { ModuleStateView } from '../../../../../components/applications-invites/ModuleStateView';
import { ConversationContextDrawer } from '../../../../../components/messaging/ConversationContextDrawer';
import { AttachmentPreviewModal } from '../../../../../components/messaging/AttachmentPreviewModal';
import { MessagingActionModal } from '../../../../../components/messaging/MessagingActionModal';
import { AuthButton } from '../../../../../components/auth/AuthButton';

export default function ConversationMediaArchivePage() {
  const params = useParams<{ conversationId: string }>();
  const { user, accessToken } = useAuth();
  const conversationId = params?.conversationId ? decodeURIComponent(params.conversationId) : '';

  const [conversation, setConversation] = useState<DirectConversationResponse | null>(null);
  const [messages, setMessages] = useState<MessageResponse[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | 'image' | 'pdf' | 'audio'>('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<MessageAttachmentResponse | null>(
    null,
  );
  const [unsupportedOpen, setUnsupportedOpen] = useState(false);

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
          { limit: 100, direction: 'prev' },
          accessToken,
        ),
      ]);
      setConversation(conv);
      setMessages(msgRes.items);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load shared media.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, conversationId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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

  const filteredAttachments = useMemo(() => {
    if (filterKind === 'all') return attachments;
    return attachments.filter((att) => {
      const mime = (att.mimeType || '').toLowerCase();
      if (filterKind === 'audio') return mime.startsWith('audio/');
      const cat = categorizeMediaType(att.mimeType, att.fileName);
      if (filterKind === 'pdf') return cat === 'pdf';
      return cat === 'image' || cat === 'video';
    });
  }, [attachments, filterKind]);

  const peerName = conversation ? getPeerDisplayName(conversation, user?.id) : 'Conversation';

  const handleOpenAttachment = (att: MessageAttachmentResponse) => {
    const cat = categorizeMediaType(att.mimeType, att.fileName);
    const isAudio = (att.mimeType || '').toLowerCase().startsWith('audio/');
    if (cat === 'unsupported' && !isAudio) {
      setUnsupportedOpen(true);
      return;
    }
    setPreviewAttachment(att);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/messages/${encodeURIComponent(conversationId)}`}
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F]"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to {peerName}</span>
        </Link>

        <Link
          href={`/messages/${encodeURIComponent(conversationId)}/settings`}
          className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-white border border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
        >
          Conversation Settings →
        </Link>
      </div>

      <div className="bg-[#FAF6EF] border border-[#DDD4C6] rounded-[24px] shadow-[0_18px_50px_rgba(20,17,15,0.08)] overflow-hidden flex flex-col lg:flex-row">
        <div className="flex-1 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-[22px] font-black text-[#14110F]">
                Shared Media &amp; Attachments
              </h1>
              <p className="text-[12.5px] text-[#6F675E]">
                Direct pre-signed uploads shared in {peerName} ({attachments.length} files).
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'image', label: 'Photos & Video' },
                  { id: 'pdf', label: 'PDFs' },
                  { id: 'audio', label: 'Voice Notes' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`px-3 py-1 rounded-full text-[11.5px] font-bold ${
                    filterKind === tab.id
                      ? 'bg-[#14110F] text-white'
                      : 'bg-white border border-[#E7E0D5] text-[#6F675E]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <ModuleStateView
            loading={loading}
            error={errorMsg}
            isEmpty={filteredAttachments.length === 0}
            emptyTitle="No attachments shared yet"
            emptyDescription="Photos, video drafts, PDF briefs, and voice notes shared in this conversation will appear here."
            emptyAction={
              <Link
                href={`/messages/${encodeURIComponent(conversationId)}`}
                className="inline-flex items-center justify-center min-h-[38px] px-5 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
              >
                Return to Chat →
              </Link>
            }
            skeletonVariant="grid"
            onRetry={() => void loadData()}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredAttachments.map((att) => {
                const isAudio = (att.mimeType || '').toLowerCase().startsWith('audio/');
                const cat = categorizeMediaType(att.mimeType, att.fileName);
                const iconBg =
                  cat === 'pdf'
                    ? 'bg-[#FFC9A3]'
                    : isAudio
                      ? 'bg-[#FFD64A]'
                      : cat === 'video'
                        ? 'bg-[#FFB6C8]'
                        : 'bg-[#B6E09B]';

                return (
                  <div
                    key={att.id}
                    className="bg-white border-[1.5px] border-[#E7E0D5] hover:border-[#14110F] rounded-[18px] p-4 flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-11 h-11 rounded-[12px] border-[1.5px] border-[#14110F] grid place-items-center shrink-0 ${iconBg}`}
                      >
                        {cat === 'pdf' ? (
                          <FileText className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
                        ) : isAudio ? (
                          <Mic className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
                        ) : cat === 'video' ? (
                          <Film className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
                        ) : (
                          <ImageIcon className="w-5 h-5 text-[#14110F]" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-black text-[#14110F] truncate">
                          {att.fileName || 'Attachment'}
                        </div>
                        <div className="text-[11px] font-mono text-[#A39A8F]">
                          {att.sizeBytes ? formatFileSize(att.sizeBytes) : 'Protected'} ·{' '}
                          {att.mimeType}
                        </div>
                      </div>
                    </div>

                    <AuthButton
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenAttachment(att)}
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Open</span>
                    </AuthButton>
                  </div>
                );
              })}
            </div>
          </ModuleStateView>
        </div>

        <ConversationContextDrawer
          conversationId={conversationId}
          assignmentId={conversation?.assignmentId}
          attachments={attachments}
        />
      </div>

      <AttachmentPreviewModal
        isOpen={Boolean(previewAttachment)}
        conversationId={conversationId}
        attachment={previewAttachment}
        token={accessToken}
        senderName={peerName}
        onClose={() => setPreviewAttachment(null)}
      />

      <MessagingActionModal
        isOpen={unsupportedOpen}
        dialogId="DLG-63"
        fileErrorDetail="This attachment uses an unsupported or potentially unsafe file format for inline preview."
        onClose={() => setUnsupportedOpen(false)}
      />
    </div>
  );
}
