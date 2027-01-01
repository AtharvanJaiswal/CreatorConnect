import type { FastifyPluginAsync } from 'fastify';
import {
  BroadcastCampaignDetailResponseSchema,
  CampaignListQuerySchema,
  CampaignListResponseSchema,
  CreateNotificationCampaignRequestSchema,
  EstimateAudienceQuerySchema,
  EstimateCampaignRequestSchema,
  EstimateCampaignResponseSchema,
  NotificationCampaignResponseSchema,
  type CampaignListQuery,
  type CreateNotificationCampaignRequest,
  type EstimateAudienceQuery,
  type EstimateCampaignRequest,
} from '@creatorconnect/contracts';
import { IdParamSchema, type IdParam, ProblemDetailsSchema } from '@creatorconnect/validation';
import {
  adminNotificationsService,
  AdminNotificationsService,
} from './admin-notifications.service.js';

export interface AdminNotificationsRoutesOptions {
  notificationsSvc?: AdminNotificationsService;
}

export const adminNotificationsRoutes: FastifyPluginAsync<AdminNotificationsRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.notificationsSvc || adminNotificationsService;

  const listHandler = async (request: { query: CampaignListQuery }, reply: any) => {
    const result = await service.listCampaigns(request.query);
    return reply.status(200).send(result);
  };

  const estimateHandler = async (
    params: {
      targetType?: string | undefined;
      targetAudience?: string | undefined;
      targetCity?: string | undefined;
      channel?: string | undefined;
    },
    reply: any,
  ) => {
    const result = await service.estimateAudience(params);
    return reply.status(200).send(result);
  };

  const createBroadcastHandler = async (
    request: { body: CreateNotificationCampaignRequest; user: { id: string } },
    reply: any,
  ) => {
    const campaign = await service.createCampaign(request.body, request.user.id, {
      dispatchNow: true,
    });
    return reply.status(201).send(campaign);
  };

  const createHandler = async (
    request: { body: CreateNotificationCampaignRequest; user: { id: string } },
    reply: any,
  ) => {
    const campaign = await service.createCampaign(request.body, request.user.id, {
      dispatchNow: false,
    });
    return reply.status(201).send(campaign);
  };

  const detailHandler = async (request: { params: IdParam }, reply: any) => {
    const detail = await service.getCampaignDetail(request.params.id);
    return reply.status(200).send(detail);
  };

  // ============================================================================
  // Canonical Broadcast Campaign Endpoints (`/api/v1/admin/notifications/broadcasts*`)
  // ============================================================================

  fastify.get<{ Querystring: CampaignListQuery }>(
    '/api/v1/admin/notifications/broadcasts',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.read')],
      schema: {
        description: 'Lists broadcast notification campaigns with live delivery metrics',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        querystring: CampaignListQuerySchema,
        response: {
          200: CampaignListResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    listHandler,
  );

  fastify.get<{ Querystring: EstimateAudienceQuery }>(
    '/api/v1/admin/notifications/broadcasts/estimate',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.read')],
      schema: {
        description: 'Estimates active user and device counts for a broadcast target audience',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        querystring: EstimateAudienceQuerySchema,
        response: {
          200: EstimateCampaignResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => estimateHandler(request.query, reply),
  );

  fastify.post<{ Body: CreateNotificationCampaignRequest }>(
    '/api/v1/admin/notifications/broadcasts',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.manage')],
      schema: {
        description: 'Persists and queues a broadcast notification campaign for chunked fan-out',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        body: CreateNotificationCampaignRequestSchema,
        response: {
          201: NotificationCampaignResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          503: ProblemDetailsSchema,
        },
      },
    },
    createBroadcastHandler,
  );

  fastify.get<{ Params: IdParam }>(
    '/api/v1/admin/notifications/broadcasts/:id',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.read')],
      schema: {
        description: 'Fetches broadcast campaign details and failure breakdown',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: BroadcastCampaignDetailResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    detailHandler,
  );

  // ============================================================================
  // Backwards-Compatible Campaign Routes (`/api/v1/admin/notifications/campaigns*`)
  // ============================================================================

  fastify.get<{ Querystring: CampaignListQuery }>(
    '/api/v1/admin/notifications/campaigns',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.read')],
      schema: {
        description: 'Lists all broadcast notification campaigns with delivery metrics',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        querystring: CampaignListQuerySchema,
        response: {
          200: CampaignListResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    listHandler,
  );

  fastify.post<{ Body: EstimateCampaignRequest }>(
    '/api/v1/admin/notifications/campaigns/estimate',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.read')],
      schema: {
        description:
          'Estimates target recipient audience count for notification broadcast parameters',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        body: EstimateCampaignRequestSchema,
        response: {
          200: EstimateCampaignResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => estimateHandler(request.body, reply),
  );

  fastify.post<{ Body: CreateNotificationCampaignRequest }>(
    '/api/v1/admin/notifications/campaigns',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.manage')],
      schema: {
        description: 'Creates, persists, and stages a notification broadcast campaign',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        body: CreateNotificationCampaignRequestSchema,
        response: {
          201: NotificationCampaignResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          503: ProblemDetailsSchema,
        },
      },
    },
    createHandler,
  );

  fastify.get<{ Params: IdParam }>(
    '/api/v1/admin/notifications/campaigns/:id',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.read')],
      schema: {
        description: 'Fetches notification campaign details and delivery failure breakdown',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: BroadcastCampaignDetailResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    detailHandler,
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/admin/notifications/campaigns/:id/send',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.manage')],
      schema: {
        description: 'Queues immediate broadcast dispatch for a notification campaign',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: NotificationCampaignResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          503: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const sent = await service.sendCampaign(request.params.id, request.user.id);
      return reply.status(200).send(sent);
    },
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/admin/notifications/campaigns/:id/cancel',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('settings.manage')],
      schema: {
        description: 'Cancels a pending or scheduled notification broadcast campaign',
        tags: ['Admin Notifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: NotificationCampaignResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const cancelled = await service.cancelCampaign(request.params.id, request.user.id);
      return reply.status(200).send(cancelled);
    },
  );
};
