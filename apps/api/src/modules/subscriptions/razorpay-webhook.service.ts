import crypto from 'node:crypto';
import { getPrismaClient, type Prisma, type PrismaClient } from '@creatorconnect/database';
import { canonicalJsonStringify, generateUuidV7 } from '@creatorconnect/utils';
import {
  ConflictError,
  NotFoundError,
  WebhookSignatureVerificationError,
} from '../../errors/app-error.js';
import {
  entitlementService,
  type EntitlementService,
} from '../entitlements/entitlements.service.js';
import {
  monetizationSettingsService,
  type MonetizationSettingsService,
} from '../monetization/monetization-settings.service.js';
import { couponsService, type CouponsService } from './coupons.service.js';
import { razorpayGatewayService, type RazorpayGatewayService } from './razorpay-gateway.service.js';
import { generateSubscriptionInvoiceNumber } from './subscriptions.service.js';

export type PayoutWebhookHandler = (
  tx: Prisma.TransactionClient,
  eventType: string,
  payload: any,
) => Promise<void>;

export class RazorpayWebhookService {
  private payoutHandler: PayoutWebhookHandler | null = null;

  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly gateway: RazorpayGatewayService = razorpayGatewayService,
    private readonly coupons: CouponsService = couponsService,
    private readonly entitlements: EntitlementService = entitlementService,
    private readonly settingsSvc: MonetizationSettingsService = monetizationSettingsService,
  ) {}

  public registerPayoutHandler(handler: PayoutWebhookHandler): void {
    this.payoutHandler = handler;
  }

  public async ingestWebhook(params: {
    rawBody: string;
    signature: string;
    eventIdHeader?: string | undefined;
    secretOverride?: string | undefined;
  }): Promise<{ received: boolean; eventId: string; status: string }> {
    const signatureValid = this.gateway.verifyWebhookSignature(
      params.rawBody,
      params.signature,
      params.secretOverride,
    );

    let parsed: any = {};
    try {
      parsed = params.rawBody ? JSON.parse(params.rawBody) : {};
    } catch {
      parsed = {};
    }

    const payloadHash = crypto
      .createHash('sha256')
      .update(params.rawBody || '')
      .digest('hex');
    const eventType = String(parsed.event || 'unknown');
    const eventId =
      params.eventIdHeader?.trim() ||
      (typeof parsed.id === 'string' && parsed.id) ||
      `rzp_hash_${payloadHash.slice(0, 24)}`;

    if (!signatureValid) {
      await this.prisma.webhookEventLog
        .upsert({
          where: { eventId },
          update: {
            signatureValid: false,
            status: 'FAILED',
            attemptCount: { increment: 1 },
            lastError: 'Invalid HMAC-SHA256 webhook signature',
          },
          create: {
            id: generateUuidV7(),
            provider: 'RAZORPAY',
            eventId,
            eventType,
            signatureValid: false,
            payloadHash,
            rawPayload: parsed,
            status: 'FAILED',
            attemptCount: 1,
            lastError: 'Invalid HMAC-SHA256 webhook signature',
          },
        })
        .catch(() => {});
      throw new WebhookSignatureVerificationError('Invalid Razorpay webhook signature.');
    }

    // Deduplicate & process atomically
    const touchedUserIds = new Set<string>();
    const result = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.webhookEventLog.findUnique({ where: { eventId } });

      if (existing) {
        const existingNormalizedHash = crypto
          .createHash('sha256')
          .update(canonicalJsonStringify(existing.rawPayload))
          .digest('hex');
        const incomingNormalizedHash = crypto
          .createHash('sha256')
          .update(canonicalJsonStringify(parsed))
          .digest('hex');

        if (existingNormalizedHash !== incomingNormalizedHash) {
          await this.settingsSvc.recordAudit(
            {
              action: 'WEBHOOK_PAYLOAD_CONFLICT',
              entityType: 'WebhookEventLog',
              entityId: existing.id,
              afterJson: { eventId, eventType },
            },
            tx,
          );
          return { received: true, eventId, status: 'PAYLOAD_MISMATCH_ANOMALY' };
        }

        if (existing.status === 'PROCESSED') {
          return { received: true, eventId, status: 'ALREADY_PROCESSED' };
        }

        await tx.webhookEventLog.update({
          where: { id: existing.id },
          data: { status: 'PROCESSING', attemptCount: { increment: 1 } },
        });
      } else {
        await tx.webhookEventLog.create({
          data: {
            id: generateUuidV7(),
            provider: 'RAZORPAY',
            eventId,
            eventType,
            signatureValid: true,
            payloadHash,
            rawPayload: parsed,
            status: 'PROCESSING',
            attemptCount: 1,
          },
        });
      }

      const impactedUsers = await this.dispatchEvent(tx, eventType, parsed);
      for (const uid of impactedUsers) touchedUserIds.add(uid);

      await tx.webhookEventLog.update({
        where: { eventId },
        data: {
          status: 'PROCESSED',
          lastError: null,
          processedAt: new Date(),
        },
      });

      return { received: true, eventId, status: 'PROCESSED' };
    });

    for (const uid of touchedUserIds) {
      await this.entitlements.invalidateUserCache(uid);
    }

    return result;
  }

  public async adminListWebhookEvents(limit = 50) {
    const safeLimit = Math.min(Math.max(Number.isFinite(limit) ? limit : 50, 1), 100);
    const logs = await this.prisma.webhookEventLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });
    return logs.map((log) => ({
      id: log.id,
      provider: log.provider,
      eventType: log.eventType,
      externalEventId: log.eventId,
      status: log.status,
      attempts: log.attemptCount,
      errorMessage: log.lastError ?? null,
      payload: log.rawPayload,
      receivedAt: log.createdAt.toISOString(),
      createdAt: log.createdAt.toISOString(),
    }));
  }

  public async adminRetryWebhookEvent(adminUserId: string, webhookLogId: string) {
    const existing = await this.prisma.webhookEventLog.findUnique({
      where: { id: webhookLogId },
    });
    if (!existing) {
      throw new NotFoundError('Webhook event log not found.');
    }
    if (existing.status === 'PROCESSED') {
      throw new ConflictError('Webhook event has already been processed.');
    }

    const touchedUserIds = new Set<string>();
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.webhookEventLog.update({
          where: { id: existing.id },
          data: { status: 'PROCESSING', attemptCount: { increment: 1 } },
        });

        const impactedUsers = await this.dispatchEvent(tx, existing.eventType, existing.rawPayload);
        for (const uid of impactedUsers) touchedUserIds.add(uid);

        await tx.webhookEventLog.update({
          where: { id: existing.id },
          data: {
            status: 'PROCESSED',
            lastError: null,
            processedAt: new Date(),
          },
        });

        await this.settingsSvc.recordAudit(
          {
            actorUserId: adminUserId,
            actorRole: 'ADMIN',
            action: 'WEBHOOK_EVENT_RETRIED',
            entityType: 'WebhookEventLog',
            entityId: existing.id,
            afterJson: { eventId: existing.eventId, eventType: existing.eventType },
          },
          tx,
        );
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Webhook retry dispatch failed';
      await this.prisma.webhookEventLog
        .update({
          where: { id: existing.id },
          data: {
            status: 'FAILED',
            attemptCount: { increment: 1 },
            lastError: msg.slice(0, 1000),
          },
        })
        .catch(() => {});
      throw err;
    }

    for (const uid of touchedUserIds) {
      await this.entitlements.invalidateUserCache(uid);
    }

    return { received: true, eventId: existing.eventId, status: 'PROCESSED' };
  }

  public async dispatchEvent(
    tx: Prisma.TransactionClient,
    eventType: string,
    payload: any,
  ): Promise<string[]> {
    const affectedUsers: string[] = [];
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const subEntity = payload?.payload?.subscription?.entity;
    const refundEntity = payload?.payload?.refund?.entity;
    const payoutEntity = payload?.payload?.payout?.entity;

    const now = new Date();

    // 1. Payouts (RazorpayX)
    if (eventType.startsWith('payout.') && this.payoutHandler) {
      await this.payoutHandler(tx, eventType, payoutEntity || payload?.payload);
      return affectedUsers;
    }

    // 2. Payment Captured / Order Paid -> Activate Prepaid Subscription Payment
    if (eventType === 'payment.captured' || eventType === 'order.paid') {
      const rzpOrderId: string | undefined = paymentEntity?.order_id || orderEntity?.id;
      const rzpPaymentId: string | undefined = paymentEntity?.id;

      if (rzpOrderId) {
        const subPay = await tx.subscriptionPayment.findFirst({
          where: { razorpayOrderId: rzpOrderId },
          include: {
            subscription: {
              include: { planVersion: true },
            },
          },
        });

        if (subPay && subPay.status !== 'CAPTURED') {
          await tx.subscriptionPayment.update({
            where: { id: subPay.id },
            data: {
              status: 'CAPTURED',
              ...(rzpPaymentId ? { razorpayPaymentId: rzpPaymentId } : {}),
              paidAt: now,
              invoiceNumber: subPay.invoiceNumber || generateSubscriptionInvoiceNumber(now),
            },
          });

          const sub = subPay.subscription;
          const periodEnd = new Date(now.getTime() + sub.planVersion.durationDays * 86_400_000);
          const hasTrial = Boolean(sub.trialEndsAt && sub.trialEndsAt > now);

          await tx.userSubscription.update({
            where: { id: sub.id },
            data: {
              status: hasTrial ? 'TRIALING' : 'ACTIVE',
              currentPeriodStart: now,
              currentPeriodEnd:
                sub.trialEndsAt && sub.trialEndsAt > periodEnd ? sub.trialEndsAt : periodEnd,
              graceEndsAt: null,
              metadataJson: { activatedByWebhook: eventType },
            },
          });

          await this.coupons.commitReservation(tx, {
            subscriptionId: sub.id,
            orderId: rzpOrderId,
          });

          affectedUsers.push(sub.userId);
        }
      }
      return affectedUsers;
    }

    // 3. Payment Failed -> Release Reserved Coupon & Mark Payment Failed
    if (eventType === 'payment.failed') {
      const rzpOrderId: string | undefined = paymentEntity?.order_id;
      const errDesc: string = paymentEntity?.error_description || 'Payment failed at gateway';
      if (rzpOrderId) {
        const subPay = await tx.subscriptionPayment.findFirst({
          where: { razorpayOrderId: rzpOrderId },
          include: { subscription: true },
        });
        if (subPay && subPay.status === 'CREATED') {
          await tx.subscriptionPayment.update({
            where: { id: subPay.id },
            data: { status: 'FAILED', failureReason: errDesc },
          });

          await this.coupons.releaseReservation(tx, {
            subscriptionId: subPay.subscriptionId,
            orderId: rzpOrderId,
          });
        }
      }
      return affectedUsers;
    }

    // 4. Recurring Subscription Lifecycle Webhooks
    if (eventType.startsWith('subscription.') && subEntity?.id) {
      const sub = await tx.userSubscription.findFirst({
        where: { providerSubscriptionId: subEntity.id },
        include: { planVersion: true },
      });
      if (!sub) return affectedUsers;

      affectedUsers.push(sub.userId);
      const nextPeriodStart = subEntity.current_start
        ? new Date(subEntity.current_start * 1000)
        : now;
      const nextPeriodEnd = subEntity.current_end
        ? new Date(subEntity.current_end * 1000)
        : new Date(now.getTime() + sub.planVersion.durationDays * 86_400_000);

      if (eventType === 'subscription.authenticated' || eventType === 'subscription.activated') {
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: {
            status: 'ACTIVE',
            currentPeriodStart: nextPeriodStart,
            currentPeriodEnd: nextPeriodEnd,
            graceEndsAt: null,
          },
        });
        await this.coupons.commitReservation(tx, { subscriptionId: sub.id });
      } else if (eventType === 'subscription.charged') {
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: {
            status: 'ACTIVE',
            currentPeriodStart: nextPeriodStart,
            currentPeriodEnd: nextPeriodEnd,
            graceEndsAt: null,
          },
        });
        if (paymentEntity?.id) {
          const existingPay = await tx.subscriptionPayment.findFirst({
            where: { razorpayPaymentId: paymentEntity.id },
          });
          if (!existingPay) {
            const paidAmount = Number(paymentEntity.amount || sub.planVersion.pricePaise);
            // Captured Razorpay paymentEntity.amount already includes GST; always extract backwards.
            const { taxPaise } = await this.coupons.calculateGstAndNet({
              discountedPricePaise: paidAmount,
              gstInclusive: true,
              tx,
            });
            await tx.subscriptionPayment.create({
              data: {
                id: generateUuidV7(),
                subscriptionId: sub.id,
                userId: sub.userId,
                grossAmountPaise: paidAmount,
                discountPaise: 0,
                taxPaise,
                netPaidPaise: paidAmount,
                currency: sub.planVersion.currency,
                razorpayPaymentId: paymentEntity.id,
                status: 'CAPTURED',
                paidAt: now,
                invoiceNumber: generateSubscriptionInvoiceNumber(now),
              },
            });
          }
        }
      } else if (eventType === 'subscription.pending') {
        const graceEnd = new Date(
          now.getTime() + Math.max(1, sub.planVersion.gracePeriodDays) * 86_400_000,
        );
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: {
            status: 'GRACE_PERIOD',
            graceEndsAt: graceEnd,
          },
        });
      } else if (eventType === 'subscription.halted') {
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: { status: 'PAST_DUE' },
        });
      } else if (eventType === 'subscription.paused') {
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: { status: 'PAUSED' },
        });
      } else if (eventType === 'subscription.cancelled') {
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: {
            status: 'CANCELLED',
            cancelledAt: now,
            autoRenew: false,
          },
        });
      } else if (eventType === 'subscription.completed') {
        await tx.userSubscription.update({
          where: { id: sub.id },
          data: { status: 'EXPIRED', autoRenew: false },
        });
      }

      return affectedUsers;
    }

    // 5. Subscription Refund Processed
    if (eventType === 'refund.processed' && refundEntity?.payment_id) {
      await tx.subscriptionPayment.updateMany({
        where: { razorpayPaymentId: refundEntity.payment_id },
        data: { status: 'REFUNDED' },
      });
    }

    return affectedUsers;
  }
}

export const razorpayWebhookService = new RazorpayWebhookService();
