-- Add Instagram-style FollowStatus (PENDING / ACCEPTED) to user_follows cleanly.
-- Existing rows default to ACCEPTED with zero data loss. Strictly idempotent.

DO $$ BEGIN
  CREATE TYPE "FollowStatus" AS ENUM ('PENDING', 'ACCEPTED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "user_follows"
  ADD COLUMN IF NOT EXISTS "status" "FollowStatus" NOT NULL DEFAULT 'ACCEPTED',
  ADD COLUMN IF NOT EXISTS "accepted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX IF NOT EXISTS "user_follows_follower_id_status_idx"
  ON "user_follows"("follower_id", "status");

CREATE INDEX IF NOT EXISTS "user_follows_following_id_status_created_at_idx"
  ON "user_follows"("following_id", "status", "created_at" DESC);
