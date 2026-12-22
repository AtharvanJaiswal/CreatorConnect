'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Download, FileText, Loader2, Upload } from 'lucide-react';
import type { MessageAttachmentResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../../providers/auth-provider';
import {
  categorizeMediaType,
  formatFileSize,
  messagingWorkflowService,
} from '../../../../../lib/messaging-workflow-service';
import {
  createClientMessageId,
  validateChatAttachmentFile,
} from '../../../../../lib/messaging-utils';
import { AttachmentPreviewModal } from '../../../../../components/messaging/AttachmentPreviewModal';
import { ShareContentPickerModal } from '../../../../../components/messaging/ShareContentPickerModal';
import { AuthButton } from '../../../../../components/auth/AuthButton';

export default function ConversationAttachmentsPreviewPage() {
  const params = useParams<{ conversationId: string }>();
  const router = useRouter();
  const conversationId = params?.conversationId ? decodeURIComponent(params.conversationId) : '';
  const { accessToken } = useAuth();

  const [attachments, setAttachments] = useState<MessageAttachmentResponse[]>([]);
  const [selectedAttachment, setSelectedAttachment] = useState<MessageAttachmentResponse | null>(
    null,
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadFiles = async () => {
    if (!accessToken || !conversationId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const msgRes = await messagingWorkflowService.listMessages(
        conversationId,
        { limit: 50, direction: 'prev' },
        accessToken,
      );
      const collected: MessageAttachmentResponse[] = [];
      for (const m of msgRes.items) {
        if (m.status === 'DELETED' || m.deletedAt) continue;
        if (Array.isArray(m.attachments)) {
          collected.push(...m.attachments);
        }
      }
      setAttachments(collected);
      if (collected[0] && !selectedAttachment) {
        setSelectedAttachment(collected[0]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load shared media.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFiles();
  }, [accessToken, conversationId]);

  const handleUploadAndSend = async (file: File) => {
    if (!accessToken || !conversationId) return;
    const validation = validateChatAttachmentFile(file);
    if (!validation.valid || !validation.mediaType) {
      setErrorMsg(validation.error || 'Unsupported file.');
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    try {
      const uploaded = await messagingWorkflowService.uploadChatAttachment(
        file,
        validation.mediaType,
        accessToken,
      );
      await messagingWorkflowService.sendMessage(
        conversationId,
        {
          clientMessageId: createClientMessageId(),
          mediaAssetIds: [uploaded.id],
        },
        accessToken,
      );
      await loadFiles();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send attachment.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/messages/${encodeURIComponent(conversationId)}`}
            className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F] mb-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Thread</span>
          </Link>
          <h1 className="text-[24px] font-black tracking-[-0.025em] text-[#14110F]">
            Shared Files &amp; Attachments
          </h1>
          <p className="text-[13px] text-[#6F675E]">
            Inspect protected PDFs, images, and reels or upload new attachments to this
            conversation.
          </p>
        </div>

        <AuthButton
          variant="primary"
          size="sm"
          disabled={uploading}
          onClick={() => setPickerOpen(true)}
        >
          <span className="inline-flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uploading ? 'Uploading…' : 'Share Content'}</span>
          </span>
        </AuthButton>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading shared files…</span>
        </div>
      ) : attachments.length === 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 text-center space-y-3">
          <div className="text-[16px] font-extrabold text-[#14110F]">No files shared yet</div>
          <p className="text-[13px] text-[#6F675E]">
            Share a photo, video clip, or PDF brief to collaborate inside this thread.
          </p>
          <div className="pt-1">
            <AuthButton variant="primary" size="sm" onClick={() => setPickerOpen(true)}>
              Share First File
            </AuthButton>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {attachments.map((att) => {
            const kind = categorizeMediaType(att.mimeType, att.fileName);
            return (
              <button
                key={att.id}
                type="button"
                onClick={() => setSelectedAttachment(att)}
                className="text-left bg-white border border-[#E7E0D5] hover:border-[#14110F] rounded-[18px] p-4 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-[12px] bg-[#A6CCF7] text-[#14110F] grid place-items-center text-[11px] font-black shrink-0">
                    {kind === 'pdf' ? 'PDF' : <FileText className="w-4 h-4" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-extrabold text-[#14110F] truncate">
                      {att.fileName || 'Protected File'}
                    </div>
                    <div className="text-[11px] text-[#A39A8F] font-mono">
                      {att.sizeBytes ? formatFileSize(att.sizeBytes) : kind.toUpperCase()}
                    </div>
                  </div>
                </div>
                <Download className="w-4 h-4 text-[#6F675E] shrink-0" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}

      <AttachmentPreviewModal
        isOpen={Boolean(selectedAttachment)}
        conversationId={conversationId}
        attachment={selectedAttachment}
        token={accessToken}
        onClose={() => setSelectedAttachment(null)}
      />

      <ShareContentPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelectFile={handleUploadAndSend}
        onInsertBriefLink={() => {
          router.push(`/messages/${encodeURIComponent(conversationId)}`);
        }}
      />
    </div>
  );
}
