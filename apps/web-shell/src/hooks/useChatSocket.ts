'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PresenceStatus } from '@creatorconnect/contracts';
import {
  createMessagingSocketController,
  type MessageDeletedBroadcastEvent,
  type MessageUpdatedBroadcastEvent,
  type MessagingSocketController,
  type ReceiptBroadcastEvent,
} from '../lib/messaging-socket';
import { TYPING_TTL_MS, type ChatMessageItem } from '../lib/messaging-utils';
import { messagingWorkflowService } from '../lib/messaging-workflow-service';

export interface UseChatSocketOptions {
  accessToken: string | null;
  currentUserId?: string | undefined;
  activeConversationId: string | null;
  contactUserIds?: string[] | undefined;
  onMessageReceived?: ((message: ChatMessageItem) => void) | undefined;
  onMessageUpdated?: ((event: MessageUpdatedBroadcastEvent) => void) | undefined;
  onMessageDeleted?: ((event: MessageDeletedBroadcastEvent) => void) | undefined;
  onReceiptUpdate?:
    ((type: 'delivered' | 'read', event: ReceiptBroadcastEvent) => void) | undefined;
  onReconnectSync?: (() => void) | undefined;
  onConversationBlocked?: ((payload: Record<string, unknown>) => void) | undefined;
  onRequestEvent?: (() => void) | undefined;
}

export interface UseChatSocketResult {
  isConnected: boolean;
  isRealtimeConfigured: boolean;
  socketError: string | null;
  typingUsersByConv: Record<string, string[]>;
  presenceMap: Record<string, PresenceStatus>;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
  emitRead: (conversationId: string, sequence: string) => void;
  emitDelivered: (conversationId: string, sequence: string) => void;
  reconnect: () => void;
}

/**
 * Encapsulates Socket.IO room join/leave, typing TTL auto-expiration (2.5s),
 * delivery/read receipts, presence updates, and automatic teardown.
 */
