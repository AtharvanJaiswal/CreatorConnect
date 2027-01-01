'use client';

import type { PresenceStatus } from '@creatorconnect/contracts';
import { getOrCreateSharedSocket, getRealtimeServerUrl } from './use-realtime-chat';

export interface TypingBroadcastEvent {
  conversationId: string;
  userId: string;
  isTyping: boolean;
  timestamp: string;
}

export interface ReceiptBroadcastEvent {
  conversationId: string;
  userId: string;
  sequence: string;
  readAt?: string;
  deliveredAt?: string;
}

export interface MessageDeletedBroadcastEvent {
  messageId: string;
  conversationId: string;
  deletedBy: string;
  sequence: string;
  deletedAt: string;
}

export interface MessageUpdatedBroadcastEvent {
  messageId: string;
  conversationId: string;
  senderId: string;
  sequence: string;
  content: string;
  updatedAt: string;
}

export interface MessagingSocketHandlers {
  onConnectChange?: ((connected: boolean, error?: string | null) => void) | undefined;
  onReconnect?: (() => void) | undefined;
  onMessageCreated?: ((payload: Record<string, unknown>) => void) | undefined;
  onMessageUpdated?: ((payload: MessageUpdatedBroadcastEvent) => void) | undefined;
  onMessageDeleted?: ((payload: MessageDeletedBroadcastEvent) => void) | undefined;
  onMessageRead?: ((payload: ReceiptBroadcastEvent) => void) | undefined;
  onMessageDelivered?: ((payload: ReceiptBroadcastEvent) => void) | undefined;
  onTyping?: ((payload: TypingBroadcastEvent) => void) | undefined;
  onPresenceUpdated?: ((payload: PresenceStatus) => void) | undefined;
  onConversationBlocked?: ((payload: Record<string, unknown>) => void) | undefined;
  onRequestEvent?: ((eventType: string, payload: Record<string, unknown>) => void) | undefined;
}

export interface MessagingSocketController {
  isRealtimeConfigured: boolean;
  joinConversation: (conversationId: string) => void;
  leaveConversation: (conversationId: string) => void;
  emitTyping: (conversationId: string, isTyping: boolean) => void;
  emitRead: (conversationId: string, sequence: string) => void;
  emitDelivered: (conversationId: string, sequence: string) => void;
  subscribePresence: (userIds: string[]) => Promise<PresenceStatus[]>;
  emitHeartbeat: () => void;
  disconnect: () => void;
}

/**
 * Reuses the shared reference-counted Socket.IO pool (use-realtime-chat.ts)
 * and registers typed Module E listeners with clean teardown and reconnect hooks.
 */
