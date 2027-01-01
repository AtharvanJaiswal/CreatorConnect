import {
  buildBroadcastAudienceWhere,
  computeBroadcastDeliveryRate,
  getPrismaClient,
  normalizeBroadcastAudience,
  normalizeBroadcastChannels,
  type PrismaClient,
} from '@creatorconnect/database';
import { generateUuidV7, validateExternalMediaLink } from '@creatorconnect/utils';
import type {
  BroadcastCampaignDetailResponse,
  CampaignListQuery,
  CampaignListResponse,
  CreateNotificationCampaignRequest,
  EstimateAudienceResponse,
  NotificationCampaignResponse,
} from '@creatorconnect/contracts';
import { AppError, NotFoundError, BadRequestError } from '../../../errors/app-error.js';
import {
  notificationsService,
  type NotificationsService,
} from '../../notifications/notifications.service.js';

export class AdminNotificationsService {
  private prisma: PrismaClient;
  private notificationsSvc: NotificationsService;

  constructor(prismaClient?: PrismaClient, notificationsSvc?: NotificationsService) {
    this.prisma = prismaClient || getPrismaClient();
    this.notificationsSvc = notificationsSvc || notificationsService;
  }

  private sanitizeDeepLink(raw?: string | null): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
      return trimmed.slice(0, 512);
    }
    const checked = validateExternalMediaLink(trimmed, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });
    if (!checked.valid) {
      throw new BadRequestError(`Invalid deepLink: ${checked.error}`);
    }
    return checked.normalizedUrl.slice(0, 512);
  }

  private formatCampaign(c: any): NotificationCampaignResponse {
    const channels: string[] = Array.isArray(c.channels) ? c.channels : ['PUSH'];
    const hasPush = channels.includes('PUSH');
    const hasInApp = channels.includes('IN_APP');
    const channelSummary = hasPush && hasInApp ? 'BOTH' : channels[0] || 'PUSH';
    const deliveredCount = Number(c.deliveredCount ?? 0);
    const estimatedRecipients = Number(c.estimatedRecipients ?? 0);

    return {
      id: c.id,
      title: c.title,
      message: c.message,
      body: c.message,
      targetType: c.targetType,
      targetAudience: c.targetType,
      targetCity: c.targetCity ?? null,
      deepLink: c.deepLink ?? null,
      channel: channelSummary,
      channels,
      status: c.status,
      scheduledAt: c.scheduledAt ? c.scheduledAt.toISOString() : null,
      dispatchedAt: c.dispatchedAt ? c.dispatchedAt.toISOString() : null,
      estimatedRecipients,
      estimatedAudience: estimatedRecipients,
      sentCount: Number(c.sentCount ?? 0),
      deliveredCount,
      failedCount: Number(c.failedCount ?? 0),
      deliveryRate: computeBroadcastDeliveryRate(deliveredCount, estimatedRecipients),
      createdById: c.createdById,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }

  public async listCampaigns(query: CampaignListQuery): Promise<CampaignListResponse> {
    const page = Math.max(query.page || 1, 1);
    const limit = Math.min(Math.max(query.limit || 20, 1), 100);
    const skip = (page - 1) * limit;

    const where: any = {};
    if (query.status) {
      where.status = query.status;
    }

    const [total, campaigns] = await Promise.all([
      this.prisma.notificationCampaign.count({ where }),
      this.prisma.notificationCampaign.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
    ]);

    return {
      items: campaigns.map((c) => this.formatCampaign(c)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  public async estimateAudience(params: {
    targetType?: string | undefined;
    targetAudience?: string | undefined;
    targetCity?: string | undefined;
    channel?: string | undefined;
  }): Promise<EstimateAudienceResponse> {
    const normalizedAudience = normalizeBroadcastAudience(
      params.targetAudience || params.targetType || 'ALL_USERS',
    );
    const where = buildBroadcastAudienceWhere(normalizedAudience, params.targetCity);

    const [userCount, deviceCount] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.deviceToken.count({
        where: {
          isActive: true,
          user: where,
        },
      }),
    ]);

    const channelUpper = params.channel ? params.channel.trim().toUpperCase() : 'ALL';
    const estimatedCount = channelUpper === 'PUSH' ? deviceCount : userCount;

    return {
      targetType: normalizedAudience,
      targetAudience: normalizedAudience,
      estimatedCount,
      userCount,
      deviceCount,
    };
  }

  public async estimateRecipients(targetType: string, targetCity?: string): Promise<number> {
    const res = await this.estimateAudience({ targetType, targetCity });
    return res.userCount;
  }

  private async enqueueCampaignJob(
    campaignId: string,
    opts: { jobId: string; delay?: number },
  ): Promise<void> {
    try {
      await this.notificationsSvc.enqueueJob('dispatch-broadcast-campaign', { campaignId }, opts);
    } catch (err) {
      console.error('[AdminNotificationsService] Failed to enqueue broadcast campaign', {
        campaignId,
        jobId: opts.jobId,
        error: err instanceof Error ? err.message : String(err),
      });
      await this.prisma.notificationCampaign
        .update({
          where: { id: campaignId },
          data: { status: 'FAILED' },
        })
        .catch(() => {});
      throw new AppError(
        503,
        'BROADCAST_QUEUE_UNAVAILABLE',
        'Broadcast Queue Unavailable',
        `Failed to enqueue notification broadcast campaign: ${
          err instanceof Error ? err.message : 'Queue unavailable'
        }`,
      );
    }
  }

  public async createCampaign(
    input: CreateNotificationCampaignRequest,
    adminUserId: string,
    options: { dispatchNow?: boolean } = {},
  ): Promise<NotificationCampaignResponse> {
    const messageBody = (input.message || input.body || '').trim();
    if (messageBody.length < 1) {
      throw new BadRequestError('Notification message body is required.');
    }

    const targetAudience = normalizeBroadcastAudience(
      input.targetAudience || input.targetType || 'ALL_USERS',
    );
    const cleanCity = input.targetCity?.trim() || null;
    if (targetAudience === 'CITY' && !cleanCity) {
      throw new BadRequestError('targetCity is required when targetAudience is CITY.');
    }

    const deepLink = this.sanitizeDeepLink(input.deepLink);
    const channels = normalizeBroadcastChannels(input.channels, input.channel);
    const estimate = await this.estimateAudience({
      targetAudience,
      targetCity: cleanCity ?? undefined,
      channel: 'ALL',
    });

    const now = new Date();
    const scheduledDate = input.scheduledAt ? new Date(input.scheduledAt) : null;
    const isScheduled = Boolean(scheduledDate && scheduledDate > now);
    const shouldDispatchImmediately = Boolean(options.dispatchNow) && !isScheduled;
    const initialStatus = isScheduled
      ? 'SCHEDULED'
      : shouldDispatchImmediately
        ? 'QUEUED'
        : 'DRAFT';

    const campaign = await this.prisma.notificationCampaign.create({
      data: {
        id: generateUuidV7(),
        title: input.title.trim(),
        message: messageBody,
        targetType: targetAudience,
        targetCity: cleanCity,
        deepLink,
        channels,
        status: initialStatus,
        scheduledAt: scheduledDate,
        dispatchedAt: shouldDispatchImmediately ? now : null,
        estimatedRecipients: estimate.userCount,
        createdById: adminUserId,
        idempotencyKey: input.idempotencyKey || null,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        id: generateUuidV7(),
        userId: adminUserId,
        action: shouldDispatchImmediately
          ? 'NOTIFICATION_CAMPAIGN_DISPATCHED'
          : 'NOTIFICATION_CAMPAIGN_CREATED',
        entity: 'NotificationCampaign',
        entityId: campaign.id,
        metadata: {
          title: campaign.title,
          targetType: campaign.targetType,
          targetCity: campaign.targetCity,
          channels: campaign.channels,
          status: campaign.status,
          estimatedUsers: estimate.userCount,
          estimatedDevices: estimate.deviceCount,
        },
      },
    });

    if (shouldDispatchImmediately || isScheduled) {
      const delayMs =
        isScheduled && scheduledDate ? Math.max(0, scheduledDate.getTime() - now.getTime()) : 0;

      await this.enqueueCampaignJob(campaign.id, {
        jobId: `broadcast_${campaign.id}`,
        ...(delayMs > 0 ? { delay: delayMs } : {}),
      });
    }

    return this.formatCampaign(campaign);
  }

  public async getCampaignDetail(campaignId: string): Promise<BroadcastCampaignDetailResponse> {
    const campaign = await this.prisma.notificationCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!campaign) {
      throw new NotFoundError(`Notification campaign not found: ${campaignId}`);
    }

    const groupedFailures = await this.prisma.broadcastDeliveryLog.groupBy({
      by: ['errorCode'],
      where: {
        campaignId,
        status: 'FAILED',
      },
      _count: { id: true },
    });

    const failureBreakdown = groupedFailures.map((row) => ({
      errorCode: row.errorCode || 'UNKNOWN_ERROR',
      count: row._count.id,
    }));

    return {
      ...this.formatCampaign(campaign),
      failureBreakdown,
    };
  }

  public async sendCampaign(
    campaignId: string,
    adminUserId: string,
  ): Promise<NotificationCampaignResponse> {
    const campaign = await this.prisma.notificationCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!campaign) {
      throw new NotFoundError(`Notification campaign not found: ${campaignId}`);
    }

    if (
      campaign.status === 'SENT' ||
      campaign.status === 'COMPLETED' ||
      campaign.status === 'PROCESSING'
    ) {
      throw new BadRequestError(`Campaign has already been ${campaign.status.toLowerCase()}.`);
    }

    const updated = await this.prisma.notificationCampaign.update({
      where: { id: campaignId },
      data: {
        status: 'SENT',
        dispatchedAt: new Date(),
        sentCount: campaign.estimatedRecipients,
      },
    });

    await this.enqueueCampaignJob(updated.id, {
      jobId: `broadcast_${updated.id}_manual`,
    });

    await this.prisma.auditLog.create({
      data: {
        id: generateUuidV7(),
        userId: adminUserId,
        action: 'NOTIFICATION_CAMPAIGN_SENT',
        entity: 'NotificationCampaign',
        entityId: campaignId,
        metadata: {
          sentCount: updated.sentCount,
          targetType: updated.targetType,
          channels: updated.channels,
        },
      },
    });

    return this.formatCampaign(updated);
  }

  public async cancelCampaign(
    campaignId: string,
    adminUserId: string,
  ): Promise<NotificationCampaignResponse> {
    const campaign = await this.prisma.notificationCampaign.findUnique({
      where: { id: campaignId },
    });

    if (!campaign) {
      throw new NotFoundError(`Notification campaign not found: ${campaignId}`);
    }

    if (campaign.status === 'SENT' || campaign.status === 'COMPLETED') {
      throw new BadRequestError('Cannot cancel a campaign that has already been sent.');
    }

    const updated = await this.prisma.notificationCampaign.update({
      where: { id: campaignId },
      data: { status: 'CANCELLED' },
    });

    await this.prisma.auditLog.create({
      data: {
        id: generateUuidV7(),
        userId: adminUserId,
        action: 'NOTIFICATION_CAMPAIGN_CANCELLED',
        entity: 'NotificationCampaign',
        entityId: campaignId,
      },
    });

    return this.formatCampaign(updated);
  }
}

export const adminNotificationsService = new AdminNotificationsService();
