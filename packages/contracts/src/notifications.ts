import { Type, type Static } from '@sinclair/typebox';
import { UuidSchema, IsoDateTimeSchema } from '@creatorconnect/validation';
import { PublicAvatarUrlSchema } from './profiles.js';
import {
  TimestampUuidCursorSchema,
  type DecodedTimestampUuidCursor,
  encodeTimestampUuidCursor,
  decodeTimestampUuidCursor,
} from './cursor.js';

// ==============================================================================
// Enums & Literal Schemas
// ==============================================================================

export const NotificationChannelSchema = Type.Union([
  Type.Literal('IN_APP'),
  Type.Literal('PUSH'),
  Type.Literal('EMAIL'),
]);
export type NotificationChannel = Static<typeof NotificationChannelSchema>;

export const NotificationTypeSchema = Type.Union([
  Type.Literal('MESSAGE_RECEIVED'),
  Type.Literal('MESSAGE_REQUEST_RECEIVED'),
  Type.Literal('MESSAGE_REQUEST_ACCEPTED'),
  Type.Literal('MESSAGE_REQUEST_DECLINED'),
  Type.Literal('APPLICATION_ACCEPTED'),
  Type.Literal('APPLICATION_REJECTED'),
  Type.Literal('ASSIGNMENT_OFFER'),
  Type.Literal('SYSTEM_ANNOUNCEMENT'),
  Type.Literal('PROJECT_CREATED'),
  Type.Literal('DELIVERABLE_SUBMITTED'),
  Type.Literal('DELIVERABLE_APPROVED'),
  Type.Literal('REVISION_REQUESTED'),
  Type.Literal('PAYMENT_INTENT_SUCCEEDED'),
  Type.Literal('PAYMENT_INTENT_FAILED'),
  Type.Literal('ESCROW_RELEASED'),
  Type.Literal('REFUND_PROCESSED'),
  Type.Literal('DISPUTE_OPENED'),
  Type.Literal('DISPUTE_STATUS_UPDATED'),
  Type.Literal('DISPUTE_RESOLVED'),
  Type.Literal('CANCELLATION_REQUESTED'),
  Type.Literal('CANCELLATION_RESOLVED'),
  Type.Literal('REVIEW_RECEIVED'),
  Type.Literal('REVIEW_REPORTED'),
  Type.Literal('REVIEW_MODERATED'),
  Type.Literal('INVITATION_RECEIVED'),
  Type.Literal('INVITATION_ACCEPTED'),
  Type.Literal('INVITATION_DECLINED'),
  Type.Literal('INVITATION_WITHDRAWN'),
  Type.Literal('COLLAB_INTEREST_RECEIVED'),
  Type.Literal('COLLAB_INTEREST_SHORTLISTED'),
  Type.Literal('COLLAB_INTEREST_SELECTED'),
  Type.Literal('COLLAB_INTEREST_DECLINED'),
  Type.Literal('COLLAB_REQUEST_FILLED'),
  Type.Literal('COLLAB_REQUEST_CLOSED'),
  Type.Literal('COLLAB_REQUEST_CANCELLED'),
  Type.Literal('FOLLOW'),
  Type.Literal('FOLLOW_REQUEST'),
  Type.Literal('FOLLOW_ACCEPTED'),
  Type.Literal('CHAT_MESSAGE'),
  Type.Literal('CHAT_MENTION'),
  Type.Literal('COMMUNITY_LIKE'),
  Type.Literal('COMMUNITY_COMMENT'),
  Type.Literal('COMMUNITY_REPLY'),
  Type.Literal('COMMUNITY_POST_NEW'),
  Type.Literal('COLLAB_REQUEST'),
  Type.Literal('COLLAB_ACCEPTED'),
  Type.Literal('PAYOUT_UPDATED'),
  Type.Literal('PAYOUT_COMPLETED'),
  Type.Literal('PAYOUT_FAILED'),
  Type.Literal('ACCOUNT_VERIFIED'),
  Type.Literal('KYC_VERIFIED'),
  Type.Literal('KYC_REJECTED'),
  Type.Literal('APPLICATION_SUBMITTED'),
  Type.Literal('APPLICATION_SHORTLISTED'),
  Type.Literal('BROADCAST_ANNOUNCEMENT'),
  Type.Literal('SYSTEM_ALERT'),
]);
export type NotificationType = Static<typeof NotificationTypeSchema>;

export const DevicePlatformSchema = Type.Union([
  Type.Literal('WEB'),
  Type.Literal('ANDROID'),
  Type.Literal('IOS'),
]);
export type DevicePlatform = Static<typeof DevicePlatformSchema>;

