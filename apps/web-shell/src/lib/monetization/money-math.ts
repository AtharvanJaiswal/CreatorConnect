import type { CommissionPayerMode } from '@creatorconnect/contracts';

const INR_CURRENCY_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const INR_WHOLE_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Formats integer paise strictly for display without mutating stored integer amounts.
 */
export function formatInrFromPaise(paise: number): string {
  const safePaise = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  return INR_CURRENCY_FORMATTER.format(safePaise / 100);
}

/**
 * Formats whole-rupee prices from integer paise (e.g. plan headline prices ₹499).
 */
export function formatInrWholeFromPaise(paise: number): string {
  const safePaise = Number.isFinite(paise) ? Math.trunc(paise) : 0;
  return safePaise % 100 === 0
    ? INR_WHOLE_FORMATTER.format(safePaise / 100)
    : INR_CURRENCY_FORMATTER.format(safePaise / 100);
}

export function rupeesInputToPaise(rupeesInput: string | number): number {
  const parsed = typeof rupeesInput === 'number' ? rupeesInput : Number(rupeesInput);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.round(parsed * 100);
}

/**
 * Converts integer paise back into whole INR rupees for UI form prefills.
 */
export function paiseToRupees(paise: number): number {
  if (!Number.isFinite(paise) || paise <= 0) return 0;
  return Math.round(Math.trunc(paise) / 100);
}

/**
 * Formats a min–max minor-unit (paise) budget range cleanly using Indian grouping.
 */
export function formatInrRangeFromPaise(
  minPaise?: number | null,
  maxPaise?: number | null,
): string {
  const hasMin = typeof minPaise === 'number' && Number.isFinite(minPaise) && minPaise > 0;
  const hasMax = typeof maxPaise === 'number' && Number.isFinite(maxPaise) && maxPaise > 0;
  if (hasMin && hasMax && minPaise !== maxPaise) {
    return `${formatInrWholeFromPaise(minPaise!)} – ${formatInrWholeFromPaise(maxPaise!)}`;
  }
  if (hasMin) {
    return formatInrWholeFromPaise(minPaise!);
  }
  if (hasMax) {
    return `Up to ${formatInrWholeFromPaise(maxPaise!)}`;
  }
  return 'Custom quote';
}

export interface CheckoutPreviewInput {
  basePricePaise: number;
  discountType?: 'PERCENT' | 'FLAT' | 'FLAT_PAISA' | 'FREE_TRIAL_DAYS' | null | undefined;
  discountValue?: number | undefined;
  discountValueIsBps?: boolean | undefined;
  maxDiscountPaise?: number | null | undefined;
  gstBps?: number | undefined;
  gstInclusive?: boolean | undefined;
}

export interface CheckoutPreviewResult {
  basePricePaise: number;
  discountAmountPaise: number;
  taxableAmountPaise: number;
  taxAmountPaise: number;
  netAmountPaise: number;
  bonusTrialDays: number;
}

export function calculateCheckoutPreview(input: CheckoutPreviewInput): CheckoutPreviewResult {
  const basePricePaise = Math.max(0, Math.trunc(input.basePricePaise));
  const gstBps = Math.max(0, Math.trunc(input.gstBps ?? 1800));
  const gstInclusive = Boolean(input.gstInclusive);

  let discountAmountPaise = 0;
  let bonusTrialDays = 0;
  const val = Math.max(0, Math.trunc(input.discountValue ?? 0));

  if (input.discountType === 'PERCENT') {
    const rawPct = input.discountValueIsBps
      ? Math.floor((basePricePaise * val) / 10000)
      : Math.floor((basePricePaise * val) / 100);
    const cap = input.maxDiscountPaise ?? Infinity;
    discountAmountPaise = Math.min(basePricePaise, cap, rawPct);
  } else if (input.discountType === 'FLAT' || input.discountType === 'FLAT_PAISA') {
    discountAmountPaise = Math.min(basePricePaise, val);
  } else if (input.discountType === 'FREE_TRIAL_DAYS') {
    bonusTrialDays = val;
  }

  let taxableAmountPaise = 0;
  let taxAmountPaise = 0;
  let netAmountPaise = 0;

  if (gstInclusive) {
    netAmountPaise = Math.max(0, basePricePaise - discountAmountPaise);
    taxAmountPaise =
      netAmountPaise > 0 ? Math.floor((netAmountPaise * gstBps) / (10000 + gstBps)) : 0;
    taxableAmountPaise = netAmountPaise - taxAmountPaise;
  } else {
    taxableAmountPaise = Math.max(0, basePricePaise - discountAmountPaise);
    taxAmountPaise = Math.floor((taxableAmountPaise * gstBps) / 10000);
    netAmountPaise = taxableAmountPaise + taxAmountPaise;
  }

  return {
    basePricePaise,
    discountAmountPaise,
    taxableAmountPaise,
    taxAmountPaise,
    netAmountPaise,
    bonusTrialDays,
  };
}

