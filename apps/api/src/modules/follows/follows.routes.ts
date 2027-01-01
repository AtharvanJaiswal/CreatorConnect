import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import {
  FollowActionResponseSchema,
  FollowDecisionResponseSchema,
  FollowListQuerySchema,
  FollowMutationBodySchema,
  FollowRequestsResponseSchema,
  FollowStatusResponseSchema,
  type FollowListQuery,
  type FollowMutationBody,
} from '@creatorconnect/contracts';
import { IdParamSchema, ProblemDetailsSchema, type IdParam } from '@creatorconnect/validation';
import { followsService, FollowsService } from './follows.service.js';

export interface FollowsRoutesOptions {
  service?: FollowsService | undefined;
}

export const followsRoutes: FastifyPluginAsync<FollowsRoutesOptions> = async (fastify, options) => {
  const service = options.service || followsService;

  const optionalAuthenticate = async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        await fastify.authenticate(request, reply);
      } catch {
        // Optional auth falls back cleanly to anonymous state
      }
    }
  };

  // GET /api/v1/follows/requests
  fastify.get<{ Querystring: FollowListQuery }>(
    '/api/v1/follows/requests',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists pending incoming follow requests for the authenticated user',
        tags: ['Follows'],
        security: [{ bearerAuth: [] }],
        querystring: FollowListQuerySchema,
        response: {
          200: FollowRequestsResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const res = await service.listIncomingRequests(request.user.id, request.query);
      return reply.status(200).send(res);
    },
  );

  // POST /api/v1/follows/:id
  fastify.post<{ Params: IdParam; Body: FollowMutationBody }>(
    '/api/v1/follows/:id',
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
        description:
          'Idempotently follows a user (or creates a PENDING follow request if private/requested)',
        tags: ['Follows', 'Notifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: FollowMutationBodySchema,
        response: {
          200: FollowActionResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const res = await service.followTarget(request.user.id, request.params.id, {
        mode: request.body?.mode,
      });
      return reply.status(200).send(res);
    },
  );

  // DELETE /api/v1/follows/:id
  fastify.delete<{ Params: IdParam }>(
    '/api/v1/follows/:id',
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
        description: 'Unfollows a user or cancels a pending follow request',
        tags: ['Follows'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: FollowActionResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const res = await service.unfollowOrCancel(request.user.id, request.params.id);
      return reply.status(200).send(res);
    },
  );

  // GET /api/v1/follows/:id/status
  fastify.get<{ Params: IdParam }>(
    '/api/v1/follows/:id/status',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Retrieves relationship state and follower/following counts for a user',
        tags: ['Follows'],
        params: IdParamSchema,
        response: {
          200: FollowStatusResponseSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const res = await service.getFollowStatus(request.params.id, request.user?.id);
      return reply.status(200).send(res);
    },
  );

  // POST /api/v1/follows/:id/accept
  fastify.post<{ Params: IdParam }>(
    '/api/v1/follows/:id/accept',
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
        description: 'Accepts an incoming pending follow request and emits FOLLOW_ACCEPTED',
        tags: ['Follows', 'Notifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: FollowDecisionResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const res = await service.acceptFollowRequest(request.user.id, request.params.id);
      return reply.status(200).send(res);
    },
  );

  // POST /api/v1/follows/:id/reject
  fastify.post<{ Params: IdParam }>(
    '/api/v1/follows/:id/reject',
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
        description: 'Declines an incoming pending follow request',
        tags: ['Follows'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: FollowDecisionResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const res = await service.rejectFollowRequest(request.user.id, request.params.id);
      return reply.status(200).send(res);
    },
  );
};
