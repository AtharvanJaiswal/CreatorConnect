-- Phase 1 AWS S3 Profile Avatar & Portfolio Media Additive Schema Extension
-- Strictly additive & backward compatible with existing 0001-0015 records.

DO $$ BEGIN
  CREATE TYPE "MediaUploadPurpose" AS ENUM ('PROFILE_AVATAR', 'PORTFOLIO_IMAGE', 'DELIVERABLE', 'GENERAL');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "MediaProcessingStage" AS ENUM ('UPLOADING', 'SCANNING', 'PROCESSING', 'READY', 'REJECTED', 'FAILED', 'DELETED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "ObjectStorageProviderType" AS ENUM ('S3', 'R2', 'MOCK');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "media_assets"
  ADD COLUMN IF NOT EXISTS "purpose" "MediaUploadPurpose" NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN IF NOT EXISTS "processing_stage" "MediaProcessingStage" NOT NULL DEFAULT 'UPLOADING',
  ADD COLUMN IF NOT EXISTS "storage_provider" "ObjectStorageProviderType" NOT NULL DEFAULT 'S3',
  ADD COLUMN IF NOT EXISTS "target_entity_id" UUID,
  ADD COLUMN IF NOT EXISTS "checksum_sha256" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "quarantine_key" VARCHAR(512),
  ADD COLUMN IF NOT EXISTS "failure_reason" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3);

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "avatar_media_id" UUID;

DO $$ BEGIN
  ALTER TABLE "users"
    ADD CONSTRAINT "users_avatar_media_id_fkey"
    FOREIGN KEY ("avatar_media_id") REFERENCES "media_assets"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "media_assets_user_id_purpose_status_idx"
  ON "media_assets"("user_id", "purpose", "status");

CREATE INDEX IF NOT EXISTS "users_avatar_media_id_idx"
  ON "users"("avatar_media_id");
