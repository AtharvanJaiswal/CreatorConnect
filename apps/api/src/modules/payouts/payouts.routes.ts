import type { FastifyPluginAsync } from 'fastify';
import { Type, type Static } from '@sinclair/typebox';
import { IdParamSchema, type IdParam, ProblemDetailsSchema } from '@creatorconnect/validation';
import {
  AdminPayoutSummaryResponseSchema,
  AdminRejectPayoutInputSchema,
  AdminVerifyPayoutAccountInputSchema,
  CreatePayoutAccountInputSchema,
  CreatePayoutRequestInputSchema,
  PayoutAccountResponseSchema,
  PayoutRequestResponseSchema,
  PayoutStatusSchema,
  PayoutVerificationStatusSchema,
  PayoutWalletSummaryResponseSchema,
  type AdminRejectPayoutInput,
  type AdminVerifyPayoutAccountInput,
  type CreatePayoutAccountInput,
  type CreatePayoutRequestInput,
} from '@creatorconnect/contracts';
import { razorpayWebhookService } from '../subscriptions/razorpay-webhook.service.js';
import { payoutsService, type PayoutsService } from './payouts.service.js';

const AdminAccountListQuerySchema = Type.Object({
  status: Type.Optional(PayoutVerificationStatusSchema),
});
type AdminAccountListQuery = Static<typeof AdminAccountListQuerySchema>;

const AdminPayoutListQuerySchema = Type.Object({
  status: Type.Optional(PayoutStatusSchema),
});
type AdminPayoutListQuery = Static<typeof AdminPayoutListQuerySchema>;

export interface PayoutsRoutesOptions {
  payoutsSvc?: PayoutsService;
}

