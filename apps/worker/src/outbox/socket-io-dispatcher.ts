import type { ClaimedOutboxEvent, PrismaClient } from '@creatorconnect/database';
import {
  MessageCreatedV1PayloadSchema,
  type MessageCreatedV1Payload,
  MessageDeletedV1PayloadSchema,
  type MessageDeletedV1Payload,
  MessageUpdatedV1PayloadSchema,
  type MessageUpdatedV1Payload,
  ConversationDeliveredV1PayloadSchema,
  type ConversationDeliveredV1Payload,
  ConversationReadV1PayloadSchema,
  type ConversationReadV1Payload,
  ConversationRequestUpdatedV1PayloadSchema,
  type ConversationRequestUpdatedV1Payload,
  MessageRequestCreatedV1PayloadSchema,
  type MessageRequestCreatedV1Payload,
  MessageRequestAcceptedV1PayloadSchema,
  type MessageRequestAcceptedV1Payload,
  MessageRequestDeclinedV1PayloadSchema,
  type MessageRequestDeclinedV1Payload,
  MessageRequestCancelledV1PayloadSchema,
  type MessageRequestCancelledV1Payload,
  MessageRequestExpiredV1PayloadSchema,
  type MessageRequestExpiredV1Payload,
} from '@creatorconnect/contracts';
import { Value } from '@creatorconnect/validation';
import type { IEventDispatcher, DispatchResult } from './event-dispatcher.js';
import type { Logger } from 'pino';

/**
 * Minimal abstraction for any Socket.IO room emitter (Server, Namespace, BroadcastOperator, or Fake).
 */
export interface SocketIoRoomEmitter {
  to(room: string): {
    emit(event: string, ...args: unknown[]): boolean | void | Promise<unknown>;
  };
}

export interface SocketIoEventDispatcherOptions {
  emitter: SocketIoRoomEmitter;
  prisma?: PrismaClient | undefined;
  logger?: Logger | undefined;
}

/**
 * Known domain event types that are handled by other dispatchers in the composite pipeline
 * (e.g. BlockEvictionDispatcher or NotificationEventHandler) and should safely pass through
 * SocketIoEventDispatcher without attempting realtime Socket.IO emission.
 */
export const SOCKET_IO_PASSTHROUGH_EVENT_TYPES = new Set<string>([
  'user.block.created.v1',
  'user.block.removed.v1',
  'project.created.v1',
  'project.deliverable.submitted.v1',
  'project.deliverable.approved.v1',
  'project.deliverable.revision_requested.v1',
  'escrow.released.v1',
  'dispute.opened.v1',
  'dispute.status_updated.v1',
  'dispute.resolved.v1',
  'cancellation.requested.v1',
  'cancellation.decided.v1',
  'review.created.v1',
  'review.reported.v1',
  'review.moderated.v1',
  'invitation.created.v1',
  'invitation.accepted.v1',
  'invitation.declined.v1',
  'invitation.withdrawn.v1',
  'support.ticket.created.v1',
  'support.ticket.assigned.v1',
  'support.ticket.message.created.v1',
  'support.ticket.internal_note.created.v1',
  'support.ticket.status.changed.v1',
  'support.ticket.resolved.v1',
  'creator_collaboration.request.published.v1',
  'creator_collaboration.request.filled.v1',
  'creator_collaboration.request.closed.v1',
  'creator_collaboration.request.cancelled.v1',
  'creator_collaboration.interest.submitted.v1',
  'creator_collaboration.interest.shortlisted.v1',
  'creator_collaboration.interest.selected.v1',
  'creator_collaboration.interest.declined.v1',
]);

/**
 * Production-grade Socket.IO event dispatcher adapter for Transactional Outbox.
 * Fulfills Increment 8 & Increment 10C requirements:
 * 1. Preserves immutable event IDs, aggregate IDs, decimal-string sequences, and correlation metadata.
 * 2. Emits exclusively to authorized conversation room ('conversation:<id>'), never globally.
 * 3. Enforces authoritative bidirectional block verification prior to room fanout (Increment 10C).
 * 4. Validates event payload against versioned contract schema before fanout.
 * 5. Catches Redis adapter/transport errors and classifies them as transient for outbox retry.
 * 6. Does not mark events published independently of outbox processor.
 */
export class SocketIoEventDispatcher implements IEventDispatcher {
  private readonly emitter: SocketIoRoomEmitter;
  private readonly prisma: PrismaClient | undefined;
  private readonly logger: Logger | undefined;

  constructor(options: SocketIoEventDispatcherOptions) {
    this.emitter = options.emitter;
    this.prisma = options.prisma;
    this.logger = options.logger;
  }

