import {
  PrismaClient,
  Prisma,
  type Conversation,
  type ConversationParticipant,
  type Message,
  type MessageAttachment,
  type MessageRequest,
  type MessageRequestStatus,
} from '@prisma/client';
import { getPrismaClient } from './index.js';
import { generateUuidV7 } from '@creatorconnect/utils';
import type {
  MessageResponse,
  DirectConversationResponse,
  ListMessagesResponse,
  ListConversationsResponse,
  MarkReadResponse,
  MarkDeliveredResponse,
  RecipientProfile,
  UserBlockResponse,
  ListBlocksResponse,
  CreateReportInput,
  ReportResponse,
  ConversationParticipantProfile,
  ConversationBucket,
  ConversationRequestStatus,
  MessageDeliveryStatus,
  DeclineConversationInput,
} from '@creatorconnect/contracts';
import { decodeMessageCursor, encodeMessageCursor } from '@creatorconnect/contracts';
import {
  MAX_MESSAGE_ATTACHMENTS,
  assertCanSendInRequestState,
  computeMessageDeliveryStatus,
  decodeConversationInboxCursor,
  deriveMessagePreview,
  encodeConversationInboxCursor,
  resolveConversationRequestTransition,
} from './conversation-policy.js';
import {
  ConversationNotFoundError,
  DuplicateClientMessageIdError,
  UserBlockedError,
  AttachmentNotFoundError,
  AttachmentNotActiveError,
  AttachmentLimitExceededError,
  SelfMessagingNotAllowedError,
  SelfBlockNotAllowedError,
  InvalidMessageCursorError,
  MessageNotFoundError,
  MessageNotEditableError,
  SelfReportNotAllowedError,
  ReportTargetNotFoundError,
  NotConversationParticipantError,
  DuplicateReportError,
  MessageRequestNotFoundError,
  DuplicateMessageRequestError,
  MessageRequestCooldownActiveError,
  MessageRequestInvalidStateError,
  SelfMessageRequestNotAllowedError,
  MessageRequestLimitExceededError,
  InvalidMessageRequestInputError,
  UserNotFoundError,
  MessagingError,
} from './errors.js';

export const PARTICIPANT_USER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  status: true,
  lastSeenAt: true,
  showOnlineStatus: true,
  readReceiptsEnabled: true,
  creatorProfile: {
    select: {
      locationCity: true,
      locationCountry: true,
      isVerified: true,
      deletedAt: true,
    },
  },
  brandProfile: {
    select: {
      companyName: true,
      isVerified: true,
      deletedAt: true,
    },
  },
  professionalProfile: {
    select: {
      headline: true,
      locationCity: true,
      locationCountry: true,
      deletedAt: true,
    },
  },
  podcasterProfile: {
    select: {
      podcastName: true,
      deletedAt: true,
    },
  },
  userRoles: {
    select: {
      role: {
        select: {
          name: true,
        },
      },
    },
  },
} as const;

export type ParticipantWithUser = ConversationParticipant & {
  user?: {
    id: string;
    firstName: string | null;
    lastName: string | null;
    avatarUrl: string | null;
    status?: string;
    lastSeenAt?: Date | null;
    showOnlineStatus?: boolean;
    readReceiptsEnabled?: boolean;
    creatorProfile?: {
      locationCity: string | null;
      locationCountry: string | null;
      isVerified: boolean;
      deletedAt: Date | null;
    } | null;
    brandProfile?: {
      companyName: string | null;
      isVerified: boolean;
      deletedAt: Date | null;
    } | null;
    professionalProfile?: {
      headline: string | null;
      locationCity: string | null;
      locationCountry: string | null;
      deletedAt: Date | null;
    } | null;
    podcasterProfile?: { podcastName: string | null; deletedAt: Date | null } | null;
    userRoles?: Array<{ role: { name: string } }>;
  } | null;
};

export interface PreloadedPeerPresenceUser {
  isActive: boolean;
  showOnlineStatus: boolean;
  lastSeenAt: Date | null;
}

const preloadedPeersByResponse = new WeakMap<
  ListConversationsResponse,
  Map<string, PreloadedPeerPresenceUser>
>();

/**
 * Returns participant presence metadata already loaded during listUserConversations
 * without altering the public DirectConversationResponse JSON contract.
 */
export function getPreloadedPeersForConversationsResponse(
  response: ListConversationsResponse,
): Map<string, PreloadedPeerPresenceUser> | undefined {
  return preloadedPeersByResponse.get(response);
}

export interface IMessagingRepository {
  createOrGetDirectConversation(
    initiatorUserId: string,
    recipientUserId: string,
    context?: {
      assignmentId?: string;
      applicationId?: string;
      collaborationRequestId?: string;
      requestStatus?: 'ACCEPTED' | 'REQUEST_PENDING';
    },
  ): Promise<DirectConversationResponse>;

  sendMessage(params: {
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    content: string;
    mediaAssetIds?: string[];
  }): Promise<MessageResponse>;

  sendMessageWithStatus(params: {
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    content: string;
    mediaAssetIds?: string[];
  }): Promise<{ message: MessageResponse; isIdempotentReplay: boolean }>;

  acceptConversation(conversationId: string, userId: string): Promise<DirectConversationResponse>;

  declineConversation(
    conversationId: string,
    userId: string,
    input?: DeclineConversationInput,
  ): Promise<DirectConversationResponse>;

  editMessage(params: {
    conversationId: string;
    messageId: string;
    userId: string;
    content: string;
  }): Promise<MessageResponse>;

  deleteMessage(params: {
    conversationId: string;
    messageId: string;
    userId: string;
    isAdmin: boolean;
  }): Promise<void>;

  listMessages(params: {
    conversationId: string;
    userId: string;
    cursor?: string;
    limit?: number;
    direction?: 'prev' | 'next';
  }): Promise<ListMessagesResponse>;

  getConversationById(conversationId: string, userId: string): Promise<DirectConversationResponse>;

  listUserConversations(
    userId: string,
    params?: { bucket?: ConversationBucket; limit?: number; cursor?: string },
  ): Promise<ListConversationsResponse>;

  markConversationRead(
    conversationId: string,
    userId: string,
    sequence: string | bigint,
  ): Promise<MarkReadResponse>;

  markConversationDelivered(
    conversationId: string,
    userId: string,
    sequence: string | bigint,
  ): Promise<MarkDeliveredResponse>;

  getDeliveredSequence(conversationId: string, userId: string): Promise<string>;

  searchRecipients(
    viewerUserId: string,
    query: string,
    limit?: number,
  ): Promise<RecipientProfile[]>;

  getUnreadCount(conversationId: string, userId: string, lastReadSequence: bigint): Promise<number>;

  blockUser(blockerId: string, blockedId: string, reason?: string): Promise<UserBlockResponse>;
  unblockUser(blockerId: string, blockedId: string): Promise<void>;
  listBlocks(
    blockerId: string,
    params?: { limit?: number; cursor?: string },
  ): Promise<ListBlocksResponse>;
  isBlocked(userA: string, userB: string): Promise<boolean>;

  createReport(reporterId: string, input: CreateReportInput): Promise<ReportResponse>;

  createMessageRequest(params: {
    senderId: string;
    recipientId: string;
    initialMessage: string;
    expiresAt?: Date;
  }): Promise<MessageRequest>;

  getMessageRequestById(
    id: string,
    viewerUserId?: string,
  ): Promise<(MessageRequest & { senderProfile?: ConversationParticipantProfile }) | null>;

  listMessageRequests(params: {
    userId: string;
    direction?: 'incoming' | 'outgoing';
    status?: MessageRequestStatus;
    limit?: number;
    cursor?: string;
  }): Promise<{
    items: Array<MessageRequest & { senderProfile?: ConversationParticipantProfile }>;
    nextCursor: string | null;
    hasMore: boolean;
  }>;

  acceptMessageRequest(
    id: string,
    recipientId: string,
  ): Promise<{
    request: MessageRequest;
    conversation: DirectConversationResponse;
  }>;

  declineMessageRequest(id: string, recipientId: string, reason?: string): Promise<MessageRequest>;

  cancelMessageRequest(id: string, senderId: string): Promise<MessageRequest>;
}

export class MessagingRepository implements IMessagingRepository {
  private prisma: PrismaClient;

  constructor(prismaClient?: PrismaClient) {
    this.prisma = prismaClient || getPrismaClient();
  }

  public async getDeliveredSequence(conversationId: string, userId: string): Promise<string> {
    const participant = await this.prisma.conversationParticipant.findFirst({
      where: { conversationId, userId, leftAt: null },
      select: { lastDeliveredSequence: true },
    });
    if (!participant) {
      throw new ConversationNotFoundError();
    }
    return participant.lastDeliveredSequence.toString();
  }

