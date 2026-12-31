import type {
  CommunityJoinPolicy,
  CommunityMemberRole,
  CommunityMemberStatus,
  CommunityPostType,
  CommunityStatus,
  CommunityVisibility,
} from '@creatorconnect/contracts';
import {
  BadRequestError,
  CommunityArchivedError,
  CommunityInvalidTransitionError,
  CommunityMemberBannedError,
  CommunityMembershipRequiredError,
} from '../../errors/app-error.js';

export const RESERVED_COMMUNITY_SLUGS = new Set([
  'admin',
  'api',
  'create',
  'new',
  'me',
  'hubs',
  'explore',
  'discover',
  'moderation',
  'reports',
]);

export type ViewerMembershipStatus = CommunityMemberStatus | 'NONE';

export type MembershipAction = 'JOIN' | 'LEAVE' | 'APPROVE' | 'REJECT' | 'BAN' | 'UNBAN';

export interface MembershipTransitionSpec {
  nextStatus: CommunityMemberStatus;
  membersDelta: -1 | 0 | 1;
  idempotent: boolean;
  requiresReason?: boolean;
}

/**
 * Normalizes a city string using Unicode NFC + trim while preserving display casing
 * and producing a canonical lowercase key for deduplication and indexing.
 */
export function normalizeCityName(rawCity: string): {
  displayCity: string;
  normalizedCity: string;
} {
  const displayCity = rawCity.normalize('NFC').trim().replace(/\s+/g, ' ');
  const normalizedCity = displayCity.toLowerCase();
  if (!displayCity || displayCity.length < 1 || displayCity.length > 80) {
    throw new BadRequestError('City must be between 1 and 80 characters.');
  }
  return { displayCity, normalizedCity };
}

/**
 * Normalizes and validates a URL-safe slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`).
 */
export function normalizeCommunitySlug(rawInput: string): string {
  const replaced = rawInput
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');

  let start = 0;
  while (start < replaced.length && replaced[start] === '-') {
    start++;
  }
  let end = replaced.length;
  while (end > start && replaced[end - 1] === '-') {
    end--;
  }
  const normalized = replaced.slice(start, end);

  if (normalized.length < 3 || normalized.length > 120) {
    throw new BadRequestError('Community slug must be between 3 and 120 URL-safe characters.');
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalized)) {
    throw new BadRequestError(
      'Community slug must contain only lowercase letters, numbers, and hyphens.',
    );
  }
  if (RESERVED_COMMUNITY_SLUGS.has(normalized)) {
    throw new BadRequestError(`Community slug "${normalized}" is reserved.`);
  }
  return normalized;
}

/**
 * Declarative state-transition resolver implementing Open/Closed membership invariants.
 */
export function resolveMembershipTransition(params: {
  currentStatus: ViewerMembershipStatus;
  action: MembershipAction;
  joinPolicy: CommunityJoinPolicy;
}): MembershipTransitionSpec {
  const { currentStatus, action, joinPolicy } = params;

  switch (action) {
    case 'JOIN': {
      if (currentStatus === 'BANNED') {
        throw new CommunityMemberBannedError();
      }
      if (currentStatus === 'ACTIVE') {
        return { nextStatus: 'ACTIVE', membersDelta: 0, idempotent: true };
      }
      if (currentStatus === 'PENDING') {
        return { nextStatus: 'PENDING', membersDelta: 0, idempotent: true };
      }
      const grantedStatus: CommunityMemberStatus = joinPolicy === 'OPEN' ? 'ACTIVE' : 'PENDING';
      return {
        nextStatus: grantedStatus,
        membersDelta: grantedStatus === 'ACTIVE' ? 1 : 0,
        idempotent: false,
      };
    }

    case 'LEAVE': {
      if (currentStatus === 'BANNED') {
        throw new CommunityMemberBannedError(
          'Banned memberships cannot leave to bypass restriction.',
        );
      }
      if (currentStatus === 'NONE' || currentStatus === 'LEFT' || currentStatus === 'REJECTED') {
        return { nextStatus: 'LEFT', membersDelta: 0, idempotent: true };
      }
      return {
        nextStatus: 'LEFT',
        membersDelta: currentStatus === 'ACTIVE' ? -1 : 0,
        idempotent: false,
      };
    }

    case 'APPROVE': {
      if (currentStatus === 'ACTIVE') {
        return { nextStatus: 'ACTIVE', membersDelta: 0, idempotent: true };
      }
      if (currentStatus !== 'PENDING') {
        throw new CommunityInvalidTransitionError(
          `Cannot approve membership in status ${currentStatus}.`,
        );
      }
      return { nextStatus: 'ACTIVE', membersDelta: 1, idempotent: false };
    }

    case 'REJECT': {
      if (currentStatus === 'REJECTED') {
        return { nextStatus: 'REJECTED', membersDelta: 0, idempotent: true };
      }
      if (currentStatus !== 'PENDING') {
        throw new CommunityInvalidTransitionError(
          `Cannot reject membership in status ${currentStatus}.`,
        );
      }
      return { nextStatus: 'REJECTED', membersDelta: 0, idempotent: false };
    }

    case 'BAN': {
      if (currentStatus === 'BANNED') {
        return { nextStatus: 'BANNED', membersDelta: 0, idempotent: true, requiresReason: true };
      }
      return {
        nextStatus: 'BANNED',
        membersDelta: currentStatus === 'ACTIVE' ? -1 : 0,
        idempotent: false,
        requiresReason: true,
      };
    }

    case 'UNBAN': {
      if (currentStatus !== 'BANNED') {
        throw new CommunityInvalidTransitionError(
          `Cannot unban membership that is not currently BANNED (status: ${currentStatus}).`,
        );
      }
      return {
        nextStatus: 'LEFT',
        membersDelta: 0,
        idempotent: false,
        requiresReason: true,
      };
    }
  }
}

