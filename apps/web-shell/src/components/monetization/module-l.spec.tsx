import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type {
  PayoutAccountResponse,
  PayoutRequestResponse,
  PayoutWalletSummaryResponse,
  ResolvedFeatureEntitlement,
  SubscriptionPaymentDto,
  SubscriptionPlanDto,
  UserSubscriptionDto,
} from '@creatorconnect/contracts';

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams('tab=plans'),
}));

vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => ({
    user: {
      id: 'user-1',
      email: 'creator@creatorconnect.in',
      firstName: 'Aarav',
      lastName: 'Mehta',
      roles: ['CREATOR'],
    },
    accessToken: 'test-token',
    signOut: vi.fn(),
  }),
}));

import { pollSubscriptionUntilActivated } from '../../hooks/useMonetization';
import { PlanCard } from './PlanCard';
import { QuotaMeter } from './QuotaMeter';
import { OrderSummaryCard } from './OrderSummaryCard';
import { MoneyInput } from './MoneyInput';
import { PayoutAccountCard } from './PayoutAccountCard';
import { MembershipDialogs, type ModuleLDialogId } from './MembershipDialogs';
import { ALL_TABS } from './MembershipWorkspace';
import { MembershipPlansCheckoutSection } from './MembershipPlansCheckoutSection';
import { MembershipStatusInvoicesSection } from './MembershipStatusInvoicesSection';
import { CreatorPayoutsSection } from './CreatorPayoutsSection';
import { apiClient, ApiError } from '../../lib/api-client';

const SAMPLE_PLAN: SubscriptionPlanDto = {
  id: 'plan-1',
  code: 'creator_pro',
  name: 'Creator Pro',
  description: 'Pro quotas and reduced platform commission',
  targetRole: 'CREATOR',
  status: 'ACTIVE',
  displayOrder: 1,
  badgeText: 'Most Popular',
  isPopular: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  versions: [
    {
      id: 'ver-1',
      planId: 'plan-1',
      version: 1,
      billingCycle: 'MONTHLY',
      durationDays: 30,
      pricePaise: 49900,
      currency: 'INR',
      billingMode: 'PREPAID_ORDER',
      trialDays: 0,
      gracePeriodDays: 3,
      razorpayPlanId: null,
      gstInclusive: false,
      isActiveForNewSignups: true,
      effectiveFrom: '2026-12-01T00:00:00.000Z',
      effectiveTo: null,
      createdAt: '2026-12-01T00:00:00.000Z',
      entitlements: [
        { featureKey: 'creator.daily_pitch_limit', targetRole: 'CREATOR', value: '15' },
        { featureKey: 'creator.can_see_profile_viewers', targetRole: 'CREATOR', value: 'true' },
      ],
    },
  ],
};

