import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import { Type } from '@sinclair/typebox';
import { hasAnyAdminPermission, isSuperAdminIdentity } from '@creatorconnect/auth';
import { ProblemDetailsSchema, UuidSchema } from '@creatorconnect/validation';
import {
  AdminCommunityListQuerySchema,
  CancelCommunityEventInputSchema,
  CommentApplaudResponseSchema,
  CompleteMediaUploadInputSchema,
  CommunityCommentItemSchema,
  CommunityCommentListResponseSchema,
  CommunityEventItemSchema,
  CommunityEventListResponseSchema,
  CommunityItemSchema,
  CommunityListQuerySchema,
  CommunityListResponseSchema,
  CommunityMemberListQuerySchema,
  CommunityMemberListResponseSchema,
  CommunityPostItemSchema,
  CommunityPostListResponseSchema,
  CreateCommunityCommentInputSchema,
  CreateCommunityEventInputSchema,
  CreateCommunityInputSchema,
  CreateCommunityPostInputSchema,
  EventRsvpResponseSchema,
  FollowHubInputSchema,
  HubFollowResponseSchema,
  InitiateCommunityMediaUploadInputSchema,
  InitiateMediaUploadResponseSchema,
  JoinCommunityInputSchema,
  JoinCommunityResponseSchema,
  LeaveCommunityResponseSchema,
  MediaAssetResponseSchema,
  MediaIdParamsSchema,
  ModerateCommunityPostInputSchema,
  ModerateMembershipDecisionInputSchema,
  PinCommunityPostInputSchema,
  RsvpEventInputSchema,
  UpdateCommunityCommentInputSchema,
  UpdateCommunityEventInputSchema,
  UpdateCommunityInputSchema,
  UpdateCommunityPostInputSchema,
  UserFollowedHubsResponseSchema,
  ViewerMembershipResponseSchema,
  type AdminCommunityListQuery,
  type AdminPermission,
  type CancelCommunityEventInput,
  type CommunityListQuery,
  type CommunityMemberListQuery,
  type CompleteMediaUploadInput,
  type CreateCommunityCommentInput,
  type CreateCommunityEventInput,
  type CreateCommunityInput,
  type CreateCommunityPostInput,
  type FollowHubInput,
  type InitiateCommunityMediaUploadInput,
  type JoinCommunityInput,
  type MediaIdParams,
  type ModerateCommunityPostInput,
  type ModerateMembershipDecisionInput,
  type PinCommunityPostInput,
  type RsvpEventInput,
  type UpdateCommunityCommentInput,
  type UpdateCommunityEventInput,
  type UpdateCommunityInput,
  type UpdateCommunityPostInput,
} from '@creatorconnect/contracts';
import {
  communityService,
  CommunityService,
  type CommunityViewerContext,
} from './community.service.js';
import { mediaService } from '../media/media.service.js';

const COMMUNITY_READ_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  'users.read',
  'settings.read',
  'reports.review',
  'reports.resolve',
  'reviews.moderate',
  'projects.moderate',
];

const COMMUNITY_MANAGE_PERMISSIONS: readonly AdminPermission[] = [
  'settings.manage',
  'projects.moderate',
  'reports.resolve',
];

const COMMUNITY_MODERATE_PERMISSIONS: readonly AdminPermission[] = [
  'reports.resolve',
  'reviews.moderate',
  'projects.moderate',
];

const COMMUNITY_MEMBER_DECIDE_PERMISSIONS: readonly AdminPermission[] = [
  'users.update',
  'reports.resolve',
  'projects.moderate',
];

export interface CommunityRoutesOptions {
  communitySvc?: CommunityService;
}

const IdParamsSchema = Type.Object({
  id: UuidSchema,
});
type IdParams = { id: string };

const IdOrSlugParamsSchema = Type.Object({
  idOrSlug: Type.String({ minLength: 2, maxLength: 120 }),
});
type IdOrSlugParams = { idOrSlug: string };

const CommunityMembershipTargetParamsSchema = Type.Object({
  idOrSlug: Type.String({ minLength: 2, maxLength: 120 }),
  userId: UuidSchema,
});
type CommunityMembershipTargetParams = { idOrSlug: string; userId: string };