export const payoutsRoutes: FastifyPluginAsync<PayoutsRoutesOptions> = async (fastify, options) => {
  const service = options.payoutsSvc || payoutsService;

  // Bind RazorpayX payout webhook handler to unified /api/v1/webhooks/razorpay ingestor
  razorpayWebhookService.registerPayoutHandler((tx, eventType, payoutEntity) =>
    service.handleRazorpayPayoutWebhook(tx, eventType, payoutEntity),
  );

  // ============================================================================
  // Creator Payout Accounts
  // ============================================================================

  fastify.post<{ Body: CreatePayoutAccountInput }>(
    '/api/v1/payout-accounts',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description:
          'Registers an encrypted Bank Account or UPI VPA payout destination for the signed-in user',
        tags: ['Payouts'],
        security: [{ bearerAuth: [] }],
        body: CreatePayoutAccountInputSchema,
        response: {
          201: PayoutAccountResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const created = await service.createPayoutAccount(request.user.id, request.body);
      return reply.status(201).send(created);
    },
  );

  fastify.get(
    '/api/v1/payout-accounts',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists masked payout accounts owned by the signed-in user',
        tags: ['Payouts'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(PayoutAccountResponseSchema),
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(await service.listMyPayoutAccounts(request.user.id));
    },
  );

  fastify.delete<{ Params: IdParam }>(
    '/api/v1/payout-accounts/:id',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Deactivates a creator payout account',
        tags: ['Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          204: Type.Null(),
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      await service.deletePayoutAccount(request.user.id, request.params.id);
      return reply.status(204).send();
    },
  );

  // ============================================================================
  // Creator Wallet Summary & Withdrawal Requests
  // ============================================================================

  fastify.get(
    '/api/v1/payouts/summary',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description:
          'Computes withdrawable creator balance, cooling-period holds, and payout limits from ledger',
        tags: ['Payouts'],
        security: [{ bearerAuth: [] }],
        response: {
          200: PayoutWalletSummaryResponseSchema,
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(await service.getWalletSummary(request.user.id));
    },
  );

  fastify.post<{ Body: CreatePayoutRequestInput }>(
    '/api/v1/payouts/request',
    {
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'payout-request',
          max: 10,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
      ],
      schema: {
        description:
          'Requests a creator withdrawal against verified withdrawable balance into dual-approval queue',
        tags: ['Payouts'],
        security: [{ bearerAuth: [] }],
        body: CreatePayoutRequestInputSchema,
        response: {
          201: PayoutRequestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const created = await service.requestPayout(request.user.id, request.body);
      return reply.status(201).send(created);
    },
  );

  fastify.get(
    '/api/v1/payouts/me',
    {
      preHandler: [fastify.authenticate],
      schema: {
        description: 'Lists payout withdrawal requests for the signed-in creator',
        tags: ['Payouts'],
        security: [{ bearerAuth: [] }],
        response: {
          200: Type.Array(PayoutRequestResponseSchema),
          401: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(await service.listMyPayoutRequests(request.user.id));
    },
  );

  // ============================================================================
  // Admin KYC Verification & Dual-Approval Payout Queue
  // ============================================================================

  fastify.get<{ Querystring: AdminAccountListQuery }>(
    '/api/v1/admin/payouts/accounts',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['payouts.read', 'payouts.verify']),
      ],
      schema: {
        description: 'Admin: Lists masked creator bank/UPI accounts for KYC verification',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        querystring: AdminAccountListQuerySchema,
        response: {
          200: Type.Array(PayoutAccountResponseSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(await service.adminListPayoutAccounts(request.query.status));
    },
  );

  fastify.get<{ Params: IdParam }>(
    '/api/v1/admin/payouts/accounts/:id/details',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-payout-account-details',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
        fastify.requireAdminPermission(['payouts.read', 'payouts.verify']),
      ],
      schema: {
        description: 'Admin: Returns decrypted Bank/UPI KYC details for verification review',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: Type.Intersect([
            PayoutAccountResponseSchema,
            Type.Object({
              accountNumber: Type.Union([Type.String(), Type.Null()]),
              ifscCode: Type.Union([Type.String(), Type.Null()]),
              vpa: Type.Union([Type.String(), Type.Null()]),
              panNumber: Type.Union([Type.String(), Type.Null()]),
              verifiedByAdminId: Type.Union([Type.String(), Type.Null()]),
              verifiedAt: Type.Union([Type.String(), Type.Null()]),
              creatorUserId: Type.String(),
            }),
          ]),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const details = await service.adminGetPayoutAccountDetails(
        request.user.id,
        request.params.id,
      );
      return reply.status(200).send(details);
    },
  );

  fastify.post<{ Params: IdParam; Body: AdminVerifyPayoutAccountInput }>(
    '/api/v1/admin/payouts/accounts/:id/verify',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-payout-verify',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
        fastify.requireAdminPermission('payouts.verify'),
      ],
      schema: {
        description:
          'Admin: Verifies/rejects a creator payout account and provisions RazorpayX Contact/Fund Account',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: AdminVerifyPayoutAccountInputSchema,
        response: {
          200: PayoutAccountResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.adminVerifyPayoutAccount(
        request.user.id,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(updated);
    },
  );

  fastify.get(
    '/api/v1/admin/payouts/summary',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-payouts-summary',
          max: 60,
          windowSeconds: 60,
          onRedisFailure: 'bounded-fallback',
          fallbackMax: 30,
        }),
        fastify.requireAdminPermission(['payouts.read', 'payouts.approve']),
      ],
      schema: {
        description: 'Admin: Returns aggregate payout queue metrics and RazorpayX business balance',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        response: {
          200: AdminPayoutSummaryResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (_request, reply) => {
      return reply.status(200).send(await service.adminGetPayoutSummary());
    },
  );

  fastify.get<{ Querystring: AdminPayoutListQuery }>(
    '/api/v1/admin/payouts',
    {
      preHandler: [
        fastify.authenticate,
        fastify.requireAdminPermission(['payouts.read', 'payouts.approve']),
      ],
      schema: {
        description: 'Admin: Lists creator payout requests filtered by approval/settlement status',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        querystring: AdminPayoutListQuerySchema,
        response: {
          200: Type.Array(PayoutRequestResponseSchema),
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      return reply.status(200).send(await service.adminListPayoutRequests(request.query.status));
    },
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/admin/payouts/:id/approve-stage-1',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('payouts.approve')],
      schema: {
        description: 'Admin Stage 1: Records first approval for dual-control creator payout',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: PayoutRequestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.approveStage1(request.user.id, request.params.id);
      return reply.status(200).send(updated);
    },
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/admin/payouts/:id/approve-stage-2',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('payouts.approve')],
      schema: {
        description:
          'Admin Stage 2: Verifies distinct second admin, debits payable ledger, and dispatches RazorpayX payout',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: PayoutRequestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.approveStage2AndDispatch(request.user.id, request.params.id);
      return reply.status(200).send(updated);
    },
  );

  fastify.post<{ Params: IdParam; Body: AdminRejectPayoutInput }>(
    '/api/v1/admin/payouts/:id/reject',
    {
      preHandler: [fastify.authenticate, fastify.requireAdminPermission('payouts.approve')],
      schema: {
        description: 'Admin: Rejects/cancels a pending creator payout request before dispatch',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        body: AdminRejectPayoutInputSchema,
        response: {
          200: PayoutRequestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.adminRejectPayout(
        request.user.id,
        request.params.id,
        request.body,
      );
      return reply.status(200).send(updated);
    },
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/admin/payouts/:id/retry',
    {
      config: { rateLimit: { max: 20, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-payout-retry',
          max: 20,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
        fastify.requireAdminPermission('payouts.approve'),
      ],
      schema: {
        description: 'Admin: Resets a FAILED payout request back to PENDING_REVIEW for re-approval',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: PayoutRequestResponseSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.adminRetryPayout(request.user.id, request.params.id);
      return reply.status(200).send(updated);
    },
  );

  fastify.post<{ Params: IdParam }>(
    '/api/v1/admin/payouts/:id/reconcile',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      preHandler: [
        fastify.authenticate,
        fastify.rateLimit({
          endpoint: 'admin-payout-reconcile',
          max: 30,
          windowSeconds: 60,
          onRedisFailure: 'fail-closed',
        }),
        fastify.requireAdminPermission('payouts.approve'),
      ],
      schema: {
        description:
          'Admin: Polls live RazorpayX status for a QUEUED/PROCESSING payout and settles or reverses ledger',
        tags: ['Admin Payouts'],
        security: [{ bearerAuth: [] }],
        params: IdParamSchema,
        response: {
          200: PayoutRequestResponseSchema,
          400: ProblemDetailsSchema,
          401: ProblemDetailsSchema,
          403: ProblemDetailsSchema,
          404: ProblemDetailsSchema,
          409: ProblemDetailsSchema,
        },
      },
    },
    async (request, reply) => {
      const updated = await service.adminReconcilePayout(request.user.id, request.params.id);
      return reply.status(200).send(updated);
    },
  );
};