const SAMPLE_SUB: UserSubscriptionDto = {
  id: 'sub-1',
  userId: 'user-1',
  planVersionId: 'ver-1',
  planCode: 'creator_pro',
  planName: 'Creator Pro',
  status: 'ACTIVE',
  provider: 'RAZORPAY',
  providerSubscriptionId: null,
  trialStartsAt: null,
  trialEndsAt: null,
  currentPeriodStart: '2026-12-01T00:00:00.000Z',
  currentPeriodEnd: '2026-12-31T00:00:00.000Z',
  graceEndsAt: null,
  cancelAtPeriodEnd: false,
  cancelledAt: null,
  cancelReason: null,
  autoRenew: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const SAMPLE_PAYOUT_ACCOUNT: PayoutAccountResponse = {
  id: 'pa-1',
  userId: 'user-1',
  accountType: 'BANK_ACCOUNT',
  accountHolderName: 'Aarav Mehta',
  maskedAccountNumber: 'XXXXXXXXXX4321',
  ifscCode: 'HDFC0***234',
  bankName: 'HDFC Bank',
  maskedVpa: null,
  maskedPanNumber: 'XXXXXX234F',
  razorpayContactId: 'cont_1',
  razorpayFundAccountId: 'fa_1',
  verificationStatus: 'VERIFIED',
  rejectionReason: null,
  isPrimary: true,
  isActive: true,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const SAMPLE_WALLET: PayoutWalletSummaryResponse = {
  userId: 'user-1',
  currency: 'INR',
  totalReleasedEarnedPaise: 2_500_000,
  inCoolingPeriodPaise: 500_000,
  pendingOrProcessingPayoutsPaise: 200_000,
  settledPayoutsPaise: 1_000_000,
  withdrawablePaise: 1_845_000,
  minPayoutPaise: 50_000,
  maxSinglePayoutPaise: 20_000_000,
  escrowHoldDays: 3,
};

describe('Module L components, dialogs, webhook polling, and 403 gate', () => {
  it('renders L01 PlanCard, L02 OrderSummaryCard, QuotaMeter, MoneyInput, and PayoutAccountCard cleanly', () => {
    const planHtml = renderToStaticMarkup(
      <PlanCard
        plan={SAMPLE_PLAN}
        version={SAMPLE_PLAN.versions[0]!}
        isSelected={true}
        isCurrentPlan={false}
        onSelect={vi.fn()}
      />,
    );
    expect(planHtml).toContain('Creator Pro');
    expect(planHtml).toContain('₹499');

    const summaryHtml = renderToStaticMarkup(
      <OrderSummaryCard
        planLabel="Creator Pro (MONTHLY)"
        basePricePaise={49900}
        discountPaise={49900}
        couponCode="FREE100"
        taxPaise={0}
        finalPayablePaise={0}
        gstInclusive={false}
        billingModeLabel="One-time Prepaid"
        onSubmit={vi.fn()}
      />,
    );
    expect(summaryHtml).toContain('Activate for ₹0');
    expect(summaryHtml).toContain('FREE100');

    const unlimitedFeature: ResolvedFeatureEntitlement = {
      featureKey: 'creator.portfolio_max_items',
      name: 'Portfolio Items Limit',
      module: 'portfolio',
      valueType: 'INTEGER_LIMIT',
      rawValue: '-1',
      typedValue: -1,
      source: 'ACTIVE_PLAN',
      usedCount: 9,
      remainingCount: null,
    };
    const quotaHtml = renderToStaticMarkup(<QuotaMeter feature={unlimitedFeature} />);
    expect(quotaHtml).toContain('Unlimited');

    const moneyHtml = renderToStaticMarkup(
      <MoneyInput
        label="Withdrawal Amount"
        valueRupees="18450"
        minPaise={50000}
        maxPaise={1845000}
        onChangeRupees={vi.fn()}
      />,
    );
    expect(moneyHtml).toContain('₹18,450.00');

    const accountHtml = renderToStaticMarkup(
      <PayoutAccountCard account={SAMPLE_PAYOUT_ACCOUNT} selected={true} />,
    );
    expect(accountHtml).toContain('XXXXXXXXXX4321');
    expect(accountHtml).toContain('Verified');
  });

  it('renders L01-L10 section shells and DLG-79..DLG-88 dialogs safely', () => {
    const subPayment: SubscriptionPaymentDto = {
      id: 'sp-1',
      subscriptionId: 'sub-1',
      userId: 'user-1',
      grossAmountPaise: 49900,
      discountPaise: 0,
      taxPaise: 8982,
      netPaidPaise: 58882,
      currency: 'INR',
      razorpayOrderId: 'order_1',
      razorpayPaymentId: 'pay_1',
      status: 'CAPTURED',
      failureReason: null,
      paidAt: '2026-12-20T10:00:00.000Z',
      invoiceNumber: 'CC-SUB-202612-001',
      createdAt: '2026-12-20T10:00:00.000Z',
    };

    const checkoutHtml = renderToStaticMarkup(
      <MembershipPlansCheckoutSection
        mode="checkout"
        plans={[SAMPLE_PLAN]}
        activeSubscription={SAMPLE_SUB}
        accessToken="tok"
        selectedPlanId="plan-1"
        selectedVersionId="ver-1"
        onSelectPlanVersion={vi.fn()}
        onGoToCheckout={vi.fn()}
        onOpenDialog={vi.fn()}
        onRefreshAfterPayment={vi.fn()}
      />,
    );
    expect(checkoutHtml).toContain('Order Summary');
    expect(checkoutHtml).toContain('View Offers');
    expect(checkoutHtml).not.toContain('(DLG-88)');
    expect(checkoutHtml).not.toContain('(DLG-79)');
    expect(ALL_TABS.map((t) => t.label)).toEqual([
      'Plans',
      'Checkout',
      'Subscription',
      'History & Refunds',
      'Profile Boost',
      'Earnings Wallet',
      'Bank & UPI',
      'Withdraw',
    ]);

    const statusHtml = renderToStaticMarkup(
      <MembershipStatusInvoicesSection
        mode="subscription"
        entitlements={null}
        activeSubscription={SAMPLE_SUB}
        payments={[subPayment]}
        plans={[SAMPLE_PLAN]}
        isBrand={false}
        displayName="Aarav Mehta"
        onGoToPlans={vi.fn()}
        onOpenDialog={vi.fn()}
        onPreviewGate={vi.fn()}
      />,
    );
    expect(statusHtml).toContain('Creator Pro');
    expect(statusHtml).toContain('Live Feature Quotas');

    const samplePayout: PayoutRequestResponse = {
      id: 'pout-1',
      userId: 'user-1',
      payoutAccountId: 'pa-1',
      mode: 'IMPS',
      grossAmountPaise: 150000,
      payoutFeePaise: 0,
      tdsPaise: 0,
      netAmountPaise: 150000,
      currency: 'INR',
      status: 'PROCESSING',
      requestedAt: '2026-12-22T00:00:00.000Z',
      approver1AdminId: 'admin-1',
      approved1At: '2026-12-22T01:00:00.000Z',
      approver2AdminId: 'admin-2',
      approved2At: '2026-12-22T02:00:00.000Z',
      rejectedByAdminId: null,
      rejectedAt: null,
      rejectionReason: null,
      idempotencyKey: 'idem-1',
      razorpayPayoutId: 'pout_rzp_1',
      utr: 'UTR123456',
      failureReason: null,
      processedAt: null,
      reversedAt: null,
      createdAt: '2026-12-22T00:00:00.000Z',
      updatedAt: '2026-12-22T02:00:00.000Z',
    };

    const walletHtml = renderToStaticMarkup(
      <CreatorPayoutsSection
        mode="wallet"
        summary={SAMPLE_WALLET}
        accounts={[SAMPLE_PAYOUT_ACCOUNT]}
        history={[samplePayout]}
        sampleQuote={null}
        accessToken="tok"
        onRefreshPayouts={vi.fn()}
        onToast={vi.fn()}
      />,
    );
    expect(walletHtml).toContain('Withdrawable');
    expect(walletHtml).toContain('₹18,450.00');
    expect(walletHtml).toContain('UTR123456');

    const withdrawHtml = renderToStaticMarkup(
      <CreatorPayoutsSection
        mode="withdraw"
        summary={SAMPLE_WALLET}
        accounts={[SAMPLE_PAYOUT_ACCOUNT]}
        history={[samplePayout]}
        sampleQuote={null}
        accessToken="tok"
        onRefreshPayouts={vi.fn()}
        onToast={vi.fn()}
      />,
    );
    expect(withdrawHtml).toContain('Payout Summary');

    const dialogIds: ModuleLDialogId[] = [
      'DLG-79',
      'DLG-80',
      'DLG-81',
      'DLG-82',
      'DLG-83',
      'DLG-84',
      'DLG-85',
      'DLG-86',
      'DLG-88',
    ];
    for (const dlgId of dialogIds) {
      const dlgHtml = renderToStaticMarkup(
        <MembershipDialogs
          activeDialog={dlgId}
          planName="Creator Pro"
          targetInvoice={subPayment}
          onClose={vi.fn()}
        />,
      );
      expect(dlgHtml).toContain(dlgId);
    }
  });

  it('polls subscription activation with bounded backoff and handles timeout gracefully', async () => {
    let calls = 0;
    const outcomeOk = await pollSubscriptionUntilActivated({
      subscriptionId: 'sub-1',
      delaysMs: [1, 1, 1],
      fetcher: async () => {
        calls += 1;
        return {
          active: calls >= 2 ? SAMPLE_SUB : null,
          history: [
            calls >= 2
              ? SAMPLE_SUB
              : {
                  ...SAMPLE_SUB,
                  status: 'PAUSED',
                },
          ],
          payments: [],
        };
      },
    });
    expect(outcomeOk.status).toBe('ACTIVATED');
    expect(calls).toBe(2);

    const outcomeTimeout = await pollSubscriptionUntilActivated({
      subscriptionId: 'sub-1',
      delaysMs: [1, 1],
      fetcher: async () => ({
        active: null,
        history: [{ ...SAMPLE_SUB, status: 'PAUSED' }],
        payments: [],
      }),
    });
    expect(outcomeTimeout.status).toBe('TIMEOUT');
  });

  it('emits entitlement gate payload when API returns 403 QUOTA_EXCEEDED or ENTITLEMENT_REQUIRED', async () => {
    const received: string[] = [];
    const unsubscribe = apiClient.onEntitlementBlocked((payload) => {
      received.push(`${payload.code}:${payload.featureKey ?? ''}`);
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          title: 'Quota Exceeded',
          status: 403,
          code: 'QUOTA_EXCEEDED',
          featureKey: 'creator.daily_pitch_limit',
          usedCount: 5,
          limitValue: 5,
        }),
        { status: 403, headers: { 'content-type': 'application/json' } },
      ),
    ) as typeof fetch;

    try {
      await expect(apiClient.post('/api/v1/assignments/1/apply', {})).rejects.toBeInstanceOf(
        ApiError,
      );
      expect(received).toEqual(['QUOTA_EXCEEDED:creator.daily_pitch_limit']);
    } finally {
      unsubscribe();
      globalThis.fetch = originalFetch;
    }
  });
});
