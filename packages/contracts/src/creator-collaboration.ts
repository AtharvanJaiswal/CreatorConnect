import { Type, type Static } from '@sinclair/typebox';
import { IsoDateTimeSchema, UuidSchema } from '@creatorconnect/validation';
import { TimestampUuidCursorSchema } from './cursor.js';

// ==============================================================================
// Enums & Constants (Strictly Non-Paid Peer Collaboration)
// ==============================================================================

export const CollabRequestStatusSchema = Type.Union([
  Type.Literal('DRAFT'),
  Type.Literal('PUBLISHED'),
  Type.Literal('PAUSED'),
  Type.Literal('FILLED'),
  Type.Literal('CLOSED'),
  Type.Literal('CANCELLED'),
  Type.Literal('EXPIRED'),
]);
export type CollabRequestStatus = Static<typeof CollabRequestStatusSchema>;

export const CollabWorkModeSchema = Type.Union([
  Type.Literal('REMOTE'),
  Type.Literal('HYBRID'),
  Type.Literal('IN_PERSON'),
]);
export type CollabWorkMode = Static<typeof CollabWorkModeSchema>;

export const CollabInterestStatusSchema = Type.Union([
  Type.Literal('SUBMITTED'),
  Type.Literal('UNDER_REVIEW'),
  Type.Literal('SHORTLISTED'),
  Type.Literal('SELECTED'),
  Type.Literal('DECLINED'),
  Type.Literal('WITHDRAWN'),
]);
export type CollabInterestStatus = Static<typeof CollabInterestStatusSchema>;

export const CollabSortOptionSchema = Type.Union([
  Type.Literal('latest'),
  Type.Literal('deadline'),
  Type.Literal('relevance'),
]);
export type CollabSortOption = Static<typeof CollabSortOptionSchema>;

// ==============================================================================
// Shared Sub-DTOs (Public vs. Private Projections)
// ==============================================================================

export const CollabAuthorSummarySchema = Type.Object({
  userId: UuidSchema,
  displayName: Type.String(),
  avatarUrl: Type.Union([Type.String(), Type.Null()]),
  roles: Type.Array(Type.String()),
  isVerified: Type.Boolean(),
  city: Type.Union([Type.String(), Type.Null()]),
  countryCode: Type.Union([Type.String(), Type.Null()]),
});
export type CollabAuthorSummary = Static<typeof CollabAuthorSummarySchema>;

export const CollabCategorySummarySchema = Type.Object({
  id: UuidSchema,
  slug: Type.String(),
  name: Type.String(),
});
export type CollabCategorySummary = Static<typeof CollabCategorySummarySchema>;

export const CollabSkillSummarySchema = Type.Object({
  id: UuidSchema,
  slug: Type.String(),
  name: Type.String(),
});
export type CollabSkillSummary = Static<typeof CollabSkillSummarySchema>;

export const CollabMediaSummarySchema = Type.Object({
  id: UuidSchema,
  mediaAssetId: UuidSchema,
  mediaType: Type.String(),
  mimeType: Type.String(),
  originalName: Type.String(),
  downloadUrl: Type.Union([Type.String(), Type.Null()]),
  thumbnailUrl: Type.Union([Type.String(), Type.Null()]),
  previewUrl: Type.Union([Type.String(), Type.Null()]),
  expiresInSeconds: Type.Union([Type.Integer(), Type.Null()]),
  displayOrder: Type.Integer({ minimum: 0 }),
});
export type CollabMediaSummary = Static<typeof CollabMediaSummarySchema>;

export const CreateCollabRoleInputSchema = Type.Object(
  {
    roleTitle: Type.String({ minLength: 2, maxLength: 100 }),
    description: Type.Optional(Type.String({ maxLength: 500 })),
    requiredCount: Type.Integer({ minimum: 1, maximum: 20, default: 1 }),
  },
  { additionalProperties: false },
);
export type CreateCollabRoleInput = Static<typeof CreateCollabRoleInputSchema>;

