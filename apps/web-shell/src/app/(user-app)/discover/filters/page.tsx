'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import type { CategoryResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { discoveryService } from '../../../../lib/discovery-service';
import {
  deserializeDiscoveryFilters,
  serializeDiscoveryFilters,
  type DiscoveryUrlFilters,
} from '../../../../lib/discovery-utils';
import { DiscoveryFilterPanel } from '../../../../components/discovery/DiscoveryFilterPanel';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../components/layout/PageContainer';
import { ResponsiveActionBar } from '../../../../components/layout/ResponsiveActionBar';

function DiscoverFiltersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { accessToken } = useAuth();

  const [filters, setFilters] = useState<DiscoveryUrlFilters>(() =>
    deserializeDiscoveryFilters(searchParams),
  );
  const [categories, setCategories] = useState<CategoryResponse[]>([]);
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);

  useEffect(() => {
    let active = true;
    discoveryService
      .getTaxonomy(accessToken)
      .then((res) => {
        if (active) setCategories(res.categories);
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      active = false;
    };
  }, [accessToken]);

  useEffect(() => {
    const controller = new AbortController();
    setCounting(true);
    discoveryService
      .searchProfiles(filters, {
        token: accessToken,
        limit: 50,
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) {
          setPreviewCount(res.totalCount);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setPreviewCount(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCounting(false);
      });
    return () => {
      controller.abort();
    };
  }, [filters, accessToken]);

  const applyAndNavigate = () => {
    const qs = serializeDiscoveryFilters(filters);
    router.push(qs ? `/discover?${qs}` : '/discover');
  };

  return (
    <PageContainer variant="narrow" padded={false} className="space-y-5">
      <div>
        <Link
          href="/discover"
          className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#6F675E] hover:text-[#14110F] mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to Discovery</span>
        </Link>
        <ResponsiveActionBar
          title="Filter & Sort Directory"
          subtitle="Combine role, hub location, category, rate tier, and verification status."
        />
      </div>

      <DiscoveryFilterPanel
        filters={filters}
        categories={categories}
        onChange={setFilters}
        onReset={() => setFilters({ role: 'ALL', sort: 'relevance' })}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E7E0D5] rounded-[18px] p-4">
        <div className="text-[13px] font-bold text-[#6F675E]">
          {counting
            ? 'Counting matching profiles…'
            : `${previewCount ?? 0} matching profiles found`}
        </div>
        <AuthButton variant="primary" onClick={applyAndNavigate}>
          {counting ? 'Applying Filters…' : `Show ${previewCount ?? 0} Results →`}
        </AuthButton>
      </div>
    </PageContainer>
  );
}

export default function DiscoverFiltersPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white border border-[#E7E0D5] rounded-[22px] p-12 flex items-center justify-center gap-3 text-sm font-semibold text-[#6F675E]">
          <Loader2 className="w-5 h-5 animate-spin text-[#FFD64A]" />
          <span>Loading filters…</span>
        </div>
      }
    >
      <DiscoverFiltersContent />
    </Suspense>
  );
}
