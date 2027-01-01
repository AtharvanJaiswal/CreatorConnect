import { Type, type Static } from '@sinclair/typebox';
import { UuidSchema, IsoDateTimeSchema, SequenceStringSchema } from '@creatorconnect/validation';

// ==============================================================================
// Enums & Literal Schemas
// ==============================================================================

export const ConversationTypeSchema = Type.Union([Type.Literal('DIRECT'), Type.Literal('GROUP')]);
export type ConversationType = Static<typeof ConversationTypeSchema>;

export const ConversationRequestStatusSchema = Type.Union([
  Type.Literal('NONE'),
  Type.Literal('REQUEST_PENDING'),
  Type.Literal('ACCEPTED'),
  Type.Literal('DECLINED'),
]);
export type ConversationRequestStatus = Static<typeof ConversationRequestStatusSchema>;

export const ConversationBucketSchema = Type.Union([
  Type.Literal('inbox'),
  Type.Literal('requests'),
  Type.Literal('all'),
]);
export type ConversationBucket = Static<typeof ConversationBucketSchema>;

export const MessageDeliveryStatusSchema = Type.Union([
  Type.Literal('SENT'),
  Type.Literal('DELIVERED'),
  Type.Literal('READ'),
]);
export type MessageDeliveryStatus = Static<typeof MessageDeliveryStatusSchema>;

export const PresenceStatusSchema = Type.Object({
  userId: UuidSchema,
  isOnline: Type.Boolean(),
  lastSeenAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
});
export type PresenceStatus = Static<typeof PresenceStatusSchema>;

export const BulkPresenceQuerySchema = Type.Object({
  userIds: Type.String({
    minLength: 36,
    maxLength: 2048,
    description: 'Comma-separated list of target user UUIDs (max 50)',
  }),
});
export type BulkPresenceQuery = Static<typeof BulkPresenceQuerySchema>;

export const BulkPresenceResponseSchema = Type.Object({
  items: Type.Array(PresenceStatusSchema),
});
export type BulkPresenceResponse = Static<typeof BulkPresenceResponseSchema>;

export const UpdateMessagingPrivacyInputSchema = Type.Object({
  showOnlineStatus: Type.Optional(Type.Boolean()),
  readReceiptsEnabled: Type.Optional(Type.Boolean()),
});
export type UpdateMessagingPrivacyInput = Static<typeof UpdateMessagingPrivacyInputSchema>;

export const MessagingPrivacyResponseSchema = Type.Object({
  userId: UuidSchema,
  showOnlineStatus: Type.Boolean(),
  readReceiptsEnabled: Type.Boolean(),
});
export type MessagingPrivacyResponse = Static<typeof MessagingPrivacyResponseSchema>;

export const DeclineConversationInputSchema = Type.Object({
  reason: Type.Optional(Type.String({ maxLength: 255 })),
  block: Type.Optional(Type.Boolean()),
});
export type DeclineConversationInput = Static<typeof DeclineConversationInputSchema>;

export const ParticipantRoleSchema = Type.Union([Type.Literal('MEMBER'), Type.Literal('ADMIN')]);
export type ParticipantRole = Static<typeof ParticipantRoleSchema>;

export const MessageStatusSchema = Type.Union([
  Type.Literal('SENT'),
  Type.Literal('EDITED'),
  Type.Literal('DELETED'),
]);
export type MessageStatus = Static<typeof MessageStatusSchema>;

export const ReportCategorySchema = Type.Union([
  Type.Literal('SPAM'),
  Type.Literal('HARASSMENT'),
  Type.Literal('ABUSE'),
  Type.Literal('SCAM'),
  Type.Literal('INAPPROPRIATE_CONTENT'),
  Type.Literal('MALICIOUS_FILE'),
  Type.Literal('OTHER'),
]);
export type ReportCategory = Static<typeof ReportCategorySchema>;

export const ReportStatusSchema = Type.Union([
  Type.Literal('PENDING'),
  Type.Literal('INVESTIGATING'),
  Type.Literal('RESOLVED'),
  Type.Literal('DISMISSED'),
]);
export type ReportStatus = Static<typeof ReportStatusSchema>;

