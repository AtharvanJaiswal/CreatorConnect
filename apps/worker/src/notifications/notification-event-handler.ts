import type {
  ClaimedOutboxEvent,
  INotificationRepository,
  PrismaClient,
} from '@creatorconnect/database';
import { getPrismaClient, notificationRepository } from '@creatorconnect/database';
import {
  MessageCreatedV1PayloadSchema,
  type MessageCreatedV1Payload,
} from '@creatorconnect/contracts';
import { Value } from '@creatorconnect/validation';
import type { IEventDispatcher, DispatchResult } from '../outbox/event-dispatcher.js';
import type { Logger } from 'pino';

import type { NotificationPreferenceService } from './notification-preference.service.js';
import type { PushDispatcher } from './push-dispatcher.js';
import type {
  NotificationRealtimeEmitter,
  NotificationRedisClient,
} from './notification-processor.js';
import {
  buildChatMessageDeepLink,
  CHAT_PRIVACY_SAFE_BODY,
  isPrivacyMaskedChatType,
  renderPolicyTemplate,
  resolveNotificationPolicy,
} from '@creatorconnect/utils';

export interface NotificationEventHandlerOptions {
  prisma?: PrismaClient;
  notificationRepo?: INotificationRepository;
  logger?: Logger;
  preferenceService?: NotificationPreferenceService | undefined;
  pushDispatcher?: PushDispatcher | undefined;
  getRedisClient?: (() => NotificationRedisClient | null) | undefined;
  getRealtimeEmitter?: (() => NotificationRealtimeEmitter | null) | undefined;
}

/**
 * Handles outbox domain events to create durable in-app notifications.
 *
 * Implements:
 * 1. Validates event payload.
 * 2. Resolves recipient authoritatively.
 * 3. Enforces account-status policy (suspended/deactivated recipients ineligible).
 * 4. Enforces user block policy (suppresses notifications between blocked peers).
 * 5. Evaluates user in-app notification preferences.
 * 6. Creates in-app notifications idempotently with event_id deduplication.
 * 7. Privacy-safe: stores only minimal event-derived references without raw private content.
 */
export class NotificationEventHandler implements IEventDispatcher {
  private readonly prismaClient: PrismaClient | undefined;
  private readonly baseNotificationRepo: INotificationRepository;
  private readonly notificationRepo: INotificationRepository;
  private readonly logger: Logger | undefined;
  private readonly preferenceService: NotificationPreferenceService | undefined;
  private readonly pushDispatcher: PushDispatcher | undefined;
  private readonly getRedisClient: (() => NotificationRedisClient | null) | undefined;
  private readonly getRealtimeEmitter: (() => NotificationRealtimeEmitter | null) | undefined;

  constructor(options?: NotificationEventHandlerOptions) {
    this.prismaClient = options?.prisma;
    this.baseNotificationRepo = options?.notificationRepo || notificationRepository;
    this.logger = options?.logger;
    this.preferenceService = options?.preferenceService;
    this.pushDispatcher = options?.pushDispatcher;
    this.getRedisClient = options?.getRedisClient;
    this.getRealtimeEmitter = options?.getRealtimeEmitter;

    const fanOutActive = Boolean(
      this.preferenceService ||
      this.pushDispatcher ||
      this.getRedisClient ||
      this.getRealtimeEmitter,
    );
    if (!fanOutActive) {
      this.notificationRepo = this.baseNotificationRepo;
    } else {
      const base = this.baseNotificationRepo;
      const fanOut = this.fanOutNotification.bind(this);
      this.notificationRepo = new Proxy(base, {
        get(target, prop, receiver) {
          if (prop === 'createNotification') {
            return async (params: Parameters<INotificationRepository['createNotification']>[0]) => {
              const created = await target.createNotification(params);
              if (created) {
                await fanOut(created, params);
              }
              return created;
            };
          }
          const value = Reflect.get(target, prop, receiver);
          return typeof value === 'function' ? value.bind(target) : value;
        },
      });
    }
  }

