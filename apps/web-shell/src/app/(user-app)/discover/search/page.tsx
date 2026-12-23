'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Compass, History, Sparkles, Trash2 } from 'lucide-react';
import type { CategoryResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { discoveryService } from '../../../../lib/discovery-service';
import { CREATOR_HUB_CITIES } from '../../../../lib/profile-config';
import { SearchAutocompleteBar } from '../../../../components/discovery/SearchAutocompleteBar';
import { ConfirmActionDialog } from '../../../../components/common/ConfirmActionDialog';

const RECENT_SEARCHES_KEY = 'cc_recent_searches';

export default function DiscoverSearchPage() {
  const router = useRouter();
  const { accessToken } = useAuth();
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentSearches(parsed.slice(0, 8));
      }
    } catch {
      // Ignore malformed storage
    }
  }, []);

  const recordSearch = (term: string) => {
    const clean = term.trim();
    if (!clean || typeof window === 'undefined') return;
    const next = [clean, ...recentSearches.filter((r) => r !== clean)].slice(0, 8);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota
    }
  };

  useEffect(() => {
    let active = true;
    discoveryService
      .getTaxonomy(accessToken)
      .then((res) => {
        if (active) setCategories(res.categories);
      })
      .catch(() => {
        // Optional quick starter chips
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/discover"
            className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Discovery</span>
          </Link>
          <h1 className="text-[28px] font-black tracking-[-0.03em] text-[#14110F]">
            Search CreatorConnect
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Type at least 2 characters for live niches, deliverable skills, cities, and verified
            profiles.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/discover/saved"
            className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
          >
            Saved Profiles
          </Link>
          <Link
            href="/discover/filters"
            className="inline-flex items-center justify-center min-h-[36px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
          >
            Advanced Filters
          </Link>
        </div>
      </div>

      <SearchAutocompleteBar
        autoFocus
        value={query}
        onChange={setQuery}
        token={accessToken}
        onSubmitQuery={(q) => {
          recordSearch(q);
          router.push(q ? `/discover?q=${encodeURIComponent(q)}` : '/discover');
        }}
        onSelectSuggestion={(item) => {
          recordSearch(item.queryValue);
          if (item.kind === 'profile' && item.href) {
            router.push(item.href);
            return;
          }
          if (item.kind === 'location') {
            router.push(`/discover?city=${encodeURIComponent(item.queryValue)}`);
            return;
          }
          router.push(`/discover?q=${encodeURIComponent(item.queryValue)}`);
        }}
      />

      {recentSearches.length > 0 ? (
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F]">
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Recent Searches</span>
            </span>
            <button
              type="button"
              onClick={() => setClearModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11.5px] font-bold text-[#D8483C] hover:underline"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Clear History</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => router.push(`/discover?q=${encodeURIComponent(term)}`)}
                className="px-3 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-bold text-[#14110F]"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-3">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse by Niche</span>
          </div>
          {categories.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 10).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => router.push(`/discover?category=${encodeURIComponent(cat.name)}`)}
                  className="px-3 py-1.5 rounded-full bg-[#F2ECE1] hover:bg-[#FFD64A] text-[12px] font-bold text-[#14110F] transition-colors"
                >
                  {cat.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[12.5px] text-[#6F675E]">
              Enter a keyword above to search creators and categories.
            </p>
          )}
        </div>

        <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#A39A8F] mb-3">
            <Compass className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Creator Hubs</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {CREATOR_HUB_CITIES.slice(0, 8).map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => router.push(`/discover?city=${encodeURIComponent(city)}`)}
                className="px-3 py-1.5 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-bold text-[#14110F] transition-colors"
              >
                {city}
              </button>
            ))}
          </div>
        </div>
      </div>

      <ConfirmActionDialog
        isOpen={clearModalOpen}
        title="Clear search history?"
        description="This removes all recent search terms stored in this browser."
        confirmLabel="Clear"
        destructive
        onClose={() => setClearModalOpen(false)}
        onConfirm={() => {
          setRecentSearches([]);
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem(RECENT_SEARCHES_KEY);
          }
        }}
      />
    </div>
  );
}
