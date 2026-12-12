import type { FastifyPluginAsync } from 'fastify';
import {
  AdminVerificationDecisionInputSchema,
  AdminVerificationDecisionResponseSchema,
  AdminVerificationQueueQuerySchema,
  AdminVerificationQueueResponseSchema,
  type AdminVerificationDecisionInput,
  type AdminVerificationQueueQuery,
} from '@creatorconnect/contracts';
import { IdParamSchema, type IdParam, ProblemDetailsSchema } from '@creatorconnect/validation';
import {
  socialVerificationService,
  SocialVerificationService,
} from './social-verification.service.js';

export interface AdminVerificationRoutesOptions {
  socialVerificationSvc?: SocialVerificationService;
}

export const adminVerificationRoutes: FastifyPluginAsync<AdminVerificationRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.socialVerificationSvc || socialVerificationService;

  // GET /api/v1/admin/verifications (ADM-17 Queue)
  fastify.get<{ Querystring: AdminVerificationQueueQuery }>(
    '/api/v1/admin/verifications',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.read')],
      schema: {
        description: 'Lists creator YouTube and Instagram verification requests for ADM-17 queue',
        tags: ['Admin Verifications'],
        security: [{ bearerAuth: [] }],
        querystring: AdminVerificationQueueQuerySchema,
        response: {
          200: AdminVerificationQueueResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listAdminVerifications(request.query);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/admin/verifications/:id/decision (ADM-18 Approve/Reject)
  fastify.post<{ Params: IdParam; Body: AdminVerificationDecisionInput }>(
    '/api/v1/admin/verifications/:id/decision',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description:
          'Approves or rejects a creator social verification submission with audit log & cooldown',
        tags: ['Admin Verifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: AdminVerificationDecisionInputSchema,
        response: {
          200: AdminVerificationDecisionResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.decideAdminVerification(
        request.params.id,
        request.user.id,
        request.body,
        request.ip,
      );
      return reply.status(200).send(result);
    },
  );
};
