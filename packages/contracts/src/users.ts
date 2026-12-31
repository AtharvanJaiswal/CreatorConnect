import { Type, type Static } from '@sinclair/typebox';
import { UuidSchema, HttpUrlSchema } from '@creatorconnect/validation';
import { UserStatusSchema } from './auth.js';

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
export const FollowActionResponseSchema = Type.Object({
  following: Type.Boolean(),
  followerId: UuidSchema,
  followingId: UuidSchema,
  created: Type.Optional(Type.Boolean()),
  followersCount: Type.Integer({ minimum: 0 }),
  followingCount: Type.Integer({ minimum: 0 }),
});
export type FollowActionResponse = Static<typeof FollowActionResponseSchema>;

export const FollowStatusResponseSchema = Type.Object({
  targetUserId: UuidSchema,
  following: Type.Boolean(),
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
