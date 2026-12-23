'use client';

import React from 'react';
import Link from 'next/link';
import type { DirectConversationResponse } from '@creatorconnect/contracts';
import {
  formatConversationTime,
  getPeerDisplayName,
  getPeerParticipant,
} from '../../lib/messaging-workflow-service';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface ThreadListItemProps {
  conversation: DirectConversationResponse;
  currentUserId: string | undefined;
  active: boolean;
  isOnline?: boolean | undefined;
  isTyping?: boolean | undefined;
  href: string;
}

export function ThreadListItem({
  conversation,
  currentUserId,
  active,
  isOnline,
  isTyping = false,
  href,
}: ThreadListItemProps) {
  const peer = getPeerParticipant(conversation, currentUserId);
  const peerName = getPeerDisplayName(conversation, currentUserId);
  const online = isOnline ?? conversation.peerPresence?.isOnline ?? false;
  const unread = conversation.unreadCount ?? 0;
  const isVerified = Boolean(peer?.profile?.isVerified);
  const initials = peerName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const timestamp = formatConversationTime(conversation.lastMessageAt || conversation.updatedAt);
  const isOwnLast = Boolean(currentUserId) && conversation.lastMessageSenderId === currentUserId;
  const peerReadLatest =
    isOwnLast &&
    peer &&
    BigInt(peer.lastReadSequence || '0') >= BigInt(conversation.currentSequence || '0');
  const safeAvatarUrl = sanitizeRemoteImageUrl(peer?.profile?.avatarUrl);

  return (
    <Link
      href={href}
      className={`flex items-center gap-3 p-3 rounded-[16px] border transition-colors ${
        active
          ? 'bg-[#FFFDF6] border-[#14110F] shadow-[0_2px_10px_rgba(20,17,15,0.035)]'
          : 'bg-transparent border-transparent hover:bg-[#FAF6EF]'
      }`}
    >
      <div className="relative shrink-0">
        {safeAvatarUrl ? (
          <img
            src={safeAvatarUrl}
            alt={peerName}
            className="w-11 h-11 rounded-full object-cover border-2 border-white shadow-[0_3px_10px_rgba(20,17,15,0.09)]"
          />
        ) : (
          <div className="w-11 h-11 rounded-full bg-[#FFD64A] text-[#14110F] grid place-items-center text-[15px] font-black border-2 border-white shadow-[0_3px_10px_rgba(20,17,15,0.09)]">
            {initials || 'CC'}
          </div>
        )}
        {online ? (
          <span
            aria-label="Online"
            className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full bg-[#2E9E6B] border-2 border-white"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          <span className="text-[13.5px] font-extrabold text-[#14110F] inline-flex items-center gap-1.5 truncate">
            <span className="truncate">{peerName}</span>
            {isVerified ? (
              <span
                aria-label="Verified"
                className="w-2 h-2 rounded-full bg-[#2E9E6B] inline-block shrink-0"
              />
            ) : null}
          </span>

          <span className="text-[11px] font-semibold text-[#A39A8F] shrink-0">
            {isTyping ? 'Now' : timestamp}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-[12px] truncate ${
              isTyping
                ? 'text-[#2E9E6B] font-extrabold'
                : unread > 0
                  ? 'text-[#14110F] font-bold'
                  : 'text-[#6F675E]'
            }`}
          >
            {isTyping
              ? 'typing…'
              : conversation.lastMessagePreview || 'Open conversation to start chatting'}
          </span>

          {unread > 0 ? (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[10.5px] font-black text-[#14110F] inline-grid place-items-center shrink-0">
              {unread}
            </span>
          ) : isOwnLast ? (
            <span
              className={`text-[11px] font-extrabold shrink-0 ${
                peerReadLatest ? 'text-[#2E9E6B]' : 'text-[#A39A8F]'
              }`}
              aria-label={peerReadLatest ? 'Read' : 'Sent'}
            >
              ✓✓
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