  /**
   * Finds an existing direct conversation between two users or creates one atomically.
   * Does NOT require assignment or application context.
   */
  public async createOrGetDirectConversation(
    initiatorUserId: string,
    recipientUserId: string,
    context?: {
      assignmentId?: string;
      applicationId?: string;
      collaborationRequestId?: string;
      requestStatus?: 'ACCEPTED' | 'REQUEST_PENDING';
    },
  ): Promise<DirectConversationResponse> {
    if (initiatorUserId === recipientUserId) {
      throw new SelfMessagingNotAllowedError();
    }

    if (await this.isBlocked(initiatorUserId, recipientUserId)) {
      throw new UserBlockedError();
    }

    const desiredStatus: ConversationRequestStatus = context?.requestStatus ?? 'ACCEPTED';

    // Check for existing active direct conversation between both users
    const existing = await this.prisma.conversation.findFirst({
      where: {
        type: 'DIRECT',
        deletedAt: null,
        AND: [
          { participants: { some: { userId: initiatorUserId, leftAt: null } } },
          { participants: { some: { userId: recipientUserId, leftAt: null } } },
        ],
      },
      include: {
        participants: {
          include: {
            user: {
              select: PARTICIPANT_USER_SELECT,
            },
          },
        },
      },
    });

    if (existing) {
      if (existing.requestStatus === 'REQUEST_PENDING' && desiredStatus === 'ACCEPTED') {
        const promoted = await this.prisma.conversation.update({
          where: { id: existing.id },
          data: { requestStatus: 'ACCEPTED', respondedAt: new Date() },
          include: {
            participants: {
              include: {
                user: { select: PARTICIPANT_USER_SELECT },
              },
            },
          },
        });
        return this.formatDirectConversation(promoted as any);
      }
      return this.formatDirectConversation(existing as any);
    }

    // Sort user IDs to form a deterministic lock key avoiding deadlocks
    const lockKey = [initiatorUserId, recipientUserId].sort().join(':');

    // Acquire transaction-level advisory lock and create conversation safely
    const created = await this.prisma.$transaction(async (tx) => {
      // 1. Acquire advisory xact lock for this user pair
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'direct_conv:' + lockKey}))`;

      // 2. Re-check for existing direct conversation inside the lock
      const lockedExisting = await tx.conversation.findFirst({
        where: {
          type: 'DIRECT',
          deletedAt: null,
          AND: [
            { participants: { some: { userId: initiatorUserId, leftAt: null } } },
            { participants: { some: { userId: recipientUserId, leftAt: null } } },
          ],
        },
        include: {
          participants: {
            include: {
              user: {
                select: PARTICIPANT_USER_SELECT,
              },
            },
          },
        },
      });

      if (lockedExisting) {
        return lockedExisting;
      }

      // 3. Create conversation and participants atomically
      const conversationId = generateUuidV7();
      const now = new Date();
      return await tx.conversation.create({
        data: {
          id: conversationId,
          type: 'DIRECT',
          title: null,
          assignmentId: context?.assignmentId ?? null,
          applicationId: context?.applicationId ?? null,
          collaborationRequestId: context?.collaborationRequestId ?? null,
          currentSequence: 0n,
          requestStatus: desiredStatus,
          initiatedById: desiredStatus === 'REQUEST_PENDING' ? initiatorUserId : null,
          respondedAt: desiredStatus === 'ACCEPTED' ? now : null,
          requestMessageCount: 0,
          participants: {
            create: [
              {
                id: generateUuidV7(),
                userId: initiatorUserId,
                role: 'MEMBER',
                lastReadSequence: 0n,
              },
              {
                id: generateUuidV7(),
                userId: recipientUserId,
                role: 'MEMBER',
                lastReadSequence: 0n,
              },
            ],
          },
        },
        include: {
          participants: {
            include: {
              user: {
                select: PARTICIPANT_USER_SELECT,
              },
            },
          },
        },
      });
    });

    return this.formatDirectConversation(created as any);
  }

  public async sendMessage(params: {
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    content: string;
    mediaAssetIds?: string[];
  }): Promise<MessageResponse> {
    const { message } = await this.sendMessageWithStatus(params);
    return message;
  }

  /**
   * Atomically sends a message allocating a strictly monotonic per-conversation sequence,
   * enforcing idempotency, request quota, attachment validation, and outbox emission in one transaction.
   */
  public async sendMessageWithStatus(params: {
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    content: string;
    mediaAssetIds?: string[];
  }): Promise<{ message: MessageResponse; isIdempotentReplay: boolean }> {
    const { conversationId, senderId, clientMessageId } = params;
    const rawContent = params.content ?? '';
    const mediaAssetIds = Array.from(new Set(params.mediaAssetIds || []));

    if (mediaAssetIds.length > MAX_MESSAGE_ATTACHMENTS) {
      throw new AttachmentLimitExceededError(
        `Exceeded maximum allowed attachments per message (limit: ${MAX_MESSAGE_ATTACHMENTS}).`,
      );
    }

    if (rawContent.trim().length === 0 && mediaAssetIds.length === 0) {
      throw new MessagingError(
        400,
        'BAD_REQUEST',
        'Invalid Message',
        'Message content or at least one attachment is required.',
      );
    }

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // 1. Verify sender is an active participant in the conversation
          const participant = await tx.conversationParticipant.findFirst({
            where: { conversationId, userId: senderId, leftAt: null },
          });
          if (!participant) {
            throw new ConversationNotFoundError();
          }

          // 2. Fetch other participants (with receipt watermarks & privacy flags) and verify blocks
          const otherParticipants = await tx.conversationParticipant.findMany({
            where: { conversationId, userId: { not: senderId }, leftAt: null },
            select: {
              userId: true,
              lastDeliveredSequence: true,
              lastReadSequence: true,
              user: { select: { readReceiptsEnabled: true } },
            },
          });
          for (const other of otherParticipants) {
            const blocked = await tx.userBlock.findFirst({
              where: {
                OR: [
                  { blockerId: senderId, blockedId: other.userId },
                  { blockerId: other.userId, blockedId: senderId },
                ],
              },
            });
            if (blocked) {
              throw new UserBlockedError();
            }
          }

          // 3. Check message idempotency against composite unique constraint
          const existingMessage = await tx.message.findUnique({
            where: {
              senderId_conversationId_clientMessageId: {
                senderId,
                conversationId,
                clientMessageId,
              },
            },
            include: {
              conversation: { select: { requestStatus: true } },
              attachments: {
                orderBy: { position: 'asc' },
                include: { mediaAsset: { select: { originalName: true } } },
              },
            },
          });

          if (existingMessage) {
            const existingAssetIds = existingMessage.attachments.map((a) => a.mediaAssetId).sort();
            const requestedAssetIds = mediaAssetIds.slice().sort();
            const isMatch =
              existingMessage.content === rawContent &&
              existingAssetIds.length === requestedAssetIds.length &&
              existingAssetIds.every((id, idx) => id === requestedAssetIds[idx]);

            if (isMatch) {
              const peer = otherParticipants[0];
              const deliveryStatus = computeMessageDeliveryStatus({
                sequence: existingMessage.sequence,
                requestStatus:
                  (existingMessage.conversation?.requestStatus as ConversationRequestStatus) ??
                  'ACCEPTED',
                recipientLastDeliveredSequence: peer?.lastDeliveredSequence ?? 0n,
                recipientLastReadSequence: peer?.lastReadSequence ?? 0n,
                recipientReadReceiptsEnabled: peer?.user?.readReceiptsEnabled ?? true,
              });
              return {
                message: this.formatMessage(existingMessage, deliveryStatus),
                isIdempotentReplay: true,
              };
            }
            throw new DuplicateClientMessageIdError();
          }

          // 4. Validate attachment references against database
          let orderedAssets: Array<{
            id: string;
            userId: string;
            status: string;
            mediaType: any;
            mimeType: string;
            byteSize: number;
            width: number | null;
            height: number | null;
            durationSec: number | null;
            originalName: string;
          }> = [];

          if (mediaAssetIds.length > 0) {
            const assets = await tx.mediaAsset.findMany({
              where: {
                id: { in: mediaAssetIds },
              },
              select: {
                id: true,
                userId: true,
                status: true,
                mediaType: true,
                mimeType: true,
                byteSize: true,
                width: true,
                height: true,
                durationSec: true,
                originalName: true,
              },
            });

            if (assets.length !== mediaAssetIds.length) {
              throw new AttachmentNotFoundError();
            }

            const assetById = new Map(assets.map((a) => [a.id, a]));
            orderedAssets = mediaAssetIds.map((id) => assetById.get(id)!);

            for (const asset of orderedAssets) {
              if (asset.status !== 'ACTIVE') {
                throw new AttachmentNotActiveError();
              }
              if (
                asset.mediaType === 'VIDEO' ||
                asset.mimeType?.trim().toLowerCase().startsWith('video/')
              ) {
                throw new MessagingError(
                  400,
                  'VIDEO_NOT_SUPPORTED',
                  'Unsupported Attachment Type',
                  'Video attachments are not supported in chat. Only images, documents, and voice notes are allowed.',
                );
              }
              if (asset.userId !== senderId) {
                throw new AttachmentNotFoundError(
                  'Attachment media asset does not belong to sender.',
                );
              }
            }
          }

          // 5. Monotonic Sequence Allocation & Request Quota Guard: lock conversation row
          const lockedRows = await tx.$queryRaw<
            Array<{
              id: string;
              current_sequence: bigint;
              request_status: string;
              initiated_by_id: string | null;
              request_message_count: number;
            }>
          >`
            SELECT id, current_sequence, request_status::text, initiated_by_id, request_message_count
            FROM conversations
            WHERE id = ${conversationId}::uuid AND deleted_at IS NULL
            FOR UPDATE
          `;

          const firstLocked = lockedRows && lockedRows.length > 0 ? lockedRows[0] : undefined;
          if (!firstLocked) {
            throw new ConversationNotFoundError();
          }

          const requestStatus = (firstLocked.request_status ||
            'ACCEPTED') as ConversationRequestStatus;
          const { incrementRequestCount } = assertCanSendInRequestState({
            requestStatus,
            initiatedById: firstLocked.initiated_by_id,
            senderId,
            requestMessageCount: firstLocked.request_message_count ?? 0,
          });

          const currentSeq = BigInt(firstLocked.current_sequence);
          const nextSeq = currentSeq + 1n;
          const now = new Date();
          const preview = deriveMessagePreview(rawContent, orderedAssets);
          const storedContent = rawContent.length > 0 ? rawContent : preview;

          // 6. Atomically update conversation sequence & inbox preview metadata
          await tx.conversation.update({
            where: { id: conversationId },
            data: {
              currentSequence: nextSeq,
              lastMessageAt: now,
              lastMessagePreview: preview,
              lastMessageSenderId: senderId,
              ...(incrementRequestCount ? { requestMessageCount: { increment: 1 } } : {}),
            },
          });

          // 7. Insert message with guaranteed sequence
          const messageId = generateUuidV7();
          const messageCreateInput: Prisma.MessageCreateInput = {
            id: messageId,
            conversation: { connect: { id: conversationId } },
            sender: { connect: { id: senderId } },
            sequence: nextSeq,
            clientMessageId,
            content: storedContent,
            status: 'SENT',
            createdAt: now,
          };

          if (orderedAssets.length > 0) {
            messageCreateInput.attachments = {
              create: orderedAssets.map((asset, index) => ({
                id: generateUuidV7(),
                mediaAsset: { connect: { id: asset.id } },
                position: index,
                mediaType: asset.mediaType,
                mimeType: asset.mimeType,
                sizeBytes: asset.byteSize,
                width: asset.width,
                height: asset.height,
                durationMs: asset.durationSec !== null ? asset.durationSec * 1000 : null,
              })),
            };
          }

          const message = await tx.message.create({
            data: messageCreateInput,
            include: {
              attachments: {
                orderBy: { position: 'asc' },
                include: { mediaAsset: { select: { originalName: true } } },
              },
            },
          });

          // 8. Insert corresponding outbox event in the SAME transaction
          const outboxEventId = generateUuidV7();
          await tx.outboxEvent.create({
            data: {
              id: outboxEventId,
              eventType: 'message.created.v1',
              aggregateType: 'Message',
              aggregateId: messageId,
              payload: {
                messageId,
                conversationId,
                senderId,
                sequence: nextSeq.toString(),
                clientMessageId,
                content: storedContent,
                attachmentCount: orderedAssets.length,
                requestStatus,
                lastMessagePreview: preview,
                recipientIds: otherParticipants.map((p) => p.userId),
                createdAt: message.createdAt.toISOString(),
              },
              status: 'PENDING',
            },
          });

          return {
            message: this.formatMessage(message, 'SENT'),
            isIdempotentReplay: false,
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          timeout: 10000,
        },
      );
    } catch (err: unknown) {
      // Handle race condition on composite unique constraint
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const racedMessage = await this.prisma.message.findUnique({
          where: {
            senderId_conversationId_clientMessageId: {
              senderId,
              conversationId,
              clientMessageId,
            },
          },
          include: {
            conversation: { select: { requestStatus: true } },
            attachments: {
              orderBy: { position: 'asc' },
              include: { mediaAsset: { select: { originalName: true } } },
            },
          },
        });

        if (racedMessage) {
          const existingAssetIds = racedMessage.attachments.map((a) => a.mediaAssetId).sort();
          const requestedAssetIds = mediaAssetIds.slice().sort();
          const isMatch =
            racedMessage.content === rawContent &&
            existingAssetIds.length === requestedAssetIds.length &&
            existingAssetIds.every((id, idx) => id === requestedAssetIds[idx]);

          if (isMatch) {
            return {
              message: this.formatMessage(racedMessage, 'SENT'),
              isIdempotentReplay: true,
            };
          }
          throw new DuplicateClientMessageIdError();
        }
      }

      throw err;
    }
  }

  public async acceptConversation(
    conversationId: string,
    userId: string,
  ): Promise<DirectConversationResponse> {
    return await this.prisma.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{
            id: string;
            request_status: string;
            initiated_by_id: string | null;
          }>
        >`
          SELECT id, request_status::text, initiated_by_id
          FROM conversations
          WHERE id = ${conversationId}::uuid AND deleted_at IS NULL
          FOR UPDATE
        `;
        const row = locked[0];
        if (!row) {
          throw new ConversationNotFoundError();
        }

        const participant = await tx.conversationParticipant.findFirst({
          where: { conversationId, userId, leftAt: null },
        });
        if (!participant) {
          throw new ConversationNotFoundError();
        }

        if (
          row.initiated_by_id &&
          row.initiated_by_id === userId &&
          row.request_status === 'REQUEST_PENDING'
        ) {
          throw new NotConversationParticipantError(
            'Only the recipient can accept an incoming chat request.',
          );
        }

        const transition = resolveConversationRequestTransition(
          (row.request_status || 'ACCEPTED') as ConversationRequestStatus,
          'ACCEPT',
        );

        const now = new Date();
        const conv = await tx.conversation.update({
          where: { id: conversationId },
          data: transition.idempotent
            ? {}
            : {
                requestStatus: transition.nextStatus,
                respondedAt: now,
              },
          include: {
            participants: {
              include: {
                user: { select: PARTICIPANT_USER_SELECT },
              },
            },
          },
        });

        if (!transition.idempotent) {
          const notifyUserIds = conv.participants
            .filter((p) => p.leftAt === null)
            .map((p) => p.userId);
          await tx.outboxEvent.create({
            data: {
              id: generateUuidV7(),
              eventType: 'conversation.request_updated.v1',
              aggregateType: 'Conversation',
              aggregateId: conversationId,
              payload: {
                conversationId,
                actorId: userId,
                initiatedById: row.initiated_by_id,
                requestStatus: transition.nextStatus,
                respondedAt: now.toISOString(),
                notifyUserIds,
              },
              status: 'PENDING',
            },
          });
        }

        const unreadCount = await this.getUnreadCount(
          conversationId,
          userId,
          participant.lastReadSequence,
        );
        return this.formatDirectConversation(conv as any, unreadCount);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10000 },
    );
  }

  public async declineConversation(
    conversationId: string,
    userId: string,
    input?: DeclineConversationInput,
  ): Promise<DirectConversationResponse> {
    return await this.prisma.$transaction(
      async (tx) => {
        const locked = await tx.$queryRaw<
          Array<{
            id: string;
            request_status: string;
            initiated_by_id: string | null;
          }>
        >`
          SELECT id, request_status::text, initiated_by_id
          FROM conversations
          WHERE id = ${conversationId}::uuid AND deleted_at IS NULL
          FOR UPDATE
        `;
        const row = locked[0];
        if (!row) {
          throw new ConversationNotFoundError();
        }

        const participant = await tx.conversationParticipant.findFirst({
          where: { conversationId, userId, leftAt: null },
        });
        if (!participant) {
          throw new ConversationNotFoundError();
        }

        if (
          row.initiated_by_id &&
          row.initiated_by_id === userId &&
          row.request_status === 'REQUEST_PENDING'
        ) {
          throw new NotConversationParticipantError(
            'Only the recipient can decline an incoming chat request.',
          );
        }

        const transition = resolveConversationRequestTransition(
          (row.request_status || 'ACCEPTED') as ConversationRequestStatus,
          'DECLINE',
        );

        const now = new Date();
        const conv = await tx.conversation.update({
          where: { id: conversationId },
          data: transition.idempotent
            ? {}
            : {
                requestStatus: transition.nextStatus,
                respondedAt: now,
              },
          include: {
            participants: {
              include: {
                user: { select: PARTICIPANT_USER_SELECT },
              },
            },
          },
        });

        if (!transition.idempotent) {
          const notifyUserIds = conv.participants
            .filter((p) => p.leftAt === null)
            .map((p) => p.userId);
          await tx.outboxEvent.create({
            data: {
              id: generateUuidV7(),
              eventType: 'conversation.request_updated.v1',
              aggregateType: 'Conversation',
              aggregateId: conversationId,
              payload: {
                conversationId,
                actorId: userId,
                initiatedById: row.initiated_by_id,
                requestStatus: transition.nextStatus,
                respondedAt: now.toISOString(),
                notifyUserIds,
              },
              status: 'PENDING',
            },
          });
        }

        if (input?.block) {
          const peer = conv.participants.find((p) => p.userId !== userId && p.leftAt === null);
          if (peer) {
            const block = await tx.userBlock.upsert({
              where: { blockerId_blockedId: { blockerId: userId, blockedId: peer.userId } },
              create: {
                id: generateUuidV7(),
                blockerId: userId,
                blockedId: peer.userId,
                reason: input.reason ?? 'Declined chat request',
              },
              update: {
                reason: input.reason ?? 'Declined chat request',
              },
            });
            await tx.outboxEvent.create({
              data: {
                id: generateUuidV7(),
                eventType: 'user.block.created.v1',
                aggregateType: 'UserBlock',
                aggregateId: block.id,
                payload: {
                  blockId: block.id,
                  blockerId: userId,
                  blockedId: peer.userId,
                  reason: block.reason,
                  createdAt: block.createdAt.toISOString(),
                },
                status: 'PENDING',
              },
            });
          }
        }

        return this.formatDirectConversation(conv as any, 0);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 10000 },
    );
  }

  /**
   * Updates message content within the authoritative 15-minute edit window.
   * Enforces original author check and non-deleted state, transitioning status to EDITED
   * and writing 'message.updated.v1' to outbox within the same transaction.
   */
  public async editMessage(params: {
    conversationId: string;
    messageId: string;
    userId: string;
    content: string;
  }): Promise<MessageResponse> {
    const { conversationId, messageId, userId, content } = params;

    return await this.prisma.$transaction(
      async (tx) => {
        const message = await tx.message.findUnique({
          where: { id: messageId },
          include: { attachments: true },
        });

        if (!message || message.conversationId !== conversationId || message.deletedAt !== null) {
          throw new MessageNotFoundError();
        }

        if (message.senderId !== userId) {
          throw new MessageNotFoundError('You can only edit your own messages.');
        }

        const EDIT_WINDOW_MS = 15 * 60 * 1000;
        if (Date.now() - message.createdAt.getTime() > EDIT_WINDOW_MS) {
          throw new MessageNotEditableError();
        }

        const updated = await tx.message.update({
          where: { id: messageId },
          data: {
            content,
            status: 'EDITED',
          },
          include: { attachments: true },
        });

        const outboxEventId = generateUuidV7();
        await tx.outboxEvent.create({
          data: {
            id: outboxEventId,
            eventType: 'message.updated.v1',
            aggregateType: 'Message',
            aggregateId: messageId,
            payload: {
              messageId,
              conversationId,
              senderId: userId,
              sequence: updated.sequence.toString(),
              content,
              updatedAt: updated.updatedAt.toISOString(),
            },
            status: 'PENDING',
          },
        });

        return this.formatMessage(updated);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 5000,
      },
    );
  }

  /**
   * Soft-deletes a message by setting deletedAt and sanitizing content.
   * Can be performed by the original sender or an administrator.
   * Emits 'message.deleted.v1' to outbox in the same transaction.
   */
  public async deleteMessage(params: {
    conversationId: string;
    messageId: string;
    userId: string;
    isAdmin: boolean;
  }): Promise<void> {
    const { conversationId, messageId, userId, isAdmin } = params;

    await this.prisma.$transaction(
      async (tx) => {
        const message = await tx.message.findUnique({
          where: { id: messageId },
        });

        if (!message || message.conversationId !== conversationId || message.deletedAt !== null) {
          throw new MessageNotFoundError();
        }

        if (message.senderId !== userId && !isAdmin) {
          throw new MessageNotFoundError(
            'Only the message author or an admin can delete this message.',
          );
        }

        if (!isAdmin) {
          const EDIT_WINDOW_MS = 15 * 60 * 1000;
          if (Date.now() - message.createdAt.getTime() > EDIT_WINDOW_MS) {
            throw new MessageNotEditableError(
              'Messages can only be deleted within 15 minutes of sending.',
            );
          }
        }

        const deletedAt = new Date();
        await tx.message.update({
          where: { id: messageId },
          data: {
            deletedAt,
            status: 'DELETED',
            content: '[This message was deleted]',
          },
        });

        const outboxEventId = generateUuidV7();
        await tx.outboxEvent.create({
          data: {
            id: outboxEventId,
            eventType: 'message.deleted.v1',
            aggregateType: 'Message',
            aggregateId: messageId,
            payload: {
              messageId,
              conversationId,
              deletedBy: userId,
              sequence: message.sequence.toString(),
              deletedAt: deletedAt.toISOString(),
            },
            status: 'PENDING',
          },
        });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 5000,
      },
    );
  }

  /**
   * Retrieves paginated messages using keyset cursor pagination with computed tick deliveryStatus.
   */
  public async listMessages(params: {
    conversationId: string;
    userId: string;
    cursor?: string;
    limit?: number;
    direction?: 'prev' | 'next';
  }): Promise<ListMessagesResponse> {
    const { conversationId, userId } = params;
    const limit = Math.min(Math.max(params.limit || 50, 1), 100);
    const direction = params.direction || 'prev';

    // Verify membership + load conversation requestStatus and peer watermark metadata in one query
    const conversation = await this.prisma.conversation.findFirst({
      where: {
        id: conversationId,
        deletedAt: null,
        participants: { some: { userId, leftAt: null } },
      },
      select: {
        id: true,
        requestStatus: true,
        participants: {
          where: { leftAt: null },
          select: {
            userId: true,
            lastDeliveredSequence: true,
            lastReadSequence: true,
            user: { select: { readReceiptsEnabled: true } },
          },
        },
      },
    });
    if (!conversation) {
      throw new ConversationNotFoundError();
    }

    const peer = conversation.participants.find((p) => p.userId !== userId);
    const requestStatus = (conversation.requestStatus || 'ACCEPTED') as ConversationRequestStatus;
    const isBlockedPair = peer ? await this.isBlocked(userId, peer.userId) : false;

    const where: Prisma.MessageWhereInput = {
      conversationId,
      deletedAt: null,
    };

    if (params.cursor) {
      const decoded = decodeMessageCursor(params.cursor);
      if (!decoded) {
        throw new InvalidMessageCursorError();
      }
      const cursorSeq = BigInt(decoded.sequence);
      if (direction === 'prev') {
        where.sequence = { lt: cursorSeq };
      } else {
        where.sequence = { gt: cursorSeq };
      }
    }

    const orderBy: Prisma.MessageOrderByWithRelationInput = {
      sequence: direction === 'prev' ? 'desc' : 'asc',
    };

    const messages = await this.prisma.message.findMany({
      where,
      include: {
        attachments: {
          orderBy: { position: 'asc' },
          include: { mediaAsset: { select: { originalName: true } } },
        },
      },
      orderBy,
      take: limit + 1,
    });

    const hasMore = messages.length > limit;
    const items = hasMore ? messages.slice(0, limit) : messages;

    const lastItem = items[items.length - 1];
    const nextCursor =
      hasMore && lastItem !== undefined ? encodeMessageCursor(lastItem.sequence) : null;

    return {
      items: items.map((m) => {
        const deliveryStatus: MessageDeliveryStatus | undefined =
          m.senderId === userId
            ? isBlockedPair
              ? 'SENT'
              : computeMessageDeliveryStatus({
                  sequence: m.sequence,
                  requestStatus,
                  recipientLastDeliveredSequence: peer?.lastDeliveredSequence ?? 0n,
                  recipientLastReadSequence: peer?.lastReadSequence ?? 0n,
                  recipientReadReceiptsEnabled: peer?.user?.readReceiptsEnabled ?? true,
                })
            : undefined;
        return this.formatMessage(m, deliveryStatus);
      }),
      nextCursor,
      hasMore,
    };
  }

  /**
   * Fetches a conversation by ID for an active participant, including unread count.
   */
  public async getConversationById(
    conversationId: string,
    userId: string,
  ): Promise<DirectConversationResponse> {
    const participant = await this.prisma.conversationParticipant.findFirst({
      where: { conversationId, userId, leftAt: null },
    });
    if (!participant) {
      throw new ConversationNotFoundError();
    }

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: {
          include: {
            user: {
              select: PARTICIPANT_USER_SELECT,
            },
          },
        },
      },
    });

    if (!conversation || conversation.deletedAt !== null) {
      throw new ConversationNotFoundError();
    }

    const unreadCount = await this.getUnreadCount(
      conversation.id,
      userId,
      participant.lastReadSequence,
    );

    return this.formatDirectConversation(conversation as any, unreadCount);
  }

  /**
   * Calculates the unread count for a participant in a conversation,
   * excluding messages sent by the participant themselves and soft-deleted messages.
   */
  public async getUnreadCount(
    conversationId: string,
    userId: string,
    lastReadSequence: bigint,
  ): Promise<number> {
    return await this.prisma.message.count({
      where: {
        conversationId,
        sequence: { gt: lastReadSequence },
        senderId: { not: userId },
        deletedAt: null,
      },
    });
  }

  /**
   * Lists conversations for a user filtered by bucket ('inbox' | 'requests' | 'all'),
   * using deterministic composite keyset pagination `(COALESCE(last_message_at, created_at) DESC, id DESC)`
   * and a single batched GROUP BY unread count query (zero N+1).
   */
  public async listUserConversations(
    userId: string,
    params?: { bucket?: ConversationBucket; limit?: number; cursor?: string },
  ): Promise<ListConversationsResponse> {
    const limit = Math.min(Math.max(params?.limit || 20, 1), 50);
    const bucket: ConversationBucket = params?.bucket || 'inbox';

    const allowedStatuses =
      bucket === 'requests'
        ? ['REQUEST_PENDING']
        : bucket === 'all'
          ? ['ACCEPTED', 'NONE', 'REQUEST_PENDING', 'DECLINED']
          : ['ACCEPTED', 'NONE'];

    let decodedCursor: { sortAt: Date; id: string } | null = null;
    if (params?.cursor) {
      decodedCursor = decodeConversationInboxCursor(params.cursor);
      if (!decodedCursor) {
        throw new InvalidMessageCursorError('The conversation pagination cursor is invalid.');
      }
    }

    const cursorCondition = decodedCursor
      ? Prisma.sql`
          AND (
            COALESCE(c."last_message_at", c."created_at") < ${decodedCursor.sortAt}
            OR (
              COALESCE(c."last_message_at", c."created_at") = ${decodedCursor.sortAt}
              AND c."id" < ${decodedCursor.id}::uuid
            )
          )
        `
      : Prisma.empty;

    const orderedRows = await this.prisma.$queryRaw<Array<{ id: string; sort_at: Date }>>`
      SELECT c."id", COALESCE(c."last_message_at", c."created_at") AS sort_at
      FROM "conversations" c
      INNER JOIN "conversation_participants" cp ON cp."conversation_id" = c."id"
      WHERE cp."user_id" = ${userId}::uuid
        AND cp."left_at" IS NULL
        AND c."deleted_at" IS NULL
        AND c."request_status"::text = ANY(${allowedStatuses}::text[])
        ${cursorCondition}
      ORDER BY COALESCE(c."last_message_at", c."created_at") DESC, c."id" DESC
      LIMIT ${limit + 1}
    `;

    const hasMore = orderedRows.length > limit;
    const pageRows = hasMore ? orderedRows.slice(0, limit) : orderedRows;
    const pageIds = pageRows.map((r) => r.id);

    if (pageIds.length === 0) {
      return {
        items: [],
        nextCursor: null,
        hasMore: false,
      };
    }

    const [conversations, unreadRows] = await Promise.all([
      this.prisma.conversation.findMany({
        where: { id: { in: pageIds } },
        include: {
          participants: {
            include: {
              user: {
                select: PARTICIPANT_USER_SELECT,
              },
            },
          },
        },
      }),
      this.prisma.$queryRaw<Array<{ conversation_id: string; unread_count: number }>>`
        SELECT m."conversation_id", COUNT(*)::int AS unread_count
        FROM "messages" m
        INNER JOIN "conversation_participants" cp ON cp."conversation_id" = m."conversation_id"
        WHERE m."conversation_id" = ANY(${pageIds}::uuid[])
          AND cp."user_id" = ${userId}::uuid
          AND cp."left_at" IS NULL
          AND m."sequence" > cp."last_read_sequence"
          AND m."sender_id" <> ${userId}::uuid
          AND m."deleted_at" IS NULL
        GROUP BY m."conversation_id"
      `,
    ]);

    const convMap = new Map(conversations.map((c) => [c.id, c]));
    const unreadMap = new Map(unreadRows.map((u) => [u.conversation_id, Number(u.unread_count)]));
    const preloadedPeers = new Map<string, PreloadedPeerPresenceUser>();

    for (const conv of conversations) {
      for (const p of conv.participants) {
        if (p.userId !== userId && !p.leftAt && p.user) {
          preloadedPeers.set(p.userId, {
            isActive: p.user.status === undefined || p.user.status === 'ACTIVE',
            showOnlineStatus: p.user.showOnlineStatus ?? true,
            lastSeenAt: p.user.lastSeenAt ?? null,
          });
        }
      }
    }

    const items = pageIds
      .map((id) => {
        const conv = convMap.get(id);
        if (!conv) return null;
        return this.formatDirectConversation(conv as any, unreadMap.get(id) ?? 0);
      })
      .filter((item): item is DirectConversationResponse => item !== null);

    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && lastRow ? encodeConversationInboxCursor(lastRow.sort_at, lastRow.id) : null;

    const response: ListConversationsResponse = {
      items,
      nextCursor,
      hasMore,
    };
    preloadedPeersByResponse.set(response, preloadedPeers);
    return response;
  }

  /**
   * Updates a participant's lastReadSequence pointer monotonically and atomically in PostgreSQL,
   * advancing lastDeliveredSequence to guarantee delivered >= read without regressing,
   * and emits a transactional outbox event for real-time read tick updates.
   */
  public async markConversationRead(
    conversationId: string,
    userId: string,
    sequence: string | bigint,
  ): Promise<MarkReadResponse> {
    const seq = typeof sequence === 'bigint' ? sequence : BigInt(sequence);

    return await this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{
            conversation_id: string;
            last_read_sequence: bigint;
            last_delivered_sequence: bigint;
            request_status: string;
            updated_at: Date;
          }>
        >`
          UPDATE "conversation_participants" p
          SET 
            "last_read_sequence" = GREATEST(
              p."last_read_sequence", 
              LEAST(${seq}::bigint, c."current_sequence")
            ),
            "last_delivered_sequence" = GREATEST(
              p."last_delivered_sequence", 
              p."last_read_sequence", 
              LEAST(${seq}::bigint, c."current_sequence")
            ),
            "last_read_at" = CASE
              WHEN LEAST(${seq}::bigint, c."current_sequence") > p."last_read_sequence" THEN NOW()
              ELSE p."last_read_at"
            END,
            "last_delivered_at" = CASE
              WHEN GREATEST(LEAST(${seq}::bigint, c."current_sequence"), p."last_read_sequence") > p."last_delivered_sequence" THEN NOW()
              ELSE p."last_delivered_at"
            END,
            "updated_at" = NOW()
          FROM "conversations" c
          WHERE p."conversation_id" = ${conversationId}::uuid 
            AND p."user_id" = ${userId}::uuid 
            AND p."left_at" IS NULL
            AND c."id" = p."conversation_id"
            AND c."deleted_at" IS NULL
          RETURNING p."conversation_id", p."last_read_sequence", p."last_delivered_sequence", c."request_status"::text, p."updated_at"
        `;

        if (!rows || rows.length === 0 || !rows[0]) {
          throw new ConversationNotFoundError();
        }

        const updated = rows[0];
        if (updated.request_status === 'ACCEPTED') {
          const [caller, peers] = await Promise.all([
            tx.user.findUnique({
              where: { id: userId },
              select: { readReceiptsEnabled: true },
            }),
            tx.conversationParticipant.findMany({
              where: { conversationId, userId: { not: userId }, leftAt: null },
              select: { userId: true },
            }),
          ]);

          const peerIds = peers.map((p) => p.userId);
          const hasBlock =
            peerIds.length > 0
              ? Boolean(
                  await tx.userBlock.findFirst({
                    where: {
                      OR: [
                        { blockerId: userId, blockedId: { in: peerIds } },
                        { blockerId: { in: peerIds }, blockedId: userId },
                      ],
                    },
                    select: { id: true },
                  }),
                )
              : false;

          if (!hasBlock) {
            const suppressBroadcast = caller?.readReceiptsEnabled === false;
            await tx.outboxEvent.create({
              data: {
                id: generateUuidV7(),
                eventType: 'conversation.read.v1',
                aggregateType: 'Conversation',
                aggregateId: conversationId,
                payload: {
                  conversationId,
                  userId,
                  sequence: updated.last_read_sequence.toString(),
                  readAt: updated.updated_at.toISOString(),
                  notifyUserIds: peerIds,
                  suppressBroadcast,
                },
                status: 'PENDING',
              },
            });
          }
        }

        return {
          conversationId: updated.conversation_id,
          lastReadSequence: updated.last_read_sequence.toString(),
          updatedAt: updated.updated_at.toISOString(),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 5000 },
    );
  }

  /**
   * Updates a participant's lastDeliveredSequence pointer monotonically and atomically in PostgreSQL,
   * and emits a transactional outbox event for real-time double grey tick updates.
   */
  public async markConversationDelivered(
    conversationId: string,
    userId: string,
    sequence: string | bigint,
  ): Promise<MarkDeliveredResponse> {
    const seq = typeof sequence === 'bigint' ? sequence : BigInt(sequence);

    return await this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<
          Array<{
            conversation_id: string;
            last_delivered_sequence: bigint;
            request_status: string;
            updated_at: Date;
          }>
        >`
          UPDATE "conversation_participants" p
          SET 
            "last_delivered_sequence" = GREATEST(
              p."last_delivered_sequence", 
              LEAST(${seq}::bigint, c."current_sequence")
            ),
            "last_delivered_at" = CASE
              WHEN LEAST(${seq}::bigint, c."current_sequence") > p."last_delivered_sequence" THEN NOW()
              ELSE p."last_delivered_at"
            END,
            "updated_at" = NOW()
          FROM "conversations" c
          WHERE p."conversation_id" = ${conversationId}::uuid 
            AND p."user_id" = ${userId}::uuid 
            AND p."left_at" IS NULL
            AND c."id" = p."conversation_id"
            AND c."deleted_at" IS NULL
          RETURNING p."conversation_id", p."last_delivered_sequence", c."request_status"::text, p."updated_at"
        `;

        if (!rows || rows.length === 0 || !rows[0]) {
          throw new ConversationNotFoundError();
        }

        const updated = rows[0];
        if (updated.request_status === 'ACCEPTED') {
          const peers = await tx.conversationParticipant.findMany({
            where: { conversationId, userId: { not: userId }, leftAt: null },
            select: { userId: true },
          });
          const peerIds = peers.map((p) => p.userId);
          const hasBlock =
            peerIds.length > 0
              ? Boolean(
                  await tx.userBlock.findFirst({
                    where: {
                      OR: [
                        { blockerId: userId, blockedId: { in: peerIds } },
                        { blockerId: { in: peerIds }, blockedId: userId },
                      ],
                    },
                    select: { id: true },
                  }),
                )
              : false;

          if (!hasBlock) {
            await tx.outboxEvent.create({
              data: {
                id: generateUuidV7(),
                eventType: 'conversation.delivered.v1',
                aggregateType: 'Conversation',
                aggregateId: conversationId,
                payload: {
                  conversationId,
                  userId,
                  sequence: updated.last_delivered_sequence.toString(),
                  deliveredAt: updated.updated_at.toISOString(),
                  notifyUserIds: peerIds,
                },
                status: 'PENDING',
              },
            });
          }
        }

        return {
          conversationId: updated.conversation_id,
          lastDeliveredSequence: updated.last_delivered_sequence.toString(),
          updatedAt: updated.updated_at.toISOString(),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 5000 },
    );
  }

  /**
   * Searches discoverable recipients for messaging, strictly enforcing bidirectional block
   * exclusion, self-exclusion, and returning only safe public profile data.
   */
  public async searchRecipients(
    viewerUserId: string,
    query: string,
    limit: number = 20,
  ): Promise<RecipientProfile[]> {
    const trimmed = query.trim();
    if (!trimmed) {
      return [];
    }
    const take = Math.min(Math.max(limit, 1), 50);

    // 1. Get blocked user IDs bidirectionally
    const blocks = await this.prisma.userBlock.findMany({
      where: {
        OR: [{ blockerId: viewerUserId }, { blockedId: viewerUserId }],
      },
      select: {
        blockerId: true,
        blockedId: true,
      },
    });

    const blockedUserIds = new Set<string>();
    for (const b of blocks) {
      if (b.blockerId === viewerUserId) blockedUserIds.add(b.blockedId);
      if (b.blockedId === viewerUserId) blockedUserIds.add(b.blockerId);
    }
    blockedUserIds.add(viewerUserId); // Exclude self

    // 2. Query active non-admin users by name/profiles
    const users = await this.prisma.user.findMany({
      where: {
        id: { notIn: Array.from(blockedUserIds) },
        status: 'ACTIVE',
        adminUserRoles: { none: {} },
        userRoles: { none: { role: { name: 'ADMIN' } } },
        OR: [
          { firstName: { contains: trimmed, mode: 'insensitive' } },
          { lastName: { contains: trimmed, mode: 'insensitive' } },
          { creatorProfile: { locationCity: { contains: trimmed, mode: 'insensitive' } } },
          { brandProfile: { companyName: { contains: trimmed, mode: 'insensitive' } } },
          { podcasterProfile: { podcastName: { contains: trimmed, mode: 'insensitive' } } },
        ],
      },
      take,
      select: PARTICIPANT_USER_SELECT,
    });

    return users.map((u) => {
      let displayName = [u.firstName, u.lastName].filter(Boolean).join(' ') || 'User';
      let role = u.userRoles?.[0]?.role?.name || undefined;
      let isVerified = false;

      if (u.brandProfile) {
        if (u.brandProfile.companyName) displayName = u.brandProfile.companyName;
        isVerified = u.brandProfile.isVerified ?? false;
        role = 'BRAND';
      } else if (u.creatorProfile) {
        isVerified = u.creatorProfile.isVerified ?? false;
        role = 'CREATOR';
      } else if (u.podcasterProfile) {
        if (u.podcasterProfile.podcastName) displayName = u.podcasterProfile.podcastName;
        role = 'PODCASTER';
      } else if (u.professionalProfile) {
        role = 'PROFESSIONAL';
      }

      return {
        id: u.id,
        displayName,
        avatarUrl: u.avatarUrl,
        ...(role !== undefined ? { role } : {}),
        isVerified,
      };
    });
  }

  /**
   * Blocks a user. Emits a durable 'user.block.created.v1' outbox event within the same atomic transaction.
   */
  public async blockUser(
    blockerId: string,
    blockedId: string,
    reason?: string,
  ): Promise<UserBlockResponse> {
    if (blockerId === blockedId) {
      throw new SelfBlockNotAllowedError();
    }

    return await this.prisma.$transaction(
      async (tx) => {
        const block = await tx.userBlock.upsert({
          where: {
            blockerId_blockedId: {
              blockerId,
              blockedId,
            },
          },
          create: {
            id: generateUuidV7(),
            blockerId,
            blockedId,
            reason: reason ?? null,
          },
          update: {
            reason: reason ?? null,
          },
        });

        // Durably insert outbox event in the same transaction
        const outboxEventId = generateUuidV7();
        await tx.outboxEvent.create({
          data: {
            id: outboxEventId,
            eventType: 'user.block.created.v1',
            aggregateType: 'UserBlock',
            aggregateId: block.id,
            payload: {
              blockId: block.id,
              blockerId,
              blockedId,
              reason: block.reason,
              createdAt: block.createdAt.toISOString(),
            },
            status: 'PENDING',
          },
        });

        return {
          id: block.id,
          blockerId: block.blockerId,
          blockedId: block.blockedId,
          reason: block.reason,
          createdAt: block.createdAt.toISOString(),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 5000,
      },
    );
  }

  /**
   * Unblocks a user. Emits a durable 'user.block.removed.v1' outbox event within the same atomic transaction.
   */
  public async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const deleted = await tx.userBlock.deleteMany({
          where: {
            blockerId,
            blockedId,
          },
        });

        if (deleted.count > 0) {
          const outboxEventId = generateUuidV7();
          await tx.outboxEvent.create({
            data: {
              id: outboxEventId,
              eventType: 'user.block.removed.v1',
              aggregateType: 'UserBlock',
              aggregateId: outboxEventId,
              payload: {
                blockerId,
                blockedId,
                removedAt: new Date().toISOString(),
              },
              status: 'PENDING',
            },
          });
        }
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 5000,
      },
    );
  }

  /**
   * Checks if either user has blocked the other.
   */
  public async isBlocked(userA: string, userB: string): Promise<boolean> {
    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
    });
    return !!block;
  }

  /**
   * Lists blocks initiated by the authenticated user with cursor pagination.
   */
  public async listBlocks(
    blockerId: string,
    params?: { limit?: number; cursor?: string },
  ): Promise<ListBlocksResponse> {
    const limit = Math.min(Math.max(params?.limit || 20, 1), 100);

    const where: Prisma.UserBlockWhereInput = {
      blockerId,
    };

    if (params?.cursor) {
      where.id = { lt: params.cursor };
    }

    const blocks = await this.prisma.userBlock.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
    });

    const hasMore = blocks.length > limit;
    const items = hasMore ? blocks.slice(0, limit) : blocks;
    const lastItem = items[items.length - 1];
    const nextCursor = hasMore && lastItem !== undefined ? lastItem.id : null;

    return {
      items: items.map((b) => ({
        id: b.id,
        blockerId: b.blockerId,
        blockedId: b.blockedId,
        reason: b.reason,
        createdAt: b.createdAt.toISOString(),
      })),
      nextCursor,
      hasMore,
    };
  }

  /**
   * Creates an abuse report against a user, message, or assignment with anti-abuse guards.
   */
  public async createReport(reporterId: string, input: CreateReportInput): Promise<ReportResponse> {
    const { targetType, targetId, category, details, conversationId, blockUser } = input;

    // 1. Self-reporting check
    if (targetType === 'USER' && targetId === reporterId) {
      throw new SelfReportNotAllowedError('You cannot report your own user account.');
    }

    if (blockUser && targetType !== 'USER' && targetType !== 'MESSAGE') {
      throw new InvalidMessageRequestInputError(
        'blockUser option is only supported when reporting a USER or MESSAGE.',
      );
    }

    let resolvedConversationId: string | null = null;
    let blockTargetUserId: string | null = null;

    // 2. Validate target existence, conversation context, and author checks
    if (targetType === 'USER') {
      const user = await this.prisma.user.findUnique({
        where: { id: targetId },
        select: { id: true },
      });
      if (!user) {
        throw new ReportTargetNotFoundError('Target user was not found.');
      }
      blockTargetUserId = targetId;

      if (conversationId) {
        const conversation = await this.prisma.conversation.findFirst({
          where: {
            id: conversationId,
            deletedAt: null,
            AND: [
              { participants: { some: { userId: reporterId, leftAt: null } } },
              { participants: { some: { userId: targetId, leftAt: null } } },
            ],
          },
          select: { id: true },
        });
        if (!conversation) {
          throw new NotConversationParticipantError(
            'Both reporter and reported user must be active participants in the specified conversation.',
          );
        }
        resolvedConversationId = conversation.id;
      }
    } else if (targetType === 'MESSAGE') {
      const message = await this.prisma.message.findUnique({
        where: { id: targetId },
        select: { id: true, senderId: true, conversationId: true, deletedAt: true },
      });
      if (!message || message.deletedAt !== null) {
        throw new ReportTargetNotFoundError('Target message was not found or has been deleted.');
      }
      if (message.senderId === reporterId) {
        throw new SelfReportNotAllowedError('You cannot report your own message.');
      }
      if (conversationId && conversationId !== message.conversationId) {
        throw new ReportTargetNotFoundError(
          'Target message does not belong to the specified conversation.',
        );
      }
      // Reporter must be a participant in the conversation
      const participant = await this.prisma.conversationParticipant.findFirst({
        where: {
          conversationId: message.conversationId,
          userId: reporterId,
          leftAt: null,
        },
      });
      if (!participant) {
        throw new NotConversationParticipantError(
          'You are not a participant in the conversation containing the reported message.',
        );
      }
      resolvedConversationId = message.conversationId;
      blockTargetUserId = message.senderId;
    } else if (targetType === 'ASSIGNMENT') {
      const assignment = await this.prisma.assignment.findUnique({
        where: { id: targetId },
        select: { id: true },
      });
      if (!assignment) {
        throw new ReportTargetNotFoundError('Target assignment was not found.');
      }
    } else if (targetType === 'COMMUNITY_POST') {
      const post = await this.prisma.communityPost.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          authorId: true,
          deletedAt: true,
          communityId: true,
          community: { select: { visibility: true, status: true } },
        },
      });
      if (!post || post.deletedAt) {
        throw new ReportTargetNotFoundError('Target community post was not found.');
      }
      if (post.authorId === reporterId) {
        throw new SelfReportNotAllowedError('You cannot report your own community post.');
      }
      if (post.communityId && post.community?.visibility === 'PRIVATE') {
        const member = await this.prisma.communityMembership.findUnique({
          where: { communityId_userId: { communityId: post.communityId, userId: reporterId } },
          select: { status: true },
        });
        if (!member || member.status !== 'ACTIVE') {
          throw new ReportTargetNotFoundError('Target community post was not found.');
        }
      }
    } else if (targetType === 'COMMUNITY_COMMENT') {
      const comment = await this.prisma.communityComment.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          authorId: true,
          deletedAt: true,
          post: {
            select: {
              communityId: true,
              community: { select: { visibility: true } },
            },
          },
        },
      });
      if (!comment || comment.deletedAt) {
        throw new ReportTargetNotFoundError('Target community comment was not found.');
      }
      if (comment.authorId === reporterId) {
        throw new SelfReportNotAllowedError('You cannot report your own comment.');
      }
      const cid = comment.post?.communityId;
      if (cid && comment.post?.community?.visibility === 'PRIVATE') {
        const member = await this.prisma.communityMembership.findUnique({
          where: { communityId_userId: { communityId: cid, userId: reporterId } },
          select: { status: true },
        });
        if (!member || member.status !== 'ACTIVE') {
          throw new ReportTargetNotFoundError('Target community comment was not found.');
        }
      }
    } else if (targetType === 'COMMUNITY_EVENT') {
      const event = await this.prisma.communityEvent.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          organizerId: true,
          communityId: true,
          community: { select: { visibility: true } },
        },
      });
      if (!event) {
        throw new ReportTargetNotFoundError('Target community event was not found.');
      }
      if (event.organizerId === reporterId) {
        throw new SelfReportNotAllowedError('You cannot report your own event.');
      }
      if (event.communityId && event.community?.visibility === 'PRIVATE') {
        const member = await this.prisma.communityMembership.findUnique({
          where: { communityId_userId: { communityId: event.communityId, userId: reporterId } },
          select: { status: true },
        });
        if (!member || member.status !== 'ACTIVE') {
          throw new ReportTargetNotFoundError('Target community event was not found.');
        }
      }
    } else if (targetType === 'COMMUNITY') {
      const community = await this.prisma.community.findUnique({
        where: { id: targetId },
        select: { id: true, visibility: true, status: true },
      });
      if (!community || community.status === 'DRAFT') {
        throw new ReportTargetNotFoundError('Target community was not found.');
      }
      if (community.visibility === 'PRIVATE') {
        const member = await this.prisma.communityMembership.findUnique({
          where: { communityId_userId: { communityId: community.id, userId: reporterId } },
          select: { status: true },
        });
        if (!member || member.status !== 'ACTIVE') {
          throw new ReportTargetNotFoundError('Target community was not found.');
        }
      }
    } else if (targetType === 'CREATOR_COLLABORATION_REQUEST') {
      const collab = await this.prisma.creatorCollaborationRequest.findUnique({
        where: { id: targetId },
        select: {
          id: true,
          authorUserId: true,
          status: true,
          isHiddenByMod: true,
          deletedAt: true,
        },
      });
      if (!collab || collab.deletedAt || collab.isHiddenByMod || collab.status === 'DRAFT') {
        throw new ReportTargetNotFoundError('Target collaboration request was not found.');
      }
      if (collab.authorUserId === reporterId) {
        throw new SelfReportNotAllowedError('You cannot report your own collaboration request.');
      }
    }

    // 3. Atomically check for duplicate pending report and create within transaction
    const created = await this.prisma.$transaction(
      async (tx) => {
        // Concurrency-safe advisory transaction lock keyed on reporter + target
        const lockKey = `report:${reporterId}:${targetType}:${targetId}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

