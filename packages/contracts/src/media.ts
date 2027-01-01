import { Type, type Static } from '@sinclair/typebox';
import { UuidSchema, IsoDateTimeSchema } from '@creatorconnect/validation';

export const MediaTypeSchema = Type.Union([
  Type.Literal('IMAGE'),
  Type.Literal('AUDIO'),
  Type.Literal('DOCUMENT'),
]);
export type MediaType = Static<typeof MediaTypeSchema>;

export const MediaAssetStatusSchema = Type.Union([
  Type.Literal('QUARANTINED'),
  Type.Literal('PENDING_SCAN'),
  Type.Literal('ACTIVE'),
  Type.Literal('REJECTED_INVALID'),
  Type.Literal('DELETED'),
]);
export type MediaAssetStatus = Static<typeof MediaAssetStatusSchema>;

export const MediaUploadPurposeSchema = Type.Union([
  Type.Literal('PROFILE_AVATAR'),
  Type.Literal('PROFILE_BANNER'),
  Type.Literal('PORTFOLIO_IMAGE'),
  Type.Literal('DELIVERABLE'),
  Type.Literal('CHAT_ATTACHMENT'),
  Type.Literal('COLLABORATION_ATTACHMENT'),
  Type.Literal('COMMUNITY_MEDIA'),
  Type.Literal('GENERAL'),
]);
export type MediaUploadPurpose = Static<typeof MediaUploadPurposeSchema>;

export const MediaProcessingStageSchema = Type.Union([
  Type.Literal('UPLOADING'),
  Type.Literal('SCANNING'),
  Type.Literal('PROCESSING'),
  Type.Literal('READY'),
  Type.Literal('REJECTED'),
  Type.Literal('FAILED'),
  Type.Literal('DELETED'),
]);
export type MediaProcessingStage = Static<typeof MediaProcessingStageSchema>;

export const ObjectStorageProviderSchema = Type.Union([
  Type.Literal('S3'),
  Type.Literal('R2'),
  Type.Literal('MOCK'),
]);
export type ObjectStorageProviderType = Static<typeof ObjectStorageProviderSchema>;

export const ExternalMediaProviderSchema = Type.Union([
  Type.Literal('YOUTUBE'),
  Type.Literal('VIMEO'),
  Type.Literal('GOOGLE_DRIVE'),
  Type.Literal('DROPBOX'),
  Type.Literal('OTHER'),
]);
export type ExternalMediaProviderContract = Static<typeof ExternalMediaProviderSchema>;

export const ExternalMediaLinkSchema = Type.Object({
  url: Type.String({ minLength: 8, maxLength: 1024 }),
  provider: ExternalMediaProviderSchema,
  title: Type.Optional(Type.Union([Type.String({ maxLength: 160 }), Type.Null()])),
});
export type ExternalMediaLink = Static<typeof ExternalMediaLinkSchema>;

export const RequestUploadUrlInputSchema = Type.Object({
  originalName: Type.String({ minLength: 1, maxLength: 255 }),
  mimeType: Type.String({ minLength: 3, maxLength: 100 }),
  byteSize: Type.Integer({ minimum: 1, maximum: 524288000 }), // 500MB max
  mediaType: MediaTypeSchema,
  purpose: Type.Optional(MediaUploadPurposeSchema),
  portfolioId: Type.Optional(UuidSchema),
  checksumSha256: Type.Optional(
    Type.String({
      minLength: 64,
      maxLength: 64,
      pattern: '^[a-fA-F0-9]{64}$',
    }),
  ),
});
export type RequestUploadUrlInput = Static<typeof RequestUploadUrlInputSchema>;

export const RequestUploadUrlResponseSchema = Type.Object({
  assetId: UuidSchema,
  uploadUrl: Type.String(),
  storageKey: Type.String(),
  expiresAt: IsoDateTimeSchema,
});
export type RequestUploadUrlResponse = Static<typeof RequestUploadUrlResponseSchema>;

export const InitiateMediaUploadInputSchema = Type.Object({
  originalName: Type.String({ minLength: 1, maxLength: 255 }),
  mimeType: Type.String({ minLength: 3, maxLength: 100 }),
  byteSize: Type.Integer({ minimum: 1, maximum: 524288000 }),
  mediaType: Type.Optional(MediaTypeSchema),
  purpose: MediaUploadPurposeSchema,
  portfolioId: Type.Optional(UuidSchema),
  checksumSha256: Type.Optional(
    Type.String({
      minLength: 64,
      maxLength: 64,
      pattern: '^[a-fA-F0-9]{64}$',
    }),
  ),
});
export type InitiateMediaUploadInput = Static<typeof InitiateMediaUploadInputSchema>;

