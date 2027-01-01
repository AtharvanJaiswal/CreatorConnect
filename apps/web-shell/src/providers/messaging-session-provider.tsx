'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { DirectConversationResponse, MessageRequestResponse } from '@creatorconnect/contracts';
import { useAuth } from './auth-provider';
import { getPeerParticipantId, messagingWorkflowService } from '../lib/messaging-workflow-service';
import type { ChatMessageItem } from '../lib/messaging-utils';
import { useChatSocket, type UseChatSocketResult } from '../hooks/useChatSocket';
import type {
  MessageDeletedBroadcastEvent,
  MessageUpdatedBroadcastEvent,
  ReceiptBroadcastEvent,
} from '../lib/messaging-socket';

export interface MessagingThreadCallbacks {
  activeConversationId: string | null;
  onMessageReceived?: ((message: ChatMessageItem) => void) | undefined;
  onMessageUpdated?: ((event: MessageUpdatedBroadcastEvent) => void) | undefined;
  onMessageDeleted?: ((event: MessageDeletedBroadcastEvent) => void) | undefined;
  onReceiptUpdate?:
    ((type: 'delivered' | 'read', event: ReceiptBroadcastEvent) => void) | undefined;
  onReconnectSync?: (() => void) | undefined;
  onConversationBlocked?: ((payload: Record<string, unknown>) => void) | undefined;
  onRequestEvent?: (() => void) | undefined;
}

export function applyMessageToConversationList(
  conversations: readonly DirectConversationResponse[],
  msg: ChatMessageItem,
  options: { currentUserId?: string | undefined; activeConversationId?: string | null | undefined },
): DirectConversationResponse[] {
  const idx = conversations.findIndex((c) => c.id === msg.conversationId);
  if (idx === -1) return [...conversations];

  const existing = conversations[idx]!;
  const isIncomingUnread =
    msg.senderId !== options.currentUserId && options.activeConversationId !== msg.conversationId;

  const previewText = msg.content?.trim()
    ? msg.content.trim().slice(0, 180)
    : msg.attachments && msg.attachments.length > 0
      ? `[Attachment: ${msg.attachments[0]?.fileName || 'file'}]`
      : (existing.lastMessagePreview ?? '');

  const nextUnreadCount = isIncomingUnread ? (existing.unreadCount ?? 0) + 1 : existing.unreadCount;

  const updated: DirectConversationResponse = {
    ...existing,
    currentSequence: msg.sequence && msg.sequence !== '0' ? msg.sequence : existing.currentSequence,
    lastMessageAt: msg.createdAt,
    lastMessagePreview: previewText,
    lastMessageSenderId: msg.senderId,
    updatedAt: msg.createdAt,
    ...(nextUnreadCount !== undefined ? { unreadCount: nextUnreadCount } : {}),
  };

  if (idx === 0) {
    return [updated, ...conversations.slice(1)];
  }
  return [updated, ...conversations.slice(0, idx), ...conversations.slice(idx + 1)];
}

export interface MessagingSessionContextValue {
  primaryThreads: DirectConversationResponse[];
  pendingConvRequests: DirectConversationResponse[];
  chatRequests: MessageRequestResponse[];
  sentChatRequests: MessageRequestResponse[];
  loadingSidebar: boolean;
  sidebarError: string | null;
  realtime: UseChatSocketResult;
  loadSidebar: () => Promise<void>;
  applyLocalMessageToSidebar: (msg: ChatMessageItem, activeConvId?: string | null) => void;
  markThreadReadLocally: (conversationId: string) => void;
  registerThreadCallbacks: (callbacks: MessagingThreadCallbacks) => () => void;
}

