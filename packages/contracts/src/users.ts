import { Type, type Static } from '@sinclair/typebox';
import { UuidSchema, HttpUrlSchema } from '@creatorconnect/validation';
import { UserStatusSchema } from './auth.js';
import { RelationshipStateSchema } from './discovery.js';

/**
 * Profile update request schema for PATCH /api/v1/users/me
 */
export const UpdateProfileRequestSchema = Type.Object({
  firstName: Type.Optional(Type.String({ minLength: 1, maxLength: 100 })),
  lastName: Type.Optional(Type.String({ minLength: 1, maxLength: 100 })),
  avatarUrl: Type.Optional(HttpUrlSchema),
  avatarMediaId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  bannerMediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
});
export type UpdateProfileRequest = Static<typeof UpdateProfileRequestSchema>;

/**
 * Admin status mutation request for PATCH /api/v1/admin/users/:id/status
 */
export const UpdateUserStatusRequestSchema = Type.Object({
  status: UserStatusSchema,
});
export type UpdateUserStatusRequest = Static<typeof UpdateUserStatusRequestSchema>;

/**
 * Follow / Unfollow / Status / List Contracts
 */
export const FollowStatusValueSchema = Type.Union([
  Type.Literal('PENDING'),
  Type.Literal('ACCEPTED'),
]);
export type FollowStatusValue = Static<typeof FollowStatusValueSchema>;

export const FollowMutationBodySchema = Type.Optional(
  Type.Object({
    mode: Type.Optional(Type.Union([Type.Literal('follow'), Type.Literal('request')])),
  }),
);
export type FollowMutationBody = Static<typeof FollowMutationBodySchema>;

export const FollowActionResponseSchema = Type.Object({
  following: Type.Boolean(),
  followerId: UuidSchema,
  followingId: UuidSchema,
  created: Type.Optional(Type.Boolean()),
  status: Type.Optional(FollowStatusValueSchema),
  relationshipState: Type.Optional(RelationshipStateSchema),
  followersCount: Type.Integer({ minimum: 0 }),
  followingCount: Type.Integer({ minimum: 0 }),
});
export type FollowActionResponse = Static<typeof FollowActionResponseSchema>;

export const FollowStatusResponseSchema = Type.Object({
  targetUserId: UuidSchema,
  following: Type.Boolean(),
  relationshipState: Type.Optional(RelationshipStateSchema),
  followersCount: Type.Integer({ minimum: 0 }),
  followingCount: Type.Integer({ minimum: 0 }),
});
export type FollowStatusResponse = Static<typeof FollowStatusResponseSchema>;

export const FollowListQuerySchema = Type.Object({
  cursor: Type.Optional(Type.String({ maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
});
export type FollowListQuery = Static<typeof FollowListQuerySchema>;

export const FollowUserSummarySchema = Type.Object({
  userId: UuidSchema,
  name: Type.String(),
  handle: Type.String(),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  role: Type.String(),
  isVerified: Type.Boolean(),
  followedAt: Type.String(),
});
export type FollowUserSummary = Static<typeof FollowUserSummarySchema>;

export const FollowListResponseSchema = Type.Object({
  items: Type.Array(FollowUserSummarySchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  totalCount: Type.Integer({ minimum: 0 }),
});
export type FollowListResponse = Static<typeof FollowListResponseSchema>;

export const FollowRequestItemSchema = Type.Object({
  id: UuidSchema,
  requesterId: UuidSchema,
  name: Type.String(),
  handle: Type.String(),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  role: Type.String(),
  isVerified: Type.Boolean(),
  requestedAt: Type.String(),
});
export type FollowRequestItem = Static<typeof FollowRequestItemSchema>;

export const FollowRequestsResponseSchema = Type.Object({
  items: Type.Array(FollowRequestItemSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  totalCount: Type.Integer({ minimum: 0 }),
});
export type FollowRequestsResponse = Static<typeof FollowRequestsResponseSchema>;

export const FollowDecisionResponseSchema = Type.Object({
  success: Type.Boolean(),
  requesterId: UuidSchema,
  recipientId: UuidSchema,
  status: Type.Union([Type.Literal('ACCEPTED'), Type.Literal('REJECTED')]),
  relationshipState: RelationshipStateSchema,
  followersCount: Type.Integer({ minimum: 0 }),
  followingCount: Type.Integer({ minimum: 0 }),
});
export type FollowDecisionResponse = Static<typeof FollowDecisionResponseSchema>;
