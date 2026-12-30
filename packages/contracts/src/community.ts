import { Type, type Static } from '@sinclair/typebox';
import { UuidSchema, IsoDateTimeSchema } from '@creatorconnect/validation';
import { TIMESTAMP_UUID_CURSOR_MAX_LENGTH } from './cursor.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ==============================================================================
// Enums & Literals
// ==============================================================================

export const CommunityVisibilitySchema = Type.Union([
  Type.Literal('PUBLIC'),
  Type.Literal('PRIVATE'),
]);
export type CommunityVisibility = Static<typeof CommunityVisibilitySchema>;

export const CommunityJoinPolicySchema = Type.Union([
  Type.Literal('OPEN'),
  Type.Literal('APPROVAL_REQUIRED'),
]);
export type CommunityJoinPolicy = Static<typeof CommunityJoinPolicySchema>;

export const CommunityStatusSchema = Type.Union([
  Type.Literal('DRAFT'),
  Type.Literal('ACTIVE'),
  Type.Literal('ARCHIVED'),
]);
export type CommunityStatus = Static<typeof CommunityStatusSchema>;

export const CommunityTypeSchema = Type.Union([
  Type.Literal('CITY'),
  Type.Literal('INTEREST'),
  Type.Literal('HYBRID'),
  Type.Literal('NATIONAL'),
]);
export type CommunityType = Static<typeof CommunityTypeSchema>;

export const CommunityMemberRoleSchema = Type.Union([
  Type.Literal('MEMBER'),
  Type.Literal('MODERATOR'),
  Type.Literal('COMMUNITY_ADMIN'),
]);
export type CommunityMemberRole = Static<typeof CommunityMemberRoleSchema>;

export const CommunityMemberStatusSchema = Type.Union([
  Type.Literal('PENDING'),
  Type.Literal('ACTIVE'),
  Type.Literal('REJECTED'),
  Type.Literal('LEFT'),
  Type.Literal('BANNED'),
]);
export type CommunityMemberStatus = Static<typeof CommunityMemberStatusSchema>;

export const CommunityPostTypeSchema = Type.Union([
  Type.Literal('ANNOUNCEMENT'),
  Type.Literal('OPPORTUNITY'),
  Type.Literal('DISCUSSION'),
  Type.Literal('EVENT'),
  Type.Literal('QUESTION'),
]);
export type CommunityPostType = Static<typeof CommunityPostTypeSchema>;

export const CommunityPostStatusSchema = Type.Union([
  Type.Literal('ACTIVE'),
  Type.Literal('HIDDEN'),
  Type.Literal('DELETED'),
]);
export type CommunityPostStatus = Static<typeof CommunityPostStatusSchema>;

export const CommunityCommentStatusSchema = Type.Union([
  Type.Literal('ACTIVE'),
  Type.Literal('HIDDEN'),
  Type.Literal('DELETED'),
]);
export type CommunityCommentStatus = Static<typeof CommunityCommentStatusSchema>;

export const CommunityEventStatusSchema = Type.Union([
  Type.Literal('UPCOMING'),
  Type.Literal('ONGOING'),
  Type.Literal('COMPLETED'),
  Type.Literal('CANCELLED'),
]);
export type CommunityEventStatus = Static<typeof CommunityEventStatusSchema>;

export const EventRsvpStatusSchema = Type.Union([
  Type.Literal('CONFIRMED'),
  Type.Literal('CANCELLED'),
]);
export type EventRsvpStatus = Static<typeof EventRsvpStatusSchema>;

// ==============================================================================
// Keyset Cursor Encoding / Decoding
// ==============================================================================

export interface DecodedCommunityFeedCursor {
  isPinned: boolean;
  createdAt: Date;
  id: string;
}

export interface DecodedCommunityEventCursor {
  eventDate: Date;
  id: string;
}

function isSafeBase64Chars(cursor: string): boolean {
  if (!cursor || typeof cursor !== 'string' || cursor.length > TIMESTAMP_UUID_CURSOR_MAX_LENGTH) {
    return false;
  }
  for (let i = 0; i < cursor.length; i++) {
    const code = cursor.charCodeAt(i);
    const valid =
      (code >= 65 && code <= 90) ||
      (code >= 97 && code <= 122) ||
      (code >= 48 && code <= 57) ||
      code === 45 ||
      code === 95 ||
      code === 43 ||
      code === 47 ||
      code === 61;
    if (!valid) return false;
  }
  return true;
}

