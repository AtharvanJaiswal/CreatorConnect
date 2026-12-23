'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PortfolioItemResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../providers/auth-provider';
import { portfolioService } from '../../../lib/portfolio-service';
import type { PortfolioFilterId } from '../../../lib/portfolio-config';
import {
  classifyPortfolioItemBucket,
  computePortfolioQuota,
  filterPortfolioItems,
} from '../../../lib/portfolio-utils';
import { PortfolioQuotaBar } from '../../../components/portfolio/PortfolioQuotaBar';
import { PinnedHeroCard } from '../../../components/portfolio/PinnedHeroCard';
import { PortfolioItemCard } from '../../../components/portfolio/PortfolioItemCard';
import { PortfolioQuotaModal } from '../../../components/portfolio/PortfolioQuotaModal';
import { PortfolioWorkerGuard } from '../../../components/portfolio/PortfolioWorkerGuard';
import { AuthButton } from '../../../components/auth/AuthButton';
import { PageContainer } from '../../../components/layout/PageContainer';
import { ResponsiveActionBar } from '../../../components/layout/ResponsiveActionBar';

export default function PortfolioOwnerWorkspacePage() {
  const router = useRouter();
  const { user, accessToken, isLoading: authLoading } = useAuth();

  const [items, setItems] = useState<PortfolioItemResponse[]>([]);
  const [quotaUsed, setQuotaUsed] = useState(0);
  const [quotaLimit, setQuotaLimit] = useState<number | null>(null);
  const [activeFilter, setActiveFilter] = useState<PortfolioFilterId>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);

  const loadOwnerPortfolio = useCallback(async () => {
    if (!user?.id || !accessToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await portfolioService.listOwnerItems(user.id, accessToken);
      setItems(res.items);
      setQuotaUsed(res.quotaUsed);
      setQuotaLimit(res.quotaLimit);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load portfolio workspace.');
    } finally {
      setLoading(false);
    }
  }, [user?.id, accessToken]);

  useEffect(() => {
    if (authLoading) return;
    if (!accessToken || !user?.id) {
      setLoading(false);
      return;
    }
    loadOwnerPortfolio();
  }, [authLoading, accessToken, user?.id, loadOwnerPortfolio]);

  const counts = useMemo<Record<PortfolioFilterId, number>>(() => {
    const c = { ALL: items.length, DRIVE: 0, VIDEO: 0, IMAGE: 0 };
    for (const item of items) {
      const bucket = classifyPortfolioItemBucket(item);
      c[bucket] += 1;
    }
    return c;
  }, [items]);

  const filteredItems = useMemo(
    () => filterPortfolioItems(items, activeFilter),
    [items, activeFilter],
  );

  const quotaState = computePortfolioQuota(quotaUsed, quotaLimit);
  const heroItem = activeFilter === 'ALL' && filteredItems.length > 0 ? filteredItems[0] : null;
  const gridItems = heroItem ? filteredItems.slice(1) : filteredItems;

  const handlePinHero = async (itemId: string) => {
    if (!accessToken) return;
    try {
      await portfolioService.pinHeroItem(items, itemId, accessToken);
      await loadOwnerPortfolio();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to pin hero project.');
    }
  };

  const guardAddRoute = (href: string) => {
    if (quotaState.isAtLimit) {
      setQuotaModalOpen(true);
      return;
    }
    router.push(href);
  };

  return (
    <PortfolioWorkerGuard>
      <PageContainer padded={false} className="pb-12">
        <ResponsiveActionBar
          title="My Portfolio"
          subtitle="Manage pinned work samples, public cloud drive archives, reels, and photo series."
          className="mb-5"
          actions={
            <>
              {user?.id ? (
                <Link
                  href={`/portfolio/${encodeURIComponent(user.id)}`}
                  className="inline-flex items-center justify-center min-h-[38px] px-3.5 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
                >
                  Public Showcase
                </Link>
              ) : null}
              <Link
                href="/portfolio/banner"
                className="inline-flex items-center justify-center min-h-[38px] px-3.5 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
              >
                Edit Banner
              </Link>
              <AuthButton
                type="button"
                variant="outline"
                size="sm"
                onClick={() => guardAddRoute('/portfolio/add/link')}
              >
                Link Cloud Folder
              </AuthButton>
              <AuthButton
                type="button"
                variant="primary"
                size="sm"
                onClick={() => guardAddRoute('/portfolio/upload')}
              >
                + Add Portfolio Item
              </AuthButton>
            </>
          }
        />

        {!authLoading && !accessToken ? (
          <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-8 text-center space-y-3">
            <h2 className="text-[18px] font-black text-[#14110F]">
              Sign in to manage your portfolio
            </h2>
            <p className="text-[13px] text-[#6F675E]">
              Publish your reels, photo series, and public cloud archives for brands to discover.
            </p>
            <div className="pt-1">
              <Link
                href="/login?redirect=/portfolio"
                className="inline-flex items-center justify-center min-h-[40px] px-5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[13px] font-extrabold text-[#14110F]"
              >
                Log In →
              </Link>
            </div>
          </div>
        ) : (
          <>
            {errorMsg ? (
              <div
                role="alert"
                className="mb-4 rounded-[14px] border border-[#F6C4C0] bg-[#FDECEB] p-3.5 text-[13px] font-semibold text-[#D8483C]"
              >
                {errorMsg}
              </div>
            ) : null}

            <PortfolioQuotaBar
              activeFilter={activeFilter}
              counts={counts}
              onFilterChange={setActiveFilter}
              quotaUsed={quotaUsed}
              quotaLimit={quotaLimit}
            />

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-56 rounded-[18px] bg-white border border-[#E7E0D5] animate-pulse"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 text-center space-y-3">
                <div className="text-[28px]">💼</div>
                <h2 className="text-[19px] font-black text-[#14110F]">Showcase your best craft</h2>
                <p className="text-[13px] text-[#6F675E] max-w-[420px] mx-auto">
                  Your portfolio has 0 items right now. Upload a reel or photo series, or link a
                  public cloud folder.
                </p>
                <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                  <Link
                    href="/portfolio/add/link"
                    className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
                  >
                    🔗 Link Public Cloud Folder
                  </Link>
                  <Link
                    href="/portfolio/upload"
                    className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-white border border-[#14110F] text-[12.5px] font-extrabold text-[#14110F]"
                  >
                    ⬆ Upload Media Directly
                  </Link>
                  <Link
                    href="/portfolio/empty"
                    className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[12px] font-bold text-[#6F675E]"
                  >
                    View Empty Starter Screen
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {heroItem ? (
                  <PinnedHeroCard
                    item={heroItem}
                    viewerHref={`/portfolio/${encodeURIComponent(user?.id || 'me')}/${encodeURIComponent(heroItem.id)}`}
                    editHref={`/portfolio/items/edit?id=${encodeURIComponent(heroItem.id)}`}
                  />
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {gridItems.map((item) => (
                    <PortfolioItemCard
                      key={item.id}
                      item={item}
                      href={`/portfolio/${encodeURIComponent(user?.id || 'me')}/${encodeURIComponent(item.id)}`}
                      editHref={`/portfolio/items/edit?id=${encodeURIComponent(item.id)}`}
                      onPinClick={() => handlePinHero(item.id)}
                    />
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <PortfolioQuotaModal
          isOpen={quotaModalOpen}
          used={quotaUsed}
          limit={quotaLimit}
          onClose={() => setQuotaModalOpen(false)}
        />
      </PageContainer>
    </PortfolioWorkerGuard>
  );
}