export function createMessagingSocketController(
  accessToken: string,
  handlers: MessagingSocketHandlers,
): MessagingSocketController {
  const resolvedUrl = getRealtimeServerUrl();
  if (!resolvedUrl) {
    handlers.onConnectChange?.(false, null);
    return {
      isRealtimeConfigured: false,
      joinConversation: () => {},
      leaveConversation: () => {},
      emitTyping: () => {},
      emitRead: () => {},
      emitDelivered: () => {},
      subscribePresence: async () => [],
      emitHeartbeat: () => {},
      disconnect: () => {},
    };
  }

  const { socket, release } = getOrCreateSharedSocket(resolvedUrl, accessToken);
  let wasConnected = socket.connected;

  const handleConnect = () => {
    handlers.onConnectChange?.(true, null);
    if (wasConnected) {
      handlers.onReconnect?.();
    }
    wasConnected = true;
  };

  const handleDisconnect = () => {
    handlers.onConnectChange?.(false, null);
  };

  const handleConnectError = (err: Error) => {
    handlers.onConnectChange?.(false, err?.message || 'Realtime connection unavailable.');
  };

  const onMessageCreated = (p: Record<string, unknown>) => handlers.onMessageCreated?.(p);
  const onMessageUpdated = (p: MessageUpdatedBroadcastEvent) => handlers.onMessageUpdated?.(p);
  const onMessageDeleted = (p: MessageDeletedBroadcastEvent) => handlers.onMessageDeleted?.(p);
  const onMessageRead = (p: ReceiptBroadcastEvent) => handlers.onMessageRead?.(p);
  const onMessageDelivered = (p: ReceiptBroadcastEvent) => handlers.onMessageDelivered?.(p);
  const onTyping = (p: TypingBroadcastEvent) => handlers.onTyping?.(p);
  const onPresenceUpdated = (p: PresenceStatus) => handlers.onPresenceUpdated?.(p);

  const onReqCreated = (p: Record<string, unknown>) =>
    handlers.onRequestEvent?.('message_request:created', p);
  const onReqAccepted = (p: Record<string, unknown>) =>
    handlers.onRequestEvent?.('message_request:accepted', p);
  const onReqDeclined = (p: Record<string, unknown>) =>
    handlers.onRequestEvent?.('message_request:declined', p);
  const onReqCancelled = (p: Record<string, unknown>) =>
    handlers.onRequestEvent?.('message_request:cancelled', p);
  const onReqExpired = (p: Record<string, unknown>) =>
    handlers.onRequestEvent?.('message_request:expired', p);
  const onReqUpdated = (p: Record<string, unknown>) =>
    handlers.onRequestEvent?.('conversation:request_updated', p);
  const onConversationBlocked = (p: Record<string, unknown>) => handlers.onConversationBlocked?.(p);

  socket.on('connect', handleConnect);
  socket.on('disconnect', handleDisconnect);
  socket.on('connect_error', handleConnectError);
  socket.on('message:created', onMessageCreated);
  socket.on('message:updated', onMessageUpdated);
  socket.on('message:deleted', onMessageDeleted);
  socket.on('message:read', onMessageRead);
  socket.on('message:delivered', onMessageDelivered);
  socket.on('conversation:typing', onTyping);
  socket.on('conversation:blocked', onConversationBlocked);
  socket.on('presence:updated', onPresenceUpdated);
  socket.on('message_request:created', onReqCreated);
  socket.on('message_request:accepted', onReqAccepted);
  socket.on('message_request:declined', onReqDeclined);
  socket.on('message_request:cancelled', onReqCancelled);
  socket.on('message_request:expired', onReqExpired);
  socket.on('conversation:request_updated', onReqUpdated);

  if (socket.connected) {
    handlers.onConnectChange?.(true, null);
  }

  return {
    isRealtimeConfigured: true,
    joinConversation: (conversationId: string) => {
      if (socket.connected) {
        socket.emit('conversation:join', { conversationId });
      }
    },
    leaveConversation: (conversationId: string) => {
      if (socket.connected) {
        socket.emit('conversation:leave', { conversationId });
      }
    },
    emitTyping: (conversationId: string, isTyping: boolean) => {
      if (socket.connected) {
        socket.emit('conversation:typing', { conversationId, isTyping });
      }
    },
    emitRead: (conversationId: string, sequence: string) => {
      if (socket.connected) {
        socket.emit('message:read', { conversationId, sequence });
      }
    },
    emitDelivered: (conversationId: string, sequence: string) => {
      if (socket.connected) {
        socket.emit('message:delivered', { conversationId, sequence });
      }
    },
    subscribePresence: (userIds: string[]) => {
      if (!socket.connected || userIds.length === 0) return Promise.resolve([]);
      return new Promise((resolve) => {
        socket.emit(
          'presence:subscribe',
          { userIds },
          (ack?: { success: boolean; data?: { items?: PresenceStatus[] } }) => {
            resolve(ack?.success && ack.data?.items ? ack.data.items : []);
          },
        );
      });
    },
    emitHeartbeat: () => {
      if (socket.connected) {
        socket.emit('presence:heartbeat', {});
      }
    },
    disconnect: () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('connect_error', handleConnectError);
      socket.off('message:created', onMessageCreated);
      socket.off('message:updated', onMessageUpdated);
      socket.off('message:deleted', onMessageDeleted);
      socket.off('message:read', onMessageRead);
      socket.off('message:delivered', onMessageDelivered);
      socket.off('conversation:typing', onTyping);
      socket.off('conversation:blocked', onConversationBlocked);
      socket.off('presence:updated', onPresenceUpdated);
      socket.off('message_request:created', onReqCreated);
      socket.off('message_request:accepted', onReqAccepted);
      socket.off('message_request:declined', onReqDeclined);
      socket.off('message_request:cancelled', onReqCancelled);
      socket.off('message_request:expired', onReqExpired);
      socket.off('conversation:request_updated', onReqUpdated);
      release();
    },
  };
}