export const ReportTargetTypeSchema = Type.Union([
  Type.Literal('USER'),
  Type.Literal('MESSAGE'),
  Type.Literal('ASSIGNMENT'),
  Type.Literal('COMMUNITY_POST'),
  Type.Literal('COMMUNITY_COMMENT'),
  Type.Literal('COMMUNITY_EVENT'),
  Type.Literal('COMMUNITY'),
  Type.Literal('CREATOR_COLLABORATION_REQUEST'),
]);
export type ReportTargetType = Static<typeof ReportTargetTypeSchema>;

// ==============================================================================
// Sequence & Keyset Cursor Utilities
// ==============================================================================

export { SequenceStringSchema };

export const MessageCursorSchema = Type.String({
  minLength: 1,
  maxLength: 512,
  description: 'Opaque base64/base64url cursor pointer for keyset pagination',
});
export type MessageCursor = Static<typeof MessageCursorSchema>;

export interface DecodedMessageCursor {
  sequence: string;
}

/**
 * Encodes a monotonic message sequence into an opaque base64url cursor string.
 */
export function encodeMessageCursor(sequence: string | bigint | number): string {
  const seqStr = typeof sequence === 'bigint' ? sequence.toString() : String(sequence);
  if (!/^[0-9]+$/.test(seqStr) || seqStr.length > 20) {
    throw new Error(`Invalid sequence for cursor encoding: ${seqStr}`);
  }
  return Buffer.from(JSON.stringify({ s: seqStr }), 'utf-8').toString('base64url');
}

/**
 * Decodes and validates an opaque keyset pagination cursor into its monotonic sequence.
 * Returns null if the cursor is malformed, not base64, or lacks a valid sequence string.
 */
export function decodeMessageCursor(cursor: string): DecodedMessageCursor | null {
  if (!cursor || typeof cursor !== 'string' || cursor.length > 512) {
    return null;
  }
  try {
    const normalized = cursor.replace(/-/g, '+').replace(/_/g, '/');
    const raw = Buffer.from(normalized, 'base64').toString('utf-8');

    // Attempt JSON parse { s: "..." } or { sequence: "..." } or raw number/string
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null) {
        const s = parsed.s ?? parsed.sequence;
        if (typeof s === 'string' && /^[0-9]+$/.test(s) && s.length <= 20) {
          return { sequence: s };
        }
        if (
          typeof s === 'number' &&
          Number.isInteger(s) &&
          s >= 0 &&
          s <= Number.MAX_SAFE_INTEGER
        ) {
          return { sequence: String(s) };
        }
      } else if (
        typeof parsed === 'number' &&
        Number.isInteger(parsed) &&
        parsed >= 0 &&
        parsed <= Number.MAX_SAFE_INTEGER
      ) {
        return { sequence: String(parsed) };
      } else if (typeof parsed === 'string' && /^[0-9]+$/.test(parsed) && parsed.length <= 20) {
        return { sequence: parsed };
      }
    } catch {
      // Fallback: direct decimal string encoding
      if (/^[0-9]+$/.test(raw) && raw.length <= 20) {
        return { sequence: raw };
      }
    }
    return null;
  } catch {
    return null;
  }
}

// ==============================================================================
// Direct Conversations
// ==============================================================================

export const CreateDirectConversationInputSchema = Type.Object({
  recipientId: UuidSchema,
  assignmentId: Type.Optional(UuidSchema),
  applicationId: Type.Optional(UuidSchema),
  collaborationRequestId: Type.Optional(UuidSchema),
});
export type CreateDirectConversationInput = Static<typeof CreateDirectConversationInputSchema>;

export const ConversationParticipantProfileSchema = Type.Object({
  displayName: Type.String(),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  role: Type.Optional(Type.String()),
  location: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  isVerified: Type.Optional(Type.Boolean()),
});
export type ConversationParticipantProfile = Static<typeof ConversationParticipantProfileSchema>;

