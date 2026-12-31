import { Type, type Static } from '@sinclair/typebox';
import {
  UuidSchema,
  IsoDateTimeSchema,
  CurrencyCodeSchema,
  MinorUnitsSchema,
  HttpsUrlSchema,
} from '@creatorconnect/validation';

export const ProfileVisibilitySchema = Type.Union([
  Type.Literal('PUBLIC'),
  Type.Literal('UNLISTED'),
  Type.Literal('PRIVATE'),
]);
export type ProfileVisibility = Static<typeof ProfileVisibilitySchema>;

export const PublicAvatarUrlSchema = Type.Union([Type.String(), Type.Null()]);
export type PublicAvatarUrl = Static<typeof PublicAvatarUrlSchema>;

export const PublicAvatarFieldsSchema = Type.Object({
  avatarUrl: PublicAvatarUrlSchema,
});
export type PublicAvatarFields = Static<typeof PublicAvatarFieldsSchema>;

export const SkillProficiencySchema = Type.Union([
  Type.Literal('BEGINNER'),
  Type.Literal('INTERMEDIATE'),
  Type.Literal('ADVANCED'),
  Type.Literal('EXPERT'),
]);
export type SkillProficiency = Static<typeof SkillProficiencySchema>;

export const SocialLinkItemSchema = Type.Object({
  platform: Type.String({ minLength: 1, maxLength: 50 }),
  url: HttpsUrlSchema,
});
export type SocialLinkItem = Static<typeof SocialLinkItemSchema>;

// ==============================================================================
// Creator Profile
// ==============================================================================

export const UpdateCreatorProfileInputSchema = Type.Object({
  tagline: Type.Optional(Type.String({ maxLength: 160 })),
  bio: Type.Optional(Type.String({ maxLength: 5000 })),
  locationCountry: Type.Optional(Type.String({ minLength: 2, maxLength: 2 })),
  locationCity: Type.Optional(Type.String({ maxLength: 100 })),
  isRemote: Type.Optional(Type.Boolean()),
  startingRate: Type.Optional(Type.Integer({ minimum: 0, maximum: 1000000000 })),
  currency: Type.Optional(CurrencyCodeSchema),
  visibility: Type.Optional(ProfileVisibilitySchema),
  socialLinks: Type.Optional(Type.Array(SocialLinkItemSchema, { maxItems: 20 })),
  categoryIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 10 })),
});
export type UpdateCreatorProfileInput = Static<typeof UpdateCreatorProfileInputSchema>;

export const CreatorProfileResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  bannerUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  bannerMediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  tagline: Type.Union([Type.String(), Type.Null()]),
  bio: Type.Union([Type.String(), Type.Null()]),
  locationCountry: Type.Union([Type.String(), Type.Null()]),
  locationCity: Type.Union([Type.String(), Type.Null()]),
  isRemote: Type.Boolean(),
  startingRate: Type.Union([MinorUnitsSchema, Type.Null()]),
  currency: CurrencyCodeSchema,
  visibility: ProfileVisibilitySchema,
  isVerified: Type.Boolean(),
  socialLinks: Type.Union([Type.Array(SocialLinkItemSchema), Type.Null()]),
  completionScore: Type.Integer({ minimum: 0, maximum: 100 }),
  categories: Type.Array(
    Type.Object({
      id: UuidSchema,
      slug: Type.String(),
      name: Type.String(),
    }),
  ),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CreatorProfileResponse = Static<typeof CreatorProfileResponseSchema>;

// ==============================================================================
// Professional Profile
// ==============================================================================

export const UpdateProfessionalProfileInputSchema = Type.Object({
  headline: Type.Optional(Type.String({ maxLength: 160 })),
  bio: Type.Optional(Type.String({ maxLength: 5000 })),
  yearsExperience: Type.Optional(Type.Integer({ minimum: 0, maximum: 70 })),
  dayRate: Type.Optional(Type.Integer({ minimum: 0, maximum: 1000000000 })),
  currency: Type.Optional(CurrencyCodeSchema),
  isAvailable: Type.Optional(Type.Boolean()),
  visibility: Type.Optional(ProfileVisibilitySchema),
  locationCountry: Type.Optional(Type.String({ minLength: 2, maxLength: 2 })),
  locationCity: Type.Optional(Type.String({ maxLength: 100 })),
  equipmentList: Type.Optional(Type.Array(Type.String({ maxLength: 100 }), { maxItems: 50 })),
});
export type UpdateProfessionalProfileInput = Static<typeof UpdateProfessionalProfileInputSchema>;