  private async fanOutNotification(
    created: Awaited<ReturnType<INotificationRepository['createNotification']>>,
    params: Parameters<INotificationRepository['createNotification']>[0],
  ): Promise<void> {
    if (!created) return;
    const data = (params.data || {}) as Record<string, unknown>;
    const conversationId = typeof data.conversationId === 'string' ? data.conversationId : null;
    const actorId =
      typeof data.senderId === 'string'
        ? data.senderId
        : typeof data.actorId === 'string'
          ? data.actorId
          : null;
    const entityId =
      typeof data.entityId === 'string'
        ? data.entityId
        : typeof data.postId === 'string'
          ? data.postId
          : typeof data.assignmentId === 'string'
            ? data.assignmentId
            : conversationId;

    const messageId =
      typeof data.messageId === 'string' && data.messageId.trim() ? data.messageId.trim() : null;

    const policy = resolveNotificationPolicy(params.type);
    const resolvedChatDeepLink =
      isPrivacyMaskedChatType(params.type) && conversationId
        ? buildChatMessageDeepLink(conversationId, messageId)
        : null;
    const deepLink =
      resolvedChatDeepLink ||
      created.deepLink ||
      renderPolicyTemplate(
        policy.deepLinkTemplate,
        {
          actorId,
          entityId,
          conversationId,
          communityId: typeof data.communityId === 'string' ? data.communityId : entityId,
        },
        '/notifications',
      ) ||
      '/notifications';
    const collapseKey = renderPolicyTemplate(
      policy.collapseKeyTemplate,
      {
        recipientId: params.userId,
        actorId,
        entityId,
        conversationId,
        communityId: typeof data.communityId === 'string' ? data.communityId : entityId,
      },
      '',
    );

    const isChatMessagePushOnly = params.type === 'CHAT_MESSAGE';

    if (!isChatMessagePushOnly) {
      const redis = this.getRedisClient?.();
      if (redis) {
        try {
          const badgeKey = `unread_notifications:${params.userId}`;
          const existing = await redis.get(badgeKey);
          if (existing !== null) {
            await redis.incr(badgeKey);
            await redis.expire(badgeKey, 3600);
          }
        } catch {
          // Non-critical unread badge cache bump
        }
      }

      const emitter = this.getRealtimeEmitter?.();
      if (emitter) {
        try {
          emitter.to(`user:${params.userId}`).emit('notification:new', {
            ...created,
            body: isPrivacyMaskedChatType(params.type) ? CHAT_PRIVACY_SAFE_BODY : created.body,
            deepLink,
          });
        } catch {
          // Non-critical Socket.IO emit
        }
      }
    }

    if (this.pushDispatcher && this.preferenceService) {
      try {
        const delivery = await this.preferenceService.evaluateDelivery({
          recipientId: params.userId,
          actorId,
          type: params.type,
          conversationId,
          priority: policy.priority,
        });
        if (delivery.allowPush) {
          await this.pushDispatcher.dispatchToUser({
            recipientId: params.userId,
            title: created.title,
            body: isPrivacyMaskedChatType(params.type) ? CHAT_PRIVACY_SAFE_BODY : created.body,
            deepLink,
            collapseKey: collapseKey || undefined,
            tag: collapseKey || undefined,
            priority: policy.priority,
            data: {
              notificationId: created.id,
              type: params.type,
              deepLink,
              conversationId,
              messageId,
              entityId,
            },
          });
        }
      } catch (err: unknown) {
        this.logger?.warn(
          { err: err instanceof Error ? err.message : String(err), userId: params.userId },
          'Outbox FCM push dispatch failed (non-fatal)',
        );
      }
    }
  }

  private get prisma(): PrismaClient {
    return this.prismaClient || getPrismaClient();
  }

