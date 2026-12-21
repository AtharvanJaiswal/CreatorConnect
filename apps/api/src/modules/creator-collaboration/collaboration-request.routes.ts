import type { FastifyPluginAsync } from 'fastify';
import { Type } from '@sinclair/typebox';
import {
  CancelCollabRequestInputSchema,
  CollabInterestDecisionInputSchema,
  CollabInterestListResponseSchema,
  CollabInterestResponseSchema,
  CollabRequestListResponseSchema,
  CollabRequestResponseSchema,
  CollabSelectInterestResponseSchema,
  CollabVersionActionInputSchema,
  CreateCollabInterestInputSchema,
  CreateCollabRequestInputSchema,
  ListCollabInterestsQuerySchema,
  ListCollabRequestsQuerySchema,
  ListMyCollabRequestsQuerySchema,
  UpdateCollabRequestInputSchema,
  type CancelCollabRequestInput,
  type CollabInterestDecisionInput,
  type CollabVersionActionInput,
  type CreateCollabInterestInput,
  type CreateCollabRequestInput,
  type ListCollabInterestsQuery,
  type ListCollabRequestsQuery,
  type ListMyCollabRequestsQuery,
  type UpdateCollabRequestInput,
} from '@creatorconnect/contracts';
import {
  IdParamSchema,
  ProblemDetailsSchema,
  UuidSchema,
  type IdParam,
} from '@creatorconnect/validation';
import {
  collaborationRequestService,
  CollaborationRequestService,
} from './collaboration-request.service.js';
import { assertNoFinancialFields } from './collaboration-request.policy.js';

export interface CreatorCollaborationRoutesOptions {
  collabSvc?: CollaborationRequestService;
}

const InterestNestedParamsSchema = Type.Object({
  id: UuidSchema,
  interestId: UuidSchema,
});
type InterestNestedParams = { id: string; interestId: string };

const InterestOnlyParamsSchema = Type.Object({
  interestId: UuidSchema,
});
type InterestOnlyParams = { interestId: string };

export const creatorCollaborationRoutes: FastifyPluginAsync<
  CreatorCollaborationRoutesOptions
