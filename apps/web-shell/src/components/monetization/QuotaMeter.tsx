'use client';

import React from 'react';
import type { ResolvedFeatureEntitlement } from '@creatorconnect/contracts';
import { calculateQuotaPercentage, resolveQuotaTone } from '../../lib/monetization/money-math';
import { QUOTA_TONE_STYLES } from '../../lib/monetization/subscription-status-config';

export interface QuotaMeterProps {
  feature: ResolvedFeatureEntitlement;
  onLimitAction?: ((feature: ResolvedFeatureEntitlement) => void) | undefined;
}

export function QuotaMeter({ feature, onLimitAction }: QuotaMeterProps) {
  const isIntLimit =
    feature.valueType === 'INTEGER_LIMIT' && typeof feature.typedValue === 'number';
  const limitValue = isIntLimit ? (feature.typedValue as number) : null;
  const usedCount = feature.usedCount ?? 0;

  if (!isIntLimit) {
    const enabled = feature.valueType === 'BOOLEAN' ? feature.typedValue === true : true;
    const textValue =
      feature.valueType === 'BOOLEAN'
        ? enabled
          ? 'Unlocked'
          : 'Locked'
        : String(feature.typedValue);

    return (
      <div className="flex items-center justify-between gap-3 rounded-[14px] border border-[#E8E1D6] bg-[#FAF7F2] px-3.5 py-2.5">
        <div className="min-w-0">
          <div className="text-[12.5px] font-bold text-[#161311] truncate">{feature.name}</div>
          <div className="text-[11px] text-[#8E857B]">{feature.module}</div>
        </div>
        <span
          className={`text-[11.5px] font-extrabold shrink-0 ${
            enabled ? 'text-[#1F8A59]' : 'text-[#8E857B]'
          }`}
        >
          {textValue}
        </span>
      </div>
    );
  }

  const isUnlimited = limitValue === null || limitValue < 0;
  const pct = calculateQuotaPercentage(usedCount, limitValue);
  const tone = resolveQuotaTone(usedCount, limitValue);
  const style = QUOTA_TONE_STYLES[tone];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-[12.5px] font-bold">
        <span className="text-[#161311] truncate">{feature.name}</span>
        <div className="flex items-center gap-2 shrink-0 tabular-nums">
          <span className={style.badgeClass}>
            {isUnlimited ? 'Unlimited' : `${usedCount} / ${limitValue}`}
          </span>
          {tone === 'locked' && onLimitAction ? (
            <button
              type="button"
              onClick={() => onLimitAction(feature)}
              className="rounded-full bg-[#FCF4E3] border border-[#A86F0A]/30 px-2 py-0.5 text-[10.5px] font-extrabold text-[#A86F0A] hover:bg-[#FFD64A] hover:text-[#161311]"
            >
              Upgrade
            </button>
          ) : null}
        </div>
      </div>
      <div className="h-2 w-full rounded-full bg-[#F2EDE4] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${style.fillClass}`}
          style={{ width: isUnlimited ? '100%' : `${pct}%` }}
        />
      </div>
    </div>
  );
}