// ==============================================================================
// Notification Cursor Helpers (Reusing canonical Timestamp-UUID cursor codec)
// ==============================================================================

export const NotificationCursorSchema = TimestampUuidCursorSchema;
export type NotificationCursor = Static<typeof NotificationCursorSchema>;

export type DecodedNotificationCursor = DecodedTimestampUuidCursor;

export function encodeNotificationCursor(createdAt: Date | string, id: string): string {
  return encodeTimestampUuidCursor(createdAt, id, 'notification');
}

export function decodeNotificationCursor(cursor: string): DecodedNotificationCursor | null {
  return decodeTimestampUuidCursor(cursor);
}

// ==============================================================================
// DTO Schemas
// ==============================================================================

export const NotificationItemSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  eventId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  type: NotificationTypeSchema,
  title: Type.String({ minLength: 1, maxLength: 150 }),
  body: Type.String(),
  entityType: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  entityId: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  deepLink: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  groupKey: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  actorCount: Type.Optional(Type.Integer({ minimum: 1 })),
  latestActorId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  actorAvatarUrl: Type.Optional(PublicAvatarUrlSchema),
  isRead: Type.Optional(Type.Boolean()),
  data: Type.Optional(Type.Union([Type.Record(Type.String(), Type.Unknown()), Type.Null()])),
  readAt: Type.Union([IsoDateTimeSchema, Type.Null()]),
  createdAt: IsoDateTimeSchema,
  updatedAt: Type.Optional(IsoDateTimeSchema),
});
export type NotificationItem = Static<typeof NotificationItemSchema>;

export const ListNotificationsQuerySchema = Type.Object({
  cursor: Type.Optional(NotificationCursorSchema),
  limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, default: 20 })),
  unreadOnly: Type.Optional(Type.Boolean({ default: false })),
});
export type ListNotificationsQuery = Static<typeof ListNotificationsQuerySchema>;

export const ListNotificationsResponseSchema = Type.Object({
  items: Type.Array(NotificationItemSchema),
  nextCursor: Type.Union([Type.String(), Type.Null()]),
  hasMore: Type.Boolean(),
  unreadCount: Type.Integer({ minimum: 0 }),
});
export type ListNotificationsResponse = Static<typeof ListNotificationsResponseSchema>;

export const MarkNotificationReadParamsSchema = Type.Object({
  id: UuidSchema,
});
export type MarkNotificationReadParams = Static<typeof MarkNotificationReadParamsSchema>;

export const MarkAllNotificationsReadResponseSchema = Type.Object({
  success: Type.Boolean(),
  count: Type.Integer({ minimum: 0 }),
});
export type MarkAllNotificationsReadResponse = Static<
  typeof MarkAllNotificationsReadResponseSchema
>;

export const NotificationPreferenceItemSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  type: NotificationTypeSchema,
  channel: NotificationChannelSchema,
  enabled: Type.Boolean(),
});
export type NotificationPreferenceItem = Static<typeof NotificationPreferenceItemSchema>;

export const ListNotificationPreferencesResponseSchema = Type.Object({
  items: Type.Array(NotificationPreferenceItemSchema),
});
export type ListNotificationPreferencesResponse = Static<
  typeof ListNotificationPreferencesResponseSchema
>;

export const UpdateNotificationPreferenceItemSchema = Type.Object({
  type: NotificationTypeSchema,
  channel: NotificationChannelSchema,
  enabled: Type.Boolean(),
});
export type UpdateNotificationPreferenceItem = Static<
  typeof UpdateNotificationPreferenceItemSchema
>;

export const UpdateNotificationPreferencesInputSchema = Type.Object({
  preferences: Type.Array(UpdateNotificationPreferenceItemSchema, { minItems: 1, maxItems: 20 }),
});
export type UpdateNotificationPreferencesInput = Static<
  typeof UpdateNotificationPreferencesInputSchema
>;

export const UpdateNotificationPreferencesResponseSchema = Type.Object({
  items: Type.Array(NotificationPreferenceItemSchema),
});
export type UpdateNotificationPreferencesResponse = Static<
  typeof UpdateNotificationPreferencesResponseSchema
>;

// ==============================================================================
// FCM Device Tokens & Unified Settings Schemas
// ==============================================================================

export const RegisterDeviceTokenInputSchema = Type.Object({
  token: Type.String({ minLength: 10, maxLength: 512 }),
  platform: DevicePlatformSchema,
  deviceLabel: Type.Optional(Type.Union([Type.String({ maxLength: 120 }), Type.Null()])),
});
export type RegisterDeviceTokenInput = Static<typeof RegisterDeviceTokenInputSchema>;

