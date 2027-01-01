import {
  getPrismaClient,
  notificationRepository,
  type INotificationRepository,
  type NotificationType,
  type PrismaClient,
  type UpsertAggregateNotificationResult,
} from '@creatorconnect/database';
import type { NotificationIntentPayload } from '@creatorconnect/contracts';
import {
  buildNotificationGroupKey,
  formatNotificationCopy,
  formatNotificationPayload,
  renderPolicyTemplate,
  resolveNotificationPolicy,
  type NotificationPolicyEntry,
} from '@creatorconnect/utils';

export interface NotificationAggregationServiceOptions {
  notificationRepo?: INotificationRepository | undefined;
  prisma?: PrismaClient | undefined;
}

export interface PersistedNotificationBundle {
  result: UpsertAggregateNotificationResult;
  policy: NotificationPolicyEntry;
  deepLink: string;
  collapseKey: string | null;
}

export class NotificationAggregationService {
  private readonly notificationRepo: INotificationRepository;
  private readonly prismaClient: PrismaClient | undefined;

  constructor(options: NotificationAggregationServiceOptions = {}) {
    this.notificationRepo = options.notificationRepo || notificationRepository;
    this.prismaClient = options.prisma;
  }

  private get prisma(): PrismaClient {
    return this.prismaClient || getPrismaClient();
  }

  private async resolveActorName(intent: NotificationIntentPayload): Promise<string | null> {
    if (intent.actorName && intent.actorName.trim()) {
      return intent.actorName.trim();
    }
    if (!intent.actorId) return null;
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: intent.actorId },
        select: { firstName: true, lastName: true },
      });
      if (!user) return null;
      const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
      return fullName || null;
    } catch {
      return null;
    }
  }

  public async persistWithAggregation(
    intent: NotificationIntentPayload,
    idempotencyKey: string,
  ): Promise<PersistedNotificationBundle> {
    const policy = resolveNotificationPolicy(intent.type);
    const actorName = await this.resolveActorName(intent);
    const targetEntityId = intent.entityId || intent.conversationId || null;

    const conversationId =
      intent.conversationId ||
      (intent.data && typeof intent.data.conversationId === 'string'
        ? intent.data.conversationId
        : null) ||
      null;
    const messageId =
      intent.data && typeof intent.data.messageId === 'string' ? intent.data.messageId : null;

    const templateVars = {
      recipientId: intent.recipientId,
      actorId: intent.actorId,
      entityId: targetEntityId,
      assignmentId:
        (intent.data && typeof intent.data.assignmentId === 'string'
          ? intent.data.assignmentId
          : null) || targetEntityId,
      conversationId: conversationId || intent.entityId,
      communityId: intent.entityId,
    };

    const formatted = formatNotificationPayload({
      type: intent.type,
      actorName,
      actorCount: 1,
      actorId: intent.actorId,
      entityId: targetEntityId,
      entityTitle: intent.entityTitle,
      conversationId: conversationId || (intent.type.startsWith('CHAT_') ? targetEntityId : null),
      messageId,
      title: intent.title,
      body: intent.body,
      preview: intent.preview,
      deepLink: intent.deepLink,
      data: intent.data,
    });

    const deepLink = formatted.deepLink;

    const collapseKey = renderPolicyTemplate(policy.collapseKeyTemplate, templateVars, '');
    const resolvedCollapseKey = collapseKey && collapseKey.length > 0 ? collapseKey : null;

    const groupKey =
      policy.aggregationWindowSec > 0
        ? buildNotificationGroupKey({
            recipientId: intent.recipientId,
            type: intent.type,
            entityId: targetEntityId,
          })
        : null;

    const dataPayload: Record<string, unknown> = {
      ...formatted.data,
      ...(intent.actorId ? { actorId: intent.actorId } : {}),
      ...(actorName ? { actorName } : {}),
      ...(conversationId ? { conversationId } : {}),
      ...(messageId ? { messageId } : {}),
      ...(targetEntityId ? { entityId: targetEntityId } : {}),
      deepLink,
    };

    const baseParams = {
      userId: intent.recipientId,
      type: intent.type as NotificationType,
      title: formatted.title,
      body: formatted.body,
      entityType: intent.entityType ?? policy.category.toUpperCase(),
      entityId: targetEntityId,
      deepLink,
      groupKey,
      actorCount: 1,
      latestActorId: intent.actorId ?? null,
      idempotencyKey,
      data: dataPayload,
    };

    const result =
      typeof this.notificationRepo.upsertOrAggregateNotification === 'function'
        ? await this.notificationRepo.upsertOrAggregateNotification({
            ...baseParams,
            aggregationWindowSec: policy.aggregationWindowSec,
            buildAggregatedCopy: (actorCount: number) =>
              formatNotificationCopy({
                type: intent.type,
                actorName,
                actorCount,
                title: intent.title,
                entityTitle: intent.entityTitle,
                preview: intent.preview,
              }),
          })
        : {
            notification: await this.notificationRepo.createNotification(baseParams),
            created: true,
            aggregated: false,
            deduped: false,
          };

    return {
      result,
      policy,
      deepLink,
      collapseKey: resolvedCollapseKey,
    };
  }
}
