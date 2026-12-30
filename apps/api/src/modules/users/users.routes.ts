import type { FastifyPluginAsync } from 'fastify';
import {
  UserResponseSchema,
  UpdateProfileRequestSchema,
  UpdateUserStatusRequestSchema,
  MessagingPrivacyResponseSchema,
  UpdateMessagingPrivacyInputSchema,
  UserBlockBodyInputSchema,
  UserBlockResponseSchema,
  ListBlocksQuerySchema,
  ListBlocksResponseSchema,
  type UpdateProfileRequest,
  type UpdateUserStatusRequest,
  type UpdateMessagingPrivacyInput,
  type UserBlockBodyInput,
  type ListBlocksQuery,
  type UserStatus,
} from '@creatorconnect/contracts';
import { Type } from '@sinclair/typebox';
import { IdParamSchema, type IdParam, ProblemDetailsSchema } from '@creatorconnect/validation';
import { subject, hasAnyAdminPermission } from '@creatorconnect/auth';
import { usersService, UsersService } from './users.service.js';
import { messagingService } from '../messaging/messaging.service.js';
import { presenceService } from '../../services/presence.service.js';
import { AuthInsufficientRoleError } from '../../errors/app-error.js';

export interface UsersRoutesOptions {
  usersSvc?: UsersService;
}

export const usersRoutes: FastifyPluginAsync<UsersRoutesOptions> = async (fastify, options) => {
  const service = options.usersSvc || usersService;

  // GET /api/v1/users/me
  fastify.get(
    '/api/v1/users/me',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Retrieves current authenticated user profile, roles, and status',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
        response: {
          200: UserResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const profile = await service.getProfile(request.user.id, request.user);
      return reply.status(200).send(profile);
    },
  );

  // PATCH /api/v1/users/me
  fastify.patch<{ Body: UpdateProfileRequest }>(
    '/api/v1/users/me',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates current authenticated user profile attributes',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
        body: UpdateProfileRequestSchema,
        response: {
          200: UserResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      // Tier 3 CASL check: verify ownership of User resource
      if (!request.ability.can('update', subject('User', { id: request.user.id }))) {
        throw new AuthInsufficientRoleError('You are not authorized to update this profile.');
      }

      const updated = await service.updateProfile(request.user.id, request.body);
      return reply.status(200).send(updated);
    },
  );

  // DELETE /api/v1/users/me/avatar
  fastify.delete(
    '/api/v1/users/me/avatar',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Idempotently removes the authenticated user profile avatar',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
        response: {
          200: UserResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.removeAvatar(request.user.id);
      return reply.status(200).send(updated);
    },
  );

  // GET /api/v1/users/me/messaging-privacy
  fastify.get(
    '/api/v1/users/me/messaging-privacy',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Retrieves online status and read-receipt privacy preferences',
        tags: ['Users', 'Messaging'],
        security: [{ bearerAuth: [] }],
        response: {
          200: MessagingPrivacyResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const privacy = await presenceService.getMessagingPrivacy(request.user.id);
      return reply.status(200).send(privacy);
    },
  );

  // PATCH /api/v1/users/me/messaging-privacy
  fastify.patch<{ Body: UpdateMessagingPrivacyInput }>(
    '/api/v1/users/me/messaging-privacy',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates online status and read-receipt privacy preferences',
        tags: ['Users', 'Messaging'],
        security: [{ bearerAuth: [] }],
        body: UpdateMessagingPrivacyInputSchema,
        response: {
          200: MessagingPrivacyResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await presenceService.updateMessagingPrivacy(request.user.id, request.body);
      return reply.status(200).send(updated);
    },
  );

  // POST /api/v1/users/:id/block
  fastify.post<{ Params: IdParam; Body?: UserBlockBodyInput }>(
    '/api/v1/users/:id/block',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'block-user-alias', max: 30, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Blocks the specified user across chat, presence, and discovery',
        tags: ['Users', 'Messaging'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: UserBlockBodyInputSchema,
        response: {
          201: UserBlockResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const block = await messagingService.blockUser(request.user.id, {
        targetUserId: request.params.id,
        ...(request.body?.reason !== undefined ? { reason: request.body.reason } : {}),
      });
      return reply.status(201).send(block);
    },
  );

  // DELETE /api/v1/users/:id/block
  fastify.delete<{ Params: IdParam }>(
    '/api/v1/users/:id/block',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Unblocks the specified user',
        tags: ['Users', 'Messaging'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          204: { type: 'null' },
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      await messagingService.unblockUser(request.user.id, request.params.id);
      return reply.status(204).send();
    },
  );

  // GET /api/v1/users/me/blocks
  fastify.get<{ Querystring: ListBlocksQuery }>(
    '/api/v1/users/me/blocks',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists users currently blocked by the authenticated user',
        tags: ['Users', 'Messaging'],
        security: [{ bearerAuth: [] }],
        querystring: ListBlocksQuerySchema,
        response: {
          200: ListBlocksResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const blocks = await messagingService.listBlocks(request.user.id, request.query);
      return reply.status(200).send(blocks);
    },
  );

  // POST /api/v1/users/:id/follow
  fastify.post<{ Params: IdParam }>(
    '/api/v1/users/:id/follow',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'follow-user',
          max: 60,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
        }),
      ],
      schema: {
        description: 'Follows a creator or brand user and triggers a FOLLOW notification',
        tags: ['Users', 'Notifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: Type.Object({
            following: Type.Boolean(),
            followerId: Type.String(),
            followingId: Type.String(),
            created: Type.Boolean(),
          }),
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.followUser(request.user.id, request.params.id);
      return reply.status(200).send(result);
    },
  );

  // DELETE /api/v1/users/:id/follow
  fastify.delete<{ Params: IdParam }>(
    '/api/v1/users/:id/follow',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Unfollows a creator or brand user',
        tags: ['Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: Type.Object({
            following: Type.Boolean(),
            followerId: Type.String(),
            followingId: Type.String(),
          }),
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.unfollowUser(request.user.id, request.params.id);
      return reply.status(200).send(result);
    },
  );

  // PATCH /api/v1/admin/users/:id/status
  fastify.patch<{ Params: IdParam; Body: UpdateUserStatusRequest }>(
    '/api/v1/admin/users/:id/status',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['users.suspend', 'users.reactivate']),
      ],
      schema: {
        description:
          'Administratively updates a user account status (ACTIVE, SUSPENDED, DEACTIVATED)',
        tags: ['Admin'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: UpdateUserStatusRequestSchema,
        response: {
          200: UserResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const targetUserId = request.params.id;
      const newStatus = request.body.status as UserStatus;
      const requiredPerm = request.body.status === 'ACTIVE' ? 'users.reactivate' : 'users.suspend';

      if (!hasAnyAdminPermission(request.user, [requiredPerm])) {
        throw new AuthInsufficientRoleError(
          `Access requires administrative permission: ${requiredPerm}`,
        );
      }

      const updated = await service.updateUserStatus(
        targetUserId,
        newStatus,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );

      return reply.status(200).send(updated);
    },
  );
};
