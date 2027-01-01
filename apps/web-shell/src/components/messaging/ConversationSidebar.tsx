'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { LifeBuoy, Plus, Search } from 'lucide-react';
import type { DirectConversationResponse, PresenceStatus } from '@creatorconnect/contracts';
import { getPeerParticipantId } from '../../lib/messaging-workflow-service';
import { computeTotalUnreadCount, filterConversations } from '../../lib/messaging-utils';
import type { ConversationFilter } from '../../types/messaging';
import { ConversationListItem } from './ConversationListItem';
import { RequestQueueCard, type RequestQueueItemModel } from './RequestQueueCard';

export interface ConversationSidebarProps {
  activeTab: 'primary' | 'requests';
  onTabChange?: ((tab: 'primary' | 'requests') => void) | undefined;
  conversations: DirectConversationResponse[];
  requests: RequestQueueItemModel[];
  sentRequests?: RequestQueueItemModel[] | undefined;
  currentUserId: string | undefined;
  activeConversationId?: string | undefined;
  activeRequestId?: string | undefined;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  sidebarError?: string | null | undefined;
  onRetrySidebar?: (() => void) | undefined;
  presenceMap?: Record<string, PresenceStatus> | undefined;
  typingUsersByConv?: Record<string, string[]> | undefined;
  requestActionBusy?: boolean | undefined;
  onOpenNewChat?: (() => void) | undefined;
  onAcceptRequest?: ((item: RequestQueueItemModel) => void) | undefined;
  onDeclineRequest?: ((item: RequestQueueItemModel) => void) | undefined;
  onCancelSentRequest?: ((item: RequestQueueItemModel) => void) | undefined;
}

