import { Type, type Static } from '@sinclair/typebox';
import {
  CurrencyCodeSchema,
  IsoDateTimeSchema,
  MinorUnitsSchema,
  UuidSchema,
} from '@creatorconnect/validation';
import { TargetRoleSchema } from './entitlements.js';

export const PlanStatusSchema = Type.Union([
  Type.Literal('DRAFT'),
  Type.Literal('ACTIVE'),
  Type.Literal('ARCHIVED'),
]);
export type PlanStatus = Static<typeof PlanStatusSchema>;

export const BillingCycleSchema = Type.Union([
  Type.Literal('MONTHLY'),
  Type.Literal('QUARTERLY'),
  Type.Literal('YEARLY'),
  Type.Literal('LIFETIME'),
  Type.Literal('CUSTOM'),
]);
export type BillingCycle = Static<typeof BillingCycleSchema>;

export const BillingModeSchema = Type.Union([
  Type.Literal('PREPAID_ORDER'),
  Type.Literal('RECURRING_MANDATE'),
  Type.Literal('HYBRID'),
]);
export type BillingMode = Static<typeof BillingModeSchema>;

export const SubscriptionStatusSchema = Type.Union([
  Type.Literal('TRIALING'),
  Type.Literal('ACTIVE'),
  Type.Literal('PAST_DUE'),
  Type.Literal('GRACE_PERIOD'),
  Type.Literal('PAUSED'),
  Type.Literal('CANCELLED'),
  Type.Literal('EXPIRED'),
]);
export type SubscriptionStatus = Static<typeof SubscriptionStatusSchema>;

export const SubscriptionProviderSchema = Type.Union([
  Type.Literal('RAZORPAY'),
  Type.Literal('MANUAL_ADMIN'),
  Type.Literal('FREE_TRIAL'),
  Type.Literal('COUPON_100'),
  Type.Literal('MOCK'),
]);
export type SubscriptionProvider = Static<typeof SubscriptionProviderSchema>;

export const DiscountTypeSchema = Type.Union([
  Type.Literal('PERCENT'),
  Type.Literal('FLAT_PAISA'),
  Type.Literal('FREE_TRIAL_DAYS'),
]);
export type DiscountType = Static<typeof DiscountTypeSchema>;

export const PlanEntitlementSummarySchema = Type.Object({
  featureKey: Type.String(),
  targetRole: TargetRoleSchema,
  value: Type.String(),
});

export const SubscriptionPlanVersionDtoSchema = Type.Object({
  id: UuidSchema,
  planId: UuidSchema,
  version: Type.Integer(),
  billingCycle: BillingCycleSchema,
  durationDays: Type.Integer(),
  pricePaise: Type.Integer({ minimum: 0 }),
  currency: CurrencyCodeSchema,
  billingMode: BillingModeSchema,
  trialDays: Type.Integer(),
  gracePeriodDays: Type.Integer(),
  razorpayPlanId: Type.Union([Type.String(), Type.Null()]),
  gstInclusive: Type.Boolean(),
  gstBps: Type.Optional(Type.Integer()),
  isActiveForNewSignups: Type.Boolean(),
  effectiveFrom: IsoDateTimeSchema,
  effectiveTo: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
  entitlements: Type.Optional(Type.Array(PlanEntitlementSummarySchema)),
});
export type SubscriptionPlanVersionDto = Static<typeof SubscriptionPlanVersionDtoSchema>;

export const SubscriptionPlanDtoSchema = Type.Object({
  id: UuidSchema,
  code: Type.String(),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  targetRole: TargetRoleSchema,
  status: PlanStatusSchema,
  displayOrder: Type.Integer(),
  badgeText: Type.Union([Type.String(), Type.Null()]),
  isPopular: Type.Boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  versions: Type.Array(SubscriptionPlanVersionDtoSchema),
});
export type SubscriptionPlanDto = Static<typeof SubscriptionPlanDtoSchema>;