export const ConversationParticipantResponseSchema = Type.Object({
  id: UuidSchema,
  conversationId: UuidSchema,
  userId: UuidSchema,
  role: ParticipantRoleSchema,
  lastReadSequence: SequenceStringSchema,
  lastDeliveredSequence: Type.Optional(SequenceStringSchema),
  lastDeliveredAt: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
  lastReadAt: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
  mutedUntil: Type.Union([IsoDateTimeSchema, Type.Null()]),
  leftAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  joinedAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  profile: Type.Optional(ConversationParticipantProfileSchema),
});
export type ConversationParticipantResponse = Static<typeof ConversationParticipantResponseSchema>;

export const DirectConversationResponseSchema = Type.Object({
  id: UuidSchema,
  type: ConversationTypeSchema,
  title: Type.Union([Type.String({ maxLength: 150 }), Type.Null()]),
  assignmentId: Type.Union([UuidSchema, Type.Null()]),
  applicationId: Type.Union([UuidSchema, Type.Null()]),
  collaborationRequestId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  currentSequence: SequenceStringSchema,
  lastMessageAt: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
  lastMessagePreview: Type.Optional(Type.Union([Type.String({ maxLength: 200 }), Type.Null()])),
  lastMessageSenderId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  requestStatus: Type.Optional(ConversationRequestStatusSchema),
  initiatedById: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  respondedAt: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
  requestMessageCount: Type.Optional(Type.Integer({ minimum: 0 })),
  peerPresence: Type.Optional(Type.Union([PresenceStatusSchema, Type.Null()])),
  participants: Type.Array(ConversationParticipantResponseSchema),
  unreadCount: Type.Optional(Type.Integer({ minimum: 0 })),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type DirectConversationResponse = Static<typeof DirectConversationResponseSchema>;

export const ListConversationsQuerySchema = Type.Object({
  bucket: Type.Optional(ConversationBucketSchema),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 20 })),
  cursor: Type.Optional(Type.String({ minLength: 1, maxLength: 512 })),
});
export type ListConversationsQuery = Static<typeof ListConversationsQuerySchema>;

