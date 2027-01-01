import type { FastifyPluginAsync } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { IdParamSchema, type IdParam, ProblemDetailsSchema } from '@creatorconnect/validation';
import { defaultJwtVerifier } from '@creatorconnect/auth';
import { getPrismaClient } from '@creatorconnect/database';
import { userRepository } from '../../repositories/user.repository.js';
import {
  AdminExtendSubscriptionInputSchema,
  AdminGrantSubscriptionInputSchema,
  CancelSubscriptionInputSchema,
  CouponDtoSchema,
  CouponPreviewInputSchema,
  CouponPreviewResponseSchema,
  CreateCouponInputSchema,
  CreatePlanVersionInputSchema,
  CreateSubscriptionCheckoutInputSchema,
  CreateSubscriptionPlanInputSchema,
  SubscriptionCheckoutResponseSchema,
  SubscriptionPaymentDtoSchema,
  SubscriptionPlanDtoSchema,
  SubscriptionPlanVersionDtoSchema,
  TargetRoleSchema,
  UpdateCouponInputSchema,
  UpdatePlanEntitlementsInputSchema,
  UpdateSubscriptionPlanInputSchema,
  UserSubscriptionDtoSchema,
  WebhookIngestResponseSchema,
  type AdminExtendSubscriptionInput,
  type AdminGrantSubscriptionInput,
  type CancelSubscriptionInput,
  type CouponPreviewInput,
  type CreateCouponInput,
  type CreatePlanVersionInput,
  type CreateSubscriptionCheckoutInput,
  type CreateSubscriptionPlanInput,
  type TargetRole,
  type UpdateCouponInput,
  type UpdatePlanEntitlementsInput,
  type UpdateSubscriptionPlanInput,
} from '@creatorconnect/contracts';
import { couponsService, type CouponsService } from './coupons.service.js';
import { razorpayWebhookService, type RazorpayWebhookService } from './razorpay-webhook.service.js';
import { subscriptionsService, type SubscriptionsService } from './subscriptions.service.js';

const PlansQuerySchema = Type.Object({
  targetRole: Type.Optional(TargetRoleSchema),
});
type PlansQuery = Static<typeof PlansQuerySchema>;

const AdminSubsQuerySchema = Type.Object({
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
});
type AdminSubsQuery = Static<typeof AdminSubsQuerySchema>;

export interface SubscriptionsRoutesOptions {
  subSvc?: SubscriptionsService;
  couponSvc?: CouponsService;
  webhookSvc?: RazorpayWebhookService;
}

