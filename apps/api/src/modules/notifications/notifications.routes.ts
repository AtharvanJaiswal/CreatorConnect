import type { FastifyPluginAsync } from 'fastify';
import {
  ListNotificationsQuerySchema,
  ListNotificationsResponseSchema,
  NotificationItemSchema,
  MarkNotificationReadParamsSchema,
  MarkAllNotificationsReadResponseSchema,
  ListNotificationPreferencesResponseSchema,
  UpdateNotificationPreferencesInputSchema,
  UpdateNotificationPreferencesResponseSchema,
  RegisterDeviceTokenInputSchema,
  DeviceTokenResponseSchema,
  UnregisterDeviceTokenParamsSchema,
  UnregisterDeviceTokenResponseSchema,
  NotificationSettingsResponseSchema,
  UpdateNotificationSettingsInputSchema,
  type ListNotificationsQuery,
  type MarkNotificationReadParams,
  type UpdateNotificationPreferencesInput,
  type RegisterDeviceTokenInput,
  type UnregisterDeviceTokenParams,
  type UpdateNotificationSettingsInput,
} from '@creatorconnect/contracts';
import { ProblemDetailsSchema } from '@creatorconnect/validation';
import { notificationsService, NotificationsService } from './notifications.service.js';

export interface NotificationsRoutesOptions {
  notificationsSvc?: NotificationsService;
}

export const notificationsRoutes: FastifyPluginAsync<NotificationsRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.notificationsSvc || notificationsService;

  // ==============================================================================
  // 1. GET /api/v1/notifications — List notifications with keyset cursor pagination
  // ==============================================================================
  fastify.get<{ Querystring: ListNotificationsQuery }>(
    '/api/v1/notifications',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists in-app notifications for the authenticated user with keyset pagination',
        tags: ['Notifications'],
        security: [{ bearerAuth: [] }],
        querystring: ListNotificationsQuerySchema,
        response: {
          200: ListNotificationsResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listNotifications(request.user.id, request.query);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // 2. PATCH /api/v1/notifications/:id/read — Mark single notification as read
  // ==============================================================================
  fastify.patch<{ Params: MarkNotificationReadParams }>(
    '/api/v1/notifications/:id/read',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Marks an authenticated user’s notification as read',
        tags: ['Notifications'],
        security: [{ bearerAuth: [] }],
        params: MarkNotificationReadParamsSchema,
        response: {
          200: NotificationItemSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.markAsRead(request.user.id, request.params.id);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // 3. POST /api/v1/notifications/read-all — Mark all unread notifications as read
  // ==============================================================================
  fastify.post(
    '/api/v1/notifications/read-all',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Marks all unread notifications for the authenticated user as read',
        tags: ['Notifications'],
        security: [{ bearerAuth: [] }],
        response: {
          200: MarkAllNotificationsReadResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.markAllAsRead(request.user.id);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // 4. GET /api/v1/notification-preferences — Retrieve user notification preferences
  // ==============================================================================
  fastify.get(
    '/api/v1/notification-preferences',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Retrieves notification channel preferences for the authenticated user',
        tags: ['Notifications'],
        security: [{ bearerAuth: [] }],
        response: {
          200: ListNotificationPreferencesResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.getPreferences(request.user.id);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // 5. PUT /api/v1/notification-preferences — Update user notification preferences (Legacy)
  // ==============================================================================
  fastify.put<{ Body: UpdateNotificationPreferencesInput }>(
    '/api/v1/notification-preferences',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates notification channel preferences for the authenticated user',
        tags: ['Notifications'],
        security: [{ bearerAuth: [] }],
        body: UpdateNotificationPreferencesInputSchema,
        response: {
          200: UpdateNotificationPreferencesResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.updatePreferences(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // 6. POST /api/v1/notifications/devices — Register/Refresh FCM Device Token
  // ==============================================================================
  fastify.post<{ Body: RegisterDeviceTokenInput }>(
    '/api/v1/notifications/devices',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'notifications-device-register',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
        }),
      ],
      schema: {
        description: 'Registers or refreshes an FCM device token for Web/Android/iOS push',
        tags: ['Notifications', 'Push'],
        security: [{ bearerAuth: [] }],
        body: RegisterDeviceTokenInputSchema,
        response: {
          200: DeviceTokenResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.registerDeviceToken(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // 7. DELETE /api/v1/notifications/devices/:token — Unregister FCM Token on Logout
  // ==============================================================================
  fastify.delete<{ Params: UnregisterDeviceTokenParams }>(
    '/api/v1/notifications/devices/:token',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Deactivates an FCM device token cleanly on user sign-out',
        tags: ['Notifications', 'Push'],
        security: [{ bearerAuth: [] }],
        params: UnregisterDeviceTokenParamsSchema,
        response: {
          200: UnregisterDeviceTokenResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.unregisterDeviceToken(request.user.id, request.params.token);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // 8. GET & PUT /api/v1/notifications/preferences — Unified Push & Quiet Hours Settings
  // ==============================================================================
  fastify.get(
    '/api/v1/notifications/preferences',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Retrieves unified push, category, and quiet hours settings',
        tags: ['Notifications', 'Push'],
        security: [{ bearerAuth: [] }],
        response: {
          200: NotificationSettingsResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.getNotificationSettings(request.user.id);
      return reply.status(200).send(result);
    },
  );

  fastify.put<{ Body: UpdateNotificationSettingsInput }>(
    '/api/v1/notifications/preferences',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates unified push, category, quiet hours, and muted conversation settings',
        tags: ['Notifications', 'Push'],
        security: [{ bearerAuth: [] }],
        body: UpdateNotificationSettingsInputSchema,
        response: {
          200: NotificationSettingsResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.updateNotificationSettings(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );
};
