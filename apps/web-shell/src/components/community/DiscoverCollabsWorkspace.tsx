'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Compass, MapPin, MessageSquarePlus } from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { apiClient } from '../../lib/api-client';
import { communityService } from '../../lib/community-service';
import { extractUserPrimaryCity } from '../../lib/community-utils';
import type { CollabProfileCard } from '../../types/community';
import { ModuleStateView } from '../applications-invites/ModuleStateView';
import { MessagingActionModal } from '../messaging/MessagingActionModal';
import { CityRadarPanel } from './CityRadarPanel';
import { AuthButton } from '../auth/AuthButton';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface DiscoverCollabsWorkspaceProps {
  mode?: 'collabs' | 'radar' | undefined;
}

const COLLAB_ROLE_CHIPS = [
  { key: 'ALL', label: 'All' },
  { key: 'CREATOR', label: 'Creators & Photo' },
  { key: 'PROFESSIONAL', label: 'Editors & Crew' },
  { key: 'PODCASTER', label: 'Audio & Podcasts' },
  { key: 'BRAND', label: 'Brands' },
] as const;

const CARD_PASTEL_BY_INDEX = [
  'bg-gradient-to-br from-[#FFF5F8] to-white border-[#E7E0D5] border-l-4 border-l-[#FFB6C8]',
  'bg-gradient-to-br from-[#F2F8FF] to-white border-[#E7E0D5] border-l-4 border-l-[#A6CCF7]',
  'bg-gradient-to-br from-[#F6F2FF] to-white border-[#E7E0D5] border-l-4 border-l-[#C9B6F7]',
  'bg-gradient-to-br from-[#F2FAF3] to-white border-[#E7E0D5] border-l-4 border-l-[#B6E09B]',
] as const;