export const CreateSubscriptionPlanInputSchema = Type.Object({
  code: Type.String({ minLength: 2, maxLength: 64, pattern: '^[a-z0-9_\\-]+$' }),
  name: Type.String({ minLength: 2, maxLength: 120 }),
  description: Type.Optional(Type.String({ maxLength: 2000 })),
  targetRole: TargetRoleSchema,
  displayOrder: Type.Optional(Type.Integer({ minimum: 0 })),
  badgeText: Type.Optional(Type.Union([Type.String({ maxLength: 48 }), Type.Null()])),
  isPopular: Type.Optional(Type.Boolean()),
  status: Type.Optional(PlanStatusSchema),
});
export type CreateSubscriptionPlanInput = Static<typeof CreateSubscriptionPlanInputSchema>;

export const UpdateSubscriptionPlanInputSchema = Type.Object({
  name: Type.Optional(Type.String({ minLength: 2, maxLength: 120 })),
  description: Type.Optional(Type.Union([Type.String({ maxLength: 2000 }), Type.Null()])),
  targetRole: Type.Optional(TargetRoleSchema),
  status: Type.Optional(PlanStatusSchema),
  displayOrder: Type.Optional(Type.Integer({ minimum: 0 })),
  badgeText: Type.Optional(Type.Union([Type.String({ maxLength: 48 }), Type.Null()])),
  isPopular: Type.Optional(Type.Boolean()),
  reason: Type.Optional(Type.String({ minLength: 3, maxLength: 500 })),
});
export type UpdateSubscriptionPlanInput = Static<typeof UpdateSubscriptionPlanInputSchema>;

export const CreatePlanVersionInputSchema = Type.Object({
  billingCycle: BillingCycleSchema,
  durationDays: Type.Integer({ minimum: 1, maximum: 36500 }),
  pricePaise: Type.Integer({ minimum: 0 }),
  currency: Type.Optional(CurrencyCodeSchema),
  billingMode: Type.Optional(BillingModeSchema),
  trialDays: Type.Optional(Type.Integer({ minimum: 0, maximum: 365 })),
  gracePeriodDays: Type.Optional(Type.Integer({ minimum: 0, maximum: 90 })),
  gstInclusive: Type.Optional(Type.Boolean()),
  syncToRazorpay: Type.Optional(Type.Boolean()),
  entitlements: Type.Optional(
    Type.Array(
      Type.Object({
        featureKey: Type.String({ minLength: 2, maxLength: 64 }),
        value: Type.String({ minLength: 1, maxLength: 128 }),
        targetRole: Type.Optional(TargetRoleSchema),
      }),
    ),
  ),
});
export type CreatePlanVersionInput = Static<typeof CreatePlanVersionInputSchema>;

export const UpdatePlanEntitlementsInputSchema = Type.Object({
  entitlements: Type.Array(
    Type.Object({
      featureKey: Type.String({ minLength: 2, maxLength: 64 }),
      value: Type.String({ minLength: 1, maxLength: 128 }),
      targetRole: Type.Optional(TargetRoleSchema),
    }),
    { minItems: 1 },
  ),
  reason: Type.Optional(Type.String({ minLength: 3, maxLength: 500 })),
});
export type UpdatePlanEntitlementsInput = Static<typeof UpdatePlanEntitlementsInputSchema>;

