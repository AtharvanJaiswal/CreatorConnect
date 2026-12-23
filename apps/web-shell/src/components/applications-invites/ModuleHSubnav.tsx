'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '../../providers/auth-provider';
import { canApplyRole, canUseInviteMode } from '../../lib/applications-invites-utils';

export function ModuleHSubnav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const roles = user?.roles ?? [];
  const showApplicantTabs = canApplyRole(roles) || roles.length === 0;
  const showInviteSenderTabs =
    canUseInviteMode(roles, 'PAID_HIRE') ||
    canUseInviteMode(roles, 'PEER_COLLAB') ||
    roles.length === 0;

  const items = [
    ...(showApplicantTabs
      ? [{ href: '/assignments', label: 'Browse Briefs', match: '/assignments' }]
      : []),
    ...(showApplicantTabs
      ? [{ href: '/applications', label: 'My Applications', match: '/applications' }]
      : []),
    { href: '/invites', label: 'Invites Inbox', match: '/invites' },
    ...(showInviteSenderTabs
      ? [
          { href: '/invites/sent', label: 'Sent Invites', match: '/invites/sent' },
          { href: '/invites/new', label: '+ Send Invite', match: '/invites/new' },
        ]
      : []),
  ];

  return (
    <nav
      aria-label="Applications and direct invites navigation"
      className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1"
    >
      {items.map((item) => {
        const isExactInvites =
          item.href === '/invites'
            ? pathname === '/invites' ||
              (pathname?.startsWith('/invites/') &&
                !pathname.startsWith('/invites/sent') &&
                !pathname.startsWith('/invites/new'))
            : pathname?.startsWith(item.match);

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-full text-[12px] font-extrabold transition-colors whitespace-nowrap shrink-0 ${
              isExactInvites
                ? 'bg-[#14110F] text-white'
                : 'bg-white border border-[#E7E0D5] text-[#6F675E] hover:border-[#14110F] hover:text-[#14110F]'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
