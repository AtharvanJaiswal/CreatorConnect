import fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import type * as http from 'node:http';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import swagger from '@fastify/swagger';
import scalar from '@scalar/fastify-api-reference';
import { createProblemDetails } from '@creatorconnect/validation';
import { loggerConfig } from './plugins/logger.js';
import { errorHandler } from './plugins/error-handler.js';
import { authPlugin } from './plugins/auth.js';
import { rateLimiterPlugin } from './plugins/rate-limit.js';
import { redisCache } from './services/redis-cache.js';
import { healthRoutes } from './routes/health.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';
import { followsRoutes } from './modules/follows/follows.routes.js';
import { profilesRoutes } from './modules/profiles/profiles.routes.js';
import { portfolioRoutes } from './modules/portfolio/portfolio.routes.js';
import { mediaRoutes } from './modules/media/media.routes.js';
import { assignmentsRoutes } from './modules/assignments/assignments.routes.js';
import { applicationsRoutes } from './modules/applications/applications.routes.js';
import { discoveryRoutes } from './modules/discovery/discovery.routes.js';
import { messagingRoutes } from './modules/messaging/messaging.routes.js';
import { messageRequestRoutes } from './modules/messaging/message-request.routes.js';
import { notificationsRoutes } from './modules/notifications/notifications.routes.js';
import { projectsRoutes } from './modules/projects/projects.routes.js';
import { paymentsRoutes } from './modules/payments/payments.routes.js';
import { disputesRoutes, cancellationsRoutes } from './modules/disputes/index.js';
import { reviewsRoutes } from './modules/reviews/index.js';
import { discoveryModuleDRoutes } from './modules/discovery/discovery.module-d.routes.js';
import { collaborationRoutes } from './modules/collaboration/index.js';
import { creatorCollaborationRoutes } from './modules/creator-collaboration/index.js';
import { communityRoutes } from './modules/community/index.js';
import { supportRoutes } from './modules/support/index.js';
import { lifecycleRoutes } from './modules/lifecycle/lifecycle.routes.js';
import { adminRbacRoutes } from './modules/admin/rbac/admin-rbac.routes.js';
import { adminDashboardRoutes } from './modules/admin/dashboard/admin-dashboard.routes.js';
import { adminUsersRoutes } from './modules/admin/users/admin-users.routes.js';
import { adminMarketplaceRoutes } from './modules/admin/marketplace/admin-marketplace.routes.js';
import { adminFinanceRoutes } from './modules/admin/finance/admin-finance.routes.js';
import { adminModerationRoutes } from './modules/admin/moderation/admin-moderation.routes.js';
import { adminSupportRoutes } from './modules/admin/support/admin-support.routes.js';
import { adminConfigRoutes } from './modules/admin/config/admin-config.routes.js';
import { adminNotificationsRoutes } from './modules/admin/notifications/admin-notifications.routes.js';
import { adminJobsRoutes } from './modules/admin/jobs/admin-jobs.routes.js';
import { adminAuditRoutes } from './modules/admin/audit/admin-audit.routes.js';
import {
  socialVerificationRoutes,
  adminVerificationRoutes,
} from './modules/social-verifications/index.js';
import { entitlementsPlugin, entitlementsRoutes } from './modules/entitlements/index.js';
import { subscriptionsRoutes } from './modules/subscriptions/index.js';
import { payoutsRoutes } from './modules/payouts/index.js';

