import { Type, type Static } from '@sinclair/typebox';
import { UuidSchema } from '@creatorconnect/validation';
import { RoleTypeSchema, UserStatusSchema } from './auth.js';

// ==============================================================================
// Filter & Query Schemas (ADM-05 Users Directory)
// ==============================================================================

export const AdminUserRoleFilterSchema = Type.Union([
  Type.Literal('CREATOR'),
  Type.Literal('PROFESSIONAL'),
  Type.Literal('PRODUCTION_PRO'),
  Type.Literal('BRAND'),
  Type.Literal('PODCASTER'),
  Type.Literal('ADMIN'),
  Type.Literal('ALL'),
]);
export type AdminUserRoleFilter = Static<typeof AdminUserRoleFilterSchema>;

export const AdminUserVerificationStatusSchema = Type.Union([
  Type.Literal('VERIFIED'),
  Type.Literal('PENDING'),
  Type.Literal('UNVERIFIED'),
]);
export type AdminUserVerificationStatus = Static<typeof AdminUserVerificationStatusSchema>;

export const AdminUserVerificationFilterSchema = Type.Union([
  AdminUserVerificationStatusSchema,
  Type.Literal('ALL'),
]);
export type AdminUserVerificationFilter = Static<typeof AdminUserVerificationFilterSchema>;

export const AdminUserEffectiveStatusSchema = Type.Union([
  Type.Literal('ACTIVE'),
  Type.Literal('SUSPENDED'),
  Type.Literal('DEACTIVATED'),
  Type.Literal('BANNED'),
]);
export type AdminUserEffectiveStatus = Static<typeof AdminUserEffectiveStatusSchema>;

export const AdminUserAccountStatusFilterSchema = Type.Union([
  AdminUserEffectiveStatusSchema,
  Type.Literal('ALL'),
]);
export type AdminUserAccountStatusFilter = Static<typeof AdminUserAccountStatusFilterSchema>;

export const AdminUserMembershipPlanSchema = Type.Union([
  Type.Literal('FREE'),
  Type.Literal('PREMIUM'),
  Type.Literal('BRAND_PREMIUM'),
]);
export type AdminUserMembershipPlan = Static<typeof AdminUserMembershipPlanSchema>;

export const AdminUserMembershipFilterSchema = Type.Union([
  AdminUserMembershipPlanSchema,
  Type.Literal('ALL'),
]);
export type AdminUserMembershipFilter = Static<typeof AdminUserMembershipFilterSchema>;

export const AdminUserSortBySchema = Type.Union([
  Type.Literal('createdAt'),
  Type.Literal('updatedAt'),
  Type.Literal('email'),
  Type.Literal('status'),
  Type.Literal('firstName'),
]);
export type AdminUserSortBy = Static<typeof AdminUserSortBySchema>;

export const AdminUserListQuerySchema = Type.Object({
  page: Type.Optional(Type.Integer({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 100, default: 20 })),
  cursor: Type.Optional(Type.String({ maxLength: 256 })),
  search: Type.Optional(Type.String({ maxLength: 160 })),
  role: Type.Optional(AdminUserRoleFilterSchema),
  verificationStatus: Type.Optional(AdminUserVerificationFilterSchema),
  accountStatus: Type.Optional(AdminUserAccountStatusFilterSchema),
  status: Type.Optional(UserStatusSchema),
  membershipPlan: Type.Optional(AdminUserMembershipFilterSchema),
  hasReports: Type.Optional(Type.Boolean()),
  hasHold: Type.Optional(Type.Boolean()),
  sortBy: Type.Optional(AdminUserSortBySchema),
  sortOrder: Type.Optional(Type.Union([Type.Literal('asc'), Type.Literal('desc')])),
});
export type AdminUserListQuery = Static<typeof AdminUserListQuerySchema>;

export const AdminUserQuerySchema = AdminUserListQuerySchema;
export type AdminUserQuery = AdminUserListQuery;

// ==============================================================================
// List Item & Response Schemas (ADM-05)
// ==============================================================================

export const AdminInternalTagSchema = Type.Object({
  tag: Type.String(),
  color: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  addedById: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  addedAt: Type.String({ format: 'date-time' }),
});
export type AdminInternalTag = Static<typeof AdminInternalTagSchema>;

