import type { FastifyPluginAsync } from 'fastify';
import {
  BioChallengeResponseSchema,
  CompleteSocialOAuthInputSchema,
  CompleteSocialVerificationResultSchema,
  CreateBioChallengeInputSchema,
  InitiateSocialOAuthInputSchema,
  InitiateSocialOAuthResponseSchema,
  SocialVerificationListResponseSchema,
  VerifyBioChallengeInputSchema,
  type CompleteSocialOAuthInput,
  type CreateBioChallengeInput,
  type InitiateSocialOAuthInput,
  type VerifyBioChallengeInput,
} from '@creatorconnect/contracts';
import { IdParamSchema, type IdParam, ProblemDetailsSchema } from '@creatorconnect/validation';
import { Type } from '@sinclair/typebox';
import {
  socialVerificationService,
  SocialVerificationService,
} from './social-verification.service.js';

export interface SocialVerificationRoutesOptions {
  socialVerificationSvc?: SocialVerificationService;
}

export const socialVerificationRoutes: FastifyPluginAsync<SocialVerificationRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.socialVerificationSvc || socialVerificationService;

  // GET /api/v1/social-verifications
  fastify.get(
    '/api/v1/social-verifications',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists linked YouTube/Instagram accounts and verification requests for caller',
        tags: ['Social Verifications'],
        security: [{ bearerAuth: [] }],
        response: {
          200: SocialVerificationListResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listUserVerifications(request.user.id);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/social-verifications/oauth/initiate
  fastify.post<{ Body: InitiateSocialOAuthInput }>(
    '/api/v1/social-verifications/oauth/initiate',
    {
      config: { rateLimit: { max: 12, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'social-oauth-initiate',
          max: 12,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description: 'Generates state-bound YouTube or Instagram OAuth 2.0 authorization URL',
        tags: ['Social Verifications'],
        security: [{ bearerAuth: [] }],
        body: InitiateSocialOAuthInputSchema,
        response: {
          200: InitiateSocialOAuthResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          429: ProblemDetailsSchema,
          503: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.initiateOAuth(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/social-verifications/oauth/callback
  fastify.post<{ Body: CompleteSocialOAuthInput }>(
    '/api/v1/social-verifications/oauth/callback',
    {
      config: { rateLimit: { max: 12, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'social-oauth-callback',
          max: 12,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description: 'Exchanges OAuth authorization code and verifies social account metrics',
        tags: ['Social Verifications'],
        security: [{ bearerAuth: [] }],
        body: CompleteSocialOAuthInputSchema,
        response: {
          200: CompleteSocialVerificationResultSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
          429: ProblemDetailsSchema,
          502: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.completeOAuth(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // GET /api/v1/social-verifications/oauth/callback (Browser OAuth redirect landing helper)
  fastify.get<{
    Querystring: { platform?: string; code?: string; state?: string; error?: string };
  }>(
    '/api/v1/social-verifications/oauth/callback',
    {
      schema: {
        description: 'OAuth redirect landing endpoint returning authorization code & state payload',
        tags: ['Social Verifications'],
        querystring: Type.Object({
          platform: Type.Optional(Type.String()),
          code: Type.Optional(Type.String()),
          state: Type.Optional(Type.String()),
          error: Type.Optional(Type.String()),
        }),
      },
    },
    async (request, reply) => {
      return reply.status(200).send({
        platform: request.query.platform ?? null,
        code: request.query.code ?? null,
        state: request.query.state ?? null,
        error: request.query.error ?? null,
      });
    },
  );

  // POST /api/v1/social-verifications/challenge
  fastify.post<{ Body: CreateBioChallengeInput }>(
    '/api/v1/social-verifications/challenge',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'social-bio-challenge',
          max: 10,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description:
          'Issues a 24h #CC-XXXXXX Code-in-Bio verification challenge for YouTube/Instagram',
        tags: ['Social Verifications'],
        security: [{ bearerAuth: [] }],
        body: CreateBioChallengeInputSchema,
        response: {
          200: BioChallengeResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
          429: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.createBioChallenge(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/social-verifications/verify-bio
  fastify.post<{ Body: VerifyBioChallengeInput }>(
    '/api/v1/social-verifications/verify-bio',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'social-bio-verify',
          max: 10,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description: 'Verifies Code-in-Bio challenge via live API check or Admin queue submission',
        tags: ['Social Verifications'],
        security: [{ bearerAuth: [] }],
        body: VerifyBioChallengeInputSchema,
        response: {
          200: CompleteSocialVerificationResultSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
          429: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.verifyBioChallenge(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // DELETE /api/v1/social-verifications/:id
  fastify.delete<{ Params: IdParam }>(
    '/api/v1/social-verifications/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Disconnects a linked YouTube or Instagram social account',
        tags: ['Social Verifications'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: Type.Object({
            disconnected: Type.Boolean(),
            isCreatorVerified: Type.Boolean(),
          }),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const res = await service.disconnectAccount(request.user.id, request.params.id);
      return reply.status(200).send({
        disconnected: true,
        isCreatorVerified: res.isCreatorVerified,
      });
    },
  );
};