export const UpdateCollabRoleInputSchema = Type.Object(
  {
    id: Type.Optional(UuidSchema),
    roleTitle: Type.String({ minLength: 2, maxLength: 100 }),
    description: Type.Optional(Type.Union([Type.String({ maxLength: 500 }), Type.Null()])),
    requiredCount: Type.Integer({ minimum: 1, maximum: 20, default: 1 }),
  },
  { additionalProperties: false },
);
export type UpdateCollabRoleInput = Static<typeof UpdateCollabRoleInputSchema>;

export const CollabRoleResponseSchema = Type.Object({
  id: UuidSchema,
  roleTitle: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  requiredCount: Type.Integer({ minimum: 1 }),
  selectedCount: Type.Integer({ minimum: 0 }),
  openSlots: Type.Integer({ minimum: 0 }),
  displayOrder: Type.Integer({ minimum: 0 }),
});
export type CollabRoleResponse = Static<typeof CollabRoleResponseSchema>;

// ==============================================================================
// Request Inputs (Zero Financial/Budget/Escrow Fields)
// ==============================================================================

export const CreateCollabRequestInputSchema = Type.Object(
  {
    title: Type.String({ minLength: 5, maxLength: 160 }),
    summary: Type.String({ minLength: 20, maxLength: 5000 }),
    collaborationGoal: Type.String({ minLength: 5, maxLength: 240 }),
    deliverableSummary: Type.Optional(Type.String({ maxLength: 2000 })),
    categoryId: Type.Optional(UuidSchema),
    skillIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 10 })),
    vibeTags: Type.Optional(
      Type.Array(Type.String({ minLength: 2, maxLength: 32 }), { maxItems: 8 }),
    ),
    workMode: CollabWorkModeSchema,
    countryCode: Type.Optional(Type.String({ minLength: 2, maxLength: 2 })),
    city: Type.Optional(Type.String({ minLength: 2, maxLength: 100 })),
    timezone: Type.Optional(Type.String({ minLength: 2, maxLength: 64 })),
    responseDeadline: Type.Optional(IsoDateTimeSchema),
    roles: Type.Array(CreateCollabRoleInputSchema, { minItems: 1, maxItems: 5 }),
    mediaAssetIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
    publishNow: Type.Optional(Type.Boolean({ default: false })),
  },
  { additionalProperties: false },
);
export type CreateCollabRequestInput = Static<typeof CreateCollabRequestInputSchema>;

export const UpdateCollabRequestInputSchema = Type.Object(
  {
    version: Type.Integer({ minimum: 1 }),
    title: Type.Optional(Type.String({ minLength: 5, maxLength: 160 })),
    summary: Type.Optional(Type.String({ minLength: 20, maxLength: 5000 })),
    collaborationGoal: Type.Optional(Type.String({ minLength: 5, maxLength: 240 })),
    deliverableSummary: Type.Optional(Type.Union([Type.String({ maxLength: 2000 }), Type.Null()])),
    categoryId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
    skillIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 10 })),
    vibeTags: Type.Optional(
      Type.Array(Type.String({ minLength: 2, maxLength: 32 }), { maxItems: 8 }),
    ),
    workMode: Type.Optional(CollabWorkModeSchema),
    countryCode: Type.Optional(
      Type.Union([Type.String({ minLength: 2, maxLength: 2 }), Type.Null()]),
    ),
    city: Type.Optional(Type.Union([Type.String({ minLength: 2, maxLength: 100 }), Type.Null()])),
    timezone: Type.Optional(
      Type.Union([Type.String({ minLength: 2, maxLength: 64 }), Type.Null()]),
    ),
    responseDeadline: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
    roles: Type.Optional(Type.Array(UpdateCollabRoleInputSchema, { minItems: 1, maxItems: 5 })),
    mediaAssetIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
  },
  { additionalProperties: false },
);
export type UpdateCollabRequestInput = Static<typeof UpdateCollabRequestInputSchema>;

