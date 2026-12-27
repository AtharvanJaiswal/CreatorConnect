'use client';

import React from 'react';
import { Check } from 'lucide-react';
import type { SubscriptionPlanDto, SubscriptionPlanVersionDto } from '@creatorconnect/contracts';
import { formatInrWholeFromPaise } from '../../lib/monetization/money-math';
import { StatusPill } from './StatusPill';

export interface PlanCardProps {
  plan: SubscriptionPlanDto;
  version: SubscriptionPlanVersionDto | null;
  isSelected: boolean;
  isCurrentPlan: boolean;
  isLowerTier?: boolean;
  featureLabels?: Record<string, string>;
  onSelect: (plan: SubscriptionPlanDto, version: SubscriptionPlanVersionDto | null) => void;
}

export function PlanCard({
  plan,
  version,
  isSelected,
  isCurrentPlan,
  isLowerTier = false,
  featureLabels,
  onSelect,
}: PlanCardProps) {
  const pricePaise = version?.pricePaise ?? 0;
  const cycleLabel =
    version?.billingCycle === 'YEARLY'
      ? '/ year'
      : version?.billingCycle === 'QUARTERLY'
        ? '/ quarter'
        : version?.billingCycle === 'LIFETIME'
          ? 'lifetime'
          : '/ month';

  const entitlements = version?.entitlements ?? [];

  return (
    <div
      className={`rounded-[20px] p-5 sm:p-6 flex flex-col gap-4 transition-all bg-white border ${
        isSelected
          ? 'border-2 border-[#161311] bg-[#FFFDF6] shadow-[0_6px_20px_rgba(22,19,17,0.08)]'
          : 'border-[#E8E1D6] hover:border-[#161311]'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[17px] font-extrabold text-[#161311] tracking-[-0.02em] truncate">
            {plan.name}
          </h3>
          {plan.description ? (
            <p className="text-[12px] text-[#6B635A] mt-1 line-clamp-2">{plan.description}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isCurrentPlan ? (
            <StatusPill tone="ok">Current Plan</StatusPill>
          ) : plan.isPopular || plan.badgeText ? (
            <StatusPill tone="gold">{plan.badgeText || 'Most Popular'}</StatusPill>
          ) : null}
        </div>
      </div>

      <div className="flex items-baseline gap-1.5 tabular-nums">
        <span className="text-[30px] font-extrabold tracking-[-0.04em] text-[#161311]">
          {version ? formatInrWholeFromPaise(pricePaise) : '—'}
        </span>
        {version && pricePaise > 0 ? (
          <span className="text-[12.5px] font-semibold text-[#8E857B]">{cycleLabel}</span>
        ) : null}
      </div>

      <ul className="space-y-2 text-[12.5px] text-[#6B635A] flex-1">
        {entitlements.length > 0 ? (
          entitlements.slice(0, 8).map((ent) => {
            const label =
              featureLabels?.[ent.featureKey] ??
              ent.featureKey.replace(/^[^.]+\./, '').replaceAll('_', ' ');
            const displayVal =
              ent.value === '-1'
                ? 'Unlimited'
                : ent.value === 'true'
                  ? 'Included'
                  : ent.value === 'false'
                    ? 'Not included'
                    : ent.value;
            return (
              <li key={ent.featureKey} className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#1F8A59] mt-0.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="capitalize font-semibold text-[#161311]">{label}:</span>{' '}
                  <span className="tabular-nums">{displayVal}</span>
                </span>
              </li>
            );
          })
        ) : (
          <li className="text-[#8E857B]">Standard platform limits configured in Admin Console.</li>
        )}
      </ul>

      <button
        type="button"
        disabled={!version || isCurrentPlan}
        onClick={() => onSelect(plan, version)}
        className={`w-full min-h-[42px] px-4 py-2.5 rounded-full text-[12.5px] font-extrabold transition-colors ${
          isCurrentPlan
            ? 'bg-[#F2EDE4] text-[#6B635A] border border-[#E8E1D6] cursor-default'
            : isSelected
              ? 'bg-[#FFD64A] text-[#161311] border border-[#161311] shadow-[0_2px_0_#161311] hover:bg-[#F4C832]'
              : 'bg-white text-[#161311] border border-[#D8CFC2] hover:border-[#161311] hover:bg-[#FAF7F2]'
        }`}
      >
        {isCurrentPlan
          ? 'Active on Your Account'
          : !version
            ? 'Unavailable for Cycle'
            : isLowerTier
              ? `Switch to ${plan.name}`
              : isSelected
                ? 'Continue to Checkout →'
                : `Select ${plan.name}`}
      </button>
    </div>
  );
}