export const AdminAuditNoteSchema = Type.Object({
  id: UuidSchema,
  authorId: Type.Union([UuidSchema, Type.Null()]),
  authorName: Type.String(),
  authorRole: Type.String(),
  note: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
});
export type AdminAuditNote = Static<typeof AdminAuditNoteSchema>;

export const AdminUserListItemSchema = Type.Object({
  id: UuidSchema,
  email: Type.String({ format: 'email' }),
  maskedEmail: Type.Optional(Type.String()),
  phone: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  maskedPhone: Type.Optional(Type.String()),
  firstName: Type.Union([Type.String(), Type.Null()]),
  lastName: Type.Union([Type.String(), Type.Null()]),
  displayName: Type.Optional(Type.String()),
  handle: Type.Optional(Type.String()),
  categorySubtitle: Type.Optional(Type.String()),
  cityState: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  avatarUrl: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  status: UserStatusSchema,
  effectiveStatus: Type.Optional(AdminUserEffectiveStatusSchema),
  roles: Type.Array(RoleTypeSchema),
  adminRoles: Type.Optional(Type.Array(Type.String())),
  isVerified: Type.Boolean(),
  verificationStatus: Type.Optional(AdminUserVerificationStatusSchema),
  membershipPlan: Type.Optional(AdminUserMembershipPlanSchema),
  profileCompleteness: Type.Integer(),
  totalProjects: Type.Integer(),
  reportsCount: Type.Optional(Type.Integer()),
  hasActiveHold: Type.Boolean(),
  isBanned: Type.Optional(Type.Boolean()),
  suspendedUntil: Type.Optional(Type.Union([Type.String({ format: 'date-time' }), Type.Null()])),
  adminTags: Type.Optional(Type.Array(AdminInternalTagSchema)),
  lastActiveAt: Type.Optional(Type.String({ format: 'date-time' })),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});
export type AdminUserListItem = Static<typeof AdminUserListItemSchema>;

export const AdminUserListFacetsSchema = Type.Object({
  withReportsCount: Type.Integer(),
  verifiedCount: Type.Integer(),
  suspendedCount: Type.Integer(),
  bannedCount: Type.Integer(),
});
export type AdminUserListFacets = Static<typeof AdminUserListFacetsSchema>;

export const AdminUserListResponseSchema = Type.Object({
  items: Type.Array(AdminUserListItemSchema),
  total: Type.Integer(),
  page: Type.Integer(),
  limit: Type.Integer(),
  totalPages: Type.Integer(),
  nextCursor: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  facets: Type.Optional(AdminUserListFacetsSchema),
});
export type AdminUserListResponse = Static<typeof AdminUserListResponseSchema>;

// ==============================================================================
// User Detail & Tab Schemas (ADM-06 through ADM-14)
// ==============================================================================

export const AdminUserTabKeySchema = Type.Union([
  Type.Literal('profile'),
  Type.Literal('roles'),
  Type.Literal('social'),
  Type.Literal('portfolio'),
  Type.Literal('assignments'),
  Type.Literal('reviews'),
  Type.Literal('payments'),
  Type.Literal('activity'),
  Type.Literal('reports'),
]);
export type AdminUserTabKey = Static<typeof AdminUserTabKeySchema>;

export const AdminUserProfileTabDataSchema = Type.Object({
  fullName: Type.String(),
  handle: Type.String(),
  email: Type.String(),
  emailVerified: Type.Boolean(),
  phone: Type.Union([Type.String(), Type.Null()]),
  phoneVerified: Type.Boolean(),
  location: Type.Union([Type.String(), Type.Null()]),
  languages: Type.Array(Type.String()),
  primaryCategory: Type.Union([Type.String(), Type.Null()]),
  subcategories: Type.Array(Type.String()),
  commercialPricing: Type.Union([Type.String(), Type.Null()]),
  profileCompleteness: Type.Integer(),
  registeredAt: Type.String({ format: 'date-time' }),
  authMethod: Type.String(),
  bio: Type.Union([Type.String(), Type.Null()]),
  skills: Type.Array(Type.String()),
  adminTags: Type.Array(AdminInternalTagSchema),
  adminNotes: Type.Array(AdminAuditNoteSchema),
});
export type AdminUserProfileTabData = Static<typeof AdminUserProfileTabDataSchema>;