> = async (fastify, options) => {
  const service = options.collabSvc || collaborationRequestService;

  const extractIdempotencyKey = (headers: Record<string, unknown>): string | undefined => {
    const raw = headers['idempotency-key'];
    return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
  };

  // POST /api/v1/creator-collaboration-requests
  fastify.post<{ Body: CreateCollabRequestInput }>(
    '/api/v1/creator-collaboration-requests',
    {
      preValidation: async (request) => {
        assertNoFinancialFields(request.body);
      },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'collab-request-create',
          max: 20,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description:
          'Creates a non-paid creator collaboration request (DRAFT or immediate PUBLISH)',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        body: CreateCollabRequestInputSchema,
        response: {
          201: CollabRequestResponseSchema,
          200: CollabRequestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.createRequest(
        request.user.id,
        request.user.roles,
        request.body,
        extractIdempotencyKey(request.headers),
      );
      return reply.status(result.status).send(result.body);
    },
  );

  // GET /api/v1/creator-collaboration-requests
  fastify.get<{ Querystring: ListCollabRequestsQuery }>(
    '/api/v1/creator-collaboration-requests',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'collab-request-list',
          max: 120,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
        }),
      ],
      schema: {
        description: 'Discovers active published creator collaboration requests with keyset cursor',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        querystring: ListCollabRequestsQuerySchema,
        response: {
          200: CollabRequestListResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listDiscovery(request.user.id, request.query);
      return reply.status(200).send(result);
    },
  );

  // GET /api/v1/creator-collaboration-requests/mine
  fastify.get<{ Querystring: ListMyCollabRequestsQuery }>(
    '/api/v1/creator-collaboration-requests/mine',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists collaboration requests authored by the caller across statuses',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        querystring: ListMyCollabRequestsQuerySchema,
        response: {
          200: CollabRequestListResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listMine(request.user.id, request.query);
      return reply.status(200).send(result);
    },
  );

  // GET /api/v1/creator-collaboration-requests/:id
  fastify.get<{ Params: IdParam }>(
    '/api/v1/creator-collaboration-requests/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Gets public/author detail for a creator collaboration request',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: CollabRequestResponseSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.getById(request.params.id, request.user.id);
      return reply.status(200).send(result);
    },
  );

  // PATCH /api/v1/creator-collaboration-requests/:id
  fastify.patch<{ Params: IdParam; Body: UpdateCollabRequestInput }>(
    '/api/v1/creator-collaboration-requests/:id',
    {
      preValidation: async (request) => {
        assertNoFinancialFields(request.body);
      },
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates a creator collaboration request with optimistic CAS version check',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: UpdateCollabRequestInputSchema,
        response: {
          200: CollabRequestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.updateRequest(request.params.id, request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/publish
  fastify.post<{ Params: IdParam; Body: CollabVersionActionInput }>(
    '/api/v1/creator-collaboration-requests/:id/publish',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Publishes a DRAFT or PAUSED creator collaboration request',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: CollabVersionActionInputSchema,
        response: {
          200: CollabRequestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.publishRequest(
        request.params.id,
        request.user.id,
        request.body.version,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/pause
  fastify.post<{ Params: IdParam; Body: CollabVersionActionInput }>(
    '/api/v1/creator-collaboration-requests/:id/pause',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Pauses a PUBLISHED creator collaboration request',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: CollabVersionActionInputSchema,
        response: {
          200: CollabRequestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.pauseRequest(
        request.params.id,
        request.user.id,
        request.body.version,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/close
  fastify.post<{ Params: IdParam; Body: CollabVersionActionInput }>(
    '/api/v1/creator-collaboration-requests/:id/close',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Closes a creator collaboration request to new interests',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: CollabVersionActionInputSchema,
        response: {
          200: CollabRequestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.closeRequest(
        request.params.id,
        request.user.id,
        request.body.version,
      );
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/cancel
  fastify.post<{ Params: IdParam; Body: CancelCollabRequestInput }>(
    '/api/v1/creator-collaboration-requests/:id/cancel',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Cancels a creator collaboration request and notifies pending responders',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: CancelCollabRequestInputSchema,
        response: {
          200: CollabRequestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.cancelRequest(request.params.id, request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/interests
  fastify.post<{ Params: IdParam; Body: CreateCollabInterestInput }>(
    '/api/v1/creator-collaboration-requests/:id/interests',
    {
      preValidation: async (request) => {
        assertNoFinancialFields(request.body);
      },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'collab-interest-submit',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description: 'Submits a collaboration interest pitch for a specific role slot',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: CreateCollabInterestInputSchema,
        response: {
          201: CollabInterestResponseSchema,
          200: CollabInterestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
          410: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.submitInterest(
        request.params.id,
        request.user.id,
        request.user.roles,
        request.body,
        extractIdempotencyKey(request.headers),
      );
      return reply.status(result.status).send(result.body);
    },
  );

  // GET /api/v1/creator-collaboration-requests/:id/interests
  fastify.get<{ Params: IdParam; Querystring: ListCollabInterestsQuery }>(
    '/api/v1/creator-collaboration-requests/:id/interests',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists incoming interests on a collaboration request (author only)',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        querystring: ListCollabInterestsQuerySchema,
        response: {
          200: CollabInterestListResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listInterestsForRequest(
        request.params.id,
        request.user.id,
        request.query,
      );
      return reply.status(200).send(result);
    },
  );

  // GET /api/v1/creator-collaboration-interests/mine
  fastify.get<{ Querystring: ListCollabInterestsQuery }>(
    '/api/v1/creator-collaboration-interests/mine',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists collaboration interests submitted by the authenticated responder',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        querystring: ListCollabInterestsQuerySchema,
        response: {
          200: CollabInterestListResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listMyInterests(request.user.id, request.query);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/interests/:interestId/shortlist
  fastify.post<{ Params: InterestNestedParams; Body: CollabInterestDecisionInput }>(
    '/api/v1/creator-collaboration-requests/:id/interests/:interestId/shortlist',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Shortlists a collaboration interest (author only)',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: InterestNestedParamsSchema,
        body: CollabInterestDecisionInputSchema,
        response: {
          200: CollabInterestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.shortlistInterest(
        request.params.id,
        request.params.interestId,
        request.user.id,
        request.body || {},
      );
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/interests/:interestId/select
  fastify.post<{ Params: InterestNestedParams; Body: CollabInterestDecisionInput }>(
    '/api/v1/creator-collaboration-requests/:id/interests/:interestId/select',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'collab-interest-select',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description:
          'Atomically selects a collaborator with row-level capacity lock and opens ACCEPTED direct chat',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: InterestNestedParamsSchema,
        body: CollabInterestDecisionInputSchema,
        response: {
          200: CollabSelectInterestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
          410: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.selectInterest(
        request.params.id,
        request.params.interestId,
        request.user.id,
        request.body || {},
      );
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-requests/:id/interests/:interestId/decline
  fastify.post<{ Params: InterestNestedParams; Body: CollabInterestDecisionInput }>(
    '/api/v1/creator-collaboration-requests/:id/interests/:interestId/decline',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Declines a collaboration interest (author only)',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: InterestNestedParamsSchema,
        body: CollabInterestDecisionInputSchema,
        response: {
          200: CollabInterestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.declineInterest(
        request.params.id,
        request.params.interestId,
        request.user.id,
        request.body || {},
      );
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/creator-collaboration-interests/:interestId/withdraw
  fastify.post<{ Params: InterestOnlyParams }>(
    '/api/v1/creator-collaboration-interests/:interestId/withdraw',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Withdraws responder interest before final selection',
        tags: ['Creator Collaboration'],
        security: [{ bearerAuth: [] }],
        params: InterestOnlyParamsSchema,
        response: {
          200: CollabInterestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.withdrawInterest(request.params.interestId, request.user.id);
      return reply.status(200).send(result);
    },
  );
};