export const CollabVersionActionInputSchema = Type.Object(
  {
    version: Type.Integer({ minimum: 1 }),
  },
  { additionalProperties: false },
);
export type CollabVersionActionInput = Static<typeof CollabVersionActionInputSchema>;

export const CancelCollabRequestInputSchema = Type.Object(
  {
    version: Type.Integer({ minimum: 1 }),
    reason: Type.Optional(Type.String({ minLength: 3, maxLength: 500 })),
  },
  { additionalProperties: false },
);
export type CancelCollabRequestInput = Static<typeof CancelCollabRequestInputSchema>;

// ==============================================================================
// Query & Response DTOs
// ==============================================================================

export const ListCollabRequestsQuerySchema = Type.Object(
  {
    q: Type.Optional(Type.String({ maxLength: 120 })),
    categoryId: Type.Optional(UuidSchema),
    skillIds: Type.Optional(Type.Union([UuidSchema, Type.Array(UuidSchema, { maxItems: 10 })])),
    vibe: Type.Optional(Type.String({ minLength: 2, maxLength: 32 })),
    workMode: Type.Optional(CollabWorkModeSchema),
    countryCode: Type.Optional(Type.String({ minLength: 2, maxLength: 2 })),
    city: Type.Optional(Type.String({ minLength: 1, maxLength: 100 })),
    includeRemote: Type.Optional(Type.Boolean({ default: true })),
    sort: Type.Optional(CollabSortOptionSchema),
    cursor: Type.Optional(TimestampUuidCursorSchema),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 20 })),
  },
  { additionalProperties: false },
);
export type ListCollabRequestsQuery = Static<typeof ListCollabRequestsQuerySchema>;

export const ListMyCollabRequestsQuerySchema = Type.Object(
  {
    status: Type.Optional(CollabRequestStatusSchema),
    cursor: Type.Optional(TimestampUuidCursorSchema),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 20 })),
  },
  { additionalProperties: false },
);
export type ListMyCollabRequestsQuery = Static<typeof ListMyCollabRequestsQuerySchema>;

export const CollabViewerStateSchema = Type.Object({
  isAuthor: Type.Boolean(),
  hasResponded: Type.Boolean(),
  myInterestId: Type.Union([UuidSchema, Type.Null()]),
  myInterestStatus: Type.Union([CollabInterestStatusSchema, Type.Null()]),
  conversationId: Type.Union([UuidSchema, Type.Null()]),
});
export type CollabViewerState = Static<typeof CollabViewerStateSchema>;

