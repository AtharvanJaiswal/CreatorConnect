'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import type { AssignmentResponse, CategoryResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import { ASSIGNMENT_CATEGORIES } from '../../../lib/assignments-config';
import { assignmentsWorkflowService } from '../../../lib/assignments-workflow-service';
import { discoveryService } from '../../../lib/discovery-service';
import {
  deduplicateAssignmentsById,
  deserializeAssignmentFilters,
  serializeAssignmentFilters,
  type AssignmentUrlFilters,
} from '../../../lib/assignments-utils';
import { AssignmentCard } from '../../../components/assignments/AssignmentCard';
import { AssignmentFilterModal } from '../../../components/assignments/AssignmentFilterModal';
import { AuthButton } from '../../../components/auth/AuthButton';

function AssignmentsFeedContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { accessToken } = useAuth();

  const urlFilters = useMemo(() => deserializeAssignmentFilters(searchParams), [searchParams]);

  const [queryInput, setQueryInput] = useState(urlFilters.q || '');
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [taxonomyLoaded, setTaxonomyLoaded] = useState(false);
  const [assignments, setAssignments] = useState<AssignmentResponse[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [myAppCount, setMyAppCount] = useState<number>(0);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setQueryInput(urlFilters.q || '');
  }, [urlFilters.q]);

  const updateUrlFilters = useCallback(
    (next: AssignmentUrlFilters) => {
      const qs = serializeAssignmentFilters(next);
      router.replace(qs ? `/assignments?${qs}` : '/assignments');
    },
    [router],
  );

  useEffect(() => {
    let active = true;
    discoveryService
      .getTaxonomy(accessToken)
      .then((res) => {
        if (active) setCategories(res.categories);
      })
      .catch((err) => {
        console.warn('[assignments] Failed to load category taxonomy:', err);
      })
      .finally(() => {
        if (active) setTaxonomyLoaded(true);
      });

    if (accessToken) {
      assignmentsWorkflowService
        .getMyApplications(accessToken)
        .then((apps) => {
          if (active) setMyAppCount(apps.length);
        })
        .catch((err) => {
          console.warn('[assignments] Failed to load my application count:', err);
        });
    }

    return () => {
      active = false;
    };
  }, [accessToken]);

  const matchedCategoryId = useMemo(() => {
    if (!urlFilters.category) return undefined;
    const lower = urlFilters.category.toLowerCase();
    return categories.find(
      (c) => c.name.toLowerCase().includes(lower) || c.slug.toLowerCase() === lower,
    )?.id;
  }, [urlFilters.category, categories]);

  useEffect(() => {
    if (urlFilters.category && !taxonomyLoaded) {
      return;
    }
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    assignmentsWorkflowService
      .searchAssignments(
        {
          ...(urlFilters.q ? { q: urlFilters.q } : {}),
          ...(matchedCategoryId ? { categoryId: matchedCategoryId } : {}),
          ...(urlFilters.budgetMin !== undefined ? { budgetMin: urlFilters.budgetMin } : {}),
          ...(urlFilters.budgetMax !== undefined ? { budgetMax: urlFilters.budgetMax } : {}),
          ...(urlFilters.isRemote !== undefined ? { isRemote: urlFilters.isRemote } : {}),
          ...(urlFilters.location ? { location: urlFilters.location } : {}),
          limit: 20,
        },
        accessToken ?? undefined,
      )
      .then((res) => {
        if (!active) return;
        setAssignments(res.items);
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load paid assignments.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [urlFilters, matchedCategoryId, taxonomyLoaded, accessToken]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await assignmentsWorkflowService.searchAssignments(
        {
          ...(urlFilters.q ? { q: urlFilters.q } : {}),
          ...(matchedCategoryId ? { categoryId: matchedCategoryId } : {}),
          ...(urlFilters.budgetMin !== undefined ? { budgetMin: urlFilters.budgetMin } : {}),
          ...(urlFilters.budgetMax !== undefined ? { budgetMax: urlFilters.budgetMax } : {}),
          ...(urlFilters.isRemote !== undefined ? { isRemote: urlFilters.isRemote } : {}),
          ...(urlFilters.location ? { location: urlFilters.location } : {}),
          cursor: nextCursor,
          limit: 20,
        },
        accessToken ?? undefined,
      );
      setAssignments((prev) => deduplicateAssignmentsById(prev, res.items));
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load more briefs.');
    } finally {
      setLoadingMore(false);
    }
  };

  const categoryNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) map.set(c.id, c.name);
    return map;
  }, [categories]);

  const activeFilterCount =
    (urlFilters.budgetMin !== undefined || urlFilters.budgetMax !== undefined ? 1 : 0) +
    (urlFilters.location || urlFilters.isRemote ? 1 : 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] sm:text-[30px] font-black tracking-[-0.025em] text-[#14110F] leading-tight">
            Paid Assignments &amp; Brand Briefs
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Explore verified brand campaigns with transparent INR budgets and escrow protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/assignments/applications"
            className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-[#14110F] text-white text-[12px] font-extrabold hover:bg-[#2A2521]"
          >
            My Applications ({myAppCount})
          </Link>
        </div>
      </div>

      {/* Search + Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            updateUrlFilters({ ...urlFilters, q: queryInput.trim() || undefined });
          }}
          className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px] h-[44px] rounded-full bg-white border-[1.5px] border-[#E7E0D5] focus-within:border-[#14110F] px-4 flex items-center gap-2.5"
        >
          <Search className="w-4 h-4 text-[#A39A8F] shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={queryInput}
            onChange={(e) => setQueryInput(e.target.value)}
            placeholder="Search briefs, deliverables, cities…"
            className="flex-1 bg-transparent text-[13px] font-semibold text-[#14110F] placeholder:text-[#A39A8F] focus:outline-none"
          />
          {queryInput ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQueryInput('');
                updateUrlFilters({ ...urlFilters, q: undefined });
              }}
              className="text-[#6F675E] hover:text-[#14110F]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </form>

        <AuthButton variant="outline" size="sm" onClick={() => setFilterModalOpen(true)}>
          <span className="inline-flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </span>
        </AuthButton>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {ASSIGNMENT_CATEGORIES.map((cat) => {
          const isSelected =
            cat.id === 'ALL'
              ? !urlFilters.category
              : urlFilters.category?.toLowerCase() === cat.id.toLowerCase();
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() =>
                updateUrlFilters({
                  ...urlFilters,
                  category: cat.id === 'ALL' ? undefined : cat.id,
                })
              }
              className={`px-3.5 py-1.5 rounded-full text-[12px] font-extrabold transition-colors ${
                isSelected
                  ? 'bg-[#14110F] text-white'
                  : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
              }`}
            >
              {cat.label}
              {cat.id === 'ALL' && !loading ? ` (${assignments.length})` : ''}
            </button>
          );
        })}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[16px] border border-[#F6C4C0] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-semibold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading live briefs…</span>
        </div>
      ) : assignments.length === 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-10 text-center space-y-3">
          <h2 className="text-[17px] font-black text-[#14110F]">No matching assignments found</h2>
          <p className="text-[13px] text-[#6F675E] max-w-md mx-auto">
            Adjust your budget tier, city, or search keywords to explore open brand campaigns.
          </p>
          <AuthButton
            size="sm"
            onClick={() => {
              setQueryInput('');
              updateUrlFilters({});
            }}
          >
            Clear All Filters
          </AuthButton>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {assignments.map((item, idx) => (
              <AssignmentCard
                key={item.id}
                assignment={item}
                featured={idx === 0}
                categoryName={item.categoryId ? categoryNameById.get(item.categoryId) : undefined}
              />
            ))}
          </div>

          {hasMore && nextCursor ? (
            <div className="text-center pt-2">
              <AuthButton
                variant="outline"
                size="sm"
                disabled={loadingMore}
                onClick={handleLoadMore}
              >
                {loadingMore ? 'Loading more…' : 'Load More Briefs'}
              </AuthButton>
            </div>
          ) : null}
        </div>
      )}

      <AssignmentFilterModal
        isOpen={filterModalOpen}
        onClose={() => setFilterModalOpen(false)}
        filters={urlFilters}
        totalMatching={assignments.length}
        onApply={updateUrlFilters}
      />
    </div>
  );
}

export default function AssignmentsBrowsePage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-[#E7E0D5] rounded-[24px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading assignments feed…</span>
        </div>
      }
    >
      <AssignmentsFeedContent />
    </Suspense>
  );
}
