'use client';

import React from 'react';
import { formatInrFromPaise } from '../../lib/monetization/money-math';

export interface OrderSummaryCardProps {
  planLabel: string;
  basePricePaise: number;
  discountPaise: number;
  couponCode?: string | null | undefined;
  bonusTrialDays?: number | undefined;
  taxPaise: number;
  finalPayablePaise: number;
  gstInclusive: boolean;
  billingModeLabel: string;
  submitting?: boolean | undefined;
  disabled?: boolean | undefined;
  onSubmit: () => void;
}

export function OrderSummaryCard({
  planLabel,
  basePricePaise,
  discountPaise,
  couponCode,
  bonusTrialDays = 0,
  taxPaise,
  finalPayablePaise,
  gstInclusive,
  billingModeLabel,
  submitting = false,
  disabled = false,
  onSubmit,
}: OrderSummaryCardProps) {
  const taxableSubtotalPaise = gstInclusive
    ? Math.max(0, finalPayablePaise - taxPaise)
    : Math.max(0, basePricePaise - discountPaise);

  const ctaLabel = submitting
    ? 'Creating checkout...'
    : finalPayablePaise === 0
      ? 'Activate for ₹0'
      : `Pay ${formatInrFromPaise(finalPayablePaise)} with Razorpay`;

  return (
    <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5 sm:p-6 shadow-[0_1px_2px_rgba(22,19,17,0.04)] tabular-nums">
      <h3 className="text-[16px] font-extrabold text-[#161311] mb-3">Order Summary</h3>

      <div className="space-y-2 text-[13px] text-[#6B635A]">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate">{planLabel}</span>
          <strong className="text-[#161311] shrink-0">{formatInrFromPaise(basePricePaise)}</strong>
        </div>

        {discountPaise > 0 ? (
          <div className="flex items-center justify-between gap-2 text-[#1F8A59] font-bold">
            <span>Coupon {couponCode ? `(${couponCode})` : ''}</span>
            <span>-{formatInrFromPaise(discountPaise)}</span>
          </div>
        ) : null}

        {bonusTrialDays > 0 ? (
          <div className="flex items-center justify-between gap-2 text-[#1D4ED8] font-bold">
            <span>Bonus Free Trial {couponCode ? `(${couponCode})` : ''}</span>
            <span>+{bonusTrialDays} days</span>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <span>Taxable subtotal</span>
          <span>{formatInrFromPaise(taxableSubtotalPaise)}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>GST ({gstInclusive ? 'included' : 'extra'})</span>
          <span>{formatInrFromPaise(taxPaise)}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span>Billing mode</span>
          <strong className="text-[#161311]">{billingModeLabel}</strong>
        </div>

        <div className="border-t border-[#EFEAE1] pt-3 mt-2 flex items-center justify-between gap-2 text-[16px] font-extrabold text-[#161311]">
          <span>Final payable total</span>
          <span>{formatInrFromPaise(finalPayablePaise)}</span>
        </div>
      </div>

      <button
        type="button"
        disabled={disabled || submitting}
        onClick={onSubmit}
        className="w-full mt-4 min-h-[46px] px-5 py-3 rounded-full border border-[#161311] bg-[#FFD64A] hover:bg-[#F4C832] disabled:opacity-50 disabled:cursor-not-allowed text-[#161311] text-[13px] font-extrabold shadow-[0_2px_0_#161311] transition-colors"
      >
        {ctaLabel}
      </button>
    </div>
  );
}