export const InitiateMediaUploadResponseSchema = Type.Object({
  uploadId: UuidSchema,
  assetId: UuidSchema,
  uploadUrl: Type.String(),
  method: Type.Literal('PUT'),
  requiredHeaders: Type.Record(Type.String(), Type.String()),
  storageKey: Type.String(),
  expiresAt: IsoDateTimeSchema,
  purpose: MediaUploadPurposeSchema,
  status: MediaProcessingStageSchema,
  dbStatus: MediaAssetStatusSchema,
  expiresInSeconds: Type.Optional(Type.Integer()),
});
export type InitiateMediaUploadResponse = Static<typeof InitiateMediaUploadResponseSchema>;

export const ConfirmUploadInputSchema = Type.Object({
  assetId: UuidSchema,
  checksumSha256: Type.Optional(
    Type.String({
      minLength: 64,
      maxLength: 64,
      pattern: '^[a-fA-F0-9]{64}$',
    }),
  ),
});
export type ConfirmUploadInput = Static<typeof ConfirmUploadInputSchema>;

export const CompleteMediaUploadInputSchema = Type.Object({
  checksumSha256: Type.Optional(
    Type.String({
      minLength: 64,
      maxLength: 64,
      pattern: '^[a-fA-F0-9]{64}$',
    }),
  ),
});
export type CompleteMediaUploadInput = Static<typeof CompleteMediaUploadInputSchema>;

export const MediaUploadParamsSchema = Type.Object({
  uploadId: UuidSchema,
});
export type MediaUploadParams = Static<typeof MediaUploadParamsSchema>;

export const MediaIdParamsSchema = Type.Object({
  mediaId: UuidSchema,
});
export type MediaIdParams = Static<typeof MediaIdParamsSchema>;

export const MediaAssetResponseSchema = Type.Object({
  id: UuidSchema,
  userId: UuidSchema,
  storageKey: Type.String(),
  thumbnailKey: Type.Union([Type.String(), Type.Null()]),
  previewKey: Type.Union([Type.String(), Type.Null()]),
  originalName: Type.String(),
  mimeType: Type.String(),
  byteSize: Type.Integer(),
  mediaType: MediaTypeSchema,
  status: MediaAssetStatusSchema,
  purpose: Type.Optional(MediaUploadPurposeSchema),
  processingStage: Type.Optional(MediaProcessingStageSchema),
  storageProvider: Type.Optional(ObjectStorageProviderSchema),
  targetEntityId: Type.Optional(Type.Union([UuidSchema, Type.Null()])),
  checksumSha256: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  failureReason: Type.Optional(Type.Union([Type.String(), Type.Null()])),
  width: Type.Union([Type.Integer(), Type.Null()]),
  height: Type.Union([Type.Integer(), Type.Null()]),
  durationSec: Type.Union([Type.Integer(), Type.Null()]),
  wasCompressed: Type.Optional(Type.Boolean()),
  originalByteSize: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  url: Type.Union([Type.String(), Type.Null()]),
  thumbnailUrl: Type.Union([Type.String(), Type.Null()]),
  previewUrl: Type.Union([Type.String(), Type.Null()]),
  cacheTtlSeconds: Type.Optional(Type.Union([Type.Integer(), Type.Null()])),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type MediaAssetResponse = Static<typeof MediaAssetResponseSchema>;

export const InitiateProfileBannerUploadInputSchema = Type.Object({
  originalName: Type.String({ minLength: 1, maxLength: 255 }),
  mimeType: Type.Union([
    Type.Literal('image/jpeg'),
    Type.Literal('image/png'),
    Type.Literal('image/webp'),
  ]),
  byteSize: Type.Integer({ minimum: 1, maximum: 8 * 1024 * 1024 }),
  checksumSha256: Type.Optional(
    Type.String({
      minLength: 64,
      maxLength: 64,
      pattern: '^[a-fA-F0-9]{64}$',
    }),
  ),
});
export type InitiateProfileBannerUploadInput = Static<
  typeof InitiateProfileBannerUploadInputSchema
>;

export const DeleteProfileBannerResponseSchema = Type.Object({
  deleted: Type.Boolean(),
  mediaId: Type.Union([UuidSchema, Type.Null()]),
  bannerMediaAssetId: Type.Null(),
  bannerUrl: Type.Null(),
});
export type DeleteProfileBannerResponse = Static<typeof DeleteProfileBannerResponseSchema>;

export const DeleteMediaResponseSchema = Type.Object({
  mediaId: UuidSchema,
  status: MediaAssetStatusSchema,
  processingStage: MediaProcessingStageSchema,
  deleted: Type.Boolean(),
});
export type DeleteMediaResponse = Static<typeof DeleteMediaResponseSchema>;