export const CouponDtoSchema = Type.Object({
  id: UuidSchema,
  code: Type.String(),
  title: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  discountType: DiscountTypeSchema,
  discountValue: Type.Integer(),
  maxDiscountPaise: Type.Union([Type.Integer(), Type.Null()]),
  minOrderPaise: Type.Union([Type.Integer(), Type.Null()]),
  applicableTargetRole: Type.Union([TargetRoleSchema, Type.Null()]),
  applicablePlanIds: Type.Array(UuidSchema),
  firstTimeUsersOnly: Type.Boolean(),
  maxTotalRedemptions: Type.Union([Type.Integer(), Type.Null()]),
  maxPerUser: Type.Integer(),
  currentRedemptions: Type.Integer(),
  validFrom: IsoDateTimeSchema,
  validUntil: Type.Union([IsoDateTimeSchema, Type.Null()]),
  razorpayOfferId: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CouponDto = Static<typeof CouponDtoSchema>;

export const CreateCouponInputSchema = Type.Object({
  code: Type.String({ minLength: 2, maxLength: 64, pattern: '^[A-Za-z0-9_\\-]+$' }),
  title: Type.String({ minLength: 2, maxLength: 120 }),
  description: Type.Optional(Type.String({ maxLength: 1000 })),
  discountType: DiscountTypeSchema,
  discountValue: Type.Integer({ minimum: 1 }),
  maxDiscountPaise: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
  minOrderPaise: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
  applicableTargetRole: Type.Optional(Type.Union([TargetRoleSchema, Type.Null()])),
  applicablePlanIds: Type.Optional(Type.Array(UuidSchema)),
  firstTimeUsersOnly: Type.Optional(Type.Boolean()),
  maxTotalRedemptions: Type.Optional(Type.Union([Type.Integer({ minimum: 1 }), Type.Null()])),
  maxPerUser: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
  validFrom: Type.Optional(IsoDateTimeSchema),
  validUntil: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
  razorpayOfferId: Type.Optional(Type.Union([Type.String({ maxLength: 128 }), Type.Null()])),
  isActive: Type.Optional(Type.Boolean()),
});
export type CreateCouponInput = Static<typeof CreateCouponInputSchema>;

export const UpdateCouponInputSchema = Type.Object({
  title: Type.Optional(Type.String({ minLength: 2, maxLength: 120 })),
  description: Type.Optional(Type.Union([Type.String({ maxLength: 1000 }), Type.Null()])),
  maxDiscountPaise: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
  minOrderPaise: Type.Optional(Type.Union([Type.Integer({ minimum: 0 }), Type.Null()])),
  maxTotalRedemptions: Type.Optional(Type.Union([Type.Integer({ minimum: 1 }), Type.Null()])),
  maxPerUser: Type.Optional(Type.Integer({ minimum: 1, maximum: 100 })),
  validUntil: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
  razorpayOfferId: Type.Optional(Type.Union([Type.String({ maxLength: 128 }), Type.Null()])),
  isActive: Type.Optional(Type.Boolean()),
});
export type UpdateCouponInput = Static<typeof UpdateCouponInputSchema>;

export const CouponPreviewInputSchema = Type.Object({
  code: Type.String({ minLength: 2, maxLength: 64 }),
  planVersionId: UuidSchema,
});
export type CouponPreviewInput = Static<typeof CouponPreviewInputSchema>;

export const CouponPreviewResponseSchema = Type.Object({
  valid: Type.Boolean(),
  code: Type.String(),
  appliedCouponCode: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  discountType: Type.Optional(DiscountTypeSchema),
  discountLabel: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  basePricePaise: Type.Integer(),
  discountPaise: Type.Integer(),
  discountedPricePaise: Type.Optional(Type.Integer()),
  bonusTrialDays: Type.Integer(),
  taxPaise: Type.Integer(),
  gstBps: Type.Optional(Type.Integer()),
  finalPayablePaise: Type.Integer(),
  currency: CurrencyCodeSchema,
  razorpayOfferId: Type.Union([Type.String(), Type.Null()]),
  reason: Type.Optional(Type.String()),
});
export type CouponPreviewResponse = Static<typeof CouponPreviewResponseSchema>;

export const CreateSubscriptionCheckoutInputSchema = Type.Object({
  planVersionId: UuidSchema,
  couponCode: Type.Optional(Type.String({ minLength: 2, maxLength: 64 })),
  preferredBillingMode: Type.Optional(
    Type.Union([Type.Literal('PREPAID_ORDER'), Type.Literal('RECURRING_MANDATE')]),
  ),
});
export type CreateSubscriptionCheckoutInput = Static<typeof CreateSubscriptionCheckoutInputSchema>;

export const SubscriptionCheckoutResponseSchema = Type.Object({
  activatedImmediately: Type.Boolean(),
  subscriptionId: UuidSchema,
  status: SubscriptionStatusSchema,
  billingMode: BillingModeSchema,
  provider: SubscriptionProviderSchema,
  razorpayOrderId: Type.Union([Type.String(), Type.Null()]),
  razorpaySubscriptionId: Type.Union([Type.String(), Type.Null()]),
  razorpayKeyId: Type.Union([Type.String(), Type.Null()]),
  razorpayOfferId: Type.Union([Type.String(), Type.Null()]),
  grossAmountPaise: Type.Integer(),
  discountPaise: Type.Integer(),
  taxPaise: Type.Integer(),
  gstBps: Type.Optional(Type.Integer()),
  finalPayablePaise: Type.Integer(),
  currency: CurrencyCodeSchema,
});
export type SubscriptionCheckoutResponse = Static<typeof SubscriptionCheckoutResponseSchema>;

export const UserSubscriptionDtoSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  planVersionId: UuidSchema,
  planCode: Type.Optional(Type.String()),
  planName: Type.Optional(Type.String()),
  status: SubscriptionStatusSchema,
  provider: SubscriptionProviderSchema,
  providerSubscriptionId: Type.Union([Type.String(), Type.Null()]),
  trialStartsAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  trialEndsAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  currentPeriodStart: IsoDateTimeSchema,
  currentPeriodEnd: IsoDateTimeSchema,
  graceEndsAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  cancelAtPeriodEnd: Type.Boolean(),
  cancelledAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  cancelReason: Type.Union([Type.String(), Type.Null()]),
  autoRenew: Type.Boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type UserSubscriptionDto = Static<typeof UserSubscriptionDtoSchema>;

export const CancelSubscriptionInputSchema = Type.Object({
  immediate: Type.Optional(Type.Boolean()),
  reason: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
});
export type CancelSubscriptionInput = Static<typeof CancelSubscriptionInputSchema>;

export const AdminGrantSubscriptionInputSchema = Type.Object({
  userId: UuidSchema,
  planVersionId: UuidSchema,
  durationDaysOverride: Type.Optional(Type.Integer({ minimum: 1, maximum: 3650 })),
  trialDaysOverride: Type.Optional(Type.Integer({ minimum: 0, maximum: 365 })),
  reason: Type.String({ minLength: 1, maxLength: 500 }),
});
export type AdminGrantSubscriptionInput = Static<typeof AdminGrantSubscriptionInputSchema>;

export const AdminExtendSubscriptionInputSchema = Type.Object({
  extendDays: Type.Integer({ minimum: 1, maximum: 3650 }),
  reason: Type.String({ minLength: 1, maxLength: 500 }),
});
export type AdminExtendSubscriptionInput = Static<typeof AdminExtendSubscriptionInputSchema>;

export const SubscriptionPaymentDtoSchema = Type.Object({
  id: UuidSchema,
  subscriptionId: UuidSchema,
  userId: UuidSchema,
  grossAmountPaise: MinorUnitsSchema,
  discountPaise: Type.Integer(),
  taxPaise: Type.Integer(),
  netPaidPaise: Type.Integer(),
  currency: CurrencyCodeSchema,
  razorpayOrderId: Type.Union([Type.String(), Type.Null()]),
  razorpayPaymentId: Type.Union([Type.String(), Type.Null()]),
  status: Type.String(),
  failureReason: Type.Union([Type.String(), Type.Null()]),
  paidAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  invoiceNumber: Type.Union([Type.String(), Type.Null()]),
  createdAt: IsoDateTimeSchema,
});
export type SubscriptionPaymentDto = Static<typeof SubscriptionPaymentDtoSchema>;
