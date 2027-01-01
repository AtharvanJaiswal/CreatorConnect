'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Plus } from 'lucide-react';

export function CollabSubnav({ canCreate = true }: { canCreate?: boolean | undefined }) {
  const pathname = usePathname();

  const items = [
    { href: '/collabs', label: 'Browse Requests', active: pathname === '/collabs' },
    { href: '/collabs/mine', label: 'My Requests', active: pathname === '/collabs/mine' },
    {
      href: '/collabs/interests',
      label: 'My Interests',
      active: pathname === '/collabs/interests',
    },
    {
      href: '/discover/collabs',
      label: 'Creator Directory',
      active: pathname === '/discover/collabs',
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div
        className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-full pb-1"
        role="navigation"
        aria-label="Creator collaborations navigation"
      >
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-extrabold border-[1.5px] transition-colors whitespace-nowrap shrink-0 ${
              item.active
                ? 'bg-[#14110F] border-[#14110F] text-white'
                : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F] hover:border-[#14110F]/40'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {canCreate ? (
        <Link
          href="/collabs/new"
          className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] border-[1.5px] border-[#14110F] text-[12px] font-extrabold text-[#14110F] whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>New Collab Request</span>
        </Link>
      ) : null}
    </div>
  );
}
