import type { FastifyPluginAsync } from 'fastify';
import {
  AddAdminTagInputSchema,
  AdminAuditNoteSchema,
  AdminInternalTagSchema,
  AdminUserDetailsResponseSchema,
  AdminUserListItemSchema,
  AdminUserListResponseSchema,
  AdminUserQuerySchema,
  AdminUserRolesTabResponseSchema,
  AdminUserTabKeySchema,
  AppendAdminNoteInputSchema,
  BulkUserActionInputSchema,
  InviteUserInputSchema,
  PermanentBanInputSchema,
  ReactivateUserRequestSchema,
  SendAdminDirectMessageInputSchema,
  SuspendUserRequestSchema,
  ToggleVisibilityInputSchema,
  UpdateUserRolesInputSchema,
  type AddAdminTagInput,
  type AdminUserQuery,
  type AdminUserTabKey,
  type AppendAdminNoteInput,
  type BulkUserActionInput,
  type InviteUserInput,
  type PermanentBanInput,
  type ReactivateUserRequest,
  type SendAdminDirectMessageInput,
  type SuspendUserRequest,
  type ToggleVisibilityInput,
  type UpdateUserRolesInput,
} from '@creatorconnect/contracts';
import { Type } from '@sinclair/typebox';
import {
  IdParamSchema,
  ProblemDetailsSchema,
  UuidSchema,
  type IdParam,
} from '@creatorconnect/validation';
import { hasAnyAdminPermission } from '@creatorconnect/auth';
import { AuthInsufficientRoleError } from '../../../errors/app-error.js';
import { adminUsersService, AdminUsersService } from './admin-users.service.js';

export interface AdminUsersRoutesOptions {
  usersSvc?: AdminUsersService;
}

const TabParamSchema = Type.Object({
  id: UuidSchema,
  tab: AdminUserTabKeySchema,
});

const RoleParamSchema = Type.Object({
  id: UuidSchema,
  role: Type.String({ minLength: 2, maxLength: 32 }),
});

const ItemVisibilityParamSchema = Type.Object({
  id: UuidSchema,
  itemId: UuidSchema,
});

