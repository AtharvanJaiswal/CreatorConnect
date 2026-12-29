import {
  getPrismaClient,
  type CommissionPayerMode,
  type PrismaClient,
} from '@creatorconnect/database';
import { calculateCumulativeFeeReversal } from '@creatorconnect/utils';
import type { PaymentQuoteResponse } from '@creatorconnect/contracts';
import type { PostLedgerEntryParam } from './ledger/ledger.service.js';
import {
  monetizationSettingsService,
  MonetizationSettingsService,
} from '../monetization/monetization-settings.service.js';

export interface CommissionCalculationParams {
  projectAmountPaise: number;
  currency?: string;
  creatorUserId?: string;
  brandUserId?: string;
  customCommissionBps?: number;
  creatorDiscountBps?: number;
  brandDiscountBps?: number;
  overridePayerMode?: CommissionPayerMode;
}

export class CommissionCalculatorService {
  constructor(
    private readonly prisma: PrismaClient = getPrismaClient(),
    private readonly settings: MonetizationSettingsService = monetizationSettingsService,
  ) {}

  async calculateQuote(params: CommissionCalculationParams): Promise<PaymentQuoteResponse> {
    const projectAmountPaise = Math.floor(params.projectAmountPaise);
    const currency = params.currency || 'INR';

    const settingsMap = await this.settings.getMany([
      'platform.commission.default_bps',
      'platform.commission.min_bps',
      'platform.commission.max_bps',
      'platform.commission.payer_mode',
      'platform.commission.creator_split_bps',
      'platform.tax.gst_on_commission_bps',
    ]);

    const defaultBps = this.toInt(settingsMap.get('platform.commission.default_bps'), 1000);
    const minBps = this.toInt(settingsMap.get('platform.commission.min_bps'), 0);
    const maxBps = this.toInt(settingsMap.get('platform.commission.max_bps'), 3000);
    const gstOnCommissionBps = this.toInt(
      settingsMap.get('platform.tax.gst_on_commission_bps'),
      1800,
    );
    const creatorSplitBps = Math.min(
      10000,
      Math.max(0, this.toInt(settingsMap.get('platform.commission.creator_split_bps'), 5000)),
    );

    const rawPayerMode =
      params.overridePayerMode ||
      String(settingsMap.get('platform.commission.payer_mode') || 'CREATOR_DEDUCTED');
    const commissionPayerMode: CommissionPayerMode =
      rawPayerMode === 'BRAND_ADDED' || rawPayerMode === 'SPLIT'
        ? rawPayerMode
        : 'CREATOR_DEDUCTED';

    let rawRateBps =
      params.customCommissionBps !== undefined ? params.customCommissionBps : defaultBps;

    const discountBps = Math.max(0, params.creatorDiscountBps || 0, params.brandDiscountBps || 0);
    rawRateBps = Math.max(0, rawRateBps - discountBps);

    const commissionBps = Math.min(maxBps, Math.max(minBps, Math.floor(rawRateBps)));
    const platformFeePaise = Math.floor((projectAmountPaise * commissionBps) / 10000);
    const gstOnFeePaise = Math.floor((platformFeePaise * gstOnCommissionBps) / 10000);
    const totalFeeWithGstPaise = platformFeePaise + gstOnFeePaise;

    let creatorCommissionSharePaise = 0;
    let brandCommissionSharePaise = 0;

    if (commissionPayerMode === 'CREATOR_DEDUCTED') {
      creatorCommissionSharePaise = totalFeeWithGstPaise;
      brandCommissionSharePaise = 0;
    } else if (commissionPayerMode === 'BRAND_ADDED') {
      creatorCommissionSharePaise = 0;
      brandCommissionSharePaise = totalFeeWithGstPaise;
    } else {
      creatorCommissionSharePaise = Math.floor((totalFeeWithGstPaise * creatorSplitBps) / 10000);
      brandCommissionSharePaise = totalFeeWithGstPaise - creatorCommissionSharePaise;
    }

    const brandTotalPayablePaise = projectAmountPaise + brandCommissionSharePaise;
    const creatorNetReceivablePaise = Math.max(0, projectAmountPaise - creatorCommissionSharePaise);

    return {
      projectAmountPaise,
      currency,
      commissionBps,
      commissionPayerMode,
      gstOnCommissionBps,
      platformFeePaise,
      gstOnFeePaise,
      totalFeeWithGstPaise,
      creatorCommissionSharePaise,
      brandCommissionSharePaise,
      brandTotalPayablePaise,
      creatorNetReceivablePaise,
      appliedDiscountBps: discountBps,
    };
  }

