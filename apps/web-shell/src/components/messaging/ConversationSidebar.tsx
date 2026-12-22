'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import type { DirectConversationResponse, PresenceStatus } from '@creatorconnect/contracts';
import { getPeerDisplayName, getPeerParticipantId } from '../../lib/messaging-workflow-service';
import { computeTotalUnreadCount } from '../../lib/messaging-utils';
import { ThreadListItem } from './ThreadListItem';
import { RequestQueueCard, type RequestQueueItemModel } from './RequestQueueCard';

export interface ConversationSidebarProps {
  activeTab: 'primary' | 'requests';
  onTabChange?: ((tab: 'primary' | 'requests') => void) | undefined;
  conversations: DirectConversationResponse[];
  requests: RequestQueueItemModel[];
  currentUserId: string | undefined;
  activeConversationId?: string | undefined;
  activeRequestId?: string | undefined;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  presenceMap?: Record<string, PresenceStatus> | undefined;
  typingUsersByConv?: Record<string, string[]> | undefined;
  requestActionBusy?: boolean | undefined;
  onOpenNewChat?: (() => void) | undefined;
  onAcceptRequest?: ((item: RequestQueueItemModel) => void) | undefined;
  onDeclineRequest?: ((item: RequestQueueItemModel) => void) | undefined;
}

