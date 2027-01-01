'use client';

import React from 'react';
import Link from 'next/link';
import { AuthButton } from '../auth/AuthButton';
import { analyzeAndMaskCircumvention } from '../../lib/messaging-utils';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface RequestQueueItemModel {
  id: string;
  kind: 'message_request' | 'conversation_request';
  senderPeerId?: string | null | undefined;
  senderName: string;
  senderSubtitle: string;
  senderAvatarUrl?: string | null | undefined;
  isVerified: boolean;
  previewText: string;
  timeLabel: string;
  href: string;
}

export interface RequestQueueCardProps {
  item: RequestQueueItemModel;
  active?: boolean | undefined;
  busy?: boolean | undefined;
  onAccept: (item: RequestQueueItemModel) => void;
  onDecline: (item: RequestQueueItemModel) => void;
}

export function RequestQueueCard({
  item,
  active = false,
  busy = false,
  onAccept,
  onDecline,
}: RequestQueueCardProps) {
  const shielded = analyzeAndMaskCircumvention(item.previewText);
  const safeAvatarUrl = sanitizeRemoteImageUrl(item.senderAvatarUrl);
  const initials = item.senderName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`rounded-[16px] border p-3.5 transition-colors ${
        active
          ? 'bg-[#FFFDF7] border-[#14110F] shadow-[0_2px_10px_rgba(20,17,15,0.035)]'
          : 'bg-[#FAF6EF] border-[#E7E0D5]'
      }`}
    >
      <Link href={item.href} className="flex items-center justify-between gap-2.5 group">
        <div className="flex items-center gap-2.5 min-w-0">
          {safeAvatarUrl ? (
            <img
              src={safeAvatarUrl}
              alt={item.senderName}
              className="w-10 h-10 rounded-full object-cover border-2 border-white shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#FFB6C8] text-[#14110F] grid place-items-center text-[13px] font-black border-2 border-white shrink-0">
              {initials || 'RQ'}
            </div>
          )}

          <div className="min-w-0">
            <div className="text-[13.5px] font-extrabold text-[#14110F] flex items-center gap-1.5 group-hover:underline truncate">
              <span className="truncate">{item.senderName}</span>
              {item.isVerified ? (
                <span className="w-2 h-2 rounded-full bg-[#2E9E6B] inline-block shrink-0" />
              ) : null}
            </div>
            <div className="text-[11.5px] text-[#6F675E] truncate">{item.senderSubtitle}</div>
          </div>
        </div>

        <span className="text-[11px] font-semibold text-[#A39A8F] shrink-0">{item.timeLabel}</span>
      </Link>

      <div className="rounded-[12px] bg-[#F2ECE1] px-3 py-2.5 text-[12px] text-[#6F675E] my-2.5 leading-relaxed">
        &ldquo;{shielded.maskedText || 'Sent a connection message request.'}&rdquo;
      </div>

      <div className="grid grid-cols-2 gap-2">
        <AuthButton
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => onDecline(item)}
        >
          Decline
        </AuthButton>
        <AuthButton
          type="button"
          variant="primary"
          size="sm"
          disabled={busy}
          onClick={() => onAccept(item)}
        >
          Accept &amp; Chat
        </AuthButton>
      </div>
    </div>
  );
}
