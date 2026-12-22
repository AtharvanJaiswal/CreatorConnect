'use client';

import React from 'react';
import {
  BUDGET_RANGE_OPTIONS,
  DISCOVERY_ROLE_TABS,
  DISCOVERY_SORT_OPTIONS,
  FOLLOWER_TIERS,
} from '../../lib/discovery-config';
import { CREATOR_HUB_CITIES } from '../../lib/profile-config';
import type {
  DiscoveryRoleTab,
  DiscoverySortOption,
  DiscoveryUrlFilters,
} from '../../lib/discovery-utils';

export interface DiscoveryFilterPanelProps {
  filters: DiscoveryUrlFilters;
  onChange: (next: DiscoveryUrlFilters) => void;
  onReset: () => void;
  categories?: Array<{ id: string; slug: string; name: string }>;
  compact?: boolean;
}

export function DiscoveryFilterPanel({
  filters,
  onChange,
  onReset,
  categories = [],
  compact = false,
}: DiscoveryFilterPanelProps) {
  const activeRole: DiscoveryRoleTab = filters.role || 'ALL';
  const activeSort: DiscoverySortOption = filters.sort || 'relevance';

  const selectFollowerTier = (min?: number, max?: number) => {
    const next: DiscoveryUrlFilters = { ...filters };
    if (min !== undefined) next.minFollowers = min;
    else delete next.minFollowers;
    if (max !== undefined) next.maxFollowers = max;
    else delete next.maxFollowers;
    onChange(next);
  };

  const selectBudgetTier = (min?: number, max?: number) => {
    const next: DiscoveryUrlFilters = { ...filters };
    if (min !== undefined) next.minRate = min;
    else delete next.minRate;
    if (max !== undefined) next.maxRate = max;
    else delete next.maxRate;
    onChange(next);
  };

  return (
    <div className="bg-white border border-[#E7E0D5] rounded-[22px] p-5 space-y-5 shadow-[0_3px_12px_rgba(20,17,15,0.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[14px] font-black text-[#14110F]">Role &amp; Directory Filters</div>
        <button
          type="button"
          onClick={onReset}
          className="text-[12px] font-bold text-[#6F675E] hover:text-[#14110F] underline"
        >
          Reset all
        </button>
      </div>

      {/* Role Tabs */}
      <div className="flex flex-wrap gap-2">
        {DISCOVERY_ROLE_TABS.map((tab) => {
          const isSelected = activeRole === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange({ ...filters, role: tab.id })}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
                isSelected
                  ? 'bg-[#14110F] text-white'
                  : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className={`grid grid-cols-1 ${compact ? 'md:grid-cols-2' : 'md:grid-cols-3'} gap-4`}>
        {/* City & Hub */}
        <div>
          <label
            htmlFor="filter-city"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-1.5"
          >
            City &amp; Hub
          </label>
          <select
            id="filter-city"
            value={filters.city || ''}
            onChange={(e) => {
              const next: DiscoveryUrlFilters = { ...filters };
              if (e.target.value) next.city = e.target.value;
              else delete next.city;
              onChange(next);
            }}
            className="w-full h-10 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-[13px] font-semibold text-[#14110F]"
          >
            <option value="">All India Hubs</option>
            {CREATOR_HUB_CITIES.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 mt-2 text-[12px] font-semibold text-[#6F675E] cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(filters.includeNearby)}
              onChange={(e) => {
                const next: DiscoveryUrlFilters = { ...filters };
                if (e.target.checked) next.includeNearby = true;
                else delete next.includeNearby;
                onChange(next);
              }}
              className="rounded border-[#D8D1C6]"
            />
            <span>Include nearby NCR/MMR hubs</span>
          </label>
        </div>

        {/* Category */}
        <div>
          <label
            htmlFor="filter-category"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-1.5"
          >
            Category / Niche
          </label>
          <select
            id="filter-category"
            value={filters.category || ''}
            onChange={(e) => {
              const next: DiscoveryUrlFilters = { ...filters };
              if (e.target.value) next.category = e.target.value;
              else delete next.category;
              onChange(next);
            }}
            className="w-full h-10 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-[13px] font-semibold text-[#14110F]"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.name}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        {/* Sort */}
        <div>
          <label
            htmlFor="filter-sort"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-1.5"
          >
            Sort Order
          </label>
          <select
            id="filter-sort"
            value={activeSort}
            onChange={(e) => onChange({ ...filters, sort: e.target.value as DiscoverySortOption })}
            className="w-full h-10 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] px-3 text-[13px] font-semibold text-[#14110F]"
          >
            {DISCOVERY_SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Follower Tiers */}
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-2">
          Follower Tier
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FOLLOWER_TIERS.map((tier) => {
            const active =
              (filters.minFollowers ?? undefined) === tier.min &&
              (filters.maxFollowers ?? undefined) === tier.max;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => selectFollowerTier(tier.min, tier.max)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-bold transition-colors ${
                  active
                    ? 'bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F]'
                    : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                }`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* INR Budget Tiers */}
      <div>
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-2">
          Rate / Budget (INR)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {BUDGET_RANGE_OPTIONS.map((tier) => {
            const active =
              (filters.minRate ?? undefined) === tier.min &&
              (filters.maxRate ?? undefined) === tier.max;
            return (
              <button
                key={tier.id}
                type="button"
                onClick={() => selectBudgetTier(tier.min, tier.max)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-bold transition-colors ${
                  active
                    ? 'bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F]'
                    : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                }`}
              >
                {tier.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Toggles */}
      <div className="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            const next: DiscoveryUrlFilters = { ...filters };
            if (!filters.verified) next.verified = true;
            else delete next.verified;
            onChange(next);
          }}
          className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${
            filters.verified
              ? 'bg-[#EAF7F0] border-[#2E9E6B] text-[#2E9E6B]'
              : 'bg-white border-[#E7E0D5] text-[#6F675E]'
          }`}
        >
          Verified Only ✓
        </button>

        <button
          type="button"
          onClick={() => {
            const next: DiscoveryUrlFilters = { ...filters };
            if (!filters.availableNow) next.availableNow = true;
            else delete next.availableNow;
            onChange(next);
          }}
          className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${
            filters.availableNow
              ? 'bg-[#EAF7F0] border-[#2E9E6B] text-[#2E9E6B]'
              : 'bg-white border-[#E7E0D5] text-[#6F675E]'
          }`}
        >
          Available Now
        </button>

        <button
          type="button"
          onClick={() => {
            const next: DiscoveryUrlFilters = { ...filters };
            if (!filters.hasPortfolio) next.hasPortfolio = true;
            else delete next.hasPortfolio;
            onChange(next);
          }}
          className={`px-3.5 py-1.5 rounded-full text-[12px] font-bold border transition-colors ${
            filters.hasPortfolio
              ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
              : 'bg-white border-[#E7E0D5] text-[#6F675E]'
          }`}
        >
          Has Portfolio
        </button>
      </div>
    </div>
  );
}