function parseBase64Json(cursor: string): Record<string, unknown> | null {
  if (!isSafeBase64Chars(cursor)) return null;
  try {
    const jsonStr =
      cursor.includes('+') || cursor.includes('/') || cursor.includes('=')
        ? Buffer.from(cursor, 'base64').toString('utf-8')
        : Buffer.from(cursor, 'base64url').toString('utf-8');
    const parsed: unknown = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function encodeCommunityFeedCursor(params: {
  isPinned: boolean;
  createdAt: Date | string;
  id: string;
}): string {
  const dateObj =
    typeof params.createdAt === 'string' ? new Date(params.createdAt) : params.createdAt;
  if (
    !(dateObj instanceof Date) ||
    Number.isNaN(dateObj.getTime()) ||
    !UUID_REGEX.test(params.id)
  ) {
    throw new Error('Invalid community feed cursor parameters.');
  }
  return Buffer.from(
    JSON.stringify({
      p: params.isPinned ? 1 : 0,
      c: dateObj.toISOString(),
      i: params.id,
    }),
    'utf-8',
  ).toString('base64url');
}

export function decodeCommunityFeedCursor(cursor: string): DecodedCommunityFeedCursor | null {
  const parsed = parseBase64Json(cursor);
  if (!parsed) return null;
  if (
    (parsed.p !== 0 && parsed.p !== 1) ||
    typeof parsed.c !== 'string' ||
    typeof parsed.i !== 'string'
  ) {
    return null;
  }
  const dateObj = new Date(parsed.c);
  if (Number.isNaN(dateObj.getTime()) || !UUID_REGEX.test(parsed.i)) {
    return null;
  }
  return {
    isPinned: parsed.p === 1,
    createdAt: dateObj,
    id: parsed.i,
  };
}

export function encodeCommunityEventCursor(params: {
  eventDate: Date | string;
  id: string;
}): string {
  const dateObj =
    typeof params.eventDate === 'string' ? new Date(params.eventDate) : params.eventDate;
  if (
    !(dateObj instanceof Date) ||
    Number.isNaN(dateObj.getTime()) ||
    !UUID_REGEX.test(params.id)
  ) {
    throw new Error('Invalid community event cursor parameters.');
  }
  return Buffer.from(
    JSON.stringify({
      e: dateObj.toISOString(),
      i: params.id,
    }),
    'utf-8',
  ).toString('base64url');
}

export function decodeCommunityEventCursor(cursor: string): DecodedCommunityEventCursor | null {
  const parsed = parseBase64Json(cursor);
  if (!parsed || typeof parsed.e !== 'string' || typeof parsed.i !== 'string') {
    return null;
  }
  const dateObj = new Date(parsed.e);
  if (Number.isNaN(dateObj.getTime()) || !UUID_REGEX.test(parsed.i)) {
    return null;
  }
  return {
    eventDate: dateObj,
    id: parsed.i,
  };
}

// ==============================================================================
// Author Summary
// ==============================================================================

export const CommunityAuthorSummarySchema = Type.Object({
  id: UuidSchema,
  name: Type.String(),
  firstName: Type.Union([Type.String(), Type.Null()]),
  lastName: Type.Union([Type.String(), Type.Null()]),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  role: Type.Union([Type.String(), Type.Null()]),
  isVerified: Type.Boolean(),
  initials: Type.String(),
});
export type CommunityAuthorSummary = Static<typeof CommunityAuthorSummarySchema>;

// ==============================================================================
// Managed Community & Membership DTOs
// ==============================================================================

export const CommunityMembershipRecordSchema = Type.Object({
  id: UuidSchema,
  communityId: UuidSchema,
  userId: UuidSchema,
  role: CommunityMemberRoleSchema,
  status: CommunityMemberStatusSchema,
  requestNote: Type.Union([Type.String(), Type.Null()]),
  moderationReason: Type.Union([Type.String(), Type.Null()]),
  isDmBlocked: Type.Optional(Type.Boolean()),
  requestedAt: IsoDateTimeSchema,
  joinedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  approvedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  leftAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  bannedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
});
export type CommunityMembershipRecord = Static<typeof CommunityMembershipRecordSchema>;

export const CommunityItemSchema = Type.Object({
  id: UuidSchema,
  slug: Type.String(),
  name: Type.String(),
  description: Type.String(),
  rules: Type.Union([Type.String(), Type.Null()]),
  communityType: CommunityTypeSchema,
  category: Type.Union([Type.String(), Type.Null()]),
  city: Type.String(),
  state: Type.Union([Type.String(), Type.Null()]),
  country: Type.String(),
  visibility: CommunityVisibilitySchema,
  joinPolicy: CommunityJoinPolicySchema,
  status: CommunityStatusSchema,
  isDiscoverable: Type.Boolean(),
  isOfficial: Type.Boolean(),
  coverMediaId: Type.Union([UuidSchema, Type.Null()]),
  coverUrl: Type.Union([Type.String(), Type.Null()]),
  membersCount: Type.Integer(),
  postsCount: Type.Integer(),
  viewerMembershipStatus: Type.Union([CommunityMemberStatusSchema, Type.Literal('NONE')]),
  viewerRole: Type.Union([CommunityMemberRoleSchema, Type.Null()]),
  memberRole: Type.Optional(Type.Union([CommunityMemberRoleSchema, Type.Null()])),
  ownerName: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  isJoined: Type.Optional(Type.Boolean()),
  publishedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  archivedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CommunityItem = Static<typeof CommunityItemSchema>;

export const CommunityListQuerySchema = Type.Object({
  city: Type.Optional(Type.String({ minLength: 1, maxLength: 80 })),
  category: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
  communityType: Type.Optional(CommunityTypeSchema),
  search: Type.Optional(Type.String({ minLength: 1, maxLength: 100 })),
  joinedOnly: Type.Optional(Type.Boolean()),
  cursor: Type.Optional(Type.String({ minLength: 1, maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  includeTotal: Type.Optional(Type.Boolean()),
});
export type CommunityListQuery = Static<typeof CommunityListQuerySchema>;

export const CommunityListResponseSchema = Type.Object({
  items: Type.Array(CommunityItemSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  total: Type.Union([Type.Integer(), Type.Null()]),
});
export type CommunityListResponse = Static<typeof CommunityListResponseSchema>;

export const JoinCommunityInputSchema = Type.Object({
  note: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
});
export type JoinCommunityInput = Static<typeof JoinCommunityInputSchema>;

export const JoinCommunityResponseSchema = Type.Object({
  communityId: UuidSchema,
  membership: CommunityMembershipRecordSchema,
  membersCount: Type.Integer(),
});
export type JoinCommunityResponse = Static<typeof JoinCommunityResponseSchema>;

export const LeaveCommunityResponseSchema = Type.Object({
  communityId: UuidSchema,
  membership: CommunityMembershipRecordSchema,
  membersCount: Type.Integer(),
});
export type LeaveCommunityResponse = Static<typeof LeaveCommunityResponseSchema>;

export const ViewerMembershipResponseSchema = Type.Object({
  communityId: UuidSchema,
  status: Type.Union([CommunityMemberStatusSchema, Type.Literal('NONE')]),
  membership: Type.Union([CommunityMembershipRecordSchema, Type.Null()]),
});
export type ViewerMembershipResponse = Static<typeof ViewerMembershipResponseSchema>;

export const CommunityMemberItemSchema = Type.Object({
  membershipId: UuidSchema,
  userId: UuidSchema,
  user: CommunityAuthorSummarySchema,
  role: CommunityMemberRoleSchema,
  status: CommunityMemberStatusSchema,
  requestNote: Type.Union([Type.String(), Type.Null()]),
  moderationReason: Type.Union([Type.String(), Type.Null()]),
  isDmBlocked: Type.Optional(Type.Boolean()),
  joinedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  requestedAt: IsoDateTimeSchema,
});
export type CommunityMemberItem = Static<typeof CommunityMemberItemSchema>;

export const CommunityMemberListQuerySchema = Type.Object({
  role: Type.Optional(CommunityMemberRoleSchema),
  status: Type.Optional(CommunityMemberStatusSchema),
  cursor: Type.Optional(Type.String({ minLength: 1, maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  includeTotal: Type.Optional(Type.Boolean()),
});
export type CommunityMemberListQuery = Static<typeof CommunityMemberListQuerySchema>;

export const CommunityMemberListResponseSchema = Type.Object({
  items: Type.Array(CommunityMemberItemSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  total: Type.Union([Type.Integer(), Type.Null()]),
});
export type CommunityMemberListResponse = Static<typeof CommunityMemberListResponseSchema>;

// ==============================================================================
// Admin Community Governance DTOs
// ==============================================================================

export const CreateCommunityInputSchema = Type.Object({
  name: Type.String({ minLength: 3, maxLength: 120 }),
  slug: Type.Optional(
    Type.String({ minLength: 3, maxLength: 120, pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' }),
  ),
  description: Type.String({ minLength: 10, maxLength: 5000 }),
  rules: Type.Optional(Type.Union([Type.String({ maxLength: 5000 }), Type.Null()])),
  communityType: Type.Optional(CommunityTypeSchema),
  category: Type.Optional(Type.Union([Type.String({ minLength: 2, maxLength: 64 }), Type.Null()])),
  city: Type.String({ minLength: 2, maxLength: 80 }),
  state: Type.Optional(Type.Union([Type.String({ minLength: 2, maxLength: 80 }), Type.Null()])),
  country: Type.Optional(Type.String({ minLength: 2, maxLength: 2 })),
  visibility: Type.Optional(CommunityVisibilitySchema),
  joinPolicy: Type.Optional(CommunityJoinPolicySchema),
  status: Type.Optional(CommunityStatusSchema),
  isDiscoverable: Type.Optional(Type.Boolean()),
  coverMediaId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
});
export type CreateCommunityInput = Static<typeof CreateCommunityInputSchema>;

export const UpdateCommunityInputSchema = Type.Object({
  name: Type.Optional(Type.String({ minLength: 3, maxLength: 120 })),
  description: Type.Optional(Type.String({ minLength: 10, maxLength: 5000 })),
  rules: Type.Optional(Type.Union([Type.String({ maxLength: 5000 }), Type.Null()])),
  communityType: Type.Optional(CommunityTypeSchema),
  category: Type.Optional(Type.Union([Type.String({ minLength: 2, maxLength: 64 }), Type.Null()])),
  city: Type.Optional(Type.String({ minLength: 2, maxLength: 80 })),
  state: Type.Optional(Type.Union([Type.String({ minLength: 2, maxLength: 80 }), Type.Null()])),
  visibility: Type.Optional(CommunityVisibilitySchema),
  joinPolicy: Type.Optional(CommunityJoinPolicySchema),
  status: Type.Optional(CommunityStatusSchema),
  isDiscoverable: Type.Optional(Type.Boolean()),
  coverMediaId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
});
export type UpdateCommunityInput = Static<typeof UpdateCommunityInputSchema>;

export const AdminCommunityListQuerySchema = Type.Object({
  status: Type.Optional(CommunityStatusSchema),
  visibility: Type.Optional(CommunityVisibilitySchema),
  city: Type.Optional(Type.String({ minLength: 1, maxLength: 80 })),
  search: Type.Optional(Type.String({ minLength: 1, maxLength: 100 })),
  cursor: Type.Optional(Type.String({ minLength: 1, maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50 })),
  includeTotal: Type.Optional(Type.Boolean()),
});
export type AdminCommunityListQuery = Static<typeof AdminCommunityListQuerySchema>;

export const ModerateMembershipDecisionInputSchema = Type.Object({
  action: Type.Union([
    Type.Literal('APPROVE'),
    Type.Literal('REJECT'),
    Type.Literal('BAN'),
    Type.Literal('UNBAN'),
    Type.Literal('SET_ROLE'),
  ]),
  role: Type.Optional(CommunityMemberRoleSchema),
  reason: Type.Optional(Type.String({ minLength: 3, maxLength: 500 })),
});
export type ModerateMembershipDecisionInput = Static<typeof ModerateMembershipDecisionInputSchema>;

export const PinCommunityPostInputSchema = Type.Object({
  isPinned: Type.Boolean(),
  reason: Type.String({ minLength: 3, maxLength: 500 }),
});
export type PinCommunityPostInput = Static<typeof PinCommunityPostInputSchema>;

// ==============================================================================
// Posts
// ==============================================================================

export const CreateCommunityPostInputSchema = Type.Object({
  title: Type.String({ minLength: 3, maxLength: 200 }),
  body: Type.String({ minLength: 10, maxLength: 10000 }),
  type: Type.Optional(CommunityPostTypeSchema),
  communityId: Type.Optional(UuidSchema),
  city: Type.Optional(Type.String({ minLength: 2, maxLength: 80 })),
  tags: Type.Optional(Type.Array(Type.String({ minLength: 1, maxLength: 30 }), { maxItems: 10 })),
  linkedAssignmentId: Type.Optional(UuidSchema),
  linkedEventId: Type.Optional(UuidSchema),
  mediaAssetId: Type.Optional(UuidSchema),
});
export type CreateCommunityPostInput = Static<typeof CreateCommunityPostInputSchema>;

export const UpdateCommunityPostInputSchema = Type.Object({
  title: Type.Optional(Type.String({ minLength: 3, maxLength: 200 })),
  body: Type.Optional(Type.String({ minLength: 10, maxLength: 10000 })),
  tags: Type.Optional(Type.Array(Type.String({ minLength: 1, maxLength: 30 }), { maxItems: 10 })),
});
export type UpdateCommunityPostInput = Static<typeof UpdateCommunityPostInputSchema>;

export const CommunityPostItemSchema = Type.Object({
  id: UuidSchema,
  communityId: Type.Union([UuidSchema, Type.Null()]),
  communitySlug: Type.Union([Type.String(), Type.Null()]),
  authorId: UuidSchema,
  author: CommunityAuthorSummarySchema,
  type: CommunityPostTypeSchema,
  title: Type.String(),
  body: Type.String(),
  city: Type.String(),
  tags: Type.Array(Type.String()),
  isPinned: Type.Boolean(),
  status: CommunityPostStatusSchema,
  shareUrl: Type.String(),
  linkedAssignmentId: Type.Union([UuidSchema, Type.Null()]),
  linkedAssignment: Type.Union([
    Type.Object({
      id: UuidSchema,
      title: Type.String(),
      budgetMin: Type.Integer(),
      budgetMax: Type.Integer(),
      currency: Type.String(),
    }),
    Type.Null(),
  ]),
  linkedEventId: Type.Union([UuidSchema, Type.Null()]),
  linkedEvent: Type.Union([
    Type.Object({
      id: UuidSchema,
      title: Type.String(),
      venue: Type.String(),
      eventDate: IsoDateTimeSchema,
      rsvpCount: Type.Integer(),
    }),
    Type.Null(),
  ]),
  mediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  mediaUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  mediaThumbnailUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  applaudsCount: Type.Integer(),
  hasApplauded: Type.Boolean(),
  commentsCount: Type.Integer(),
  editedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CommunityPostItem = Static<typeof CommunityPostItemSchema>;

export const InitiateCommunityMediaUploadInputSchema = Type.Object({
  originalName: Type.String({ minLength: 1, maxLength: 255 }),
  mimeType: Type.Union([
    Type.Literal('image/jpeg'),
    Type.Literal('image/png'),
    Type.Literal('image/webp'),
  ]),
  byteSize: Type.Integer({ minimum: 1, maximum: 10 * 1024 * 1024 }),
  checksumSha256: Type.Optional(
    Type.String({
      minLength: 64,
      maxLength: 64,
      pattern: '^[a-fA-F0-9]{64}$',
    }),
  ),
});
export type InitiateCommunityMediaUploadInput = Static<
  typeof InitiateCommunityMediaUploadInputSchema
>;

export const CommunityPostListResponseSchema = Type.Object({
  items: Type.Array(CommunityPostItemSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  total: Type.Union([Type.Integer(), Type.Null()]),
});
export type CommunityPostListResponse = Static<typeof CommunityPostListResponseSchema>;

// ==============================================================================
// Comments & Threaded Replies
// ==============================================================================

export const CreateCommunityCommentInputSchema = Type.Object({
  content: Type.String({ minLength: 1, maxLength: 2000 }),
  parentCommentId: Type.Optional(UuidSchema),
});
export type CreateCommunityCommentInput = Static<typeof CreateCommunityCommentInputSchema>;

export const UpdateCommunityCommentInputSchema = Type.Object({
  content: Type.String({ minLength: 1, maxLength: 2000 }),
});
export type UpdateCommunityCommentInput = Static<typeof UpdateCommunityCommentInputSchema>;

export const CommunityCommentItemSchema = Type.Object({
  id: UuidSchema,
  postId: UuidSchema,
  parentCommentId: Type.Union([UuidSchema, Type.Null()]),
  authorId: UuidSchema,
  author: CommunityAuthorSummarySchema,
  content: Type.String(),
  status: CommunityCommentStatusSchema,
  applaudsCount: Type.Integer(),
  hasApplauded: Type.Boolean(),
  repliesCount: Type.Integer(),
  editedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
});
export type CommunityCommentItem = Static<typeof CommunityCommentItemSchema>;

export const CommunityCommentListResponseSchema = Type.Object({
  items: Type.Array(CommunityCommentItemSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  total: Type.Union([Type.Integer(), Type.Null()]),
});
export type CommunityCommentListResponse = Static<typeof CommunityCommentListResponseSchema>;

export const CommentApplaudResponseSchema = Type.Object({
  commentId: UuidSchema,
  applauded: Type.Boolean(),
  applaudsCount: Type.Integer(),
});
export type CommentApplaudResponse = Static<typeof CommentApplaudResponseSchema>;

// ==============================================================================
// Events & RSVPs
// ==============================================================================

export const CreateCommunityEventInputSchema = Type.Object({
  communityId: Type.Optional(UuidSchema),
  title: Type.String({ minLength: 3, maxLength: 200 }),
  description: Type.String({ minLength: 10, maxLength: 10000 }),
  city: Type.Optional(Type.String({ minLength: 2, maxLength: 80 })),
  venue: Type.String({ minLength: 3, maxLength: 255 }),
  timezone: Type.Optional(Type.String({ minLength: 2, maxLength: 64 })),
  eventDate: IsoDateTimeSchema,
  endDate: Type.Optional(IsoDateTimeSchema),
  capacity: Type.Optional(Type.Integer({ minimum: 1, maximum: 10000 })),
  isOfficial: Type.Optional(Type.Boolean()),
});
export type CreateCommunityEventInput = Static<typeof CreateCommunityEventInputSchema>;

export const UpdateCommunityEventInputSchema = Type.Object({
  title: Type.Optional(Type.String({ minLength: 3, maxLength: 200 })),
  description: Type.Optional(Type.String({ minLength: 10, maxLength: 10000 })),
  venue: Type.Optional(Type.String({ minLength: 3, maxLength: 255 })),
  timezone: Type.Optional(Type.String({ minLength: 2, maxLength: 64 })),
  eventDate: Type.Optional(IsoDateTimeSchema),
  endDate: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
  capacity: Type.Optional(Type.Union([Type.Integer({ minimum: 1, maximum: 10000 }), Type.Null()])),
});
export type UpdateCommunityEventInput = Static<typeof UpdateCommunityEventInputSchema>;

export const CancelCommunityEventInputSchema = Type.Object({
  reason: Type.String({ minLength: 3, maxLength: 500 }),
});
export type CancelCommunityEventInput = Static<typeof CancelCommunityEventInputSchema>;

export const CommunityEventItemSchema = Type.Object({
  id: UuidSchema,
  communityId: Type.Union([UuidSchema, Type.Null()]),
  organizerId: UuidSchema,
  organizer: CommunityAuthorSummarySchema,
  title: Type.String(),
  description: Type.String(),
  city: Type.String(),
  venue: Type.String(),
  timezone: Type.String(),
  eventDate: IsoDateTimeSchema,
  endDate: Type.Union([IsoDateTimeSchema, Type.Null()]),
  isOfficial: Type.Boolean(),
  capacity: Type.Union([Type.Integer(), Type.Null()]),
  rsvpCount: Type.Integer(),
  isRsvpd: Type.Boolean(),
  status: CommunityEventStatusSchema,
  cancellationReason: Type.Union([Type.String(), Type.Null()]),
  cancelledAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
});
export type CommunityEventItem = Static<typeof CommunityEventItemSchema>;

export const CommunityEventListResponseSchema = Type.Object({
  items: Type.Array(CommunityEventItemSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  total: Type.Union([Type.Integer(), Type.Null()]),
});
export type CommunityEventListResponse = Static<typeof CommunityEventListResponseSchema>;

export const RsvpEventInputSchema = Type.Object({
  status: Type.Optional(EventRsvpStatusSchema),
});
export type RsvpEventInput = Static<typeof RsvpEventInputSchema>;

export const EventRsvpResponseSchema = Type.Object({
  eventId: UuidSchema,
  userId: UuidSchema,
  status: EventRsvpStatusSchema,
  rsvpCount: Type.Integer(),
});
export type EventRsvpResponse = Static<typeof EventRsvpResponseSchema>;

// ==============================================================================
// Hub Follows (Preserved City Topic Subscriptions)
// ==============================================================================

export const FollowHubInputSchema = Type.Object({
  city: Type.String({ minLength: 2, maxLength: 50 }),
});
export type FollowHubInput = Static<typeof FollowHubInputSchema>;

export const HubFollowResponseSchema = Type.Object({
  city: Type.String(),
  isFollowing: Type.Boolean(),
  totalFollowers: Type.Integer(),
});
export type HubFollowResponse = Static<typeof HubFollowResponseSchema>;

export const UserFollowedHubsResponseSchema = Type.Object({
  cities: Type.Array(Type.String()),
});
export type UserFollowedHubsResponse = Static<typeof UserFollowedHubsResponseSchema>;

// ==============================================================================
// Moderation
// ==============================================================================

export const ModerateCommunityPostInputSchema = Type.Object({
  action: Type.Union([Type.Literal('HIDE'), Type.Literal('UNHIDE'), Type.Literal('DELETE')]),
  reason: Type.String({ minLength: 3, maxLength: 500 }),
});
export type ModerateCommunityPostInput = Static<typeof ModerateCommunityPostInputSchema>;

// ==============================================================================
// Outbox Event Payloads (Module J)
// ==============================================================================

export const CommunityMembershipRequestedV1PayloadSchema = Type.Object({
  membershipId: UuidSchema,
  communityId: UuidSchema,
  communityName: Type.String(),
  requesterId: UuidSchema,
  createdAt: IsoDateTimeSchema,
});
export type CommunityMembershipRequestedV1Payload = Static<
  typeof CommunityMembershipRequestedV1PayloadSchema
>;

export const CommunityMembershipApprovedV1PayloadSchema = Type.Object({
  membershipId: UuidSchema,
  communityId: UuidSchema,
  communityName: Type.String(),
  communitySlug: Type.String(),
  userId: UuidSchema,
  decidedById: UuidSchema,
  createdAt: IsoDateTimeSchema,
});
export type CommunityMembershipApprovedV1Payload = Static<
  typeof CommunityMembershipApprovedV1PayloadSchema
>;

export const CommunityPostCreatedV1PayloadSchema = Type.Object({
  postId: UuidSchema,
  communityId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  visibility: Type.Optional(CommunityVisibilitySchema),
  authorId: UuidSchema,
  title: Type.String(),
  type: CommunityPostTypeSchema,
  city: Type.String(),
  createdAt: IsoDateTimeSchema,
});
export type CommunityPostCreatedV1Payload = Static<typeof CommunityPostCreatedV1PayloadSchema>;

export const CommunityCommentCreatedV1PayloadSchema = Type.Object({
  commentId: UuidSchema,
  postId: UuidSchema,
  communityId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  parentCommentId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  authorId: UuidSchema,
  createdAt: IsoDateTimeSchema,
});
export type CommunityCommentCreatedV1Payload = Static<
  typeof CommunityCommentCreatedV1PayloadSchema
>;

export const CommunityEventRsvpChangedV1PayloadSchema = Type.Object({
  eventId: UuidSchema,
  communityId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  userId: UuidSchema,
  status: EventRsvpStatusSchema,
  rsvpCount: Type.Integer(),
});
export type CommunityEventRsvpChangedV1Payload = Static<
  typeof CommunityEventRsvpChangedV1PayloadSchema
>;

export const CommunityPostModeratedV1PayloadSchema = Type.Object({
  postId: UuidSchema,
  communityId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  moderatorId: UuidSchema,
  action: Type.Union([Type.Literal('HIDE'), Type.Literal('UNHIDE'), Type.Literal('DELETE')]),
  reason: Type.String(),
  status: CommunityPostStatusSchema,
});
export type CommunityPostModeratedV1Payload = Static<typeof CommunityPostModeratedV1PayloadSchema>;
