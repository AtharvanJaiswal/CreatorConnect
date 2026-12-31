import { Type, type Static } from '@sinclair/typebox';
import { IsoDateTimeSchema, UuidSchema } from '@creatorconnect/validation';

export const TargetRoleSchema = Type.Union([
  Type.Literal('CREATOR'),
  Type.Literal('BRAND'),
  Type.Literal('BOTH'),
]);
export type TargetRole = Static<typeof TargetRoleSchema>;

export const FeatureValueTypeSchema = Type.Union([
  Type.Literal('BOOLEAN'),
  Type.Literal('INTEGER_LIMIT'),
  Type.Literal('STRING_ENUM'),
]);
export type FeatureValueType = Static<typeof FeatureValueTypeSchema>;

export const EntitlementScopeSchema = Type.Union([
  Type.Literal('FREE_DEFAULT'),
  Type.Literal('PLAN_OVERRIDE'),
]);
export type EntitlementScope = Static<typeof EntitlementScopeSchema>;

export const EntitlementSourceSchema = Type.Union([
  Type.Literal('USER_OVERRIDE'),
  Type.Literal('ACTIVE_PLAN'),
  Type.Literal('FREE_DEFAULT'),
  Type.Literal('FEATURE_DEFINITION_DEFAULT'),
]);
export type EntitlementSource = Static<typeof EntitlementSourceSchema>;

export const UsagePeriodSchema = Type.Union([
  Type.Literal('DAILY'),
  Type.Literal('MONTHLY'),
  Type.Literal('LIFETIME'),
]);
export type UsagePeriod = Static<typeof UsagePeriodSchema>;

export const ResolvedFeatureEntitlementSchema = Type.Object({
  featureKey: Type.String(),
  name: Type.String(),
  module: Type.String(),
  valueType: FeatureValueTypeSchema,
  rawValue: Type.String(),
  typedValue: Type.Union([Type.Boolean(), Type.Integer(), Type.String()]),
  source: EntitlementSourceSchema,
  usedCount: Type.Optional(Type.Integer()),
  remainingCount: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  expiresAt: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
});
export type ResolvedFeatureEntitlement = Static<typeof ResolvedFeatureEntitlementSchema>;

export const MyEntitlementsResponseSchema = Type.Object({
  userId: UuidSchema,
  subscription: Type.Union([
    Type.Object({
      id: UuidSchema,
      planCode: Type.String(),
      planName: Type.String(),
      status: Type.String(),
      currentPeriodEnd: IsoDateTimeSchema,
      graceEndsAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
    }),
    Type.Null(),
  ]),
  features: Type.Record(Type.String(), ResolvedFeatureEntitlementSchema),
  resolvedAt: IsoDateTimeSchema,
});
export type MyEntitlementsResponse = Static<typeof MyEntitlementsResponseSchema>;

export const FeatureDefinitionDtoSchema = Type.Object({
  key: Type.String(),
  name: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  module: Type.String(),
  valueType: FeatureValueTypeSchema,
  defaultValue: Type.String(),
  isActive: Type.Boolean(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type FeatureDefinitionDto = Static<typeof FeatureDefinitionDtoSchema>;

export const PlanEntitlementDtoSchema = Type.Object({
  id: UuidSchema,
  scope: EntitlementScopeSchema,
  planVersionId: Type.Union([UuidSchema, Type.Null()]),
  featureKey: Type.String(),
  targetRole: TargetRoleSchema,
  value: Type.String(),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type PlanEntitlementDto = Static<typeof PlanEntitlementDtoSchema>;

export const UpdateFreeDefaultEntitlementsInputSchema = Type.Object({
  items: Type.Array(
    Type.Object({
      featureKey: Type.String({ minLength: 2, maxLength: 64 }),
      value: Type.String({ minLength: 1, maxLength: 128 }),
      targetRole: Type.Optional(TargetRoleSchema),
    }),
    { minItems: 1 },
  ),
  reason: Type.Optional(Type.String({ minLength: 1, maxLength: 500 })),
});
export type UpdateFreeDefaultEntitlementsInput = Static<
  typeof UpdateFreeDefaultEntitlementsInputSchema
>;

export const UpsertUserEntitlementOverrideInputSchema = Type.Object({
  featureKey: Type.String({ minLength: 2, maxLength: 64 }),
  value: Type.String({ minLength: 1, maxLength: 128 }),
  reason: Type.String({ minLength: 1, maxLength: 500 }),
  expiresAt: Type.Optional(Type.Union([IsoDateTimeSchema, Type.Null()])),
});
export type UpsertUserEntitlementOverrideInput = Static<
  typeof UpsertUserEntitlementOverrideInputSchema
>;

export const UserEntitlementOverrideDtoSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  featureKey: Type.String(),
  value: Type.String(),
  reason: Type.String(),
  grantedBy: UuidSchema,
  expiresAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type UserEntitlementOverrideDto = Static<typeof UserEntitlementOverrideDtoSchema>;

export const EntitlementBlockedDetailsSchema = Type.Object({
  code: Type.Literal('ENTITLEMENT_REQUIRED'),
  featureKey: Type.String(),
  currentUsage: Type.Optional(Type.Integer()),
  limit: Type.Optional(Type.Union([Type.Integer(), Type.Boolean(), Type.String()])),
  upgradePrompt: Type.String(),
});
export type EntitlementBlockedDetails = Static<typeof EntitlementBlockedDetailsSchema>;
