import {
  getPrismaClient,
  type Coupon,
  type Prisma,
  type PrismaClient,
  type SubscriptionPlan,
  type SubscriptionPlanVersion,
  type TargetRole,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type {
  CouponDto,
  CouponPreviewInput,
  CouponPreviewResponse,
  CreateCouponInput,
  UpdateCouponInput,
} from '@creatorconnect/contracts';
import {
  BadRequestError,
  ConflictError,
  CouponExhaustedError,
  CouponInvalidError,
  ForbiddenError,
  NotFoundError,
} from '../../errors/app-error.js';
import {
  monetizationSettingsService,
  MonetizationSettingsService,
} from '../monetization/monetization-settings.service.js';

export interface EvaluatedCouponPricing {
  coupon: Coupon | null;
  basePricePaise: number;
  discountPaise: number;
  bonusTrialDays: number;
  taxPaise: number;
  gstBps: number;
  finalPayablePaise: number;
  razorpayOfferId: string | null;
}

export function mapRoleNamesToTargetRoles(roleNames: readonly string[]): Set<TargetRole> {
  const allowed = new Set<TargetRole>();
  for (const raw of roleNames) {
    const upper = raw.trim().toUpperCase();
    if (upper === 'CREATOR' || upper === 'PROFESSIONAL' || upper === 'PODCASTER') {
      allowed.add('CREATOR');
    } else if (upper === 'BRAND') {
      allowed.add('BRAND');
    }
  }
  return allowed;
}

export function userMatchesTargetRole(
  userTargetRoles: Set<TargetRole>,
  requiredRole: TargetRole | null | undefined,
): boolean {
  if (!requiredRole || requiredRole === 'BOTH') {
    return true;
  }
  return userTargetRoles.has(requiredRole);
}

export class CouponsService {
  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly settingsSvc: MonetizationSettingsService = monetizationSettingsService,
  ) {}

  public async resolveUserTargetRoles(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<Set<TargetRole>> {
    const db = tx || this.prisma;
    const rows = await db.userRole.findMany({
      where: { userId },
      include: { role: { select: { name: true } } },
    });
    return mapRoleNamesToTargetRoles(rows.map((r) => r.role.name));
  }

  public async listCoupons(activeOnly?: boolean): Promise<CouponDto[]> {
    const rows = await this.prisma.coupon.findMany({
      where: activeOnly !== undefined ? { isActive: activeOnly } : {},
      orderBy: [{ createdAt: 'desc' }],
    });
    return rows.map(this.mapCoupon);
  }

  public async listPublicCouponsForUser(
    userId: string,
    callerRoleNames?: readonly string[],
  ): Promise<CouponDto[]> {
    const now = new Date();
    const userTargetRoles = callerRoleNames
      ? mapRoleNamesToTargetRoles(callerRoleNames)
      : await this.resolveUserTargetRoles(userId);

    const rows = await this.prisma.coupon.findMany({
      where: {
        isActive: true,
        validFrom: { lte: now },
        OR: [{ validUntil: null }, { validUntil: { gt: now } }],
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    const filtered: Coupon[] = [];
    for (const coupon of rows) {
      if (
        coupon.maxTotalRedemptions !== null &&
        coupon.currentRedemptions >= coupon.maxTotalRedemptions
      ) {
        continue;
      }
      if (!userMatchesTargetRole(userTargetRoles, coupon.applicableTargetRole)) {
        continue;
      }
      filtered.push(coupon);
    }

    return filtered.map(this.mapCoupon);
  }

  public async createCoupon(adminUserId: string, input: CreateCouponInput): Promise<CouponDto> {
    const normalizedCode = input.code.trim().toUpperCase();
    const existing = await this.prisma.coupon.findUnique({ where: { code: normalizedCode } });
    if (existing) {
      throw new ConflictError(`Coupon with code '${normalizedCode}' already exists.`);
    }

    if (input.discountType === 'PERCENT' && input.discountValue > 100) {
      throw new BadRequestError('Percentage coupon discountValue cannot exceed 100.');
    }

    const normalizedMaxDiscountPaise =
      input.maxDiscountPaise !== undefined &&
      input.maxDiscountPaise !== null &&
      input.maxDiscountPaise > 0
        ? input.maxDiscountPaise
        : null;

    const coupon = await this.prisma.$transaction(async (tx) => {
      const created = await tx.coupon.create({
        data: {
          id: generateUuidV7(),
          code: normalizedCode,
          title: input.title.trim(),
          description: input.description ?? null,
          discountType: input.discountType,
          discountValue: input.discountValue,
          maxDiscountPaise: normalizedMaxDiscountPaise,
          minOrderPaise: input.minOrderPaise ?? null,
          applicableTargetRole: input.applicableTargetRole ?? null,
          applicablePlanIds: input.applicablePlanIds ?? [],
          firstTimeUsersOnly: input.firstTimeUsersOnly ?? false,
          maxTotalRedemptions: input.maxTotalRedemptions ?? null,
          maxPerUser: input.maxPerUser ?? 1,
          currentRedemptions: 0,
          validFrom: input.validFrom ? new Date(input.validFrom) : new Date(),
          validUntil: input.validUntil ? new Date(input.validUntil) : null,
          razorpayOfferId: input.razorpayOfferId ?? null,
          isActive: input.isActive ?? true,
        },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'COUPON_CREATED',
          entityType: 'Coupon',
          entityId: created.id,
          afterJson: created,
        },
        tx,
      );

      return created;
    });

    return this.mapCoupon(coupon);
  }

  public async updateCoupon(
    adminUserId: string,
    couponId: string,
    input: UpdateCouponInput,
  ): Promise<CouponDto> {
    const existing = await this.prisma.coupon.findUnique({ where: { id: couponId } });
    if (!existing) {
      throw new NotFoundError('Coupon not found.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextMaxDiscountPaise =
        input.maxDiscountPaise !== undefined
          ? input.maxDiscountPaise !== null && input.maxDiscountPaise > 0
            ? input.maxDiscountPaise
            : null
          : undefined;
      const next = await tx.coupon.update({
        where: { id: couponId },
        data: {
          ...(input.title !== undefined ? { title: input.title.trim() } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(nextMaxDiscountPaise !== undefined ? { maxDiscountPaise: nextMaxDiscountPaise } : {}),
          ...(input.minOrderPaise !== undefined ? { minOrderPaise: input.minOrderPaise } : {}),
          ...(input.maxTotalRedemptions !== undefined
            ? { maxTotalRedemptions: input.maxTotalRedemptions }
            : {}),
          ...(input.maxPerUser !== undefined ? { maxPerUser: input.maxPerUser } : {}),
          ...(input.validUntil !== undefined
            ? { validUntil: input.validUntil ? new Date(input.validUntil) : null }
            : {}),
          ...(input.razorpayOfferId !== undefined
            ? { razorpayOfferId: input.razorpayOfferId }
            : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      await this.settingsSvc.recordAudit(
        {
          actorUserId: adminUserId,
          actorRole: 'ADMIN',
          action: 'COUPON_UPDATED',
          entityType: 'Coupon',
          entityId: couponId,
          beforeJson: existing,
          afterJson: next,
        },
        tx,
      );

      return next;
    });

    return this.mapCoupon(updated);
  }

  public async calculateGstAndNet(params: {
    discountedPricePaise: number;
    gstInclusive: boolean;
    tx?: Prisma.TransactionClient;
  }): Promise<{ taxPaise: number; gstBps: number; finalPayablePaise: number }> {
    const gstBps = Math.max(
      0,
      await this.settingsSvc.getNumber('platform.tax.gst_on_subscription_bps', 1800, params.tx),
    );
    const discounted = Math.max(0, Math.floor(params.discountedPricePaise));
    if (discounted === 0) {
      return { taxPaise: 0, gstBps, finalPayablePaise: 0 };
    }
    if (params.gstInclusive) {
      const taxPaise = Math.floor((discounted * gstBps) / (10000 + gstBps));
      return { taxPaise, gstBps, finalPayablePaise: discounted };
    }
    const taxPaise = Math.floor((discounted * gstBps) / 10000);
    return { taxPaise, gstBps, finalPayablePaise: discounted + taxPaise };
  }

  public async previewCoupon(
    userId: string,
    input: CouponPreviewInput,
    callerRoleNames?: readonly string[],
  ): Promise<CouponPreviewResponse> {
    const planVersion = await this.prisma.subscriptionPlanVersion.findUnique({
      where: { id: input.planVersionId },
      include: { plan: true },
    });
    if (!planVersion) {
      throw new NotFoundError('Subscription plan version not found.');
    }

    const userTargetRoles = callerRoleNames
      ? mapRoleNamesToTargetRoles(callerRoleNames)
      : await this.resolveUserTargetRoles(userId);
    if (!userMatchesTargetRole(userTargetRoles, planVersion.plan.targetRole)) {
      throw new ForbiddenError(
        `Your account role is not eligible for ${planVersion.plan.targetRole} plans.`,
      );
    }

    try {
      const evaluated = await this.evaluateCouponForCheckout({
        userId,
        couponCode: input.code,
        plan: planVersion.plan,
        planVersion,
        userTargetRoles,
        lockCouponRow: false,
      });

      const discountedPricePaise = Math.max(0, evaluated.basePricePaise - evaluated.discountPaise);
      return {
        valid: true,
        code: evaluated.coupon!.code,
        appliedCouponCode: evaluated.coupon!.code,
        discountType: evaluated.coupon!.discountType,
        discountLabel: this.formatDiscountLabel(evaluated.coupon!),
        basePricePaise: evaluated.basePricePaise,
        discountPaise: evaluated.discountPaise,
        discountedPricePaise,
        bonusTrialDays: evaluated.bonusTrialDays,
        taxPaise: evaluated.taxPaise,
        gstBps: evaluated.gstBps,
        finalPayablePaise: evaluated.finalPayablePaise,
        currency: planVersion.currency,
        razorpayOfferId: evaluated.razorpayOfferId,
      };
    } catch (err: any) {
      if (err instanceof ForbiddenError) {
        throw err;
      }
      const { taxPaise, gstBps, finalPayablePaise } = await this.calculateGstAndNet({
        discountedPricePaise: planVersion.pricePaise,
        gstInclusive: planVersion.gstInclusive,
      });
      return {
        valid: false,
        code: input.code.trim().toUpperCase(),
        appliedCouponCode: null,
        discountLabel: null,
        basePricePaise: planVersion.pricePaise,
        discountPaise: 0,
        discountedPricePaise: planVersion.pricePaise,
        bonusTrialDays: 0,
        taxPaise,
        gstBps,
        finalPayablePaise,
        currency: planVersion.currency,
        razorpayOfferId: null,
        reason: err.detail || err.message || 'Invalid coupon.',
      };
    }
  }

  private formatDiscountLabel(coupon: Coupon): string {
    if (coupon.discountType === 'PERCENT') {
      return `${coupon.discountValue}% OFF`;
    }
    if (coupon.discountType === 'FLAT_PAISA') {
      const inr = coupon.discountValue / 100;
      return `₹${Number.isInteger(inr) ? inr : inr.toFixed(2)} OFF`;
    }
    return `+${coupon.discountValue} Days Free Trial`;
  }

  public async evaluateCouponForCheckout(params: {
    userId: string;
    couponCode?: string | undefined;
    plan: SubscriptionPlan;
    planVersion: SubscriptionPlanVersion;
    userTargetRoles?: Set<TargetRole>;
    lockCouponRow?: boolean;
    tx?: Prisma.TransactionClient;
  }): Promise<EvaluatedCouponPricing> {
    const db = params.tx || this.prisma;
    const basePricePaise = params.planVersion.pricePaise;
    const userTargetRoles =
      params.userTargetRoles ?? (await this.resolveUserTargetRoles(params.userId, params.tx));

    if (!userMatchesTargetRole(userTargetRoles, params.plan.targetRole)) {
      throw new ForbiddenError(
        `Your account role is not eligible for ${params.plan.targetRole} subscription plans.`,
      );
    }

    if (!params.couponCode) {
      const { taxPaise, gstBps, finalPayablePaise } = await this.calculateGstAndNet({
        discountedPricePaise: basePricePaise,
        gstInclusive: params.planVersion.gstInclusive,
        ...(params.tx ? { tx: params.tx } : {}),
      });
      return {
        coupon: null,
        basePricePaise,
        discountPaise: 0,
        bonusTrialDays: 0,
        taxPaise,
        gstBps,
        finalPayablePaise,
        razorpayOfferId: null,
      };
    }

    const code = params.couponCode.trim().toUpperCase();
    let coupon: Coupon | null = null;

    if (params.lockCouponRow && params.tx) {
      const locked = await params.tx.$queryRaw<Coupon[]>`
        SELECT
          id, code, title, description, discount_type AS "discountType",
          discount_value AS "discountValue", max_discount_paise AS "maxDiscountPaise",
          min_order_paise AS "minOrderPaise", applicable_target_role AS "applicableTargetRole",
          applicable_plan_ids AS "applicablePlanIds", first_time_users_only AS "firstTimeUsersOnly",
          max_total_redemptions AS "maxTotalRedemptions", max_per_user AS "maxPerUser",
          current_redemptions AS "currentRedemptions", valid_from AS "validFrom",
          valid_until AS "validUntil", razorpay_offer_id AS "razorpayOfferId",
          is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"
        FROM coupons
        WHERE code = ${code}
        FOR UPDATE
      `;
      coupon = locked[0] ?? null;
    } else {
      coupon = await db.coupon.findUnique({ where: { code } });
    }

    if (!coupon || !coupon.isActive) {
      throw new CouponInvalidError('Promo code does not exist or is inactive.');
    }

    const now = new Date();
    if (coupon.validFrom > now) {
      throw new CouponInvalidError('Promo code is not active yet.');
    }
    if (coupon.validUntil && coupon.validUntil <= now) {
      throw new CouponInvalidError('Promo code has expired.');
    }

    if (!userMatchesTargetRole(userTargetRoles, coupon.applicableTargetRole)) {
      throw new CouponInvalidError('Promo code is not valid for your account role.');
    }

    if (
      coupon.applicableTargetRole &&
      coupon.applicableTargetRole !== 'BOTH' &&
      params.plan.targetRole !== 'BOTH' &&
      coupon.applicableTargetRole !== params.plan.targetRole
    ) {
      throw new CouponInvalidError('Promo code is not valid for this plan role.');
    }

    if (
      coupon.applicablePlanIds.length > 0 &&
      !coupon.applicablePlanIds.includes(params.plan.id) &&
      !coupon.applicablePlanIds.includes(params.planVersion.id)
    ) {
      throw new CouponInvalidError('Promo code is not applicable to the selected plan.');
    }

    if (coupon.minOrderPaise !== null && basePricePaise < coupon.minOrderPaise) {
      throw new CouponInvalidError(
        'Plan price does not meet the minimum order value for this coupon.',
      );
    }

    if (coupon.firstTimeUsersOnly) {
      const priorSubs = await db.userSubscription.count({
        where: {
          userId: params.userId,
          status: { in: ['ACTIVE', 'TRIALING', 'GRACE_PERIOD', 'CANCELLED', 'EXPIRED'] },
        },
      });
      if (priorSubs > 0) {
        throw new CouponInvalidError('Promo code is valid only for first-time subscribers.');
      }
    }

    if (
      coupon.maxTotalRedemptions !== null &&
      coupon.currentRedemptions >= coupon.maxTotalRedemptions
    ) {
      throw new CouponExhaustedError('Promo code total redemption cap has been reached.');
    }

    const userRedemptions = await db.couponRedemption.count({
      where: {
        couponId: coupon.id,
        userId: params.userId,
        status: { in: ['RESERVED', 'COMMITTED'] },
      },
    });
    if (userRedemptions >= coupon.maxPerUser) {
      throw new CouponExhaustedError(
        'You have already redeemed this promo code the maximum allowed times.',
      );
    }

    let discountPaise = 0;
    let bonusTrialDays = 0;

    if (coupon.discountType === 'PERCENT') {
      discountPaise = Math.floor((basePricePaise * coupon.discountValue) / 100);
      if (coupon.maxDiscountPaise !== null && coupon.maxDiscountPaise > 0) {
        discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
      }
    } else if (coupon.discountType === 'FLAT_PAISA') {
      discountPaise = Math.min(basePricePaise, coupon.discountValue);
    } else if (coupon.discountType === 'FREE_TRIAL_DAYS') {
      bonusTrialDays = coupon.discountValue;
    }

    discountPaise = Math.min(basePricePaise, Math.max(0, discountPaise));
    const discountedPricePaise = Math.max(0, basePricePaise - discountPaise);

    const { taxPaise, gstBps, finalPayablePaise } = await this.calculateGstAndNet({
      discountedPricePaise,
      gstInclusive: params.planVersion.gstInclusive,
      ...(params.tx ? { tx: params.tx } : {}),
    });

    return {
      coupon,
      basePricePaise,
      discountPaise,
      bonusTrialDays,
      taxPaise,
      gstBps,
      finalPayablePaise,
      razorpayOfferId: coupon.razorpayOfferId ?? null,
    };
  }

  public async reserveCouponRedemption(
    tx: Prisma.TransactionClient,
    params: {
      couponId: string;
      userId: string;
      subscriptionId: string;
      orderId?: string | null;
      discountPaise: number;
      commitImmediately?: boolean;
    },
  ): Promise<void> {
    await tx.coupon.update({
      where: { id: params.couponId },
      data: {
        currentRedemptions: { increment: 1 },
      },
    });

    await tx.couponRedemption.create({
      data: {
        id: generateUuidV7(),
        couponId: params.couponId,
        userId: params.userId,
        subscriptionId: params.subscriptionId,
        orderId: params.orderId ?? null,
        discountPaise: params.discountPaise,
        status: params.commitImmediately ? 'COMMITTED' : 'RESERVED',
      },
    });
  }

  public async commitReservation(
    tx: Prisma.TransactionClient,
    filter: { subscriptionId?: string; orderId?: string },
  ): Promise<void> {
    const where: Prisma.CouponRedemptionWhereInput = {
      status: 'RESERVED',
      ...(filter.subscriptionId ? { subscriptionId: filter.subscriptionId } : {}),
      ...(filter.orderId ? { orderId: filter.orderId } : {}),
    };
    await tx.couponRedemption.updateMany({
      where,
      data: { status: 'COMMITTED' },
    });
  }

  public async releaseReservation(
    tx: Prisma.TransactionClient,
    filter: { subscriptionId?: string; orderId?: string },
  ): Promise<void> {
    const where: Prisma.CouponRedemptionWhereInput = {
      status: 'RESERVED',
      ...(filter.subscriptionId ? { subscriptionId: filter.subscriptionId } : {}),
      ...(filter.orderId ? { orderId: filter.orderId } : {}),
    };
    const reserved = await tx.couponRedemption.findMany({
      where,
      select: { id: true, couponId: true },
    });
    if (reserved.length === 0) return;

    await tx.couponRedemption.updateMany({
      where: { id: { in: reserved.map((r) => r.id) } },
      data: { status: 'RELEASED' },
    });

    for (const r of reserved) {
      await tx.$executeRaw`
        UPDATE coupons
        SET current_redemptions = GREATEST(0, current_redemptions - 1), updated_at = NOW()
        WHERE id = ${r.couponId}::uuid
      `;
    }
  }

  private mapCoupon(c: Coupon): CouponDto {
    return {
      id: c.id,
      code: c.code,
      title: c.title,
      description: c.description ?? null,
      discountType: c.discountType,
      discountValue: c.discountValue,
      maxDiscountPaise: c.maxDiscountPaise ?? null,
      minOrderPaise: c.minOrderPaise ?? null,
      applicableTargetRole: c.applicableTargetRole ?? null,
      applicablePlanIds: c.applicablePlanIds ?? [],
      firstTimeUsersOnly: c.firstTimeUsersOnly,
      maxTotalRedemptions: c.maxTotalRedemptions ?? null,
      maxPerUser: c.maxPerUser,
      currentRedemptions: c.currentRedemptions,
      validFrom: c.validFrom.toISOString(),
      validUntil: c.validUntil ? c.validUntil.toISOString() : null,
      razorpayOfferId: c.razorpayOfferId ?? null,
      isActive: c.isActive,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    };
  }
}

export const couponsService = new CouponsService();
