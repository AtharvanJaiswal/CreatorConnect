'use client';

import React, { memo } from 'react';
import Link from 'next/link';
import type { DirectConversationResponse } from '@creatorconnect/contracts';
import {
  formatConversationTime,
  getPeerDisplayName,
  getPeerParticipant,
} from '../../lib/messaging-workflow-service';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface ConversationListItemProps {
  conversation: DirectConversationResponse;
  currentUserId?: string | undefined;
  active?: boolean | undefined;
  isOnline?: boolean | undefined;
  isTyping?: boolean | undefined;
  isMuted?: boolean | undefined;
  mode?: 'chat' | 'request' | undefined;
  briefTitle?: string | undefined;
  href: string;
}

export const ConversationListItem = memo(function ConversationListItem({
  conversation,
  currentUserId,
  active = false,
  isOnline,
  isTyping = false,
  isMuted = false,
  mode = 'chat',
  briefTitle,
  href,
}: ConversationListItemProps) {
  const peer = getPeerParticipant(conversation, currentUserId);
  const peerName = getPeerDisplayName(conversation, currentUserId);
  const online = isOnline ?? conversation.peerPresence?.isOnline ?? false;
  const unread = conversation.unreadCount ?? 0;
  const isVerified = Boolean(peer?.profile?.isVerified);
  const initials =
    peerName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'CC';

  const timestamp = formatConversationTime(conversation.lastMessageAt || conversation.updatedAt);
  const isOwnLast = Boolean(currentUserId) && conversation.lastMessageSenderId === currentUserId;
  const peerReadLatest =
    isOwnLast &&
    peer &&
    BigInt(peer.lastReadSequence || '0') >= BigInt(conversation.currentSequence || '0');

  const isBrandPeer = peer?.profile?.role?.toUpperCase() === 'BRAND';
  const safeAvatarUrl = sanitizeRemoteImageUrl(peer?.profile?.avatarUrl);

  return (
    <Link
      href={href}
      className={`flex items-start gap-3 px-4 py-3.5 border-b border-[#EFE9DF] transition-colors ${
        active ? 'bg-[#FFF8E1] border-l-4 border-l-[#FFD64A] pl-3' : 'bg-white hover:bg-[#FAF7F0]'
      }`}
    >
      <div className="relative shrink-0">
        {safeAvatarUrl ? (
          <img
            src={safeAvatarUrl}
            alt={peerName}
            className={`w-11 h-11 object-cover border-2 border-white shadow-[0_2px_10px_rgba(20,17,15,0.035)] ${
              isBrandPeer ? 'rounded-[13px]' : 'rounded-full'
            }`}
          />
        ) : (
          <span
            aria-hidden="true"
            className={`w-11 h-11 grid place-items-center text-[15px] font-black border-2 border-white shadow-[0_2px_10px_rgba(20,17,15,0.035)] ${
              isBrandPeer
                ? 'rounded-[13px] bg-[#14110F] text-white'
                : mode === 'request'
                  ? 'rounded-full bg-[#FFB6C8] text-[#14110F]'
                  : 'rounded-full bg-[#B6E09B] text-[#14110F]'
            }`}
          >
            {initials}
          </span>
        )}
        {online ? (
          <span
            aria-label="Online"
            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#2E9E6B] border-2 border-white"
          />
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13.5px] font-extrabold text-[#14110F] inline-flex items-center gap-1.5 truncate">
            <span className="truncate">{peerName}</span>
            {isVerified ? (
              <span
                aria-label="Verified"
                className="w-2.5 h-2.5 rounded-full bg-[#2E9E6B] inline-block shrink-0"
              />
            ) : null}
            {isMuted ? <span className="text-[10px] font-bold text-[#A39A8F]">Muted</span> : null}
          </span>

          <span
            className={`text-[11px] font-bold shrink-0 ${
              isTyping ? 'text-[#2E9E6B]' : unread > 0 ? 'text-[#14110F]' : 'text-[#A39A8F]'
            }`}
          >
            {isTyping ? 'Just now' : timestamp}
          </span>
        </div>

        {briefTitle || conversation.assignmentId ? (
          <div className="text-[10.5px] font-extrabold text-[#8C6A0A] truncate mt-0.5">
            Brief: {briefTitle || `Assignment #${conversation.assignmentId?.slice(0, 8)}`}
          </div>
        ) : peer?.profile?.role ? (
          <div className="text-[11px] font-semibold text-[#A39A8F] truncate mt-0.5">
            {peer.profile.role}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 mt-1">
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
              : conversation.lastMessagePreview ||
                (mode === 'request'
                  ? 'Pending message request'
                  : 'Open conversation to start chatting')}
          </span>

          {unread > 0 ? (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[10px] font-black text-[#14110F] inline-grid place-items-center shrink-0">
              {unread}
            </span>
          ) : isOwnLast ? (
            <span
              className={`text-[11px] font-extrabold shrink-0 ${
                peerReadLatest ? 'text-[#2E9E6B]' : 'text-[#A39A8F]'
              }`}
              aria-label={peerReadLatest ? 'Read' : 'Delivered'}
            >
              ✓✓
            </span>
          ) : null}
        </div>
      </div>
    </Link>
  );
});