export const DeviceTokenResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  token: Type.String(),
  platform: DevicePlatformSchema,
  deviceLabel: Type.Union([Type.String(), Type.Null()]),
  isActive: Type.Boolean(),
  lastSeenAt: IsoDateTimeSchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type DeviceTokenResponse = Static<typeof DeviceTokenResponseSchema>;

export const UnregisterDeviceTokenParamsSchema = Type.Object({
  token: Type.String({ minLength: 1, maxLength: 512 }),
});
export type UnregisterDeviceTokenParams = Static<typeof UnregisterDeviceTokenParamsSchema>;

export const UnregisterDeviceTokenResponseSchema = Type.Object({
  deleted: Type.Boolean(),
  token: Type.String(),
});
export type UnregisterDeviceTokenResponse = Static<typeof UnregisterDeviceTokenResponseSchema>;

export const NotificationSettingsResponseSchema = Type.Object({
  userId: UuidSchema,
  pushEnabled: Type.Boolean(),
  followsEnabled: Type.Boolean(),
  chatsEnabled: Type.Boolean(),
  communityEnabled: Type.Boolean(),
  collabsEnabled: Type.Boolean(),
  quietHoursEnabled: Type.Boolean(),
  quietHoursStart: Type.Union([Type.Integer({ minimum: 0, maximum: 1439 }), Type.Null()]),
  quietHoursEnd: Type.Union([Type.Integer({ minimum: 0, maximum: 1439 }), Type.Null()]),
  timezone: Type.String({ minLength: 1, maxLength: 64 }),
  mutedConversations: Type.Array(Type.String()),
  updatedAt: IsoDateTimeSchema,
});
export type NotificationSettingsResponse = Static<typeof NotificationSettingsResponseSchema>;

export const UpdateNotificationSettingsInputSchema = Type.Object({
  pushEnabled: Type.Optional(Type.Boolean()),
  followsEnabled: Type.Optional(Type.Boolean()),
  chatsEnabled: Type.Optional(Type.Boolean()),
  communityEnabled: Type.Optional(Type.Boolean()),
  collabsEnabled: Type.Optional(Type.Boolean()),
  quietHoursEnabled: Type.Optional(Type.Boolean()),
  quietHoursStart: Type.Optional(
    Type.Union([Type.Integer({ minimum: 0, maximum: 1439 }), Type.Null()]),
  ),
  quietHoursEnd: Type.Optional(
    Type.Union([Type.Integer({ minimum: 0, maximum: 1439 }), Type.Null()]),
  ),
  timezone: Type.Optional(Type.String({ minLength: 1, maxLength: 64 })),
  mutedConversations: Type.Optional(Type.Array(UuidSchema, { maxItems: 200 })),
});
export type UpdateNotificationSettingsInput = Static<typeof UpdateNotificationSettingsInputSchema>;

export const NotificationIntentPayloadSchema = Type.Object({
  recipientId: UuidSchema,
  actorId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  actorName: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  type: NotificationTypeSchema,
  title: Type.Optional(Type.String({ minLength: 1, maxLength: 150 })),
  body: Type.Optional(Type.String()),
  entityType: Type.Optional(Type.Union([Type.String({ maxLength: 64 }), Type.Null()])),
  entityId: Type.Optional(Type.Union([Type.String({ maxLength: 64 }), Type.Null()])),
  conversationId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  deepLink: Type.Optional(Type.Union([Type.String({ maxLength: 512 }), Type.Null()])),
  entityTitle: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  preview: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  bucketTimestamp: Type.Optional(Type.Union([Type.String(), Type.Number()])),
  data: Type.Optional(Type.Union([Type.Record(Type.String(), Type.Unknown()), Type.Null()])),
});
export type NotificationIntentPayload = Static<typeof NotificationIntentPayloadSchema>;

// ==============================================================================
// Error Codes & Constants
// ==============================================================================

export const NotificationErrorCode = {
  NOTIFICATION_NOT_FOUND: 'NOTIFICATION_NOT_FOUND',
  INVALID_NOTIFICATION_CURSOR: 'INVALID_NOTIFICATION_CURSOR',
  NOTIFICATION_ACCESS_DENIED: 'NOTIFICATION_ACCESS_DENIED',
  INVALID_NOTIFICATION_PREFERENCE: 'INVALID_NOTIFICATION_PREFERENCE',
} as const;
export type NotificationErrorCode =
  (typeof NotificationErrorCode)[keyof typeof NotificationErrorCode];