export function ConversationSidebar({
  activeTab,
  onTabChange,
  conversations,
  requests,
  currentUserId,
  activeConversationId,
  activeRequestId,
  searchQuery,
  onSearchQueryChange,
  presenceMap = {},
  typingUsersByConv = {},
  requestActionBusy = false,
  onOpenNewChat,
  onAcceptRequest,
  onDeclineRequest,
}: ConversationSidebarProps) {
  const primaryUnread = useMemo(() => computeTotalUnreadCount(conversations), [conversations]);
  const qLower = searchQuery.trim().toLowerCase();

  const filteredConversations = useMemo(() => {
    if (!qLower) return conversations;
    return conversations.filter((c) => {
      const name = getPeerDisplayName(c, currentUserId).toLowerCase();
      const preview = (c.lastMessagePreview || '').toLowerCase();
      return name.includes(qLower) || preview.includes(qLower);
    });
  }, [conversations, qLower, currentUserId]);

  const filteredRequests = useMemo(() => {
    if (!qLower) return requests;
    return requests.filter(
      (r) =>
        r.senderName.toLowerCase().includes(qLower) || r.previewText.toLowerCase().includes(qLower),
    );
  }, [requests, qLower]);

  return (
    <aside className="bg-white border-r border-[#E7E0D5] flex flex-col min-h-0">
      <div className="p-5 pb-3.5 border-b border-[#E7E0D5] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[21px] font-black tracking-[-0.025em] text-[#14110F]">Messages</h1>
          {onOpenNewChat ? (
            <button
              type="button"
              onClick={onOpenNewChat}
              aria-label="Start new conversation"
              className="w-9 h-9 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[#14110F] hover:bg-[#F0C52F] transition-colors"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
            </button>
          ) : (
            <span className="px-2.5 py-0.5 rounded-full bg-[#F3EEFD] text-[#4A377D] text-[11px] font-extrabold">
              Quarantined
            </span>
          )}
        </div>

        <div className="h-[38px] rounded-full bg-[#FAF6EF] border border-[#E7E0D5] px-3.5 flex items-center gap-2 focus-within:border-[#14110F]">
          <Search className="w-3.5 h-3.5 text-[#A39A8F] shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Search conversations or briefs…"
            aria-label="Search conversations"
            className="flex-1 bg-transparent text-[12.5px] text-[#14110F] placeholder:text-[#A39A8F] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          {onTabChange ? (
            <button
              type="button"
              onClick={() => onTabChange('primary')}
              className={`h-9 rounded-full inline-flex items-center justify-center gap-1.5 text-[12.5px] font-extrabold border transition-colors ${
                activeTab === 'primary'
                  ? 'bg-[#14110F] text-white border-[#14110F]'
                  : 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5] hover:border-[#14110F]'
              }`}
            >
              <span>Primary</span>
              <span
                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black inline-grid place-items-center ${
                  activeTab === 'primary'
                    ? 'bg-[#FFD64A] text-[#14110F]'
                    : 'bg-[#F2ECE1] text-[#6F675E]'
                }`}
              >
                {primaryUnread || conversations.length}
              </span>
            </button>
          ) : (
            <Link
              href="/messages"
              className={`h-9 rounded-full inline-flex items-center justify-center gap-1.5 text-[12.5px] font-extrabold border transition-colors ${
                activeTab === 'primary'
                  ? 'bg-[#14110F] text-white border-[#14110F]'
                  : 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5] hover:border-[#14110F]'
              }`}
            >
              <span>Primary</span>
              <span
                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black inline-grid place-items-center ${
                  activeTab === 'primary'
                    ? 'bg-[#FFD64A] text-[#14110F]'
                    : 'bg-[#F2ECE1] text-[#6F675E]'
                }`}
              >
                {primaryUnread || conversations.length}
              </span>
            </Link>
          )}

          {onTabChange ? (
            <button
              type="button"
              onClick={() => onTabChange('requests')}
              className={`h-9 rounded-full inline-flex items-center justify-center gap-1.5 text-[12.5px] font-extrabold border transition-colors ${
                activeTab === 'requests'
                  ? 'bg-[#14110F] text-white border-[#14110F]'
                  : 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5] hover:border-[#14110F]'
              }`}
            >
              <span>Requests</span>
              <span
                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black inline-grid place-items-center ${
                  activeTab === 'requests'
                    ? 'bg-[#FFD64A] text-[#14110F]'
                    : 'bg-[#F2ECE1] text-[#6F675E]'
                }`}
              >
                {requests.length}
              </span>
            </button>
          ) : (
            <Link
              href="/messages/requests"
              className={`h-9 rounded-full inline-flex items-center justify-center gap-1.5 text-[12.5px] font-extrabold border transition-colors ${
                activeTab === 'requests'
                  ? 'bg-[#14110F] text-white border-[#14110F]'
                  : 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5] hover:border-[#14110F]'
              }`}
            >
              <span>Requests</span>
              <span
                className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black inline-grid place-items-center ${
                  activeTab === 'requests'
                    ? 'bg-[#FFD64A] text-[#14110F]'
                    : 'bg-[#F2ECE1] text-[#6F675E]'
                }`}
              >
                {requests.length}
              </span>
            </Link>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {activeTab === 'primary' ? (
          filteredConversations.length === 0 ? (
            <div className="p-6 text-center text-[12.5px] text-[#A39A8F]">
              {qLower
                ? 'No matching conversations found.'
                : 'Active conversations will appear here once you connect or shortlist a collaborator.'}
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const peerId = getPeerParticipantId(conv, currentUserId);
              const presence = peerId ? presenceMap[peerId] : undefined;
              const typingList = typingUsersByConv[conv.id] || [];
              return (
                <ThreadListItem
                  key={conv.id}
                  conversation={conv}
                  currentUserId={currentUserId}
                  active={activeConversationId === conv.id}
                  isOnline={presence?.isOnline}
                  isTyping={typingList.length > 0}
                  href={`/messages/${encodeURIComponent(conv.id)}`}
                />
              );
            })
          )
        ) : (
          <div className="space-y-3">
            <div className="rounded-[12px] bg-[#F3EEFD] border-l-4 border-[#C9B6F7] px-3 py-2.5 text-[12px] text-[#3F3069]">
              <strong>Message Requests:</strong> People outside accepted threads. Read receipts stay
              hidden until you accept.
            </div>

            {filteredRequests.length === 0 ? (
              <div className="p-6 text-center text-[12.5px] text-[#A39A8F]">
                No pending message requests right now.
              </div>
            ) : (
              filteredRequests.map((req) => (
                <RequestQueueCard
                  key={req.id}
                  item={req}
                  active={activeRequestId === req.id}
                  busy={requestActionBusy}
                  onAccept={(item) => onAcceptRequest?.(item)}
                  onDecline={(item) => onDeclineRequest?.(item)}
                />
              ))
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
