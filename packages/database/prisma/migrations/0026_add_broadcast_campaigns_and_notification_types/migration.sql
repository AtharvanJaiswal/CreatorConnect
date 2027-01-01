-- Add broadcast delivery tracking, extended campaign fields, and full app notification types.
-- Strictly additive & idempotent.

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'FOLLOW_REQUEST';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'FOLLOW_ACCEPTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'PAYOUT_COMPLETED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'PAYOUT_FAILED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ACCOUNT_VERIFIED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'KYC_VERIFIED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'KYC_REJECTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'APPLICATION_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'APPLICATION_SHORTLISTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'BROADCAST_ANNOUNCEMENT';

ALTER TABLE "notification_campaigns"
  ADD COLUMN IF NOT EXISTS "target_city" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "deep_link" VARCHAR(512),
  ADD COLUMN IF NOT EXISTS "delivered_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "dispatched_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "failure_breakdown" JSONB;

CREATE TABLE IF NOT EXISTS "broadcast_delivery_logs" (
  "id" UUID NOT NULL,
  "campaign_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "status" VARCHAR(32) NOT NULL,
  "error_code" VARCHAR(128),
  "delivered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "broadcast_delivery_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "broadcast_delivery_logs_campaign_id_user_id_key"
  ON "broadcast_delivery_logs"("campaign_id", "user_id");

CREATE INDEX IF NOT EXISTS "broadcast_delivery_logs_campaign_id_status_idx"
  ON "broadcast_delivery_logs"("campaign_id", "status");

CREATE INDEX IF NOT EXISTS "broadcast_delivery_logs_user_id_idx"
  ON "broadcast_delivery_logs"("user_id");

DO $$ BEGIN
  ALTER TABLE "broadcast_delivery_logs"
    ADD CONSTRAINT "broadcast_delivery_logs_campaign_id_fkey"
    FOREIGN KEY ("campaign_id") REFERENCES "notification_campaigns"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "broadcast_delivery_logs"
    ADD CONSTRAINT "broadcast_delivery_logs_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
