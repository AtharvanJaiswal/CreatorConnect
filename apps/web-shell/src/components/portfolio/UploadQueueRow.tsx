'use client';

import React from 'react';
import { formatEta, formatPortfolioBytes, type UploadQueueItem } from '../../lib/portfolio-utils';

export interface UploadQueueRowProps {
  item: UploadQueueItem;
  onPause?: ((id: string) => void) | undefined;
  onRetry?: ((id: string) => void) | undefined;
}

export function UploadQueueRow({ item, onPause, onRetry }: UploadQueueRowProps) {
  const isUploading = item.stage === 'UPLOADING' || item.stage === 'QUEUED';
  const isProcessing = item.stage === 'PROCESSING';
  const isReady = item.stage === 'READY';
  const isError = item.stage === 'FAILED' || item.stage === 'EXPIRED';

  const containerClass =
    isReady || isProcessing
      ? 'bg-[#E7F6EE] border-[#2E9E6B]/30'
      : isError
        ? 'bg-[#FDECEB] border-[#D8483C]/30'
        : 'bg-[#FAF6EF] border-[#E7E0D5]';

  const fillClass =
    isReady || isProcessing ? 'bg-[#2E9E6B]' : isError ? 'bg-[#D8483C]' : 'bg-[#FFD64A]';

  return (
    <div className={`rounded-[16px] border p-3.5 ${containerClass}`}>
      <div className="flex items-center justify-between gap-2.5 mb-2">
        <div className="min-w-0">
          <div className="text-[13px] font-extrabold text-[#14110F] truncate">{item.fileName}</div>
          <div
            className={`text-[11px] font-bold ${
              isReady || isProcessing
                ? 'text-[#2E9E6B]'
                : isError
                  ? 'text-[#D8483C]'
                  : 'text-[#6F675E]'
            }`}
          >
            {isUploading
              ? `${item.percent}% uploaded · ${formatPortfolioBytes(item.loadedBytes)} / ${formatPortfolioBytes(item.byteSize)}${item.etaSeconds !== null ? ` · ${formatEta(item.etaSeconds)}` : ''}`
              : isProcessing
                ? 'Upload complete — scanning & generating thumbnails…'
                : isReady
                  ? 'Ready & attached to your portfolio ✓'
                  : item.error || 'Upload failed — retry from byte 0'}
          </div>
        </div>

        <div className="shrink-0">
          {isUploading && onPause ? (
            <button
              type="button"
              onClick={() => onPause(item.id)}
              className="px-3 py-1 rounded-full bg-white border border-[#E7E0D5] text-[11px] font-bold text-[#14110F] hover:border-[#14110F]"
            >
              Pause
            </button>
          ) : isProcessing || isReady ? (
            <span className="px-2.5 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[11px] font-bold">
              100%
            </span>
          ) : isError && onRetry ? (
            <button
              type="button"
              onClick={() => onRetry(item.id)}
              className="px-3 py-1 rounded-full bg-[#FDECEB] border border-[#D8483C]/30 text-[11px] font-bold text-[#D8483C] hover:bg-[#FADCD8]"
            >
              Retry
            </button>
          ) : null}
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={`Upload progress for ${item.fileName}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={item.percent}
        className="w-full h-[7px] rounded-full bg-[#F2ECE1] overflow-hidden"
      >
        <div
          className={`h-full rounded-full transition-all ${fillClass}`}
          style={{ width: `${Math.max(4, item.percent)}%` }}
        />
      </div>
    </div>
  );
}