export async function buildApp(opts: FastifyServerOptions = {}): Promise<FastifyInstance> {
  const defaultTrustProxy = process.env.TRUST_PROXY
    ? process.env.TRUST_PROXY === 'true'
      ? true
      : process.env.TRUST_PROXY === 'false'
        ? false
        : process.env.TRUST_PROXY.split(',').map((s) => s.trim())
    : ['127.0.0.1', '::1', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];

  const app: FastifyInstance = fastify<http.Server>({
    logger: loggerConfig,
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'reqId',
    disableRequestLogging: false,
    trustProxy: opts.trustProxy !== undefined ? opts.trustProxy : defaultTrustProxy,
    ajv: {
      customOptions: {
        strict: false,
      },
      plugins: [
        (ajv: any) => {
          ajv.addFormat('https-url', {
            type: 'string',
            validate: (value: string) => {
              try {
                if (typeof value !== 'string' || !value.startsWith('https://')) return false;
                const parsed = new URL(value);
                return (
                  parsed.protocol === 'https:' &&
                  Boolean(parsed.hostname) &&
                  !parsed.username &&
                  !parsed.password
                );
              } catch {
                return false;
              }
            },
          });
          ajv.addFormat('http-url', {
            type: 'string',
            validate: (value: string) => {
              try {
                if (typeof value !== 'string') return false;
                const parsed = new URL(value);
                return (
                  (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
                  Boolean(parsed.hostname) &&
                  !parsed.username &&
                  !parsed.password
                );
              } catch {
                return false;
              }
            },
          });
          return ajv;
        },
      ],
    },
    ...opts,
  });

  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    try {
      (req as any).rawBody = body;
      const json = body ? JSON.parse(body as string) : {};
      done(null, json);
    } catch (err: any) {
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: false,
  });

  // CORS Configuration & Production Boot Guard (SEC-02)
  const isProduction = process.env.NODE_ENV === 'production';
  let allowedOrigins: string[] | boolean;

  if (isProduction) {
    const rawCorsOrigin = process.env.CORS_ORIGIN;
    if (!rawCorsOrigin || !rawCorsOrigin.trim()) {
      throw new Error(
        'Production boot guard failure: CORS_ORIGIN environment variable is required and cannot be empty in production mode.',
      );
    }

    const origins = rawCorsOrigin
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (origins.length === 0) {
      throw new Error(
        'Production boot guard failure: CORS_ORIGIN must contain at least one valid origin in production mode.',
      );
    }

    if (origins.includes('*')) {
      throw new Error(
        'Production boot guard failure: Wildcard CORS origin ("*") is prohibited when credentials are enabled.',
      );
    }

    allowedOrigins = origins;
  } else {
    // Non-production (development, test, E2E): Allow Flutter Web dynamic localhost ports & mobile clients
    allowedOrigins = true;
  }

  await app.register(cors, {
    origin: isProduction
      ? allowedOrigins
      : (origin, cb) => {
          // Allow requests with no origin (mobile apps, curl, etc.)
          if (!origin) return cb(null, true);
          if (
            origin.includes('localhost') ||
            origin.includes('127.0.0.1') ||
            origin.includes('10.0.2.2') ||
            origin.includes('192.168.')
          ) {
            return cb(null, true);
          }
          return cb(null, true);
        },
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'x-request-id', 'range'],
    exposedHeaders: ['Content-Range', 'X-Content-Range', 'ETag'],
  });

  await app.register(sensible);

  await app.register(swagger, {
    openapi: {
      info: {
        title: 'CreatorPeep API',
        description: 'CreatorPeep Core REST API documentation',
        version: '0.1.0',
      },
      servers: [
        {
          url: 'http://localhost:3000',
          description: 'Local development server',
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Supabase-issued RS256/ES256 Access Token',
          },
        },
      },
    },
  });

  await app.register(scalar, {
    routePrefix: '/docs',
  });

  // Register Core Authentication & Identity Plugin
  await app.register(authPlugin);

  // Connect Redis Cache and Rate Limiting Infrastructure
  await redisCache.connect();

  // Register Rate Limiting Plugin
  await app.register(rateLimiterPlugin);

  // Register Entitlements Fastify Guard Decorator
  await app.register(entitlementsPlugin);

  app.setErrorHandler(errorHandler);

  app.setNotFoundHandler((request, reply) => {
    const problem = createProblemDetails({
      type: 'https://api.creatorconnect.com/errors/not-found',
      title: 'Resource Not Found',
      status: 404,
      detail: `Route ${request.method} ${request.url} not found`,
      instance: request.url,
      code: 'NOT_FOUND',
      requestId: request.id,
    });
    return reply.status(404).type('application/problem+json').send(problem);
  });

  // Register routes
  await app.register(healthRoutes);
  await app.register(authRoutes);
  await app.register(usersRoutes);
  await app.register(followsRoutes);
  await app.register(profilesRoutes);
  await app.register(portfolioRoutes);
  await app.register(mediaRoutes);
  await app.register(assignmentsRoutes);
  await app.register(applicationsRoutes);
  await app.register(discoveryRoutes);
  await app.register(messagingRoutes);
  await app.register(messageRequestRoutes);
  await app.register(notificationsRoutes);
  await app.register(projectsRoutes);
  await app.register(paymentsRoutes);
  await app.register(disputesRoutes);
  await app.register(cancellationsRoutes);
  await app.register(reviewsRoutes);
  await app.register(discoveryModuleDRoutes);
  await app.register(collaborationRoutes);
  await app.register(creatorCollaborationRoutes);
  await app.register(communityRoutes);
  await app.register(supportRoutes);
  await app.register(lifecycleRoutes);
  await app.register(adminRbacRoutes);
  await app.register(adminDashboardRoutes);
  await app.register(adminUsersRoutes);
  await app.register(adminMarketplaceRoutes);
  await app.register(adminFinanceRoutes);
  await app.register(adminModerationRoutes);
  await app.register(adminSupportRoutes);
  await app.register(adminConfigRoutes);
  await app.register(adminNotificationsRoutes);
  await app.register(adminJobsRoutes);
  await app.register(adminAuditRoutes);
  await app.register(socialVerificationRoutes);
  await app.register(adminVerificationRoutes);
  await app.register(entitlementsRoutes);
  await app.register(subscriptionsRoutes);
  await app.register(payoutsRoutes);

  return app;
}
