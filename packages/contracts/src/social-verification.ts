import { Type, type Static } from '@sinclair/typebox';

export const SocialPlatformSchema = Type.Union([
  Type.Literal('INSTAGRAM'),
  Type.Literal('YOUTUBE'),
]);
export type SocialPlatformType = Static<typeof SocialPlatformSchema>;

export const SocialVerificationMethodSchema = Type.Union([
  Type.Literal('OAUTH'),
  Type.Literal('CODE_IN_BIO'),
]);
export type SocialVerificationMethodType = Static<typeof SocialVerificationMethodSchema>;

export const SocialVerificationStatusSchema = Type.Union([
  Type.Literal('UNVERIFIED'),
  Type.Literal('CODE_ISSUED'),
  Type.Literal('PENDING_REVIEW'),
  Type.Literal('VERIFIED'),
  Type.Literal('REJECTED'),
  Type.Literal('EXPIRED'),
]);
export type SocialVerificationStatusType = Static<typeof SocialVerificationStatusSchema>;

// ==============================================================================
// OAuth Initiation & Callback
// ==============================================================================

export const InitiateSocialOAuthInputSchema = Type.Object(
  {
    platform: SocialPlatformSchema,
    redirectUri: Type.Optional(Type.String({ minLength: 1, maxLength: 512, format: 'http-url' })),
  },
  { additionalProperties: false },
);
export type InitiateSocialOAuthInput = Static<typeof InitiateSocialOAuthInputSchema>;

export const InitiateSocialOAuthResponseSchema = Type.Object({
  platform: SocialPlatformSchema,
  authorizationUrl: Type.String(),
  state: Type.String(),
  expiresInSeconds: Type.Number(),
});
export type InitiateSocialOAuthResponse = Static<typeof InitiateSocialOAuthResponseSchema>;

export const CompleteSocialOAuthInputSchema = Type.Object(
  {
    platform: SocialPlatformSchema,
    code: Type.String({ minLength: 1, maxLength: 2048 }),
    state: Type.String({ minLength: 16, maxLength: 256 }),
    redirectUri: Type.Optional(Type.String({ minLength: 1, maxLength: 512, format: 'http-url' })),
  },
  { additionalProperties: false },
);
export type CompleteSocialOAuthInput = Static<typeof CompleteSocialOAuthInputSchema>;

// ==============================================================================
// Code-in-Bio Challenge & Verification
// ==============================================================================

export const CreateBioChallengeInputSchema = Type.Object(
  {
    platform: SocialPlatformSchema,
    handle: Type.String({ minLength: 1, maxLength: 128 }),
  },
  { additionalProperties: false },
);
export type CreateBioChallengeInput = Static<typeof CreateBioChallengeInputSchema>;

export const BioChallengeResponseSchema = Type.Object({
  verificationId: Type.String({ format: 'uuid' }),
  platform: SocialPlatformSchema,
  handle: Type.String(),
  normalizedHandle: Type.String(),
  profileUrl: Type.String(),
  challengeCode: Type.String(),
  expiresAt: Type.String({ format: 'date-time' }),
  status: SocialVerificationStatusSchema,
  instructions: Type.String(),
});
export type BioChallengeResponse = Static<typeof BioChallengeResponseSchema>;

export const VerifyBioChallengeInputSchema = Type.Object(
  {
    platform: SocialPlatformSchema,
    handle: Type.String({ minLength: 1, maxLength: 128 }),
    challengeCode: Type.Optional(Type.String({ minLength: 4, maxLength: 32 })),
    bioText: Type.Optional(Type.String({ maxLength: 5000 })),
    proofMediaId: Type.Optional(Type.String({ format: 'uuid' })),
    proofUrl: Type.Optional(Type.String({ minLength: 1, maxLength: 512, format: 'http-url' })),
  },
  { additionalProperties: false },
);
export type VerifyBioChallengeInput = Static<typeof VerifyBioChallengeInputSchema>;

// ==============================================================================
// Account & Verification DTOs (Token Fields Never Exposed)
// ==============================================================================

export const SocialAccountDtoSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  platform: SocialPlatformSchema,
  platformUserId: Type.Union([Type.String(), Type.Null()]),
  handle: Type.String(),
  normalizedHandle: Type.String(),
  displayName: Type.Union([Type.String(), Type.Null()]),
  profileUrl: Type.Union([Type.String(), Type.Null()]),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  accountType: Type.Union([Type.String(), Type.Null()]),
  followersCount: Type.Union([Type.Number(), Type.Null()]),
  mediaCount: Type.Union([Type.Number(), Type.Null()]),
  viewCount: Type.Union([Type.String(), Type.Null()]),
  verificationMethod: Type.Union([SocialVerificationMethodSchema, Type.Null()]),
  verificationStatus: SocialVerificationStatusSchema,
  hasOAuthToken: Type.Boolean(),
  tokenExpiresAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  verifiedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  lastSyncedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  cooldownUntil: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  rejectionReason: Type.Union([Type.String(), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});
