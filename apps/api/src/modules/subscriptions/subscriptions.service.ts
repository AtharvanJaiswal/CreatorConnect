import crypto from 'node:crypto';
import {
  getPrismaClient,
  type BillingMode,
  type PrismaClient,
  type SubscriptionPlan,
  type SubscriptionPlanVersion,
  type TargetRole,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type {
  AdminExtendSubscriptionInput,
  AdminGrantSubscriptionInput,
  CancelSubscriptionInput,
  CreatePlanVersionInput,
  CreateSubscriptionCheckoutInput,
  CreateSubscriptionPlanInput,
  SubscriptionCheckoutResponse,
  SubscriptionPaymentDto,
  SubscriptionPlanDto,
  SubscriptionPlanVersionDto,
  UpdatePlanEntitlementsInput,
  UpdateSubscriptionPlanInput,
  UserSubscriptionDto,
} from '@creatorconnect/contracts';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../../errors/app-error.js';
import {
  entitlementService,
  type EntitlementService,
} from '../entitlements/entitlements.service.js';
import {
  monetizationSettingsService,
  type MonetizationSettingsService,
} from '../monetization/monetization-settings.service.js';
import {
  couponsService,
  mapRoleNamesToTargetRoles,
  type CouponsService,
} from './coupons.service.js';
import { razorpayGatewayService, type RazorpayGatewayService } from './razorpay-gateway.service.js';

export function generateSubscriptionInvoiceNumber(now: Date = new Date()): string {
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const suffix = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `CC-SUB-${ym}-${suffix}`;
}

function mapRazorpayPeriod(
  billingCycle: string,
  durationDays: number,
): {
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
} {
  if (billingCycle === 'YEARLY') return { period: 'yearly', interval: 1 };
  if (billingCycle === 'QUARTERLY') return { period: 'monthly', interval: 3 };
  if (billingCycle === 'MONTHLY') return { period: 'monthly', interval: 1 };
  const months = Math.max(1, Math.round(durationDays / 30));
  return { period: 'monthly', interval: months };
}

export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly entitlements: EntitlementService = entitlementService,
    private readonly coupons: CouponsService = couponsService,
    private readonly gateway: RazorpayGatewayService = razorpayGatewayService,
    private readonly settingsSvc: MonetizationSettingsService = monetizationSettingsService,
  ) {}

  // ============================================================================
  // Public & User Subscription Endpoints
  // ============================================================================

  public async listPublicPlans(
    targetRole?: TargetRole,
    callerRoleNames?: readonly string[],
  ): Promise<SubscriptionPlanDto[]> {
    let roleFilter: { in: TargetRole[] } | undefined;
    if (targetRole && targetRole !== 'BOTH') {
      roleFilter = { in: [targetRole, 'BOTH'] as TargetRole[] };
    } else if (!targetRole && callerRoleNames && callerRoleNames.length > 0) {
      const userTargetRoles = mapRoleNamesToTargetRoles(callerRoleNames);
      if (userTargetRoles.size > 0) {
        roleFilter = { in: [...Array.from(userTargetRoles), 'BOTH'] as TargetRole[] };
      }
    }

    const [plans, gstBps] = await Promise.all([
      this.prisma.subscriptionPlan.findMany({
        where: {
          status: 'ACTIVE',
          ...(roleFilter ? { targetRole: roleFilter } : {}),
        },
        orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
        include: {
          versions: {
            where: { isActiveForNewSignups: true },
            orderBy: [{ version: 'desc' }],
            include: {
              entitlements: {
                where: { scope: 'PLAN_OVERRIDE' },
                orderBy: [{ featureKey: 'asc' }],
              },
            },
          },
        },
      }),
      this.settingsSvc.getNumber('platform.tax.gst_on_subscription_bps', 1800),
    ]);

    return plans.map((p) => this.mapPlan(p, Math.max(0, gstBps)));
  }

  public async getMySubscriptions(userId: string): Promise<{
    active: UserSubscriptionDto | null;
    history: UserSubscriptionDto[];
    payments: SubscriptionPaymentDto[];
  }> {
    const [subs, payments] = await Promise.all([
      this.prisma.userSubscription.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }],
        include: { planVersion: { include: { plan: true } } },
      }),
      this.prisma.subscriptionPayment.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }],
        take: 50,
      }),
    ]);

    const now = new Date();
    const activeRow =
      subs.find(
        (s) =>
          (s.status === 'ACTIVE' && s.currentPeriodEnd > now) ||
          (s.status === 'TRIALING' && (!s.trialEndsAt || s.trialEndsAt > now)) ||
          (s.status === 'GRACE_PERIOD' && (!s.graceEndsAt || s.graceEndsAt > now)),
      ) ?? null;

    return {
      active: activeRow ? this.mapUserSubscription(activeRow) : null,
      history: subs.map((s) => this.mapUserSubscription(s)),
      payments: payments.map((p) => this.mapSubscriptionPayment(p)),
    };
  }

  public async checkout(
    userId: string,
    input: CreateSubscriptionCheckoutInput,
    callerRoleNames?: readonly string[],
  ): Promise<SubscriptionCheckoutResponse> {
    const planVersion = await this.prisma.subscriptionPlanVersion.findUnique({
      where: { id: input.planVersionId },
      include: { plan: true },
    });
    if (!planVersion) {
      throw new NotFoundError('Subscription plan version not found.');
    }
    if (planVersion.plan.status !== 'ACTIVE' || !planVersion.isActiveForNewSignups) {
      throw new BadRequestError('Selected subscription plan version is not available for signup.');
    }

    const userTargetRoles = callerRoleNames
      ? mapRoleNamesToTargetRoles(callerRoleNames)
      : await this.coupons.resolveUserTargetRoles(userId);
    if (
      planVersion.plan.targetRole !== 'BOTH' &&
      !userTargetRoles.has(planVersion.plan.targetRole)
    ) {
      throw new ForbiddenError(
        `Your account role is not eligible for ${planVersion.plan.targetRole} subscription plans.`,
      );
    }

    let effectiveBillingMode: BillingMode =
      input.preferredBillingMode && planVersion.billingMode === 'HYBRID'
        ? input.preferredBillingMode
        : planVersion.billingMode === 'HYBRID'
          ? 'PREPAID_ORDER'
          : planVersion.billingMode;

    // 1. Atomic coupon & checkout evaluation + DB reservation/creation inside tx
    const subId = generateUuidV7();
    const paymentId = generateUuidV7();
    const now = new Date();

    const preEvaluated = await this.prisma.$transaction(async (tx) => {
      const pricing = await this.coupons.evaluateCouponForCheckout({
        userId,
        couponCode: input.couponCode,
        plan: planVersion.plan,
        planVersion,
        userTargetRoles,
        lockCouponRow: Boolean(input.couponCode),
        tx,
      });

      if (
        pricing.finalPayablePaise > 0 &&
        effectiveBillingMode === 'RECURRING_MANDATE' &&
        pricing.coupon &&
        !pricing.razorpayOfferId
      ) {
        // Automatically route local-coupon checkouts to PREPAID_ORDER so Razorpay charges the
        // exact remaining discounted finalPayablePaise instead of full rzpPlanId price.
        effectiveBillingMode = 'PREPAID_ORDER';
      }

      const totalTrialDays = planVersion.trialDays + pricing.bonusTrialDays;
      const periodEnd = new Date(now.getTime() + planVersion.durationDays * 86_400_000);
      const trialEnd =
        totalTrialDays > 0 ? new Date(now.getTime() + totalTrialDays * 86_400_000) : null;

      // Immediate activation if 100%-off coupon or free trial / zero price
      if (pricing.finalPayablePaise === 0) {
        const provider = pricing.coupon ? 'COUPON_100' : 'FREE_TRIAL';
        const status = totalTrialDays > 0 ? 'TRIALING' : 'ACTIVE';

        const sub = await tx.userSubscription.create({
          data: {
            id: subId,
            userId,
            planVersionId: planVersion.id,
            status,
            provider,
            trialStartsAt: totalTrialDays > 0 ? now : null,
            trialEndsAt: trialEnd,
            currentPeriodStart: now,
            currentPeriodEnd: trialEnd && trialEnd > periodEnd ? trialEnd : periodEnd,
            appliedCouponId: pricing.coupon?.id ?? null,
            autoRenew: false,
            metadataJson: { activatedVia: 'zero_payable_checkout' },
          },
        });

        await tx.subscriptionPayment.create({
          data: {
            id: paymentId,
            subscriptionId: sub.id,
            userId,
            grossAmountPaise: pricing.basePricePaise,
            discountPaise: pricing.discountPaise,
            taxPaise: pricing.taxPaise,
            netPaidPaise: 0,
            currency: planVersion.currency,
            status: 'CAPTURED',
            paidAt: now,
            invoiceNumber: generateSubscriptionInvoiceNumber(now),
          },
        });

        if (pricing.coupon) {
          await this.coupons.reserveCouponRedemption(tx, {
            couponId: pricing.coupon.id,
            userId,
            subscriptionId: sub.id,
            discountPaise: pricing.discountPaise,
            commitImmediately: true,
          });
        }

        await this.settingsSvc.recordAudit(
          {
            actorUserId: userId,
            actorRole: 'USER',
            action: 'SUBSCRIPTION_ACTIVATED_FREE_OR_COUPON_100',
            entityType: 'UserSubscription',
            entityId: sub.id,
            afterJson: sub,
          },
          tx,
        );

        return {
          activatedImmediately: true as const,
          sub,
          pricing,
        };
      }

      return {
        activatedImmediately: false as const,
        pricing,
        totalTrialDays,
        periodEnd,
        trialEnd,
      };
    });

    if (preEvaluated.activatedImmediately) {
      await this.entitlements.invalidateUserCache(userId);
      return {
        activatedImmediately: true,
        subscriptionId: preEvaluated.sub.id,
        status: preEvaluated.sub.status,
        billingMode: effectiveBillingMode,
        provider: preEvaluated.sub.provider,
        razorpayOrderId: null,
        razorpaySubscriptionId: null,
        razorpayKeyId: null,
        razorpayOfferId: preEvaluated.pricing.razorpayOfferId,
        grossAmountPaise: preEvaluated.pricing.basePricePaise,
        discountPaise: preEvaluated.pricing.discountPaise,
        taxPaise: preEvaluated.pricing.taxPaise,
        finalPayablePaise: 0,
        currency: planVersion.currency,
      };
    }

    // 2. Paid Checkout: Call Razorpay OUTSIDE DB transaction
    const { pricing, totalTrialDays, periodEnd, trialEnd } = preEvaluated;
    let razorpayOrderId: string | null = null;
    let razorpaySubscriptionId: string | null = null;
    const keyId = this.gateway.getPublicKeyId();

    if (effectiveBillingMode === 'RECURRING_MANDATE') {
      let rzpPlanId = planVersion.razorpayPlanId;
      if (!rzpPlanId) {
        const mapped = mapRazorpayPeriod(planVersion.billingCycle, planVersion.durationDays);
        const createdPlan = await this.gateway.createPlan({
          period: mapped.period,
          interval: mapped.interval,
          name: `${planVersion.plan.name} v${planVersion.version}`,
          amountPaise: planVersion.pricePaise,
          currency: planVersion.currency,
        });
        rzpPlanId = createdPlan.razorpayPlanId;
        await this.prisma.subscriptionPlanVersion.update({
          where: { id: planVersion.id },
          data: { razorpayPlanId: rzpPlanId },
        });
      }

      const subRes = await this.gateway.createSubscription({
        razorpayPlanId: rzpPlanId,
        totalCount: planVersion.billingCycle === 'YEARLY' ? 10 : 120,
        offerId: pricing.razorpayOfferId,
        notes: {
          subscriptionId: subId,
          userId,
          planVersionId: planVersion.id,
        },
      });
      razorpaySubscriptionId = subRes.razorpaySubscriptionId;
    } else {
      const orderRes = await this.gateway.createOrder({
        amountPaise: pricing.finalPayablePaise,
        currency: planVersion.currency,
        receipt: paymentId,
        notes: {
          subscriptionId: subId,
          userId,
          planVersionId: planVersion.id,
          ...(pricing.coupon ? { couponCode: pricing.coupon.code } : {}),
        },
      });
      razorpayOrderId = orderRes.razorpayOrderId;
    }

    // 3. Persist pending PAUSED subscription (no entitlements granted until webhook captures!) + coupon reservation
    const providerType = this.gateway.isMockMode() ? 'MOCK' : 'RAZORPAY';
    try {
      await this.prisma.$transaction(async (tx) => {
        if (pricing.coupon) {
          // Re-verify under lock right before commit to eliminate TOCTOU race
          await this.coupons.evaluateCouponForCheckout({
            userId,
            couponCode: pricing.coupon.code,
            plan: planVersion.plan,
            planVersion,
            userTargetRoles,
            lockCouponRow: true,
            tx,
          });
        }

        await tx.userSubscription.create({
          data: {
            id: subId,
            userId,
            planVersionId: planVersion.id,
            status: 'PAUSED',
            provider: providerType,
            providerSubscriptionId: razorpaySubscriptionId,
            trialStartsAt: totalTrialDays > 0 ? now : null,
            trialEndsAt: trialEnd,
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            appliedCouponId: pricing.coupon?.id ?? null,
            autoRenew: effectiveBillingMode === 'RECURRING_MANDATE',
            metadataJson: { awaitingInitialCapture: true },
          },
        });

        await tx.subscriptionPayment.create({
          data: {
            id: paymentId,
            subscriptionId: subId,
            userId,
            grossAmountPaise: pricing.basePricePaise,
            discountPaise: pricing.discountPaise,
            taxPaise: pricing.taxPaise,
            netPaidPaise: pricing.finalPayablePaise,
            currency: planVersion.currency,
            razorpayOrderId,
            status: 'CREATED',
          },
        });

        if (pricing.coupon) {
          await this.coupons.reserveCouponRedemption(tx, {
            couponId: pricing.coupon.id,
            userId,
            subscriptionId: subId,
            orderId: razorpayOrderId ?? razorpaySubscriptionId,
            discountPaise: pricing.discountPaise,
            commitImmediately: false,
          });
        }
      });
    } catch (err) {
      throw err;
    }

    return {
      activatedImmediately: false,
      subscriptionId: subId,
      status: 'PAUSED',
      billingMode: effectiveBillingMode,
      provider: providerType,
      razorpayOrderId,
      razorpaySubscriptionId,
      razorpayKeyId: keyId,
      razorpayOfferId: pricing.razorpayOfferId,
      grossAmountPaise: pricing.basePricePaise,
      discountPaise: pricing.discountPaise,
      taxPaise: pricing.taxPaise,
      finalPayablePaise: pricing.finalPayablePaise,
      currency: planVersion.currency,
    };
  }

  public async abortCheckout(userId: string, subscriptionId: string): Promise<UserSubscriptionDto> {
    const sub = await this.prisma.userSubscription.findUnique({
      where: { id: subscriptionId },
      include: {
        planVersion: { include: { plan: true } },
        payments: { orderBy: [{ createdAt: 'desc' }] },
      },
    });
    if (!sub || sub.userId !== userId) {
      throw new NotFoundError('Subscription checkout not found.');
    }

    const hasCapturedPayment = sub.payments.some((p) => p.status === 'CAPTURED');
    if (
      hasCapturedPayment ||
      sub.status === 'ACTIVE' ||
      sub.status === 'TRIALING' ||
      sub.status === 'GRACE_PERIOD'
    ) {
      throw new ConflictError('Cannot abort an already activated or captured subscription.');
    }

    if (sub.status === 'CANCELLED') {
      return this.mapUserSubscription(sub);
    }

    const now = new Date();
    const aborted = await this.prisma.$transaction(async (tx) => {
      await tx.subscriptionPayment.updateMany({
        where: { subscriptionId: sub.id, status: 'CREATED' },
        data: {
          status: 'FAILED',
          failureReason: 'Checkout cancelled or failed before payment capture',
        },
      });

      const next = await tx.userSubscription.update({
        where: { id: sub.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: now,
          autoRenew: false,
          cancelReason: 'Checkout aborted before payment completion',
        },
        include: { planVersion: { include: { plan: true } } },
      });

      await this.coupons.releaseReservation(tx, { subscriptionId: sub.id });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: userId,
          actorRole: 'USER',
          action: 'SUBSCRIPTION_CHECKOUT_ABORTED',
          entityType: 'UserSubscription',
          entityId: sub.id,
          afterJson: { status: 'CANCELLED' },
        },
        tx,
      );

      return next;
    });

    return this.mapUserSubscription(aborted);
  }

  public async cancelMySubscription(
    userId: string,
    subscriptionId: string,
    input: CancelSubscriptionInput,
  ): Promise<UserSubscriptionDto> {
    const sub = await this.prisma.userSubscription.findUnique({
      where: { id: subscriptionId },
      include: { planVersion: { include: { plan: true } } },
    });
    if (!sub || sub.userId !== userId) {
      throw new NotFoundError('Subscription not found.');
    }

    const immediate = Boolean(input.immediate);
    if (sub.providerSubscriptionId && sub.provider === 'RAZORPAY') {
      await this.gateway.cancelSubscription(sub.providerSubscriptionId, !immediate);
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.userSubscription.update({
        where: { id: sub.id },
        data: {
          cancelAtPeriodEnd: !immediate,
          autoRenew: false,
          ...(immediate ? { status: 'CANCELLED', cancelledAt: now } : {}),
          cancelReason: input.reason ?? 'Cancelled by subscriber',
        },
        include: { planVersion: { include: { plan: true } } },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: userId,
          actorRole: 'USER',
          action: immediate
            ? 'SUBSCRIPTION_CANCELLED_IMMEDIATE'
            : 'SUBSCRIPTION_CANCEL_AT_PERIOD_END',
          entityType: 'UserSubscription',
          entityId: sub.id,
          beforeJson: sub,
          afterJson: next,
          reason: input.reason ?? null,
        },
        tx,
      );

      return next;
    });

    if (immediate) {
      await this.entitlements.invalidateUserCache(userId);
    }

    return this.mapUserSubscription(updated);
  }

  // ============================================================================
  // Admin Plan, Versioning, Entitlements & Subscriber Operations
  // ============================================================================

  public async adminListPlans(): Promise<SubscriptionPlanDto[]> {
    const plans = await this.prisma.subscriptionPlan.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      include: {
        versions: {
          orderBy: [{ version: 'desc' }],
          include: {
            entitlements: {
              where: { scope: 'PLAN_OVERRIDE' },
              orderBy: [{ featureKey: 'asc' }],
            },
          },
        },
      },
    });
    return plans.map((p) => this.mapPlan(p));
  }

  public async createPlan(
    adminUserId: string,
    input: CreateSubscriptionPlanInput,
  ): Promise<SubscriptionPlanDto> {
    const existing = await this.prisma.subscriptionPlan.findUnique({ where: { code: input.code } });
    if (existing) {
      throw new ConflictError(`Subscription plan '${input.code}' already exists.`);
    }

    const plan = await this.prisma.$transaction(async (tx) => {
      const created = await tx.subscriptionPlan.create({
        data: {
          id: generateUuidV7(),
          code: input.code.trim(),
          name: input.name.trim(),
          description: input.description ?? null,
          targetRole: input.targetRole,
          status: input.status ?? 'DRAFT',
          displayOrder: input.displayOrder ?? 0,
          badgeText: input.badgeText ?? null,
          isPopular: input.isPopular ?? false,
        },
        include: { versions: true },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'SUBSCRIPTION_PLAN_CREATED',
          entityType: 'SubscriptionPlan',
          entityId: created.id,
          afterJson: created,
        },
        tx,
      );

      return created;
    });

    return this.mapPlan(plan);
  }

  public async updatePlan(
    adminUserId: string,
    planId: string,
    input: UpdateSubscriptionPlanInput,
  ): Promise<SubscriptionPlanDto> {
    const existing = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
      include: { versions: { include: { entitlements: true } } },
    });
    if (!existing) {
      throw new NotFoundError('Subscription plan not found.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.subscriptionPlan.update({
        where: { id: planId },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.targetRole !== undefined ? { targetRole: input.targetRole } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.displayOrder !== undefined ? { displayOrder: input.displayOrder } : {}),
          ...(input.badgeText !== undefined ? { badgeText: input.badgeText } : {}),
          ...(input.isPopular !== undefined ? { isPopular: input.isPopular } : {}),
        },
        include: {
          versions: {
            orderBy: [{ version: 'desc' }],
            include: { entitlements: { where: { scope: 'PLAN_OVERRIDE' } } },
          },
        },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'SUBSCRIPTION_PLAN_UPDATED',
          entityType: 'SubscriptionPlan',
          entityId: planId,
          beforeJson: existing,
          afterJson: next,
          reason: input.reason ?? null,
        },
        tx,
      );

      return next;
    });

    await this.entitlements.bumpCacheVersion();
    return this.mapPlan(updated);
  }

  public async createPlanVersion(
    adminUserId: string,
    planId: string,
    input: CreatePlanVersionInput,
  ): Promise<SubscriptionPlanVersionDto> {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
      include: { versions: { orderBy: [{ version: 'desc' }], take: 1 } },
    });
    if (!plan) {
      throw new NotFoundError('Subscription plan not found.');
    }

    const nextVersionNumber = (plan.versions[0]?.version ?? 0) + 1;
    const billingMode = input.billingMode ?? 'PREPAID_ORDER';
    const currency = input.currency ?? 'INR';

    let razorpayPlanId: string | null = null;
    const syncEnabled = await this.settingsSvc.getBoolean(
      'platform.subscriptions.razorpay_sync_enabled',
      false,
    );
    if (input.syncToRazorpay || (syncEnabled && billingMode !== 'PREPAID_ORDER')) {
      const mapped = mapRazorpayPeriod(input.billingCycle, input.durationDays);
      const rzp = await this.gateway.createPlan({
        period: mapped.period,
        interval: mapped.interval,
        name: `${plan.name} v${nextVersionNumber}`,
        amountPaise: input.pricePaise,
        currency,
      });
      razorpayPlanId = rzp.razorpayPlanId;
    }

    const version = await this.prisma.$transaction(async (tx) => {
      if (input.entitlements && input.entitlements.length > 0) {
        const defs = await tx.featureDefinition.findMany({
          where: { key: { in: input.entitlements.map((e) => e.featureKey) } },
          select: { key: true },
        });
        if (defs.length !== new Set(input.entitlements.map((e) => e.featureKey)).size) {
          throw new BadRequestError('One or more featureKey values are unknown.');
        }
      }

      // Mark older versions for this billingCycle inactive for NEW signups; active subscribers stay untouched!
      await tx.subscriptionPlanVersion.updateMany({
        where: {
          planId,
          billingCycle: input.billingCycle,
          isActiveForNewSignups: true,
        },
        data: {
          isActiveForNewSignups: false,
          effectiveTo: new Date(),
        },
      });

      const created = await tx.subscriptionPlanVersion.create({
        data: {
          id: generateUuidV7(),
          planId,
          version: nextVersionNumber,
          billingCycle: input.billingCycle,
          durationDays: input.durationDays,
          pricePaise: input.pricePaise,
          currency,
          billingMode,
          trialDays: input.trialDays ?? 0,
          gracePeriodDays: input.gracePeriodDays ?? 3,
          razorpayPlanId,
          gstInclusive: input.gstInclusive ?? true,
          isActiveForNewSignups: true,
        },
      });

      if (input.entitlements && input.entitlements.length > 0) {
        await tx.planEntitlement.createMany({
          data: input.entitlements.map((ent) => ({
            id: generateUuidV7(),
            scope: 'PLAN_OVERRIDE' as const,
            planVersionId: created.id,
            featureKey: ent.featureKey,
            targetRole: (ent.targetRole as TargetRole | undefined) || plan.targetRole,
            value: ent.value,
          })),
        });
      }

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'SUBSCRIPTION_PLAN_VERSION_CREATED',
          entityType: 'SubscriptionPlanVersion',
          entityId: created.id,
          afterJson: created,
        },
        tx,
      );

      return tx.subscriptionPlanVersion.findUniqueOrThrow({
        where: { id: created.id },
        include: { entitlements: { where: { scope: 'PLAN_OVERRIDE' } } },
      });
    });

    await this.entitlements.bumpCacheVersion();
    return this.mapPlanVersion(version);
  }

  public async updatePlanVersionEntitlements(
    adminUserId: string,
    planVersionId: string,
    input: UpdatePlanEntitlementsInput,
  ): Promise<SubscriptionPlanVersionDto> {
    const version = await this.prisma.subscriptionPlanVersion.findUnique({
      where: { id: planVersionId },
      include: { plan: true, entitlements: { where: { scope: 'PLAN_OVERRIDE' } } },
    });
    if (!version) {
      throw new NotFoundError('Subscription plan version not found.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.entitlements.length > 0) {
        const featureKeys = Array.from(new Set(input.entitlements.map((e) => e.featureKey)));
        const [defs, existingRows] = await Promise.all([
          tx.featureDefinition.findMany({
            where: { key: { in: featureKeys } },
            select: { key: true },
          }),
          tx.planEntitlement.findMany({
            where: {
              scope: 'PLAN_OVERRIDE',
              planVersionId,
              featureKey: { in: featureKeys },
            },
          }),
        ]);

        const validKeys = new Set(defs.map((d) => d.key));
        for (const ent of input.entitlements) {
          if (!validKeys.has(ent.featureKey)) {
            throw new BadRequestError(`Unknown featureKey '${ent.featureKey}'.`);
          }
        }

        const existingByKey = new Map(existingRows.map((row) => [row.featureKey, row]));
        const toCreate: Array<{
          id: string;
          scope: 'PLAN_OVERRIDE';
          planVersionId: string;
          featureKey: string;
          targetRole: TargetRole;
          value: string;
        }> = [];
        const toUpdate: Array<Promise<unknown>> = [];

        for (const ent of input.entitlements) {
          const existingEnt = existingByKey.get(ent.featureKey);
          if (existingEnt) {
            toUpdate.push(
              tx.planEntitlement.update({
                where: { id: existingEnt.id },
                data: {
                  value: ent.value,
                  ...(ent.targetRole ? { targetRole: ent.targetRole } : {}),
                },
              }),
            );
          } else {
            toCreate.push({
              id: generateUuidV7(),
              scope: 'PLAN_OVERRIDE',
              planVersionId,
              featureKey: ent.featureKey,
              targetRole: ent.targetRole || version.plan.targetRole,
              value: ent.value,
            });
          }
        }

        if (toCreate.length > 0) {
          await tx.planEntitlement.createMany({ data: toCreate });
        }
        if (toUpdate.length > 0) {
          await Promise.all(toUpdate);
        }
      }

      const refreshed = await tx.subscriptionPlanVersion.findUniqueOrThrow({
        where: { id: planVersionId },
        include: { entitlements: { where: { scope: 'PLAN_OVERRIDE' } } },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'PLAN_ENTITLEMENTS_UPDATED',
          entityType: 'SubscriptionPlanVersion',
          entityId: planVersionId,
          beforeJson: version.entitlements,
          afterJson: refreshed.entitlements,
          reason: input.reason ?? null,
        },
        tx,
      );

      return refreshed;
    });

    await this.entitlements.bumpCacheVersion();
    return this.mapPlanVersion(updated);
  }

  public async adminGrantSubscription(
    adminUserId: string,
    input: AdminGrantSubscriptionInput,
  ): Promise<UserSubscriptionDto> {
    const [targetUser, planVersion] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: input.userId }, select: { id: true } }),
      this.prisma.subscriptionPlanVersion.findUnique({
        where: { id: input.planVersionId },
        include: { plan: true },
      }),
    ]);

    if (!targetUser) throw new NotFoundError('Target user not found.');
    if (!planVersion) throw new NotFoundError('Subscription plan version not found.');

    const now = new Date();
    const trialDays = input.trialDaysOverride ?? 0;
    const durationDays = input.durationDaysOverride ?? planVersion.durationDays;
    const periodEnd = new Date(now.getTime() + durationDays * 86_400_000);
    const trialEndsAt = trialDays > 0 ? new Date(now.getTime() + trialDays * 86_400_000) : null;

    const granted = await this.prisma.$transaction(async (tx) => {
      const sub = await tx.userSubscription.create({
        data: {
          id: generateUuidV7(),
          userId: input.userId,
          planVersionId: planVersion.id,
          status: trialDays > 0 ? 'TRIALING' : 'ACTIVE',
          provider: trialDays > 0 ? 'FREE_TRIAL' : 'MANUAL_ADMIN',
          trialStartsAt: trialDays > 0 ? now : null,
          trialEndsAt,
          currentPeriodStart: now,
          currentPeriodEnd: trialEndsAt && trialEndsAt > periodEnd ? trialEndsAt : periodEnd,
          autoRenew: false,
          metadataJson: { grantedByAdminId: adminUserId, reason: input.reason },
        },
        include: { planVersion: { include: { plan: true } } },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'ADMIN_SUBSCRIPTION_GRANTED',
          entityType: 'UserSubscription',
          entityId: sub.id,
          afterJson: sub,
          reason: input.reason,
        },
        tx,
      );

      return sub;
    });

    await this.entitlements.invalidateUserCache(input.userId);
    return this.mapUserSubscription(granted);
  }

  public async adminExtendSubscription(
    adminUserId: string,
    subscriptionId: string,
    input: AdminExtendSubscriptionInput,
  ): Promise<UserSubscriptionDto> {
    const existing = await this.prisma.userSubscription.findUnique({
      where: { id: subscriptionId },
      include: { planVersion: { include: { plan: true } } },
    });
    if (!existing) throw new NotFoundError('Subscription not found.');

    const baseDate =
      existing.currentPeriodEnd > new Date() ? existing.currentPeriodEnd : new Date();
    const extendedEnd = new Date(baseDate.getTime() + input.extendDays * 86_400_000);

    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.userSubscription.update({
        where: { id: subscriptionId },
        data: {
          currentPeriodEnd: extendedEnd,
          status: existing.status === 'EXPIRED' ? 'ACTIVE' : existing.status,
          graceEndsAt: null,
        },
        include: { planVersion: { include: { plan: true } } },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'ADMIN_SUBSCRIPTION_EXTENDED',
          entityType: 'UserSubscription',
          entityId: subscriptionId,
          beforeJson: existing,
          afterJson: next,
          reason: input.reason,
        },
        tx,
      );

      return next;
    });

    await this.entitlements.invalidateUserCache(existing.userId);
    return this.mapUserSubscription(updated);
  }

  public async adminListSubscriptions(limit = 50): Promise<UserSubscriptionDto[]> {
    const rows = await this.prisma.userSubscription.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: Math.min(100, Math.max(1, limit)),
      include: { planVersion: { include: { plan: true } } },
    });
    return rows.map((r) => this.mapUserSubscription(r));
  }

  private mapPlanVersion(
    v: SubscriptionPlanVersion & { entitlements?: any[] },
    gstBps?: number,
  ): SubscriptionPlanVersionDto {
    return {
      id: v.id,
      planId: v.planId,
      version: v.version,
      billingCycle: v.billingCycle,
      durationDays: v.durationDays,
      pricePaise: v.pricePaise,
      currency: v.currency,
      billingMode: v.billingMode,
      trialDays: v.trialDays,
      gracePeriodDays: v.gracePeriodDays,
      razorpayPlanId: v.razorpayPlanId ?? null,
      gstInclusive: v.gstInclusive,
      ...(gstBps !== undefined ? { gstBps } : {}),
      isActiveForNewSignups: v.isActiveForNewSignups,
      effectiveFrom: v.effectiveFrom.toISOString(),
      effectiveTo: v.effectiveTo ? v.effectiveTo.toISOString() : null,
      createdAt: v.createdAt.toISOString(),
      ...(v.entitlements
        ? {
            entitlements: v.entitlements.map((e) => ({
              featureKey: e.featureKey,
              targetRole: e.targetRole,
              value: e.value,
            })),
          }
        : {}),
    };
  }

  private mapPlan(
    p: SubscriptionPlan & { versions: Array<SubscriptionPlanVersion & { entitlements?: any[] }> },
    gstBps?: number,
  ): SubscriptionPlanDto {
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description ?? null,
      targetRole: p.targetRole,
      status: p.status,
      displayOrder: p.displayOrder,
      badgeText: p.badgeText ?? null,
      isPopular: p.isPopular,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      versions: (p.versions || []).map((v) => this.mapPlanVersion(v, gstBps)),
    };
  }

  private mapUserSubscription(s: any): UserSubscriptionDto {
    return {
      id: s.id,
      userId: s.userId,
      planVersionId: s.planVersionId,
      ...(s.planVersion?.plan?.code ? { planCode: s.planVersion.plan.code } : {}),
      ...(s.planVersion?.plan?.name ? { planName: s.planVersion.plan.name } : {}),
      status: s.status,
      provider: s.provider,
      providerSubscriptionId: s.providerSubscriptionId ?? null,
      trialStartsAt: s.trialStartsAt ? s.trialStartsAt.toISOString() : null,
      trialEndsAt: s.trialEndsAt ? s.trialEndsAt.toISOString() : null,
      currentPeriodStart: s.currentPeriodStart.toISOString(),
      currentPeriodEnd: s.currentPeriodEnd.toISOString(),
      graceEndsAt: s.graceEndsAt ? s.graceEndsAt.toISOString() : null,
      cancelAtPeriodEnd: s.cancelAtPeriodEnd,
      cancelledAt: s.cancelledAt ? s.cancelledAt.toISOString() : null,
      cancelReason: s.cancelReason ?? null,
      autoRenew: s.autoRenew,
      createdAt: s.createdAt.toISOString(),
      updatedAt: s.updatedAt.toISOString(),
    };
  }

  private mapSubscriptionPayment(p: any): SubscriptionPaymentDto {
    return {
      id: p.id,
      subscriptionId: p.subscriptionId,
      userId: p.userId,
      grossAmountPaise: p.grossAmountPaise,
      discountPaise: p.discountPaise,
      taxPaise: p.taxPaise,
      netPaidPaise: p.netPaidPaise,
      currency: p.currency,
      razorpayOrderId: p.razorpayOrderId ?? null,
      razorpayPaymentId: p.razorpayPaymentId ?? null,
      status: p.status,
      failureReason: p.failureReason ?? null,
      paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      invoiceNumber: p.invoiceNumber ?? null,
      createdAt: p.createdAt.toISOString(),
    };
  }
}

export const subscriptionsService = new SubscriptionsService();