export const AdminUserRoleEntrySchema = Type.Object({
  role: RoleTypeSchema,
  label: Type.String(),
  isPrimary: Type.Boolean(),
  activatedAt: Type.String({ format: 'date-time' }),
  method: Type.String(),
  canRemove: Type.Boolean(),
});
export type AdminUserRoleEntry = Static<typeof AdminUserRoleEntrySchema>;

export const AdminUserRolesTabResponseSchema = Type.Object({
  userId: UuidSchema,
  roles: Type.Array(AdminUserRoleEntrySchema),
  availableRolesToAdd: Type.Array(RoleTypeSchema),
  brandIsolationBlocked: Type.Boolean(),
  businessRuleNote: Type.String(),
});
export type AdminUserRolesTabResponse = Static<typeof AdminUserRolesTabResponseSchema>;

export const AdminUserSocialAccountItemSchema = Type.Object({
  id: Type.String(),
  platform: Type.String(),
  handleOrUrl: Type.String(),
  followersCount: Type.Union([Type.Integer(), Type.Null()]),
  method: Type.String(),
  verificationStatus: Type.Union([
    Type.Literal('VERIFIED'),
    Type.Literal('PENDING'),
    Type.Literal('UNVERIFIED'),
  ]),
  lastVerifiedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  rawProof: Type.Optional(Type.Any()),
});
export type AdminUserSocialAccountItem = Static<typeof AdminUserSocialAccountItemSchema>;

export const AdminUserSocialTabResponseSchema = Type.Object({
  userId: UuidSchema,
  accounts: Type.Array(AdminUserSocialAccountItemSchema),
});
export type AdminUserSocialTabResponse = Static<typeof AdminUserSocialTabResponseSchema>;

export const AdminUserPortfolioItemSchema = Type.Object({
  id: UuidSchema,
  title: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  mediaType: Type.String(),
  mimeType: Type.Union([Type.String(), Type.Null()]),
  presignedUrl: Type.Union([Type.String(), Type.Null()]),
  thumbnailUrl: Type.Union([Type.String(), Type.Null()]),
  externalUrl: Type.Union([Type.String(), Type.Null()]),
  visibility: Type.String(),
  tags: Type.Array(Type.String()),
  createdAt: Type.String({ format: 'date-time' }),
});
export type AdminUserPortfolioItem = Static<typeof AdminUserPortfolioItemSchema>;

export const AdminUserPortfolioTabResponseSchema = Type.Object({
  userId: UuidSchema,
  membershipPlan: AdminUserMembershipPlanSchema,
  items: Type.Array(AdminUserPortfolioItemSchema),
});
export type AdminUserPortfolioTabResponse = Static<typeof AdminUserPortfolioTabResponseSchema>;

export const AdminUserAssignmentRowSchema = Type.Object({
  id: UuidSchema,
  kind: Type.Union([Type.Literal('APPLICATION'), Type.Literal('POSTED')]),
  assignmentId: UuidSchema,
  title: Type.String(),
  counterparty: Type.String(),
  budgetMinor: Type.Integer(),
  currency: Type.String(),
  date: Type.String({ format: 'date-time' }),
  status: Type.String(),
});
export type AdminUserAssignmentRow = Static<typeof AdminUserAssignmentRowSchema>;

export const AdminUserAssignmentsTabResponseSchema = Type.Object({
  userId: UuidSchema,
  items: Type.Array(AdminUserAssignmentRowSchema),
});
export type AdminUserAssignmentsTabResponse = Static<typeof AdminUserAssignmentsTabResponseSchema>;

export const AdminUserReviewRowSchema = Type.Object({
  id: UuidSchema,
  reviewerName: Type.String(),
  reviewerRole: Type.String(),
  rating: Type.Integer(),
  feedback: Type.String(),
  assignmentTitle: Type.String(),
  projectId: UuidSchema,
  createdAt: Type.String({ format: 'date-time' }),
  status: Type.String(),
});
export type AdminUserReviewRow = Static<typeof AdminUserReviewRowSchema>;

