'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PresenceStatus } from '@creatorconnect/contracts';
import {
  createMessagingSocketController,
  type MessageDeletedBroadcastEvent,
  type MessageUpdatedBroadcastEvent,
  type MessagingSocketController,
  type ReceiptBroadcastEvent,
} from '../../lib/messaging-socket';
import { messagingWorkflowService } from '../../lib/messaging-workflow-service';
import type { ChatMessageItem } from '../../lib/messaging-utils';

export interface UseMessagingRealtimeOptions {
  accessToken: string | null;
  currentUserId: string | undefined;
  activeConversationId: string | null;
  contactUserIds: string[];
  onMessageReceived?: (msg: ChatMessageItem) => void;
  onMessageUpdated?: (event: MessageUpdatedBroadcastEvent) => void;
  onMessageDeleted?: (event: MessageDeletedBroadcastEvent) => void;
  onReceiptUpdate?: (type: 'delivered' | 'read', event: ReceiptBroadcastEvent) => void;
  onReconnectSync?: () => void;
  onRequestQueueChanged?: () => void;
}

export function useMessagingRealtime({
  accessToken,
  currentUserId,
  activeConversationId,
  contactUserIds,
  onMessageReceived,
  onMessageUpdated,
  onMessageDeleted,
  onReceiptUpdate,
  onReconnectSync,
  onRequestQueueChanged,
}: UseMessagingRealtimeOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [isRealtimeConfigured, setIsRealtimeConfigured] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  const [typingUsersByConv, setTypingUsersByConv] = useState<Record<string, string[]>>({});
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceStatus>>({});

  const controllerRef = useRef<MessagingSocketController | null>(null);
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const callbacksRef = useRef({
    onMessageReceived,
    onMessageUpdated,
    onMessageDeleted,
    onReceiptUpdate,
    onReconnectSync,
    onRequestQueueChanged,
    currentUserId,
  });
  callbacksRef.current = {
    onMessageReceived,
    onMessageUpdated,
    onMessageDeleted,
    onReceiptUpdate,
    onReconnectSync,
    onRequestQueueChanged,
    currentUserId,
  };

  useEffect(() => {
    if (!accessToken) {
      setIsConnected(false);
      setIsRealtimeConfigured(false);
      return;
    }

    const controller = createMessagingSocketController(accessToken, {
      onConnectChange: (connected, error) => {
        setIsConnected(connected);
        setSocketError(error ?? null);
      },
      onReconnect: () => {
        callbacksRef.current.onReconnectSync?.();
      },
      onMessageCreated: (payload) => {
        if (!payload || typeof payload !== 'object') return;
        const conversationId = String(payload.conversationId || '');
        const msg: ChatMessageItem = {
          id: String(payload.messageId || payload.id || ''),
          conversationId,
          senderId: String(payload.senderId || ''),
          sequence: String(payload.sequence || '0'),
          clientMessageId: String(payload.clientMessageId || ''),
          content: String(payload.content || ''),
          status: (payload.status as ChatMessageItem['status']) || 'SENT',
          attachments: Array.isArray(payload.attachments) ? payload.attachments : [],
          deletedAt: (payload.deletedAt as string | null) ?? null,
          createdAt: String(payload.createdAt || new Date().toISOString()),
          updatedAt: String(payload.createdAt || new Date().toISOString()),
        };

        if (msg.id && msg.conversationId) {
          // Clear stale typing indicator for sender on message arrival
          const timerKey = `${msg.conversationId}::${msg.senderId}`;
          const existingTimer = typingTimersRef.current.get(timerKey);
          if (existingTimer) {
            clearTimeout(existingTimer);
            typingTimersRef.current.delete(timerKey);
          }
          setTypingUsersByConv((prev) => {
            const list = prev[msg.conversationId] || [];
            if (!list.includes(msg.senderId)) return prev;
            return {
              ...prev,
              [msg.conversationId]: list.filter((u) => u !== msg.senderId),
            };
          });

          callbacksRef.current.onMessageReceived?.(msg);
        }
      },
      onMessageUpdated: (ev) => {
        callbacksRef.current.onMessageUpdated?.(ev);
      },
      onMessageDeleted: (ev) => {
        callbacksRef.current.onMessageDeleted?.(ev);
      },
      onMessageDelivered: (ev) => {
        callbacksRef.current.onReceiptUpdate?.('delivered', ev);
      },
      onMessageRead: (ev) => {
        callbacksRef.current.onReceiptUpdate?.('read', ev);
      },
      onTyping: (ev) => {
        if (!ev || ev.userId === callbacksRef.current.currentUserId) return;
        const timerKey = `${ev.conversationId}::${ev.userId}`;
        const prevTimer = typingTimersRef.current.get(timerKey);
        if (prevTimer) {
          clearTimeout(prevTimer);
          typingTimersRef.current.delete(timerKey);
        }

        setTypingUsersByConv((prev) => {
          const existing = prev[ev.conversationId] || [];
          if (ev.isTyping) {
            if (existing.includes(ev.userId)) return prev;
            return { ...prev, [ev.conversationId]: [...existing, ev.userId] };
          }
          return {
            ...prev,
            [ev.conversationId]: existing.filter((id) => id !== ev.userId),
          };
        });

        if (ev.isTyping) {
          const expiry = setTimeout(() => {
            typingTimersRef.current.delete(timerKey);
            setTypingUsersByConv((prev) => ({
              ...prev,
              [ev.conversationId]: (prev[ev.conversationId] || []).filter((id) => id !== ev.userId),
            }));
          }, 3500);
          typingTimersRef.current.set(timerKey, expiry);
        }
      },
      onPresenceUpdated: (status) => {
        if (!status?.userId) return;
        setPresenceMap((prev) => ({ ...prev, [status.userId]: status }));
      },
      onRequestEvent: () => {
        callbacksRef.current.onRequestQueueChanged?.();
      },
    });

    controllerRef.current = controller;
    setIsRealtimeConfigured(controller.isRealtimeConfigured);

    const hbTimer = controller.isRealtimeConfigured
      ? setInterval(() => controller.emitHeartbeat(), 25000)
      : null;

    return () => {
      if (hbTimer) clearInterval(hbTimer);
      for (const timer of typingTimersRef.current.values()) {
        clearTimeout(timer);
      }
      typingTimersRef.current.clear();
      controller.disconnect();
      controllerRef.current = null;
    };
  }, [accessToken]);

  // Join / leave active conversation room cleanly
  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller || !activeConversationId || !isConnected) return;
    controller.joinConversation(activeConversationId);
    return () => {
      controller.leaveConversation(activeConversationId);
    };
  }, [activeConversationId, isConnected]);

  // Hydrate contact presence via REST + Socket subscription
  useEffect(() => {
    if (!accessToken || contactUserIds.length === 0) return;
    let active = true;

    messagingWorkflowService
      .getBulkPresence(contactUserIds, accessToken)
      .then((items) => {
        if (!active || items.length === 0) return;
        setPresenceMap((prev) => {
          const next = { ...prev };
          for (const item of items) next[item.userId] = item;
          return next;
        });
      })
      .catch(() => {});

    if (controllerRef.current && isConnected) {
      controllerRef.current.subscribePresence(contactUserIds).then((items) => {
        if (!active || items.length === 0) return;
        setPresenceMap((prev) => {
          const next = { ...prev };
          for (const item of items) next[item.userId] = item;
          return next;
        });
      });
    }

    return () => {
      active = false;
    };
  }, [accessToken, contactUserIds.join(','), isConnected]);

  const emitTyping = useCallback((conversationId: string, isTyping: boolean) => {
    controllerRef.current?.emitTyping(conversationId, isTyping);
  }, []);

  const emitRead = useCallback((conversationId: string, sequence: string) => {
    controllerRef.current?.emitRead(conversationId, sequence);
  }, []);

  const emitDelivered = useCallback((conversationId: string, sequence: string) => {
    controllerRef.current?.emitDelivered(conversationId, sequence);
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
  };
}
