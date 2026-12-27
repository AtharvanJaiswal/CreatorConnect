'use client';

import React from 'react';
import { formatInrFromPaise, rupeesInputToPaise } from '../../lib/monetization/money-math';

export interface MoneyInputProps {
  id?: string | undefined;
  label: string;
  valueRupees: string;
  maxPaise?: number | undefined;
  minPaise?: number | undefined;
  quickPresetPaise?: number | undefined;
  onChangeRupees: (nextValue: string) => void;
}

export function MoneyInput({
  id = 'money-input',
  label,
  valueRupees,
  maxPaise,
  minPaise,
  quickPresetPaise,
  onChangeRupees,
}: MoneyInputProps) {
  const applyPaise = (paise: number) => {
    const whole = Math.floor(paise / 100);
    onChangeRupees(String(whole));
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-extrabold text-[#161311]">
          {label}
          {minPaise ? (
            <span className="ml-1.5 text-[11.5px] font-semibold text-[#8E857B]">
              (Min {formatInrFromPaise(minPaise)})
            </span>
          ) : null}
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          {quickPresetPaise && quickPresetPaise > 0 ? (
            <button
              type="button"
              onClick={() => applyPaise(quickPresetPaise)}
              className="rounded-full border border-[#E8E1D6] bg-[#F2EDE4] hover:border-[#161311] px-2.5 py-1 text-[11px] font-bold text-[#161311]"
            >
              Try {formatInrFromPaise(quickPresetPaise)}
            </button>
          ) : null}

          {maxPaise !== undefined && maxPaise > 0 ? (
            <button
              type="button"
              onClick={() => applyPaise(maxPaise)}
              className="rounded-full border border-[#161311]/20 bg-[#FFD64A] hover:bg-[#F4C832] px-2.5 py-1 text-[11px] font-extrabold text-[#161311]"
            >
              Max {formatInrFromPaise(maxPaise)}
            </button>
          ) : null}
        </div>
      </div>

      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] font-extrabold text-[#6B635A] pointer-events-none">
          ₹
        </span>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={valueRupees}
          onChange={(e) => onChangeRupees(e.target.value)}
          className="w-full rounded-[14px] border border-[#D8CFC2] bg-[#FAF7F2] focus:bg-white focus:border-[#161311] pl-8 pr-4 py-3 text-[20px] font-extrabold font-mono text-[#161311] tabular-nums outline-none"
        />
      </div>

      <div className="text-[11px] text-[#8E857B] tabular-nums">
        Entered: {formatInrFromPaise(rupeesInputToPaise(valueRupees))}
      </div>
    </div>
  );
}