export const AdminUserReviewsTabResponseSchema = Type.Object({
  userId: UuidSchema,
  averageRating: Type.Number(),
  totalReviews: Type.Integer(),
  items: Type.Array(AdminUserReviewRowSchema),
});
export type AdminUserReviewsTabResponse = Static<typeof AdminUserReviewsTabResponseSchema>;

export const AdminUserPaymentRowSchema = Type.Object({
  id: UuidSchema,
  description: Type.String(),
  amountMinor: Type.Integer(),
  currency: Type.String(),
  method: Type.String(),
  providerPaymentId: Type.Union([Type.String(), Type.Null()]),
  status: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
});
export type AdminUserPaymentRow = Static<typeof AdminUserPaymentRowSchema>;

export const AdminUserPaymentsTabResponseSchema = Type.Object({
  userId: UuidSchema,
  currentPlan: AdminUserMembershipPlanSchema,
  planStatus: Type.String(),
  nextRenewalAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  lifetimeValueMinor: Type.String(),
  transactions: Type.Array(AdminUserPaymentRowSchema),
});
export type AdminUserPaymentsTabResponse = Static<typeof AdminUserPaymentsTabResponseSchema>;

export const AdminUserActivityItemSchema = Type.Object({
  id: UuidSchema,
  userId: Type.Union([UuidSchema, Type.Null()]),
  action: Type.String(),
  entity: Type.String(),
  entityId: Type.Union([Type.String(), Type.Null()]),
  ipAddress: Type.Union([Type.String(), Type.Null()]),
  userAgent: Type.Union([Type.String(), Type.Null()]),
  metadata: Type.Optional(Type.Any()),
  createdAt: Type.String({ format: 'date-time' }),
});
export type AdminUserActivityItem = Static<typeof AdminUserActivityItemSchema>;

export const AdminUserActivityTabResponseSchema = Type.Object({
  userId: UuidSchema,
  items: Type.Array(AdminUserActivityItemSchema),
});
export type AdminUserActivityTabResponse = Static<typeof AdminUserActivityTabResponseSchema>;

export const AdminUserReportRowSchema = Type.Object({
  id: UuidSchema,
  targetContent: Type.String(),
  reporterName: Type.String(),
  reason: Type.String(),
  details: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  status: Type.String(),
});
export type AdminUserReportRow = Static<typeof AdminUserReportRowSchema>;

export const AdminUserReportsTabResponseSchema = Type.Object({
  userId: UuidSchema,
  isGoodStanding: Type.Boolean(),
  activeReportsCount: Type.Integer(),
  items: Type.Array(AdminUserReportRowSchema),
});
export type AdminUserReportsTabResponse = Static<typeof AdminUserReportsTabResponseSchema>;

export const AdminUserDetailSchema = Type.Object({
  user: AdminUserListItemSchema,
  profile: Type.Optional(Type.Any()),
  profileTab: Type.Optional(AdminUserProfileTabDataSchema),
  activityTimeline: Type.Array(
    Type.Object({
      action: Type.String(),
      entity: Type.String(),
      createdAt: Type.String({ format: 'date-time' }),
      metadata: Type.Optional(Type.Any()),
    }),
  ),
  stats: Type.Object({
    projectsCount: Type.Integer(),
    reviewsCount: Type.Integer(),
    averageRating: Type.Number(),
    lifetimeSpendOrEarningsMinor: Type.String(),
  }),
});
export type AdminUserDetail = Static<typeof AdminUserDetailSchema>;

export const AdminUserDetailsResponseSchema = AdminUserDetailSchema;
export type AdminUserDetailsResponse = AdminUserDetail;

// ==============================================================================
// Administrative Action & Governance Schemas (ADM-06..ADM-16)
// ==============================================================================

