import type { FastifyPluginAsync } from 'fastify';
import {
  PlatformSettingResponseSchema,
  UpdatePlatformSettingRequestSchema,
  PlatformSettingAuditResponseSchema,
  RollbackPlatformSettingRequestSchema,
  type UpdatePlatformSettingRequest,
  type RollbackPlatformSettingRequest,
} from '@creatorconnect/contracts';
import { Type, type Static } from '@sinclair/typebox';
import { ProblemDetailsSchema } from '@creatorconnect/validation';
import { adminConfigService, AdminConfigService } from './admin-config.service.js';

const SettingKeyParamSchema = Type.Object({
  key: Type.String({ minLength: 2, maxLength: 128 }),
});
type SettingKeyParam = Static<typeof SettingKeyParamSchema>;

export interface AdminConfigRoutesOptions {
  configSvc?: AdminConfigService;
}

export const adminConfigRoutes: FastifyPluginAsync<AdminConfigRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.configSvc || adminConfigService;

  const listHandler = async (_request: any, reply: any) => {
    const settings = await service.listSettings();
    return reply.status(200).send(settings);
  };

  const getHandler = async (request: any, reply: any) => {
    const setting = await service.getSetting(request.params.key);
    return reply.status(200).send(setting);
  };

  const updateHandler = async (request: any, reply: any) => {
    const updated = await service.updateSetting(request.params.key, request.body, request.user.id);
    return reply.status(200).send(updated);
  };

  const historyHandler = async (request: any, reply: any) => {
    const history = await service.getSettingHistory(request.params.key);
    return reply.status(200).send(history);
  };

  const rollbackHandler = async (request: any, reply: any) => {
    const rolledBack = await service.rollbackSetting(
      request.params.key,
      request.body,
      request.user.id,
    );
    return reply.status(200).send(rolledBack);
  };

  for (const basePath of ['/api/v1/admin/settings', '/api/v1/admin/config']) {
    fastify.get(
      basePath,
      {
        config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
        preHandler: [
          fastify.authenticate,
          fastify.rateLimit({
            endpoint: 'admin-settings-list',
            max: 60,
            windowSeconds: 60,
            onRedisFailure: 'bounded-fallback',
            fallbackMax: 30,
          }),
          fastify.requireAdminPermission('settings.read'),
        ],
        schema: {
          description:
            'Lists all dynamic platform configuration parameters and operational switches',
          tags: ['Admin Settings'],
          security: [{ bearerAuth: [] }],
          response: {
            200: Type.Array(PlatformSettingResponseSchema),
            401: ProblemDetailsSchema,
            403: ProblemDetailsSchema,
          },
        },
      },
      listHandler,
    );

    fastify.get<{ Params: SettingKeyParam }>(
      `${basePath}/:key`,
      {
        config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
        preHandler: [
          fastify.authenticate,
          fastify.rateLimit({
            endpoint: 'admin-settings-get',
            max: 60,
            windowSeconds: 60,
            onRedisFailure: 'bounded-fallback',
            fallbackMax: 30,
          }),
          fastify.requireAdminPermission('settings.read'),
        ],
        schema: {
          description: 'Retrieves a single platform setting by key with active value and schema',
          tags: ['Admin Settings'],
          security: [{ bearerAuth: [] }],
          params: SettingKeyParamSchema,
          response: {
            200: PlatformSettingResponseSchema,
            401: ProblemDetailsSchema,
            403: ProblemDetailsSchema,
            404: ProblemDetailsSchema,
          },
        },
      },
      getHandler,
    );

    const updateRouteOptions = {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-settings-update',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
        fastify.requireAdminPermission('settings.manage'),
      ],
      schema: {
        description: 'Updates a platform setting value with mandatory audit justification',
        tags: ['Admin Settings'],
        security: [{ bearerAuth: [] }],
        params: SettingKeyParamSchema,
        body: UpdatePlatformSettingRequestSchema,
        response: {
          200: PlatformSettingResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    };

    fastify.post<{ Params: SettingKeyParam; Body: UpdatePlatformSettingRequest }>(
      `${basePath}/:key`,
      updateRouteOptions,
      updateHandler,
    );

    fastify.patch<{ Params: SettingKeyParam; Body: UpdatePlatformSettingRequest }>(
      `${basePath}/:key`,
      updateRouteOptions,
      updateHandler,
    );

    fastify.get<{ Params: SettingKeyParam }>(
      `${basePath}/:key/history`,
      {
        config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
        preHandler: [
          fastify.authenticate,
          fastify.rateLimit({
            endpoint: 'admin-settings-history',
            max: 60,
            windowSeconds: 60,
            onRedisFailure: 'bounded-fallback',
            fallbackMax: 30,
          }),
          fastify.requireAdminPermission('settings.read'),
        ],
        schema: {
          description: 'Retrieves complete immutable version history and change logs for a setting',
          tags: ['Admin Settings'],
          security: [{ bearerAuth: [] }],
          params: SettingKeyParamSchema,
          response: {
            200: Type.Array(PlatformSettingAuditResponseSchema),
            401: ProblemDetailsSchema,
            403: ProblemDetailsSchema,
            404: ProblemDetailsSchema,
          },
        },
      },
      historyHandler,
    );

    fastify.post<{ Params: SettingKeyParam; Body: RollbackPlatformSettingRequest }>(
      `${basePath}/:key/rollback`,
      {
        config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
        preHandler: [
          fastify.authenticate,
          fastify.rateLimit({
            endpoint: 'admin-settings-rollback',
            max: 20,
            windowSeconds: 60,
            onRedisFailure: 'fail-closed',
          }),
          fastify.requireAdminPermission('settings.manage'),
        ],
        schema: {
          description: 'Rolls back a platform setting to a specified prior version',
          tags: ['Admin Settings'],
          security: [{ bearerAuth: [] }],
          params: SettingKeyParamSchema,
          body: RollbackPlatformSettingRequestSchema,
          response: {
            200: PlatformSettingResponseSchema,
            400: ProblemDetailsSchema,
            401: ProblemDetailsSchema,
            403: ProblemDetailsSchema,
            404: ProblemDetailsSchema,
          },
        },
      },
      rollbackHandler,
    );
  }
};
