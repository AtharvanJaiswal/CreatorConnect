-- 0019_upgrade_chat_reliability_and_features
-- Additive, non-destructive migration for CreatorConnect Messaging / Chat upgrades:
-- 1. CHAT_ATTACHMENT media purpose
-- 2. User online presence & read-receipt privacy preferences + last_seen_at
-- 3. Conversation request_status lifecycle, inbox preview metadata, and composite inbox index
-- 4. Participant last_delivered_at & last_read_at receipt timestamps
-- 5. MessageAttachment media metadata columns & ordering index

-- 1. Extend MediaUploadPurpose enum
ALTER TYPE "MediaUploadPurpose" ADD VALUE IF NOT EXISTS 'CHAT_ATTACHMENT';

-- 2. Create ConversationRequestStatus enum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ConversationRequestStatus') THEN
    CREATE TYPE "ConversationRequestStatus" AS ENUM ('NONE', 'REQUEST_PENDING', 'ACCEPTED', 'DECLINED');
  END IF;
END $$;

-- 3. Additive User columns for presence & messaging privacy
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "last_seen_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "show_online_status" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "read_receipts_enabled" BOOLEAN NOT NULL DEFAULT true;

-- 4. Additive Conversation columns for inbox previews & request state machine
ALTER TABLE "conversations"
  ADD COLUMN IF NOT EXISTS "last_message_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_message_preview" VARCHAR(200),
  ADD COLUMN IF NOT EXISTS "last_message_sender_id" UUID,
  ADD COLUMN IF NOT EXISTS "request_status" "ConversationRequestStatus" NOT NULL DEFAULT 'ACCEPTED',
  ADD COLUMN IF NOT EXISTS "initiated_by_id" UUID,
  ADD COLUMN IF NOT EXISTS "responded_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "request_message_count" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "conversations_deleted_at_request_status_last_message_at_id_idx"
  ON "conversations"("deleted_at", "request_status", "last_message_at" DESC, "id" DESC);

-- 5. Additive ConversationParticipant receipt timestamp columns
ALTER TABLE "conversation_participants"
  ADD COLUMN IF NOT EXISTS "last_delivered_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_read_at" TIMESTAMP(3);

-- 6. Additive MessageAttachment metadata columns
ALTER TABLE "message_attachments"
  ADD COLUMN IF NOT EXISTS "position" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "media_type" "MediaType",
  ADD COLUMN IF NOT EXISTS "mime_type" VARCHAR(100),
  ADD COLUMN IF NOT EXISTS "size_bytes" INTEGER,
  ADD COLUMN IF NOT EXISTS "width" INTEGER,
  ADD COLUMN IF NOT EXISTS "height" INTEGER,
  ADD COLUMN IF NOT EXISTS "duration_ms" INTEGER;

CREATE INDEX IF NOT EXISTS "message_attachments_message_id_position_idx"
  ON "message_attachments"("message_id", "position");

-- 7. Non-destructive backfill of last_message_at / last_message_preview / last_message_sender_id
WITH latest_messages AS (
  SELECT
    m."conversation_id",
    m."sender_id",
    m."created_at",
    LEFT(m."content", 200) AS preview,
    ROW_NUMBER() OVER (PARTITION BY m."conversation_id" ORDER BY m."sequence" DESC) AS rn
  FROM "messages" m
  WHERE m."deleted_at" IS NULL
)
UPDATE "conversations" c
SET
  "last_message_at" = COALESCE(c."last_message_at", lm."created_at"),
  "last_message_preview" = COALESCE(c."last_message_preview", lm.preview),
  "last_message_sender_id" = COALESCE(c."last_message_sender_id", lm."sender_id")
FROM latest_messages lm
WHERE lm."conversation_id" = c."id"
  AND lm.rn = 1
  AND c."last_message_at" IS NULL;

-- 8. Non-destructive backfill of message_attachments metadata from media_assets
UPDATE "message_attachments" ma
SET
  "media_type" = COALESCE(ma."media_type", a."media_type"),
  "mime_type" = COALESCE(ma."mime_type", a."mime_type"),
  "size_bytes" = COALESCE(ma."size_bytes", a."byte_size"),
  "width" = COALESCE(ma."width", a."width"),
  "height" = COALESCE(ma."height", a."height"),
  "duration_ms" = COALESCE(ma."duration_ms", CASE WHEN a."duration_sec" IS NOT NULL THEN a."duration_sec" * 1000 ELSE NULL END)
FROM "media_assets" a
WHERE ma."media_asset_id" = a."id"
  AND (ma."media_type" IS NULL OR ma."mime_type" IS NULL OR ma."size_bytes" IS NULL);

-- Rollback Notes (Manual Recovery Only - preserves existing conversations/messages):
-- DROP INDEX IF EXISTS "message_attachments_message_id_position_idx";
-- ALTER TABLE "message_attachments"
--   DROP COLUMN IF EXISTS "duration_ms",
--   DROP COLUMN IF EXISTS "height",
--   DROP COLUMN IF EXISTS "width",
--   DROP COLUMN IF EXISTS "size_bytes",
--   DROP COLUMN IF EXISTS "mime_type",
--   DROP COLUMN IF EXISTS "media_type",
--   DROP COLUMN IF EXISTS "position";
-- ALTER TABLE "conversation_participants"
--   DROP COLUMN IF EXISTS "last_read_at",
--   DROP COLUMN IF EXISTS "last_delivered_at";
-- DROP INDEX IF EXISTS "conversations_deleted_at_request_status_last_message_at_id_idx";
-- ALTER TABLE "conversations"
--   DROP COLUMN IF EXISTS "request_message_count",
--   DROP COLUMN IF EXISTS "responded_at",
--   DROP COLUMN IF EXISTS "initiated_by_id",
--   DROP COLUMN IF EXISTS "request_status",
--   DROP COLUMN IF EXISTS "last_message_sender_id",
--   DROP COLUMN IF EXISTS "last_message_preview",
--   DROP COLUMN IF EXISTS "last_message_at";
-- ALTER TABLE "users"
--   DROP COLUMN IF EXISTS "read_receipts_enabled",
--   DROP COLUMN IF EXISTS "show_online_status",
--   DROP COLUMN IF EXISTS "last_seen_at";
-- DROP TYPE IF EXISTS "ConversationRequestStatus";