export interface CommunityPolicyTarget {
  id: string;
  visibility: CommunityVisibility;
  joinPolicy: CommunityJoinPolicy;
  status: CommunityStatus;
  isDiscoverable: boolean;
}

export interface MembershipPolicyContext {
  status: ViewerMembershipStatus;
  role: CommunityMemberRole | null;
}

/**
 * Centralized authorization and visibility policy helpers for managed communities.
 */
export const CommunityAccessPolicy = {
  canDiscoverCommunitySummary(
    community: CommunityPolicyTarget,
    membershipStatus: ViewerMembershipStatus,
    isPlatformAdmin: boolean,
  ): boolean {
    if (isPlatformAdmin) return true;
    if (community.status !== 'ACTIVE') return false;
    if (community.visibility === 'PUBLIC') return true;
    // PRIVATE communities are visible to ACTIVE members or if explicitly flagged discoverable
    return membershipStatus === 'ACTIVE' || community.isDiscoverable;
  },

  canViewPrivateCommunityDetail(
    community: CommunityPolicyTarget,
    membershipStatus: ViewerMembershipStatus,
    isPlatformAdmin: boolean,
  ): boolean {
    if (isPlatformAdmin) return true;
    if (community.status !== 'ACTIVE') return false;
    if (community.visibility === 'PUBLIC') return true;
    return membershipStatus === 'ACTIVE' || community.isDiscoverable;
  },

  canReadCommunityContent(
    community: CommunityPolicyTarget,
    membershipStatus: ViewerMembershipStatus,
    isPlatformAdmin: boolean,
  ): boolean {
    if (isPlatformAdmin) return true;
    if (community.status !== 'ACTIVE') return false;
    if (community.visibility === 'PUBLIC') return true;
    return membershipStatus === 'ACTIVE';
  },

  assertCanJoinCommunity(community: CommunityPolicyTarget): void {
    if (community.status !== 'ACTIVE') {
      throw new CommunityArchivedError('Only ACTIVE communities can accept membership requests.');
    }
  },

  assertCanReadContent(
    community: CommunityPolicyTarget,
    membershipStatus: ViewerMembershipStatus,
    isPlatformAdmin: boolean,
  ): void {
    if (!this.canReadCommunityContent(community, membershipStatus, isPlatformAdmin)) {
      if (membershipStatus === 'BANNED') {
        throw new CommunityMemberBannedError();
      }
      throw new CommunityMembershipRequiredError(
        'Active membership is required to view this private community.',
      );
    }
  },

  assertCanWriteContent(
    community: CommunityPolicyTarget,
    membership: MembershipPolicyContext,
    options: { isPlatformAdmin?: boolean; postType?: CommunityPostType } = {},
  ): void {
    const isPlatformAdmin = Boolean(options.isPlatformAdmin);
    if (community.status !== 'ACTIVE') {
      throw new CommunityArchivedError(
        'Cannot publish content into a draft or archived community.',
      );
    }
    if (membership.status === 'BANNED') {
      throw new CommunityMemberBannedError();
    }

    const isModeratorOrCommunityAdmin =
      membership.status === 'ACTIVE' &&
      (membership.role === 'MODERATOR' || membership.role === 'COMMUNITY_ADMIN');

    if (options.postType === 'ANNOUNCEMENT') {
      if (!isPlatformAdmin && !isModeratorOrCommunityAdmin) {
        throw new CommunityMembershipRequiredError(
          'Only platform administrators or community moderators can publish announcements.',
        );
      }
      return;
    }

    if (membership.status !== 'ACTIVE' && !isPlatformAdmin) {
      throw new CommunityMembershipRequiredError(
        'An ACTIVE community membership is required to post, comment, applaud, or RSVP.',
      );
    }
  },

  canModerateCommunity(membership: MembershipPolicyContext, isPlatformModerator: boolean): boolean {
    if (isPlatformModerator) return true;
    return (
      membership.status === 'ACTIVE' &&
      (membership.role === 'MODERATOR' || membership.role === 'COMMUNITY_ADMIN')
    );
  },

  canManageOfficialEvent(
    membership: MembershipPolicyContext,
    isPlatformModerator: boolean,
  ): boolean {
    return this.canModerateCommunity(membership, isPlatformModerator);
  },

  buildShareUrl(params: { communitySlug?: string | null; city: string; postId: string }): string {
    const slug =
      params.communitySlug ||
      `${params.city
        .normalize('NFC')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')}-creators`;
    return `https://creatorconnect.in/communities/${slug}/posts/${params.postId}`;
  },
};
