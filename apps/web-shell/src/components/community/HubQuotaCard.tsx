'use client';

import React from 'react';
import Link from 'next/link';
import { Lock, MapPin, Plus } from 'lucide-react';
import type { CityHub } from '../../types/community';
import { computeHubQuota, MAX_FOLLOWED_HUBS } from '../../lib/community-utils';

export interface HubQuotaCardProps {
  hubs: readonly CityHub[];
  followedCities: readonly string[];
  busyCity?: string | null | undefined;
  onFollow?: ((city: string) => void) | undefined;
  onUnfollow?: ((city: string) => void) | undefined;
  onOpenPickerModal?: (() => void) | undefined;
}

export function HubQuotaCard({
  hubs,
  followedCities,
  busyCity,
  onFollow,
  onUnfollow,
  onOpenPickerModal,
}: HubQuotaCardProps) {
  const quota = computeHubQuota(followedCities, MAX_FOLLOWED_HUBS);

  return (
    <section
      aria-label="Followed City Hubs and Quota"
      className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col"
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <h2 className="text-[15px] font-black text-[#14110F]">My City Hubs</h2>
        <span
          data-testid="hub-quota-counter"
          className="font-mono text-[12px] font-extrabold text-[#C98A16]"
        >
          {quota.used} / {quota.max}
        </span>
      </div>

      <div
        role="progressbar"
        aria-valuenow={quota.used}
        aria-valuemin={0}
        aria-valuemax={quota.max}
        aria-label="Followed hubs quota"
        className="h-2 w-full bg-[#F2ECE1] rounded-full overflow-hidden mb-3"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#FFD64A] to-[#C98A16] transition-all"
          style={{ width: `${quota.percent}%` }}
        />
      </div>

      {quota.isFull ? (
        <div className="mb-3 rounded-[12px] border border-[#EED096] bg-[#FFF5DD] px-3 py-2 text-[11px] font-bold text-[#6E5118]">
          5-city limit reached. Unfollow a hub to add a new regional feed.
        </div>
      ) : null}

      <div className="space-y-2">
        {hubs.length === 0 ? (
          <div className="rounded-[14px] border border-dashed border-[#E7E0D5] bg-[#FAF6EF] px-4 py-5 text-center text-[12px] font-semibold text-[#6F675E]">
            No active communities yet — check back soon.
          </div>
        ) : (
          hubs.map((hub) => {
            const isBusy = busyCity?.toLowerCase() === hub.city.toLowerCase();
            return (
              <div
                key={hub.slug}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[14px] border-[1.5px] ${
                  hub.isPrimary ? 'border-[#FFD64A] bg-[#FFFDF4]' : 'border-[#E7E0D5] bg-[#FAF6EF]'
                }`}
              >
                <Link
                  href={`/community/${hub.slug}`}
                  className="min-w-0 flex items-center gap-2 hover:underline"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#C98A16] shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-black text-[#14110F] truncate">
                      {hub.name}
                    </div>
                    <div className="text-[10.5px] font-semibold text-[#A39A8F]">
                      {hub.membersCount.toLocaleString('en-IN')} creators
                    </div>
                  </div>
                </Link>

                {hub.isPrimary ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] text-[#14110F] text-[10px] font-black shrink-0">
                    <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                    <span>PRIMARY</span>
                  </span>
                ) : hub.isFollowing ? (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onUnfollow?.(hub.city)}
                    className="px-2.5 py-1 rounded-full bg-[#14110F] text-white text-[11px] font-extrabold hover:bg-[#2A2521] disabled:opacity-50 shrink-0"
                  >
                    {isBusy ? 'Updating…' : 'Following ✓'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onFollow?.(hub.city)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border-[1.5px] border-[#14110F] text-[#14110F] text-[11px] font-extrabold hover:bg-[#FAF6EF] disabled:opacity-50 shrink-0"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>{isBusy ? 'Saving…' : 'Follow'}</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {onOpenPickerModal ? (
        <button
          type="button"
          onClick={onOpenPickerModal}
          className="mt-3 w-full h-9 rounded-full bg-[#F2ECE1] hover:bg-[#E7E0D5] text-[#14110F] text-[12px] font-extrabold transition-colors"
        >
          Search &amp; Manage Hubs
        </button>
      ) : null}
    </section>
  );
}