const CommunityPostPinParamsSchema = Type.Object({
  id: UuidSchema,
  postId: UuidSchema,
});
type CommunityPostPinParams = { id: string; postId: string };

const PostQuerySchema = Type.Object({
  city: Type.Optional(Type.String()),
  communityId: Type.Optional(UuidSchema),
  type: Type.Optional(
    Type.Union([
      Type.Literal('ANNOUNCEMENT'),
      Type.Literal('OPPORTUNITY'),
      Type.Literal('DISCUSSION'),
      Type.Literal('EVENT'),
      Type.Literal('QUESTION'),
    ]),
  ),
  cursor: Type.Optional(Type.String({ maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  includeTotal: Type.Optional(Type.Boolean()),
});
type PostQuery = {
  city?: string;
  communityId?: string;
  type?: any;
  cursor?: string;
  limit?: number;
  includeTotal?: boolean;
};

const EventQuerySchema = Type.Object({
  city: Type.Optional(Type.String()),
  communityId: Type.Optional(UuidSchema),
  cursor: Type.Optional(Type.String({ maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  includeTotal: Type.Optional(Type.Boolean()),
});
type EventQuery = {
  city?: string;
  communityId?: string;
  cursor?: string;
  limit?: number;
  includeTotal?: boolean;
};

const CommentQuerySchema = Type.Object({
  parentCommentId: Type.Optional(UuidSchema),
  cursor: Type.Optional(Type.String({ maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
  includeTotal: Type.Optional(Type.Boolean()),
});
type CommentQuery = {
  parentCommentId?: string;
  cursor?: string;
  limit?: number;
  includeTotal?: boolean;
};

function buildViewerContext(request: FastifyRequest): CommunityViewerContext {
  const user = request.user;
  if (!user) return {};
  return {
    userId: user.id,
    isPlatformAdmin:
      isSuperAdminIdentity(user) || hasAnyAdminPermission(user, COMMUNITY_MANAGE_PERMISSIONS),
    isPlatformModerator: hasAnyAdminPermission(user, COMMUNITY_MODERATE_PERMISSIONS),
  };
}

export const communityRoutes: FastifyPluginAsync<CommunityRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.communitySvc || communityService;

  const optionalAuthenticate = async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        await fastify.authenticate(request, reply);
      } catch {
        // Ignored on optional public discovery/read routes
      }
    }
  };

  // ==============================================================================
  // Managed Communities Discovery & Membership (Module J)
  // ==============================================================================

  // GET /api/v1/communities
  fastify.get<{ Querystring: CommunityListQuery }>(
    '/api/v1/communities',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Lists discoverable/joined managed communities with cursor pagination',
        tags: ['Communities'],
        querystring: CommunityListQuerySchema,
        response: {
          200: CommunityListResponseSchema,
          400: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listCommunities(request.query, buildViewerContext(request));
      return reply.code(200).send(result);
    },
  );

  // ==============================================================================
  // Community Media (Images-Only S3 Presigned Upload + Confirm + Status)
  // ==============================================================================

  // POST /api/v1/communities/media/upload-url
  fastify.post<{ Body: InitiateCommunityMediaUploadInput }>(
    '/api/v1/communities/media/upload-url',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'community-media-upload-url',
          max: 20,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description:
          'Initiates an image-only community media upload (JPEG/PNG/WebP, max 10 MiB) into private S3 quarantine',
        tags: ['Communities', 'Media'],
        security: [{ bearerAuth: [] }],
        body: InitiateCommunityMediaUploadInputSchema,
        response: {
          200: InitiateMediaUploadResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          429: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await mediaService.initiateUpload(request.user.id, {
        ...request.body,
        mediaType: 'IMAGE',
        purpose: 'COMMUNITY_MEDIA',
      });
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/communities/media/:mediaId/confirm
  fastify.post<{ Params: MediaIdParams; Body: CompleteMediaUploadInput | undefined }>(
    '/api/v1/communities/media/:mediaId/confirm',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'community-media-confirm',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
        }),
      ],
      schema: {
        description:
          'Verifies uploaded community image (HeadObject + magic bytes) and queues ClamAV scan, EXIF strip & WebP compression',
        tags: ['Communities', 'Media'],
        security: [{ bearerAuth: [] }],
        params: MediaIdParamsSchema,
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
      const result = await mediaService.completeUpload(
        request.user.id,
        request.params.mediaId,
        request.body || {},
      );
      return reply.code(200).send(result);
    },
  );

  // GET /api/v1/communities/media/:mediaId
  fastify.get<{ Params: MediaIdParams }>(
    '/api/v1/communities/media/:mediaId',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description:
          'Retrieves community media processing status and short-lived presigned read URLs',
        tags: ['Communities', 'Media'],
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
      const result = await mediaService.getAsset(request.user.id, request.params.mediaId, isAdmin);
      return reply.code(200).send(result);
    },
  );

  // GET /api/v1/communities/:idOrSlug
  fastify.get<{ Params: IdOrSlugParams }>(
    '/api/v1/communities/:idOrSlug',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Retrieves a managed community by UUID or slug',
        tags: ['Communities'],
        params: IdOrSlugParamsSchema,
        response: {
          200: CommunityItemSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.getCommunityByIdOrSlug(
        request.params.idOrSlug,
        buildViewerContext(request),
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/communities/:idOrSlug/join
  fastify.post<{ Params: IdOrSlugParams; Body?: JoinCommunityInput }>(
    '/api/v1/communities/:idOrSlug/join',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-join', max: 15, windowSeconds: 60 }),
      ],
      preValidation: (request, _reply, done) => {
        if (request.body === undefined || request.body === null) {
          request.body = {};
        }
        done();
      },
      schema: {
        description: 'Idempotently joins an OPEN community or requests APPROVAL_REQUIRED access',
        tags: ['Communities'],
        security: [{ bearerAuth: [] }],
        params: IdOrSlugParamsSchema,
        body: JoinCommunityInputSchema,
        response: {
          200: JoinCommunityResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.joinCommunity(
        request.params.idOrSlug,
        request.user.id,
        request.body?.note,
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/communities/:idOrSlug/leave
  fastify.post<{ Params: IdOrSlugParams }>(
    '/api/v1/communities/:idOrSlug/leave',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-leave', max: 15, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Idempotently leaves a managed community',
        tags: ['Communities'],
        security: [{ bearerAuth: [] }],
        params: IdOrSlugParamsSchema,
        response: {
          200: LeaveCommunityResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.leaveCommunity(request.params.idOrSlug, request.user.id);
      return reply.code(200).send(result);
    },
  );

  // GET /api/v1/communities/:idOrSlug/membership
  fastify.get<{ Params: IdOrSlugParams }>(
    '/api/v1/communities/:idOrSlug/membership',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Returns caller membership record and status for a community',
        tags: ['Communities'],
        security: [{ bearerAuth: [] }],
        params: IdOrSlugParamsSchema,
        response: {
          200: ViewerMembershipResponseSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.getViewerMembership(request.params.idOrSlug, request.user.id);
      return reply.code(200).send(result);
    },
  );

  // GET /api/v1/communities/:idOrSlug/members
  fastify.get<{ Params: IdOrSlugParams; Querystring: CommunityMemberListQuery }>(
    '/api/v1/communities/:idOrSlug/members',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Lists community members with cursor pagination and access checks',
        tags: ['Communities'],
        params: IdOrSlugParamsSchema,
        querystring: CommunityMemberListQuerySchema,
        response: {
          200: CommunityMemberListResponseSchema,
          400: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listCommunityMembers(
        request.params.idOrSlug,
        request.query,
        buildViewerContext(request),
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/communities/:idOrSlug/memberships/:userId/decision
  fastify.post<{
    Params: CommunityMembershipTargetParams;
    Body: ModerateMembershipDecisionInput;
  }>(
    '/api/v1/communities/:idOrSlug/memberships/:userId/decision',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Approves, rejects, bans, unbans, or updates role for a community membership',
        tags: ['Communities'],
        security: [{ bearerAuth: [] }],
        params: CommunityMembershipTargetParamsSchema,
        body: ModerateMembershipDecisionInputSchema,
        response: {
          200: JoinCommunityResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isPlatformAdmin =
        isSuperAdminIdentity(request.user) ||
        hasAnyAdminPermission(request.user, COMMUNITY_MEMBER_DECIDE_PERMISSIONS);

      const result = await service.decideMembership({
        communityIdOrSlug: request.params.idOrSlug,
        targetUserId: request.params.userId,
        actorId: request.user.id,
        input: request.body,
        isPlatformAdmin,
      });
      return reply.code(200).send(result);
    },
  );

  // ==============================================================================
  // Community-Scoped & Legacy Feeds & Posts
  // ==============================================================================

  // GET /api/v1/communities/:idOrSlug/posts
  fastify.get<{ Params: IdOrSlugParams; Querystring: PostQuery }>(
    '/api/v1/communities/:idOrSlug/posts',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Lists feed posts within a managed community using keyset pagination',
        tags: ['Communities', 'Community'],
        params: IdOrSlugParamsSchema,
        querystring: PostQuerySchema,
        response: {
          200: CommunityPostListResponseSchema,
          400: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listCommunityPosts(
        request.params.idOrSlug,
        request.query,
        buildViewerContext(request),
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/communities/:idOrSlug/posts
  fastify.post<{ Params: IdOrSlugParams; Body: CreateCommunityPostInput }>(
    '/api/v1/communities/:idOrSlug/posts',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-create-post', max: 20, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Publishes a post into a managed community for active members',
        tags: ['Communities', 'Community'],
        security: [{ bearerAuth: [] }],
        params: IdOrSlugParamsSchema,
        body: CreateCommunityPostInputSchema,
        response: {
          201: CommunityPostItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const community = await service.getCommunityByIdOrSlug(
        request.params.idOrSlug,
        buildViewerContext(request),
      );
      const created = await service.createPost(
        request.user.id,
        { ...request.body, communityId: community.id },
        buildViewerContext(request),
      );
      return reply.code(201).send(created);
    },
  );

  // GET /api/v1/community/posts
  fastify.get<{ Querystring: PostQuery }>(
    '/api/v1/community/posts',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description:
          'Lists community feed posts with optional city, communityId, type, and cursor filters',
        tags: ['Community'],
        querystring: PostQuerySchema,
        response: {
          200: CommunityPostListResponseSchema,
          400: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const viewer = buildViewerContext(request);
      const result = await service.listPosts(
        {
          ...request.query,
          currentUserId: viewer.userId,
        },
        viewer,
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/community/posts
  fastify.post<{ Body: CreateCommunityPostInput }>(
    '/api/v1/community/posts',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-create-post', max: 20, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Creates a new post in a managed community or city hub feed',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        body: CreateCommunityPostInputSchema,
        response: {
          201: CommunityPostItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const created = await service.createPost(
        request.user.id,
        request.body,
        buildViewerContext(request),
      );
      return reply.code(201).send(created);
    },
  );

  // GET /api/v1/community/posts/:id
  fastify.get<{ Params: IdParams }>(
    '/api/v1/community/posts/:id',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Retrieves a single community post by ID',
        tags: ['Community'],
        params: IdParamsSchema,
        response: {
          200: CommunityPostItemSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const currentUserId = request.user?.id;
      const isModerator = request.user
        ? hasAnyAdminPermission(request.user, COMMUNITY_READ_ADMIN_PERMISSIONS)
        : false;
      const post = await service.getPostById(request.params.id, currentUserId, [], isModerator);
      return reply.code(200).send(post);
    },
  );

  // PATCH /api/v1/community/posts/:id
  fastify.patch<{ Params: IdParams; Body: UpdateCommunityPostInput }>(
    '/api/v1/community/posts/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates own active community post',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: UpdateCommunityPostInputSchema,
        response: {
          200: CommunityPostItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isModerator = hasAnyAdminPermission(request.user, COMMUNITY_MODERATE_PERMISSIONS);
      const updated = await service.updatePost(
        request.params.id,
        request.user.id,
        request.body,
        isModerator,
      );
      return reply.code(200).send(updated);
    },
  );

  // DELETE /api/v1/community/posts/:id
  fastify.delete<{ Params: IdParams }>(
    '/api/v1/community/posts/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Soft-deletes own community post with audit trail',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        response: {
          200: Type.Object({
            id: UuidSchema,
            status: Type.String(),
            deletedAt: Type.String(),
          }),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isModerator = hasAnyAdminPermission(request.user, COMMUNITY_MODERATE_PERMISSIONS);
      const deleted = await service.deletePost(request.params.id, request.user.id, isModerator);
      return reply.code(200).send(deleted);
    },
  );

  // POST /api/v1/community/posts/:id/applaud
  fastify.post<{ Params: IdParams }>(
    '/api/v1/community/posts/:id/applaud',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-applaud-post', max: 30, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Applauds or un-applauds a community post idempotently',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        response: {
          200: Type.Object({
            postId: UuidSchema,
            applauded: Type.Boolean(),
            applaudsCount: Type.Integer(),
          }),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isAdmin = isSuperAdminIdentity(request.user);
      const result = await service.applaudPost(request.params.id, request.user.id, isAdmin);
      return reply.code(200).send(result);
    },
  );

  // ==============================================================================
  // Comments, Threaded Replies & Comment Reactions
  // ==============================================================================

  // GET /api/v1/community/posts/:id/comments
  fastify.get<{ Params: IdParams; Querystring: CommentQuery }>(
    '/api/v1/community/posts/:id/comments',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Lists comments and threaded replies for a community post',
        tags: ['Community'],
        params: IdParamsSchema,
        querystring: CommentQuerySchema,
        response: {
          200: CommunityCommentListResponseSchema,
          400: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listComments(
        request.params.id,
        request.query,
        buildViewerContext(request),
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/community/posts/:id/comments
  fastify.post<{ Params: IdParams; Body: CreateCommunityCommentInput }>(
    '/api/v1/community/posts/:id/comments',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-create-comment', max: 40, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Posts a comment or reply to an existing community post',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: CreateCommunityCommentInputSchema,
        response: {
          201: CommunityCommentItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const comment = await service.createComment(
        request.params.id,
        request.user.id,
        request.body.content,
        request.body.parentCommentId,
        isSuperAdminIdentity(request.user),
      );
      return reply.code(201).send(comment);
    },
  );

  // PATCH /api/v1/community/comments/:id
  fastify.patch<{ Params: IdParams; Body: UpdateCommunityCommentInput }>(
    '/api/v1/community/comments/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates own active community comment',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: UpdateCommunityCommentInputSchema,
        response: {
          200: CommunityCommentItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isMod = hasAnyAdminPermission(request.user, COMMUNITY_MODERATE_PERMISSIONS);
      const updated = await service.updateComment(
        request.params.id,
        request.user.id,
        request.body,
        isMod,
      );
      return reply.code(200).send(updated);
    },
  );

  // DELETE /api/v1/community/comments/:id
  fastify.delete<{ Params: IdParams }>(
    '/api/v1/community/comments/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Soft-deletes a community comment while preserving reply thread continuity',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        response: {
          200: Type.Object({
            id: UuidSchema,
            status: Type.String(),
            deletedAt: Type.String(),
          }),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isMod = hasAnyAdminPermission(request.user, COMMUNITY_MODERATE_PERMISSIONS);
      const deleted = await service.deleteComment(request.params.id, request.user.id, isMod);
      return reply.code(200).send(deleted);
    },
  );

  // POST /api/v1/community/comments/:id/applaud
  fastify.post<{ Params: IdParams }>(
    '/api/v1/community/comments/:id/applaud',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-applaud-comment', max: 30, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Applauds or un-applauds a community comment idempotently',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        response: {
          200: CommentApplaudResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.applaudComment(
        request.params.id,
        request.user.id,
        isSuperAdminIdentity(request.user),
      );
      return reply.code(200).send(result);
    },
  );

  // ==============================================================================
  // Events & Atomic RSVPs
  // ==============================================================================

  // GET /api/v1/communities/:idOrSlug/events
  fastify.get<{ Params: IdOrSlugParams; Querystring: EventQuery }>(
    '/api/v1/communities/:idOrSlug/events',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Lists events within a managed community',
        tags: ['Communities', 'Community'],
        params: IdOrSlugParamsSchema,
        querystring: EventQuerySchema,
        response: {
          200: CommunityEventListResponseSchema,
          400: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listCommunityEvents(
        request.params.idOrSlug,
        request.query,
        buildViewerContext(request),
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/communities/:idOrSlug/events
  fastify.post<{ Params: IdOrSlugParams; Body: CreateCommunityEventInput }>(
    '/api/v1/communities/:idOrSlug/events',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-create-event', max: 10, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Creates an event inside a managed community',
        tags: ['Communities', 'Community'],
        security: [{ bearerAuth: [] }],
        params: IdOrSlugParamsSchema,
        body: CreateCommunityEventInputSchema,
        response: {
          201: CommunityEventItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const community = await service.getCommunityByIdOrSlug(
        request.params.idOrSlug,
        buildViewerContext(request),
      );
      const event = await service.createEvent(
        request.user.id,
        { ...request.body, communityId: community.id },
        buildViewerContext(request),
      );
      return reply.code(201).send(event);
    },
  );

  // GET /api/v1/community/events
  fastify.get<{ Querystring: EventQuery }>(
    '/api/v1/community/events',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Lists upcoming community events by communityId or city',
        tags: ['Community'],
        querystring: EventQuerySchema,
        response: {
          200: CommunityEventListResponseSchema,
          400: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const viewer = buildViewerContext(request);
      const result = await service.listEvents(
        {
          ...request.query,
          currentUserId: viewer.userId,
        },
        viewer,
      );
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/community/events
  fastify.post<{ Body: CreateCommunityEventInput }>(
    '/api/v1/community/events',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-create-event', max: 10, windowSeconds: 60 }),
      ],
      schema: {
        description: 'Creates a new community event or meetup',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        body: CreateCommunityEventInputSchema,
        response: {
          201: CommunityEventItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const event = await service.createEvent(
        request.user.id,
        request.body,
        buildViewerContext(request),
      );
      return reply.code(201).send(event);
    },
  );

  // GET /api/v1/community/events/:id
  fastify.get<{ Params: IdParams }>(
    '/api/v1/community/events/:id',
    {
      preHandler: [optionalAuthenticate],
      schema: {
        description: 'Retrieves details for a single community event',
        tags: ['Community'],
        params: IdParamsSchema,
        response: {
          200: CommunityEventItemSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const viewer = buildViewerContext(request);
      const event = await service.getEventById(
        request.params.id,
        viewer.userId,
        Boolean(viewer.isPlatformAdmin || viewer.isPlatformModerator),
      );
      return reply.code(200).send(event);
    },
  );

  // PATCH /api/v1/community/events/:id
  fastify.patch<{ Params: IdParams; Body: UpdateCommunityEventInput }>(
    '/api/v1/community/events/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Updates a community event (organizer or community moderator/admin)',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: UpdateCommunityEventInputSchema,
        response: {
          200: CommunityEventItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isMod = hasAnyAdminPermission(request.user, COMMUNITY_MODERATE_PERMISSIONS);
      const updated = await service.updateEvent(
        request.params.id,
        request.user.id,
        request.body,
        isMod,
      );
      return reply.code(200).send(updated);
    },
  );

  // POST /api/v1/community/events/:id/cancel
  fastify.post<{ Params: IdParams; Body: CancelCommunityEventInput }>(
    '/api/v1/community/events/:id/cancel',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Cancels a community event with audit log',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: CancelCommunityEventInputSchema,
        response: {
          200: CommunityEventItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isMod = hasAnyAdminPermission(request.user, COMMUNITY_MODERATE_PERMISSIONS);
      const cancelled = await service.cancelEvent(
        request.params.id,
        request.user.id,
        request.body.reason,
        isMod,
      );
      return reply.code(200).send(cancelled);
    },
  );

  // POST /api/v1/community/events/:id/rsvp
  fastify.post<{ Params: IdParams; Body?: RsvpEventInput }>(
    '/api/v1/community/events/:id/rsvp',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({ endpoint: 'community-event-rsvp', max: 20, windowSeconds: 60 }),
      ],
      preValidation: (request, _reply, done) => {
        if (request.body === undefined || request.body === null) {
          request.body = {};
        }
        done();
      },
      schema: {
        description: 'Confirms or cancels an RSVP atomically with concurrency-safe capacity checks',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: RsvpEventInputSchema,
        response: {
          200: EventRsvpResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const status = request.body?.status ?? 'CONFIRMED';
      const result = await service.rsvpEvent(
        request.params.id,
        request.user.id,
        status,
        isSuperAdminIdentity(request.user),
      );
      return reply.code(200).send(result);
    },
  );

  // ==============================================================================
  // Hub Following (Legacy City Subscriptions Preserved)
  // ==============================================================================

  fastify.get(
    '/api/v1/community/hubs/following',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Retrieves all regional creative hubs followed by the authenticated user',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        response: {
          200: UserFollowedHubsResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.getUserFollowedHubs(request.user.id);
      return reply.code(200).send(result);
    },
  );

  fastify.post<{ Body: FollowHubInput }>(
    '/api/v1/community/hubs/follow',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Follows a regional creative hub topic subscription',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        body: FollowHubInputSchema,
        response: {
          200: HubFollowResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.followHub(request.user.id, request.body.city);
      return reply.code(200).send(result);
    },
  );

  fastify.post<{ Body: FollowHubInput }>(
    '/api/v1/community/hubs/unfollow',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Unfollows a regional creative hub topic subscription',
        tags: ['Community'],
        security: [{ bearerAuth: [] }],
        body: FollowHubInputSchema,
        response: {
          200: HubFollowResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.unfollowHub(request.user.id, request.body.city);
      return reply.code(200).send(result);
    },
  );

  // ==============================================================================
  // Admin Community Governance & Moderation
  // ==============================================================================

  // GET /api/v1/admin/communities
  fastify.get<{ Querystring: AdminCommunityListQuery }>(
    '/api/v1/admin/communities',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_READ_ADMIN_PERMISSIONS),
      ],
      schema: {
        description: 'Lists all communities including DRAFT and ARCHIVED for admin management',
        tags: ['Admin', 'Communities'],
        security: [{ bearerAuth: [] }],
        querystring: AdminCommunityListQuerySchema,
        response: {
          200: CommunityListResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.adminListCommunities(request.query, request.user.id);
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/admin/communities
  fastify.post<{ Body: CreateCommunityInput }>(
    '/api/v1/admin/communities',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_MANAGE_PERMISSIONS),
      ],
      schema: {
        description: 'Creates a managed city, interest, or hybrid community',
        tags: ['Admin', 'Communities'],
        security: [{ bearerAuth: [] }],
        body: CreateCommunityInputSchema,
        response: {
          201: CommunityItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const created = await service.createCommunity(request.user.id, request.body);
      return reply.code(201).send(created);
    },
  );

  // PATCH /api/v1/admin/communities/:id
  fastify.patch<{ Params: IdParams; Body: UpdateCommunityInput }>(
    '/api/v1/admin/communities/:id',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_MANAGE_PERMISSIONS),
      ],
      schema: {
        description: 'Updates community metadata, visibility, join policy, or lifecycle status',
        tags: ['Admin', 'Communities'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: UpdateCommunityInputSchema,
        response: {
          200: CommunityItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.updateCommunity(
        request.params.id,
        request.user.id,
        request.body,
      );
      return reply.code(200).send(updated);
    },
  );

  // GET /api/v1/admin/communities/:idOrSlug/memberships
  fastify.get<{ Params: IdOrSlugParams; Querystring: CommunityMemberListQuery }>(
    '/api/v1/admin/communities/:idOrSlug/memberships',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_READ_ADMIN_PERMISSIONS),
      ],
      schema: {
        description: 'Lists community membership roster (including PENDING and BANNED)',
        tags: ['Admin', 'Communities'],
        security: [{ bearerAuth: [] }],
        params: IdOrSlugParamsSchema,
        querystring: CommunityMemberListQuerySchema,
        response: {
          200: CommunityMemberListResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listCommunityMembers(request.params.idOrSlug, request.query, {
        userId: request.user.id,
        isPlatformAdmin: true,
        isPlatformModerator: true,
      });
      return reply.code(200).send(result);
    },
  );

  // POST /api/v1/admin/communities/:idOrSlug/memberships/:userId/decision
  fastify.post<{
    Params: CommunityMembershipTargetParams;
    Body: ModerateMembershipDecisionInput;
  }>(
    '/api/v1/admin/communities/:idOrSlug/memberships/:userId/decision',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_MEMBER_DECIDE_PERMISSIONS),
      ],
      schema: {
        description: 'Administers membership approvals, rejections, bans, unbans, and roles',
        tags: ['Admin', 'Communities'],
        security: [{ bearerAuth: [] }],
        params: CommunityMembershipTargetParamsSchema,
        body: ModerateMembershipDecisionInputSchema,
        response: {
          200: JoinCommunityResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.decideMembership({
        communityIdOrSlug: request.params.idOrSlug,
        targetUserId: request.params.userId,
        actorId: request.user.id,
        input: request.body,
        isPlatformAdmin: true,
      });
      return reply.code(200).send(result);
    },
  );

  // PATCH /api/v1/admin/communities/:id/posts/:postId/pin
  fastify.patch<{ Params: CommunityPostPinParams; Body: PinCommunityPostInput }>(
    '/api/v1/admin/communities/:id/posts/:postId/pin',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_MODERATE_PERMISSIONS),
      ],
      schema: {
        description: 'Pins or unpins an official community announcement/post with audit logging',
        tags: ['Admin', 'Communities'],
        security: [{ bearerAuth: [] }],
        params: CommunityPostPinParamsSchema,
        body: PinCommunityPostInputSchema,
        response: {
          200: CommunityPostItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isMod = hasAnyAdminPermission(request.user, COMMUNITY_MODERATE_PERMISSIONS);
      const result = await service.pinPost(
        request.params.id,
        request.params.postId,
        request.user.id,
        request.body.isPinned,
        request.body.reason,
        isMod,
      );
      return reply.code(200).send(result);
    },
  );

  // PATCH /api/v1/admin/community/posts/:id/moderate
  fastify.patch<{ Params: IdParams; Body: ModerateCommunityPostInput }>(
    '/api/v1/admin/community/posts/:id/moderate',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_MODERATE_PERMISSIONS),
      ],
      schema: {
        description: 'Moderates a community post (HIDE, UNHIDE, DELETE) with audit reason',
        tags: ['Admin', 'Community'],
        security: [{ bearerAuth: [] }],
        params: IdParamsSchema,
        body: ModerateCommunityPostInputSchema,
        response: {
          200: Type.Object({
            id: UuidSchema,
            status: Type.String(),
            action: Type.String(),
            moderatedAt: Type.String(),
          }),
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const isAuthorizedModerator = hasAnyAdminPermission(
        request.user,
        COMMUNITY_MODERATE_PERMISSIONS,
      );
      const result = await service.moderatePost(
        request.params.id,
        request.user.id,
        [],
        request.body,
        isAuthorizedModerator,
      );
      return reply.code(200).send(result);
    },
  );

  // PATCH /api/v1/admin/communities/:id/members/:userId/dm-block
  fastify.patch<{ Params: { id: string; userId: string }; Body: { isDmBlocked: boolean } }>(
    '/api/v1/admin/communities/:id/members/:userId/dm-block',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(COMMUNITY_MEMBER_DECIDE_PERMISSIONS),
      ],
      schema: {
        description: 'Sets or clears DM initiation block flag for a community member',
        tags: ['Admin', 'Communities'],
        security: [{ bearerAuth: [] }],
        params: Type.Object({
          id: UuidSchema,
          userId: UuidSchema,
        }),
        body: Type.Object({
          isDmBlocked: Type.Boolean(),
        }),
      },
    },
    async (request, reply) => {
      const updated = await service.setMemberDmBlocked(
        request.params.id,
        request.params.userId,
        request.user.id,
        request.body.isDmBlocked,
      );
      return reply.code(200).send(updated);
    },
  );
};
