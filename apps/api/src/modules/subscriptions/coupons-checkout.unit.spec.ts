import { describe, expect, it, vi } from 'vitest';
import { CouponsService } from './coupons.service.js';
import { SubscriptionsService } from './subscriptions.service.js';

describe('Coupons & Discounted Razorpay Checkout Unit Tests', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const planId = '22222222-2222-4222-8222-222222222222';
  const versionId = '33333333-3333-4333-8333-333333333333';

  function createSettingsMock(gstBps = 1800) {
    return {
      getNumber: vi.fn().mockResolvedValue(gstBps),
      recordAudit: vi.fn().mockResolvedValue(undefined),
    } as any;
  }

  function createCouponRow(overrides: Record<string, unknown> = {}) {
    const now = new Date();
    return {
      id: '44444444-4444-4444-8444-444444444444',
      code: 'SAVE20',
      title: '20% Off Pro',
      description: null,
      discountType: 'PERCENT',
      discountValue: 20,
      maxDiscountPaise: null,
      minOrderPaise: null,
      applicableTargetRole: 'CREATOR',
      applicablePlanIds: [],
      firstTimeUsersOnly: false,
      maxTotalRedemptions: null,
      maxPerUser: 1,
      currentRedemptions: 0,
      validFrom: new Date(now.getTime() - 60_000),
      validUntil: null,
      razorpayOfferId: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  it('computes exact 20% discount + 18% exclusive GST on Rs 1000 plan (80000 + 14400 = 94400 paise)', async () => {
    const prismaMock = {
      userRole: { findMany: vi.fn().mockResolvedValue([{ role: { name: 'CREATOR' } }]) },
      subscriptionPlanVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: versionId,
          planId,
          pricePaise: 100000,
          currency: 'INR',
          gstInclusive: false,
          plan: { id: planId, targetRole: 'CREATOR', name: 'Creator Pro' },
        }),
      },
      coupon: { findUnique: vi.fn().mockResolvedValue(createCouponRow()) },
      userSubscription: { count: vi.fn().mockResolvedValue(0) },
      couponRedemption: { count: vi.fn().mockResolvedValue(0) },
    } as any;

    const svc = new CouponsService(prismaMock, createSettingsMock(1800));
    const preview = await svc.previewCoupon(userId, { code: 'save20', planVersionId: versionId }, [
      'CREATOR',
    ]);

    expect(preview).toMatchObject({
      valid: true,
      code: 'SAVE20',
      appliedCouponCode: 'SAVE20',
      discountType: 'PERCENT',
      discountLabel: '20% OFF',
      basePricePaise: 100000,
      discountPaise: 20000,
      discountedPricePaise: 80000,
      taxPaise: 14400,
      gstBps: 1800,
      finalPayablePaise: 94400,
    });
  });

  it('computes gstInclusive=true discounted amount accurately (finalPayablePaise = 80000 with extracted GST)', async () => {
    const prismaMock = {
      userRole: { findMany: vi.fn().mockResolvedValue([{ role: { name: 'CREATOR' } }]) },
      subscriptionPlanVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: versionId,
          planId,
          pricePaise: 100000,
          currency: 'INR',
          gstInclusive: true,
          plan: { id: planId, targetRole: 'CREATOR', name: 'Creator Pro' },
        }),
      },
      coupon: { findUnique: vi.fn().mockResolvedValue(createCouponRow()) },
      userSubscription: { count: vi.fn().mockResolvedValue(0) },
      couponRedemption: { count: vi.fn().mockResolvedValue(0) },
    } as any;

    const svc = new CouponsService(prismaMock, createSettingsMock(1800));
    const preview = await svc.previewCoupon(userId, { code: 'SAVE20', planVersionId: versionId }, [
      'CREATOR',
    ]);

    expect(preview.discountPaise).toBe(20000);
    expect(preview.discountedPricePaise).toBe(80000);
    expect(preview.finalPayablePaise).toBe(80000);
    expect(preview.taxPaise).toBe(Math.floor((80000 * 1800) / 11800));
  });

  it('ignores maxDiscountPaise <= 0 and caps when maxDiscountPaise > 0 (10% and 50% off)', async () => {
    const makePrisma = (couponOverrides: Record<string, unknown>) =>
      ({
        subscriptionPlanVersion: {
          findUnique: vi.fn().mockResolvedValue({
            id: versionId,
            planId,
            pricePaise: 100000,
            currency: 'INR',
            gstInclusive: true,
            plan: { id: planId, targetRole: 'CREATOR', name: 'Creator Pro' },
          }),
        },
        coupon: { findUnique: vi.fn().mockResolvedValue(createCouponRow(couponOverrides)) },
        userSubscription: { count: vi.fn().mockResolvedValue(0) },
        couponRedemption: { count: vi.fn().mockResolvedValue(0) },
      }) as any;

    const svcZeroCap = new CouponsService(
      makePrisma({ discountValue: 10, maxDiscountPaise: 0 }),
      createSettingsMock(1800),
    );
    const p10 = await svcZeroCap.previewCoupon(
      userId,
      { code: 'SAVE10', planVersionId: versionId },
      ['CREATOR'],
    );
    expect(p10.discountPaise).toBe(10000);
    expect(p10.discountedPricePaise).toBe(90000);
    expect(p10.finalPayablePaise).toBe(90000);

    const svcCap = new CouponsService(
      makePrisma({ code: 'HALF50', discountValue: 50, maxDiscountPaise: 30000 }),
      createSettingsMock(1800),
    );
    const p50 = await svcCap.previewCoupon(userId, { code: 'HALF50', planVersionId: versionId }, [
      'CREATOR',
    ]);
    expect(p50.discountPaise).toBe(30000);
    expect(p50.discountedPricePaise).toBe(70000);
    expect(p50.finalPayablePaise).toBe(70000);
  });

  it('routes RECURRING_MANDATE checkout with local coupon to PREPAID_ORDER charging exact finalPayablePaise', async () => {
    const couponRow = createCouponRow();
    const createdPayments: any[] = [];
    const txClient = {
      $queryRaw: vi.fn().mockResolvedValue([couponRow]),
      userSubscription: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
      },
      couponRedemption: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
      },
      coupon: { update: vi.fn().mockResolvedValue(couponRow) },
      subscriptionPayment: {
        create: vi.fn().mockImplementation(async (args) => {
          createdPayments.push(args.data);
          return args.data;
        }),
      },
    };
    const prismaMock = {
      subscriptionPlanVersion: {
        findUnique: vi.fn().mockResolvedValue({
          id: versionId,
          planId,
          version: 1,
          billingCycle: 'MONTHLY',
          durationDays: 30,
          pricePaise: 100000,
          currency: 'INR',
          billingMode: 'RECURRING_MANDATE',
          trialDays: 0,
          gracePeriodDays: 3,
          razorpayPlanId: 'plan_full_1000',
          gstInclusive: false,
          isActiveForNewSignups: true,
          plan: { id: planId, targetRole: 'CREATOR', status: 'ACTIVE', name: 'Creator Pro' },
        }),
      },
      $transaction: vi.fn().mockImplementation(async (fn) => fn(txClient)),
    } as any;

    const gatewayMock = {
      isMockMode: () => false,
      getPublicKeyId: () => 'rzp_test_key',
      createOrder: vi.fn().mockResolvedValue({ razorpayOrderId: 'order_discounted_944' }),
      createSubscription: vi.fn(),
    } as any;

    const svc = new SubscriptionsService(
      prismaMock,
      { invalidateUserCache: vi.fn() } as any,
      new CouponsService(prismaMock, createSettingsMock(1800)),
      gatewayMock,
      createSettingsMock(1800),
    );

    const res = await svc.checkout(userId, { planVersionId: versionId, couponCode: 'SAVE20' }, [
      'CREATOR',
    ]);

    expect(res.billingMode).toBe('PREPAID_ORDER');
    expect(res.razorpayOrderId).toBe('order_discounted_944');
    expect(res.razorpaySubscriptionId).toBeNull();
    expect(res.grossAmountPaise).toBe(100000);
    expect(res.discountPaise).toBe(20000);
    expect(res.taxPaise).toBe(14400);
    expect(res.finalPayablePaise).toBe(94400);
    expect(gatewayMock.createSubscription).not.toHaveBeenCalled();
    expect(gatewayMock.createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        amountPaise: 94400,
        currency: 'INR',
      }),
    );
    expect(createdPayments[0]?.netPaidPaise).toBe(94400);
  });
});
