import { describe, expect, it } from 'vitest';
import {
  calculateCheckoutPreview,
  calculateCommissionBreakdown,
  calculateQuotaPercentage,
  formatInrFromPaise,
  formatInrWholeFromPaise,
  resolveQuotaTone,
  rupeesInputToPaise,
} from './money-math';

describe('Module L money-math (strict integer paise)', () => {
  it('formats paise into INR cleanly without float drift', () => {
    expect(formatInrFromPaise(49900)).toBe('₹499.00');
    expect(formatInrFromPaise(1845000)).toBe('₹18,450.00');
    expect(formatInrWholeFromPaise(49900)).toBe('₹499');
    expect(rupeesInputToPaise('1000')).toBe(100000);
  });

  it('computes PERCENT coupon with cap, FLAT coupon, 100%-off bypass, and gstInclusive true/false', () => {
    // 1. PERCENT with maxDiscountPaise cap & GST extra
    const pctCapped = calculateCheckoutPreview({
      basePricePaise: 149900,
      discountType: 'PERCENT',
      discountValue: 50,
      maxDiscountPaise: 50000,
      gstBps: 1800,
      gstInclusive: false,
    });
    expect(pctCapped.discountAmountPaise).toBe(50000);
    expect(pctCapped.taxableAmountPaise).toBe(99900);
    expect(pctCapped.taxAmountPaise).toBe(17982);
    expect(pctCapped.netAmountPaise).toBe(117882);

    // 2. FLAT coupon & gstInclusive=true
    const flatIncl = calculateCheckoutPreview({
      basePricePaise: 49900,
      discountType: 'FLAT',
      discountValue: 10000,
      gstBps: 1800,
      gstInclusive: true,
    });
    expect(flatIncl.discountAmountPaise).toBe(10000);
    expect(flatIncl.netAmountPaise).toBe(39900);
    expect(flatIncl.taxableAmountPaise + flatIncl.taxAmountPaise).toBe(39900);

    // 3. 100%-off bypass -> 0 tax & 0 net payable
    const free = calculateCheckoutPreview({
      basePricePaise: 99900,
      discountType: 'PERCENT',
      discountValue: 100,
      gstBps: 1800,
      gstInclusive: false,
    });
    expect(free.netAmountPaise).toBe(0);
    expect(free.taxAmountPaise).toBe(0);
  });

  it('calculates CREATOR_DEDUCTED, BRAND_ADDED, and SPLIT commission + GST identically to backend', () => {
    const projectAmountPaise = 100_000; // ₹1,000
    const commissionBps = 1000; // 10%
    const gstOnCommissionBps = 1800; // 18%

    const creatorDeducted = calculateCommissionBreakdown({
      projectAmountPaise,
      commissionBps,
      gstOnCommissionBps,
      payerMode: 'CREATOR_DEDUCTED',
    });
    expect(creatorDeducted.platformFeePaise).toBe(10_000);
    expect(creatorDeducted.gstOnFeePaise).toBe(1_800);
    expect(creatorDeducted.brandTotalPayablePaise).toBe(100_000);
    expect(creatorDeducted.creatorNetReceivablePaise).toBe(88_200);

    const brandAdded = calculateCommissionBreakdown({
      projectAmountPaise,
      commissionBps,
      gstOnCommissionBps,
      payerMode: 'BRAND_ADDED',
    });
    expect(brandAdded.brandTotalPayablePaise).toBe(111_800);
    expect(brandAdded.creatorNetReceivablePaise).toBe(100_000);

    const split = calculateCommissionBreakdown({
      projectAmountPaise,
      commissionBps,
      gstOnCommissionBps,
      payerMode: 'SPLIT',
    });
    expect(split.brandFeePaise).toBe(5_000);
    expect(split.creatorFeePaise).toBe(5_000);
    expect(split.brandGstPaise).toBe(900);
    expect(split.creatorGstPaise).toBe(900);
    expect(split.brandTotalPayablePaise).toBe(105_900);
    expect(split.creatorNetReceivablePaise).toBe(94_100);
  });

  it('handles unlimited null/negative quota limits without dividing by zero', () => {
    expect(calculateQuotaPercentage(12, null)).toBe(0);
    expect(calculateQuotaPercentage(12, -1)).toBe(0);
    expect(resolveQuotaTone(12, null)).toBe('unlimited');

    expect(calculateQuotaPercentage(5, 10)).toBe(50);
    expect(resolveQuotaTone(5, 10)).toBe('ok');

    expect(calculateQuotaPercentage(8, 10)).toBe(80);
    expect(resolveQuotaTone(8, 10)).toBe('warn');

    expect(calculateQuotaPercentage(5, 5)).toBe(100);
    expect(resolveQuotaTone(5, 5)).toBe('locked');
  });
});
