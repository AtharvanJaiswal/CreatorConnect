'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, FileText, Loader2, X } from 'lucide-react';
import type { MessageAttachmentResponse } from '@creatorconnect/contracts';
import {
  categorizeMediaType,
  formatFileSize,
  messagingWorkflowService,
} from '../../lib/messaging-workflow-service';
import { AuthButton } from '../auth/AuthButton';

export interface AttachmentPreviewModalProps {
  isOpen: boolean;
  conversationId: string;
  attachment: MessageAttachmentResponse | null;
  token?: string | null | undefined;
  senderName?: string | undefined;
  onClose: () => void;
}

export function AttachmentPreviewModal({
  isOpen,
  conversationId,
  attachment,
  token,
  senderName = 'Participant',
  onClose,
}: AttachmentPreviewModalProps) {
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!isOpen || !attachment) return;

    if (attachment.downloadUrl) {
      setDownloadUrl(attachment.downloadUrl);
      setLoading(false);
      setErrorMsg(null);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    messagingWorkflowService
      .getAttachmentDownload(conversationId, attachment.id, token ?? undefined)
      .then((res) => {
        if (active) {
          setDownloadUrl(res.downloadUrl || null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Unable to authorize attachment download.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, conversationId, attachment, token]);

  if (!isOpen || !attachment) return null;

  const mediaCategory = categorizeMediaType(attachment.mimeType, attachment.fileName);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${attachment.fileName || 'attachment'}`}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-[calc(100vw-2rem)] max-w-3xl rounded-[24px] bg-[#14110F] text-white border border-[#2C2621] shadow-[0_24px_60px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col max-h-[85dvh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close attachment preview"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center text-white shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-[13.5px] font-extrabold truncate">
              {attachment.fileName || 'Protected Attachment'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {downloadUrl ? (
              <a
                href={downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download={attachment.fileName || undefined}
                className="inline-flex items-center gap-1.5 min-h-[32px] px-3.5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[#14110F] text-[12px] font-extrabold"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download</span>
              </a>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center text-white"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div
          className="flex-1 min-h-[320px] p-6 flex flex-col items-center justify-center overflow-auto"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, rgba(255,214,74,0.12), transparent 65%)',
          }}
        >
          {loading ? (
            <div className="flex flex-col items-center gap-2 text-sm text-white/75">
              <Loader2 className="w-6 h-6 animate-spin text-[#FFD64A]" />
              <span>Authorizing secure preview…</span>
            </div>
          ) : errorMsg ? (
            <div className="text-center max-w-md space-y-3">
              <p className="text-sm text-[#FFB4AB] font-semibold">{errorMsg}</p>
              <AuthButton variant="outline" size="sm" onClick={onClose}>
                Close Preview
              </AuthButton>
            </div>
          ) : mediaCategory === 'image' && downloadUrl ? (
            <img
              src={downloadUrl}
              alt={attachment.fileName || 'Attachment preview'}
              className="max-h-[65vh] max-w-full rounded-[14px] object-contain"
            />
          ) : mediaCategory === 'video' && downloadUrl ? (
            <video controls src={downloadUrl} className="max-h-[65vh] max-w-full rounded-[14px]" />
          ) : mediaCategory === 'pdf' && downloadUrl ? (
            <iframe
              src={downloadUrl}
              title={attachment.fileName || 'PDF document preview'}
              className="w-full h-[60vh] rounded-[12px] bg-white"
            />
          ) : (
            <div className="text-center space-y-2">
              <div className="w-16 h-16 rounded-[16px] bg-[#A6CCF7] text-[#14110F] grid place-items-center mx-auto font-black">
                <FileText className="w-7 h-7" aria-hidden="true" />
              </div>
              <div className="text-[16px] font-extrabold">
                {attachment.fileName || 'Protected File'}
              </div>
              <div className="text-[12px] text-white/65 font-mono">
                {attachment.sizeBytes ? formatFileSize(attachment.sizeBytes) : 'Binary Document'}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between text-[11.5px] text-white/65">
          <span>Shared by {senderName}</span>
          <span>
            {attachment.sizeBytes ? formatFileSize(attachment.sizeBytes) : 'Verified storage'}
          </span>
        </div>
      </div>
    </div>
  );
}
