-- 0020_report_block_and_image_compression
-- Additive, non-destructive migration for Report & Block in Chat + Automatic Backend Image Compression:
-- 1. Optional conversation_id context on reports for chat moderation triage
-- 2. Image compression provenance columns (was_compressed, original_byte_size) on media_assets

-- 1. Additive Report.conversation_id with safe ON DELETE SET NULL FK & index
ALTER TABLE "reports"
  ADD COLUMN IF NOT EXISTS "conversation_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'reports_conversation_id_fkey'
  ) THEN
    ALTER TABLE "reports"
      ADD CONSTRAINT "reports_conversation_id_fkey"
      FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "reports_conversation_id_idx"
  ON "reports"("conversation_id");

-- 2. Additive MediaAsset compression metadata columns
ALTER TABLE "media_assets"
  ADD COLUMN IF NOT EXISTS "was_compressed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "original_byte_size" INTEGER;

-- Rollback notes (manual, non-destructive if needed before writes depend on columns):
-- DROP INDEX IF EXISTS "reports_conversation_id_idx";
-- ALTER TABLE "reports" DROP CONSTRAINT IF EXISTS "reports_conversation_id_fkey";
-- ALTER TABLE "reports" DROP COLUMN IF EXISTS "conversation_id";
-- ALTER TABLE "media_assets" DROP COLUMN IF EXISTS "original_byte_size", DROP COLUMN IF EXISTS "was_compressed";