export function useChatSocket({
  accessToken,
  currentUserId,
  activeConversationId,
  contactUserIds = [],
  onMessageReceived,
  onMessageUpdated,
  onMessageDeleted,
  onReceiptUpdate,
  onReconnectSync,
  onConversationBlocked,
  onRequestEvent,
}: UseChatSocketOptions): UseChatSocketResult {
  const [isConnected, setIsConnected] = useState(false);
  const [isRealtimeConfigured, setIsRealtimeConfigured] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const [typingUsersByConv, setTypingUsersByConv] = useState<Record<string, string[]>>({});
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceStatus>>({});
  const [socketEpoch, setSocketEpoch] = useState(0);

  const controllerRef = useRef<MessagingSocketController | null>(null);
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const callbacksRef = useRef({
    onMessageReceived,
    onMessageUpdated,
    onMessageDeleted,
    onReceiptUpdate,
    onReconnectSync,
    onConversationBlocked,
    onRequestEvent,
    currentUserId,
  });
  callbacksRef.current = {
    onMessageReceived,
    onMessageUpdated,
    onMessageDeleted,
    onReceiptUpdate,
    onReconnectSync,
    onConversationBlocked,
    onRequestEvent,
    currentUserId,
  };

  const clearPeerTyping = useCallback((conversationId: string, userId: string) => {
    const key = `${conversationId}::${userId}`;
    const timer = typingTimersRef.current.get(key);
    if (timer) {
      clearTimeout(timer);
      typingTimersRef.current.delete(key);
    }
    setTypingUsersByConv((prev) => {
      const list = prev[conversationId] || [];
      if (!list.includes(userId)) return prev;
      return {
        ...prev,
        [conversationId]: list.filter((id) => id !== userId),
      };
    });
  }, []);

  useEffect(() => {
    if (!accessToken) {
      setIsConnected(false);
      setIsRealtimeConfigured(false);
      return;
    }

    const controller = createMessagingSocketController(accessToken, {
      onConnectChange: (connected, err) => {
        setIsConnected(connected);
        setSocketError(err ?? null);
      },
      onReconnect: () => {
        callbacksRef.current.onReconnectSync?.();
      },
      onMessageCreated: (payload) => {
        if (!payload || typeof payload !== 'object') return;
        const convId = String(payload.conversationId || '');
        const msgId = String(payload.messageId || payload.id || '');
        const senderId = String(payload.senderId || '');
        if (!convId || !msgId) return;

        clearPeerTyping(convId, senderId);
        const msg: ChatMessageItem = {
          id: msgId,
          conversationId: convId,
          senderId,
          sequence: String(payload.sequence || '0'),
          clientMessageId: String(payload.clientMessageId || ''),
          content: String(payload.content || ''),
          status: (payload.status as ChatMessageItem['status']) || 'SENT',
          attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
          deletedAt: (payload.deletedAt as string | null) ?? null,
          createdAt: String(payload.createdAt || new Date().toISOString()),
          updatedAt: String(payload.createdAt || new Date().toISOString()),
        };
        callbacksRef.current.onMessageReceived?.(msg);
      },
      onMessageUpdated: (ev) => callbacksRef.current.onMessageUpdated?.(ev),
      onMessageDeleted: (ev) => callbacksRef.current.onMessageDeleted?.(ev),
      onMessageDelivered: (ev) => callbacksRef.current.onReceiptUpdate?.('delivered', ev),
      onMessageRead: (ev) => callbacksRef.current.onReceiptUpdate?.('read', ev),
      onTyping: (ev) => {
        if (!ev || ev.userId === callbacksRef.current.currentUserId) return;
        const key = `${ev.conversationId}::${ev.userId}`;
        const existingTimer = typingTimersRef.current.get(key);
        if (existingTimer) {
          clearTimeout(existingTimer);
          typingTimersRef.current.delete(key);
        }

        if (ev.isTyping) {
          setTypingUsersByConv((prev) => {
            const list = prev[ev.conversationId] || [];
            if (list.includes(ev.userId)) return prev;
            return { ...prev, [ev.conversationId]: [...list, ev.userId] };
          });
          // Auto-expire peer typing indicator after TYPING_TTL_MS (2.5s) of silence
          const expireTimer = setTimeout(() => {
            clearPeerTyping(ev.conversationId, ev.userId);
          }, TYPING_TTL_MS);
          typingTimersRef.current.set(key, expireTimer);
        } else {
          clearPeerTyping(ev.conversationId, ev.userId);
        }
      },
      onPresenceUpdated: (status) => {
        setPresenceMap((prev) => ({ ...prev, [status.userId]: status }));
      },
      onConversationBlocked: (payload) => {
        callbacksRef.current.onConversationBlocked?.(payload);
      },
      onRequestEvent: () => {
        callbacksRef.current.onRequestEvent?.();
      },
    });

    controllerRef.current = controller;
    setIsRealtimeConfigured(controller.isRealtimeConfigured);

    const heartbeatInterval = setInterval(() => {
      controller.emitHeartbeat();
    }, 30_000);

    return () => {
      clearInterval(heartbeatInterval);
      for (const timer of typingTimersRef.current.values()) {
        clearTimeout(timer);
      }
      typingTimersRef.current.clear();
      controller.disconnect();
      controllerRef.current = null;
    };
  }, [accessToken, socketEpoch, clearPeerTyping]);

  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller || !isConnected || !activeConversationId) return;
    controller.joinConversation(activeConversationId);
    return () => {
      controller.leaveConversation(activeConversationId);
    };
  }, [activeConversationId, isConnected]);

  const contactIdsKey = contactUserIds.join(',');
  useEffect(() => {
    if (!accessToken || !contactIdsKey) return;
    const ids = contactIdsKey.split(',').filter(Boolean);
    messagingWorkflowService
      .getBulkPresence(ids, accessToken)
      .then((res) => {
        if (!Array.isArray(res)) return;
        setPresenceMap((prev) => {
          const next = { ...prev };
          for (const item of res) {
            next[item.userId] = item;
          }
          return next;
        });
      })
      .catch(() => {
        // Non-fatal initial presence lookup error
      });
  }, [accessToken, contactIdsKey]);

  const emitTyping = useCallback((conversationId: string, isTyping: boolean) => {
    controllerRef.current?.emitTyping(conversationId, isTyping);
  }, []);

  const emitRead = useCallback((conversationId: string, sequence: string) => {
    controllerRef.current?.emitRead(conversationId, sequence);
  }, []);

  const emitDelivered = useCallback((conversationId: string, sequence: string) => {
    controllerRef.current?.emitDelivered(conversationId, sequence);
  }, []);

  const reconnect = useCallback(() => {
    setSocketEpoch((n) => n + 1);
  }, []);

  return {
    isConnected,
    isRealtimeConfigured,
    socketError,
    typingUsersByConv,
    presenceMap,
    emitTyping,
    emitRead,
    emitDelivered,
    reconnect,
  };
}
