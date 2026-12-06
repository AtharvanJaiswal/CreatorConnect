import type { FastifyPluginAsync } from 'fastify';
import {
  RequestUploadUrlInputSchema,
  RequestUploadUrlResponseSchema,
  ConfirmUploadInputSchema,
  InitiateMediaUploadInputSchema,
  InitiateMediaUploadResponseSchema,
  CompleteMediaUploadInputSchema,
  MediaUploadParamsSchema,
  MediaIdParamsSchema,
  MediaAssetResponseSchema,
  DeleteMediaResponseSchema,
  type RequestUploadUrlInput,
  type ConfirmUploadInput,
  type InitiateMediaUploadInput,
  type CompleteMediaUploadInput,
  type MediaUploadParams,
  type MediaIdParams,
} from '@creatorconnect/contracts';
import { ProblemDetailsSchema } from '@creatorconnect/validation';
import { mediaService, MediaService } from './media.service.js';

export interface MediaRoutesOptions {
  mediaSvc?: MediaService;
}

export const mediaRoutes: FastifyPluginAsync<MediaRoutesOptions> = async (fastify, options) => {
  const service = options.mediaSvc || mediaService;

  // ==============================================================================
  // Canonical S3 Media Upload Lifecycle Routes (Phases 6-8)
  // ==============================================================================

  // POST /api/v1/media/uploads/initiate
  fastify.post<{ Body: InitiateMediaUploadInput }>(
    '/api/v1/media/uploads/initiate',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'media-uploads-initiate',
          max: 20,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description:
          'Initiates a purpose-bound media upload and returns a short-lived presigned S3 PUT URL',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        body: InitiateMediaUploadInputSchema,
        response: {
          200: InitiateMediaUploadResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          429: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.initiateUpload(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/media/uploads/:uploadId/complete
  fastify.post<{ Params: MediaUploadParams; Body: CompleteMediaUploadInput | undefined }>(
    '/api/v1/media/uploads/:uploadId/complete',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'media-uploads-complete',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
        }),
      ],
      schema: {
        description:
          'Idempotently verifies S3 HeadObject byte size/type/checksum and enqueues scanning & processing',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        params: MediaUploadParamsSchema,
        body: CompleteMediaUploadInputSchema,
        response: {
          200: MediaAssetResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          410: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.completeUpload(
        request.user.id,
        request.params.uploadId,
        request.body || {},
      );
      return reply.status(200).send(result);
    },
  );

  // GET /api/v1/media/:mediaId
  fastify.get<{ Params: MediaIdParams }>(
    '/api/v1/media/:mediaId',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Retrieves authorized media metadata and short-lived presigned GET URLs',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        params: MediaIdParamsSchema,
        response: {
          200: MediaAssetResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isAdmin = request.user.roles.includes('ADMIN');
      const result = await service.getAsset(request.user.id, request.params.mediaId, isAdmin);
      return reply.status(200).send(result);
    },
  );

  // DELETE /api/v1/media/:mediaId
  fastify.delete<{ Params: MediaIdParams }>(
    '/api/v1/media/:mediaId',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'media-delete',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
        }),
      ],
      schema: {
        description:
          'Idempotently deletes an owned media asset when not locked by legal hold or active attachments',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        params: MediaIdParamsSchema,
        response: {
          200: DeleteMediaResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isAdmin = request.user.roles.includes('ADMIN');
      const result = await service.deleteAsset(request.user.id, request.params.mediaId, isAdmin);
      return reply.status(200).send(result);
    },
  );

  // ==============================================================================
  // Backward-Compatible Aliases (/upload-url & /upload-confirm)
  // ==============================================================================

  // POST /api/v1/media/upload-url
  fastify.post<{ Body: RequestUploadUrlInput }>(
    '/api/v1/media/upload-url',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'upload-url',
          max: 20,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description: 'Generates a presigned S3/R2 PUT URL for uploading a media binary',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        body: RequestUploadUrlInputSchema,
        response: {
          200: RequestUploadUrlResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.requestUploadUrl(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/media/upload-confirm
  fastify.post<{ Body: ConfirmUploadInput }>(
    '/api/v1/media/upload-confirm',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Confirms upload completion, validates size, and enqueues processing',
        tags: ['Media'],
        security: [{ bearerAuth: [] }],
        body: ConfirmUploadInputSchema,
        response: {
          200: MediaAssetResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          410: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.confirmUpload(request.user.id, request.body);
      return reply.status(200).send(result);
    },
  );
};
