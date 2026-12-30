import type {
  CommunityAuthorSummary,
  CommunityCommentItem,
  CommunityEventItem,
  CommunityItem,
  CommunityMemberItem,
  CommunityMembershipRecord,
  CommunityMemberRole,
  CommunityMemberStatus,
  CommunityPostItem,
} from '@creatorconnect/contracts';
import { CommunityAccessPolicy } from './community.policy.js';

export const AUTHOR_USER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  creatorProfile: {
    select: { isVerified: true, tagline: true },
  },
  userRoles: {
    select: { role: { select: { name: true } } },
  },
} as const;

export function projectCommunityAuthor(user: {
  id: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  creatorProfile?: { isVerified: boolean; tagline?: string | null } | null;
  userRoles?: Array<{ role: { name: string } }> | null;
}): CommunityAuthorSummary {
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Community Member';
  const initials =
    [user.firstName?.[0], user.lastName?.[0]].filter(Boolean).join('').toUpperCase() ||
    fullName.slice(0, 2).toUpperCase();

  const isVerified = user.creatorProfile?.isVerified ?? false;
  const role = user.creatorProfile?.tagline || user.userRoles?.[0]?.role?.name || 'Creator';

  return {
    id: user.id,
    name: fullName,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    role,
    isVerified,
    initials,
  };
}

export function mapMembershipRecord(row: any): CommunityMembershipRecord {
  return {
    id: row.id,
    communityId: row.communityId,
    userId: row.userId,
    role: row.role as CommunityMemberRole,
    status: row.status as CommunityMemberStatus,
    requestNote: row.requestNote ?? null,
    moderationReason: row.moderationReason ?? null,
    isDmBlocked: Boolean(row.isDmBlocked),
    requestedAt: new Date(row.requestedAt).toISOString(),
    joinedAt: row.joinedAt ? new Date(row.joinedAt).toISOString() : null,
    approvedAt: row.approvedAt ? new Date(row.approvedAt).toISOString() : null,
    leftAt: row.leftAt ? new Date(row.leftAt).toISOString() : null,
    bannedAt: row.bannedAt ? new Date(row.bannedAt).toISOString() : null,
  };
}

