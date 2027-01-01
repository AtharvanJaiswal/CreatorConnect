'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, Plus } from 'lucide-react';
import { slugifyCity } from '../../lib/community-utils';

export type CommunityFeedTabKey = 'ALL' | 'DISCUSSION' | 'OPPORTUNITY' | 'EVENT' | 'MEMBERS';

export interface CommunitySubnavProps {
  activeCity?: string | null | undefined;
  activeTab?: CommunityFeedTabKey | 'HUBS' | 'RULES' | 'GIGS' | 'EVENTS' | undefined;
  onSelectFeedTab?: ((tab: CommunityFeedTabKey) => void) | undefined;
  onNewPostClick?: (() => void) | undefined;
}

export function CommunitySubnav({
  activeCity,
  activeTab,
  onSelectFeedTab,
  onNewPostClick,
}: CommunitySubnavProps) {
  const pathname = usePathname();
  const cityHref = activeCity ? `/community/${slugifyCity(activeCity)}` : '/community';

  const resolvedTab =
    activeTab ||
    (pathname === '/community/gigs'
      ? 'GIGS'
      : pathname?.startsWith('/community/events')
        ? 'EVENTS'
        : pathname === '/community/hubs'
          ? 'HUBS'
          : pathname === '/community/rules'
            ? 'RULES'
            : 'ALL');

  const chipClass = (isActive: boolean) =>
    `inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-extrabold border-[1.5px] transition-colors whitespace-nowrap shrink-0 ${
      isActive
        ? 'bg-[#14110F] border-[#14110F] text-white'
        : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F] hover:border-[#14110F]/40'
    }`;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 min-w-0">
      <div
        className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full pb-1"
        role="navigation"
        aria-label="Community sections"
      >
        {onSelectFeedTab ? (
          <>
            <button
              type="button"
              onClick={() => onSelectFeedTab('ALL')}
              className={chipClass(resolvedTab === 'ALL')}
            >
              All Feed
            </button>
            <button
              type="button"
              onClick={() => onSelectFeedTab('DISCUSSION')}
              className={chipClass(resolvedTab === 'DISCUSSION')}
            >
              Discussions
            </button>
            <button
              type="button"
              onClick={() => onSelectFeedTab('OPPORTUNITY')}
              className={chipClass(resolvedTab === 'OPPORTUNITY')}
            >
              Opportunities
            </button>
            <button
              type="button"
              onClick={() => onSelectFeedTab('EVENT')}
              className={chipClass(resolvedTab === 'EVENT')}
            >
              Events
            </button>
            <button
              type="button"
              onClick={() => onSelectFeedTab('MEMBERS')}
              className={chipClass(resolvedTab === 'MEMBERS')}
            >
              Members
            </button>
          </>
        ) : (
          <Link href={cityHref} className={chipClass(resolvedTab === 'ALL')}>
            City Feed
          </Link>
        )}

        <Link href="/community/gigs" className={chipClass(resolvedTab === 'GIGS')}>
          Local Gigs
        </Link>
        <Link href="/community/events" className={chipClass(resolvedTab === 'EVENTS')}>
          City Events
        </Link>
        <Link href="/community/hubs" className={chipClass(resolvedTab === 'HUBS')}>
          Hubs
        </Link>
        <Link href="/community/rules" className={chipClass(resolvedTab === 'RULES')}>
          Rules
        </Link>
        <Link
          href="/discover/collabs"
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-extrabold border-[1.5px] bg-[#FFFDF4] border-[#E7E0D5] text-[#14110F] hover:border-[#14110F] transition-colors whitespace-nowrap"
        >
          <Compass className="w-3.5 h-3.5 text-[#C98A16]" aria-hidden="true" />
          <span>Collabs &amp; Radar</span>
        </Link>
      </div>

      {onNewPostClick ? (
        <button
          type="button"
          onClick={onNewPostClick}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] border-[1.5px] border-[#14110F] text-[#14110F] text-[12.5px] font-extrabold transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Post</span>
        </button>
      ) : (
        <Link
          href={
            activeCity ? `/community/new?city=${encodeURIComponent(activeCity)}` : '/community/new'
          }
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] border-[1.5px] border-[#14110F] text-[#14110F] text-[12.5px] font-extrabold transition-colors whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Post</span>
        </Link>
      )}
    </div>
  );
}