export const SuspendUserInputSchema = Type.Object({
  reason: Type.String({ minLength: 3, maxLength: 500 }),
  notes: Type.Optional(Type.String({ maxLength: 1000 })),
  durationDays: Type.Optional(
    Type.Union([Type.Integer({ minimum: 1, maximum: 365 }), Type.Null()]),
  ),
  indefinite: Type.Optional(Type.Boolean()),
  notifyUser: Type.Optional(Type.Boolean()),
  confirmUsername: Type.Optional(Type.String({ maxLength: 120 })),
});
export type SuspendUserInput = Static<typeof SuspendUserInputSchema>;

export const SuspendUserRequestSchema = SuspendUserInputSchema;
export type SuspendUserRequest = SuspendUserInput;

export const ReactivateUserRequestSchema = Type.Object({
  reason: Type.String({ minLength: 3, maxLength: 500 }),
});
export type ReactivateUserRequest = Static<typeof ReactivateUserRequestSchema>;

export const PermanentBanInputSchema = Type.Object({
  reason: Type.String({ minLength: 20, maxLength: 1000 }),
  confirmPhrase: Type.String({ minLength: 4, maxLength: 160 }),
});
export type PermanentBanInput = Static<typeof PermanentBanInputSchema>;

export const UpdateUserRolesInputSchema = Type.Object({
  role: Type.Union([
    Type.Literal('CREATOR'),
    Type.Literal('PROFESSIONAL'),
    Type.Literal('PRODUCTION_PRO'),
    Type.Literal('BRAND'),
    Type.Literal('PODCASTER'),
  ]),
  reason: Type.Optional(Type.String({ maxLength: 255 })),
});
export type UpdateUserRolesInput = Static<typeof UpdateUserRolesInputSchema>;

export const AddAdminTagInputSchema = Type.Object({
  tag: Type.String({ minLength: 1, maxLength: 48 }),
  color: Type.Optional(Type.String({ maxLength: 24 })),
});
export type AddAdminTagInput = Static<typeof AddAdminTagInputSchema>;

export const AppendAdminNoteInputSchema = Type.Object({
  note: Type.String({ minLength: 3, maxLength: 2000 }),
});
export type AppendAdminNoteInput = Static<typeof AppendAdminNoteInputSchema>;

export const SendAdminDirectMessageInputSchema = Type.Object({
  subject: Type.String({ minLength: 2, maxLength: 150 }),
  message: Type.String({ minLength: 5, maxLength: 2000 }),
});
export type SendAdminDirectMessageInput = Static<typeof SendAdminDirectMessageInputSchema>;

export const BulkUserActionInputSchema = Type.Object({
  userIds: Type.Array(UuidSchema, { minItems: 1, maxItems: 100 }),
  action: Type.Union([Type.Literal('SUSPEND'), Type.Literal('TAG'), Type.Literal('NOTIFY')]),
  reason: Type.Optional(Type.String({ minLength: 3, maxLength: 500 })),
  tag: Type.Optional(Type.String({ minLength: 1, maxLength: 48 })),
  subject: Type.Optional(Type.String({ minLength: 2, maxLength: 150 })),
  message: Type.Optional(Type.String({ minLength: 5, maxLength: 2000 })),
  durationDays: Type.Optional(
    Type.Union([Type.Integer({ minimum: 1, maximum: 365 }), Type.Null()]),
  ),
});
export type BulkUserActionInput = Static<typeof BulkUserActionInputSchema>;

export const InviteUserInputSchema = Type.Object({
  fullName: Type.String({ minLength: 2, maxLength: 120 }),
  email: Type.String({ format: 'email', maxLength: 255 }),
  role: Type.Union([
    Type.Literal('CREATOR'),
    Type.Literal('PROFESSIONAL'),
    Type.Literal('PRODUCTION_PRO'),
    Type.Literal('BRAND'),
    Type.Literal('PODCASTER'),
  ]),
  phone: Type.Optional(Type.String({ maxLength: 32 })),
  cityState: Type.Optional(Type.String({ maxLength: 120 })),
});
export type InviteUserInput = Static<typeof InviteUserInputSchema>;

export const ToggleVisibilityInputSchema = Type.Object({
  hidden: Type.Boolean(),
  reason: Type.Optional(Type.String({ maxLength: 500 })),
});
export type ToggleVisibilityInput = Static<typeof ToggleVisibilityInputSchema>;