export type SocialAccountDto = Static<typeof SocialAccountDtoSchema>;

export const SocialVerificationDtoSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  platform: SocialPlatformSchema,
  method: SocialVerificationMethodSchema,
  status: SocialVerificationStatusSchema,
  submittedHandle: Type.String(),
  challengeCode: Type.Union([Type.String(), Type.Null()]),
  challengeExpiresAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  followersSnapshot: Type.Union([Type.Number(), Type.Null()]),
  proofMediaId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  proofUrl: Type.Union([Type.String(), Type.Null()]),
  attemptsCount: Type.Number(),
  decisionReason: Type.Union([Type.String(), Type.Null()]),
  reviewedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});
export type SocialVerificationDto = Static<typeof SocialVerificationDtoSchema>;

export const SocialVerificationListResponseSchema = Type.Object({
  accounts: Type.Array(SocialAccountDtoSchema),
  verifications: Type.Array(SocialVerificationDtoSchema),
  isCreatorVerified: Type.Boolean(),
});
export type SocialVerificationListResponse = Static<typeof SocialVerificationListResponseSchema>;

export const CompleteSocialVerificationResultSchema = Type.Object({
  account: SocialAccountDtoSchema,
  verification: SocialVerificationDtoSchema,
  isCreatorVerified: Type.Boolean(),
  message: Type.String(),
});
export type CompleteSocialVerificationResult = Static<
  typeof CompleteSocialVerificationResultSchema
>;

// ==============================================================================
// Admin Verification Queue (ADM-17 / ADM-18)
// ==============================================================================

export const AdminVerificationQueueQuerySchema = Type.Object(
  {
    platform: Type.Optional(Type.Union([SocialPlatformSchema, Type.Literal('ALL')])),
    method: Type.Optional(Type.Union([SocialVerificationMethodSchema, Type.Literal('ALL')])),
    status: Type.Optional(Type.Union([SocialVerificationStatusSchema, Type.Literal('ALL')])),
    search: Type.Optional(Type.String({ maxLength: 100 })),
    page: Type.Optional(Type.Number({ minimum: 1 })),
    limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100 })),
  },
  { additionalProperties: false },
);
export type AdminVerificationQueueQuery = Static<typeof AdminVerificationQueueQuerySchema>;

export const AdminVerificationQueueItemSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  userId: Type.String({ format: 'uuid' }),
  userEmail: Type.String(),
  userFullName: Type.Union([Type.String(), Type.Null()]),
  userHandle: Type.Union([Type.String(), Type.Null()]),
  socialAccountId: Type.Union([Type.String({ format: 'uuid' }), Type.Null()]),
  platform: SocialPlatformSchema,
  method: SocialVerificationMethodSchema,
  status: SocialVerificationStatusSchema,
  submittedHandle: Type.String(),
  profileUrl: Type.Union([Type.String(), Type.Null()]),
  challengeCode: Type.Union([Type.String(), Type.Null()]),
  challengeMatched: Type.Boolean(),
  followersSnapshot: Type.Union([Type.Number(), Type.Null()]),
  bioSnippetSnapshot: Type.Union([Type.String(), Type.Null()]),
  proofUrl: Type.Union([Type.String(), Type.Null()]),
  proofMediaPresignedUrl: Type.Union([Type.String(), Type.Null()]),
  attemptsCount: Type.Number(),
  decisionReason: Type.Union([Type.String(), Type.Null()]),
  reviewedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  reviewedByEmail: Type.Union([Type.String(), Type.Null()]),
  slaHoursElapsed: Type.Number(),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});
export type AdminVerificationQueueItem = Static<typeof AdminVerificationQueueItemSchema>;

export const AdminVerificationQueueResponseSchema = Type.Object({
  items: Type.Array(AdminVerificationQueueItemSchema),
  total: Type.Number(),
  page: Type.Number(),
  limit: Type.Number(),
  counts: Type.Object({
    pendingReview: Type.Number(),
    codeIssued: Type.Number(),
    verified: Type.Number(),
    rejected: Type.Number(),
  }),
});
export type AdminVerificationQueueResponse = Static<typeof AdminVerificationQueueResponseSchema>;

export const AdminVerificationDecisionInputSchema = Type.Object(
  {
    decision: Type.Union([Type.Literal('APPROVE'), Type.Literal('REJECT')]),
    reason: Type.Optional(Type.String({ maxLength: 500 })),
    cooldownHours: Type.Optional(Type.Number({ minimum: 0, maximum: 720 })),
  },
  { additionalProperties: false },
);
export type AdminVerificationDecisionInput = Static<typeof AdminVerificationDecisionInputSchema>;

export const AdminVerificationDecisionResponseSchema = Type.Object({
  verification: AdminVerificationQueueItemSchema,
  isCreatorVerified: Type.Boolean(),
  auditLogged: Type.Boolean(),
});
export type AdminVerificationDecisionResponse = Static<
  typeof AdminVerificationDecisionResponseSchema
>;
