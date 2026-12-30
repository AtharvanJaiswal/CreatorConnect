-- Add Firebase Cloud Messaging (FCM) push notification support, aggregation columns,
-- notification settings (quiet hours / category toggles), device tokens, and user follows.
-- Strictly additive & idempotent.

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'FOLLOW';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CHAT_MESSAGE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CHAT_MENTION';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COMMUNITY_LIKE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COMMUNITY_COMMENT';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COMMUNITY_REPLY';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COMMUNITY_POST_NEW';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_REQUEST';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'PAYOUT_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SYSTEM_ALERT';

DO $$ BEGIN
  CREATE TYPE "DevicePlatform" AS ENUM ('WEB', 'ANDROID', 'IOS');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "notifications"
  ADD COLUMN IF NOT EXISTS "entity_type" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "entity_id" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "deep_link" VARCHAR(512),
  ADD COLUMN IF NOT EXISTS "group_key" VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "actor_count" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "latest_actor_id" UUID,
  ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(64),
  ADD COLUMN IF NOT EXISTS "is_read" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill is_read for existing rows that already have read_at set
UPDATE "notifications"
SET "is_read" = true
WHERE "read_at" IS NOT NULL AND "is_read" = false;

CREATE UNIQUE INDEX IF NOT EXISTS "notifications_idempotency_key_key"
  ON "notifications"("idempotency_key");

CREATE INDEX IF NOT EXISTS "notifications_user_id_is_read_created_at_idx"
  ON "notifications"("user_id", "is_read", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "notifications_user_id_group_key_is_read_idx"
  ON "notifications"("user_id", "group_key", "is_read");

CREATE TABLE IF NOT EXISTS "notification_settings" (
  "user_id" UUID NOT NULL,
  "push_enabled" BOOLEAN NOT NULL DEFAULT true,
  "follows_enabled" BOOLEAN NOT NULL DEFAULT true,
  "chats_enabled" BOOLEAN NOT NULL DEFAULT true,
  "community_enabled" BOOLEAN NOT NULL DEFAULT true,
  "collabs_enabled" BOOLEAN NOT NULL DEFAULT true,
  "quiet_hours_enabled" BOOLEAN NOT NULL DEFAULT false,
  "quiet_hours_start" INTEGER,
  "quiet_hours_end" INTEGER,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  "muted_conversations" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_settings_pkey" PRIMARY KEY ("user_id")
);

DO $$ BEGIN
  ALTER TABLE "notification_settings"
    ADD CONSTRAINT "notification_settings_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "device_tokens" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token" VARCHAR(512) NOT NULL,
  "platform" "DevicePlatform" NOT NULL,
  "device_label" VARCHAR(120),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "device_tokens_token_key"
  ON "device_tokens"("token");

CREATE INDEX IF NOT EXISTS "device_tokens_user_id_is_active_idx"
  ON "device_tokens"("user_id", "is_active");

DO $$ BEGIN
  ALTER TABLE "device_tokens"
    ADD CONSTRAINT "device_tokens_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "user_follows" (
  "id" UUID NOT NULL,
  "follower_id" UUID NOT NULL,
  "following_id" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_follows_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "user_follows_follower_id_following_id_key"
  ON "user_follows"("follower_id", "following_id");

CREATE INDEX IF NOT EXISTS "user_follows_following_id_created_at_idx"
  ON "user_follows"("following_id", "created_at" DESC);

DO $$ BEGIN
  ALTER TABLE "user_follows"
    ADD CONSTRAINT "user_follows_follower_id_fkey"
    FOREIGN KEY ("follower_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "user_follows"
    ADD CONSTRAINT "user_follows_following_id_fkey"
    FOREIGN KEY ("following_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
