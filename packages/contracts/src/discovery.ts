import { Type, type Static } from '@sinclair/typebox';
import {
  UuidSchema,
  IsoDateTimeSchema,
  CurrencyCodeSchema,
  MinorUnitsSchema,
} from '@creatorconnect/validation';
import { AssignmentResponseSchema } from './assignments.js';
import { ProfileVisibilitySchema, PublicAvatarUrlSchema } from './profiles.js';

export const RelationshipStateSchema = Type.Union([
  Type.Literal('SELF'),
  Type.Literal('NONE'),
  Type.Literal('REQUESTED'),
  Type.Literal('FOLLOWING'),
  Type.Literal('FOLLOWS_YOU'),
]);
export type RelationshipState = Static<typeof RelationshipStateSchema>;

// ==============================================================================
// Assignments Search
// ==============================================================================

export const SearchAssignmentsQuerySchema = Type.Object({
  q: Type.Optional(Type.String({ maxLength: 200 })),
  categoryId: Type.Optional(UuidSchema),
  budgetMin: Type.Optional(Type.Integer({ minimum: 0 })),
  budgetMax: Type.Optional(Type.Integer({ minimum: 0 })),
  isRemote: Type.Optional(Type.Boolean()),
  location: Type.Optional(Type.String({ maxLength: 100 })),
  cursor: Type.Optional(Type.String({ maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
});
export type SearchAssignmentsQuery = Static<typeof SearchAssignmentsQuerySchema>;

export const SearchAssignmentsResponseSchema = Type.Object({
  items: Type.Array(AssignmentResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type SearchAssignmentsResponse = Static<typeof SearchAssignmentsResponseSchema>;

// ==============================================================================
// Creator Match Explanation & Discovered Creator Profile
// ==============================================================================

export const MatchExplanationResponseSchema = Type.Object({
  type: Type.Union([
    Type.Literal('skill'),
    Type.Literal('category'),
    Type.Literal('budget'),
    Type.Literal('rating'),
    Type.Literal('experience'),
    Type.Literal('verification'),
    Type.Literal('availability'),
  ]),
  summary: Type.String(),
  detail: Type.Optional(Type.String()),
  contributionPercent: Type.Optional(Type.Integer()),
});
export type MatchExplanationResponse = Static<typeof MatchExplanationResponseSchema>;

export const DiscoveredCreatorResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  displayName: Type.String(),
  avatarUrl: PublicAvatarUrlSchema,
  tagline: Type.Union([Type.String(), Type.Null()]),
  bio: Type.Union([Type.String(), Type.Null()]),
  locationCountry: Type.Union([Type.String(), Type.Null()]),
  locationCity: Type.Union([Type.String(), Type.Null()]),
  isRemote: Type.Boolean(),
  startingRate: Type.Union([MinorUnitsSchema, Type.Null()]),
  currency: CurrencyCodeSchema,
  visibility: ProfileVisibilitySchema,
  isVerified: Type.Boolean(),
  isAvailable: Type.Boolean(),
  completionScore: Type.Integer({ minimum: 0, maximum: 100 }),
  averageRating: Type.Union([Type.Number(), Type.Null()]),
  eligibleReviewCount: Type.Integer({ minimum: 0 }),
  completedProjectsCount: Type.Integer({ minimum: 0 }),
  categories: Type.Array(
    Type.Object({
      id: UuidSchema,
      slug: Type.String(),
      name: Type.String(),
    }),
  ),
  skills: Type.Array(
    Type.Object({
      id: UuidSchema,
      slug: Type.String(),
      name: Type.String(),
      proficiency: Type.Optional(Type.String()),
    }),
  ),
  matchScore: Type.Number(),
  matchPercentage: Type.Integer({ minimum: 0, maximum: 100 }),
  matchExplanations: Type.Array(MatchExplanationResponseSchema),
  relationshipState: Type.Optional(RelationshipStateSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type DiscoveredCreatorResponse = Static<typeof DiscoveredCreatorResponseSchema>;

// ==============================================================================
// Creators Search & Discovery Query / Response
// ==============================================================================

export const SearchCreatorsQuerySchema = Type.Object({
  q: Type.Optional(Type.String({ maxLength: 200 })),
  categoryId: Type.Optional(UuidSchema),
  skillId: Type.Optional(UuidSchema),
  skillIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 20 })),
  locationCountry: Type.Optional(Type.String({ minLength: 2, maxLength: 2 })),
  locationCity: Type.Optional(Type.String({ maxLength: 100 })),
  isRemote: Type.Optional(Type.Boolean()),
  rateMin: Type.Optional(Type.Integer({ minimum: 0 })),
  rateMax: Type.Optional(Type.Integer({ minimum: 0 })),
  minRating: Type.Optional(Type.Number({ minimum: 1, maximum: 5 })),
  minCompletedProjects: Type.Optional(Type.Integer({ minimum: 0 })),
  isVerified: Type.Optional(Type.Boolean()),
  isAvailable: Type.Optional(Type.Boolean()),
  sortBy: Type.Optional(
    Type.Union([
      Type.Literal('relevance'),
      Type.Literal('rating'),
      Type.Literal('completedProjects'),
      Type.Literal('rateAsc'),
      Type.Literal('rateDesc'),
      Type.Literal('newest'),
    ]),
  ),
  sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
  matchProjectId: Type.Optional(UuidSchema),
  cursor: Type.Optional(Type.String({ maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
});
export type SearchCreatorsQuery = Static<typeof SearchCreatorsQuerySchema>;

export const SearchCreatorsResponseSchema = Type.Object({
  items: Type.Array(DiscoveredCreatorResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  totalMatches: Type.Optional(Type.Integer()),
  matchProjectContext: Type.Optional(
    Type.Object({
      id: UuidSchema,
      title: Type.String(),
    }),
  ),
});
export type SearchCreatorsResponse = Static<typeof SearchCreatorsResponseSchema>;

// ==============================================================================
// Module D — Home, Discovery, Search & Public Profiles Contracts
// ==============================================================================

export const ModuleDProfileCardSchema = Type.Object({
  id: Type.String(),
  userId: Type.String(),
  name: Type.String(),
  handle: Type.String(),
  role: Type.String(),
  avatarUrl: Type.Optional(PublicAvatarUrlSchema),
  category: Type.String(),
  city: Type.String(),
  state: Type.Optional(Type.String()),
  rating: Type.Number(),
  reviewCount: Type.Integer(),
  startingRate: Type.Integer(),
  rateRange: Type.String(),
  deliverableTags: Type.Array(Type.String()),
  followersCount: Type.Integer(),
  followersFormatted: Type.String(),
  followingCount: Type.Optional(Type.Integer()),
  isFollowing: Type.Optional(Type.Boolean()),
  relationshipState: Type.Optional(RelationshipStateSchema),
  isVerified: Type.Boolean(),
  isOnline: Type.Boolean(),
  matchReason: Type.Optional(Type.String()),
  bioSnippet: Type.Optional(Type.String()),
  portfolioThumbnails: Type.Optional(Type.Array(Type.String())),
});
export type ModuleDProfileCard = Static<typeof ModuleDProfileCardSchema>;

export const DiscoverQuerySchema = Type.Object({
  role: Type.Optional(Type.String()),
  category: Type.Optional(Type.String()),
  city: Type.Optional(Type.String()),
  includeNearby: Type.Optional(Type.Boolean()),
  minFollowers: Type.Optional(Type.Integer({ minimum: 0 })),
  maxFollowers: Type.Optional(Type.Integer({ minimum: 0 })),
  minRate: Type.Optional(Type.Integer({ minimum: 0 })),
  maxRate: Type.Optional(Type.Integer({ minimum: 0 })),
  verifiedOnly: Type.Optional(Type.Boolean()),
  availableNow: Type.Optional(Type.Boolean()),
  hasPortfolio: Type.Optional(Type.Boolean()),
  minRating: Type.Optional(Type.Number({ minimum: 0, maximum: 5 })),
  sort: Type.Optional(Type.String()),
  cursor: Type.Optional(Type.String({ maxLength: 512 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
});
export type DiscoverQuery = Static<typeof DiscoverQuerySchema>;

export const DiscoverResponseSchema = Type.Object({
  items: Type.Array(ModuleDProfileCardSchema),
  totalCount: Type.Integer(),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type DiscoverResponse = Static<typeof DiscoverResponseSchema>;

export const AutocompleteQuerySchema = Type.Object({
  q: Type.String({ minLength: 1, maxLength: 100 }),
});
export type AutocompleteQuery = Static<typeof AutocompleteQuerySchema>;

export const AutocompleteResponseSchema = Type.Object({
  niches: Type.Array(Type.String()),
  skills: Type.Array(Type.String()),
  locations: Type.Array(Type.String()),
  profiles: Type.Array(
    Type.Object({
      id: Type.String(),
      name: Type.String(),
      handle: Type.String(),
      role: Type.String(),
      avatarUrl: Type.Optional(PublicAvatarUrlSchema),
      relationshipState: Type.Optional(RelationshipStateSchema),
    }),
  ),
});
export type AutocompleteResponse = Static<typeof AutocompleteResponseSchema>;

export const RecommendationsResponseSchema = Type.Object({
  items: Type.Array(ModuleDProfileCardSchema),
});
export type RecommendationsResponse = Static<typeof RecommendationsResponseSchema>;

export const HomeDashboardResponseSchema = Type.Object({
  role: Type.String(),
  completionPercentage: Type.Integer({ minimum: 0, maximum: 100 }),
  greeting: Type.String(),
  stats: Type.Record(Type.String(), Type.Any()),
  alert: Type.Optional(
    Type.Object({
      id: Type.String(),
      title: Type.String(),
      message: Type.String(),
      cta: Type.String(),
      link: Type.String(),
    }),
  ),
  recommendations: Type.Array(ModuleDProfileCardSchema),
  opportunities: Type.Optional(Type.Array(Type.Any())),
  campaignPipeline: Type.Optional(Type.Array(Type.Any())),
  featuredCreators: Type.Optional(Type.Array(ModuleDProfileCardSchema)),
});
export type HomeDashboardResponse = Static<typeof HomeDashboardResponseSchema>;

export const PublicProfileResponseSchema = Type.Object({
  id: Type.String(),
  userId: Type.String(),
  name: Type.String(),
  handle: Type.String(),
  role: Type.String(),
  avatarUrl: Type.Optional(PublicAvatarUrlSchema),
  coverUrl: Type.Optional(Type.String()),
  isVerified: Type.Boolean(),
  city: Type.String(),
  state: Type.Optional(Type.String()),
  bio: Type.String(),
  followersCount: Type.Integer(),
  followersFormatted: Type.String(),
  followingCount: Type.Optional(Type.Integer()),
  isFollowing: Type.Optional(Type.Boolean()),
  relationshipState: Type.Optional(RelationshipStateSchema),
  rating: Type.Number(),
  reviewCount: Type.Integer(),
  collabsCompleted: Type.Integer(),
  ratePerDeliverable: Type.String(),
  deliverableTags: Type.Array(Type.String()),
  socialLinks: Type.Array(
    Type.Object({
      platform: Type.String(),
      handle: Type.String(),
      followersFormatted: Type.String(),
      url: Type.String(),
    }),
  ),
  portfolioItems: Type.Array(
    Type.Object({
      id: Type.String(),
      title: Type.String(),
      description: Type.String(),
      mediaUrl: Type.String(),
      mediaType: Type.String(),
      likesCount: Type.Integer(),
    }),
  ),
  latestReview: Type.Optional(
    Type.Object({
      reviewerName: Type.String(),
      reviewerCompany: Type.String(),
      rating: Type.Number(),
      comment: Type.String(),
      date: Type.String(),
    }),
  ),
  activeBriefs: Type.Optional(
    Type.Array(
      Type.Object({
        id: Type.String(),
        title: Type.String(),
        category: Type.String(),
        budgetFormatted: Type.String(),
        deadlineText: Type.String(),
      }),
    ),
  ),
});
export type PublicProfileResponse = Static<typeof PublicProfileResponseSchema>;

export const ConnectionRequestInputSchema = Type.Object({
  targetUserId: Type.String(),
  note: Type.Optional(Type.String({ maxLength: 500 })),
});
export type ConnectionRequestInput = Static<typeof ConnectionRequestInputSchema>;

export const ConnectionRequestResponseSchema = Type.Object({
  success: Type.Boolean(),
  connectionId: Type.String(),
  remainingQuota: Type.Integer(),
});
export type ConnectionRequestResponse = Static<typeof ConnectionRequestResponseSchema>;

export const BlockUserInputSchema = Type.Object({
  targetUserId: Type.String(),
  reason: Type.Optional(Type.String({ maxLength: 255 })),
});
export type BlockUserInput = Static<typeof BlockUserInputSchema>;