  async dispatch(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const eventType = event.eventType ?? (event as any).event_type;

    try {
      if (eventType === 'message.created.v1') {
        return await this.handleMessageCreated(event);
      }

      if (eventType === 'project.created.v1') {
        return await this.handleProjectCreated(event);
      }

      if (eventType === 'project.deliverable.submitted.v1') {
        return await this.handleDeliverableSubmitted(event);
      }

      if (eventType === 'project.deliverable.approved.v1') {
        return await this.handleDeliverableApproved(event);
      }

      if (eventType === 'project.deliverable.revision_requested.v1') {
        return await this.handleDeliverableRevisionRequested(event);
      }

      if (eventType === 'escrow.released.v1') {
        return await this.handleEscrowReleased(event);
      }

      if (eventType === 'dispute.opened.v1') {
        return await this.handleDisputeOpened(event);
      }

      if (eventType === 'dispute.status_updated.v1') {
        return await this.handleDisputeStatusUpdated(event);
      }

      if (eventType === 'dispute.resolved.v1') {
        return await this.handleDisputeResolved(event);
      }

      if (eventType === 'cancellation.requested.v1') {
        return await this.handleCancellationRequested(event);
      }

      if (eventType === 'cancellation.decided.v1') {
        return await this.handleCancellationDecided(event);
      }

      if (eventType === 'review.created.v1') {
        return await this.handleReviewCreated(event);
      }

      if (eventType === 'review.reported.v1') {
        return await this.handleReviewReported(event);
      }

      if (eventType === 'review.moderated.v1') {
        return await this.handleReviewModerated(event);
      }

      if (eventType === 'invitation.created.v1') {
        return await this.handleInvitationCreated(event);
      }

      if (eventType === 'invitation.accepted.v1') {
        return await this.handleInvitationAccepted(event);
      }

      if (eventType === 'invitation.declined.v1') {
        return await this.handleInvitationDeclined(event);
      }

      if (eventType === 'invitation.withdrawn.v1') {
        return await this.handleInvitationWithdrawn(event);
      }

      if (eventType === 'community.membership.requested.v1') {
        return await this.handleCommunityMembershipRequested(event);
      }

      if (eventType === 'community.membership.approved.v1') {
        return await this.handleCommunityMembershipApproved(event);
      }

      if (eventType === 'community.post.created.v1') {
        return await this.handleCommunityPostCreated(event);
      }

      if (
        eventType === 'community.comment.created.v1' ||
        eventType === 'community.reply.created.v1'
      ) {
        return await this.handleCommunityCommentCreated(event);
      }

      if (
        eventType === 'community.event.rsvp_changed.v1' ||
        eventType === 'community.event.rsvp.v1' ||
        eventType === 'community.event.rsvp_cancelled.v1'
      ) {
        return await this.handleCommunityEventRsvpChanged(event);
      }

      if (eventType === 'community.post.moderated.v1') {
        return await this.handleCommunityPostModerated(event);
      }

      if (eventType === 'conversation.request_updated.v1') {
        return await this.handleConversationRequestUpdated(event);
      }

      if (
        eventType === 'creator_collaboration.interest.submitted.v1' ||
        eventType === 'creator_collaboration.interest.shortlisted.v1' ||
        eventType === 'creator_collaboration.interest.selected.v1' ||
        eventType === 'creator_collaboration.interest.declined.v1' ||
        eventType === 'creator_collaboration.request.filled.v1' ||
        eventType === 'creator_collaboration.request.closed.v1' ||
        eventType === 'creator_collaboration.request.cancelled.v1'
      ) {
        return await this.handleCreatorCollaborationEvent(eventType, event);
      }

      // Safely ignore unrecognized event types
      return { success: true };
    } catch (err: unknown) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.logger?.warn(
        {
          eventId: event.id,
          error: errorMessage,
        },
        'Transient failure processing notification event, will retry',
      );

      return {
        success: false,
        error: errorMessage,
        isTransient: true,
      };
    }
  }

  private async handleMessageCreated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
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

    const participants = await this.prisma.conversationParticipant.findMany({
      where: {
        conversationId: payload.conversationId,
        leftAt: null,
      },
      select: {
        userId: true,
      },
    });

    const recipientIds = participants
      .map((p) => p.userId)
      .filter((userId) => userId !== payload.senderId);

    const isPendingRequest = payload.requestStatus === 'REQUEST_PENDING';
    const notifType = isPendingRequest ? 'MESSAGE_REQUEST_RECEIVED' : 'MESSAGE_RECEIVED';
    const notifTitle = isPendingRequest ? 'New Message Request' : 'New Message';
    const notifBody = isPendingRequest
      ? 'Someone sent you a chat request.'
      : CHAT_PRIVACY_SAFE_BODY;
    const deepLink = isPendingRequest
      ? '/messages/requests'
      : buildChatMessageDeepLink(payload.conversationId, payload.messageId);

    for (const recipientId of recipientIds) {
      const eligible = await this.isRecipientEligible(recipientId, payload.senderId);
      if (!eligible) continue;

      const isEnabled = await this.notificationRepo.isChannelEnabled(
        recipientId,
        notifType,
        'IN_APP',
      );
      if (!isEnabled) continue;

      await this.notificationRepo.createNotification({
        userId: recipientId,
        eventId: event.id,
        type: notifType,
        title: notifTitle,
        body: notifBody,
        entityType: 'Conversation',
        entityId: payload.conversationId,
        deepLink,
        data: {
          conversationId: payload.conversationId,
          messageId: payload.messageId,
          senderId: payload.senderId,
          deepLink,
        },
      });
    }

    return { success: true };
  }

  private async handleConversationRequestUpdated(
    event: ClaimedOutboxEvent,
  ): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.conversationId || !payload?.initiatedById || !payload?.actorId) {
      return { success: true };
    }
    if (payload.requestStatus !== 'ACCEPTED' && payload.requestStatus !== 'DECLINED') {
      return { success: true };
    }
    const eligible = await this.isRecipientEligible(payload.initiatedById, payload.actorId);
    if (!eligible) return { success: true };

    const notifType =
      payload.requestStatus === 'ACCEPTED'
        ? 'MESSAGE_REQUEST_ACCEPTED'
        : 'MESSAGE_REQUEST_DECLINED';
    const isEnabled = await this.notificationRepo.isChannelEnabled(
      payload.initiatedById,
      notifType,
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.initiatedById,
      eventId: event.id,
      type: notifType,
      title:
        payload.requestStatus === 'ACCEPTED' ? 'Chat Request Accepted' : 'Chat Request Declined',
      body:
        payload.requestStatus === 'ACCEPTED'
          ? 'Your chat request was accepted.'
          : 'Your chat request was declined.',
      data: {
        conversationId: payload.conversationId,
        actorId: payload.actorId,
        requestStatus: payload.requestStatus,
      },
    });
    return { success: true };
  }

  private async handleProjectCreated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.talentId || !payload?.clientId) return { success: true };

    const eligible = await this.isRecipientEligible(payload.talentId, payload.clientId);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      payload.talentId,
      'PROJECT_CREATED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.talentId,
      eventId: event.id,
      type: 'PROJECT_CREATED',
      title: 'Project Contract Initialized',
      body: 'A new project contract has been created for your accepted application.',
      data: {
        projectId: payload.projectId,
        assignmentId: payload.assignmentId,
        totalAmount: payload.totalAmount,
      },
    });

    return { success: true };
  }

  private async handleDeliverableSubmitted(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.clientId || !payload?.talentId) return { success: true };

    const eligible = await this.isRecipientEligible(payload.clientId, payload.talentId);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      payload.clientId,
      'DELIVERABLE_SUBMITTED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.clientId,
      eventId: event.id,
      type: 'DELIVERABLE_SUBMITTED',
      title: 'Deliverable Submitted',
      body: `A deliverable version ${payload.version || 1} has been submitted for review.`,
      data: {
        projectId: payload.projectId,
        deliverableId: payload.deliverableId,
        version: payload.version,
      },
    });

    return { success: true };
  }

  private async handleDeliverableApproved(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.talentId || !payload?.clientId) return { success: true };

    const eligible = await this.isRecipientEligible(payload.talentId, payload.clientId);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      payload.talentId,
      'DELIVERABLE_APPROVED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.talentId,
      eventId: event.id,
      type: 'DELIVERABLE_APPROVED',
      title: 'Deliverable Approved',
      body: payload.allApproved
        ? 'All project deliverables approved! Project completed.'
        : 'Your deliverable submission was approved.',
      data: {
        projectId: payload.projectId,
        deliverableId: payload.deliverableId,
        allApproved: payload.allApproved,
      },
    });

    return { success: true };
  }

  private async handleDeliverableRevisionRequested(
    event: ClaimedOutboxEvent,
  ): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.talentId || !payload?.clientId) return { success: true };

    const eligible = await this.isRecipientEligible(payload.talentId, payload.clientId);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      payload.talentId,
      'REVISION_REQUESTED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.talentId,
      eventId: event.id,
      type: 'REVISION_REQUESTED',
      title: 'Revision Requested',
      body: 'The client has requested revisions on your deliverable submission.',
      data: {
        projectId: payload.projectId,
        deliverableId: payload.deliverableId,
        notes: payload.notes,
      },
    });

    return { success: true };
  }

  private async handleEscrowReleased(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.talentId) return { success: true };

    const recipient = await this.prisma.user.findUnique({
      where: { id: payload.talentId },
      select: { status: true },
    });
    if (!recipient || recipient.status === 'SUSPENDED' || recipient.status === 'DEACTIVATED') {
      return { success: true };
    }

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      payload.talentId,
      'ESCROW_RELEASED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.talentId,
      eventId: event.id,
      type: 'ESCROW_RELEASED',
      title: 'Escrow Funds Released',
      body: `Milestone escrow funds of ${payload.currency || 'INR'} ${payload.releasedAmount} have been released to your payable account.`,
      data: {
        projectId: payload.projectId,
        deliverableId: payload.deliverableId,
        releasedAmount: payload.releasedAmount,
      },
    });

    return { success: true };
  }

  private async handleDisputeOpened(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.projectId || !payload?.openedById) return { success: true };

    const project = await this.prisma.project.findUnique({
      where: { id: payload.projectId },
      select: { clientId: true, talentId: true },
    });
    if (!project) return { success: true };

    const recipientId =
      payload.openedById === project.clientId ? project.talentId : project.clientId;
    const eligible = await this.isRecipientEligible(recipientId, payload.openedById);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      recipientId,
      'DISPUTE_OPENED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: recipientId,
      eventId: event.id,
      type: 'DISPUTE_OPENED',
      title: 'Dispute Raised',
      body: 'A dispute has been raised on your project and is pending evidence submission.',
      data: {
        disputeId: payload.disputeId,
        projectId: payload.projectId,
        reason: payload.reason,
      },
    });

    return { success: true };
  }

  private async handleDisputeStatusUpdated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.projectId || !payload?.toStatus) return { success: true };

    const project = await this.prisma.project.findUnique({
      where: { id: payload.projectId },
      select: { clientId: true, talentId: true },
    });
    if (!project) return { success: true };

    const recipientIds = [project.clientId, project.talentId].filter(
      (id) => id !== payload.actorId,
    );

    for (const recipientId of recipientIds) {
      const eligible = await this.isRecipientEligible(recipientId, payload.actorId);
      if (!eligible) continue;

      const isEnabled = await this.notificationRepo.isChannelEnabled(
        recipientId,
        'DISPUTE_STATUS_UPDATED',
        'IN_APP',
      );
      if (!isEnabled) continue;

      await this.notificationRepo.createNotification({
        userId: recipientId,
        eventId: `${event.id}_${recipientId}`,
        type: 'DISPUTE_STATUS_UPDATED',
        title: 'Dispute Status Updated',
        body: `Dispute status transitioned to ${payload.toStatus}.`,
        data: {
          disputeId: payload.disputeId,
          projectId: payload.projectId,
          fromStatus: payload.fromStatus,
          toStatus: payload.toStatus,
        },
      });
    }

    return { success: true };
  }

  private async handleDisputeResolved(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.projectId || !payload?.resolution) return { success: true };

    const project = await this.prisma.project.findUnique({
      where: { id: payload.projectId },
      select: { clientId: true, talentId: true },
    });
    if (!project) return { success: true };

    const parties = [project.clientId, project.talentId];
    for (const recipientId of parties) {
      const eligible = await this.isRecipientEligible(recipientId, payload.resolvedById);
      if (!eligible) continue;

      const isEnabled = await this.notificationRepo.isChannelEnabled(
        recipientId,
        'DISPUTE_RESOLVED',
        'IN_APP',
      );
      if (!isEnabled) continue;

      await this.notificationRepo.createNotification({
        userId: recipientId,
        eventId: `${event.id}_${recipientId}`,
        type: 'DISPUTE_RESOLVED',
        title: 'Dispute Resolved',
        body: `The dispute has been resolved: ${payload.resolution}.`,
        data: {
          disputeId: payload.disputeId,
          projectId: payload.projectId,
          resolution: payload.resolution,
          refundAmount: payload.refundAmount,
        },
      });
    }

    return { success: true };
  }

  private async handleCancellationRequested(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.projectId || !payload?.requestedById) return { success: true };

    const project = await this.prisma.project.findUnique({
      where: { id: payload.projectId },
      select: { clientId: true, talentId: true },
    });
    if (!project) return { success: true };

    const recipientId =
      payload.requestedById === project.clientId ? project.talentId : project.clientId;
    const eligible = await this.isRecipientEligible(recipientId, payload.requestedById);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      recipientId,
      'CANCELLATION_REQUESTED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: recipientId,
      eventId: event.id,
      type: 'CANCELLATION_REQUESTED',
      title: 'Project Cancellation Requested',
      body: 'A project cancellation request has been submitted and awaits your review.',
      data: {
        cancellationId: payload.cancellationId,
        projectId: payload.projectId,
        reason: payload.reason,
      },
    });

    return { success: true };
  }

  private async handleCancellationDecided(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.projectId || !payload?.decidedById) return { success: true };

    const project = await this.prisma.project.findUnique({
      where: { id: payload.projectId },
      select: { clientId: true, talentId: true },
    });
    if (!project) return { success: true };

    const recipientId =
      payload.decidedById === project.clientId ? project.talentId : project.clientId;
    const eligible = await this.isRecipientEligible(recipientId, payload.decidedById);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      recipientId,
      'CANCELLATION_RESOLVED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    const actionText =
      payload.action === 'APPROVE'
        ? 'approved'
        : payload.action === 'REJECT'
          ? 'rejected'
          : 'withdrawn';

    await this.notificationRepo.createNotification({
      userId: recipientId,
      eventId: event.id,
      type: 'CANCELLATION_RESOLVED',
      title: 'Cancellation Request Updated',
      body: `The project cancellation request was ${actionText}.`,
      data: {
        cancellationId: payload.cancellationId,
        projectId: payload.projectId,
        action: payload.action,
      },
    });

    return { success: true };
  }

  private async handleReviewCreated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.reviewId || !payload?.revieweeId || !payload?.reviewerId)
      return { success: true };

    const recipientId = payload.revieweeId;
    const eligible = await this.isRecipientEligible(recipientId, payload.reviewerId);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      recipientId,
      'REVIEW_RECEIVED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    const ratingText = payload.rating ? `${payload.rating}-star ` : '';
    await this.notificationRepo.createNotification({
      userId: recipientId,
      eventId: event.id,
      type: 'REVIEW_RECEIVED',
      title: 'New Review Received',
      body: `You received a ${ratingText}review for project completion.`,
      data: {
        reviewId: payload.reviewId,
        projectId: payload.projectId,
        rating: payload.rating,
      },
    });

    return { success: true };
  }

  private async handleReviewReported(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.reportId || !payload?.reviewId || !payload?.reporterId) return { success: true };

    const admins = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        userRoles: {
          some: {
            role: {
              name: 'ADMIN',
            },
          },
        },
      },
      select: { id: true },
    });

    for (const admin of admins) {
      if (admin.id === payload.reporterId) continue;
      const isEnabled = await this.notificationRepo.isChannelEnabled(
        admin.id,
        'REVIEW_REPORTED',
        'IN_APP',
      );
      if (!isEnabled) continue;

      await this.notificationRepo.createNotification({
        userId: admin.id,
        eventId: event.id,
        type: 'REVIEW_REPORTED',
        title: 'Review Reported',
        body: `A review has been reported (${payload.reason ?? 'policy violation'}) and added to the moderation queue.`,
        data: {
          reportId: payload.reportId,
          reviewId: payload.reviewId,
          reason: payload.reason,
        },
      });
    }

    return { success: true };
  }

  private async handleReviewModerated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.reviewId || !payload?.toStatus) return { success: true };

    const review = await this.prisma.review.findUnique({
      where: { id: payload.reviewId },
      select: { reviewerId: true, revieweeId: true },
    });
    if (!review) return { success: true };

    const recipientId = review.reviewerId;
    const eligible = await this.isRecipientEligible(recipientId, payload.moderatorId);
    if (!eligible) return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      recipientId,
      'REVIEW_MODERATED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    const statusText =
      payload.toStatus === 'PUBLISHED'
        ? 'restored to published'
        : payload.toStatus === 'HIDDEN'
          ? 'temporarily hidden'
          : payload.toStatus === 'REMOVED'
            ? 'removed for policy violation'
            : String(payload.toStatus).toLowerCase();

    await this.notificationRepo.createNotification({
      userId: recipientId,
      eventId: event.id,
      type: 'REVIEW_MODERATED',
      title: 'Review Moderation Update',
      body: `Your review has been ${statusText}. Reason: ${payload.reason || 'Platform moderation decision'}.`,
      data: {
        reviewId: payload.reviewId,
        actionType: payload.actionType,
        toStatus: payload.toStatus,
      },
    });

    return { success: true };
  }

  private async isRecipientEligible(recipientId: string, senderId?: string): Promise<boolean> {
    const recipient = await this.prisma.user.findUnique({
      where: { id: recipientId },
      select: { status: true },
    });

    if (!recipient || recipient.status === 'SUSPENDED' || recipient.status === 'DEACTIVATED') {
      return false;
    }

    if (senderId && senderId !== recipientId) {
      const isBlocked = await this.prisma.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: recipientId, blockedId: senderId },
            { blockerId: senderId, blockedId: recipientId },
          ],
        },
      });

      if (isBlocked) {
        return false;
      }
    }

    return true;
  }

  private async handleInvitationCreated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.inviteeId) return { success: true };

    const recipient = await this.prisma.user.findUnique({
      where: { id: payload.inviteeId },
      select: { status: true },
    });
    if (!recipient || recipient.status !== 'ACTIVE') return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      payload.inviteeId,
      'INVITATION_RECEIVED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.inviteeId,
      eventId: event.id,
      type: 'INVITATION_RECEIVED',
      title: 'Project Collaboration Invitation',
      body: 'You received a collaboration invitation for a project.',
      data: {
        invitationId: payload.invitationId,
        projectId: payload.projectId,
      },
    });

    return { success: true };
  }

  private async handleInvitationAccepted(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.invitationId) return { success: true };

    const invitation = await (this.prisma as any).projectInvitation.findUnique({
      where: { id: payload.invitationId },
      include: {
        inviter: { select: { status: true } },
        project: { select: { title: true } },
      },
    });
    if (!invitation || invitation.inviter.status !== 'ACTIVE') return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      invitation.inviterId,
      'INVITATION_ACCEPTED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: invitation.inviterId,
      eventId: event.id,
      type: 'INVITATION_ACCEPTED',
      title: 'Invitation Accepted',
      body: `Your invitation for "${invitation.project.title}" has been accepted.`,
      data: {
        invitationId: invitation.id,
        projectId: invitation.projectId,
      },
    });

    return { success: true };
  }

  private async handleInvitationDeclined(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.invitationId) return { success: true };

    const invitation = await (this.prisma as any).projectInvitation.findUnique({
      where: { id: payload.invitationId },
      include: {
        inviter: { select: { status: true } },
        project: { select: { title: true } },
      },
    });
    if (!invitation || invitation.inviter.status !== 'ACTIVE') return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      invitation.inviterId,
      'INVITATION_DECLINED',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: invitation.inviterId,
      eventId: event.id,
      type: 'INVITATION_DECLINED',
      title: 'Invitation Declined',
      body: `Your invitation for "${invitation.project.title}" was declined.`,
      data: {
        invitationId: invitation.id,
        projectId: invitation.projectId,
      },
    });

    return { success: true };
  }

  private async handleInvitationWithdrawn(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.invitationId) return { success: true };

    const invitation = await (this.prisma as any).projectInvitation.findUnique({
      where: { id: payload.invitationId },
      include: {
        invitee: { select: { status: true } },
        project: { select: { title: true } },
      },
    });
    if (!invitation || invitation.invitee.status !== 'ACTIVE') return { success: true };

    const isEnabled = await this.notificationRepo.isChannelEnabled(
      invitation.inviteeId,
      'INVITATION_WITHDRAWN',
      'IN_APP',
    );
    if (!isEnabled) return { success: true };

    await this.notificationRepo.createNotification({
      userId: invitation.inviteeId,
      eventId: event.id,
      type: 'INVITATION_WITHDRAWN',
      title: 'Invitation Withdrawn',
      body: `The invitation for "${invitation.project.title}" has been withdrawn by the client.`,
      data: {
        invitationId: invitation.id,
        projectId: invitation.projectId,
      },
    });

    return { success: true };
  }

  // ==============================================================================
  // Module J: Managed Community Notification Consumers (Idempotent & Block-Safe)
  // ==============================================================================

  private async isCommunityPeerBlocked(userA: string, userB: string): Promise<boolean> {
    if (!this.prisma.userBlock?.findFirst) return false;
    const block = await this.prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { id: true },
    });
    return Boolean(block);
  }

  private async canDeliverCommunityNotification(params: {
    recipientId: string;
    actorId?: string | undefined;
    communityId?: string | null | undefined;
    requireActiveMembership?: boolean | undefined;
  }): Promise<boolean> {
    if (!params.recipientId || params.recipientId === params.actorId) return false;

    const recipient = await this.prisma.user.findUnique({
      where: { id: params.recipientId },
      select: { status: true },
    });
    if (!recipient || recipient.status !== 'ACTIVE') return false;

    if (params.actorId && (await this.isCommunityPeerBlocked(params.actorId, params.recipientId))) {
      return false;
    }

    if (params.requireActiveMembership && params.communityId) {
      const member = await (this.prisma as any).communityMembership?.findUnique?.({
        where: {
          communityId_userId: {
            communityId: params.communityId,
            userId: params.recipientId,
          },
        },
        select: { status: true },
      });
      if (!member || member.status !== 'ACTIVE') return false;
    }

    return await this.notificationRepo.isChannelEnabled(
      params.recipientId,
      'SYSTEM_ANNOUNCEMENT',
      'IN_APP',
    );
  }

  private async handleCommunityMembershipRequested(
    event: ClaimedOutboxEvent,
  ): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.communityId || !payload?.requesterId) return { success: true };

    const moderators =
      (await (this.prisma as any).communityMembership?.findMany?.({
        where: {
          communityId: payload.communityId,
          status: 'ACTIVE',
          role: { in: ['COMMUNITY_ADMIN', 'MODERATOR'] },
        },
        select: { userId: true },
        take: 25,
      })) ?? [];

    for (const mod of moderators) {
      const ok = await this.canDeliverCommunityNotification({
        recipientId: mod.userId,
        actorId: payload.requesterId,
      });
      if (!ok) continue;

      await this.notificationRepo.createNotification({
        userId: mod.userId,
        eventId: event.id,
        type: 'SYSTEM_ANNOUNCEMENT',
        title: 'New Membership Request',
        body: `A user requested to join ${payload.communityName || 'your community'}.`,
        data: {
          communityId: payload.communityId,
          membershipId: payload.membershipId,
          kind: 'community.membership.requested',
        },
      });
    }

    return { success: true };
  }

  private async handleCommunityMembershipApproved(
    event: ClaimedOutboxEvent,
  ): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.userId || !payload?.communityId) return { success: true };

    const ok = await this.canDeliverCommunityNotification({
      recipientId: payload.userId,
      actorId: payload.decidedById,
      communityId: payload.communityId,
      requireActiveMembership: true,
    });
    if (!ok) return { success: true };

    await this.notificationRepo.createNotification({
      userId: payload.userId,
      eventId: event.id,
      type: 'SYSTEM_ANNOUNCEMENT',
      title: 'Community Membership Approved',
      body: `You are now an active member of ${payload.communityName || 'the community'}.`,
      data: {
        communityId: payload.communityId,
        communitySlug: payload.communitySlug ?? null,
        kind: 'community.membership.approved',
      },
    });

    return { success: true };
  }

  private async handleCommunityPostCreated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.postId || !payload?.communityId || payload?.type !== 'ANNOUNCEMENT') {
      return { success: true };
    }

    const activeMembers =
      (await (this.prisma as any).communityMembership?.findMany?.({
        where: {
          communityId: payload.communityId,
          status: 'ACTIVE',
        },
        select: { userId: true },
        take: 100,
      })) ?? [];

    const isPrivate = payload.visibility === 'PRIVATE';
    for (const member of activeMembers) {
      const ok = await this.canDeliverCommunityNotification({
        recipientId: member.userId,
        actorId: payload.authorId,
        communityId: payload.communityId,
        requireActiveMembership: isPrivate,
      });
      if (!ok) continue;

      await this.notificationRepo.createNotification({
        userId: member.userId,
        eventId: event.id,
        type: 'SYSTEM_ANNOUNCEMENT',
        title: 'Community Announcement',
        body: isPrivate
          ? 'A new announcement was posted in your private community.'
          : `New announcement in ${payload.city || 'Community'}: ${String(payload.title || '').slice(0, 80)}`,
        data: {
          postId: payload.postId,
          communityId: payload.communityId,
          kind: 'community.post.created',
        },
      });
    }

    return { success: true };
  }

  private async handleCommunityCommentCreated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.postId || !payload?.authorId) return { success: true };

    const post = await (this.prisma as any).communityPost?.findUnique?.({
      where: { id: payload.postId },
      select: {
        authorId: true,
        communityId: true,
        community: { select: { visibility: true } },
      },
    });

    const recipientCandidates = new Set<string>();
    const postAuthorId = payload.postAuthorId || post?.authorId;
    if (postAuthorId) recipientCandidates.add(postAuthorId);
    if (payload.parentAuthorId) recipientCandidates.add(payload.parentAuthorId);

    const communityId = payload.communityId ?? post?.communityId ?? null;
    const isPrivate = post?.community?.visibility === 'PRIVATE';

    for (const recipientId of recipientCandidates) {
      const ok = await this.canDeliverCommunityNotification({
        recipientId,
        actorId: payload.authorId,
        communityId,
        requireActiveMembership: isPrivate,
      });
      if (!ok) continue;

      await this.notificationRepo.createNotification({
        userId: recipientId,
        eventId: event.id,
        type: 'SYSTEM_ANNOUNCEMENT',
        title: payload.parentCommentId ? 'New Reply to Your Comment' : 'New Comment on Your Post',
        body: payload.parentCommentId
          ? 'A community member replied to your comment.'
          : 'A community member commented on your post.',
        data: {
          postId: payload.postId,
          commentId: payload.commentId,
          communityId,
          kind: 'community.comment.created',
        },
      });
    }

    return { success: true };
  }

  private async handleCommunityEventRsvpChanged(
    event: ClaimedOutboxEvent,
  ): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.eventId || !payload?.userId) return { success: true };

    const commEvent = await (this.prisma as any).communityEvent?.findUnique?.({
      where: { id: payload.eventId },
      select: {
        organizerId: true,
        communityId: true,
        title: true,
        community: { select: { visibility: true } },
      },
    });

    const organizerId = payload.organizerId || commEvent?.organizerId;
    if (!organizerId) return { success: true };

    const communityId = payload.communityId ?? commEvent?.communityId ?? null;
    const ok = await this.canDeliverCommunityNotification({
      recipientId: organizerId,
      actorId: payload.userId,
      communityId,
      requireActiveMembership: commEvent?.community?.visibility === 'PRIVATE',
    });
    if (!ok) return { success: true };

    const isCancelled =
      payload.status === 'CANCELLED' ||
      (event.eventType ?? (event as any).event_type) === 'community.event.rsvp_cancelled.v1';

    await this.notificationRepo.createNotification({
      userId: organizerId,
      eventId: event.id,
      type: 'SYSTEM_ANNOUNCEMENT',
      title: isCancelled ? 'Event RSVP Cancelled' : 'New Event RSVP',
      body: isCancelled
        ? 'An attendee cancelled their RSVP for your community event.'
        : 'A community member confirmed their RSVP for your event.',
      data: {
        eventId: payload.eventId,
        communityId,
        status: isCancelled ? 'CANCELLED' : 'CONFIRMED',
        kind: 'community.event.rsvp_changed',
      },
    });

    return { success: true };
  }

  private async handleCommunityPostModerated(event: ClaimedOutboxEvent): Promise<DispatchResult> {
    const payload = event.payload as any;
    if (!payload?.postId || !payload?.action) return { success: true };

    const post = await (this.prisma as any).communityPost?.findUnique?.({
      where: { id: payload.postId },
      select: { authorId: true, communityId: true },
    });
    const authorId = payload.authorId || post?.authorId;
    if (!authorId) return { success: true };

    const ok = await this.canDeliverCommunityNotification({
      recipientId: authorId,
      actorId: payload.moderatorId,
    });
    if (!ok) return { success: true };

    await this.notificationRepo.createNotification({
      userId: authorId,
      eventId: event.id,
      type: 'SYSTEM_ANNOUNCEMENT',
      title: 'Community Post Moderation Update',
      body: `Your community post status was updated (${payload.action}).`,
      data: {
        postId: payload.postId,
        communityId: payload.communityId ?? post?.communityId ?? null,
        action: payload.action,
        kind: 'community.post.moderated',
      },
    });

    return { success: true };
  }

  private async handleCreatorCollaborationEvent(
    eventType: string,
    event: ClaimedOutboxEvent,
  ): Promise<DispatchResult> {
    const payload = event.payload as Record<string, any> | null;
    if (!payload?.requestId) return { success: true };

    const notifyOne = async (params: {
      recipientId: string;
      actorId?: string | undefined;
      type:
        | 'COLLAB_INTEREST_RECEIVED'
        | 'COLLAB_INTEREST_SHORTLISTED'
        | 'COLLAB_INTEREST_SELECTED'
        | 'COLLAB_INTEREST_DECLINED'
        | 'COLLAB_REQUEST_FILLED'
        | 'COLLAB_REQUEST_CLOSED'
        | 'COLLAB_REQUEST_CANCELLED';
      title: string;
      body: string;
      data: Record<string, unknown>;
    }) => {
      if (params.actorId) {
        const eligible = await this.isRecipientEligible(params.recipientId, params.actorId);
        if (!eligible) return;
      } else {
        const user = await this.prisma.user.findUnique({
          where: { id: params.recipientId },
          select: { status: true },
        });
        if (!user || user.status !== 'ACTIVE') return;
      }

      const isEnabled = await this.notificationRepo.isChannelEnabled(
        params.recipientId,
        params.type,
        'IN_APP',
      );
      if (!isEnabled) return;

      await this.notificationRepo.createNotification({
        userId: params.recipientId,
        eventId: event.id,
        type: params.type,
        title: params.title,
        body: params.body,
        data: params.data,
      });
    };

    if (eventType === 'creator_collaboration.interest.submitted.v1' && payload.authorUserId) {
      await notifyOne({
        recipientId: payload.authorUserId,
        actorId: payload.responderUserId,
        type: 'COLLAB_INTEREST_RECEIVED',
        title: 'New Collaboration Interest',
        body: `A creator expressed interest in "${payload.requestTitle || 'your collaboration request'}" (${payload.roleTitle || 'role'}).`,
        data: {
          requestId: payload.requestId,
          interestId: payload.interestId ?? null,
          roleRequirementId: payload.roleRequirementId ?? null,
          kind: eventType,
        },
      });
    } else if (
      eventType === 'creator_collaboration.interest.shortlisted.v1' &&
      payload.responderUserId
    ) {
      await notifyOne({
        recipientId: payload.responderUserId,
        actorId: payload.authorUserId,
        type: 'COLLAB_INTEREST_SHORTLISTED',
        title: 'Collaboration Shortlist Update',
        body: `Your interest in "${payload.requestTitle || 'a collaboration request'}" was shortlisted.`,
        data: {
          requestId: payload.requestId,
          interestId: payload.interestId ?? null,
          kind: eventType,
        },
      });
    } else if (
      eventType === 'creator_collaboration.interest.selected.v1' &&
      payload.responderUserId
    ) {
      await notifyOne({
        recipientId: payload.responderUserId,
        actorId: payload.authorUserId,
        type: 'COLLAB_INTEREST_SELECTED',
        title: 'Collaboration Selected!',
        body: `You were selected for "${payload.requestTitle || 'a collaboration request'}". Your collaboration chat is now open.`,
        data: {
          requestId: payload.requestId,
          interestId: payload.interestId ?? null,
          conversationId: payload.conversationId ?? null,
          kind: eventType,
        },
      });
    } else if (
      eventType === 'creator_collaboration.interest.declined.v1' &&
      payload.responderUserId
    ) {
      await notifyOne({
        recipientId: payload.responderUserId,
        actorId: payload.authorUserId,
        type: 'COLLAB_INTEREST_DECLINED',
        title: 'Collaboration Interest Update',
        body: `Your interest in "${payload.requestTitle || 'a collaboration request'}" was declined.`,
        data: {
          requestId: payload.requestId,
          interestId: payload.interestId ?? null,
          kind: eventType,
        },
      });
    } else if (eventType === 'creator_collaboration.request.filled.v1' && payload.authorUserId) {
      await notifyOne({
        recipientId: payload.authorUserId,
        type: 'COLLAB_REQUEST_FILLED',
        title: 'Collaboration Slots Filled',
        body: `All collaboration roles for "${payload.requestTitle || 'your request'}" are now filled.`,
        data: {
          requestId: payload.requestId,
          kind: eventType,
        },
      });
    } else if (
      (eventType === 'creator_collaboration.request.closed.v1' ||
        eventType === 'creator_collaboration.request.cancelled.v1') &&
      Array.isArray(payload.recipientUserIds)
    ) {
      const isCancelled = eventType === 'creator_collaboration.request.cancelled.v1';
      for (const recipientId of payload.recipientUserIds) {
        if (typeof recipientId !== 'string') continue;
        await notifyOne({
          recipientId,
          actorId: payload.authorUserId,
          type: isCancelled ? 'COLLAB_REQUEST_CANCELLED' : 'COLLAB_REQUEST_CLOSED',
          title: isCancelled ? 'Collaboration Request Cancelled' : 'Collaboration Request Closed',
          body: isCancelled
            ? `"${payload.requestTitle || 'A collaboration request'}" was cancelled by its author.`
            : `"${payload.requestTitle || 'A collaboration request'}" is now closed to new responses.`,
          data: {
            requestId: payload.requestId,
            kind: eventType,
          },
        });
      }
    }

    return { success: true };
  }
}