export const ListConversationsResponseSchema = Type.Object({
  items: Type.Array(DirectConversationResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type ListConversationsResponse = Static<typeof ListConversationsResponseSchema>;

// ==============================================================================
// Messages & Attachments
// ==============================================================================

export const MessageAttachmentResponseSchema = Type.Object({
  id: UuidSchema,
  messageId: UuidSchema,
  mediaAssetId: UuidSchema,
  position: Type.Optional(Type.Integer({ minimum: 0 })),
  mediaType: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  mimeType: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  fileName: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  sizeBytes: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  width: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  height: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  durationMs: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  downloadUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  thumbnailUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  previewUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  expiresInSeconds: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  createdAt: IsoDateTimeSchema,
});
export type MessageAttachmentResponse = Static<typeof MessageAttachmentResponseSchema>;

export const SendMessageInputSchema = Type.Union([
  Type.Object({
    clientMessageId: UuidSchema,
    content: Type.String({ minLength: 1, maxLength: 5000 }),
    mediaAssetIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
    attachmentIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
  }),
  Type.Object({
    clientMessageId: UuidSchema,
    content: Type.Optional(Type.String({ maxLength: 5000 })),
    mediaAssetIds: Type.Array(UuidSchema, { minItems: 1, maxItems: 5 }),
    attachmentIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
  }),
  Type.Object({
    clientMessageId: UuidSchema,
    content: Type.Optional(Type.String({ maxLength: 5000 })),
    mediaAssetIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
    attachmentIds: Type.Array(UuidSchema, { minItems: 1, maxItems: 5 }),
  }),
]);
export type SendMessageInput = Static<typeof SendMessageInputSchema>;

export const EditMessageInputSchema = Type.Object({
  content: Type.String({ minLength: 1, maxLength: 5000 }),
});
export type EditMessageInput = Static<typeof EditMessageInputSchema>;

export const MessageResponseSchema = Type.Object({
  id: UuidSchema,
  conversationId: UuidSchema,
  senderId: UuidSchema,
  senderAvatarUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  sequence: SequenceStringSchema,
  clientMessageId: Type.String({ minLength: 1, maxLength: 64 }),
  content: Type.String(),
  status: MessageStatusSchema,
  deliveryStatus: Type.Optional(MessageDeliveryStatusSchema),
  attachments: Type.Array(MessageAttachmentResponseSchema),
  deletedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type MessageResponse = Static<typeof MessageResponseSchema>;

export const ListMessagesQuerySchema = Type.Object({
  cursor: Type.Optional(MessageCursorSchema),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 50 })),
  direction: Type.Optional(
    Type.Union([Type.Literal('prev'), Type.Literal('next')], { default: 'prev' }),
  ),
});
export type ListMessagesQuery = Static<typeof ListMessagesQuerySchema>;

export const ListMessagesResponseSchema = Type.Object({
  items: Type.Array(MessageResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type ListMessagesResponse = Static<typeof ListMessagesResponseSchema>;

export const MarkReadInputSchema = Type.Object({
  sequence: SequenceStringSchema,
});
export type MarkReadInput = Static<typeof MarkReadInputSchema>;

export const MarkReadResponseSchema = Type.Object({
  conversationId: UuidSchema,
  lastReadSequence: SequenceStringSchema,
  updatedAt: IsoDateTimeSchema,
});
export type MarkReadResponse = Static<typeof MarkReadResponseSchema>;

export const MarkDeliveredInputSchema = Type.Object({
  sequence: SequenceStringSchema,
});
export type MarkDeliveredInput = Static<typeof MarkDeliveredInputSchema>;

export const MarkDeliveredResponseSchema = Type.Object({
  conversationId: UuidSchema,
  lastDeliveredSequence: SequenceStringSchema,
  updatedAt: IsoDateTimeSchema,
});
export type MarkDeliveredResponse = Static<typeof MarkDeliveredResponseSchema>;

// ==============================================================================
// Recipient Discovery
// ==============================================================================

export const RecipientSearchQuerySchema = Type.Object({
  query: Type.String({ minLength: 1, maxLength: 100 }),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 20 })),
});
export type RecipientSearchQuery = Static<typeof RecipientSearchQuerySchema>;

export const RecipientProfileSchema = Type.Object({
  id: UuidSchema,
  displayName: Type.String(),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  role: Type.Optional(Type.String()),
  isVerified: Type.Boolean(),
});
export type RecipientProfile = Static<typeof RecipientProfileSchema>;

export const RecipientSearchResponseSchema = Type.Object({
  items: Type.Array(RecipientProfileSchema),
});
export type RecipientSearchResponse = Static<typeof RecipientSearchResponseSchema>;

// ==============================================================================
// Socket.IO Real-time Messaging Payloads
// ==============================================================================

export const SocketMessageSendPayloadSchema = Type.Object({
  conversationId: UuidSchema,
  clientMessageId: UuidSchema,
  content: Type.Optional(Type.String({ maxLength: 5000 })),
  mediaAssetIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
  attachmentIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
});
export type SocketMessageSendPayload = Static<typeof SocketMessageSendPayloadSchema>;

export const SocketMessageDeliveredPayloadSchema = Type.Object({
  conversationId: UuidSchema,
  sequence: SequenceStringSchema,
});
export type SocketMessageDeliveredPayload = Static<typeof SocketMessageDeliveredPayloadSchema>;

export const SocketMessageReadPayloadSchema = Type.Object({
  conversationId: UuidSchema,
  sequence: SequenceStringSchema,
});
export type SocketMessageReadPayload = Static<typeof SocketMessageReadPayloadSchema>;

export const SocketTypingPayloadSchema = Type.Object({
  conversationId: UuidSchema,
  isTyping: Type.Boolean(),
});
export type SocketTypingPayload = Static<typeof SocketTypingPayloadSchema>;

export const SocketDeliveryReceiptBroadcastSchema = Type.Object({
  conversationId: UuidSchema,
  userId: UuidSchema,
  sequence: SequenceStringSchema,
  deliveredAt: IsoDateTimeSchema,
});
export type SocketDeliveryReceiptBroadcast = Static<typeof SocketDeliveryReceiptBroadcastSchema>;

export const SocketReadReceiptBroadcastSchema = Type.Object({
  conversationId: UuidSchema,
  userId: UuidSchema,
  sequence: SequenceStringSchema,
  readAt: IsoDateTimeSchema,
});
export type SocketReadReceiptBroadcast = Static<typeof SocketReadReceiptBroadcastSchema>;

export const SocketTypingBroadcastSchema = Type.Object({
  conversationId: UuidSchema,
  userId: UuidSchema,
  isTyping: Type.Boolean(),
  timestamp: IsoDateTimeSchema,
});
export type SocketTypingBroadcast = Static<typeof SocketTypingBroadcastSchema>;

// ==============================================================================
// User Blocks
// ==============================================================================

export const UserBlockBodyInputSchema = Type.Object({
  reason: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
});
export type UserBlockBodyInput = Static<typeof UserBlockBodyInputSchema>;

export const CreateBlockInputSchema = Type.Object({
  targetUserId: UuidSchema,
  reason: Type.Optional(Type.String({ minLength: 1, maxLength: 255 })),
});
export type CreateBlockInput = Static<typeof CreateBlockInputSchema>;

export const UserBlockResponseSchema = Type.Object({
  id: UuidSchema,
  blockerId: UuidSchema,
  blockedId: UuidSchema,
  reason: Type.Union([Type.String({ maxLength: 255 }), Type.Null()]),
  createdAt: IsoDateTimeSchema,
});
export type UserBlockResponse = Static<typeof UserBlockResponseSchema>;

export const ListBlocksQuerySchema = Type.Object({
  cursor: Type.Optional(Type.String({ minLength: 1, maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
});
export type ListBlocksQuery = Static<typeof ListBlocksQuerySchema>;

export const ListBlocksResponseSchema = Type.Object({
  items: Type.Array(UserBlockResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type ListBlocksResponse = Static<typeof ListBlocksResponseSchema>;

// ==============================================================================
// Abuse Reports
// ==============================================================================

export const CreateReportInputSchema = Type.Object({
  targetType: ReportTargetTypeSchema,
  targetId: UuidSchema,
  conversationId: Type.Optional(UuidSchema),
  category: ReportCategorySchema,
  details: Type.String({ minLength: 10, maxLength: 5000 }),
  blockUser: Type.Optional(Type.Boolean()),
});
export type CreateReportInput = Static<typeof CreateReportInputSchema>;

export const ReportResponseSchema = Type.Object({
  id: UuidSchema,
  reporterId: UuidSchema,
  targetType: ReportTargetTypeSchema,
  targetId: UuidSchema,
  conversationId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  category: ReportCategorySchema,
  details: Type.String(),
  status: ReportStatusSchema,
  blockedUser: Type.Optional(Type.Boolean()),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ReportResponse = Static<typeof ReportResponseSchema>;

// ==============================================================================
// Message Attachments Download
// ==============================================================================

export const AttachmentDownloadParamsSchema = Type.Object({
  conversationId: UuidSchema,
  attachmentId: UuidSchema,
});
export type AttachmentDownloadParams = Static<typeof AttachmentDownloadParamsSchema>;

export const AttachmentDownloadResponseSchema = Type.Object({
  attachmentId: UuidSchema,
  mediaAssetId: UuidSchema,
  fileName: Type.String(),
  fileSize: Type.Integer(),
  mimeType: Type.String(),
  downloadUrl: Type.String(),
  expiresInSeconds: Type.Integer(),
});
export type AttachmentDownloadResponse = Static<typeof AttachmentDownloadResponseSchema>;

// ==============================================================================
// Outbox & Domain Events
// ==============================================================================

export const MessageCreatedV1PayloadSchema = Type.Object({
  messageId: UuidSchema,
  conversationId: UuidSchema,
  senderId: UuidSchema,
  sequence: SequenceStringSchema,
  clientMessageId: Type.String({ minLength: 1, maxLength: 64 }),
  content: Type.String(),
  attachmentCount: Type.Integer({ minimum: 0 }),
  requestStatus: Type.Optional(ConversationRequestStatusSchema),
  lastMessagePreview: Type.Optional(Type.String()),
  recipientIds: Type.Optional(Type.Array(UuidSchema)),
  createdAt: IsoDateTimeSchema,
});
export type MessageCreatedV1Payload = Static<typeof MessageCreatedV1PayloadSchema>;

export const ConversationDeliveredV1PayloadSchema = Type.Object({
  conversationId: UuidSchema,
  userId: UuidSchema,
  sequence: SequenceStringSchema,
  deliveredAt: IsoDateTimeSchema,
  notifyUserIds: Type.Optional(Type.Array(UuidSchema)),
});
export type ConversationDeliveredV1Payload = Static<typeof ConversationDeliveredV1PayloadSchema>;

export const ConversationReadV1PayloadSchema = Type.Object({
  conversationId: UuidSchema,
  userId: UuidSchema,
  sequence: SequenceStringSchema,
  readAt: IsoDateTimeSchema,
  notifyUserIds: Type.Optional(Type.Array(UuidSchema)),
  suppressBroadcast: Type.Optional(Type.Boolean()),
});
export type ConversationReadV1Payload = Static<typeof ConversationReadV1PayloadSchema>;

export const ConversationRequestUpdatedV1PayloadSchema = Type.Object({
  conversationId: UuidSchema,
  actorId: UuidSchema,
  initiatedById: Type.Union([UuidSchema, Type.Null()]),
  requestStatus: ConversationRequestStatusSchema,
  respondedAt: IsoDateTimeSchema,
  notifyUserIds: Type.Optional(Type.Array(UuidSchema)),
});
export type ConversationRequestUpdatedV1Payload = Static<
  typeof ConversationRequestUpdatedV1PayloadSchema
>;

export const MessageDeletedV1PayloadSchema = Type.Object({
  messageId: UuidSchema,
  conversationId: UuidSchema,
  deletedBy: UuidSchema,
  sequence: SequenceStringSchema,
  deletedAt: IsoDateTimeSchema,
});
export type MessageDeletedV1Payload = Static<typeof MessageDeletedV1PayloadSchema>;

export const MessageUpdatedV1PayloadSchema = Type.Object({
  messageId: UuidSchema,
  conversationId: UuidSchema,
  senderId: UuidSchema,
  sequence: SequenceStringSchema,
  content: Type.String(),
  updatedAt: IsoDateTimeSchema,
});
export type MessageUpdatedV1Payload = Static<typeof MessageUpdatedV1PayloadSchema>;

export const UserBlockCreatedV1PayloadSchema = Type.Object({
  blockId: UuidSchema,
  blockerId: UuidSchema,
  blockedId: UuidSchema,
  reason: Type.Union([Type.String({ maxLength: 255 }), Type.Null()]),
  createdAt: IsoDateTimeSchema,
});
export type UserBlockCreatedV1Payload = Static<typeof UserBlockCreatedV1PayloadSchema>;

export const UserBlockRemovedV1PayloadSchema = Type.Object({
  blockerId: UuidSchema,
  blockedId: UuidSchema,
  removedAt: IsoDateTimeSchema,
});
export type UserBlockRemovedV1Payload = Static<typeof UserBlockRemovedV1PayloadSchema>;

export const OutboxStatusSchema = Type.Union([
  Type.Literal('PENDING'),
  Type.Literal('PROCESSING'),
  Type.Literal('PUBLISHED'),
  Type.Literal('FAILED'),
  Type.Literal('DEAD_LETTER'),
]);
export type OutboxStatus = Static<typeof OutboxStatusSchema>;

export const OutboxEventEnvelopeSchema = Type.Object({
  id: UuidSchema,
  eventType: Type.String(),
  aggregateType: Type.String(),
  aggregateId: UuidSchema,
  payload: Type.Record(Type.String(), Type.Unknown()),
  status: OutboxStatusSchema,
  attempts: Type.Integer({ minimum: 0 }),
  nextAttemptAt: IsoDateTimeSchema,
  lastError: Type.Union([Type.String(), Type.Null()]),
  publishedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
});
export type OutboxEventEnvelope = Static<typeof OutboxEventEnvelopeSchema>;

// ==============================================================================
// Phase 19F Message Requests
// ==============================================================================

export const MessageRequestStatusSchema = Type.Union([
  Type.Literal('PENDING'),
  Type.Literal('ACCEPTED'),
  Type.Literal('DECLINED'),
  Type.Literal('EXPIRED'),
  Type.Literal('CANCELLED'),
]);
export type MessageRequestStatus = Static<typeof MessageRequestStatusSchema>;

export const CreateMessageRequestInputSchema = Type.Object({
  recipientId: UuidSchema,
  initialMessage: Type.String({
    minLength: 1,
    maxLength: 500,
    description: 'Initial plain-text introductory message (max 500 characters, no attachments)',
  }),
});
export type CreateMessageRequestInput = Static<typeof CreateMessageRequestInputSchema>;

export const DeclineMessageRequestInputSchema = Type.Object({
  reason: Type.Optional(Type.String({ maxLength: 255 })),
});
export type DeclineMessageRequestInput = Static<typeof DeclineMessageRequestInputSchema>;

export const MessageRequestResponseSchema = Type.Object({
  id: UuidSchema,
  senderId: UuidSchema,
  recipientId: UuidSchema,
  conversationId: Type.Union([UuidSchema, Type.Null()]),
  initialMessage: Type.String(),
  status: MessageRequestStatusSchema,
  declinedReason: Type.Union([Type.String(), Type.Null()]),
  expiresAt: IsoDateTimeSchema,
  respondedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  senderProfile: Type.Optional(ConversationParticipantProfileSchema),
});
export type MessageRequestResponse = Static<typeof MessageRequestResponseSchema>;

export const AcceptMessageRequestResponseSchema = Type.Object({
  request: MessageRequestResponseSchema,
  conversation: DirectConversationResponseSchema,
});
export type AcceptMessageRequestResponse = Static<typeof AcceptMessageRequestResponseSchema>;

export const ListMessageRequestsQuerySchema = Type.Object({
  direction: Type.Optional(Type.Union([Type.Literal('incoming'), Type.Literal('outgoing')])),
  status: Type.Optional(MessageRequestStatusSchema),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  cursor: Type.Optional(Type.String({ minLength: 1, maxLength: 512 })),
});
export type ListMessageRequestsQuery = Static<typeof ListMessageRequestsQuerySchema>;

export const ListMessageRequestsResponseSchema = Type.Object({
  items: Type.Array(MessageRequestResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type ListMessageRequestsResponse = Static<typeof ListMessageRequestsResponseSchema>;

export const MessageRequestCreatedV1PayloadSchema = Type.Object({
  requestId: UuidSchema,
  senderId: UuidSchema,
  recipientId: UuidSchema,
  initialMessage: Type.String(),
  expiresAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
});
export type MessageRequestCreatedV1Payload = Static<typeof MessageRequestCreatedV1PayloadSchema>;

export const MessageRequestAcceptedV1PayloadSchema = Type.Object({
  requestId: UuidSchema,
  senderId: UuidSchema,
  recipientId: UuidSchema,
  conversationId: UuidSchema,
  acceptedAt: IsoDateTimeSchema,
});
export type MessageRequestAcceptedV1Payload = Static<typeof MessageRequestAcceptedV1PayloadSchema>;

export const MessageRequestDeclinedV1PayloadSchema = Type.Object({
  requestId: UuidSchema,
  senderId: UuidSchema,
  recipientId: UuidSchema,
  declinedAt: IsoDateTimeSchema,
  reason: Type.Union([Type.String(), Type.Null()]),
});
export type MessageRequestDeclinedV1Payload = Static<typeof MessageRequestDeclinedV1PayloadSchema>;

export const MessageRequestCancelledV1PayloadSchema = Type.Object({
  requestId: UuidSchema,
  senderId: UuidSchema,
  recipientId: UuidSchema,
  cancelledAt: IsoDateTimeSchema,
});
export type MessageRequestCancelledV1Payload = Static<
  typeof MessageRequestCancelledV1PayloadSchema
>;

export const MessageRequestExpiredV1PayloadSchema = Type.Object({
  requestId: UuidSchema,
  senderId: UuidSchema,
  recipientId: UuidSchema,
  expiredAt: IsoDateTimeSchema,
});
export type MessageRequestExpiredV1Payload = Static<typeof MessageRequestExpiredV1PayloadSchema>;

// ==============================================================================
// Messaging Error Codes & Constants
// ==============================================================================

export const MessagingErrorCode = {
  USER_BLOCKED: 'USER_BLOCKED',
  CONVERSATION_NOT_FOUND: 'CONVERSATION_NOT_FOUND',
  NOT_CONVERSATION_PARTICIPANT: 'NOT_CONVERSATION_PARTICIPANT',
  INVALID_MESSAGE_CURSOR: 'INVALID_MESSAGE_CURSOR',
  DUPLICATE_CLIENT_MESSAGE_ID: 'DUPLICATE_CLIENT_MESSAGE_ID',
  SELF_MESSAGING_NOT_ALLOWED: 'SELF_MESSAGING_NOT_ALLOWED',
  SELF_BLOCK_NOT_ALLOWED: 'SELF_BLOCK_NOT_ALLOWED',
  SELF_REPORT_NOT_ALLOWED: 'SELF_REPORT_NOT_ALLOWED',
  MESSAGE_NOT_FOUND: 'MESSAGE_NOT_FOUND',
  MESSAGE_NOT_EDITABLE: 'MESSAGE_NOT_EDITABLE',
  MESSAGE_DELETED: 'MESSAGE_DELETED',
  ATTACHMENT_NOT_ACTIVE: 'ATTACHMENT_NOT_ACTIVE',
  ATTACHMENT_NOT_FOUND: 'ATTACHMENT_NOT_FOUND',
  MESSAGE_ATTACHMENT_LIMIT_EXCEEDED: 'MESSAGE_ATTACHMENT_LIMIT_EXCEEDED',
  MESSAGE_REQUEST_NOT_FOUND: 'MESSAGE_REQUEST_NOT_FOUND',
  DUPLICATE_MESSAGE_REQUEST: 'DUPLICATE_MESSAGE_REQUEST',
  MESSAGE_REQUEST_COOLDOWN_ACTIVE: 'MESSAGE_REQUEST_COOLDOWN_ACTIVE',
  MESSAGE_REQUEST_INVALID_STATE: 'MESSAGE_REQUEST_INVALID_STATE',
  SELF_MESSAGE_REQUEST_NOT_ALLOWED: 'SELF_MESSAGE_REQUEST_NOT_ALLOWED',
  MESSAGE_REQUEST_LIMIT_EXCEEDED: 'MESSAGE_REQUEST_LIMIT_EXCEEDED',
  MESSAGE_REQUEST_REQUIRED: 'MESSAGE_REQUEST_REQUIRED',
  INVALID_MESSAGE_REQUEST_INPUT: 'INVALID_MESSAGE_REQUEST_INPUT',
  CHAT_REQUEST_PENDING: 'CHAT_REQUEST_PENDING',
  CHAT_REQUEST_DECLINED: 'CHAT_REQUEST_DECLINED',
  INVALID_CONVERSATION_TRANSITION: 'INVALID_CONVERSATION_TRANSITION',
} as const;

export type MessagingErrorCode = (typeof MessagingErrorCode)[keyof typeof MessagingErrorCode];
