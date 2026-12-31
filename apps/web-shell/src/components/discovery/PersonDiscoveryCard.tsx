'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, MapPin, Star } from 'lucide-react';
import type { ModuleDProfileCard } from '@creatorconnect/contracts';
import { FollowStateMachine } from '@creatorconnect/utils';
import { AuthButton } from '../auth/AuthButton';
import { ResponsiveCardRow } from '../layout/ResponsiveCardRow';
import { sanitizeRemoteImageUrl } from '../../lib/responsive-utils';
import { resolveCardRelationshipState } from '../../lib/discovery-utils';

export interface PersonDiscoveryCardProps {
  profile: ModuleDProfileCard;
  currentUserId?: string | null | undefined;
  compact?: boolean | undefined;
  highlighted?: boolean | undefined;
  matchReasons?: string[] | undefined;
  actionLabel?: string | undefined;
  actionVariant?: 'primary' | 'outline' | undefined;
  onAction?: ((profile: ModuleDProfileCard) => void) | undefined;
  onFollowToggle?: ((profile: ModuleDProfileCard) => void) | undefined;
  actionBusy?: boolean | undefined;
  showViewProfile?: boolean | undefined;
}

export function PersonDiscoveryCard({
  profile,
  currentUserId,
  compact = false,
  highlighted = false,
  matchReasons,
  actionLabel,
  actionVariant,
  onAction,
  onFollowToggle,
  actionBusy = false,
  showViewProfile = true,
}: PersonDiscoveryCardProps) {
  const [hovered, setHovered] = useState(false);
  const targetUserId = profile.userId || profile.id;
  const isSelf = Boolean(
    profile.relationshipState === 'SELF' || (currentUserId && targetUserId === currentUserId),
  );
  const relationshipState = resolveCardRelationshipState(profile);
  const followDescriptor = FollowStateMachine.describeAction(relationshipState);
  const usesFollowState = Boolean(onFollowToggle);
  const resolvedHandler = onFollowToggle || onAction;
  const showActionCta = !isSelf && Boolean(resolvedHandler) && !followDescriptor.hidden;

  const computedLabel = usesFollowState
    ? hovered && followDescriptor.hoverLabel
      ? followDescriptor.hoverLabel
      : followDescriptor.label || 'Follow'
    : actionLabel || 'Connect';

  const computedVariant: 'primary' | 'outline' = usesFollowState
    ? followDescriptor.variant === 'primary'
      ? 'primary'
      : 'outline'
    : actionVariant || 'primary';

  const computedExtraClass =
    usesFollowState && followDescriptor.variant === 'muted'
      ? 'bg-[#F2ECE1] text-[#6F675E] border-[#DFD7C9] hover:border-[#D8483C] hover:text-[#D8483C] hover:bg-[#FDF0EE]'
      : usesFollowState && relationshipState === 'FOLLOWING'
        ? 'hover:border-[#D8483C] hover:text-[#D8483C] hover:bg-[#FDF0EE]'
        : '';
  const isBrand = profile.role.toUpperCase() === 'BRAND';
  const safeAvatarUrl = sanitizeRemoteImageUrl(profile.avatarUrl);
  const profileHref = isBrand
    ? `/brand/${encodeURIComponent(profile.userId || profile.id)}`
    : `/profile/${encodeURIComponent(profile.userId || profile.id)}`;

  const initials = profile.name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const subtitleParts = [profile.category];
  if (profile.city) subtitleParts.push(profile.city);
  if (profile.followersCount > 0 && profile.followersFormatted !== '0') {
    subtitleParts.push(`${profile.followersFormatted} followers`);
  }
  if (profile.reviewCount > 0) {
    subtitleParts.push(`★ ${profile.rating.toFixed(1)}`);
  }
  if (profile.startingRate > 0) {
    subtitleParts.push(profile.rateRange);
  }

  return (
    <div
      className={`rounded-[18px] border transition-all duration-200 min-w-0 ${
        highlighted
          ? 'border-[#14110F] bg-[#FFFDF7]'
          : 'border-[#E7E0D5] bg-white hover:border-[#14110F]'
      } ${compact ? 'p-3' : 'p-4'}`}
    >
      <ResponsiveCardRow
        media={
          <Link href={profileHref} className="shrink-0 block">
            {safeAvatarUrl ? (
              <img
                src={safeAvatarUrl}
                alt={profile.name}
                className={`${
                  compact ? 'w-10 h-10' : 'w-12 h-12'
                } rounded-full object-cover border-2 border-white shadow-[0_3px_10px_rgba(20,17,15,0.09)]`}
              />
            ) : (
              <span
                className={`${
                  compact ? 'w-10 h-10 text-xs' : 'w-12 h-12 text-sm'
                } rounded-full grid place-items-center font-black border-2 border-white shadow-[0_3px_10px_rgba(20,17,15,0.09)] ${
                  isBrand ? 'bg-[#14110F] text-[#FFD64A]' : 'bg-[#FFD64A] text-[#14110F]'
                }`}
              >
                {initials || 'CC'}
              </span>
            )}
          </Link>
        }
        body={
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <Link
                href={profileHref}
                className="text-[14.5px] font-extrabold text-[#14110F] hover:underline break-words"
              >
                {profile.name}
              </Link>
              {profile.isVerified ? (
                <CheckCircle2
                  className="w-3.5 h-3.5 text-[#2E9E6B] shrink-0"
                  aria-label="Verified profile"
                />
              ) : null}
              <span className="px-2 py-0.5 rounded-full bg-[#F2ECE1] text-[10px] font-extrabold uppercase tracking-wide text-[#6F675E] shrink-0">
                {profile.role}
              </span>
            </div>

            <div className="text-[12px] text-[#6F675E] font-medium break-words sm:truncate mt-0.5">
              {subtitleParts.join(' · ')}
            </div>

            {!compact && profile.deliverableTags.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 mt-2">
                {profile.deliverableTags.slice(0, 4).map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full bg-[#F2ECE1] text-[#14110F] text-[11px] font-bold"
                  >
                    {tag}
                  </span>
                ))}
                {profile.isOnline ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EAF7F0] text-[#2E9E6B] text-[11px] font-bold">
                    Available
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        }
        actions={
          showViewProfile || showActionCta ? (
            <>
              {showViewProfile && !compact ? (
                <Link
                  href={profileHref}
                  className="inline-flex items-center justify-center min-h-[40px] sm:min-h-[34px] px-3.5 rounded-full border border-[#E7E0D5] bg-white text-[12px] font-extrabold text-[#14110F] hover:border-[#14110F] transition-colors w-full sm:w-auto"
                >
                  View Profile
                </Link>
              ) : null}

              {showActionCta && resolvedHandler ? (
                <AuthButton
                  size="sm"
                  variant={computedVariant}
                  disabled={actionBusy}
                  data-relationship-state={relationshipState}
                  onMouseEnter={() => setHovered(true)}
                  onMouseLeave={() => setHovered(false)}
                  onFocus={() => setHovered(true)}
                  onBlur={() => setHovered(false)}
                  onClick={() => resolvedHandler(profile)}
                  className={`min-h-[40px] sm:min-h-[34px] w-full sm:w-auto justify-center ${computedExtraClass}`}
                >
                  {computedLabel}
                </AuthButton>
              ) : null}
            </>
          ) : undefined
        }
      />

      {matchReasons && matchReasons.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 mt-3 pt-2.5 border-t border-[#F2ECE1]">
          {matchReasons.map((reason) => {
            const isCity = reason.toLowerCase().includes('city');
            const isNiche = reason.toLowerCase().includes('niche');
            const isRated = reason.toLowerCase().includes('rated');
            return (
              <span
                key={reason}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  isCity
                    ? 'bg-[#EBF5FF] text-[#0F5298]'
                    : isNiche || isRated
                      ? 'bg-[#FFF8E6] text-[#C98A16]'
                      : 'bg-[#EAF7F0] text-[#2E9E6B]'
                }`}
              >
                {isCity ? <MapPin className="w-3 h-3" aria-hidden="true" /> : null}
                {isNiche || isRated ? <Star className="w-3 h-3" aria-hidden="true" /> : null}
                <span>{reason}</span>
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