export const ProfessionalProfileResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  bannerUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  bannerMediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  headline: Type.Union([Type.String(), Type.Null()]),
  bio: Type.Union([Type.String(), Type.Null()]),
  yearsExperience: Type.Union([Type.Integer(), Type.Null()]),
  dayRate: Type.Union([MinorUnitsSchema, Type.Null()]),
  currency: CurrencyCodeSchema,
  isAvailable: Type.Boolean(),
  visibility: ProfileVisibilitySchema,
  locationCountry: Type.Union([Type.String(), Type.Null()]),
  locationCity: Type.Union([Type.String(), Type.Null()]),
  equipmentList: Type.Array(Type.String()),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type ProfessionalProfileResponse = Static<typeof ProfessionalProfileResponseSchema>;

// ==============================================================================
// Brand Profile
// ==============================================================================

export const UpdateBrandProfileInputSchema = Type.Object({
  companyName: Type.String({ minLength: 1, maxLength: 150 }),
  industry: Type.Optional(Type.String({ maxLength: 100 })),
  websiteUrl: Type.Optional(HttpsUrlSchema),
  companySize: Type.Optional(Type.String({ maxLength: 32 })),
  bio: Type.Optional(Type.String({ maxLength: 5000 })),
  visibility: Type.Optional(ProfileVisibilitySchema),
});
export type UpdateBrandProfileInput = Static<typeof UpdateBrandProfileInputSchema>;

export const BrandProfileResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  bannerUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  bannerMediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  companyName: Type.String(),
  industry: Type.Union([Type.String(), Type.Null()]),
  websiteUrl: Type.Union([Type.String(), Type.Null()]),
  companySize: Type.Union([Type.String(), Type.Null()]),
  bio: Type.Union([Type.String(), Type.Null()]),
  isVerified: Type.Boolean(),
  visibility: ProfileVisibilitySchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type BrandProfileResponse = Static<typeof BrandProfileResponseSchema>;

// ==============================================================================
// Podcaster Profile
// ==============================================================================

export const UpdatePodcasterProfileInputSchema = Type.Object({
  podcastName: Type.String({ minLength: 1, maxLength: 150 }),
  description: Type.Optional(Type.String({ maxLength: 5000 })),
  rssFeedUrl: Type.Optional(HttpsUrlSchema),
  guestGuidelines: Type.Optional(Type.String({ maxLength: 5000 })),
  visibility: Type.Optional(ProfileVisibilitySchema),
});
export type UpdatePodcasterProfileInput = Static<typeof UpdatePodcasterProfileInputSchema>;

export const PodcasterProfileResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  bannerUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  bannerMediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  podcastName: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  rssFeedUrl: Type.Union([Type.String(), Type.Null()]),
  guestGuidelines: Type.Union([Type.String(), Type.Null()]),
  visibility: ProfileVisibilitySchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PodcasterProfileResponse = Static<typeof PodcasterProfileResponseSchema>;

// ==============================================================================
// User Skills & Taxonomy
// ==============================================================================

export const UserSkillItemInputSchema = Type.Object({
  skillId: UuidSchema,
  proficiency: Type.Optional(SkillProficiencySchema),
});
export type UserSkillItemInput = Static<typeof UserSkillItemInputSchema>;

export const UpdateUserSkillsInputSchema = Type.Object({
  skills: Type.Array(UserSkillItemInputSchema, { maxItems: 30 }),
});
export type UpdateUserSkillsInput = Static<typeof UpdateUserSkillsInputSchema>;

export const UserSkillResponseSchema = Type.Object({
  id: UuidSchema,
  skillId: UuidSchema,
  name: Type.String(),
  slug: Type.String(),
  proficiency: SkillProficiencySchema,
  createdAt: IsoDateTimeSchema,
});
export type UserSkillResponse = Static<typeof UserSkillResponseSchema>;

export const CategoryResponseSchema = Type.Object({
  id: UuidSchema,
  slug: Type.String(),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
  createdAt: IsoDateTimeSchema,
});
export type CategoryResponse = Static<typeof CategoryResponseSchema>;

export const SkillResponseSchema = Type.Object({
  id: UuidSchema,
  slug: Type.String(),
  name: Type.String(),
  isActive: Type.Boolean(),
  createdAt: IsoDateTimeSchema,
});
export type SkillResponse = Static<typeof SkillResponseSchema>;

// ==============================================================================
// Public Profiles (Strict Allowlist — zero leakage of private/auth data)
// ==============================================================================

