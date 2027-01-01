'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, SearchX, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import { DISCOVERY_ROLE_TABS, DISCOVERY_SORT_OPTIONS } from '../../../lib/discovery-config';
import { discoveryService } from '../../../lib/discovery-service';
import {
  deduplicateCardsById,
  deserializeDiscoveryFilters,
  serializeDiscoveryFilters,
  type DiscoverySortOption,
  type DiscoveryUrlFilters,
} from '../../../lib/discovery-utils';
import { SearchAutocompleteBar } from '../../../components/discovery/SearchAutocompleteBar';
import { PersonDiscoveryCard } from '../../../components/discovery/PersonDiscoveryCard';
import { ConnectionRequestModal } from '../../../components/discovery/ConnectionRequestModal';
import { ConnectionLimitModal } from '../../../components/discovery/ConnectionLimitModal';
import { useConnectionOutreach } from '../../../components/discovery/useConnectionOutreach';
import { useFollowRelationship } from '../../../components/discovery/useFollowRelationship';
import { AuthButton } from '../../../components/auth/AuthButton';
import { ResponsiveActionBar } from '../../../components/layout/ResponsiveActionBar';
import { getResponsiveGridCols } from '../../../lib/responsive-utils';

function DiscoverContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, accessToken, isLoading: authLoading } = useAuth();

  const urlFilters = useMemo(() => deserializeDiscoveryFilters(searchParams), [searchParams]);

  const [queryInput, setQueryInput] = useState(urlFilters.q || '');
  const [items, setItems] = useState<ModuleDProfileCard[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const outreach = useConnectionOutreach(accessToken);
  const followRel = useFollowRelationship(items, setItems, accessToken);
  const viewerUserId = user?.id ?? null;

  useEffect(() => {
    setQueryInput(urlFilters.q || '');
  }, [urlFilters.q]);

  const applyFiltersToUrl = useCallback(
    (next: DiscoveryUrlFilters) => {
      const qs = serializeDiscoveryFilters(next);
      router.replace(qs ? `/discover?${qs}` : '/discover');
    },
    [router],
  );

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    setLoading(true);
    setErrorMsg(null);

    discoveryService
      .searchProfiles(urlFilters, {
        token: accessToken,
        limit: 20,
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) {
          const visibleItems = viewerUserId
            ? res.items.filter((i) => (i.userId || i.id) !== viewerUserId)
            : res.items;
          setItems(visibleItems);
          setTotalCount(visibleItems.length);
          setNextCursor(res.nextCursor);
          setHasMore(res.hasMore);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to search directory.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [urlFilters, accessToken, authLoading, viewerUserId]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await discoveryService.searchProfiles(urlFilters, {
        token: accessToken,
        cursor: nextCursor,
        limit: 20,
      });
      const visibleIncoming = viewerUserId
        ? res.items.filter((i) => (i.userId || i.id) !== viewerUserId)
        : res.items;
      setItems((prev) => deduplicateCardsById(prev, visibleIncoming));
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load more profiles.');
    } finally {
      setLoadingMore(false);
    }
  };

  const activeFilterCount =
    (urlFilters.category ? 1 : 0) +
    (urlFilters.city ? 1 : 0) +
    (urlFilters.verified ? 1 : 0) +
    (urlFilters.availableNow ? 1 : 0) +
    (urlFilters.hasPortfolio ? 1 : 0) +
    (urlFilters.minRate || urlFilters.maxRate ? 1 : 0) +
    (urlFilters.minFollowers || urlFilters.maxFollowers ? 1 : 0);

  const currentQueryString = serializeDiscoveryFilters(urlFilters);

  return (
    <div className="space-y-5 min-w-0">
      {/* Header Row */}
      <ResponsiveActionBar
        title="Discover Creators & Brands"
        subtitle="Search people, brands, skills, or cities with live filters — zero feed noise."
        actions={
          <>
            <Link
              href={
                currentQueryString ? `/discover/filters?${currentQueryString}` : '/discover/filters'
              }
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </Link>

            <Link
              href="/discover/saved"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              <span>Saved &amp; Shortlists</span>
            </Link>

            <Link
              href="/discover/recommendations"
              className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Recommended</span>
            </Link>

            <select
              aria-label="Sort discovery results"
              value={urlFilters.sort || 'relevance'}
              onChange={(e) =>
                applyFiltersToUrl({
                  ...urlFilters,
                  sort: e.target.value as DiscoverySortOption,
                })
              }
              className="min-h-[38px] max-w-full px-3 rounded-full bg-white border border-[#E7E0D5] text-[12px] font-extrabold text-[#14110F]"
            >
              {DISCOVERY_SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  Sort: {opt.label}
                </option>
              ))}
            </select>
          </>
        }
      />

      {/* Live Autocomplete Search Input */}
      <SearchAutocompleteBar
        value={queryInput}
        onChange={setQueryInput}
        token={accessToken}
        resultCountLabel={!loading ? `${totalCount} results` : undefined}
        onSubmitQuery={(q) => applyFiltersToUrl({ ...urlFilters, q: q || undefined })}
        onSelectSuggestion={(item) => {
          if (item.kind === 'profile' && item.href) {
            router.push(item.href);
            return;
          }
          if (item.kind === 'location') {
            applyFiltersToUrl({ ...urlFilters, city: item.queryValue });
            return;
          }
          applyFiltersToUrl({ ...urlFilters, q: item.queryValue });
        }}
      />

      {/* Role Tabs + Removable Active Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {DISCOVERY_ROLE_TABS.map((tab) => {
          const isSelected = (urlFilters.role || 'ALL') === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => applyFiltersToUrl({ ...urlFilters, role: tab.id })}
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

        {urlFilters.category ? (
          <button
            type="button"
            onClick={() => applyFiltersToUrl({ ...urlFilters, category: undefined })}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[11.5px] font-extrabold text-[#14110F]"
          >
            <span>{urlFilters.category}</span>
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        ) : null}

        {urlFilters.city ? (
          <button
            type="button"
            onClick={() => applyFiltersToUrl({ ...urlFilters, city: undefined })}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[11.5px] font-extrabold text-[#14110F]"
          >
            <span>{urlFilters.city}</span>
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        ) : null}

        {urlFilters.verified ? (
          <button
            type="button"
            onClick={() => applyFiltersToUrl({ ...urlFilters, verified: undefined })}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFD64A] border-[1.5px] border-[#14110F] text-[11.5px] font-extrabold text-[#14110F]"
          >
            <span>Verified ✓</span>
            <X className="w-3 h-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {errorMsg || followRel.followError ? (
        <div
          role="alert"
          className="rounded-[16px] border border-[#F6C4C0] bg-[#FDF0EE] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg || followRel.followError}
        </div>
      ) : null}

      {/* Results List */}
      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[22px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Searching CreatorPeep directory…</span>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[22px] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[#F2ECE1] grid place-items-center mx-auto text-[#6F675E]">
            <SearchX className="w-6 h-6" aria-hidden="true" />
          </div>
          <h2 className="text-[16px] font-extrabold text-[#14110F]">No matching profiles found</h2>
          <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">
            Try broader keywords or clear active filters to view available creators, brands, and
            production professionals.
          </p>
          <div className="pt-1">
            <AuthButton
              size="sm"
              onClick={() => {
                setQueryInput('');
                applyFiltersToUrl({ role: 'ALL', sort: 'relevance' });
              }}
            >
              Clear All Filters
            </AuthButton>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className={`grid ${getResponsiveGridCols('cards')} gap-3.5`}>
            {items.map((profile, idx) => (
              <PersonDiscoveryCard
                key={profile.id}
                profile={profile}
                currentUserId={viewerUserId}
                highlighted={idx === 0}
                actionBusy={followRel.busyUserIds.has(profile.userId || profile.id)}
                onFollowToggle={followRel.toggleFollow}
              />
            ))}
          </div>

          {hasMore && nextCursor ? (
            <div className="pt-2 text-center">
              <AuthButton
                variant="outline"
                size="sm"
                disabled={loadingMore}
                onClick={handleLoadMore}
              >
                {loadingMore ? 'Loading more profiles…' : 'Load More'}
              </AuthButton>
            </div>
          ) : null}
        </div>
      )}

      <ConnectionRequestModal
        targetName={outreach.toast.targetName}
        targetHandle={outreach.toast.targetHandle}
        state={outreach.toast.state}
        remainingQuota={outreach.toast.remainingQuota}
        errorMessage={outreach.toast.errorMessage}
        onUndo={outreach.undoPendingRequest}
        onDismiss={outreach.dismissToast}
      />

      <ConnectionLimitModal
        isOpen={outreach.limitModalOpen}
        detail={outreach.limitDetail}
        onClose={outreach.closeLimitModal}
      />
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-[#E7E0D5] rounded-[22px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading discovery directory…</span>
        </div>
      }
    >
      <DiscoverContent />
    </Suspense>
  );
}