        const existingPending = await tx.report.findFirst({
          where: {
            reporterId,
            targetType,
            targetId,
            status: 'PENDING',
          },
        });

        if (existingPending) {
          throw new DuplicateReportError();
        }

        const reportId = generateUuidV7();
        const report = await tx.report.create({
          data: {
            id: reportId,
            reporterId,
            targetType,
            targetId,
            conversationId: resolvedConversationId,
            category,
            details,
            status: 'PENDING',
          },
        });

        let didBlock = false;
        if (blockUser && blockTargetUserId && blockTargetUserId !== reporterId) {
          const block = await tx.userBlock.upsert({
            where: {
              blockerId_blockedId: {
                blockerId: reporterId,
                blockedId: blockTargetUserId,
              },
            },
            create: {
              id: generateUuidV7(),
              blockerId: reporterId,
              blockedId: blockTargetUserId,
              reason: `Reported (${category})`.slice(0, 255),
            },
            update: {},
          });

          await tx.outboxEvent.create({
            data: {
              id: generateUuidV7(),
              eventType: 'user.block.created.v1',
              aggregateType: 'UserBlock',
              aggregateId: block.id,
              payload: {
                blockId: block.id,
                blockerId: reporterId,
                blockedId: blockTargetUserId,
                reason: block.reason,
                createdAt: block.createdAt.toISOString(),
              },
              status: 'PENDING',
            },
          });
          didBlock = true;
        }

