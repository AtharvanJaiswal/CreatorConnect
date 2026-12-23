'use client';

import React from 'react';
import Link from 'next/link';
import type { InvitationViewModel } from '../../types/applications-invites';
import { formatPaiseToInr } from '../../lib/applications-invites-utils';
import { formatRelativeTime } from '../../lib/discovery-utils';
import { AuthButton } from '../auth/AuthButton';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';

export interface InviteCardProps {
  invite: InvitationViewModel;
  variant: 'inbox' | 'outbox';
  selected?: boolean | undefined;
  cancelling?: boolean | undefined;
  onSelect?: ((invite: InvitationViewModel) => void) | undefined;
  onCancel?: ((invite: InvitationViewModel) => void) | undefined;
}

function getStatusBadge(invite: InvitationViewModel): { label: string; badgeClass: string } {
  if (invite.status === 'ACCEPTED') {
    return { label: '✓ Accepted', badgeClass: 'bg-[#E7F6EE] text-[#2E9E6B]' };
  }
  if (invite.status === 'DECLINED') {
    return { label: 'Declined', badgeClass: 'bg-[#FDECEB] text-[#D8483C]' };
  }
  if (invite.status === 'WITHDRAWN') {
    return { label: 'Cancelled', badgeClass: 'bg-[#F2ECE1] text-[#6F675E]' };
  }
  if (invite.status === 'EXPIRED' || invite.expiryState.isExpired) {
    return { label: 'Expired', badgeClass: 'bg-[#F2ECE1] text-[#6F675E]' };
  }
  if (invite.viewedAt) {
    return { label: '👁 Viewed', badgeClass: 'bg-[#EBF3FF] text-[#1E66D0]' };
  }
  return {
    label: `⏰ ${invite.expiryState.label}`,
    badgeClass:
      invite.expiryState.urgency === 'urgent'
        ? 'bg-[#FFF5DD] text-[#C98A16]'
        : 'bg-[#FFF4E5] text-[#B25E00]',
  };
}

export function InviteCard({
  invite,
  variant,
  selected = false,
  cancelling = false,
  onSelect,
  onCancel,
}: InviteCardProps) {
  const counterpartName = variant === 'inbox' ? invite.inviterName : invite.inviteeName;
  const counterpartAvatar = sanitizeRemoteImageUrl(
    variant === 'inbox' ? invite.inviterAvatarUrl : invite.inviteeAvatarUrl,
  );
  const initial = counterpartName.trim().slice(0, 1).toUpperCase() || 'C';
  const badge = getStatusBadge(invite);
  const canCancel =
    variant === 'outbox' && invite.status === 'PENDING' && !invite.expiryState.isExpired;

  return (
    <article
      onClick={() => onSelect?.(invite)}
      className={`rounded-[20px] p-5 border transition-all duration-200 ${
        onSelect ? 'cursor-pointer' : ''
      } ${
        selected
          ? 'bg-[#FFFDF7] border-[1.5px] border-[#14110F] shadow-[0_8px_24px_rgba(20,17,15,0.065)]'
          : 'bg-white border-[#E7E0D5] hover:border-[#D2C8B8] shadow-[0_2px_10px_rgba(20,17,15,0.035)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {counterpartAvatar ? (
            <img
              src={counterpartAvatar}
              alt={counterpartName}
              className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-xs shrink-0"
            />
          ) : (
            <span
              aria-hidden="true"
              className={`w-10 h-10 grid place-items-center text-[14px] font-black shrink-0 ${
                variant === 'inbox'
                  ? 'rounded-[11px] bg-[#14110F] text-white'
                  : 'rounded-full bg-[#FFB6C8] text-[#14110F] border-2 border-white shadow-xs'
              }`}
            >
              {initial}
            </span>
          )}
          <div className="min-w-0">
            <div className="text-[11.5px] font-bold text-[#A39A8F] truncate">
              {variant === 'inbox' ? `From ${counterpartName}` : counterpartName}
            </div>
            <Link
              href={`/invites/${encodeURIComponent(invite.id)}`}
              onClick={(e) => e.stopPropagation()}
              className="text-[15px] font-black text-[#14110F] hover:underline block truncate"
            >
              {invite.projectTitle}
            </Link>
          </div>
        </div>

        <span
          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${badge.badgeClass}`}
        >
          {badge.label}
        </span>
      </div>

      <p className="text-[12px] text-[#6F675E] line-clamp-2 mb-3">{invite.message}</p>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#EFE9DF] text-[12px]">
        <span>
          Offered:{' '}
          <strong className="text-[#14110F]">{formatPaiseToInr(invite.totalAmountPaise)}</strong>
          <span className="text-[#A39A8F] ml-2 text-[11px]">
            {formatRelativeTime(invite.raw.createdAt)}
          </span>
        </span>

        <div className="flex items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
          {invite.status === 'ACCEPTED' ? (
            <Link
              href={`/projects/${encodeURIComponent(invite.projectId)}`}
              className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-full bg-[#14110F] hover:bg-[#2A2521] text-[12px] font-extrabold text-white"
            >
              Open Project Workspace →
            </Link>
          ) : (
            <Link
              href={`/invites/${encodeURIComponent(invite.id)}`}
              className="inline-flex items-center justify-center min-h-[34px] px-3.5 rounded-full bg-white border border-[#14110F] hover:bg-[#FAF6EF] text-[12px] font-extrabold text-[#14110F]"
            >
              View Details
            </Link>
          )}

          {canCancel && onCancel ? (
            <AuthButton
              type="button"
              variant="outline"
              size="sm"
              loading={cancelling}
              onClick={() => onCancel(invite)}
            >
              <span className="text-[#D8483C]">Cancel Invite</span>
            </AuthButton>
          ) : null}
        </div>
      </div>
    </article>
  );
}