export function ConversationSidebar({
  activeTab,
  onTabChange,
  conversations,
  requests,
  sentRequests = [],
  currentUserId,
  activeConversationId,
  activeRequestId,
  searchQuery,
  onSearchQueryChange,
  sidebarError,
  onRetrySidebar,
  presenceMap = {},
  typingUsersByConv = {},
  requestActionBusy = false,
  onOpenNewChat,
  onAcceptRequest,
  onDeclineRequest,
  onCancelSentRequest,
}: ConversationSidebarProps) {
  const [filter, setFilter] = useState<ConversationFilter>('all');
  const [requestDirectionTab, setRequestDirectionTab] = useState<'received' | 'sent'>('received');
  const primaryUnread = useMemo(() => computeTotalUnreadCount(conversations), [conversations]);
  const unreadThreadsCount = useMemo(
    () => conversations.filter((c) => (c.unreadCount ?? 0) > 0).length,
    [conversations],
  );
  const briefThreadsCount = useMemo(
    () => conversations.filter((c) => Boolean(c.assignmentId || c.collaborationRequestId)).length,
    [conversations],
  );
  const qLower = searchQuery.trim().toLowerCase();

  const filteredConversations = useMemo(
    () => filterConversations(conversations, filter, searchQuery, currentUserId),
    [conversations, filter, searchQuery, currentUserId],
  );

  const filteredRequests = useMemo(() => {
    if (!qLower) return requests;
    return requests.filter(
      (r) =>
        r.senderName.toLowerCase().includes(qLower) || r.previewText.toLowerCase().includes(qLower),
    );
  }, [requests, qLower]);

  const filteredSentRequests = useMemo(() => {
    if (!qLower) return sentRequests;
    return sentRequests.filter(
      (r) =>
        r.senderName.toLowerCase().includes(qLower) || r.previewText.toLowerCase().includes(qLower),
    );
  }, [sentRequests, qLower]);

  return (
    <aside className="bg-white border-r border-[#E7E0D5] flex-1 flex flex-col min-h-0 overflow-hidden">
      <div className="shrink-0 p-5 pb-3.5 border-b border-[#E7E0D5] space-y-3">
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

        {activeTab === 'primary' ? (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {(
              [
                { id: 'all', label: `All (${conversations.length})` },
                { id: 'unread', label: `Unread (${unreadThreadsCount})` },
                { id: 'briefs', label: `Briefs (${briefThreadsCount})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`px-3 py-1 rounded-full text-[11px] font-extrabold border transition-colors ${
                  filter === pill.id
                    ? 'bg-[#14110F] text-white border-[#14110F]'
                    : 'bg-[#FAF6EF] text-[#6F675E] border-[#E7E0D5] hover:border-[#14110F]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {sidebarError ? (
          <div
            role="alert"
            className="m-3 rounded-[14px] border border-[#F2BCB8] bg-[#FDECEB] px-3.5 py-2.5 text-[12px] text-[#7B1E17] flex items-center justify-between gap-2"
          >
            <span className="font-semibold">{sidebarError}</span>
            {onRetrySidebar ? (
              <button
                type="button"
                onClick={onRetrySidebar}
                className="shrink-0 font-extrabold text-[#D8483C] underline"
              >
                Retry
              </button>
            ) : null}
          </div>
        ) : null}
        {activeTab === 'primary' ? (
          filteredConversations.length === 0 ? (
            <div className="p-6 text-center text-[12.5px] text-[#A39A8F]">
              {qLower || filter !== 'all'
                ? 'No matching conversations found.'
                : 'Active conversations will appear here once you connect or shortlist a collaborator.'}
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const peerId = getPeerParticipantId(conv, currentUserId);
              const presence = peerId ? presenceMap[peerId] : undefined;
              const typingList = typingUsersByConv[conv.id] || [];
              return (
                <ConversationListItem
                  key={conv.id}
                  conversation={conv}
                  currentUserId={currentUserId}
                  active={activeConversationId === conv.id}
                  isOnline={presence?.isOnline}
                  isTyping={typingList.length > 0}
                  mode="chat"
                  href={`/messages/${encodeURIComponent(conv.id)}`}
                />
              );
            })
          )
        ) : (
          <div className="space-y-3 p-3">
            <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] p-1">
              <button
                type="button"
                onClick={() => setRequestDirectionTab('received')}
                className={`h-7 rounded-full text-[11.5px] font-extrabold transition-colors ${
                  requestDirectionTab === 'received'
                    ? 'bg-[#14110F] text-white'
                    : 'text-[#6F675E] hover:text-[#14110F]'
                }`}
              >
                Received ({requests.length})
              </button>
              <button
                type="button"
                onClick={() => setRequestDirectionTab('sent')}
                className={`h-7 rounded-full text-[11.5px] font-extrabold transition-colors ${
                  requestDirectionTab === 'sent'
                    ? 'bg-[#14110F] text-white'
                    : 'text-[#6F675E] hover:text-[#14110F]'
                }`}
              >
                Sent ({sentRequests.length})
              </button>
            </div>

            {requestDirectionTab === 'received' ? (
              <>
                <div className="rounded-[12px] bg-[#F3EEFD] border-l-4 border-[#C9B6F7] px-3 py-2.5 text-[12px] text-[#3F3069]">
                  <strong>Message Requests:</strong> People outside accepted threads. Read receipts
                  stay hidden until you accept.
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
              </>
            ) : filteredSentRequests.length === 0 ? (
              <div className="p-6 text-center text-[12.5px] text-[#A39A8F]">
                No pending outgoing requests right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredSentRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-[16px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[13px] font-black text-[#14110F] truncate">
                          {req.senderName}
                        </div>
                        <div className="text-[11px] text-[#6F675E]">{req.timeLabel}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#FFF5DD] text-[#C98A16] text-[10px] font-extrabold shrink-0">
                        Sent · Pending
                      </span>
                    </div>
                    <p className="text-[12px] text-[#6F675E] line-clamp-2">{req.previewText}</p>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={requestActionBusy}
                        onClick={() => onCancelSentRequest?.(req)}
                        className="h-7 px-3 rounded-full bg-white border border-[#F2BCB8] text-[11px] font-extrabold text-[#D8483C] hover:bg-[#FDECEB] disabled:opacity-50"
                      >
                        Cancel Request
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="shrink-0 p-3 border-t border-[#EFE9DF] bg-[#FAF6EF]">
        <Link
          href="/messages/support"
          className="inline-flex items-center justify-center gap-2 w-full h-9 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F] transition-colors"
        >
          <LifeBuoy className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
          <span>Contact Support Chat</span>
        </Link>
      </div>
    </aside>
  );
}
