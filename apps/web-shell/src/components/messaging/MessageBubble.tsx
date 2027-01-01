'use client';

import React, { memo } from 'react';
import { Download, FileText, MoreHorizontal, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { MessageAttachmentResponse } from '@creatorconnect/contracts';
import {
  categorizeMediaType,
  formatConversationTime,
  formatFileSize,
  getMessageEditTimeRemainingMinutes,
} from '../../lib/messaging-workflow-service';
import { analyzeAndMaskCircumvention, type ChatMessageItem } from '../../lib/messaging-utils';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';
import { ExternalLinkCards } from '../media/ExternalLinkCards';

export interface MessageBubbleProps {
  message: ChatMessageItem;
  isOwn: boolean;
  highlighted?: boolean | undefined;
  maskCircumvention?: boolean | undefined;
  onRetryFailed?: ((message: ChatMessageItem) => void) | undefined;
  onDeleteFailed?: ((message: ChatMessageItem) => void) | undefined;
  onDeleteRequest?: ((message: ChatMessageItem) => void) | undefined;
  onOpenActions?: ((message: ChatMessageItem) => void) | undefined;
  onPreviewAttachment?: ((attachment: MessageAttachmentResponse) => void) | undefined;
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isOwn,
  highlighted = false,
  maskCircumvention = false,
  onRetryFailed,
  onDeleteFailed,
  onDeleteRequest,
  onOpenActions,
  onPreviewAttachment,
}: MessageBubbleProps) {
  const isDeleted = message.status === 'DELETED' || Boolean(message.deletedAt);
  const canDelete =
    isOwn &&
    !isDeleted &&
    message.localState !== 'SENDING' &&
    message.localState !== 'FAILED' &&
    getMessageEditTimeRemainingMinutes(message.createdAt) > 0;

  const displayText = maskCircumvention
    ? analyzeAndMaskCircumvention(message.content).maskedText
    : message.content;

  const renderDeliveryTick = () => {
    if (!isOwn) return null;
    if (message.localState === 'SENDING') {
      return <span className="text-[10.5px] opacity-70">Sending…</span>;
    }
    if (message.localState === 'FAILED') {
      return <span className="text-[10.5px] text-[#D8483C] font-extrabold">Failed</span>;
    }
    const serverState = message.deliveryStatus || 'SENT';
    if (serverState === 'READ') {
      return (
        <span className="text-[#2E9E6B] font-extrabold" aria-label="Read">
          ✓✓
        </span>
      );
    }
    if (serverState === 'DELIVERED') {
      return (
        <span className="text-[#6F675E] font-extrabold" aria-label="Delivered">
          ✓✓
        </span>
      );
    }
    return (
      <span className="text-[#6F675E] font-bold" aria-label="Sent">
        ✓
      </span>
    );
  };

  const attachments = Array.isArray(message.attachments) ? message.attachments : [];
  const audioAttachments = attachments.filter((att) =>
    (att.mimeType || '').toLowerCase().startsWith('audio/'),
  );
  const mediaThumbs = attachments.filter((att) => {
    if ((att.mimeType || '').toLowerCase().startsWith('audio/')) return false;
    const kind = categorizeMediaType(att.mimeType, att.fileName);
    return kind === 'image';
  });
  const docAttachments = attachments.filter((att) => {
    if ((att.mimeType || '').toLowerCase().startsWith('audio/')) return false;
    const kind = categorizeMediaType(att.mimeType, att.fileName);
    return kind === 'pdf' || kind === 'unsupported';
  });

  return (
    <div
      data-message-id={message.id}
      className={`group flex flex-col max-w-[82%] sm:max-w-[72%] rounded-[18px] transition-colors duration-700 ${
        highlighted ? 'ring-2 ring-[#F7CE46] bg-[#F7CE46]/15 p-1' : ''
      } ${isOwn ? 'self-end items-end' : 'self-start items-start'}`}
    >
      <div className="flex items-end gap-1.5">
        {isOwn && canDelete && onDeleteRequest ? (
          <button
            type="button"
            onClick={() => onDeleteRequest(message)}
            aria-label="Delete message"
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-full bg-white border border-[#E7E0D5] text-[#6F675E] hover:text-[#D8483C] transition-opacity"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}
        {!isDeleted && onOpenActions ? (
          <button
            type="button"
            onClick={() => onOpenActions(message)}
            aria-label="Message actions"
            className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1.5 rounded-full bg-white border border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F] transition-opacity"
          >
            <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}

        <div
          className={`px-4 py-3 text-[13.5px] leading-relaxed shadow-[0_2px_10px_rgba(20,17,15,0.035)] ${
            isDeleted
              ? 'bg-[#F2ECE1] border border-[#E7E0D5] text-[#6F675E] italic rounded-[18px]'
              : isOwn
                ? 'bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] rounded-[18px_18px_6px_18px]'
                : 'bg-white border border-[#E7E0D5] text-[#14110F] rounded-[18px_18px_18px_6px]'
          }`}
        >
          {isDeleted ? (
            <span>[This message was deleted]</span>
          ) : (
            <>
              {displayText ? (
                <>
                  <div className="whitespace-pre-wrap break-words">{displayText}</div>
                  {!maskCircumvention ? <ExternalLinkCards text={displayText} compact /> : null}
                </>
              ) : null}

              {mediaThumbs.length > 0 ? (
                <div
                  className={`grid gap-2 ${displayText ? 'mt-2.5' : ''} ${
                    mediaThumbs.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                  }`}
                >
                  {mediaThumbs.map((att) => {
                    const kind = categorizeMediaType(att.mimeType, att.fileName);
                    const previewSrc = sanitizeRemoteImageUrl(
                      att.thumbnailUrl || att.previewUrl || att.downloadUrl,
                    );
                    return (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => onPreviewAttachment?.(att)}
                        className="relative h-32 min-w-[140px] rounded-[14px] overflow-hidden border-[1.5px] border-[#14110F] bg-[#A6CCF7] flex flex-col justify-between p-2.5 text-left hover:opacity-95"
                      >
                        {previewSrc && kind === 'image' ? (
                          <img
                            src={previewSrc}
                            alt={att.fileName || 'Attachment'}
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        ) : null}

                        <span className="relative z-10 self-end px-2 py-0.5 rounded-full bg-white/90 text-[10.5px] font-extrabold text-[#14110F]">
                          Image
                        </span>

                        <span className="relative z-10 self-start px-2 py-0.5 rounded-full bg-[#14110F] text-white text-[10.5px] font-mono truncate max-w-full">
                          {att.fileName || 'Media'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {audioAttachments.length > 0 ? (
                <div className={`space-y-2 ${displayText ? 'mt-2.5' : ''}`}>
                  {audioAttachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => onPreviewAttachment?.(att)}
                      className="w-full min-w-0 sm:min-w-[230px] flex items-center gap-3 rounded-[12px] bg-black/5 px-3 py-2 text-left hover:bg-black/10 transition-colors"
                    >
                      <span className="w-8 h-8 rounded-full bg-[#14110F] text-white grid place-items-center shrink-0">
                        <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-0.5 h-4" aria-hidden="true">
                          {[6, 14, 18, 9, 16, 11, 17, 8, 13, 10].map((h, i) => (
                            <span
                              key={i}
                              style={{ height: `${h}px` }}
                              className="w-[3px] rounded-full bg-[#14110F]"
                            />
                          ))}
                        </div>
                        <div className="text-[10.5px] font-bold text-[#14110F]/80 truncate mt-1">
                          Voice Note · {att.fileName || 'Audio clip'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : null}

              {docAttachments.length > 0 ? (
                <div
                  className={`space-y-2 ${displayText || mediaThumbs.length > 0 ? 'mt-2.5' : ''}`}
                >
                  {docAttachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => onPreviewAttachment?.(att)}
                      className="w-full text-left p-2.5 rounded-[14px] bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#14110F] flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-9 h-9 rounded-[10px] bg-[#A6CCF7] text-[#14110F] grid place-items-center text-[11px] font-black shrink-0">
                          {att.mimeType === 'application/pdf' ? (
                            'PDF'
                          ) : (
                            <FileText className="w-4 h-4" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-extrabold text-[#14110F] truncate">
                            {att.fileName || 'Attachment'}
                          </div>
                          <div className="text-[10.5px] text-[#A39A8F] font-mono">
                            {att.sizeBytes ? formatFileSize(att.sizeBytes) : 'Protected File'}
                          </div>
                        </div>
                      </div>

                      <span
                        aria-hidden="true"
                        className="w-8 h-8 rounded-full bg-white border border-[#E7E0D5] grid place-items-center text-[#14110F] shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}

          <div
            className={`text-[10.5px] font-bold mt-1.5 flex items-center justify-end gap-1.5 ${
              isOwn && !isDeleted ? 'text-[#14110F]/70' : 'text-[#A39A8F]'
            }`}
          >
            <span>{formatConversationTime(message.createdAt)}</span>
            {renderDeliveryTick()}
          </div>
        </div>
      </div>

      {isOwn && message.localState === 'FAILED' && (onRetryFailed || onDeleteFailed) ? (
        <div
          data-dialog-id="DLG-66"
          className="mt-1 inline-flex items-center gap-3 text-[11px] font-extrabold text-[#D8483C]"
        >
          <span>{message.localError || 'Message not sent'}</span>
          {onRetryFailed ? (
            <button
              type="button"
              onClick={() => onRetryFailed(message)}
              className="inline-flex items-center gap-1 underline hover:opacity-80"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          ) : null}
          {onDeleteFailed ? (
            <button
              type="button"
              onClick={() => onDeleteFailed(message)}
              className="underline text-[#6F675E] hover:text-[#14110F]"
            >
              Delete
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});