  async dispatch(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const eventType = event.eventType ?? (event as any).event_type;
    const aggregateId = event.aggregateId ?? (event as any).aggregate_id;

    if (
      eventType === 'message_request.created.v1' ||
      eventType === 'message_request.accepted.v1' ||
      eventType === 'message_request.declined.v1' ||
      eventType === 'message_request.cancelled.v1' ||
      eventType === 'message_request.expired.v1'
    ) {
      return this.dispatchMessageRequestEvent(event, eventType, aggregateId);
    }

    if (
      eventType === 'conversation.delivered.v1' ||
      eventType === 'conversation.read.v1' ||
      eventType === 'conversation.request_updated.v1'
    ) {
      return this.dispatchConversationControlEvent(event, eventType);
    }

    // 1. Verify event type support
    if (
      eventType !== 'message.created.v1' &&
      eventType !== 'message.deleted.v1' &&
      eventType !== 'message.updated.v1'
    ) {
      if (SOCKET_IO_PASSTHROUGH_EVENT_TYPES.has(eventType)) {
        return { success: true };
      }
      return {
        success: false,
        error: `Unsupported outbox event type: ${eventType}`,
        isTransient: false,
      };
    }

    let room: string;
    let socketEvent: string;
    let livePayload: Record<string, unknown>;
    let actorId: string;
    let conversationId: string;
    let extraUserRooms: string[] = [];

    if (eventType === 'message.created.v1') {
      if (!Value.Check(MessageCreatedV1PayloadSchema, event.payload)) {
        const errors = Array.from(Value.Errors(MessageCreatedV1PayloadSchema, event.payload));
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message.created.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageCreatedV1Payload;
      conversationId = payload.conversationId;
      actorId = payload.senderId;
      room = `conversation:${payload.conversationId}`;
      socketEvent = 'message:created';
      extraUserRooms = (payload.recipientIds || []).map((uid) => `user:${uid}`);
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        messageId: payload.messageId,
        conversationId: payload.conversationId,
        senderId: payload.senderId,
        sequence: payload.sequence,
        clientMessageId: payload.clientMessageId,
        content: payload.content,
        attachmentCount: payload.attachmentCount,
        ...(payload.requestStatus ? { requestStatus: payload.requestStatus } : {}),
        ...(payload.lastMessagePreview ? { lastMessagePreview: payload.lastMessagePreview } : {}),
        createdAt: payload.createdAt,
      };
    } else if (eventType === 'message.deleted.v1') {
      if (!Value.Check(MessageDeletedV1PayloadSchema, event.payload)) {
        const errors = Array.from(Value.Errors(MessageDeletedV1PayloadSchema, event.payload));
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message.deleted.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageDeletedV1Payload;
      conversationId = payload.conversationId;
      actorId = payload.deletedBy;
      room = `conversation:${payload.conversationId}`;
      socketEvent = 'message:deleted';
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        messageId: payload.messageId,
        conversationId: payload.conversationId,
        deletedBy: payload.deletedBy,
        sequence: payload.sequence,
        deletedAt: payload.deletedAt,
      };
    } else {
      // message.updated.v1
      if (!Value.Check(MessageUpdatedV1PayloadSchema, event.payload)) {
        const errors = Array.from(Value.Errors(MessageUpdatedV1PayloadSchema, event.payload));
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message.updated.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageUpdatedV1Payload;
      conversationId = payload.conversationId;
      actorId = payload.senderId;
      room = `conversation:${payload.conversationId}`;
      socketEvent = 'message:updated';
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        messageId: payload.messageId,
        conversationId: payload.conversationId,
        senderId: payload.senderId,
        sequence: payload.sequence,
        content: payload.content,
        updatedAt: payload.updatedAt,
      };
    }

    // 2. Authoritative bidirectional block verification
    if (this.prisma) {
      const otherParticipants = await this.prisma.conversationParticipant.findMany({
        where: {
          conversationId,
          userId: { not: actorId },
          leftAt: null,
        },
        select: { userId: true },
      });

      for (const other of otherParticipants) {
        const isBlocked = await this.prisma.userBlock.findFirst({
          where: {
            OR: [
              { blockerId: actorId, blockedId: other.userId },
              { blockerId: other.userId, blockedId: actorId },
            ],
          },
        });

        if (isBlocked) {
          if (this.logger) {
            this.logger.warn(
              {
                eventId: event.id,
                conversationId,
                actorId,
                recipientId: other.userId,
              },
              'Protected realtime message delivery suppressed due to active bidirectional block',
            );
          }
          return { success: true };
        }
      }
    }

    // 3. Emit to conversation room (and user inbox rooms when applicable) through Socket.IO / Redis adapter
    try {
      const emitResult = this.emitter.to(room).emit(socketEvent, livePayload);
      if (emitResult && typeof (emitResult as Promise<unknown>).then === 'function') {
        await emitResult;
      }

      for (const userRoom of Array.from(new Set(extraUserRooms))) {
        const inboxRes = this.emitter.to(userRoom).emit(socketEvent, livePayload);
        if (inboxRes && typeof (inboxRes as Promise<unknown>).then === 'function') {
          await inboxRes;
        }
      }

      if (this.logger) {
        this.logger.debug(
          {
            eventId: event.id,
            conversationId,
            socketEvent,
            room,
          },
          `Successfully dispatched ${eventType} to Socket.IO room`,
        );
      }

      return { success: true };
    } catch (err: any) {
      if (this.logger) {
        this.logger.warn(
          {
            eventId: event.id,
            conversationId,
            error: err?.message,
          },
          'Socket.IO room dispatch failed (transient transport error)',
        );
      }

      return {
        success: false,
        error: err?.message || 'Socket.IO transport dispatch failed',
        isTransient: true,
      };
    }
  }

