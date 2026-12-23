'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Plus, Send, X } from 'lucide-react';
import { AuthButton } from '../auth/AuthButton';
import { ShareContentPickerModal } from './ShareContentPickerModal';
import { createTypingThrottle, validateChatAttachmentFile } from '../../lib/messaging-utils';
import { formatFileSize, messagingWorkflowService } from '../../lib/messaging-workflow-service';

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
  onTypingChange?: ((isTyping: boolean) => void) | undefined;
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
  onTypingChange,
  onSend,
}: MessageComposerProps) {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<UploadedAttachmentChip[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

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

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    if (attachments.length >= 5) {
      setUploadError('Maximum 5 attachments allowed per message.');
      return;
    }

    const check = validateChatAttachmentFile(file);
    if (!check.valid || !check.mediaType) {
      setUploadError(check.error || 'Unsupported file.');
      return;
    }

    setUploading(true);
    try {
      const uploaded = await messagingWorkflowService.uploadChatAttachment(
        file,
        check.mediaType,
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
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => setPickerOpen(true)}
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
          placeholder={
            disabled && disabledReason ? disabledReason : `Type a message to ${recipientName}…`
          }
          className={`flex-1 h-11 rounded-full bg-[#FAF6EF] border-[1.5px] px-4 text-[13.5px] text-[#14110F] placeholder:text-[#A39A8F] focus:outline-none transition-colors ${
            text.trim() ? 'border-[#14110F] font-medium' : 'border-[#E7E0D5] focus:border-[#14110F]'
          } disabled:opacity-60`}
        />

        <AuthButton
          type="submit"
          variant="primary"
          size="sm"
          disabled={!canSend}
          className="min-h-[42px] px-4"
        >
          <span className="inline-flex items-center gap-1.5">
            <span>Send</span>
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </AuthButton>
      </form>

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
