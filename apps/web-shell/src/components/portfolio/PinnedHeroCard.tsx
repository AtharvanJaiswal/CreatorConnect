'use client';

import React from 'react';
import Link from 'next/link';
import type { PortfolioItemResponse } from '@creatorconnect/contracts';
import { VISIBILITY_OPTIONS } from '../../lib/portfolio-config';
import {
  classifyCloudProviderUrl,
  extractBrandTags,
  formatPortfolioBytes,
} from '../../lib/portfolio-utils';
import { BrandTagBadge } from './BrandTagBadge';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface PinnedHeroCardProps {
  item: PortfolioItemResponse;
  viewerHref: string;
  editHref?: string | undefined;
}

export function PinnedHeroCard({ item, viewerHref, editHref }: PinnedHeroCardProps) {
  const firstMedia = item.media?.[0]?.mediaAsset;
  const thumbUrl = sanitizeRemoteImageUrl(
    firstMedia?.previewUrl || firstMedia?.thumbnailUrl || firstMedia?.url || null,
  );
  const cloud = item.externalUrl ? classifyCloudProviderUrl(item.externalUrl) : null;
  const vis = VISIBILITY_OPTIONS.find((v) => v.value === item.visibility);
  const brandTags = extractBrandTags(item.tags || []);
  const totalBytes = (item.media || []).reduce((sum, m) => sum + (m.mediaAsset?.byteSize || 0), 0);

  return (
    <section
      aria-label="Pinned hero showcase"
      className="rounded-[18px] border-[1.5px] border-[#14110F] bg-[#FFFDF7] overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-[0_2px_10px_rgba(20,17,15,0.035)] mb-5"
    >
      <div className="md:col-span-7 min-h-[210px] relative bg-gradient-to-br from-[#14110F] to-[#2E2A26] flex items-center justify-center overflow-hidden">
        {thumbUrl ? (
          <img src={thumbUrl} alt={item.title} className="w-full h-full object-cover" />
        ) : (
          <div className="w-13 h-13 w-[52px] h-[52px] rounded-full bg-white/15 grid place-items-center text-white text-[20px]">
            ▶
          </div>
        )}

        <span className="absolute top-3 left-3 px-3 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] text-[#14110F] text-[10.5px] font-extrabold">
          ★ Pinned Hero
        </span>

        {cloud?.providerConfig ? (
          <span
            className={`absolute bottom-3 left-3 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold ${cloud.providerConfig.badgeColorClass}`}
          >
            📁 {cloud.providerConfig.shortLabel}
          </span>
        ) : null}
      </div>

      <div className="md:col-span-5 p-5 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
            {brandTags[0] ? <BrandTagBadge brandName={brandTags[0]} /> : <span />}
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${vis?.badgeClass || 'bg-[#E7F6EE] text-[#2E9E6B]'}`}
            >
              {vis?.label || item.visibility}
            </span>
          </div>

          <h2 className="text-[19px] font-black tracking-tight text-[#14110F] mb-1.5">
            {item.title}
          </h2>
          {item.description ? (
            <p className="text-[13px] text-[#6F675E] line-clamp-3 mb-3">{item.description}</p>
          ) : null}

          <div className="text-[11.5px] text-[#A39A8F] font-mono">
            {[
              totalBytes > 0 ? formatPortfolioBytes(totalBytes) : null,
              item.media.length > 0
                ? `${item.media.length} ${item.media.length === 1 ? 'asset' : 'assets'}`
                : item.externalUrl
                  ? 'Cloud folder link'
                  : null,
              `Updated ${new Date(item.updatedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {editHref ? (
            <Link
              href={editHref}
              className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-white border border-[#E7E0D5] hover:border-[#14110F] text-[12px] font-extrabold text-[#14110F]"
            >
              Edit Item
            </Link>
          ) : null}
          <Link
            href={viewerHref}
            className="inline-flex items-center justify-center min-h-[34px] px-4 rounded-full bg-[#14110F] hover:bg-[#2A2521] text-[12px] font-extrabold text-white"
          >
            Open Viewer →
          </Link>
        </div>
      </div>
    </section>
  );
}