export const CollabRequestResponseSchema = Type.Object({
  id: UuidSchema,
  authorUserId: UuidSchema,
  author: CollabAuthorSummarySchema,
  category: Type.Union([CollabCategorySummarySchema, Type.Null()]),
  title: Type.String(),
  summary: Type.String(),
  collaborationGoal: Type.String(),
  deliverableSummary: Type.Union([Type.String(), Type.Null()]),
  workMode: CollabWorkModeSchema,
  countryCode: Type.Union([Type.String(), Type.Null()]),
  city: Type.Union([Type.String(), Type.Null()]),
  timezone: Type.Union([Type.String(), Type.Null()]),
  vibeTags: Type.Array(Type.String()),
  skills: Type.Array(CollabSkillSummarySchema),
  roles: Type.Array(CollabRoleResponseSchema),
  media: Type.Array(CollabMediaSummarySchema),
  status: CollabRequestStatusSchema,
  responseDeadline: Type.Union([IsoDateTimeSchema, Type.Null()]),
  publishedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  closedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  cancelledAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  cancellationReason: Type.Union([Type.String(), Type.Null()]),
  interestCount: Type.Integer({ minimum: 0 }),
  version: Type.Integer({ minimum: 1 }),
  viewerState: Type.Optional(CollabViewerStateSchema),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type CollabRequestResponse = Static<typeof CollabRequestResponseSchema>;

export const CollabRequestListResponseSchema = Type.Object({
  items: Type.Array(CollabRequestResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type CollabRequestListResponse = Static<typeof CollabRequestListResponseSchema>;

// ==============================================================================
// Interest / Response DTOs
// ==============================================================================

export const CreateCollabInterestInputSchema = Type.Object(
  {
    roleRequirementId: UuidSchema,
    pitch: Type.String({ minLength: 10, maxLength: 3000 }),
    portfolioLinks: Type.Optional(
      Type.Array(Type.String({ minLength: 8, maxLength: 512, format: 'http-url' }), {
        maxItems: 5,
      }),
    ),
    attachmentIds: Type.Optional(Type.Array(UuidSchema, { maxItems: 5 })),
  },
  { additionalProperties: false },
);
export type CreateCollabInterestInput = Static<typeof CreateCollabInterestInputSchema>;

export const CollabInterestDecisionInputSchema = Type.Object(
  {
    note: Type.Optional(Type.String({ maxLength: 500 })),
  },
  { additionalProperties: false },
);
export type CollabInterestDecisionInput = Static<typeof CollabInterestDecisionInputSchema>;

export const ListCollabInterestsQuerySchema = Type.Object(
  {
    status: Type.Optional(CollabInterestStatusSchema),
    roleRequirementId: Type.Optional(UuidSchema),
    cursor: Type.Optional(TimestampUuidCursorSchema),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 20 })),
  },
  { additionalProperties: false },
);
export type ListCollabInterestsQuery = Static<typeof ListCollabInterestsQuerySchema>;

export const CollabInterestAttachmentSummarySchema = Type.Object({
  mediaAssetId: UuidSchema,
  mediaType: Type.String(),
  mimeType: Type.String(),
  originalName: Type.String(),
  downloadUrl: Type.Union([Type.String(), Type.Null()]),
  thumbnailUrl: Type.Union([Type.String(), Type.Null()]),
  expiresInSeconds: Type.Union([Type.Integer(), Type.Null()]),
});
export type CollabInterestAttachmentSummary = Static<typeof CollabInterestAttachmentSummarySchema>;

export const CollabInterestResponseSchema = Type.Object({
  id: UuidSchema,
  requestId: UuidSchema,
  roleRequirementId: UuidSchema,
  roleTitle: Type.String(),
  responderUserId: UuidSchema,
  responder: CollabAuthorSummarySchema,
  pitch: Type.String(),
  portfolioLinks: Type.Array(Type.String()),
  attachments: Type.Array(CollabInterestAttachmentSummarySchema),
  status: CollabInterestStatusSchema,
  authorDecisionNote: Type.Union([Type.String(), Type.Null()]),
  conversationId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  selectedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  declinedAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  withdrawnAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  version: Type.Integer({ minimum: 1 }),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
  requestSummary: Type.Optional(
    Type.Object({
      id: UuidSchema,
      title: Type.String(),
      status: CollabRequestStatusSchema,
      workMode: CollabWorkModeSchema,
      authorUserId: UuidSchema,
    }),
  ),
});
export type CollabInterestResponse = Static<typeof CollabInterestResponseSchema>;

export const CollabInterestListResponseSchema = Type.Object({
  items: Type.Array(CollabInterestResponseSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
});
export type CollabInterestListResponse = Static<typeof CollabInterestListResponseSchema>;

export const CollabSelectInterestResponseSchema = Type.Object({
  request: CollabRequestResponseSchema,
  interest: CollabInterestResponseSchema,
  conversationId: Type.Union([UuidSchema, Type.Null()]),
});
export type CollabSelectInterestResponse = Static<typeof CollabSelectInterestResponseSchema>;