export const adminUsersRoutes: FastifyPluginAsync<AdminUsersRoutesOptions> = async (
  fastify,
  options,
) => {
  const service = options.usersSvc || adminUsersService;

  // GET /api/v1/admin/users — ADM-05 Directory + facets + PII masking
  fastify.get<{ Querystring: AdminUserQuery }>(
    '/api/v1/admin/users',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.read')],
      schema: {
        description:
          'Administrative user directory search, multi-facet filtering, masked PII, and paginated overview',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        querystring: AdminUserQuerySchema,
        response: {
          200: AdminUserListResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.listUsers(request.query);
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/admin/users — Invite / Create platform user
  fastify.post<{ Body: InviteUserInput }>(
    '/api/v1/admin/users',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Invites and creates a new platform user with an initial role',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        body: InviteUserInputSchema,
        response: {
          201: AdminUserListItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const created = await service.inviteUser(
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(201).send(created);
    },
  );

  // POST /api/v1/admin/users/bulk — Bulk Suspend / Tag / Notify
  fastify.post<{ Body: BulkUserActionInput }>(
    '/api/v1/admin/users/bulk',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Executes bulk suspend, tag, or notification operations for selected users',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        body: BulkUserActionInputSchema,
        response: {
          200: Type.Object({ processed: Type.Integer(), action: Type.String() }),
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      if (
        request.body.action === 'SUSPEND' &&
        !hasAnyAdminPermission(request.user, ['users.suspend'])
      ) {
        throw new AuthInsufficientRoleError(
          'Access requires administrative permission: users.suspend',
        );
      }
      const result = await service.bulkAction(
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(result);
    },
  );

  // GET /api/v1/admin/users/:id — ADM-06 Profile Header + Dossier
  fastify.get<{ Params: IdParam }>(
    '/api/v1/admin/users/:id',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.read')],
      schema: {
        description:
          'Retrieves deep administrative user account details, unmasked contact profile, statistics, and timeline',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: AdminUserDetailsResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const userDetails = await service.getUserDetails(
        request.params.id,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(userDetails);
    },
  );

  // GET /api/v1/admin/users/:id/tabs/:tab — ADM-06..ADM-14 Dedicated Tab Loaders
  fastify.get<{ Params: { id: string; tab: AdminUserTabKey } }>(
    '/api/v1/admin/users/:id/tabs/:tab',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.read')],
      schema: {
        description: 'Resolves dedicated user workspace tab data (ADM-06 to ADM-14)',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: TabParamSchema,
        response: {
          200: Type.Any(),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const payload = await service.getUserTab(request.params.id, request.params.tab);
      return reply.status(200).send(payload);
    },
  );

  // POST /api/v1/admin/users/:id/roles — ADM-07 Add platform role
  fastify.post<{ Params: IdParam; Body: UpdateUserRolesInput }>(
    '/api/v1/admin/users/:id/roles',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Assigns an additional compatible platform role to the user',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: UpdateUserRolesInputSchema,
        response: {
          200: AdminUserRolesTabResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const rolesTab = await service.addRole(
        request.params.id,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(rolesTab);
    },
  );

  // DELETE /api/v1/admin/users/:id/roles/:role — ADM-07 Remove non-primary platform role
  fastify.delete<{ Params: { id: string; role: string } }>(
    '/api/v1/admin/users/:id/roles/:role',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Removes a secondary platform role from a multi-role account',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: RoleParamSchema,
        response: {
          200: AdminUserRolesTabResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const rolesTab = await service.removeRole(
        request.params.id,
        request.params.role,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(rolesTab);
    },
  );

  // POST /api/v1/admin/users/:id/tags — ADM-06 Internal admin tags
  fastify.post<{ Params: IdParam; Body: AddAdminTagInput }>(
    '/api/v1/admin/users/:id/tags',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Appends an internal administrative label tag to the user profile',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: AddAdminTagInputSchema,
        response: {
          200: Type.Array(AdminInternalTagSchema),
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const tags = await service.addAdminTag(
        request.params.id,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(tags);
    },
  );

  // POST /api/v1/admin/users/:id/notes — ADM-06 Append-only audit notes
  fastify.post<{ Params: IdParam; Body: AppendAdminNoteInput }>(
    '/api/v1/admin/users/:id/notes',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Appends an immutable internal administrative audit note for the user',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: AppendAdminNoteInputSchema,
        response: {
          201: Type.Array(AdminAuditNoteSchema),
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const notes = await service.appendAdminNote(
        request.params.id,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(201).send(notes);
    },
  );

  // POST /api/v1/admin/users/:id/message — Send direct administrative notification
  fastify.post<{ Params: IdParam; Body: SendAdminDirectMessageInput }>(
    '/api/v1/admin/users/:id/message',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Delivers a direct administrative notification message to the target user',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: SendAdminDirectMessageInputSchema,
        response: {
          201: Type.Object({ delivered: Type.Boolean(), notificationId: UuidSchema }),
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.sendDirectMessage(
        request.params.id,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(201).send(result);
    },
  );

  // POST /api/v1/admin/users/:id/suspend — ADM-15 Suspend
  fastify.post<{ Params: IdParam; Body: SuspendUserRequest }>(
    '/api/v1/admin/users/:id/suspend',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.suspend')],
      schema: {
        description:
          'Administratively suspends a user account with duration, notification option, and audit logging',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: SuspendUserRequestSchema,
        response: {
          200: AdminUserListItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.suspendUser(
        request.params.id,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(updated);
    },
  );

  // POST /api/v1/admin/users/:id/unsuspend & /reactivate — Lift suspension
  const reactivateHandler = {
    preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.reactivate')],
    schema: {
      description: 'Reactivates a previously suspended user account with explicit audit logging',
      tags: ['Admin Users'],
      security: [{ bearerAuth: [] }],
      params: IdParamSchema,
      body: ReactivateUserRequestSchema,
      response: {
        200: AdminUserListItemSchema,
        400: ProblemDetailsSchema,
        401: ProblemDetailsSchema,
        403: ProblemDetailsSchema,
        404: ProblemDetailsSchema,
      },
    },
  };

  fastify.post<{ Params: IdParam; Body: ReactivateUserRequest }>(
    '/api/v1/admin/users/:id/reactivate',
    reactivateHandler,
    async (request, reply) => {
      const updated = await service.reactivateUser(
        request.params.id,
        request.body.reason,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(updated);
    },
  );

  fastify.post<{ Params: IdParam; Body: ReactivateUserRequest }>(
    '/api/v1/admin/users/:id/unsuspend',
    reactivateHandler,
    async (request, reply) => {
      const updated = await service.reactivateUser(
        request.params.id,
        request.body.reason,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(updated);
    },
  );

  // POST /api/v1/admin/users/:id/ban — ADM-16 Permanent Ban
  fastify.post<{ Params: IdParam; Body: PermanentBanInput }>(
    '/api/v1/admin/users/:id/ban',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.suspend')],
      schema: {
        description:
          'Issues an irreversible permanent ban requiring strict confirmation phrase and >= 20 char justification',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: PermanentBanInputSchema,
        response: {
          200: AdminUserListItemSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.banUser(
        request.params.id,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(updated);
    },
  );

  // POST /api/v1/admin/users/:id/portfolio/:itemId/visibility — ADM-09 Hide/restore portfolio item
  fastify.post<{ Params: { id: string; itemId: string }; Body: ToggleVisibilityInput }>(
    '/api/v1/admin/users/:id/portfolio/:itemId/visibility',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.update')],
      schema: {
        description: 'Toggles portfolio item visibility between PUBLIC and PRIVATE (hidden)',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: ItemVisibilityParamSchema,
        body: ToggleVisibilityInputSchema,
        response: {
          200: Type.Object({ id: UuidSchema, visibility: Type.String() }),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.togglePortfolioVisibility(
        request.params.id,
        request.params.itemId,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(result);
    },
  );

  // POST /api/v1/admin/users/:id/reviews/:itemId/visibility — ADM-11 Hide/restore review
  fastify.post<{ Params: { id: string; itemId: string }; Body: ToggleVisibilityInput }>(
    '/api/v1/admin/users/:id/reviews/:itemId/visibility',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('reviews.moderate')],
      schema: {
        description: 'Toggles received review visibility between PUBLISHED and HIDDEN',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: ItemVisibilityParamSchema,
        body: ToggleVisibilityInputSchema,
        response: {
          200: Type.Object({ id: UuidSchema, status: Type.String() }),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await service.toggleReviewVisibility(
        request.params.id,
        request.params.itemId,
        request.body,
        request.user.id,
        request.ip,
        request.headers['user-agent'],
      );
      return reply.status(200).send(result);
    },
  );

  // GET /api/v1/admin/users/:id/activity
  fastify.get<{ Params: IdParam; Querystring: { limit?: number } }>(
    '/api/v1/admin/users/:id/activity',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('users.read')],
      schema: {
        description: 'Retrieves chronological audit log activity timeline for a designated user',
        tags: ['Admin Users'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        querystring: Type.Object({
          limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 50 })),
        }),
        response: {
          200: Type.Array(
            Type.Object({
              id: Type.String(),
              action: Type.String(),
              entity: Type.String(),
              entityId: Type.Union([Type.String(), Type.Null()]),
              ipAddress: Type.Union([Type.String(), Type.Null()]),
              userAgent: Type.Union([Type.String(), Type.Null()]),
              metadata: Type.Optional(Type.Any()),
              createdAt: Type.String({ format: 'date-time' }),
            }),
          ),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const activity = await service.getUserActivity(request.params.id, request.query.limit);
      return reply.status(200).send(activity);
    },
  );
};