export const subscriptionsRoutes: FastifyPluginAsync<SubscriptionsRoutesOptions> = async (
  fastify,
  options,
) => {
  const subSvc = options.subSvc || subscriptionsService;
  const couponSvc = options.couponSvc || couponsService;
  const webhookSvc = options.webhookSvc || razorpayWebhookService;

  // ============================================================================
  // Public & Authenticated Subscriber Endpoints
  // ============================================================================

  fastify.get<{ Querystring: PlansQuery }>(
    '/api/v1/subscriptions/plans',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      preHandler: [
        fastify.rateLimit({
          endpoint: 'subscription-plans',
          max: 60,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
          fallbackMax: 30,
        }),
      ],
      schema: {
        description:
          'Lists ACTIVE subscription plans, versions, and entitlements dynamically from DB',
        tags: ['Subscriptions'],
        querystring: PlansQuerySchema,
        response: {
          200: Type.Array(SubscriptionPlanDtoSchema),
        },
      },
    },
    async (request, reply) => {
      let callerRoles: string[] | undefined;
      const authHeader = request.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const payload = await defaultJwtVerifier.verifyToken(authHeader.substring(7).trim());
          const caller = await userRepository.findBySub(payload.sub);
          if (caller && caller.status === 'ACTIVE') {
            callerRoles = caller.roles;
          }
        } catch {
          // Public catalog fallback when optional token is invalid/expired
        }
      }
      const plans = await subSvc.listPublicPlans(
        request.query.targetRole as TargetRole | undefined,
        callerRoles,
      );
      return reply.status(200).send(plans);
    },
  );

  fastify.get(
    '/api/v1/subscriptions/me',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'subscriptions-me',
          max: 60,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
          fallbackMax: 30,
        }),
      ],
      schema: {
        description: 'Returns active subscription, subscription history, and billing invoices',
        tags: ['Subscriptions'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Object({
            active: Type.Union([UserSubscriptionDtoSchema, Type.Null()]),
            history: Type.Array(UserSubscriptionDtoSchema),
            payments: Type.Array(SubscriptionPaymentDtoSchema),
          }),
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await subSvc.getMySubscriptions(request.user.id);
      return reply.status(200).send(result);
    },
  );

  fastify.get(
    '/api/v1/coupons',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'coupons-list',
          max: 60,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
          fallbackMax: 30,
        }),
      ],
      schema: {
        description:
          'Lists active, non-expired, non-exhausted promo coupons eligible for the caller role',
        tags: ['Subscriptions', 'Coupons'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(CouponDtoSchema),
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const offers = await couponSvc.listPublicCouponsForUser(request.user.id, request.user.roles);
      return reply.status(200).send(offers);
    },
  );

  fastify.post<{ Body: CouponPreviewInput }>(
    '/api/v1/coupons/preview',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'coupon-preview',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
          fallbackMax: 15,
        }),
      ],
      schema: {
        description:
          'Validates a promotional coupon code against a plan version and previews final payable paise',
        tags: ['Subscriptions', 'Coupons'],
        security: [{ bearerAuth: [] }],
        body: CouponPreviewInputSchema,
        response: {
          200: CouponPreviewResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await couponSvc.previewCoupon(
        request.user.id,
        request.body,
        request.user.roles,
      );
      return reply.status(200).send(result);
    },
  );

  fastify.post<{ Body: CreateSubscriptionCheckoutInput }>(
    '/api/v1/subscriptions/checkout',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'subscription-checkout',
          max: 20,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description:
          'Initiates a Razorpay prepaid/recurring checkout or activates immediately on 100% coupon',
        tags: ['Subscriptions'],
        security: [{ bearerAuth: [] }],
        body: CreateSubscriptionCheckoutInputSchema,
        response: {
          201: SubscriptionCheckoutResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await subSvc.checkout(request.user.id, request.body, request.user.roles);
      return reply.status(201).send(result);
    },
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/subscriptions/:id/abort',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description:
          'Aborts an unpaid pending checkout and safely releases any reserved coupon redemption',
        tags: ['Subscriptions'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: UserSubscriptionDtoSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await subSvc.abortCheckout(request.user.id, request.params.id);
      return reply.status(200).send(result);
    },
  );

  fastify.post<{ Params: IdParam; Body: CancelSubscriptionInput }>(
    '/api/v1/subscriptions/:id/cancel',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Cancels a user subscription immediately or at current period end',
        tags: ['Subscriptions'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: CancelSubscriptionInputSchema,
        response: {
          200: UserSubscriptionDtoSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await subSvc.cancelMySubscription(
        request.user.id,
        request.params.id,
        request.body || {},
      );
      return reply.status(200).send(result);
    },
  );

  // ============================================================================
  // Public Razorpay Raw-Body Webhook (HMAC-SHA256 Verified — NO JWT Auth)
  // ============================================================================

  fastify.post(
    '/api/v1/webhooks/razorpay',
    {
      schema: {
        description: 'Ingests raw-body Razorpay & RazorpayX webhooks verified via HMAC-SHA256',
        tags: ['Webhooks'],
        response: {
          200: WebhookIngestResponseSchema,
          400: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const signature = String(request.headers['x-razorpay-signature'] || '');
      const eventIdHeader = request.headers['x-razorpay-event-id']
        ? String(request.headers['x-razorpay-event-id'])
        : undefined;
      const rawBody =
        typeof (request as any).rawBody === 'string'
          ? (request as any).rawBody
          : typeof request.body === 'string'
            ? request.body
            : JSON.stringify(request.body || {});

      const result = await webhookSvc.ingestWebhook({
        rawBody,
        signature,
        eventIdHeader,
      });
      return reply.status(200).send(result);
    },
  );

  // ============================================================================
  // Admin Plan, Version, Coupon & Subscriber Endpoints
  // ============================================================================

  fastify.get(
    '/api/v1/admin/subscriptions/plans',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['subscriptions.read', 'subscriptions.manage']),
      ],
      schema: {
        description: 'Admin: Lists all subscription plans (DRAFT, ACTIVE, ARCHIVED) and versions',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(SubscriptionPlanDtoSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      return reply.status(200).send(await subSvc.adminListPlans());
    },
  );

  fastify.post<{ Body: CreateSubscriptionPlanInput }>(
    '/api/v1/admin/subscriptions/plans',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('subscriptions.manage')],
      schema: {
        description: 'Admin: Creates a new subscription plan shell',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        body: CreateSubscriptionPlanInputSchema,
        response: {
          201: SubscriptionPlanDtoSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const created = await subSvc.createPlan(request.user.id, request.body);
      return reply.status(201).send(created);
    },
  );

  fastify.patch<{ Params: IdParam; Body: UpdateSubscriptionPlanInput }>(
    '/api/v1/admin/subscriptions/plans/:id',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('subscriptions.manage')],
      schema: {
        description: 'Admin: Publishes, archives, or updates subscription plan metadata',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: UpdateSubscriptionPlanInputSchema,
        response: {
          200: SubscriptionPlanDtoSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await subSvc.updatePlan(request.user.id, request.params.id, request.body);
      return reply.status(200).send(updated);
    },
  );

  fastify.post<{ Params: IdParam; Body: CreatePlanVersionInput }>(
    '/api/v1/admin/subscriptions/plans/:id/versions',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('subscriptions.manage')],
      schema: {
        description:
          'Admin: Publishes an immutable new version of a plan without grandfathering mutations',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: CreatePlanVersionInputSchema,
        response: {
          201: SubscriptionPlanVersionDtoSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const version = await subSvc.createPlanVersion(
        request.user.id,
        request.params.id,
        request.body,
      );
      return reply.status(201).send(version);
    },
  );

  fastify.put<{ Params: IdParam; Body: UpdatePlanEntitlementsInput }>(
    '/api/v1/admin/subscriptions/versions/:id/entitlements',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['entitlements.manage', 'subscriptions.manage']),
      ],
      schema: {
        description: 'Admin: Updates feature entitlements for a plan version and busts cache',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: UpdatePlanEntitlementsInputSchema,
        response: {
          200: SubscriptionPlanVersionDtoSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await subSvc.updatePlanVersionEntitlements(
        request.user.id,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(updated);
    },
  );

  fastify.get<{ Querystring: AdminSubsQuery }>(
    '/api/v1/admin/subscriptions',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['subscriptions.read', 'subscriptions.manage']),
      ],
      schema: {
        description: 'Admin: Lists user subscriptions',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        querystring: AdminSubsQuerySchema,
        response: {
          200: Type.Array(UserSubscriptionDtoSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(await subSvc.adminListSubscriptions(request.query.limit));
    },
  );

  fastify.post<{ Body: AdminGrantSubscriptionInput }>(
    '/api/v1/admin/subscriptions/grant',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('subscriptions.manage')],
      schema: {
        description: 'Admin: Manually grants a subscription or extended trial to a user',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        body: AdminGrantSubscriptionInputSchema,
        response: {
          201: UserSubscriptionDtoSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const sub = await subSvc.adminGrantSubscription(request.user.id, request.body);
      return reply.status(201).send(sub);
    },
  );

  fastify.post<{ Params: IdParam; Body: AdminExtendSubscriptionInput }>(
    '/api/v1/admin/subscriptions/:id/extend',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('subscriptions.manage')],
      schema: {
        description: 'Admin: Extends an active or expired user subscription period',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: AdminExtendSubscriptionInputSchema,
        response: {
          200: UserSubscriptionDtoSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const sub = await subSvc.adminExtendSubscription(
        request.user.id,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(sub);
    },
  );

  // Admin Coupons
  fastify.get(
    '/api/v1/admin/coupons',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['coupons.manage', 'subscriptions.read']),
      ],
      schema: {
        description: 'Admin: Lists all promotional coupons',
        tags: ['Admin Coupons'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(CouponDtoSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      return reply.status(200).send(await couponSvc.listCoupons());
    },
  );

  fastify.post<{ Body: CreateCouponInput }>(
    '/api/v1/admin/coupons',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('coupons.manage')],
      schema: {
        description: 'Admin: Creates a custom DB/Razorpay Offer coupon',
        tags: ['Admin Coupons'],
        security: [{ bearerAuth: [] }],
        body: CreateCouponInputSchema,
        response: {
          201: CouponDtoSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const created = await couponSvc.createCoupon(request.user.id, request.body);
      return reply.status(201).send(created);
    },
  );

  fastify.patch<{ Params: IdParam; Body: UpdateCouponInput }>(
    '/api/v1/admin/coupons/:id',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('coupons.manage')],
      schema: {
        description: 'Admin: Updates coupon validity, caps, or active toggle',
        tags: ['Admin Coupons'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: UpdateCouponInputSchema,
        response: {
          200: CouponDtoSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await couponSvc.updateCoupon(
        request.user.id,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(updated);
    },
  );

  // Admin Referrals Overview (Strictly Separated RBAC Permission from Subscriptions)
  fastify.get(
    '/api/v1/admin/referrals',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['referrals.read', 'referrals.manage']),
      ],
      schema: {
        description:
          'Admin: Separate Referrals domain overview gated by referrals.read/referrals.manage',
        tags: ['Admin Referrals'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Object({
            enabled: Type.Boolean(),
            message: Type.String(),
            totalReferrals: Type.Integer(),
          }),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      return reply.status(200).send({
        enabled: false,
        message:
          'Referral rewards are managed separately from subscriptions under referrals.* RBAC.',
        totalReferrals: 0,
      });
    },
  );

  // Admin Monetization Audit Trail
  fastify.get(
    '/api/v1/admin/subscriptions/webhooks',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-subscriptions-webhooks-list',
          max: 60,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
          fallbackMax: 30,
        }),
        fastify.requireAdminPermission(['subscriptions.read', 'subscriptions.manage']),
      ],
      schema: {
        description: 'Admin: Lists recent Razorpay webhook ingestion logs',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(
            Type.Object({
              id: Type.String(),
              provider: Type.String(),
              eventType: Type.String(),
              externalEventId: Type.Union([Type.String(), Type.Null()]),
              status: Type.String(),
              attempts: Type.Integer(),
              errorMessage: Type.Union([Type.String(), Type.Null()]),
              payload: Type.Any(),
              receivedAt: Type.String(),
              createdAt: Type.String(),
            }),
          ),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      return reply.status(200).send(await webhookSvc.adminListWebhookEvents(50));
    },
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/admin/subscriptions/webhooks/:id/retry',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-subscriptions-webhooks-retry',
          max: 20,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
        fastify.requireAdminPermission('subscriptions.manage'),
      ],
      schema: {
        description: 'Admin: Retries dispatching a stored Razorpay webhook event log',
        tags: ['Admin Subscriptions'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: WebhookIngestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const result = await webhookSvc.adminRetryWebhookEvent(request.user.id, request.params.id);
      return reply.status(200).send(result);
    },
  );

  fastify.get(
    '/api/v1/admin/monetization/audit-logs',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['audit.read', 'subscriptions.read', 'payouts.read']),
      ],
      schema: {
        description: 'Admin: Lists append-only monetization audit trail entries',
        tags: ['Admin Monetization'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(
            Type.Object({
              id: Type.String(),
              actorUserId: Type.Union([Type.String(), Type.Null()]),
              actorRole: Type.Union([Type.String(), Type.Null()]),
              action: Type.String(),
              entityType: Type.String(),
              entityId: Type.String(),
              beforeJson: Type.Any(),
              afterJson: Type.Any(),
              reason: Type.Union([Type.String(), Type.Null()]),
              createdAt: Type.String(),
            }),
          ),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      const logs = await getPrismaClient().monetizationAuditLog.findMany({
        orderBy: [{ createdAt: 'desc' }],
        take: 100,
      });
      return reply.status(200).send(
        logs.map((l) => ({
          id: l.id,
          actorUserId: l.actorUserId ?? null,
          actorRole: l.actorRole ?? null,
          action: l.action,
          entityType: l.entityType,
          entityId: l.entityId,
          beforeJson: l.beforeJson ?? null,
          afterJson: l.afterJson ?? null,
          reason: l.reason ?? null,
          createdAt: l.createdAt.toISOString(),
        })),
      );
    },
  );
};
