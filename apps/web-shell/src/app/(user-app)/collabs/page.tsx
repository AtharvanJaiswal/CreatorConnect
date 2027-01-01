'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type {
  CollabRequestResponse,
  CollabSortOption,
  CollabWorkMode,
} from '@creatorconnect/contracts';
import { Calendar, CheckCircle2, MapPin, Search, Users } from 'lucide-react';
import { useAuth } from '../../../providers/auth-provider';
import {
  collaborationsService,
  formatCollabWorkMode,
  getCollabStatusBadgeClass,
  hasEligibleCollabRole,
} from '../../../lib/collaborations-service';
import { sanitizeRemoteImageUrl } from '../../../lib/responsive-utils';
import { PageContainer } from '../../../components/layout/PageContainer';
import { CollabSubnav } from '../../../components/collabs/CollabSubnav';
import { ModuleStateView } from '../../../components/applications-invites/ModuleStateView';
import { AuthButton } from '../../../components/auth/AuthButton';

export default function PeerCollabsBrowsePage() {
  const { user, accessToken } = useAuth();
  const [items, setItems] = useState<CollabRequestResponse[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [queryText, setQueryText] = useState('');
  const [workMode, setWorkMode] = useState<CollabWorkMode | 'ALL'>('ALL');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState<CollabSortOption>('latest');

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canCreate = hasEligibleCollabRole(user?.roles);

  const loadRequests = useCallback(async () => {
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await collaborationsService.listRequests(
        {
          ...(queryText.trim() ? { q: queryText.trim() } : {}),
          ...(workMode !== 'ALL' ? { workMode } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          sort,
          limit: 16,
        },
        accessToken,
      );
      setItems(res.items || []);
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load creator collaboration requests.',
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken, city, queryText, sort, workMode]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRequests();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadRequests]);

  const handleLoadMore = async () => {
    if (!accessToken || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await collaborationsService.listRequests(
        {
          ...(queryText.trim() ? { q: queryText.trim() } : {}),
          ...(workMode !== 'ALL' ? { workMode } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          sort,
          cursor: nextCursor,
          limit: 16,
        },
        accessToken,
      );
      setItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...(res.items || []).filter((item) => !seen.has(item.id))];
      });
      setNextCursor(res.nextCursor ?? null);
      setHasMore(Boolean(res.hasMore));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F] mb-1.5">
            PEER CREATOR COLLABS
          </span>
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.03em] text-[#14110F] leading-tight">
            Creator-to-Creator Collaborations
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Non-monetary creative partnerships across creators, editors, directors, and podcasters.
          </p>
        </div>
      </div>

      <CollabSubnav canCreate={canCreate} />

      <div className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-4 grid grid-cols-1 md:grid-cols-[1.4fr_0.9fr_0.8fr_0.7fr] gap-3 items-center">
        <div className="relative">
          <Search
            className="w-4 h-4 text-[#6F675E] absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search shoots, podcasts, reels, roles..."
            aria-label="Search collaboration requests"
            className="w-full h-10 pl-9 pr-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] font-medium text-[#14110F]"
          />
        </div>

        <input
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="Filter by city (optional)"
          aria-label="Filter by city"
          className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] text-[#14110F]"
        />

        <select
          value={workMode}
          onChange={(e) => setWorkMode(e.target.value as CollabWorkMode | 'ALL')}
          aria-label="Work mode filter"
          className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] font-semibold text-[#14110F]"
        >
          <option value="ALL">All Work Modes</option>
          <option value="REMOTE">Remote</option>
          <option value="HYBRID">Hybrid</option>
          <option value="IN_PERSON">In-Person</option>
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as CollabSortOption)}
          aria-label="Sort collaboration requests"
          className="w-full h-10 px-3 rounded-[12px] border border-[#E7E0D5] bg-[#FAF6EF] text-[13px] font-semibold text-[#14110F]"
        >
          <option value="latest">Sort: Latest</option>
          <option value="deadline">Sort: Deadline</option>
          <option value="relevance">Sort: Relevance</option>
        </select>
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && items.length === 0}
        emptyTitle="No open collaboration requests found"
        emptyDescription="Try clearing filters or post the first peer collaboration request for your next creative project."
        emptyAction={
          canCreate ? (
            <Link href="/collabs/new">
              <AuthButton variant="primary" size="sm">
                Post Collaboration Request →
              </AuthButton>
            </Link>
          ) : undefined
        }
        skeletonVariant="grid"
        onRetry={() => void loadRequests()}
      >
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {items.map((req) => {
            const safeAvatar = sanitizeRemoteImageUrl(req.author.avatarUrl);
            const openSlots = req.roles.reduce((sum, r) => sum + r.openSlots, 0);
            return (
              <article
                key={req.id}
                className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[22px] p-5 shadow-[0_3px_14px_rgba(20,17,15,0.035)] flex flex-col justify-between gap-4 hover:border-[#14110F] transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {safeAvatar ? (
                        <img
                          src={safeAvatar}
                          alt={req.author.displayName}
                          className="w-10 h-10 rounded-full object-cover border-[1.5px] border-[#14110F] shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] grid place-items-center text-[12px] font-black text-[#14110F] shrink-0">
                          {req.author.displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[13px] font-black text-[#14110F] truncate">
                            {req.author.displayName}
                          </span>
                          {req.author.isVerified ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-[#2E9E6B] shrink-0"
                              aria-label="Verified creator"
                            />
                          ) : null}
                        </div>
                        <div className="text-[11px] text-[#6F675E] flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            {req.city || formatCollabWorkMode(req.workMode)}
                          </span>
                          <span>·</span>
                          <span>{formatCollabWorkMode(req.workMode)}</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold shrink-0 ${getCollabStatusBadgeClass(
                        req.status,
                      )}`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <div>
                    <Link href={`/collabs/${req.id}`} className="group block">
                      <h2 className="text-[16.5px] font-black text-[#14110F] group-hover:underline leading-snug">
                        {req.title}
                      </h2>
                    </Link>
                    <p className="text-[12.5px] font-bold text-[#C98A16] mt-0.5">
                      Goal: {req.collaborationGoal}
                    </p>
                    <p className="text-[12.5px] text-[#6F675E] mt-1.5 line-clamp-2">
                      {req.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {req.roles.map((role) => (
                      <span
                        key={role.id}
                        className="px-2.5 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11px] font-extrabold text-[#14110F]"
                      >
                        {role.roleTitle} · {role.openSlots}/{role.requiredCount} open
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#F0EAE0] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#6F675E]">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1 font-bold text-[#14110F]">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />
                      {openSlots} open slot{openSlots === 1 ? '' : 's'} · {req.interestCount}{' '}
                      pitches
                    </span>
                    {req.responseDeadline ? (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        Due {new Date(req.responseDeadline).toLocaleDateString('en-IN')}
                      </span>
                    ) : null}
                  </div>

                  <Link href={`/collabs/${req.id}`}>
                    <AuthButton variant="primary" size="sm">
                      View &amp; Pitch →
                    </AuthButton>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>

        {hasMore ? (
          <div className="flex justify-center pt-2">
            <AuthButton
              variant="outline"
              size="sm"
              loading={loadingMore}
              onClick={() => void handleLoadMore()}
            >
              Load More Requests
            </AuthButton>
          </div>
        ) : null}
      </ModuleStateView>
    </PageContainer>
  );
}
