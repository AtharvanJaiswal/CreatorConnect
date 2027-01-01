'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Plus, Send, X } from 'lucide-react';
import { AuthButton } from '../auth/AuthButton';
import { ShareContentPickerModal } from './ShareContentPickerModal';
import {
  createTypingThrottle,
  inferChatAttachmentMime,
  validateChatAttachment,
} from '../../lib/messaging-utils';
import {
  DIRECT_UPLOAD_HELPER_NOTE,
  WEB_DIRECT_DOC_ACCEPT,
  WEB_DIRECT_IMAGE_ACCEPT,
} from '../../lib/external-media-links';
import { formatFileSize, messagingWorkflowService } from '../../lib/messaging-workflow-service';
import type { AttachmentPickerCategory } from './MessagingActionModal';

export interface UploadedAttachmentChip {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface MessageComposerProps {
  recipientName: string;
  token?: string | null | undefined;
  disabled?: boolean | undefined;
  disabledReason?: string | undefined;
  draftOverride?: string | null | undefined;
  onTypingChange?: ((isTyping: boolean) => void) | undefined;
  onStartVoiceRecording?: (() => void) | undefined;
  onInvalidAttachment?: ((errorDetail: string) => void) | undefined;
  onOpenAttachmentSheet?: (() => void) | undefined;
  onSelectPickerCategoryRef?: React.MutableRefObject<
    ((category: AttachmentPickerCategory) => void) | null
  >;
  onSend: (payload: {
    content: string;
    attachments: UploadedAttachmentChip[];
  }) => Promise<void> | void;
}

export function MessageComposer({
  recipientName,
  token,
  disabled = false,
  disabledReason,
  draftOverride,
  onTypingChange,
  onStartVoiceRecording,
  onInvalidAttachment,
  onOpenAttachmentSheet,
  onSelectPickerCategoryRef,
  onSend,
}: MessageComposerProps) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<UploadedAttachmentChip[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (draftOverride) {
      setText(draftOverride);
    }
  }, [draftOverride]);

  const onTypingRef = useRef(onTypingChange);
  onTypingRef.current = onTypingChange;
  const throttleRef = useRef<ReturnType<typeof createTypingThrottle> | null>(null);

  if (!throttleRef.current) {
    throttleRef.current = createTypingThrottle((typing) => {
      onTypingRef.current?.(typing);
    }, 2000);
  }

  useEffect(() => {
    return () => {
      throttleRef.current?.dispose();
    };
  }, []);

  if (onSelectPickerCategoryRef) {
    onSelectPickerCategoryRef.current = (category: AttachmentPickerCategory) => {
      if (category === 'MEDIA') {
        fileInputRef.current?.click();
      } else if (category === 'PDF') {
        pdfInputRef.current?.click();
      } else if (category === 'VOICE') {
        onStartVoiceRecording?.();
      } else if (category === 'PORTFOLIO') {
        setText((prev) =>
          prev.trim()
            ? `${prev.trim()} — Sharing my verified portfolio samples on CreatorPeep`
            : 'Sharing my verified portfolio showcase from CreatorPeep.',
        );
      } else if (category === 'MILESTONE') {
        setText((prev) =>
          prev.trim()
            ? `${prev.trim()} — Milestone deliverables & escrow terms ready for review.`
            : 'Proposing Milestone 1 deliverables under CreatorPeep Escrow protection.',
        );
      } else if (category === 'VENUE') {
        setText((prev) =>
          prev.trim()
            ? `${prev.trim()} — Studio shoot location confirmed inside city hub.`
            : 'Studio venue & shoot schedule details attached for our upcoming campaign.',
        );
      }
    };
  }

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    if (attachments.length >= 5) {
      setUploadError('Maximum 5 attachments allowed per message.');
      return;
    }

    const check = validateChatAttachment(file);
    if (!check.valid) {
      const msg = check.error || 'Unsupported or oversized file (max 25 MB).';
      setUploadError(msg);
      onInvalidAttachment?.(msg);
      return;
    }

    const inferredMime = inferChatAttachmentMime(file);
    const mediaCategory =
      inferredMime === 'application/pdf' ||
      inferredMime === 'application/msword' ||
      inferredMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      inferredMime === 'text/plain'
        ? 'DOCUMENT'
        : inferredMime.startsWith('audio/')
          ? 'AUDIO'
          : 'IMAGE';

    setUploading(true);
    try {
      const uploaded = await messagingWorkflowService.uploadChatAttachment(
        file,
        mediaCategory,
        token ?? undefined,
      );
      setAttachments((prev) => [...prev, uploaded]);
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload attachment.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || uploading) return;
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;

    throttleRef.current?.stopNow();
    const pendingText = text;
    const pendingAtts = attachments;
    setText('');
    setAttachments([]);
    setUploadError(null);

    await onSend({ content: pendingText.trim(), attachments: pendingAtts });
  };

  const canSend = !disabled && !uploading && (Boolean(text.trim()) || attachments.length > 0);

  return (
    <div className="bg-white border-t border-[#E7E0D5] px-4 sm:px-6 py-3.5 space-y-2">
      {uploadError ? (
        <div
          role="alert"
          className="rounded-[12px] bg-[#FDECEB] border border-[#F6C4C0] px-3 py-1.5 text-[12px] font-semibold text-[#D8483C]"
        >
          {uploadError}
        </div>
      ) : null}

      {attachments.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {attachments.map((att) => (
            <span
              key={att.id}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11.5px] font-bold text-[#14110F]"
            >
              <span className="max-w-[160px] truncate">{att.fileName}</span>
              <span className="text-[#A39A8F] font-mono">{formatFileSize(att.sizeBytes)}</span>
              <button
                type="button"
                aria-label={`Remove ${att.fileName}`}
                onClick={() => setAttachments((prev) => prev.filter((item) => item.id !== att.id))}
                className="text-[#6F675E] hover:text-[#D8483C]"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex items-center gap-2.5">
        <input
          ref={fileInputRef}
          type="file"
          accept={WEB_DIRECT_IMAGE_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleFileSelected(file);
          }}
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept={WEB_DIRECT_DOC_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void handleFileSelected(file);
          }}
        />

        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => {
            if (onOpenAttachmentSheet) {
              onOpenAttachmentSheet();
            } else {
              setPickerOpen(true);
            }
          }}
          aria-label="Attach media or share content"
          className="w-9 h-9 rounded-full border border-[#E7E0D5] bg-white hover:border-[#14110F] grid place-items-center text-[#14110F] shrink-0 disabled:opacity-45"
        >
          {uploading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="w-4 h-4" aria-hidden="true" />
          )}
        </button>

        <input
          type="text"
          disabled={disabled}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            if (!disabled && e.target.value.trim()) {
              throttleRef.current?.notifyKeystroke();
            }
          }}
          placeholder={disabled && disabledReason ? disabledReason : `Message ${recipientName}…`}
          className={`flex-1 h-11 rounded-full bg-[#FAF6EF] border-[1.5px] px-4 text-[13.5px] text-[#14110F] placeholder:text-[#A39A8F] focus:outline-none transition-colors ${
            text.trim() ? 'border-[#14110F] font-medium' : 'border-[#E7E0D5] focus:border-[#14110F]'
          } disabled:opacity-60`}
        />

        {onStartVoiceRecording ? (
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={onStartVoiceRecording}
            aria-label="Record voice note"
            className="w-9 h-9 rounded-full border border-[#E7E0D5] bg-white hover:border-[#14110F] grid place-items-center text-[#14110F] shrink-0 disabled:opacity-45"
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : null}

        <AuthButton
          type="submit"
          variant="primary"
          size="sm"
          disabled={!canSend}
          className="min-h-[42px] px-4"
        >
          <span className="inline-flex items-center gap-1.5">
            <span>Send →</span>
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </AuthButton>
      </form>

      <p className="text-[11px] text-[#6F675E] px-1">{DIRECT_UPLOAD_HELPER_NOTE}</p>

      <ShareContentPickerModal
        isOpen={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelectFile={handleFileSelected}
        onInsertBriefLink={() => {
          setText((prev) =>
            prev.trim()
              ? `${prev.trim()} https://creatorconnect-web.vercel.app/discover`
              : 'Sharing campaign brief reference: https://creatorconnect-web.vercel.app/discover',
          );
        }}
      />
    </div>
  );
}
