'use client';

import React from 'react';
import { PORTFOLIO_TYPE_FILTERS, type PortfolioFilterId } from '../../lib/portfolio-config';
import { computePortfolioQuota } from '../../lib/portfolio-utils';

export interface PortfolioQuotaBarProps {
  activeFilter: PortfolioFilterId;
  counts: Record<PortfolioFilterId, number>;
  onFilterChange: (filter: PortfolioFilterId) => void;
  quotaUsed: number;
  quotaLimit: number | null;
}

export function PortfolioQuotaBar({
  activeFilter,
  counts,
  onFilterChange,
  quotaUsed,
  quotaLimit,
}: PortfolioQuotaBarProps) {
  const quota = computePortfolioQuota(quotaUsed, quotaLimit);
  const fillClass =
    quota.statusTone === 'err'
      ? 'bg-[#D8483C]'
      : quota.statusTone === 'warn'
        ? 'bg-[#C98A16]'
        : 'bg-[#FFD64A]';

  return (
    <div className="bg-white border border-[#E7E0D5] rounded-[20px] px-4 sm:px-5 py-3.5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-wrap items-center justify-between gap-4 mb-5">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter portfolio items">
        {PORTFOLIO_TYPE_FILTERS.map((f) => {
          const selected = activeFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onFilterChange(f.id)}
              className={`px-3 py-1 rounded-full text-[11.5px] font-bold transition-colors whitespace-nowrap ${
                selected
                  ? 'bg-[#14110F] text-white'
                  : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
              }`}
            >
              {f.icon ? `${f.icon} ` : ''}
              {f.label} ({counts[f.id] ?? 0})
            </button>
          );
        })}
      </div>

      <div className="min-w-0 w-full sm:min-w-[200px] sm:flex-1 sm:max-w-[280px]">
        <div className="flex items-center justify-between text-[11.5px] font-bold mb-1.5">
          <span className="text-[#A39A8F]">Portfolio Count</span>
          <span className="text-[#14110F]">
            {quota.limit !== null
              ? `${quota.used} / ${quota.limit} slots`
              : `${quota.used} ${quota.used === 1 ? 'item' : 'items'} (no cap from server)`}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Portfolio quota usage"
          aria-valuemin={0}
          aria-valuemax={quota.limit ?? Math.max(1, quota.used)}
          aria-valuenow={quota.used}
          className="w-full h-[7px] rounded-full bg-[#F2ECE1] overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-all ${fillClass}`}
            style={{
              width: `${quota.limit !== null ? quota.percentage : quota.used > 0 ? 100 : 0}%`,
            }}
          />
        </div>
      </div>
    </div>
  );
}