export interface CommissionBreakdownInput {
  projectAmountPaise: number;
  commissionBps: number;
  gstOnCommissionBps: number;
  payerMode: CommissionPayerMode;
}

export interface CommissionBreakdownResult {
  projectAmountPaise: number;
  platformFeePaise: number;
  gstOnFeePaise: number;
  brandFeePaise: number;
  brandGstPaise: number;
  creatorFeePaise: number;
  creatorGstPaise: number;
  brandTotalPayablePaise: number;
  creatorNetReceivablePaise: number;
}

export function calculateCommissionBreakdown(
  input: CommissionBreakdownInput,
): CommissionBreakdownResult {
  const projectAmountPaise = Math.max(0, Math.trunc(input.projectAmountPaise));
  const commissionBps = Math.max(0, Math.trunc(input.commissionBps));
  const gstOnCommissionBps = Math.max(0, Math.trunc(input.gstOnCommissionBps));

  const platformFeePaise = Math.floor((projectAmountPaise * commissionBps) / 10000);
  const gstOnFeePaise = Math.floor((platformFeePaise * gstOnCommissionBps) / 10000);

  const totalFeeWithGstPaise = platformFeePaise + gstOnFeePaise;

  if (input.payerMode === 'BRAND_ADDED') {
    return {
      projectAmountPaise,
      platformFeePaise,
      gstOnFeePaise,
      brandFeePaise: platformFeePaise,
      brandGstPaise: gstOnFeePaise,
      creatorFeePaise: 0,
      creatorGstPaise: 0,
      brandTotalPayablePaise: projectAmountPaise + totalFeeWithGstPaise,
      creatorNetReceivablePaise: projectAmountPaise,
    };
  }

  if (input.payerMode === 'SPLIT') {
    const brandFeePaise = Math.floor(platformFeePaise / 2);
    const creatorFeePaise = platformFeePaise - brandFeePaise;
    const creatorTotalSharePaise = Math.floor((totalFeeWithGstPaise * 5000) / 10000);
    const brandTotalSharePaise = totalFeeWithGstPaise - creatorTotalSharePaise;
    const brandGstPaise = brandTotalSharePaise - brandFeePaise;
    const creatorGstPaise = creatorTotalSharePaise - creatorFeePaise;

    return {
      projectAmountPaise,
      platformFeePaise,
      gstOnFeePaise,
      brandFeePaise,
      brandGstPaise,
      creatorFeePaise,
      creatorGstPaise,
      brandTotalPayablePaise: projectAmountPaise + brandTotalSharePaise,
      creatorNetReceivablePaise: Math.max(0, projectAmountPaise - creatorTotalSharePaise),
    };
  }

  // Default: CREATOR_DEDUCTED
  return {
    projectAmountPaise,
    platformFeePaise,
    gstOnFeePaise,
    brandFeePaise: 0,
    brandGstPaise: 0,
    creatorFeePaise: platformFeePaise,
    creatorGstPaise: gstOnFeePaise,
    brandTotalPayablePaise: projectAmountPaise,
    creatorNetReceivablePaise: Math.max(0, projectAmountPaise - platformFeePaise - gstOnFeePaise),
  };
}

export function calculateQuotaPercentage(
  usedCount: number,
  limitValue: number | null | undefined,
): number {
  if (limitValue === null || limitValue === undefined || limitValue < 0) {
    return 0;
  }
  const safeUsed = Math.max(0, Math.trunc(usedCount));
  return Math.min(100, Math.round((safeUsed / Math.max(1, limitValue)) * 100));
}

export type QuotaTone = 'unlimited' | 'ok' | 'warn' | 'locked';

export function resolveQuotaTone(
  usedCount: number,
  limitValue: number | null | undefined,
): QuotaTone {
  if (limitValue === null || limitValue === undefined || limitValue < 0) {
    return 'unlimited';
  }
  const pct = calculateQuotaPercentage(usedCount, limitValue);
  if (pct >= 100) return 'locked';
  if (pct >= 70) return 'warn';
  return 'ok';
}
