import type { FastifyPluginAsync } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { ProblemDetailsSchema, UuidSchema } from '@creatorconnect/validation';
import {
  FeatureDefinitionDtoSchema,
  MyEntitlementsResponseSchema,
  PlanEntitlementDtoSchema,
  UpdateFreeDefaultEntitlementsInputSchema,
  UpsertUserEntitlementOverrideInputSchema,
  UserEntitlementOverrideDtoSchema,
  type UpdateFreeDefaultEntitlementsInput,
  type UpsertUserEntitlementOverrideInput,
} from '@creatorconnect/contracts';
import { entitlementService, type EntitlementService } from './entitlements.service.js';

const UserIdParamSchema = Type.Object({
  userId: UuidSchema,
});
type UserIdParam = Static<typeof UserIdParamSchema>;

const UserFeatureParamSchema = Type.Object({
  userId: UuidSchema,
  featureKey: Type.String({ minLength: 2, maxLength: 64 }),
});
type UserFeatureParam = Static<typeof UserFeatureParamSchema>;

export interface EntitlementsRoutesOptions {
  entitlementSvc?: EntitlementService;
}

export const entitlementsRoutes: FastifyPluginAsync<EntitlementsRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.entitlementSvc || entitlementService;

  // User: Resolved entitlements matrix & active plan summary
  fastify.get(
    '/api/v1/entitlements/me',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description:
          'Resolves active feature flags, quotas, and remaining daily usage for the signed-in user',
        tags: ['Entitlements'],
        security: [{ bearerAuth: [] }],
        response: {
          200: MyEntitlementsResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.resolveUserEntitlements(request.user.id);
      return reply.status(200).send(result);
    },
  );

  // Admin: List all FeatureDefinitions
  fastify.get(
    '/api/v1/admin/entitlements/features',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['entitlements.manage', 'subscriptions.read']),
      ],
      schema: {
        description: 'Lists all dynamic feature definitions configured in the platform',
        tags: ['Admin Entitlements'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(FeatureDefinitionDtoSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      const result = await service.listFeatureDefinitions();
      return reply.status(200).send(result);
    },
  );

  // Admin: List FREE_DEFAULT baseline entitlements
  fastify.get(
    '/api/v1/admin/entitlements/free-defaults',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['entitlements.manage', 'subscriptions.read']),
      ],
      schema: {
        description: 'Lists free-tier default entitlements for non-subscribed users',
        tags: ['Admin Entitlements'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(PlanEntitlementDtoSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      const result = await service.getFreeDefaultEntitlements();
      return reply.status(200).send(result);
    },
  );

  // Admin: Update FREE_DEFAULT baseline entitlements & bust cache
  fastify.put<{ Body: UpdateFreeDefaultEntitlementsInput }>(
    '/api/v1/admin/entitlements/free-defaults',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('entitlements.manage')],
      schema: {
        description: 'Updates free-tier default feature limits and invalidates cached entitlements',
        tags: ['Admin Entitlements'],
        security: [{ bearerAuth: [] }],
        body: UpdateFreeDefaultEntitlementsInputSchema,
        response: {
          200: Type.Array(PlanEntitlementDtoSchema),
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.updateFreeDefaultEntitlements(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // Admin: List per-user overrides
  fastify.get<{ Params: UserIdParam }>(
    '/api/v1/admin/entitlements/users/:userId/overrides',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['entitlements.manage', 'subscriptions.read']),
      ],
      schema: {
        description: 'Lists all entitlement overrides granted to a specific user',
        tags: ['Admin Entitlements'],
        security: [{ bearerAuth: [] }],
        params: UserIdParamSchema,
        response: {
          200: Type.Array(UserEntitlementOverrideDtoSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listUserOverrides(request.params.userId);
      return reply.status(200).send(result);
    },
  );

  // Admin: Grant/update per-user entitlement override
  fastify.post<{ Params: UserIdParam; Body: UpsertUserEntitlementOverrideInput }>(
    '/api/v1/admin/entitlements/users/:userId/overrides',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('entitlements.manage')],
      schema: {
        description: 'Grants or updates a VIP/promotional entitlement override for a specific user',
        tags: ['Admin Entitlements'],
        security: [{ bearerAuth: [] }],
        params: UserIdParamSchema,
        body: UpsertUserEntitlementOverrideInputSchema,
        response: {
          200: UserEntitlementOverrideDtoSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.upsertUserOverride(
        request.user.id,
        request.params.userId,
        request.body,
      );
      return reply.status(200).send(result);
    },
  );

  // Admin: Revoke per-user entitlement override
  fastify.delete<{ Params: UserFeatureParam }>(
    '/api/v1/admin/entitlements/users/:userId/overrides/:featureKey',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('entitlements.manage')],
      schema: {
        description: 'Revokes a per-user entitlement override',
        tags: ['Admin Entitlements'],
        security: [{ bearerAuth: [] }],
        params: UserFeatureParamSchema,
        response: {
          204: Type.Null(),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      await service.deleteUserOverride(
        request.user.id,
        request.params.userId,
        request.params.featureKey,
      );
      return reply.status(204).send();
    },
  );
};
