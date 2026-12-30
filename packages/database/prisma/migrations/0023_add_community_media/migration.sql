-- Additive migration for Community Media (images-only S3 media purpose & optional post image attachment)

ALTER TYPE "MediaUploadPurpose" ADD VALUE IF NOT EXISTS 'COMMUNITY_MEDIA';

ALTER TABLE "community_posts"
  ADD COLUMN IF NOT EXISTS "media_asset_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'community_posts_media_asset_id_fkey'
  ) THEN
    ALTER TABLE "community_posts"
      ADD CONSTRAINT "community_posts_media_asset_id_fkey"
      FOREIGN KEY ("media_asset_id") REFERENCES "media_assets"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "community_posts_media_asset_id_idx"
  ON "community_posts"("media_asset_id");