export function mapCommunityItem(
  row: any,
  viewerMembership?: { status: CommunityMemberStatus; role: CommunityMemberRole } | null,
  coverUrl: string | null = null,
): CommunityItem {
  const ownerName = row.createdBy
    ? [row.createdBy.firstName, row.createdBy.lastName].filter(Boolean).join(' ') || null
    : null;
  const viewerRole = viewerMembership?.role ?? null;

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    rules: row.rules ?? null,
    communityType: row.communityType,
    category: row.category ?? null,
    city: row.city,
    state: row.state ?? null,
    country: row.country,
    visibility: row.visibility,
    joinPolicy: row.joinPolicy,
    status: row.status,
    isDiscoverable: row.isDiscoverable,
    isOfficial: row.isOfficial,
    coverMediaId: row.coverMediaId ?? null,
    coverUrl,
    membersCount: row.membersCount ?? 0,
    postsCount: row.postsCount ?? 0,
    viewerMembershipStatus: viewerMembership?.status ?? 'NONE',
    viewerRole,
    memberRole: viewerRole,
    ownerName,
    isJoined: viewerMembership?.status === 'ACTIVE',
    publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : null,
    archivedAt: row.archivedAt ? new Date(row.archivedAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export function mapCommunityMemberItem(row: any): CommunityMemberItem {
  return {
    membershipId: row.id,
    userId: row.userId,
    user: projectCommunityAuthor(row.user),
    role: row.role,
    status: row.status,
    requestNote: row.requestNote ?? null,
    moderationReason: row.moderationReason ?? null,
    isDmBlocked: Boolean(row.isDmBlocked),
    joinedAt: row.joinedAt ? new Date(row.joinedAt).toISOString() : null,
    requestedAt: new Date(row.requestedAt).toISOString(),
  };
}

export function mapCommunityPostItem(
  p: any,
  mediaUrl: string | null = null,
  mediaThumbnailUrl: string | null = null,
): CommunityPostItem {
  const communitySlug = p.community?.slug ?? null;
  return {
    id: p.id,
    communityId: p.communityId ?? null,
    communitySlug,
    authorId: p.authorId,
    author: projectCommunityAuthor(p.author),
    type: p.type,
    title: p.title,
    body: p.body,
    city: p.city,
    tags: p.tags ?? [],
    isPinned: Boolean(p.isPinned),
    status: p.status,
    shareUrl: CommunityAccessPolicy.buildShareUrl({
      communitySlug,
      city: p.city,
      postId: p.id,
    }),
    linkedAssignmentId: p.linkedAssignmentId ?? null,
    linkedAssignment: p.linkedAssignment ?? null,
    linkedEventId: p.linkedEventId ?? null,
    linkedEvent: p.linkedEvent
      ? {
          id: p.linkedEvent.id,
          title: p.linkedEvent.title,
          venue: p.linkedEvent.venue,
          eventDate: new Date(p.linkedEvent.eventDate).toISOString(),
          rsvpCount: p.linkedEvent.rsvpCount,
        }
      : null,
    mediaAssetId: p.mediaAssetId ?? null,
    mediaUrl,
    mediaThumbnailUrl,
    applaudsCount: p.applaudsCount ?? 0,
    hasApplauded: Array.isArray(p.applauds) ? p.applauds.length > 0 : false,
    commentsCount: p.commentsCount ?? 0,
    editedAt: p.editedAt ? new Date(p.editedAt).toISOString() : null,
    createdAt: new Date(p.createdAt).toISOString(),
    updatedAt: new Date(p.updatedAt).toISOString(),
  };
}

export function mapCommunityCommentItem(
  c: any,
  repliesCount = 0,
  includeModeratorContent = false,
): CommunityCommentItem {
  let renderedContent = c.content;
  if (!includeModeratorContent) {
    if (c.status === 'DELETED' || c.deletedAt) {
      renderedContent = '[Comment deleted]';
    } else if (c.status === 'HIDDEN') {
      renderedContent = '[Comment removed by moderator]';
    }
  }

  return {
    id: c.id,
    postId: c.postId,
    parentCommentId: c.parentCommentId ?? null,
    authorId: c.authorId,
    author: projectCommunityAuthor(c.author),
    content: renderedContent,
    status: c.status ?? 'ACTIVE',
    applaudsCount: c.applaudsCount ?? 0,
    hasApplauded: Array.isArray(c.reactions) ? c.reactions.length > 0 : false,
    repliesCount,
    editedAt: c.editedAt ? new Date(c.editedAt).toISOString() : null,
    createdAt: new Date(c.createdAt).toISOString(),
  };
}

export function mapCommunityEventItem(e: any): CommunityEventItem {
  return {
    id: e.id,
    communityId: e.communityId ?? null,
    organizerId: e.organizerId,
    organizer: projectCommunityAuthor(e.organizer),
    title: e.title,
    description: e.description,
    city: e.city,
    venue: e.venue,
    timezone: e.timezone || 'Asia/Kolkata',
    eventDate: new Date(e.eventDate).toISOString(),
    endDate: e.endDate ? new Date(e.endDate).toISOString() : null,
    isOfficial: Boolean(e.isOfficial),
    capacity: e.capacity ?? null,
    rsvpCount: e.rsvpCount ?? 0,
    isRsvpd: Array.isArray(e.rsvps) ? e.rsvps.length > 0 : false,
    status: e.status,
    cancellationReason: e.cancellationReason ?? null,
    cancelledAt: e.cancelledAt ? new Date(e.cancelledAt).toISOString() : null,
    createdAt: new Date(e.createdAt).toISOString(),
  };
}
