-- Social Account Linking & Creator Verification (YouTube / Instagram)
-- Strictly additive migration with partial unique anti-impersonation indexes.

DO $$ BEGIN
  CREATE TYPE "SocialPlatform" AS ENUM ('INSTAGRAM', 'YOUTUBE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SocialVerificationMethod" AS ENUM ('OAUTH', 'CODE_IN_BIO');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "SocialVerificationStatus" AS ENUM (
    'UNVERIFIED',
    'CODE_ISSUED',
    'PENDING_REVIEW',
    'VERIFIED',
    'REJECTED',
    'EXPIRED'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS "social_accounts" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "platform" "SocialPlatform" NOT NULL,
  "platform_user_id" VARCHAR(128),
  "handle" VARCHAR(128) NOT NULL,
  "normalized_handle" VARCHAR(128) NOT NULL,
  "display_name" VARCHAR(200),
  "profile_url" VARCHAR(512),
  "avatar_url" VARCHAR(512),
  "account_type" VARCHAR(64),
  "followers_count" INTEGER,
  "media_count" INTEGER,
  "view_count" BIGINT,
  "verification_method" "SocialVerificationMethod",
  "verification_status" "SocialVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
  "encrypted_access_token" TEXT,
  "encrypted_refresh_token" TEXT,
  "token_expires_at" TIMESTAMP(3),
  "token_scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "verified_at" TIMESTAMP(3),
  "last_synced_at" TIMESTAMP(3),
  "cooldown_until" TIMESTAMP(3),
  "rejection_reason" VARCHAR(500),
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_accounts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "social_accounts_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "social_verifications" (
  "id" UUID NOT NULL,
  "social_account_id" UUID,
  "user_id" UUID NOT NULL,
  "platform" "SocialPlatform" NOT NULL,
  "method" "SocialVerificationMethod" NOT NULL,
  "status" "SocialVerificationStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "submitted_handle" VARCHAR(128) NOT NULL,
  "normalized_handle" VARCHAR(128) NOT NULL,
  "challenge_code" VARCHAR(32),
  "challenge_expires_at" TIMESTAMP(3),
  "proof_media_id" UUID,
  "proof_url" VARCHAR(512),
  "claimed_platform_user_id" VARCHAR(128),
  "followers_snapshot" INTEGER,
  "bio_snippet_snapshot" TEXT,
  "attempts_count" INTEGER NOT NULL DEFAULT 0,
  "reviewed_by_id" UUID,
  "reviewed_at" TIMESTAMP(3),
  "decision_reason" VARCHAR(500),
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "social_verifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "social_verifications_social_account_id_fkey"
    FOREIGN KEY ("social_account_id") REFERENCES "social_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "social_verifications_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "social_verifications_reviewed_by_id_fkey"
    FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "social_verifications_proof_media_id_fkey"
    FOREIGN KEY ("proof_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "social_accounts_user_id_platform_key"
  ON "social_accounts"("user_id", "platform");

CREATE INDEX IF NOT EXISTS "social_accounts_platform_platform_user_id_idx"
  ON "social_accounts"("platform", "platform_user_id");

CREATE INDEX IF NOT EXISTS "social_accounts_platform_normalized_handle_idx"
  ON "social_accounts"("platform", "normalized_handle");

CREATE INDEX IF NOT EXISTS "social_accounts_verification_status_idx"
  ON "social_accounts"("verification_status");

-- Anti-impersonation database-level partial unique guards for verified social accounts
CREATE UNIQUE INDEX IF NOT EXISTS "social_accounts_verified_platform_user_uq"
  ON "social_accounts"("platform", "platform_user_id")
  WHERE "verification_status" = 'VERIFIED' AND "platform_user_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "social_accounts_verified_platform_handle_uq"
  ON "social_accounts"("platform", "normalized_handle")
  WHERE "verification_status" = 'VERIFIED';

CREATE INDEX IF NOT EXISTS "social_verifications_user_id_platform_status_idx"
  ON "social_verifications"("user_id", "platform", "status");

CREATE INDEX IF NOT EXISTS "social_verifications_status_created_at_idx"
  ON "social_verifications"("status", "created_at");

CREATE INDEX IF NOT EXISTS "social_verifications_platform_normalized_handle_status_idx"
  ON "social_verifications"("platform", "normalized_handle", "status");