  private async dispatchMessageRequestEvent(
    event: ClaimedOutboxEvent,
    eventType: string,
    aggregateId: string,
  ): Promise<DispatchResult> {
    let socketEvent: string;
    let livePayload: Record<string, unknown>;
    let targetRooms: string[];
    let senderId: string;
    let recipientId: string;
    let requestId: string;

    if (eventType === 'message_request.created.v1') {
      if (!Value.Check(MessageRequestCreatedV1PayloadSchema, event.payload)) {
        const errors = Array.from(
          Value.Errors(MessageRequestCreatedV1PayloadSchema, event.payload),
        );
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message_request.created.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageRequestCreatedV1Payload;
      requestId = payload.requestId;
      senderId = payload.senderId;
      recipientId = payload.recipientId;
      socketEvent = 'message_request:created';
      // Deliver to recipient's private user room
      targetRooms = [`user:${payload.recipientId}`];
      // CRITICAL PRIVACY: Do NOT leak initialMessage into realtime notification!
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        requestId: payload.requestId,
        senderId: payload.senderId,
        recipientId: payload.recipientId,
        expiresAt: payload.expiresAt,
        createdAt: payload.createdAt,
      };
    } else if (eventType === 'message_request.accepted.v1') {
      if (!Value.Check(MessageRequestAcceptedV1PayloadSchema, event.payload)) {
        const errors = Array.from(
          Value.Errors(MessageRequestAcceptedV1PayloadSchema, event.payload),
        );
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message_request.accepted.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageRequestAcceptedV1Payload;
      requestId = payload.requestId;
      senderId = payload.senderId;
      recipientId = payload.recipientId;
      socketEvent = 'message_request:accepted';
      // Deliver to both sender and recipient private user rooms
      targetRooms = [`user:${payload.senderId}`, `user:${payload.recipientId}`];
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        requestId: payload.requestId,
        senderId: payload.senderId,
        recipientId: payload.recipientId,
        conversationId: payload.conversationId,
        acceptedAt: payload.acceptedAt,
      };
    } else if (eventType === 'message_request.declined.v1') {
      if (!Value.Check(MessageRequestDeclinedV1PayloadSchema, event.payload)) {
        const errors = Array.from(
          Value.Errors(MessageRequestDeclinedV1PayloadSchema, event.payload),
        );
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message_request.declined.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageRequestDeclinedV1Payload;
      requestId = payload.requestId;
      senderId = payload.senderId;
      recipientId = payload.recipientId;
      socketEvent = 'message_request:declined';
      targetRooms = [`user:${payload.senderId}`, `user:${payload.recipientId}`];
      // Do not leak decline reason into notification payloads
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        requestId: payload.requestId,
        senderId: payload.senderId,
        recipientId: payload.recipientId,
        declinedAt: payload.declinedAt,
      };
    } else if (eventType === 'message_request.cancelled.v1') {
      if (!Value.Check(MessageRequestCancelledV1PayloadSchema, event.payload)) {
        const errors = Array.from(
          Value.Errors(MessageRequestCancelledV1PayloadSchema, event.payload),
        );
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message_request.cancelled.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageRequestCancelledV1Payload;
      requestId = payload.requestId;
      senderId = payload.senderId;
      recipientId = payload.recipientId;
      socketEvent = 'message_request:cancelled';
      targetRooms = [`user:${payload.recipientId}`, `user:${payload.senderId}`];
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        requestId: payload.requestId,
        senderId: payload.senderId,
        recipientId: payload.recipientId,
        cancelledAt: payload.cancelledAt,
      };
    } else {
      // message_request.expired.v1
      if (!Value.Check(MessageRequestExpiredV1PayloadSchema, event.payload)) {
        const errors = Array.from(
          Value.Errors(MessageRequestExpiredV1PayloadSchema, event.payload),
        );
        const errorDetail = errors.map((e) => `${e.path}: ${e.message}`).join(', ');
        return {
          success: false,
          error: `Invalid message_request.expired.v1 payload schema: ${errorDetail}`,
          isTransient: false,
        };
      }
      const payload = event.payload as MessageRequestExpiredV1Payload;
      requestId = payload.requestId;
      senderId = payload.senderId;
      recipientId = payload.recipientId;
      socketEvent = 'message_request:expired';
      targetRooms = [`user:${payload.senderId}`, `user:${payload.recipientId}`];
      livePayload = {
        eventId: event.id,
        eventType,
        aggregateId,
        requestId: payload.requestId,
        senderId: payload.senderId,
        recipientId: payload.recipientId,
        expiredAt: payload.expiredAt,
      };
    }

    // Authoritative bidirectional block verification
    if (this.prisma) {
      const isBlocked = await this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: senderId, blockedId: recipientId },
            { blockerId: recipientId, blockedId: senderId },
          ],
        },
      });

      if (isBlocked) {
        if (this.logger) {
          this.logger.warn(
            {
              eventId: event.id,
              requestId,
              senderId,
              recipientId,
            },
            'Protected message request realtime delivery suppressed due to active bidirectional block',
          );
        }
        return { success: true };
      }
    }

    // Emit to authorized private user rooms ('user:<userId>')
    try {
      const distinctRooms = Array.from(new Set(targetRooms));
      for (const room of distinctRooms) {
        const emitResult = this.emitter.to(room).emit(socketEvent, livePayload);
        if (emitResult && typeof (emitResult as Promise<unknown>).then === 'function') {
          await emitResult;
        }
      }

      if (this.logger) {
        this.logger.debug(
          {
            eventId: event.id,
            requestId,
            socketEvent,
            rooms: distinctRooms,
          },
          `Successfully dispatched ${eventType} to Socket.IO user rooms`,
        );
      }

      return { success: true };
    } catch (err: any) {
      if (this.logger) {
        this.logger.warn(
          {
            eventId: event.id,
            requestId,
            error: err?.message,
          },
          'Socket.IO user room dispatch failed (transient transport error)',
        );
      }

      return {
        success: false,
        error: err?.message || 'Socket.IO user room transport dispatch failed',
        isTransient: true,
      };
    }
  }

  private async dispatchConversationControlEvent(
    event: ClaimedOutboxEvent,
    eventType: string,
  ): Promise<DispatchResult> {
    try {
      if (eventType === 'conversation.delivered.v1') {
        if (!Value.Check(ConversationDeliveredV1PayloadSchema, event.payload)) {
          return {
            success: false,
            error: 'Invalid conversation.delivered.v1 payload schema',
            isTransient: false,
          };
        }
        const p = event.payload as ConversationDeliveredV1Payload;
        const rooms = Array.from(
          new Set([
            `conversation:${p.conversationId}`,
            ...(p.notifyUserIds || []).map((id) => `user:${id}`),
          ]),
        );
        const body = {
          conversationId: p.conversationId,
          userId: p.userId,
          sequence: p.sequence,
          deliveredAt: p.deliveredAt,
        };
        for (const r of rooms) {
          const res = this.emitter.to(r).emit('message:delivered', body);
          if (res && typeof (res as Promise<unknown>).then === 'function') await res;
        }
        return { success: true };
      }

      if (eventType === 'conversation.read.v1') {
        if (!Value.Check(ConversationReadV1PayloadSchema, event.payload)) {
          return {
            success: false,
            error: 'Invalid conversation.read.v1 payload schema',
            isTransient: false,
          };
        }
        const p = event.payload as ConversationReadV1Payload;
        if (p.suppressBroadcast) {
          return { success: true };
        }
        const rooms = Array.from(
          new Set([
            `conversation:${p.conversationId}`,
            ...(p.notifyUserIds || []).map((id) => `user:${id}`),
          ]),
        );
        const body = {
          conversationId: p.conversationId,
          userId: p.userId,
          sequence: p.sequence,
          readAt: p.readAt,
        };
        for (const r of rooms) {
          const res = this.emitter.to(r).emit('message:read', body);
          if (res && typeof (res as Promise<unknown>).then === 'function') await res;
        }
        return { success: true };
      }

      if (!Value.Check(ConversationRequestUpdatedV1PayloadSchema, event.payload)) {
        return {
          success: false,
          error: 'Invalid conversation.request_updated.v1 payload schema',
          isTransient: false,
        };
      }
      const p = event.payload as ConversationRequestUpdatedV1Payload;
      const rooms = Array.from(
        new Set([
          `conversation:${p.conversationId}`,
          ...(p.notifyUserIds || []).map((id) => `user:${id}`),
        ]),
      );
      for (const r of rooms) {
        const res = this.emitter.to(r).emit('conversation:request_updated', p);
        if (res && typeof (res as Promise<unknown>).then === 'function') await res;
      }
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'Socket.IO conversation control dispatch failed',
        isTransient: true,
      };
    }
  }
}
