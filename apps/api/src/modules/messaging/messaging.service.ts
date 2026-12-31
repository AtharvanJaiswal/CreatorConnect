import {
  messagingRepository,
  type IMessagingRepository,
  type PreloadedPeerPresenceUser,
  getPreloadedPeersForConversationsResponse,
  conversationAuthorizationService,
  type IConversationAuthorizationService,
  getPrismaClient,
  type PrismaClient,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { notificationsService } from '../notifications/notifications.service.js';
import type {
  CreateDirectConversationInput,
  DirectConversationResponse,
  ListConversationsQuery,
  ListConversationsResponse,
  ListMessagesQuery,
  ListMessagesResponse,
  SendMessageInput,
  MessageResponse,
  MarkReadInput,
  MarkReadResponse,
  MarkDeliveredInput,
  MarkDeliveredResponse,
  RecipientSearchQuery,
  RecipientSearchResponse,
  CreateBlockInput,
  UserBlockResponse,
  ListBlocksQuery,
  ListBlocksResponse,
  CreateReportInput,
  ReportResponse,
  EditMessageInput,
  AttachmentDownloadResponse,
  CreateMessageRequestInput,
  DeclineMessageRequestInput,
  MessageRequestResponse,
  AcceptMessageRequestResponse,
  ListMessageRequestsQuery,
  ListMessageRequestsResponse,
  ConversationBucket,
  DeclineConversationInput,
  PresenceStatus,
} from '@creatorconnect/contracts';
import {
  MessageRequestNotFoundError,
  InvalidMessageRequestInputError,
  MessagingError,
} from '@creatorconnect/database';
import {
  createStorageProvider,
  MockStorageService,
  PRESIGNED_READ_TTL_SECONDS,
  type IStorageService,
} from '../media/storage.service.js';
import { presenceService, PresenceService } from '../../services/presence.service.js';
import { AvatarUrlResolver } from '../media/avatar-url.resolver.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export class MessagingService {
  private avatarResolver: AvatarUrlResolver;

  constructor(
    private repo: IMessagingRepository = messagingRepository,
    private authService: IConversationAuthorizationService = conversationAuthorizationService,
    private prisma: PrismaClient = getPrismaClient(),
    public storage: IStorageService = process.env.NODE_ENV === 'test'
      ? new MockStorageService()
      : createStorageProvider('S3'),
    private presenceSvc: PresenceService = presenceService,
    avatarResolver?: AvatarUrlResolver,
  ) {
    this.avatarResolver = avatarResolver || new AvatarUrlResolver({ prisma: this.prisma });
  }

  private async enrichConversationsWithAvatars(
    conversations: DirectConversationResponse[],
  ): Promise<DirectConversationResponse[]> {
    if (conversations.length === 0) return conversations;
    const userIds = conversations.flatMap((c) => c.participants.map((p) => p.userId));
    const avatarMap = await this.avatarResolver.resolveAvatarUrlMapByUserIds(userIds, {
      preferThumbnail: true,
    });

    return conversations.map((c) => ({
      ...c,
      participants: c.participants.map((p) =>
        p.profile
          ? {
              ...p,
              profile: {
                ...p.profile,
                avatarUrl: avatarMap.has(p.userId)
                  ? (avatarMap.get(p.userId) ?? null)
                  : p.profile.avatarUrl,
              },
            }
          : p,
      ),
    }));
  }

  private async enrichMessageRequestsWithAvatars(
    requests: MessageRequestResponse[],
  ): Promise<MessageRequestResponse[]> {
    if (requests.length === 0) return requests;
    const userIds = requests.map((r) => r.senderId).filter(Boolean);
    const avatarMap = await this.avatarResolver.resolveAvatarUrlMapByUserIds(userIds, {
      preferThumbnail: true,
    });

    return requests.map((r) => {
      if (!r.senderProfile) return r;
      return {
        ...r,
        senderProfile: {
          ...r.senderProfile,
          avatarUrl: avatarMap.has(r.senderId)
            ? (avatarMap.get(r.senderId) ?? null)
            : r.senderProfile.avatarUrl,
        },
      };
    });
  }

  private async enrichConversationsWithPresence(
    viewerUserId: string,
    conversations: DirectConversationResponse[],
    preloadedPeers?: ReadonlyMap<string, PreloadedPeerPresenceUser>,
  ): Promise<DirectConversationResponse[]> {
    if (conversations.length === 0) return conversations;
    const acceptedConversations = conversations.filter(
      (c) => c.requestStatus === 'ACCEPTED' || !c.requestStatus,
    );
    const peerIds = acceptedConversations
      .map((c) => c.participants.find((p) => p.userId !== viewerUserId && !p.leftAt)?.userId)
      .filter((id): id is string => Boolean(id));
    if (peerIds.length === 0) {
      return conversations.map((c) => ({ ...c, peerPresence: null }));
    }

    const presenceMap = await this.presenceSvc
      .getPresenceForContacts(viewerUserId, peerIds, {
        skipConversationCheck: true,
        ...(preloadedPeers ? { preloadedUsers: preloadedPeers } : {}),
      })
      .catch(() => new Map<string, PresenceStatus>());

    return conversations.map((c) => {
      const peer = c.participants.find((p) => p.userId !== viewerUserId && !p.leftAt);
      const peerPresence = peer ? (presenceMap.get(peer.userId) ?? null) : null;
      return {
        ...c,
        peerPresence: c.requestStatus === 'ACCEPTED' || !c.requestStatus ? peerPresence : null,
      };
    });
  }

  private async attachSignedUrlsToMessages(
    messages: MessageResponse[],
  ): Promise<MessageResponse[]> {
    if (messages.length === 0) return messages;
    const assetIds = Array.from(
      new Set(messages.flatMap((m) => m.attachments.map((a) => a.mediaAssetId))),
    );
    const senderIds = Array.from(new Set(messages.map((m) => m.senderId).filter(Boolean)));

    const avatarMapPromise = this.avatarResolver.resolveAvatarUrlMapByUserIds(senderIds, {
      preferThumbnail: true,
    });

    const signedByAssetId = new Map<
      string,
      {
        downloadUrl: string | null;
        thumbnailUrl: string | null;
        previewUrl: string | null;
        fileName: string;
      }
    >();

    if (assetIds.length > 0) {
      const assets = await this.prisma.mediaAsset.findMany({
        where: { id: { in: assetIds }, status: 'ACTIVE' },
        select: {
          id: true,
          storageKey: true,
          thumbnailKey: true,
          previewKey: true,
          originalName: true,
        },
      });

      await Promise.all(
        assets.map(async (asset) => {
          try {
            const [downloadUrl, thumbnailUrl, previewUrl] = await Promise.all([
              this.storage.getDownloadUrl(asset.storageKey, PRESIGNED_READ_TTL_SECONDS, true),
              asset.thumbnailKey
                ? this.storage.getDownloadUrl(asset.thumbnailKey, PRESIGNED_READ_TTL_SECONDS, true)
                : Promise.resolve(null),
              asset.previewKey
                ? this.storage.getDownloadUrl(asset.previewKey, PRESIGNED_READ_TTL_SECONDS, true)
                : Promise.resolve(null),
            ]);
            signedByAssetId.set(asset.id, {
              downloadUrl,
              thumbnailUrl,
              previewUrl,
              fileName: asset.originalName,
            });
          } catch {
            // Keep attachment metadata even if signing fails for one asset
          }
        }),
      );
    }

    const avatarMap = await avatarMapPromise;

    return messages.map((m) => {
      const resolvedSenderAvatar = avatarMap.has(m.senderId)
        ? (avatarMap.get(m.senderId) ?? null)
        : (m.senderAvatarUrl ?? null);

      return {
        ...m,
        senderAvatarUrl: resolvedSenderAvatar,
        attachments: m.attachments.map((att) => {
          const signed = signedByAssetId.get(att.mediaAssetId);
          if (!signed) return att;
          return {
            ...att,
            fileName: att.fileName ?? signed.fileName,
            downloadUrl: signed.downloadUrl,
            thumbnailUrl: signed.thumbnailUrl,
            previewUrl: signed.previewUrl,
            expiresInSeconds: PRESIGNED_READ_TTL_SECONDS,
          };
        }),
      };
    });
  }

  /**
   * Creates or retrieves a direct conversation between the authenticated user and a recipient.
   * Cold DMs without prior relationship/consent start in REQUEST_PENDING.
   */
  public async createOrGetDirectConversation(
    initiatorUserId: string,
    input: CreateDirectConversationInput,
  ): Promise<DirectConversationResponse> {
    let requestStatus: 'ACCEPTED' | 'REQUEST_PENDING' = 'ACCEPTED';
    if (typeof (this.authService as any).resolveDirectConversationStartPolicy === 'function') {
      const policy = await (this.authService as any).resolveDirectConversationStartPolicy(
        initiatorUserId,
        input.recipientId,
      );
      requestStatus = policy.requestStatus;
    } else {
      await this.authService.assertCanStartDirectConversation(initiatorUserId, input.recipientId);
    }

    const context: {
      assignmentId?: string;
      applicationId?: string;
      collaborationRequestId?: string;
      requestStatus?: 'ACCEPTED' | 'REQUEST_PENDING';
    } = { requestStatus };
    if (input.assignmentId !== undefined) context.assignmentId = input.assignmentId;
    if (input.applicationId !== undefined) context.applicationId = input.applicationId;
    if (input.collaborationRequestId !== undefined) {
      context.collaborationRequestId = input.collaborationRequestId;
    }

    const conv = await this.repo.createOrGetDirectConversation(
      initiatorUserId,
      input.recipientId,
      context,
    );
    const [withAvatars] = await this.enrichConversationsWithAvatars([conv]);
    const [enriched] = await this.enrichConversationsWithPresence(initiatorUserId, [
      withAvatars || conv,
    ]);
    return enriched || withAvatars || conv;
  }

  /**
   * Lists the authenticated user's active conversations filtered by bucket.
   */
  public async listUserConversations(
    userId: string,
    query?: ListConversationsQuery,
  ): Promise<ListConversationsResponse> {
    const params: { bucket?: ConversationBucket; limit?: number; cursor?: string } = {};
    if (query?.bucket !== undefined) params.bucket = query.bucket;
    if (query?.limit !== undefined) params.limit = query.limit;
    if (query?.cursor !== undefined) params.cursor = query.cursor;

    const res = await this.repo.listUserConversations(
      userId,
      Object.keys(params).length > 0 ? params : undefined,
    );
    const preloadedPeers = getPreloadedPeersForConversationsResponse(res);
    const [withPresence, withAvatars] = await Promise.all([
      this.enrichConversationsWithPresence(userId, res.items, preloadedPeers),
      this.enrichConversationsWithAvatars(res.items),
    ]);
    const avatarByConvId = new Map(withAvatars.map((c) => [c.id, c]));
    return {
      ...res,
      items: withPresence.map((c) => ({
        ...c,
        participants: avatarByConvId.get(c.id)?.participants ?? c.participants,
      })),
    };
  }

  /**
   * Gets a specific direct conversation by ID for an active participant.
   */
  public async getConversationById(
    conversationId: string,
    userId: string,
  ): Promise<DirectConversationResponse> {
    await this.authService.assertCanAccessConversation(conversationId, userId);
    const conv = await this.repo.getConversationById(conversationId, userId);
    const [withAvatars] = await this.enrichConversationsWithAvatars([conv]);
    const [enriched] = await this.enrichConversationsWithPresence(userId, [withAvatars || conv]);
    return enriched || withAvatars || conv;
  }

  /**
   * Accepts an incoming REQUEST_PENDING conversation.
   */
  public async acceptConversation(
    conversationId: string,
    userId: string,
  ): Promise<DirectConversationResponse> {
    await this.authService.assertCanAccessConversation(conversationId, userId);
    const conv = await this.repo.acceptConversation(conversationId, userId);
    const [withAvatars] = await this.enrichConversationsWithAvatars([conv]);
    const [enriched] = await this.enrichConversationsWithPresence(userId, [withAvatars || conv]);
    return enriched || withAvatars || conv;
  }

  /**
   * Declines an incoming REQUEST_PENDING conversation (and optionally blocks the initiator).
   */
  public async declineConversation(
    conversationId: string,
    userId: string,
    input?: DeclineConversationInput,
  ): Promise<DirectConversationResponse> {
    await this.authService.assertCanAccessConversation(conversationId, userId);
    const conv = await this.repo.declineConversation(conversationId, userId, input);
    const [withAvatars] = await this.enrichConversationsWithAvatars([conv]);
    const [enriched] = await this.enrichConversationsWithPresence(userId, [withAvatars || conv]);
    return enriched || withAvatars || conv;
  }

  /**
   * Retrieves paginated messages for an active conversation participant with signed attachment URLs.
   */
  public async listMessages(
    conversationId: string,
    userId: string,
    query?: ListMessagesQuery,
  ): Promise<ListMessagesResponse> {
    await this.authService.assertCanReadMessages(conversationId, userId);

    const params: {
      conversationId: string;
      userId: string;
      cursor?: string;
      limit?: number;
      direction?: 'prev' | 'next';
    } = {
      conversationId,
      userId,
    };
    if (query?.cursor !== undefined) params.cursor = query.cursor;
    if (query?.limit !== undefined) params.limit = query.limit;
    if (query?.direction !== undefined) params.direction = query.direction;

    const res = await this.repo.listMessages(params);
    return {
      ...res,
      items: await this.attachSignedUrlsToMessages(res.items),
    };
  }

  /**
   * Sends a message within a conversation with client-side idempotency,
   * returning whether this call was an idempotent replay (200) or new insert (201).
   */
  public async sendMessageWithStatus(
    conversationId: string,
    senderId: string,
    input: SendMessageInput,
  ): Promise<{ message: MessageResponse; isIdempotentReplay: boolean }> {
    await this.authService.assertCanSendMessage(conversationId, senderId);

    const mergedAssetIds = Array.from(
      new Set([...(input.mediaAssetIds || []), ...(input.attachmentIds || [])]),
    );

    if (mergedAssetIds.length > 0) {
      const targetAssets = await this.prisma.mediaAsset.findMany({
        where: { id: { in: mergedAssetIds } },
        select: { id: true, mediaType: true, mimeType: true },
      });
      const hasVideoAsset = targetAssets.some(
        (asset) =>
          asset.mediaType === 'VIDEO' || asset.mimeType?.trim().toLowerCase().startsWith('video/'),
      );
      if (hasVideoAsset) {
        throw new MessagingError(
          400,
          'VIDEO_NOT_SUPPORTED',
          'Unsupported Attachment Type',
          'Video attachments are not supported in chat. Only images, documents, and voice notes are allowed.',
        );
      }
    }

    const params: {
      conversationId: string;
      senderId: string;
      clientMessageId: string;
      content: string;
      mediaAssetIds?: string[];
    } = {
      conversationId,
      senderId,
      clientMessageId: input.clientMessageId,
      content: input.content ?? '',
    };
    if (mergedAssetIds.length > 0) {
      params.mediaAssetIds = mergedAssetIds;
    }

    const res =
      typeof (this.repo as any).sendMessageWithStatus === 'function'
        ? await (this.repo as any).sendMessageWithStatus(params)
        : { message: await this.repo.sendMessage(params), isIdempotentReplay: false };

    const [enriched] = await this.attachSignedUrlsToMessages([res.message]);

    // Enqueue CHAT_MENTION push+in-app notification when message mentions another active participant
    if (
      !res.isIdempotentReplay &&
      typeof input.content === 'string' &&
      input.content.includes('@')
    ) {
      void this.enqueueChatMentions(conversationId, senderId, res.message.id, input.content).catch(
        () => {},
      );
    }

    return {
      message: enriched || res.message,
      isIdempotentReplay: res.isIdempotentReplay,
    };
  }

  private async enqueueChatMentions(
    conversationId: string,
    senderId: string,
    messageId: string,
    content: string,
  ): Promise<void> {
    const participants = await this.prisma.conversationParticipant.findMany({
      where: { conversationId, userId: { not: senderId }, leftAt: null },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, status: true } },
      },
    });
    const lowerContent = content.toLowerCase();
    for (const p of participants) {
      if (p.user.status !== 'ACTIVE') continue;
      const first = p.user.firstName?.trim().toLowerCase();
      if (first && lowerContent.includes(`@${first}`)) {
        await notificationsService.enqueueSafe({
          recipientId: p.userId,
          actorId: senderId,
          type: 'CHAT_MENTION',
          entityType: 'Conversation',
          entityId: conversationId,
          conversationId,
          preview: content.slice(0, 120),
          bucketTimestamp: messageId,
          data: { conversationId, messageId },
        });
      }
    }
  }

  /**
   * Sends a message within a conversation with client-side idempotency.
   */
  public async sendMessage(
    conversationId: string,
    senderId: string,
    input: SendMessageInput,
  ): Promise<MessageResponse> {
    const { message } = await this.sendMessageWithStatus(conversationId, senderId, input);
    return message;
  }

  /**
   * Returns contact-authorized online/lastSeenAt status for up to 50 user IDs.
   */
  public async getBulkPresence(
    viewerUserId: string,
    rawUserIds: string,
  ): Promise<{ items: PresenceStatus[] }> {
    const ids = rawUserIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (ids.length === 0 || ids.length > 50 || ids.some((id) => !UUID_REGEX.test(id))) {
      throw new MessagingError(
        400,
        'BAD_REQUEST',
        'Invalid User IDs',
        'userIds must contain between 1 and 50 comma-separated valid UUIDs.',
      );
    }

    const presenceMap = await this.presenceSvc.getPresenceForContacts(viewerUserId, ids);
    return {
      items: ids.map(
        (id) => presenceMap.get(id) ?? { userId: id, isOnline: false, lastSeenAt: null },
      ),
    };
  }

  /**
   * Updates the read receipt pointer for an active conversation participant.
   */
  public async markConversationRead(
    conversationId: string,
    userId: string,
    input: MarkReadInput,
  ): Promise<MarkReadResponse> {
    await this.authService.assertCanMarkConversationRead(conversationId, userId);
    return await this.repo.markConversationRead(conversationId, userId, input.sequence);
  }

  /**
   * Updates the delivery receipt pointer for an active conversation participant.
   */
  public async markConversationDelivered(
    conversationId: string,
    userId: string,
    input: MarkDeliveredInput,
  ): Promise<MarkDeliveredResponse> {
    await this.authService.assertCanMarkConversationDelivered(conversationId, userId);
    return await this.repo.markConversationDelivered(conversationId, userId, input.sequence);
  }

  /**
   * Searches discoverable recipients for messaging with privacy and block exclusion.
   */
  public async searchRecipients(
    viewerUserId: string,
    query?: RecipientSearchQuery,
  ): Promise<RecipientSearchResponse> {
    const items = await this.repo.searchRecipients(viewerUserId, query?.query || '', query?.limit);
    const avatarMap = await this.avatarResolver.resolveAvatarUrlMapByUserIds(
      items.map((i: any) => i.id || i.userId),
      { preferThumbnail: true },
    );
    return {
      items: items.map((i: any) => {
        const uid = i.id || i.userId;
        return {
          ...i,
          avatarUrl: avatarMap.has(uid) ? (avatarMap.get(uid) ?? null) : i.avatarUrl,
        };
      }),
    };
  }

  /**
   * Blocks another user.
   */
  public async blockUser(blockerId: string, input: CreateBlockInput): Promise<UserBlockResponse> {
    await this.authService.assertCanBlockUser(blockerId, input.targetUserId);
    return await this.repo.blockUser(blockerId, input.targetUserId, input.reason);
  }

  /**
   * Unblocks a user by target user ID or block ID.
   */
  public async unblockUser(blockerId: string, targetIdOrBlockId: string): Promise<void> {
    // Check if targetIdOrBlockId is a block record ID or a target user ID
    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { id: targetIdOrBlockId, blockerId },
          { blockedId: targetIdOrBlockId, blockerId },
        ],
      },
    });

    const targetUserId = block ? block.blockedId : targetIdOrBlockId;
    await this.repo.unblockUser(blockerId, targetUserId);
  }

  /**
   * Lists blocks initiated by the authenticated user.
   */
  public async listBlocks(userId: string, query?: ListBlocksQuery): Promise<ListBlocksResponse> {
    const params: { limit?: number; cursor?: string } = {};
    if (query?.limit !== undefined) params.limit = query.limit;
    if (query?.cursor !== undefined) params.cursor = query.cursor;

    return await this.repo.listBlocks(userId, Object.keys(params).length > 0 ? params : undefined);
  }

  /**
   * Edits a message within the 15-minute edit window.
   */
  public async editMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    input: EditMessageInput,
  ): Promise<MessageResponse> {
    await this.authService.assertCanAccessConversation(conversationId, userId);
    const edited = await this.repo.editMessage({
      conversationId,
      messageId,
      userId,
      content: input.content,
    });
    const [enriched] = await this.attachSignedUrlsToMessages([edited]);
    return enriched || edited;
  }

  /**
   * Soft-deletes a message.
   */
  public async deleteMessage(
    conversationId: string,
    messageId: string,
    userId: string,
    isAdmin: boolean,
  ): Promise<void> {
    if (!isAdmin) {
      await this.authService.assertCanAccessConversation(conversationId, userId);
    }
    await this.repo.deleteMessage({
      conversationId,
      messageId,
      userId,
      isAdmin,
    });
  }

  /**
   * Creates an abuse report against a user, message, or assignment.
   */
  public async createReport(reporterId: string, input: CreateReportInput): Promise<ReportResponse> {
    return await this.repo.createReport(reporterId, input);
  }

  /**
   * Generates a short-lived signed download URL for an active message attachment.
   * Enforces conversation participant authorization, ACTIVE media status, and bidirectional block checks.
   * Records a security audit log event for ATTACHMENT_DOWNLOADED.
   */
  public async getAttachmentDownloadUrl(
    attachmentId: string,
    userId: string,
    conversationId?: string,
    auditMeta?: { ipAddress?: string | undefined; userAgent?: string | undefined },
  ): Promise<AttachmentDownloadResponse> {
    const { mediaAsset, conversationId: authConversationId } =
      await this.authService.assertCanAccessAttachment(attachmentId, userId, conversationId);

    const expiresInSeconds = 900; // 15 minutes configurable short-lived signed URL
    const downloadUrl = await this.storage.getDownloadUrl(
      mediaAsset.storageKey,
      expiresInSeconds,
      true,
    );

    try {
      await this.prisma.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId,
          action: 'ATTACHMENT_DOWNLOADED',
          entity: 'MessageAttachment',
          entityId: attachmentId,
          ipAddress: auditMeta?.ipAddress ?? null,
          userAgent: auditMeta?.userAgent ?? null,
          metadata: {
            conversationId: conversationId ?? authConversationId,
            mediaAssetId: mediaAsset.id,
            fileSize: mediaAsset.byteSize,
            mimeType: mediaAsset.mimeType,
          },
        },
      });
    } catch {
      // Safe fallback: non-critical audit log failure does not block authorized download
    }

    return {
      attachmentId,
      mediaAssetId: mediaAsset.id,
      fileName: mediaAsset.originalName,
      fileSize: mediaAsset.byteSize,
      mimeType: mediaAsset.mimeType,
      downloadUrl,
      expiresInSeconds,
    };
  }

  /**
   * Formats a database MessageRequest into the shared MessageRequestResponse contract.
   */
  public formatMessageRequest(r: any): MessageRequestResponse {
    return {
      id: r.id,
      senderId: r.senderId,
      recipientId: r.recipientId,
      conversationId: r.conversationId ?? null,
      initialMessage: r.initialMessage,
      status: r.status,
      declinedReason: r.declinedReason ?? null,
      expiresAt: r.expiresAt instanceof Date ? r.expiresAt.toISOString() : r.expiresAt,
      respondedAt: r.respondedAt
        ? r.respondedAt instanceof Date
          ? r.respondedAt.toISOString()
          : r.respondedAt
        : null,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt,
      updatedAt: r.updatedAt instanceof Date ? r.updatedAt.toISOString() : r.updatedAt,
      ...(r.senderProfile ? { senderProfile: r.senderProfile } : {}),
    };
  }

  /**
   * Submits an introductory message request with a single text message (max 500 chars).
   */
  public async createMessageRequest(
    senderId: string,
    input: CreateMessageRequestInput,
  ): Promise<MessageRequestResponse> {
    const trimmed = (input.initialMessage || '').trim();
    if (!trimmed || trimmed.length > 500) {
      throw new InvalidMessageRequestInputError(
        'Initial message must be between 1 and 500 characters.',
      );
    }
    if (/[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/.test(input.initialMessage)) {
      throw new InvalidMessageRequestInputError(
        'Initial message contains disallowed control characters.',
      );
    }

    const created = await this.repo.createMessageRequest({
      senderId,
      recipientId: input.recipientId,
      initialMessage: trimmed,
    });

    const [enriched] = await this.enrichMessageRequestsWithAvatars([
      this.formatMessageRequest(created),
    ]);
    return enriched!;
  }

  /**
   * Retrieves a message request by ID, enforcing participant authorization and anti-enumeration.
   */
  public async getMessageRequestById(
    id: string,
    viewerUserId: string,
  ): Promise<MessageRequestResponse> {
    const request = await this.repo.getMessageRequestById(id, viewerUserId);
    if (!request) {
      throw new MessageRequestNotFoundError();
    }
    const [enriched] = await this.enrichMessageRequestsWithAvatars([
      this.formatMessageRequest(request),
    ]);
    return enriched!;
  }

  /**
   * Lists message requests with keyset cursor pagination.
   */
  public async listMessageRequests(
    userId: string,
    query?: ListMessageRequestsQuery,
  ): Promise<ListMessageRequestsResponse> {
    const params: {
      userId: string;
      direction?: 'incoming' | 'outgoing';
      status?: any;
      limit?: number;
      cursor?: string;
    } = { userId };
    if (query?.direction !== undefined) params.direction = query.direction;
    if (query?.status !== undefined) params.status = query.status;
    if (query?.limit !== undefined) params.limit = query.limit;
    if (query?.cursor !== undefined) params.cursor = query.cursor;

    const result = await this.repo.listMessageRequests(params);
    const items = await this.enrichMessageRequestsWithAvatars(
      result.items.map((item) => this.formatMessageRequest(item)),
    );

    return {
      items,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
    };
  }

  /**
   * Accepts an incoming message request atomically, creating a direct conversation and sequence 1 message.
   */
  public async acceptMessageRequest(
    id: string,
    recipientId: string,
  ): Promise<AcceptMessageRequestResponse> {
    const result = await this.repo.acceptMessageRequest(id, recipientId);
    const [[request], [conversation]] = await Promise.all([
      this.enrichMessageRequestsWithAvatars([this.formatMessageRequest(result.request)]),
      this.enrichConversationsWithAvatars([result.conversation]),
    ]);
    return {
      request: request!,
      conversation: conversation || result.conversation,
    };
  }

  /**
   * Declines an incoming message request, initiating a 30-day decline cooldown.
   */
  public async declineMessageRequest(
    id: string,
    recipientId: string,
    input?: DeclineMessageRequestInput,
  ): Promise<MessageRequestResponse> {
    const reason = input?.reason?.trim();
    if (reason && /[\u0000-\u0008\u000B-\u000C\u000E-\u001F\u007F]/.test(reason)) {
      throw new InvalidMessageRequestInputError(
        'Decline reason contains disallowed control characters.',
      );
    }
    const result = await this.repo.declineMessageRequest(id, recipientId, reason || undefined);
    const [enriched] = await this.enrichMessageRequestsWithAvatars([
      this.formatMessageRequest(result),
    ]);
    return enriched!;
  }

  /**
   * Cancels a pending outgoing message request, initiating a 24-hour anti-churn cooldown.
   */
  public async cancelMessageRequest(id: string, senderId: string): Promise<MessageRequestResponse> {
    const result = await this.repo.cancelMessageRequest(id, senderId);
    const [enriched] = await this.enrichMessageRequestsWithAvatars([
      this.formatMessageRequest(result),
    ]);
    return enriched!;
  }
}

export const messagingService = new MessagingService();
