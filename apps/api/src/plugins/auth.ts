import type { FastifyPluginAsync, FastifyRequest, FastifyReply } from 'fastify';
import fp from 'fastify-plugin';
import type { RoleType, AdminPermission } from '@creatorconnect/contracts';
import {
  defineAbilitiesFor,
  hasAnyAdminPermission,
  type AppAbility,
  type UserIdentity,
  defaultJwtVerifier,
  JwtVerifier,
} from '@creatorconnect/auth';
import { redisCache, RedisCacheService } from '../services/redis-cache.js';
import { userRepository, IUserRepository } from '../repositories/user.repository.js';
import {
  AuthInvalidTokenError,
  AuthInsufficientRoleError,
  UserSuspendedError,
  UserDeactivatedError,
  IdentityNotSyncedError,
} from '../errors/app-error.js';

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireRole: (
      allowedRoles: RoleType[],
    ) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireAdminPermission: (
      requiredPermission: AdminPermission | readonly AdminPermission[],
    ) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    user: UserIdentity;
    ability: AppAbility;
  }
}

export interface AuthPluginOptions {
  jwtVerifier?: JwtVerifier;
  userRepo?: IUserRepository;
  cache?: RedisCacheService;
}

const authPluginAsync: FastifyPluginAsync<AuthPluginOptions> = async (fastify, options) => {
  const verifier = options.jwtVerifier || defaultJwtVerifier;
  const userRepo = options.userRepo || userRepository;
  const cache = options.cache || redisCache;

  /**
   * Authoritative authentication and account status pre-handler hook.
   * Runtime semantics:
   * 1. JWT signature and claims verification
   * 2. Cache-first lookup by sub (TTL 60s; fails open to DB on Redis error/miss)
   * 3. Fallback to PostgreSQL userRepo.findBySub(sub) on cache miss & warm cache
   * 4. Reject SUSPENDED/DEACTIVATED immediately (cache is invalidated on status/role mutations)
   */
  const authenticate = async (request: FastifyRequest, _reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AuthInvalidTokenError('Authorization header with Bearer token is required.');
    }

    const token = authHeader.substring(7).trim();
    const tokenPayload = await verifier.verifyToken(token);

    let user = await cache.getCachedUserBySub(tokenPayload.sub);
    if (user && user.roles.includes('ADMIN') && !Array.isArray(user.adminPermissions)) {
      // Stale cached ADMIN record lacking authoritative adminPermissions array: force DB refresh
      user = null;
    }

    const wasCacheMiss = !user;
    if (!user) {
      user = await userRepo.findBySub(tokenPayload.sub);
    }

    if (!user) {
      throw new IdentityNotSyncedError('User profile not synchronized with platform.');
    }

    if (user.status === 'SUSPENDED') {
      throw new UserSuspendedError('Account is suspended. Access denied.');
    }

    if (user.status === 'DEACTIVATED') {
      throw new UserDeactivatedError('Account is deactivated. Access denied.');
    }

    if (user.status !== 'ACTIVE') {
      throw new UserSuspendedError('Account is not in active state.');
    }

    if (wasCacheMiss) {
      // Non-blocking cache warm so Redis write latency does not delay the response
      void cache.setCachedUserBySub(tokenPayload.sub, user, 60).catch(() => {});
    }

    request.user = user;
    request.ability = defineAbilitiesFor(user);
  };

  /**
   * Pre-handler hook enforcing Tier 1 Global Role-Based Access Control.
   */
  const requireRole = (allowedRoles: RoleType[]) => {
    return async (request: FastifyRequest, _reply: FastifyReply) => {
      if (!request.user) {
        throw new AuthInvalidTokenError('User identity context missing.');
      }

      const hasRequiredRole = request.user.roles.some((r) => allowedRoles.includes(r));
      if (!hasRequiredRole) {
        throw new AuthInsufficientRoleError(
          `Access requires one of the following roles: ${allowedRoles.join(', ')}`,
        );
      }
    };
  };

  /**
   * Pre-handler hook enforcing fine-grained Administrative Permission Control.
   * Deny-by-default: Requires user.roles to contain 'ADMIN' and user.adminPermissions to contain
   * at least one required permission (or explicit SUPER_ADMIN / '*').
   */
  const requireAdminPermission = (
    requiredPermission: AdminPermission | readonly AdminPermission[],
  ) => {
    const requiredList = Array.isArray(requiredPermission)
      ? requiredPermission
      : [requiredPermission];

    return async (request: FastifyRequest, _reply: FastifyReply) => {
      if (!request.user) {
        throw new AuthInvalidTokenError('User identity context missing.');
      }

      const isAdmin = request.user.roles.includes('ADMIN');
      if (!isAdmin) {
        throw new AuthInsufficientRoleError('Access requires platform administrator role.');
      }

      if (!hasAnyAdminPermission(request.user, requiredList)) {
        throw new AuthInsufficientRoleError(
          `Access requires administrative permission: ${requiredList.join(' | ')}`,
        );
      }
    };
  };

  fastify.decorate('authenticate', authenticate);
  fastify.decorate('requireRole', requireRole);
  fastify.decorate('requireAdminPermission', requireAdminPermission);
};

export const authPlugin = fp(authPluginAsync, {
  name: 'creatorconnect-auth',
});