export const PublicPortfolioItemSchema = Type.Object({
  id: UuidSchema,
  title: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  externalUrl: Type.Union([Type.String(), Type.Null()]),
  displayOrder: Type.Integer(),
  tags: Type.Array(Type.String()),
  media: Type.Array(
    Type.Object({
      id: UuidSchema,
      mediaAssetId: UuidSchema,
      displayOrder: Type.Integer(),
      caption: Type.Union([Type.String(), Type.Null()]),
      mediaAsset: Type.Object({
        id: UuidSchema,
        storageKey: Type.String(),
        originalName: Type.String(),
        mimeType: Type.String(),
        byteSize: Type.Integer(),
        mediaType: Type.String(),
        status: Type.String(),
        thumbnailKey: Type.Union([Type.String(), Type.Null()]),
        previewKey: Type.Union([Type.String(), Type.Null()]),
        url: Type.String(),
        thumbnailUrl: Type.Union([Type.String(), Type.Null()]),
        previewUrl: Type.Union([Type.String(), Type.Null()]),
        width: Type.Union([Type.Integer(), Type.Null()]),
        height: Type.Union([Type.Integer(), Type.Null()]),
        durationSec: Type.Union([Type.Integer(), Type.Null()]),
        createdAt: IsoDateTimeSchema,
      }),
      createdAt: IsoDateTimeSchema,
    }),
  ),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PublicPortfolioItem = Static<typeof PublicPortfolioItemSchema>;

export const PublicCreatorProfileResponseSchema = Type.Object({
  id: UuidSchema,
  userId: Type.Optional(UuidSchema),
  displayName: Type.String(),
  avatarUrl: PublicAvatarUrlSchema,
  bannerUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  bannerMediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  tagline: Type.Union([Type.String(), Type.Null()]),
  bio: Type.Union([Type.String(), Type.Null()]),
  locationCountry: Type.Union([Type.String(), Type.Null()]),
  locationCity: Type.Union([Type.String(), Type.Null()]),
  isRemote: Type.Boolean(),
  startingRate: Type.Union([MinorUnitsSchema, Type.Null()]),
  currency: CurrencyCodeSchema,
  isVerified: Type.Boolean(),
  followersCount: Type.Optional(Type.Integer()),
  followingCount: Type.Optional(Type.Integer()),
  isFollowing: Type.Optional(Type.Boolean()),
  socialLinks: Type.Union([Type.Array(SocialLinkItemSchema), Type.Null()]),
  categories: Type.Array(
    Type.Object({
      id: UuidSchema,
      slug: Type.String(),
      name: Type.String(),
    }),
  ),
  skills: Type.Array(UserSkillResponseSchema),
  portfolio: Type.Array(PublicPortfolioItemSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PublicCreatorProfileResponse = Static<typeof PublicCreatorProfileResponseSchema>;

export const PublicBrandProfileResponseSchema = Type.Object({
  id: UuidSchema,
  userId: Type.Optional(UuidSchema),
  companyName: Type.String(),
  avatarUrl: PublicAvatarUrlSchema,
  bannerUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  bannerMediaAssetId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  industry: Type.Union([Type.String(), Type.Null()]),
  websiteUrl: Type.Union([Type.String(), Type.Null()]),
  companySize: Type.Union([Type.String(), Type.Null()]),
  bio: Type.Union([Type.String(), Type.Null()]),
  isVerified: Type.Boolean(),
  followersCount: Type.Optional(Type.Integer()),
  followingCount: Type.Optional(Type.Integer()),
  isFollowing: Type.Optional(Type.Boolean()),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PublicBrandProfileResponse = Static<typeof PublicBrandProfileResponseSchema>;

// ==============================================================================
// Profile Completion & Validation Diagnostics
// ==============================================================================

export const ProfileSectionStatusSchema = Type.Object({
  section: Type.String(),
  weight: Type.Integer(),
  isComplete: Type.Boolean(),
  description: Type.String(),
});
export type ProfileSectionStatus = Static<typeof ProfileSectionStatusSchema>;

export const ProfileCompletionBreakdownSchema = Type.Object({
  completionScore: Type.Integer({ minimum: 0, maximum: 100 }),
  isComplete: Type.Boolean(),
  completedSections: Type.Array(Type.String()),
  missingSections: Type.Array(Type.String()),
  sectionBreakdown: Type.Array(ProfileSectionStatusSchema),
  validationTips: Type.Array(Type.String()),
});
export type ProfileCompletionBreakdown = Static<typeof ProfileCompletionBreakdownSchema>;

// ==============================================================================
// Brand Profile Audit History
// ==============================================================================

export const BrandAuditLogResponseSchema = Type.Object({
  id: UuidSchema,
  action: Type.String(),
  entity: Type.String(),
  entityId: Type.Union([Type.String(), Type.Null()]),
  metadata: Type.Union([Type.Record(Type.String(), Type.Any()), Type.Null()]),
  createdAt: IsoDateTimeSchema,
});
export type BrandAuditLogResponse = Static<typeof BrandAuditLogResponseSchema>;
