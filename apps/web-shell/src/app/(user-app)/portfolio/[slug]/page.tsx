'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { PortfolioItemResponse, PublicProfileResponse } from '@creatorconnect/contracts';
import { useAuth } from '../../../../providers/auth-provider';
import { portfolioService } from '../../../../lib/portfolio-service';
import { PORTFOLIO_TYPE_FILTERS, type PortfolioFilterId } from '../../../../lib/portfolio-config';
import { classifyPortfolioItemBucket, filterPortfolioItems } from '../../../../lib/portfolio-utils';
import { PortfolioItemCard } from '../../../../components/portfolio/PortfolioItemCard';
import { AuthButton } from '../../../../components/auth/AuthButton';
import { PageContainer } from '../../../../components/layout/PageContainer';
import { sanitizeRemoteImageUrl } from '../../../../lib/responsive-utils';

export default function PublicPortfolioShowcasePage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ? decodeURIComponent(params.slug) : '';
  const { user, accessToken } = useAuth();

  const [profile, setProfile] = useState<PublicProfileResponse | null>(null);
  const [items, setItems] = useState<PortfolioItemResponse[]>([]);
  const [activeFilter, setActiveFilter] = useState<PortfolioFilterId>('ALL');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sharedCopied, setSharedCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    portfolioService
      .getPublicShowcaseBySlug(slug, accessToken)
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
        setItems(res.items);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : 'Unable to load public portfolio.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, accessToken]);

  const counts = useMemo<Record<PortfolioFilterId, number>>(() => {
    const c = { ALL: items.length, DRIVE: 0, VIDEO: 0, IMAGE: 0 };
    for (const item of items) {
      c[classifyPortfolioItemBucket(item)] += 1;
    }
    return c;
  }, [items]);

  const filtered = useMemo(() => filterPortfolioItems(items, activeFilter), [items, activeFilter]);
  const isBrandViewer = Boolean(user?.roles?.includes('BRAND'));
  const hireHref = isBrandViewer ? '/brand/briefs/new' : '/assignments';

  const handleShare = async () => {
    if (typeof window === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(window.location.href).catch(() => {});
    setSharedCopied(true);
    setTimeout(() => setSharedCopied(false), 2000);
  };

  return (
    <PageContainer padded={false} className="pb-12">
      <section className="bg-[#FAF6EF] border border-[#DDD4C6] rounded-[24px] overflow-hidden shadow-[0_18px_50px_rgba(20,17,15,0.08)]">
        {/* Banner Strip */}
        <div
          className="h-[136px] relative z-[1] bg-gradient-to-br from-[#C9B6F7] via-[#A6CCF7] to-[#B6E09B] bg-cover bg-center"
          style={profile?.coverUrl ? { backgroundImage: `url(${profile.coverUrl})` } : undefined}
        >
          <span className="absolute right-6 bottom-4 z-[2] px-3 py-1 rounded-full bg-[#14110F] text-white text-[11.5px] font-bold">
            Public Showcase · {items.length} {items.length === 1 ? 'Item' : 'Items'}
          </span>
        </div>

        <div className="px-5 sm:px-7 pb-8 pt-0">
          {loading ? (
            <div className="py-12 text-center text-[13.5px] text-[#6F675E]">
              Loading public portfolio…
            </div>
          ) : errorMsg || !profile ? (
            <div className="py-12 text-center space-y-3">
              <h1 className="text-[20px] font-black text-[#14110F]">Portfolio not available</h1>
              <p className="text-[13px] text-[#6F675E]">
                {errorMsg || 'This creator profile could not be found.'}
              </p>
              <Link
                href="/discover"
                className="inline-flex items-center justify-center min-h-[38px] px-4 rounded-full bg-[#FFD64A] text-[12.5px] font-extrabold text-[#14110F]"
              >
                Back to Discover →
              </Link>
            </div>
          ) : (
            <>
              {/* Identity Header with uncropped round avatar overlay */}
              <div className="relative z-[4] flex flex-wrap items-start justify-between gap-4 pt-3.5 mb-5">
                <div className="flex items-start gap-4">
                  <div className="w-[92px] h-[92px] rounded-full -mt-[58px] shrink-0 bg-[#FFD64A] border-4 border-white shadow-[0_10px_26px_rgba(20,17,15,0.16)] grid place-items-center text-[30px] font-black text-[#14110F] overflow-hidden">
                    {sanitizeRemoteImageUrl(profile.avatarUrl) ? (
                      <img
                        src={sanitizeRemoteImageUrl(profile.avatarUrl)!}
                        alt={profile.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      profile.name.slice(0, 1).toUpperCase()
                    )}
                  </div>

                  <div>
                    <h1 className="text-[24px] font-black text-[#14110F] leading-tight">
                      {profile.name}{' '}
                      {profile.isVerified ? (
                        <span className="text-[13px] text-[#2E9E6B] font-extrabold">
                          ✓ Verified
                        </span>
                      ) : null}
                    </h1>
                    <p className="text-[13px] text-[#6F675E] mt-0.5">
                      {[profile.role, profile.city, 'Public items only (server-filtered)']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <AuthButton type="button" variant="outline" size="sm" onClick={handleShare}>
                    {sharedCopied ? 'Link Copied ✓' : 'Share Portfolio'}
                  </AuthButton>
                  <Link
                    href={hireHref}
                    className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] text-[12px] font-extrabold text-[#14110F]"
                  >
                    Hire {profile.name.split(' ')[0]} for Work
                  </Link>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap gap-2 mb-5">
                {PORTFOLIO_TYPE_FILTERS.map((f) => {
                  const selected = activeFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActiveFilter(f.id)}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-bold transition-colors ${
                        selected
                          ? 'bg-[#14110F] text-white'
                          : 'bg-[#F2ECE1] text-[#14110F] hover:bg-[#E7E0D5]'
                      }`}
                    >
                      {f.icon ? `${f.icon} ` : ''}
                      {f.label} ({counts[f.id] ?? 0})
                    </button>
                  );
                })}
              </div>

              {filtered.length === 0 ? (
                <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-10 text-center text-[13px] text-[#6F675E]">
                  No public portfolio items in this category yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  {filtered.map((item) => (
                    <PortfolioItemCard
                      key={item.id}
                      item={item}
                      href={`/portfolio/${encodeURIComponent(slug)}/${encodeURIComponent(item.id)}`}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </PageContainer>
  );
}