  /**
   * Resolves any subscription entitlement commission discount for the caller/project participants.
   */
  async resolveActiveCommissionDiscounts(params: {
    creatorUserId?: string;
    brandUserId?: string;
  }): Promise<{ creatorDiscountBps: number; brandDiscountBps: number }> {
    const resolveForUser = async (userId: string | undefined, featureKey: string) => {
      if (!userId) return 0;
      const now = new Date();
      const userOverride = await this.prisma.userEntitlementOverride.findFirst({
        where: {
          userId,
          featureKey,
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        select: { value: true },
      });
      if (userOverride) {
        const parsed = parseInt(userOverride.value, 10);
        return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
      }

      const activeSub = await this.prisma.userSubscription.findFirst({
        where: {
          userId,
          OR: [
            { status: 'ACTIVE', currentPeriodEnd: { gt: now } },
            {
              status: 'TRIALING',
              OR: [
                { trialEndsAt: { gt: now } },
                { trialEndsAt: null, currentPeriodEnd: { gt: now } },
              ],
            },
            { status: 'GRACE_PERIOD', graceEndsAt: { gt: now } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        select: { planVersionId: true },
      });
      if (!activeSub) return 0;

      const planEnt = await this.prisma.planEntitlement.findFirst({
        where: {
          scope: 'PLAN_OVERRIDE',
          planVersionId: activeSub.planVersionId,
          featureKey,
        },
        select: { value: true },
      });
      if (!planEnt) return 0;
      const parsed = parseInt(planEnt.value, 10);
      return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
    };

    const [creatorDiscountBps, brandDiscountBps] = await Promise.all([
      resolveForUser(params.creatorUserId, 'creator.commission_discount_bps'),
      resolveForUser(params.brandUserId, 'brand.commission_discount_bps'),
    ]);
    return { creatorDiscountBps, brandDiscountBps };
  }

  /**
   * Builds balanced double-entry ledger lines for a captured payment intent,
   * automatically separating GST liability when `gstOnFeePaise > 0`.
   */
  static buildCaptureLedgerEntries(
    intent: {
      projectId: string;
      amount: number;
      platformFee: number;
      currency: string;
      platformFeePaise?: number | null;
      gstOnFeePaise?: number | null;
    },
    providerName: string,
  ): PostLedgerEntryParam[] {
    const gstAmount = Math.max(0, intent.gstOnFeePaise ?? 0);
    const feeAmount = Math.max(0, intent.platformFeePaise ?? intent.platformFee - gstAmount);
    const escrowAmount = intent.amount - feeAmount - gstAmount;

    const entries: PostLedgerEntryParam[] = [
      {
        accountCode: `ASSETS:PROCESSOR_CLEARING:${providerName}`,
        accountName: `${providerName} Settlement Clearing`,
        accountType: 'ASSET',
        direction: 'DEBIT',
        amount: intent.amount,
        currency: intent.currency,
      },
      {
        accountCode: `LIABILITIES:ESCROW_HOLDING:${intent.projectId}`,
        accountName: `Project Escrow Holding for ${intent.projectId}`,
        accountType: 'LIABILITY',
        direction: 'CREDIT',
        amount: escrowAmount,
        currency: intent.currency,
        projectId: intent.projectId,
      },
      {
        accountCode: 'REVENUE:PLATFORM_FEE',
        accountName: 'CreatorConnect Platform Take Rate',
        accountType: 'REVENUE',
        direction: 'CREDIT',
        amount: feeAmount,
        currency: intent.currency,
      },
    ];

    if (gstAmount > 0) {
      entries.push({
        accountCode: 'LIABILITIES:GST_COLLECTED',
        accountName: 'GST Collected on Platform Commission',
        accountType: 'LIABILITY',
        direction: 'CREDIT',
        amount: gstAmount,
        currency: intent.currency,
      });
    }

    return entries;
  }

  /**
   * Builds balanced proportional refund reversal ledger lines (escrow + platform fee + GST).
   */
  static buildRefundLedgerEntries(params: {
    payment: {
      id: string;
      projectId: string;
      amount: number;
      platformFee: number;
      currency: string;
      provider: string;
      platformFeePaise?: number | null;
      gstOnFeePaise?: number | null;
    };
    priorRefunds: Array<{ amount: number }>;
    refundAmount: number;
    providerName?: string;
  }): {
    entries: PostLedgerEntryParam[];
    escrowReversal: number;
    feeReversal: number;
    gstReversal: number;
    totalRefundedSoFar: number;
    isFullyRefunded: boolean;
  } {
    const { payment, priorRefunds, refundAmount } = params;
    const provider = params.providerName || payment.provider;

    const priorRefundedSum = priorRefunds.reduce((acc, r) => acc + r.amount, 0);
    const priorTotalReversed =
      payment.amount > 0
        ? calculateCumulativeFeeReversal(priorRefundedSum, payment.platformFee, payment.amount)
        : 0;

    const totalRefundedSoFar = priorRefundedSum + refundAmount;
    const isFullyRefunded = totalRefundedSoFar >= payment.amount;

    const totalFeeAndGstReversal = isFullyRefunded
      ? Math.max(0, payment.platformFee - priorTotalReversed)
      : payment.amount > 0
        ? calculateCumulativeFeeReversal(totalRefundedSoFar, payment.platformFee, payment.amount) -
          priorTotalReversed
        : 0;

    const escrowReversal = refundAmount - totalFeeAndGstReversal;

    let gstReversal = 0;
    const totalGst = payment.gstOnFeePaise ?? 0;
    if (totalGst > 0 && payment.platformFee > 0 && totalFeeAndGstReversal > 0) {
      const priorGstReversed = calculateCumulativeFeeReversal(
        priorRefundedSum,
        totalGst,
        payment.amount,
      );
      gstReversal = isFullyRefunded
        ? Math.max(0, totalGst - priorGstReversed)
        : Math.min(
            totalFeeAndGstReversal,
            calculateCumulativeFeeReversal(totalRefundedSoFar, totalGst, payment.amount) -
              priorGstReversed,
          );
    }

    const feeReversal = Math.max(0, totalFeeAndGstReversal - gstReversal);

    const entries: PostLedgerEntryParam[] = [
      {
        accountCode: `LIABILITIES:ESCROW_HOLDING:${payment.projectId}`,
        accountType: 'LIABILITY',
        direction: 'DEBIT',
        amount: escrowReversal,
        currency: payment.currency,
        projectId: payment.projectId,
      },
      {
        accountCode: 'REVENUE:PLATFORM_FEE',
        accountType: 'REVENUE',
        direction: 'DEBIT',
        amount: feeReversal,
        currency: payment.currency,
      },
    ];

    if (gstReversal > 0) {
      entries.push({
        accountCode: 'LIABILITIES:GST_COLLECTED',
        accountType: 'LIABILITY',
        direction: 'DEBIT',
        amount: gstReversal,
        currency: payment.currency,
      });
    }

    entries.push({
      accountCode: `ASSETS:PROCESSOR_CLEARING:${provider}`,
      accountType: 'ASSET',
      direction: 'CREDIT',
      amount: refundAmount,
      currency: payment.currency,
    });

    return {
      entries,
      escrowReversal,
      feeReversal,
      gstReversal,
      totalRefundedSoFar,
      isFullyRefunded,
    };
  }

  private toInt(raw: unknown, fallback: number): number {
    if (raw === null || raw === undefined) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.floor(n) : fallback;
  }
}

export const commissionCalculatorService = new CommissionCalculatorService();