export function useMessagingSessionState(): MessagingSessionContextValue {
  const { user, accessToken } = useAuth();
  const [primaryThreads, setPrimaryThreads] = useState<DirectConversationResponse[]>([]);
  const [pendingConvRequests, setPendingConvRequests] = useState<DirectConversationResponse[]>([]);
  const [chatRequests, setChatRequests] = useState<MessageRequestResponse[]>([]);
  const [sentChatRequests, setSentChatRequests] = useState<MessageRequestResponse[]>([]);
  const [loadingSidebar, setLoadingSidebar] = useState(true);
  const [sidebarError, setSidebarError] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  const inflightSidebarRef = useRef<Promise<void> | null>(null);
  const threadCallbacksRef = useRef<MessagingThreadCallbacks | null>(null);

  const loadSidebar = useCallback(async () => {
    if (!accessToken) {
      setLoadingSidebar(false);
      return;
    }
    if (inflightSidebarRef.current) {
      return inflightSidebarRef.current;
    }

    const run = (async () => {
      try {
        const [inboxRes, reqConvRes, chatReqRes, sentReqRes] = await Promise.all([
          messagingWorkflowService.listConversations({ bucket: 'inbox', limit: 30 }, accessToken),
          messagingWorkflowService
            .listConversations({ bucket: 'requests', limit: 30 }, accessToken)
            .catch((err) => {
              console.warn('[messages] Failed to load request conversations:', err);
              return {
                items: [] as DirectConversationResponse[],
                nextCursor: null,
                hasMore: false,
              };
            }),
          messagingWorkflowService
            .listMessageRequests(
              { direction: 'incoming', status: 'PENDING', limit: 30 },
              accessToken,
            )
            .catch((err) => {
              console.warn('[messages] Failed to load incoming chat requests:', err);
              return {
                items: [] as MessageRequestResponse[],
                nextCursor: null,
                hasMore: false,
              };
            }),
          messagingWorkflowService
            .listMessageRequests(
              { direction: 'outgoing', status: 'PENDING', limit: 30 },
              accessToken,
            )
            .catch((err) => {
              console.warn('[messages] Failed to load outgoing chat requests:', err);
              return {
                items: [] as MessageRequestResponse[],
                nextCursor: null,
                hasMore: false,
              };
            }),
        ]);

        setPrimaryThreads(inboxRes.items);
        setPendingConvRequests(reqConvRes.items);
        setChatRequests(chatReqRes.items);
        setSentChatRequests(sentReqRes.items);
        setSidebarError(null);
      } catch (err) {
        console.error('[messages] Failed to load inbox sidebar:', err);
        setSidebarError(
          err instanceof Error ? err.message : 'Unable to load your conversations right now.',
        );
      } finally {
        setLoadingSidebar(false);
      }
    })();

    inflightSidebarRef.current = run.finally(() => {
      if (inflightSidebarRef.current === run) {
        inflightSidebarRef.current = null;
      }
    });
    return inflightSidebarRef.current;
  }, [accessToken]);

  useEffect(() => {
    void loadSidebar();
  }, [loadSidebar]);

  const applyLocalMessageToSidebar = useCallback(
    (msg: ChatMessageItem, activeConvId?: string | null) => {
      const viewingConvId =
        activeConvId ?? threadCallbacksRef.current?.activeConversationId ?? null;
      setPrimaryThreads((prev) =>
        applyMessageToConversationList(prev, msg, {
          currentUserId: user?.id,
          activeConversationId: viewingConvId,
        }),
      );
    },
    [user?.id],
  );

  const markThreadReadLocally = useCallback((conversationId: string) => {
    setPrimaryThreads((prev) =>
      prev.map((c) => (c.id === conversationId && c.unreadCount ? { ...c, unreadCount: 0 } : c)),
    );
  }, []);

  const registerThreadCallbacks = useCallback((callbacks: MessagingThreadCallbacks) => {
    threadCallbacksRef.current = callbacks;
    setActiveConversationId(callbacks.activeConversationId ?? null);
    return () => {
      if (threadCallbacksRef.current === callbacks) {
        threadCallbacksRef.current = null;
        setActiveConversationId(null);
      }
    };
  }, []);

  const contactUserIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of primaryThreads) {
      const peerId = getPeerParticipantId(c, user?.id);
      if (peerId) ids.add(peerId);
    }
    return Array.from(ids);
  }, [primaryThreads, user?.id]);

  const realtime = useChatSocket({
    accessToken,
    currentUserId: user?.id,
    activeConversationId,
    contactUserIds,
    onMessageReceived: (incoming) => {
      applyLocalMessageToSidebar(incoming, activeConversationId);
      threadCallbacksRef.current?.onMessageReceived?.(incoming);
    },
    onMessageUpdated: (ev) => {
      threadCallbacksRef.current?.onMessageUpdated?.(ev);
    },
    onMessageDeleted: (ev) => {
      threadCallbacksRef.current?.onMessageDeleted?.(ev);
    },
    onReceiptUpdate: (type, ev) => {
      threadCallbacksRef.current?.onReceiptUpdate?.(type, ev);
    },
    onReconnectSync: () => {
      void loadSidebar();
      threadCallbacksRef.current?.onReconnectSync?.();
    },
    onConversationBlocked: (payload) => {
      void loadSidebar();
      threadCallbacksRef.current?.onConversationBlocked?.(payload);
    },
    onRequestEvent: () => {
      void loadSidebar();
      threadCallbacksRef.current?.onRequestEvent?.();
    },
  });

  return {
    primaryThreads,
    pendingConvRequests,
    chatRequests,
    sentChatRequests,
    loadingSidebar,
    sidebarError,
    realtime,
    loadSidebar,
    applyLocalMessageToSidebar,
    markThreadReadLocally,
    registerThreadCallbacks,
  };
}

const MessagingSessionContext = createContext<MessagingSessionContextValue | null>(null);

export function useMessagingSessionOptional(): MessagingSessionContextValue | null {
  return useContext(MessagingSessionContext);
}

export function MessagingSessionProvider({ children }: { children: React.ReactNode }) {
  const session = useMessagingSessionState();
  return (
    <MessagingSessionContext.Provider value={session}>{children}</MessagingSessionContext.Provider>
  );
}
