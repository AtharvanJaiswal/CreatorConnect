import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import fp from 'fastify-plugin';
import type { UsagePeriod } from '@creatorconnect/database';
import { entitlementService, type EntitlementService } from './entitlements.service.js';

export interface RequireEntitlementOptions {
  period?: UsagePeriod;
  increment?: number;
  upgradePrompt?: string;
}

declare module 'fastify' {
  interface FastifyInstance {
    requireEntitlement: (
      featureKey: string,
      options?: RequireEntitlementOptions,
    ) => (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export interface EntitlementsPluginOptions {
  entitlementSvc?: EntitlementService;
}

const entitlementsPluginAsync: FastifyPluginAsync<EntitlementsPluginOptions> = async (
  fastify,
  options,
) => {
  const svc = options.entitlementSvc || entitlementService;

  const requireEntitlement = (featureKey: string, gateOptions: RequireEntitlementOptions = {}) => {
    return async (request: FastifyRequest, _reply: FastifyReply) => {
      if (!request.user?.id) {
        return;
      }
      await svc.assertAndTrackFeature({
        userId: request.user.id,
        featureKey,
        ...(gateOptions.period ? { period: gateOptions.period } : {}),
        ...(gateOptions.increment !== undefined ? { increment: gateOptions.increment } : {}),
        ...(gateOptions.upgradePrompt ? { upgradePrompt: gateOptions.upgradePrompt } : {}),
      });
    };
  };

  fastify.decorate('requireEntitlement', requireEntitlement);
};

export const entitlementsPlugin = fp(entitlementsPluginAsync, {
  name: 'creatorconnect-entitlements-plugin',
});
