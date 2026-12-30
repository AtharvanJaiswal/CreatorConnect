-- Add LinkedIn-style PROFILE_BANNER purpose and users.banner_media_asset_id FK
-- Strictly additive & backward compatible.

ALTER TYPE "MediaUploadPurpose" ADD VALUE IF NOT EXISTS 'PROFILE_BANNER';

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "banner_media_asset_id" UUID;

DO $$ BEGIN
  ALTER TABLE "users"
    ADD CONSTRAINT "users_banner_media_asset_id_fkey"
    FOREIGN KEY ("banner_media_asset_id") REFERENCES "media_assets"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "users_banner_media_asset_id_idx"
  ON "users"("banner_media_asset_id");
