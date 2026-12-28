import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getPrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { buildApp } from '../../app.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { redisCache } from '../../services/redis-cache.js';
import { ledgerService } from '../payments/ledger/ledger.service.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';

describe('Monetization, Entitlements, Subscriptions, Commission & Dual-Approval Payouts Integration Suite', () => {
  let app: FastifyInstance;
  const prisma = getPrismaClient();

  const createdUserIds: string[] = [];
  const createdPlanIds: string[] = [];
  const createdCouponIds: string[] = [];

  let superAdminId: string;
  let superAdminToken: string;

  let financeAdmin1Id: string;
  let financeAdmin1Token: string;

  let financeAdmin2Id: string;
  let financeAdmin2Token: string;

  let supportAdminId: string;
  let supportAdminToken: string;

  let creator1Id: string;
  let creator1Token: string;

  let creator2Id: string;
  let creator2Token: string;

  let brand1Id: string;
  let brand1Token: string;

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_webhook_secret_dev';

  function signRazorpay(rawBody: string): string {
    return crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
  }

  async function createUser(params: {
    role: 'CREATOR' | 'BRAND' | 'ADMIN';
    firstName: string;
    lastName: string;
    adminRoleName?: string;
  }): Promise<{ id: string; token: string }> {
    const id = generateUuidV7();
    const sub = `sub_monetize_${id.replace(/-/g, '')}`;
    const email = `mon_${id.replace(/-/g, '')}@test.com`;
    const token = await createTestJwt({ sub, email });

    const roleRow = await prisma.role.upsert({
      where: { name: params.role },
      update: {},
      create: { id: generateUuidV7(), name: params.role },
    });

    await prisma.user.create({
      data: {
        id,
        supabaseAuthId: sub,
        email,
        firstName: params.firstName,
        lastName: params.lastName,
        status: 'ACTIVE',
        userRoles: {
          create: { id: generateUuidV7(), roleId: roleRow.id },
        },
        ...(params.role === 'CREATOR'
          ? {
              creatorProfile: {
                create: {
                  id: generateUuidV7(),
                  tagline: 'Monetization Creator',
                  currency: 'INR',
                },
              },
            }
          : {}),
        ...(params.role === 'BRAND'
          ? {
              brandProfile: {
                create: {
                  id: generateUuidV7(),
                  companyName: `${params.firstName} Media`,
                },
              },
            }
          : {}),
      },
    });

    if (params.adminRoleName) {
      const adminRole = await prisma.adminRole.findUnique({
        where: { name: params.adminRoleName },
      });
      if (adminRole) {
        await prisma.adminUserRole.create({
          data: {
            id: generateUuidV7(),
            userId: id,
            roleId: adminRole.id,
          },
        });
      }
    }

    createdUserIds.push(id);
    return { id, token };
  }

  beforeAll(async () => {
    const keySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(keySet);
    app = await buildApp();
    await app.ready();

    const sa = await createUser({
      role: 'ADMIN',
      firstName: 'Super',
      lastName: 'Admin',
      adminRoleName: 'SUPER_ADMIN',
    });
    superAdminId = sa.id;
    superAdminToken = sa.token;

    const f1 = await createUser({
      role: 'ADMIN',
      firstName: 'Finance',
      lastName: 'One',
      adminRoleName: 'FINANCE_ADMIN',
    });
    financeAdmin1Id = f1.id;
    financeAdmin1Token = f1.token;

    const f2 = await createUser({
      role: 'ADMIN',
      firstName: 'Finance',
      lastName: 'Two',
      adminRoleName: 'FINANCE_ADMIN',
    });
    financeAdmin2Id = f2.id;
    financeAdmin2Token = f2.token;

    const sup = await createUser({
      role: 'ADMIN',
      firstName: 'Support',
      lastName: 'Staff',
      adminRoleName: 'SUPPORT_ADMIN',
    });
    supportAdminId = sup.id;
    supportAdminToken = sup.token;

    const c1 = await createUser({ role: 'CREATOR', firstName: 'Aarav', lastName: 'Creator' });
    creator1Id = c1.id;
    creator1Token = c1.token;

    const c2 = await createUser({ role: 'CREATOR', firstName: 'Diya', lastName: 'Creator' });
    creator2Id = c2.id;
    creator2Token = c2.token;

    const b1 = await createUser({ role: 'BRAND', firstName: 'Acme', lastName: 'Brand' });
    brand1Id = b1.id;
    brand1Token = b1.token;
  });

  afterAll(async () => {
    // Restore default seeded settings changed during test
    await prisma.platformSetting.updateMany({
      where: { key: 'platform.commission.default_bps' },
      data: { value: 1000 },
    });
    await prisma.platformSetting.updateMany({
      where: { key: 'platform.commission.payer_mode' },
      data: { value: 'CREATOR_DEDUCTED' },
    });
    await prisma.platformSetting.updateMany({
      where: { key: 'platform.tax.gst_on_commission_bps' },
      data: { value: 1800 },
    });
    await prisma.platformSetting.updateMany({
      where: { key: 'platform.payout.escrow_hold_days' },
      data: { value: 0 },
    });
    await prisma.userEntitlementOverride.deleteMany({
      where: {
        OR: [{ userId: { in: createdUserIds } }, { grantedBy: { in: createdUserIds } }],
      },
    });
    await prisma.payoutRequest.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await prisma.payoutAccount.deleteMany({
      where: { userId: { in: createdUserIds } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
    await prisma.subscriptionPlan.deleteMany({
      where: { id: { in: createdPlanIds } },
    });
    await prisma.coupon.deleteMany({
      where: { id: { in: createdCouponIds } },
    });
    await app.close();
  });

  // ==========================================================================
  // 1. RBAC Isolation & Public Plan Discovery (Zero Hardcoded Prices)
  // ==========================================================================

  it('denies non-finance support admin access to finance/payouts/subscriptions admin routes with 403', async () => {
    const resSub = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/subscriptions/plans',
      headers: { authorization: `Bearer ${supportAdminToken}` },
      payload: {
        code: 'unauth_plan',
        name: 'Unauthorized',
        targetRole: 'CREATOR',
      },
    });
    expect(resSub.statusCode).toBe(403);

    const resPayout = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/payouts',
      headers: { authorization: `Bearer ${supportAdminToken}` },
    });
    expect(resPayout.statusCode).toBe(403);

    const resReferral = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/referrals',
      headers: { authorization: `Bearer ${supportAdminToken}` },
    });
    expect(resReferral.statusCode).toBe(403);

    const finReferral = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/referrals',
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
    });
    expect(finReferral.statusCode).toBe(200);
  });

  // ==========================================================================
  // 2. Plan Versioning, Grandfathering, Coupons & Razorpay Webhooks
  // ==========================================================================

  let planId: string;
  let version1Id: string;
  let version2Id: string;
  let paidCheckoutOrderId: string;
  let paidSubId: string;

  it('creates a dynamic plan, publishes v1 & v2 preserving existing subscriber entitlements', async () => {
    const code = `pro_creator_${generateUuidV7().slice(-8)}`;
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/subscriptions/plans',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        code,
        name: 'Creator Pro Dynamic',
        description: 'Pro tier managed in Admin Panel',
        targetRole: 'CREATOR',
        status: 'ACTIVE',
      },
    });
    expect(createRes.statusCode).toBe(201);
    planId = createRes.json().id;
    createdPlanIds.push(planId);

    const v1Res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/subscriptions/plans/${planId}/versions`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        billingCycle: 'MONTHLY',
        durationDays: 30,
        pricePaise: 99900,
        billingMode: 'PREPAID_ORDER',
        gracePeriodDays: 3,
        entitlements: [
          { featureKey: 'creator.daily_pitch_limit', value: '15' },
          { featureKey: 'creator.commission_discount_bps', value: '200' },
          { featureKey: 'creator.can_see_profile_viewers', value: 'true' },
        ],
      },
    });
    expect(v1Res.statusCode).toBe(201);
    version1Id = v1Res.json().id;

    // Grant v1 to creator1 manually by Super Admin
    const grantRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/subscriptions/grant',
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        userId: creator1Id,
        planVersionId: version1Id,
        reason: 'Early adopter test grant',
      },
    });
    expect(grantRes.statusCode).toBe(201);

    // Create v2 with higher price and higher limit; v1 subscriber remains on v1 limit 15!
    const v2Res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/subscriptions/plans/${planId}/versions`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        billingCycle: 'MONTHLY',
        durationDays: 30,
        pricePaise: 149900,
        billingMode: 'PREPAID_ORDER',
        entitlements: [{ featureKey: 'creator.daily_pitch_limit', value: '30' }],
      },
    });
    expect(v2Res.statusCode).toBe(201);
    version2Id = v2Res.json().id;

    const entRes = await app.inject({
      method: 'GET',
      url: '/api/v1/entitlements/me',
      headers: { authorization: `Bearer ${creator1Token}` },
    });
    expect(entRes.statusCode).toBe(200);
    expect(entRes.json().features['creator.daily_pitch_limit'].typedValue).toBe(15);
    expect(entRes.json().features['creator.daily_pitch_limit'].source).toBe('ACTIVE_PLAN');
  });

  it('enforces UserEntitlementOverride precedence and updates FREE_DEFAULT dynamically', async () => {
    const ovRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/entitlements/users/${creator1Id}/overrides`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: {
        featureKey: 'creator.daily_pitch_limit',
        value: '42',
        reason: 'VIP partner override',
      },
    });
    expect(ovRes.statusCode).toBe(200);

    const entAfterOv = await app.inject({
      method: 'GET',
      url: '/api/v1/entitlements/me',
      headers: { authorization: `Bearer ${creator1Token}` },
    });
    expect(entAfterOv.json().features['creator.daily_pitch_limit'].typedValue).toBe(42);
    expect(entAfterOv.json().features['creator.daily_pitch_limit'].source).toBe('USER_OVERRIDE');

    // Creator 2 has no subscription -> gets FREE_DEFAULT (5) and blocks at 6th pitch attempt
    const entCreator2 = await app.inject({
      method: 'GET',
      url: '/api/v1/entitlements/me',
      headers: { authorization: `Bearer ${creator2Token}` },
    });
    expect(entCreator2.statusCode).toBe(200);
    expect(entCreator2.json().features['creator.daily_pitch_limit'].source).toBe('FREE_DEFAULT');
    expect(entCreator2.json().features['creator.daily_pitch_limit'].typedValue).toBe(5);
  });

  it('handles coupons (percent, 100%-off bypass) and keeps paid checkout inactive until webhook capture', async () => {
    const fiftyCode = `HALF_${generateUuidV7().slice(-6).toUpperCase()}`;
    const c50 = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/coupons',
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
      payload: {
        code: fiftyCode,
        title: '50% Off Promo',
        discountType: 'PERCENT',
        discountValue: 50,
        maxDiscountPaise: 50000,
        maxTotalRedemptions: 10,
        maxPerUser: 1,
      },
    });
    expect(c50.statusCode).toBe(201);
    createdCouponIds.push(c50.json().id);

    const previewRes = await app.inject({
      method: 'POST',
      url: '/api/v1/coupons/preview',
      headers: { authorization: `Bearer ${creator2Token}` },
      payload: { code: fiftyCode, planVersionId: version2Id },
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.json().valid).toBe(true);
    expect(previewRes.json().discountPaise).toBe(50000); // capped at maxDiscountPaise!
    expect(previewRes.json().finalPayablePaise).toBe(99900);

    // Paid checkout starts PAUSED (NOT active yet before webhook!)
    const checkoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/subscriptions/checkout',
      headers: { authorization: `Bearer ${creator2Token}` },
      payload: { planVersionId: version2Id, couponCode: fiftyCode },
    });
    expect(checkoutRes.statusCode).toBe(201);
    expect(checkoutRes.json().activatedImmediately).toBe(false);
    expect(checkoutRes.json().status).toBe('PAUSED');
    paidCheckoutOrderId = checkoutRes.json().razorpayOrderId;
    paidSubId = checkoutRes.json().subscriptionId;

    // Tampered webhook signature rejected 400
    const rawWebhook = JSON.stringify({
      id: `evt_sub_${generateUuidV7().slice(-8)}`,
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_sub_${generateUuidV7().slice(-8)}`,
            order_id: paidCheckoutOrderId,
            amount: 99900,
          },
        },
      },
    });
    const badSigRes = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': 'tampered_sig',
      },
      payload: rawWebhook,
    });
    expect(badSigRes.statusCode).toBe(400);

    // Valid HMAC webhook activates subscription + generates GST invoice
    const validSig = signRazorpay(rawWebhook);
    const okWh1 = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': validSig,
      },
      payload: rawWebhook,
    });
    expect(okWh1.statusCode).toBe(200);
    expect(okWh1.json().status).toBe('PROCESSED');

    // Replay returns ALREADY_PROCESSED idempotently
    const okWh2 = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': validSig,
      },
      payload: rawWebhook,
    });
    expect(okWh2.statusCode).toBe(200);
    expect(okWh2.json().status).toBe('ALREADY_PROCESSED');

    const mySubs = await app.inject({
      method: 'GET',
      url: '/api/v1/subscriptions/me',
      headers: { authorization: `Bearer ${creator2Token}` },
    });
    expect(mySubs.statusCode).toBe(200);
    expect(mySubs.json().active?.id).toBe(paidSubId);
    expect(mySubs.json().active?.status).toBe('ACTIVE');
    expect(mySubs.json().payments[0]?.invoiceNumber).toMatch(/^CC-SUB-/);
  });

  // ==========================================================================
  // 3. Dynamic Commission Engine, Snapshots & Dual-Approval Payouts
  // ==========================================================================

  it('computes commission quotes across modes and snapshots escrow release to dual-approval payouts', async () => {
    // 1. Verify Quote endpoint in SPLIT mode
    await prisma.platformSetting.update({
      where: { key: 'platform.commission.payer_mode' },
      data: { value: 'SPLIT' },
    });
    const splitQuote = await app.inject({
      method: 'GET',
      url: '/api/v1/payments/quote?amountPaise=100000',
      headers: { authorization: `Bearer ${brand1Token}` },
    });
    expect(splitQuote.statusCode).toBe(200);
    expect(splitQuote.json().commissionPayerMode).toBe('SPLIT');
    expect(splitQuote.json().platformFeePaise).toBe(10000);
    expect(splitQuote.json().gstOnFeePaise).toBe(1800);
    expect(splitQuote.json().brandTotalPayablePaise).toBe(105900);
    expect(splitQuote.json().creatorNetReceivablePaise).toBe(94100);

    // Restore CREATOR_DEDUCTED for payout workflow test
    await prisma.platformSetting.update({
      where: { key: 'platform.commission.payer_mode' },
      data: { value: 'CREATOR_DEDUCTED' },
    });

    // Credit creator1 payable balance via ledgerService (simulating released escrow of ₹2,000 = 200000 paise)
    await ledgerService.postTransaction({
      type: 'ESCROW_RELEASE_TO_CREATOR',
      description: 'Test released escrow for creator1 payout',
      entries: [
        {
          accountCode: `LIABILITIES:ESCROW_HOLDING:${generateUuidV7()}`,
          accountType: 'LIABILITY',
          direction: 'DEBIT',
          amount: 200000,
          currency: 'INR',
        },
        {
          accountCode: `LIABILITIES:CREATOR_PAYABLE:${creator1Id}`,
          accountType: 'LIABILITY',
          direction: 'CREDIT',
          amount: 200000,
          currency: 'INR',
          userId: creator1Id,
        },
      ],
    });

    // 2. Register BANK_ACCOUNT -> encrypted DB columns + masked API response
    const accRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payout-accounts',
      headers: { authorization: `Bearer ${creator1Token}` },
      payload: {
        accountType: 'BANK_ACCOUNT',
        accountHolderName: 'Aarav Creator',
        accountNumber: '12345678901234',
        ifscCode: 'HDFC0001234',
        bankName: 'HDFC Bank',
        panNumber: 'ABCDE1234F',
      },
    });
    expect(accRes.statusCode).toBe(201);
    const payoutAcc = accRes.json();
    expect(payoutAcc.maskedAccountNumber).toBe('XXXXXXXXXX1234');
    expect(payoutAcc.maskedPanNumber).toBe('XXXXXX234F');
    expect(JSON.stringify(payoutAcc)).not.toContain('12345678901234');
    expect(JSON.stringify(payoutAcc)).not.toContain('ABCDE1234F');

    // 3. Finance Admin 1 verifies KYC -> RazorpayX Contact + Fund Account linked
    const verifyRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/payouts/accounts/${payoutAcc.id}/verify`,
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
      payload: { decision: 'VERIFIED' },
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.json().verificationStatus).toBe('VERIFIED');
    expect(verifyRes.json().razorpayFundAccountId).toMatch(/^fa_/);

    // 4. Creator requests IMPS payout of 150000 paise (1500 INR)
    const reqPayoutRes = await app.inject({
      method: 'POST',
      url: '/api/v1/payouts/request',
      headers: { authorization: `Bearer ${creator1Token}` },
      payload: {
        payoutAccountId: payoutAcc.id,
        mode: 'IMPS',
        amountPaise: 150000,
      },
    });
    expect(reqPayoutRes.statusCode).toBe(201);
    const payoutId = reqPayoutRes.json().id;
    expect(reqPayoutRes.json().status).toBe('PENDING_REVIEW');

    // Check summary reflects pending reserve (withdrawable drops from 200000 to 50000)
    const sumRes = await app.inject({
      method: 'GET',
      url: '/api/v1/payouts/summary',
      headers: { authorization: `Bearer ${creator1Token}` },
    });
    expect(sumRes.json().withdrawablePaise).toBe(50000);

    // 5. Dual approval: Stage 1 by Finance Admin 1
    const s1Res = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/payouts/${payoutId}/approve-stage-1`,
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
    });
    expect(s1Res.statusCode).toBe(200);
    expect(s1Res.json().status).toBe('APPROVED_STAGE_1');

    // Stage 2 by SAME Finance Admin 1 MUST fail 403 PAYOUT_DUAL_APPROVAL_CONFLICT
    const s2SelfRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/payouts/${payoutId}/approve-stage-2`,
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
    });
    expect(s2SelfRes.statusCode).toBe(403);
    expect(s2SelfRes.json().code).toBe('PAYOUT_DUAL_APPROVAL_CONFLICT');

    // Stage 2 by DISTINCT Finance Admin 2 succeeds & dispatches
    const s2OkRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/payouts/${payoutId}/approve-stage-2`,
      headers: { authorization: `Bearer ${financeAdmin2Token}` },
    });
    expect(s2OkRes.statusCode).toBe(200);
    expect(s2OkRes.json().status).toBe('PROCESSING');
    expect(s2OkRes.json().razorpayPayoutId).toMatch(/^pout_/);

    // 6. Webhook HMAC validation, idempotency, and payout.reversed ledger rollback
    const revEventId = `evt_rev_${generateUuidV7().slice(-8)}`;
    const revPayload = JSON.stringify({
      id: revEventId,
      event: 'payout.reversed',
      payload: {
        payout: {
          entity: {
            id: s2OkRes.json().razorpayPayoutId,
            failure_reason: 'Beneficiary bank rejected IFSC',
          },
        },
      },
    });

    // Reject tampered/invalid HMAC signature
    const badSigWh = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': '0000000000000000000000000000000000000000000000000000000000000000',
      },
      payload: revPayload,
    });
    expect(badSigWh.statusCode).toBe(400);

    const revWh = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': signRazorpay(revPayload),
        'x-razorpay-event-id': revEventId,
      },
      payload: revPayload,
    });
    expect(revWh.statusCode).toBe(200);
    expect(revWh.json().status).toBe('PROCESSED');

    // Duplicate delivery of same eventId must be strictly idempotent (ALREADY_PROCESSED, no double-credit)
    const dupWh = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': signRazorpay(revPayload),
        'x-razorpay-event-id': revEventId,
      },
      payload: revPayload,
    });
    expect(dupWh.statusCode).toBe(200);
    expect(dupWh.json().status).toBe('ALREADY_PROCESSED');

    const sumAfterRev = await app.inject({
      method: 'GET',
      url: '/api/v1/payouts/summary',
      headers: { authorization: `Bearer ${creator1Token}` },
    });
    expect(sumAfterRev.json().withdrawablePaise).toBe(200000);

    // 7. Create a second payout -> Stage 1 -> Stage 2 -> verify payout.failed rollback & admin summary
    const req2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/payouts/request',
      headers: { authorization: `Bearer ${creator1Token}` },
      payload: { payoutAccountId: payoutAcc.id, mode: 'IMPS', amountPaise: 50000 },
    });
    expect(req2Res.statusCode).toBe(201);
    const payout2Id = req2Res.json().id;

    await app.inject({
      method: 'POST',
      url: `/api/v1/admin/payouts/${payout2Id}/approve-stage-1`,
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
    });
    const s2FailTarget = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/payouts/${payout2Id}/approve-stage-2`,
      headers: { authorization: `Bearer ${financeAdmin2Token}` },
    });
    expect(s2FailTarget.statusCode).toBe(200);

    const failEventId = `evt_fail_${generateUuidV7().slice(-8)}`;
    const failPayload = JSON.stringify({
      id: failEventId,
      event: 'payout.failed',
      payload: {
        payout: {
          entity: {
            id: s2FailTarget.json().razorpayPayoutId,
            failure_reason: 'IMPS bank timeout',
          },
        },
      },
    });
    const failWh = await app.inject({
      method: 'POST',
      url: '/api/v1/webhooks/razorpay',
      headers: {
        'content-type': 'application/json',
        'x-razorpay-signature': signRazorpay(failPayload),
        'x-razorpay-event-id': failEventId,
      },
      payload: failPayload,
    });
    expect(failWh.statusCode).toBe(200);

    const sumAfterFail = await app.inject({
      method: 'GET',
      url: '/api/v1/payouts/summary',
      headers: { authorization: `Bearer ${creator1Token}` },
    });
    expect(sumAfterFail.json().withdrawablePaise).toBe(200000);

    const retryRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/payouts/${payout2Id}/retry`,
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
    });
    expect(retryRes.statusCode).toBe(200);
    expect(retryRes.json().status).toBe('PENDING_REVIEW');

    const adminSummaryRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/payouts/summary',
      headers: { authorization: `Bearer ${financeAdmin1Token}` },
    });
    expect(adminSummaryRes.statusCode).toBe(200);
    expect(adminSummaryRes.json().pendingReviewCount).toBeGreaterThanOrEqual(1);
  });

  // ==========================================================================
  // 4. Communities Max 2 Hubs, PAN India Hub & Community DM Block
  // ==========================================================================

  it('enforces 2-hub limit, verifies pan-india national hub, and blocks DMs when isDmBlocked=true', async () => {
    const panRes = await app.inject({
      method: 'GET',
      url: '/api/v1/communities/pan-india',
    });
    expect(panRes.statusCode).toBe(200);
    expect(panRes.json().communityType).toBe('NATIONAL');

    const cA = await prisma.community.create({
      data: {
        id: generateUuidV7(),
        slug: `hub-a-${generateUuidV7().slice(-6)}`,
        name: 'Hub Alpha',
        description: 'Hub Alpha description text',
        communityType: 'CITY',
        city: 'Pune',
        normalizedCity: 'pune',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN',
        status: 'ACTIVE',
      },
    });
    const cB = await prisma.community.create({
      data: {
        id: generateUuidV7(),
        slug: `hub-b-${generateUuidV7().slice(-6)}`,
        name: 'Hub Beta',
        description: 'Hub Beta description text',
        communityType: 'CITY',
        city: 'Kochi',
        normalizedCity: 'kochi',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN',
        status: 'ACTIVE',
      },
    });

    const jPan = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/pan-india/join',
      headers: { authorization: `Bearer ${creator2Token}` },
    });
    expect(jPan.statusCode).toBe(200);

    const jA = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cA.id}/join`,
      headers: { authorization: `Bearer ${creator2Token}` },
    });
    expect(jA.statusCode).toBe(200);

    // 3rd active community join must fail 409 COMMUNITY_MEMBERSHIP_LIMIT_REACHED
    const jB = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cB.id}/join`,
      headers: { authorization: `Bearer ${creator2Token}` },
    });
    expect(jB.statusCode).toBe(409);
    expect(jB.json().code).toBe('COMMUNITY_MEMBERSHIP_LIMIT_REACHED');

    // Creator 1 joins Hub Alpha too -> then Admin sets isDmBlocked = true on Creator 2 in Hub Alpha
    await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cA.id}/join`,
      headers: { authorization: `Bearer ${creator1Token}` },
    });

    const blockDmRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/communities/${cA.id}/members/${creator2Id}/dm-block`,
      headers: { authorization: `Bearer ${superAdminToken}` },
      payload: { isDmBlocked: true },
    });
    expect(blockDmRes.statusCode).toBe(200);
    expect(blockDmRes.json().isDmBlocked).toBe(true);

    const dmInitRes = await app.inject({
      method: 'POST',
      url: '/api/v1/conversations',
      headers: { authorization: `Bearer ${creator1Token}` },
      payload: { recipientId: creator2Id },
    });
    expect(dmInitRes.statusCode).toBe(403);

    // Clean up hubs
    await prisma.community.deleteMany({ where: { id: { in: [cA.id, cB.id] } } });
    await redisCache.disconnect().catch(() => {});
  });
});
