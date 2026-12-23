'use client';

import React from 'react';
import Link from 'next/link';
import type { PortfolioItemResponse } from '@creatorconnect/contracts';
import { VISIBILITY_OPTIONS } from '../../lib/portfolio-config';
import {
  classifyCloudProviderUrl,
  classifyPortfolioItemBucket,
  extractBrandTags,
} from '../../lib/portfolio-utils';
import { BrandTagBadge } from './BrandTagBadge';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface PortfolioItemCardProps {
  item: PortfolioItemResponse;
  href: string;
  editHref?: string | undefined;
  pinned?: boolean | undefined;
  onPinClick?: (() => void) | undefined;
}

export function PortfolioItemCard({
  item,
  href,
  editHref,
  pinned = false,
  onPinClick,
}: PortfolioItemCardProps) {
  const bucket = classifyPortfolioItemBucket(item);
  const firstMedia = item.media?.[0]?.mediaAsset;
  const thumbUrl = sanitizeRemoteImageUrl(
    firstMedia?.thumbnailUrl || firstMedia?.previewUrl || firstMedia?.url || null,
  );
  const cloudInfo = item.externalUrl ? classifyCloudProviderUrl(item.externalUrl) : null;
  const visConfig = VISIBILITY_OPTIONS.find((v) => v.value === item.visibility);
  const brandTags = extractBrandTags(item.tags || []);

  const badgeLabel = cloudInfo?.providerConfig
    ? `📁 ${cloudInfo.providerConfig.shortLabel}`
    : bucket === 'DRIVE'
      ? '🔗 External Link'
      : firstMedia?.mediaType === 'AUDIO'
        ? '🎙 Audio'
        : firstMedia?.mediaType === 'DOCUMENT'
          ? '📄 PDF'
          : '📸 Photo';

  const thumbBgClass =
    bucket === 'DRIVE'
      ? 'bg-[#FFC9A3]'
      : firstMedia?.mediaType === 'AUDIO'
        ? 'bg-[#C9B6F7]'
        : firstMedia?.mediaType === 'DOCUMENT'
          ? 'bg-[#A6CCF7]'
          : 'bg-[#B6E09B]';

  return (
    <article
      className={`rounded-[18px] border-[1.5px] overflow-hidden flex flex-col shadow-[0_2px_10px_rgba(20,17,15,0.035)] transition-all hover:-translate-y-0.5 hover:border-[#14110F] ${
        pinned ? 'border-[#14110F] bg-[#FFFDF7]' : 'border-[#E7E0D5] bg-white'
      }`}
    >
      <Link
        href={href}
        className={`w-full aspect-[16/10] relative flex items-center justify-center overflow-hidden ${thumbBgClass}`}
      >
        {thumbUrl ? (
          <img src={thumbUrl} alt={item.title} className="w-full h-full object-cover" />
        ) : (
          <span className="text-[28px] opacity-85" aria-hidden="true">
            {bucket === 'DRIVE' ? '📁' : bucket === 'VIDEO' ? '▶' : '🖼️'}
          </span>
        )}

        <span
          className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold text-white ${
            cloudInfo?.provider === 'GOOGLE_DRIVE'
              ? 'bg-[#4285F4]'
              : cloudInfo?.provider === 'DROPBOX'
                ? 'bg-[#0061FF]'
                : cloudInfo?.provider === 'ONEDRIVE'
                  ? 'bg-[#0364B8]'
                  : 'bg-[#14110F]/80'
          }`}
        >
          {badgeLabel}
        </span>

        {item.visibility !== 'PUBLIC' ? (
          <span className="absolute bottom-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-[#14110F]/75 text-white text-[10px] font-bold">
            {visConfig?.label || item.visibility}
          </span>
        ) : null}
      </Link>

      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <Link
            href={href}
            className="block text-[14.5px] font-extrabold text-[#14110F] leading-snug hover:underline"
          >
            {item.title}
          </Link>
          <div className="text-[12px] text-[#6F675E] mt-0.5">
            {bucket === 'DRIVE' ? 'Cloud Folder' : firstMedia?.mediaType || 'Media'} ·{' '}
            {visConfig?.label || item.visibility}
          </div>
          {brandTags.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {brandTags.slice(0, 1).map((brand) => (
                <BrandTagBadge key={brand} brandName={brand} />
              ))}
            </div>
          ) : null}
        </div>

        {editHref || onPinClick ? (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EFE9DF] text-[11.5px] font-bold">
            {editHref ? (
              <Link href={editHref} className="text-[#14110F] hover:underline">
                Edit Item
              </Link>
            ) : (
              <span />
            )}
            {onPinClick ? (
              <button
                type="button"
                onClick={onPinClick}
                className="text-[#6F675E] hover:text-[#14110F]"
              >
                {pinned ? '★ Pinned' : 'Pin Hero'}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
