'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Info, MapPin, Search, Users } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { apiClient } from '../../../../lib/api-client';
import { communityService } from '../../../../lib/community-service';
import {
  buildCityHubs,
  computeHubQuota,
  extractUserPrimaryCity,
  MAX_FOLLOWED_HUBS,
} from '../../../../lib/community-utils';
import type { ManagedCommunity } from '../../../../types/community';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { CommunitySubnav } from '../../../../components/community/CommunitySubnav';
import { HubQuotaCard } from '../../../../components/community/HubQuotaCard';
import { CommunityActionModal } from '../../../../components/community/CommunityActionModal';

export default function CommunityHubsPage() {
  const { accessToken } = useAuth();

  const [followedCities, setFollowedCities] = useState<string[]>([]);
  const [primaryCity, setPrimaryCity] = useState<string | null>(null);
  const [managedCommunities, setManagedCommunities] = useState<ManagedCommunity[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [busyCity, setBusyCity] = useState<string | null>(null);
  const [limitModalOpen, setLimitModalOpen] = useState(false);
  const [blockedCityName, setBlockedCityName] = useState('Delhi');

  const loadHubs = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [profileRes, followedRes, managedRes] = await Promise.all([
        apiClient
          .get<{ locationCity?: string | null }>('/api/v1/profiles/me', { token: accessToken })
          .catch(() => ({ locationCity: null })),
        communityService.getFollowedHubs(accessToken),
        communityService.listCommunities({ limit: 30 }, accessToken).catch(() => ({
          items: [] as ManagedCommunity[],
          nextCursor: null,
          hasMore: false,
          total: 0,
        })),
      ]);

      const followed = Array.isArray(followedRes?.cities) ? followedRes.cities : [];
      setFollowedCities(followed);
      setPrimaryCity(extractUserPrimaryCity(profileRes?.locationCity, followed));
      setManagedCommunities(managedRes.items || []);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load city hubs.');
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadHubs();
  }, [loadHubs]);

  const hubs = useMemo(() => {
    const all = buildCityHubs(followedCities, primaryCity);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((h) => h.city.toLowerCase().includes(q) || h.name.toLowerCase().includes(q));
  }, [followedCities, primaryCity, searchQuery]);

  const handleFollow = async (city: string) => {
    if (!accessToken) return;
    const quota = computeHubQuota(followedCities, MAX_FOLLOWED_HUBS);
    const alreadyFollowing = followedCities.some(
      (c) => c.trim().toLowerCase() === city.trim().toLowerCase(),
    );
    if (!alreadyFollowing && quota.isFull) {
      setBlockedCityName(city);
      setLimitModalOpen(true);
      return;
    }
    setBusyCity(city);
    try {
      await communityService.followHub(city, accessToken);
      setFollowedCities((prev) => (alreadyFollowing ? prev : [...prev, city]));
      setNoticeMsg(`Following ${city} Hub.`);
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Failed to follow hub.');
    } finally {
      setBusyCity(null);
    }
  };

  const handleUnfollow = async (city: string) => {
    if (!accessToken) return;
    if (primaryCity && primaryCity.toLowerCase() === city.toLowerCase()) {
      setNoticeMsg('Your home primary hub is locked and cannot be unfollowed.');
      return;
    }
    setBusyCity(city);
    try {
      await communityService.unfollowHub(city, accessToken);
      setFollowedCities((prev) =>
        prev.filter((c) => c.trim().toLowerCase() !== city.trim().toLowerCase()),
      );
      setNoticeMsg(`Unfollowed ${city} Hub.`);
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Failed to unfollow hub.');
    } finally {
      setBusyCity(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black mb-1.5">
          J08 · HUBS &amp; 5-CITY QUOTA
        </span>
        <h1 className="text-[28px] font-black tracking-[-0.03em] text-[#14110F]">
          Regional Hubs &amp;{' '}
          <em className="font-auth-serif-italic font-normal text-[#C98A16]">Following</em>
        </h1>
        <p className="text-[13px] text-[#6F675E]">
          Follow up to 5 city hubs across India. Your primary home city stays pinned automatically.
        </p>
      </div>

      <CommunitySubnav activeTab="HUBS" activeCity={primaryCity} />

      <div className="relative max-w-md">
        <label htmlFor="hubs-search-input" className="sr-only">
          Search city hubs
        </label>
        <Search
          className="w-4 h-4 text-[#A39A8F] absolute left-3.5 top-1/2 -translate-y-1/2"
          aria-hidden="true"
        />
        <input
          id="hubs-search-input"
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search hubs (Noida, Mumbai, Delhi...)"
          className="w-full h-10 pl-10 pr-4 rounded-full border-[1.5px] border-[#E7E0D5] bg-white text-[13px] text-[#14110F]"
        />
      </div>

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#E7E0D5] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#14110F]"
        >
          {noticeMsg}
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        skeletonVariant="split"
        onRetry={() => void loadHubs()}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.35fr] gap-5 items-start">
          <HubQuotaCard
            hubs={hubs}
            followedCities={followedCities}
            busyCity={busyCity}
            onFollow={(c) => void handleFollow(c)}
            onUnfollow={(c) => void handleUnfollow(c)}
          />

          <section className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-black text-[#14110F]">Managed Communities</h2>
              <span className="text-[11px] font-bold text-[#6F675E]">
                {managedCommunities.length} listed
              </span>
            </div>

            {managedCommunities.length === 0 ? (
              <div className="rounded-[14px] border border-[#EED096] bg-[#FFF5DD] p-3.5 text-[12px] text-[#6E5118] flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#C98A16]" aria-hidden="true" />
                <span>
                  City topic subscriptions operate via city strings cleanly. Managed hub directory
                  cards appear here when provisioned by operations admins.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {managedCommunities.map((comm) => (
                  <div
                    key={comm.id}
                    className="rounded-[16px] border-[1.5px] border-[#E7E0D5] bg-[#FAF6EF] p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[14px] font-black text-[#14110F] truncate">
                          {comm.name}
                        </h3>
                        {comm.isOfficial ? (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[9.5px] font-black">
                            OFFICIAL
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[12px] text-[#6F675E] mt-0.5 line-clamp-2">
                        {comm.description}
                      </p>
                      <div className="mt-1.5 flex items-center gap-3 text-[11px] font-bold text-[#A39A8F]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>{comm.city}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3" aria-hidden="true" />
                          <span>{comm.membersCount} members</span>
                        </span>
                      </div>
                    </div>
                    <Link
                      href={`/community/${comm.city.toLowerCase()}`}
                      className="px-3.5 py-1.5 rounded-full bg-[#14110F] text-white text-[11.5px] font-extrabold shrink-0"
                    >
                      Open Feed →
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </ModuleStateView>

      {/* DLG-71 Hub Limit Dialog */}
      <CommunityActionModal
        isOpen={limitModalOpen}
        dialogId="DLG-71"
        targetCity={blockedCityName}
        availableHubs={hubs}
        followedCitiesCount={followedCities.length}
        onClose={() => setLimitModalOpen(false)}
        onFollowHubFromModal={async (city) => {
          await handleFollow(city);
          setLimitModalOpen(false);
        }}
      />
    </div>
  );
}