        return { report, didBlock };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 5000,
      },
    );

    return {
      id: created.report.id,
      reporterId: created.report.reporterId,
      targetType: created.report.targetType as any,
      targetId: created.report.targetId,
      conversationId: created.report.conversationId ?? null,
      category: created.report.category as any,
      details: created.report.details,
      status: created.report.status as any,
      ...(created.didBlock ? { blockedUser: true } : {}),
      createdAt: created.report.createdAt.toISOString(),
      updatedAt: created.report.updatedAt.toISOString(),
    };
  }

  private formatMessage(
    m: Message & {
      attachments?: Array<MessageAttachment & { mediaAsset?: { originalName: string } | null }>;
    },
    deliveryStatus?: MessageDeliveryStatus,
  ): MessageResponse {
    return {
      id: m.id,
      conversationId: m.conversationId,
      senderId: m.senderId,
      sequence: m.sequence.toString(),
      clientMessageId: m.clientMessageId,
      content: m.content,
      status: m.status,
      ...(deliveryStatus ? { deliveryStatus } : {}),
      attachments: (m.attachments || []).map((a) => ({
        id: a.id,
        messageId: a.messageId,
        mediaAssetId: a.mediaAssetId,
        position: a.position,
        mediaType: a.mediaType ?? null,
        mimeType: a.mimeType ?? null,
        fileName: a.mediaAsset?.originalName ?? null,
        sizeBytes: a.sizeBytes ?? null,
        width: a.width ?? null,
        height: a.height ?? null,
        durationMs: a.durationMs ?? null,
        createdAt: a.createdAt.toISOString(),
      })),
      deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  private formatParticipantProfile(
    user?: ParticipantWithUser['user'],
  ): ConversationParticipantProfile | undefined {
    if (!user) {
      return undefined;
    }

    const brand = user.brandProfile && !user.brandProfile.deletedAt ? user.brandProfile : null;
    const creator =
      user.creatorProfile && !user.creatorProfile.deletedAt ? user.creatorProfile : null;
    const professional =
      user.professionalProfile && !user.professionalProfile.deletedAt
        ? user.professionalProfile
        : null;
    const podcaster =
      user.podcasterProfile && !user.podcasterProfile.deletedAt ? user.podcasterProfile : null;

    let displayName = [user.firstName, user.lastName].filter(Boolean).join(' ');
    if (!displayName && brand?.companyName) {
      displayName = brand.companyName;
    } else if (!displayName && podcaster?.podcastName) {
      displayName = podcaster.podcastName;
    } else if (!displayName) {
      displayName = user.id ? `User ${user.id.slice(0, 8)}` : 'User';
    }

    let role: string | undefined;
    if (user.userRoles && user.userRoles.length > 0 && user.userRoles[0]?.role?.name) {
      role = user.userRoles[0].role.name;
    } else if (brand) {
      role = 'BRAND';
    } else if (creator) {
      role = 'CREATOR';
    } else if (professional) {
      role = 'PROFESSIONAL';
    } else if (podcaster) {
      role = 'PODCASTER';
    }

    const city = creator?.locationCity || professional?.locationCity;
    const country = creator?.locationCountry || professional?.locationCountry;
    const location = [city, country].filter(Boolean).join(', ') || null;

    const isVerified = Boolean(creator?.isVerified || brand?.isVerified);

    return {
      displayName,
      avatarUrl: user.avatarUrl ?? null,
      ...(role ? { role } : {}),
      ...(location ? { location } : {}),
      ...(isVerified ? { isVerified } : {}),
    };
  }

  private formatDirectConversation(
    c: Conversation & { participants: ParticipantWithUser[] },
    unreadCount?: number,
  ): DirectConversationResponse {
    return {
      id: c.id,
      type: c.type,
      title: c.title,
      assignmentId: c.assignmentId,
      applicationId: c.applicationId,
      collaborationRequestId: c.collaborationRequestId ?? null,
      currentSequence: c.currentSequence.toString(),
      lastMessageAt: c.lastMessageAt ? c.lastMessageAt.toISOString() : null,
      lastMessagePreview: c.lastMessagePreview ?? null,
      lastMessageSenderId: c.lastMessageSenderId ?? null,
      requestStatus: (c.requestStatus as ConversationRequestStatus) ?? 'ACCEPTED',
      initiatedById: c.initiatedById ?? null,
      respondedAt: c.respondedAt ? c.respondedAt.toISOString() : null,
      requestMessageCount: c.requestMessageCount ?? 0,
      participants: c.participants.map((p) => {
        const profile = this.formatParticipantProfile(p.user);
        const pDelivered = p.lastDeliveredSequence ?? 0n;
        const deliveredSeq =
          pDelivered > p.lastReadSequence ? pDelivered.toString() : p.lastReadSequence.toString();

        return {
          id: p.id,
          conversationId: p.conversationId,
          userId: p.userId,
          role: p.role,
          lastReadSequence: p.lastReadSequence.toString(),
          lastDeliveredSequence: deliveredSeq,
          lastDeliveredAt: p.lastDeliveredAt ? p.lastDeliveredAt.toISOString() : null,
          lastReadAt: p.lastReadAt ? p.lastReadAt.toISOString() : null,
          mutedUntil: p.mutedUntil ? p.mutedUntil.toISOString() : null,
          leftAt: p.leftAt ? p.leftAt.toISOString() : null,
          joinedAt: p.joinedAt.toISOString(),
          updatedAt: p.updatedAt.toISOString(),
          ...(profile ? { profile } : {}),
        };
      }),
      ...(unreadCount !== undefined ? { unreadCount } : {}),
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }
  /**
   * Submits a new peer-to-peer message request.
   * Enforces self-messaging guard, 500-char text limit, bidirectional block check,
   * active recipient check, 30-day decline cooldown, 24-hour cancellation anti-churn cooldown,
   * and partial unique pending check.
   */
  public async createMessageRequest(params: {
    senderId: string;
    recipientId: string;
    initialMessage: string;
    expiresAt?: Date;
  }): Promise<MessageRequest> {
    const { senderId, recipientId } = params;
    const initialMessage = (params.initialMessage || '').trim();

    if (senderId === recipientId) {
      throw new SelfMessageRequestNotAllowedError();
    }

    if (!initialMessage || initialMessage.length > 500) {
      throw new InvalidMessageRequestInputError(
        'Initial message must be between 1 and 500 characters.',
      );
    }

    if (/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/.test(params.initialMessage || '')) {
      throw new InvalidMessageRequestInputError(
        'Initial message contains disallowed control characters.',
      );
    }

    if (await this.isBlocked(senderId, recipientId)) {
      throw new UserBlockedError();
    }

    const recipient = await this.prisma.user.findUnique({
      where: { id: recipientId },
      select: { id: true, status: true },
    });

    if (!recipient || recipient.status === 'DEACTIVATED') {
      throw new UserNotFoundError('Recipient user not found or deactivated.');
    }

    // Rate limit: max 10 requests per hour per user
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const hourlyCount = await this.prisma.messageRequest.count({
      where: {
        senderId,
        createdAt: { gte: oneHourAgo },
      },
    });
    if (hourlyCount >= 10) {
      throw new MessageRequestLimitExceededError(
        'Hourly message request limit exceeded (max 10/hour).',
      );
    }

    // Cooldown check: 30-day decline cooldown
    const declineCooldownCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentDecline = await this.prisma.messageRequest.findFirst({
      where: {
        senderId,
        recipientId,
        status: 'DECLINED',
        respondedAt: { gte: declineCooldownCutoff },
      },
    });
    if (recentDecline) {
      throw new MessageRequestCooldownActiveError(
        'Recipient has declined a request within the last 30 days.',
      );
    }

    // Anti-churn cooldown: 24-hour cancellation cooldown
    const cancelCooldownCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentCancel = await this.prisma.messageRequest.findFirst({
      where: {
        senderId,
        recipientId,
        status: 'CANCELLED',
        updatedAt: { gte: cancelCooldownCutoff },
      },
    });
    if (recentCancel) {
      throw new MessageRequestCooldownActiveError(
        'Please wait 24 hours after cancelling before sending another request to this recipient.',
      );
    }

    // Rolling 30-day cap: max 3 requests to same recipient in 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recipientRequestCount = await this.prisma.messageRequest.count({
      where: {
        senderId,
        recipientId,
        createdAt: { gte: thirtyDaysAgo },
      },
    });
    if (recipientRequestCount >= 3) {
      throw new MessageRequestLimitExceededError(
        'Recipient contact frequency limit reached (maximum 3 requests per 30 days).',
      );
    }

    // Check existing PENDING request with lazy expiry
    const existingPending = await this.prisma.messageRequest.findFirst({
      where: {
        senderId,
        recipientId,
        status: 'PENDING',
      },
    });

    if (existingPending) {
      if (existingPending.expiresAt < new Date()) {
        await this.prisma.messageRequest.update({
          where: { id: existingPending.id },
          data: { status: 'EXPIRED' },
        });
      } else {
        throw new DuplicateMessageRequestError();
      }
    }

    const id = generateUuidV7();
    const expiresAt = params.expiresAt || new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const created = await tx.messageRequest.create({
            data: {
              id,
              senderId,
              recipientId,
              initialMessage,
              status: 'PENDING',
              expiresAt,
            },
          });

          // Insert outbox event for message_request.created.v1 in the SAME transaction
          await tx.outboxEvent.create({
            data: {
              id: generateUuidV7(),
              eventType: 'message_request.created.v1',
              aggregateType: 'MessageRequest',
              aggregateId: id,
              payload: {
                requestId: id,
                senderId,
                recipientId,
                initialMessage,
                expiresAt: expiresAt.toISOString(),
                createdAt: created.createdAt.toISOString(),
              },
            },
          });

          return created;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          timeout: 5000,
        },
      );
    } catch (err: any) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new DuplicateMessageRequestError();
      }
      throw err;
    }
  }

  /**
   * Retrieves a message request by ID, applying lazy expiry and anti-enumeration.
   */
  public async getMessageRequestById(
    id: string,
    viewerUserId?: string,
  ): Promise<(MessageRequest & { senderProfile?: ConversationParticipantProfile }) | null> {
    const request = await this.prisma.messageRequest.findUnique({
      where: { id },
      include: {
        sender: {
          select: PARTICIPANT_USER_SELECT,
        },
      },
    });

    if (!request) {
      return null;
    }

    // Anti-enumeration: if viewer is supplied, must be sender or recipient
    if (viewerUserId && request.senderId !== viewerUserId && request.recipientId !== viewerUserId) {
      throw new MessageRequestNotFoundError();
    }

    // Lazy expiry check
    if (request.status === 'PENDING' && request.expiresAt < new Date()) {
      await this.prisma.messageRequest.update({
        where: { id },
        data: { status: 'EXPIRED' },
      });
      request.status = 'EXPIRED';
    }

    const { sender, ...rest } = request;
    const senderProfile = this.formatParticipantProfile(sender as any);

    return {
      ...rest,
      ...(senderProfile ? { senderProfile } : {}),
    };
  }

  /**
   * Lists message requests with keyset cursor pagination.
   */
  public async listMessageRequests(params: {
    userId: string;
    direction?: 'incoming' | 'outgoing';
    status?: MessageRequestStatus;
    limit?: number;
    cursor?: string;
  }): Promise<{
    items: Array<MessageRequest & { senderProfile?: ConversationParticipantProfile }>;
    nextCursor: string | null;
    hasMore: boolean;
  }> {
    const { userId, direction = 'incoming', status = 'PENDING', limit = 20, cursor } = params;
    const clampedLimit = Math.max(1, Math.min(limit, 50));

    const where: Prisma.MessageRequestWhereInput = {
      status,
      ...(direction === 'incoming' ? { recipientId: userId } : { senderId: userId }),
    };

    if (cursor) {
      try {
        const raw = Buffer.from(cursor, 'base64url').toString('utf-8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.c === 'string' && typeof parsed.id === 'string') {
          const d = new Date(parsed.c);
          if (!isNaN(d.getTime())) {
            where.OR = [{ createdAt: { lt: d } }, { createdAt: d, id: { lt: parsed.id } }];
          } else {
            throw new InvalidMessageCursorError(
              'The message request pagination cursor timestamp is invalid.',
            );
          }
        } else {
          throw new InvalidMessageCursorError(
            'The message request pagination cursor is invalid or malformed.',
          );
        }
      } catch (err) {
        if (err instanceof InvalidMessageCursorError) throw err;
        throw new InvalidMessageCursorError(
          'The message request pagination cursor is invalid or malformed.',
        );
      }
    }

    const rows = await this.prisma.messageRequest.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: clampedLimit + 1,
      include: {
        sender: {
          select: PARTICIPANT_USER_SELECT,
        },
      },
    });

    const hasMore = rows.length > clampedLimit;
    const items = hasMore ? rows.slice(0, clampedLimit) : rows;

    const formattedItems = items.map((r) => {
      const { sender, ...rest } = r;
      const senderProfile = this.formatParticipantProfile(sender as any);
      return {
        ...rest,
        ...(senderProfile ? { senderProfile } : {}),
      };
    });

    const nextCursor =
      hasMore && items.length > 0
        ? Buffer.from(
            JSON.stringify({
              c: items[items.length - 1]!.createdAt.toISOString(),
              id: items[items.length - 1]!.id,
            }),
            'utf-8',
          ).toString('base64url')
        : null;

    return {
      items: formattedItems,
      nextCursor,
      hasMore,
    };
  }

  /**
   * Accepts a message request atomically.
   * Acquires a PostgreSQL transaction advisory lock, verifies state,
   * creates or retrieves direct conversation, creates sequence 1 message,
   * updates request to ACCEPTED, and enqueues outbox events.
   */
  public async acceptMessageRequest(
    id: string,
    recipientId: string,
  ): Promise<{
    request: MessageRequest;
    conversation: DirectConversationResponse;
  }> {
    let isExpired = false;

    const result = await this.prisma.$transaction(
      async (tx) => {
        const lockKey = `msg_req:${id}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

        const request = await tx.messageRequest.findUnique({
          where: { id },
        });

        if (!request || request.recipientId !== recipientId) {
          throw new MessageRequestNotFoundError();
        }

        // Idempotent resolution
        if (request.status === 'ACCEPTED' && request.conversationId) {
          const existingConv = await tx.conversation.findUnique({
            where: { id: request.conversationId },
            include: {
              participants: {
                include: {
                  user: {
                    select: PARTICIPANT_USER_SELECT,
                  },
                },
              },
            },
          });
          if (existingConv) {
            return {
              request,
              conversation: this.formatDirectConversation(existingConv as any),
            };
          }
        }

        if (request.status !== 'PENDING') {
          throw new MessageRequestInvalidStateError(
            `Cannot accept message request in state '${request.status}'.`,
          );
        }

        const now = new Date();
        if (request.expiresAt <= now) {
          const updateRes = await tx.messageRequest.updateMany({
            where: {
              id,
              status: 'PENDING',
              expiresAt: { lte: now },
            },
            data: {
              status: 'EXPIRED',
              respondedAt: now,
            },
          });

          if (updateRes.count > 0) {
            await tx.outboxEvent.create({
              data: {
                id: generateUuidV7(),
                eventType: 'message_request.expired.v1',
                aggregateType: 'MessageRequest',
                aggregateId: id,
                payload: {
                  requestId: id,
                  senderId: request.senderId,
                  recipientId: request.recipientId,
                  expiredAt: now.toISOString(),
                },
                status: 'PENDING',
              },
            });
          }

          isExpired = true;
          return null as any;
        }

        const blocked = await this.isBlocked(request.senderId, recipientId);
        if (blocked) {
          await tx.messageRequest.update({
            where: { id },
            data: { status: 'CANCELLED' },
          });
          throw new UserBlockedError();
        }

        // Deterministic lock key for this user pair
        const convLockKey = [request.senderId, recipientId].sort().join(':');
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'direct_conv:' + convLockKey}))`;

        // Check if an existing direct conversation already exists between peers
        let conversationId = request.conversationId;
        let conversationRecord: any;

        if (!conversationId) {
          const existingDirect = await tx.conversation.findFirst({
            where: {
              type: 'DIRECT',
              deletedAt: null,
              AND: [
                { participants: { some: { userId: request.senderId, leftAt: null } } },
                { participants: { some: { userId: recipientId, leftAt: null } } },
              ],
            },
            include: {
              participants: {
                include: {
                  user: { select: PARTICIPANT_USER_SELECT },
                },
              },
            },
          });

          if (existingDirect) {
            conversationId = existingDirect.id;
            conversationRecord = existingDirect;
          }
        }

        if (!conversationId) {
          conversationId = generateUuidV7();
          const acceptedNow = new Date();
          const initialPreview = deriveMessagePreview(request.initialMessage, []);
          conversationRecord = await tx.conversation.create({
            data: {
              id: conversationId,
              type: 'DIRECT',
              currentSequence: 1n,
              lastMessageAt: acceptedNow,
              lastMessagePreview: initialPreview,
              lastMessageSenderId: request.senderId,
              requestStatus: 'ACCEPTED',
              initiatedById: request.senderId,
              respondedAt: acceptedNow,
              participants: {
                create: [
                  {
                    id: generateUuidV7(),
                    userId: request.senderId,
                    role: 'MEMBER',
                    lastReadSequence: 0n,
                  },
                  {
                    id: generateUuidV7(),
                    userId: recipientId,
                    role: 'MEMBER',
                    lastReadSequence: 0n,
                  },
                ],
              },
            },
            include: {
              participants: {
                include: {
                  user: { select: PARTICIPANT_USER_SELECT },
                },
              },
            },
          });

          // Create sequence 1 message with initialMessage
          const messageId = generateUuidV7();
          await tx.message.create({
            data: {
              id: messageId,
              conversationId,
              senderId: request.senderId,
              sequence: 1n,
              clientMessageId: `req-${request.id}`,
              content: request.initialMessage,
              status: 'SENT',
              createdAt: acceptedNow,
            },
          });

          // Outbox event for sequence 1 message
          await tx.outboxEvent.create({
            data: {
              id: generateUuidV7(),
              eventType: 'message.created.v1',
              aggregateType: 'Message',
              aggregateId: messageId,
              payload: {
                messageId,
                conversationId,
                senderId: request.senderId,
                sequence: '1',
                clientMessageId: `req-${request.id}`,
                content: request.initialMessage,
                attachmentCount: 0,
                requestStatus: 'ACCEPTED',
                lastMessagePreview: initialPreview,
                recipientIds: [recipientId],
                createdAt: acceptedNow.toISOString(),
              },
            },
          });
        }

        const updatedRequest = await tx.messageRequest.update({
          where: { id },
          data: {
            status: 'ACCEPTED',
            conversationId,
            respondedAt: new Date(),
          },
        });

        // Enqueue outbox event for request acceptance
        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'message_request.accepted.v1',
            aggregateType: 'MessageRequest',
            aggregateId: id,
            payload: {
              requestId: id,
              senderId: request.senderId,
              recipientId,
              conversationId,
              acceptedAt: new Date().toISOString(),
            },
          },
        });

        return {
          request: updatedRequest,
          conversation: this.formatDirectConversation(conversationRecord),
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 10000,
      },
    );

    if (isExpired || !result) {
      throw new MessageRequestInvalidStateError('Message request has expired.');
    }

    return result;
  }

  /**
   * Declines a message request atomically.
   */
  public async declineMessageRequest(
    id: string,
    recipientId: string,
    reason?: string,
  ): Promise<MessageRequest> {
    return await this.prisma.$transaction(
      async (tx) => {
        const lockKey = `msg_req:${id}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

        const request = await tx.messageRequest.findUnique({
          where: { id },
        });

        if (!request || request.recipientId !== recipientId) {
          throw new MessageRequestNotFoundError();
        }

        if (request.status === 'DECLINED') {
          return request;
        }

        if (request.status !== 'PENDING') {
          throw new MessageRequestInvalidStateError(
            `Cannot decline message request in state '${request.status}'.`,
          );
        }

        const updated = await tx.messageRequest.update({
          where: { id },
          data: {
            status: 'DECLINED',
            declinedReason: reason || null,
            respondedAt: new Date(),
          },
        });

        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'message_request.declined.v1',
            aggregateType: 'MessageRequest',
            aggregateId: id,
            payload: {
              requestId: id,
              senderId: request.senderId,
              recipientId,
              declinedAt: new Date().toISOString(),
              reason: reason || null,
            },
          },
        });

        return updated;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 5000,
      },
    );
  }

  /**
   * Cancels a pending message request by the sender.
   */
  public async cancelMessageRequest(id: string, senderId: string): Promise<MessageRequest> {
    return await this.prisma.$transaction(
      async (tx) => {
        const lockKey = `msg_req:${id}`;
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

        const request = await tx.messageRequest.findUnique({
          where: { id },
        });

        if (!request || request.senderId !== senderId) {
          throw new MessageRequestNotFoundError();
        }

        if (request.status === 'CANCELLED') {
          return request;
        }

        if (request.status !== 'PENDING') {
          throw new MessageRequestInvalidStateError(
            `Cannot cancel message request in state '${request.status}'.`,
          );
        }

        const updated = await tx.messageRequest.update({
          where: { id },
          data: {
            status: 'CANCELLED',
          },
        });

        await tx.outboxEvent.create({
          data: {
            id: generateUuidV7(),
            eventType: 'message_request.cancelled.v1',
            aggregateType: 'MessageRequest',
            aggregateId: id,
            payload: {
              requestId: id,
              senderId,
              recipientId: request.recipientId,
              cancelledAt: new Date().toISOString(),
            },
          },
        });

        return updated;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: 5000,
      },
    );
  }
}

export const messagingRepository = new MessagingRepository();