export function DiscoverCollabsWorkspace({ mode = 'collabs' }: DiscoverCollabsWorkspaceProps) {
  const router = useRouter();
  const { accessToken } = useAuth();

  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [cityFilter, setCityFilter] = useState<string | null>(null);
  const [onlyMyCity, setOnlyMyCity] = useState(mode === 'radar');
  const [profiles, setProfiles] = useState<CollabProfileCard[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [sayHiTarget, setSayHiTarget] = useState<CollabProfileCard | null>(null);
  const [sayHiBusy, setSayHiBusy] = useState(false);
  const [limitReachedOpen, setLimitReachedOpen] = useState(false);

  const loadProfiles = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [profileRes, followedRes] = await Promise.all([
        apiClient
          .get<{ locationCity?: string | null }>('/api/v1/profiles/me', { token: accessToken })
          .catch(() => ({ locationCity: null })),
        communityService.getFollowedHubs(accessToken).catch(() => ({ cities: [] as string[] })),
      ]);

      const resolvedCity = extractUserPrimaryCity(
        profileRes?.locationCity,
        followedRes?.cities || [],
      );
      setCityFilter(resolvedCity);

      const res = await communityService.listDiscoverCollabs(
        {
          role: roleFilter,
          ...(onlyMyCity && resolvedCity ? { city: resolvedCity } : {}),
          limit: 16,
        },
        accessToken,
      );

      setProfiles(res.items || []);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load collaboration directory.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onlyMyCity, roleFilter]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const handleLoadMore = async () => {
    if (!accessToken || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await communityService.listDiscoverCollabs(
        {
          role: roleFilter,
          ...(onlyMyCity && cityFilter ? { city: cityFilter } : {}),
          cursor: nextCursor,
          limit: 16,
        },
        accessToken,
      );
      setProfiles((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        return [...prev, ...(res.items || []).filter((p) => !existingIds.has(p.id))];
      });
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (err: unknown) {
      setNoticeMsg(err instanceof Error ? err.message : 'Could not load more collaborators.');
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Heading + Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F]">
              COLLABS &amp; RADAR
            </span>
            <Link
              href="/community"
              className="text-[12px] font-extrabold text-[#6F675E] hover:text-[#14110F] underline"
            >
              ← City Community Hub
            </Link>
            <Link
              href="/collabs"
              className="text-[12px] font-extrabold text-[#14110F] bg-[#FFF5DD] border border-[#EED096] px-2.5 py-0.5 rounded-full hover:bg-[#FFD64A] transition-colors"
            >
              Collab Requests Board →
            </Link>
          </div>
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.03em] text-[#14110F] leading-tight">
            {mode === 'radar' ? (
              <>
                Nearby <em className="font-auth-serif-italic font-normal text-[#C98A16]">radar</em>
              </>
            ) : (
              <>
                Discover{' '}
                <em className="font-auth-serif-italic font-normal text-[#C98A16]">collabs</em>
              </>
            )}
          </h1>
          <p className="text-[13.5px] text-[#6F675E]">
            Find verified photographers, editors, directors, and audio creators open to
            collaborating.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {COLLAB_ROLE_CHIPS.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={() => setRoleFilter(chip.key)}
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold border-[1.5px] transition-colors ${
                roleFilter === chip.key
                  ? 'bg-[#14110F] border-[#14110F] text-white'
                  : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </div>

      {/* City Mode Filter & Honesty Prompt */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border-[1.5px] border-[#E7E0D5] rounded-[18px] px-4 py-3">
        <div className="flex items-center gap-2 text-[12.5px] text-[#6F675E]">
          <MapPin className="w-4 h-4 text-[#C98A16] shrink-0" aria-hidden="true" />
          {cityFilter ? (
            <span>
              Primary city: <strong className="text-[#14110F]">{cityFilter}</strong>
            </span>
          ) : (
            <span>
              No primary city configured on your profile —{' '}
              <Link href="/profile/basic-info" className="underline font-bold text-[#14110F]">
                set your city
              </Link>{' '}
              for local radar filtering.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {cityFilter ? (
            <button
              type="button"
              onClick={() => setOnlyMyCity((v) => !v)}
              className={`px-3 py-1 rounded-full text-[11.5px] font-extrabold border-[1.5px] ${
                onlyMyCity
                  ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
                  : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#6F675E]'
              }`}
            >
              {onlyMyCity ? `Showing ${cityFilter} Only ✓` : `Filter to ${cityFilter}`}
            </button>
          ) : null}
          <Link
            href={mode === 'radar' ? '/discover/collabs' : '/discover/radar'}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11.5px] font-extrabold text-[#14110F]"
          >
            <Compass className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
            <span>{mode === 'radar' ? 'Directory Focus' : 'Radar View'}</span>
          </Link>
        </div>
      </div>

      {noticeMsg ? (
        <div
          role="status"
          className="rounded-[14px] border border-[#E7E0D5] bg-white px-4 py-2.5 text-[12.5px] font-bold text-[#14110F] flex items-center justify-between"
        >
          <span>{noticeMsg}</span>
          <button
            type="button"
            onClick={() => setNoticeMsg(null)}
            className="text-[11px] font-extrabold text-[#6F675E] underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && profiles.length === 0}
        emptyTitle="No collaborators matched this filter"
        emptyDescription="Try switching discipline chips or showing all Indian creative cities."
        emptyAction={
          <AuthButton
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              setRoleFilter('ALL');
              setOnlyMyCity(false);
            }}
          >
            Reset Filters
          </AuthButton>
        }
        skeletonVariant="split"
        onRetry={() => void loadProfiles()}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[1.55fr_1fr] gap-5 items-start">
          {/* Left: 2x2 Collab Cards */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {profiles.map((profile, idx) => {
                const initials =
                  profile.name
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() || '')
                    .join('') || 'CC';
                const accent = CARD_PASTEL_BY_INDEX[idx % CARD_PASTEL_BY_INDEX.length];

                return (
                  <article
                    key={profile.id}
                    className={`rounded-[20px] border-[1.5px] p-[18px] shadow-[0_2px_10px_rgba(20,17,15,0.035)] flex flex-col h-full ${accent}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="relative w-11 h-11 shrink-0">
                        {sanitizeRemoteImageUrl(profile.avatarUrl) ? (
                          <img
                            src={sanitizeRemoteImageUrl(profile.avatarUrl)!}
                            alt={profile.name}
                            className="w-11 h-11 rounded-full object-cover border-2 border-[#14110F]"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-full bg-[#C9B6F7] border-2 border-[#14110F] grid place-items-center text-[13px] font-black text-[#14110F]">
                            {initials}
                          </div>
                        )}
                        {profile.isOnline ? (
                          <span
                            title="Available now"
                            className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#2E9E6B] border-2 border-white"
                          />
                        ) : null}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[13.5px] font-black text-[#14110F] truncate">
                            {profile.name}
                          </span>
                          {profile.isVerified ? (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[9.5px] font-black text-[#14110F]">
                              PRO ✓
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] font-bold text-[#A39A8F] truncate">
                          {profile.category || profile.role} · {profile.city || 'India'}
                        </div>
                      </div>

                      {profile.isOnline ? (
                        <span className="px-2 py-0.5 rounded-full bg-[#E7F6EE] text-[#2E9E6B] text-[10px] font-extrabold">
                          Open
                        </span>
                      ) : null}
                    </div>

                    <p className="text-[12px] text-[#6F675E] mt-2.5 line-clamp-2">
                      {profile.bioSnippet ||
                        (profile.deliverableTags?.length
                          ? profile.deliverableTags.join(' · ')
                          : 'Verified creator open for regional collaborations.')}
                    </p>

                    {/* 3-Tile Portfolio Preview Strip */}
                    <div className="grid grid-cols-3 gap-1.5 my-3">
                      {[0, 1, 2].map((slot) => {
                        const thumb = profile.portfolioThumbnails?.[slot];
                        return (
                          <div
                            key={slot}
                            className="h-12 rounded-[10px] overflow-hidden border border-[#14110F]/10 bg-gradient-to-br from-[#FAF6EF] to-[#F2ECE1] flex items-end p-1.5"
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={`${profile.name} work sample ${slot + 1}`}
                                className="w-full h-full object-cover rounded-[8px]"
                              />
                            ) : (
                              <span className="text-[9px] font-extrabold text-[#6F675E] truncate">
                                {profile.deliverableTags?.[slot] || `Sample ${slot + 1}`}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-auto pt-2 flex items-center gap-2">
                      <Link
                        href={`/profile/${profile.id}`}
                        className="flex-1 inline-flex items-center justify-center h-8 rounded-full bg-white border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-extrabold hover:bg-[#FAF6EF]"
                      >
                        Profile
                      </Link>
                      {String(profile.role).toUpperCase() === 'ADMIN' ? (
                        <span className="flex-[1.2] inline-flex items-center justify-center h-8 px-2 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[#6F675E] text-[10.5px] font-bold">
                          Admin • DMs disabled
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSayHiTarget(profile)}
                          className="flex-[1.2] inline-flex items-center justify-center gap-1 h-8 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[#14110F] text-[11.5px] font-extrabold hover:bg-[#F0C52F]"
                        >
                          <MessageSquarePlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Say Hi →</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {hasMore ? (
              <div className="flex justify-center pt-1">
                <AuthButton
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={loadingMore}
                  onClick={() => void handleLoadMore()}
                >
                  Load More Collaborators
                </AuthButton>
              </div>
            ) : null}
          </div>

          {/* Right: City-Level Animated Radar Panel */}
          <div className="lg:sticky lg:top-20">
            <CityRadarPanel
              profiles={profiles}
              city={cityFilter}
              onSayHi={(p) => setSayHiTarget(p)}
            />
          </div>
        </div>
      </ModuleStateView>

      {/* Reused DLG-56 Say Hi (Message Request) Sheet */}
      <MessagingActionModal
        isOpen={Boolean(sayHiTarget)}
        dialogId="DLG-56"
        peerName={sayHiTarget?.name || 'Collaborator'}
        busy={sayHiBusy}
        onClose={() => setSayHiTarget(null)}
        onSendMessageRequest={async (text) => {
          if (!sayHiTarget || !accessToken) return;
          setSayHiBusy(true);
          try {
            await communityService.sendSayHiRequest(sayHiTarget.userId, text, accessToken);
            setNoticeMsg(`Message request sent to ${sayHiTarget.name}. Track replies in Messages.`);
            setSayHiTarget(null);
          } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Unable to send message request.';
            if (msg.toLowerCase().includes('limit') || msg.toLowerCase().includes('quota')) {
              setSayHiTarget(null);
              setLimitReachedOpen(true);
            } else {
              setNoticeMsg(msg);
            }
          } finally {
            setSayHiBusy(false);
          }
        }}
      />

      {/* Reused DLG-57 Daily Outreach Limit Dialog */}
      <MessagingActionModal
        isOpen={limitReachedOpen}
        dialogId="DLG-57"
        onClose={() => setLimitReachedOpen(false)}
        onSecondaryRoute={(href) => router.push(href)}
      />
    </div>
  );
}
