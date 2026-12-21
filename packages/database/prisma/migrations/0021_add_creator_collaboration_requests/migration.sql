-- Migration 0021: Creator Collaboration Requests (Additive & Reversible)
-- Note: Zero budget, escrow, payout, or billing columns. Strictly non-paid creator collaboration.

ALTER TYPE "MediaUploadPurpose" ADD VALUE IF NOT EXISTS 'COLLABORATION_ATTACHMENT';

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_INTEREST_RECEIVED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_INTEREST_SHORTLISTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_INTEREST_SELECTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_INTEREST_DECLINED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_REQUEST_FILLED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_REQUEST_CLOSED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'COLLAB_REQUEST_CANCELLED';

DO $$ BEGIN
  CREATE TYPE "CollabRequestStatus" AS ENUM (
    'DRAFT', 'PUBLISHED', 'PAUSED', 'FILLED', 'CLOSED', 'CANCELLED', 'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CollabWorkMode" AS ENUM ('REMOTE', 'HYBRID', 'IN_PERSON');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CollabInterestStatus" AS ENUM (
    'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'SELECTED', 'DECLINED', 'WITHDRAWN'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "creator_collaboration_requests" (
  "id" UUID NOT NULL,
  "author_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "category_id" UUID REFERENCES "categories"("id") ON DELETE SET NULL,
  "title" VARCHAR(160) NOT NULL,
  "summary" TEXT NOT NULL,
  "collaboration_goal" VARCHAR(240) NOT NULL,
  "deliverable_summary" TEXT,
  "work_mode" "CollabWorkMode" NOT NULL,
  "country_code" VARCHAR(2),
  "city" VARCHAR(100),
  "timezone" VARCHAR(64),
  "vibe_tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "CollabRequestStatus" NOT NULL DEFAULT 'DRAFT',
  "response_deadline" TIMESTAMPTZ(3),
  "published_at" TIMESTAMPTZ(3),
  "closed_at" TIMESTAMPTZ(3),
  "cancelled_at" TIMESTAMPTZ(3),
  "cancellation_reason" VARCHAR(500),
  "is_hidden_by_mod" BOOLEAN NOT NULL DEFAULT FALSE,
  "moderation_reason" VARCHAR(500),
  "version" INTEGER NOT NULL DEFAULT 1,
  "deleted_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_collaboration_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ccr_in_person_location_chk" CHECK (
    "work_mode" <> 'IN_PERSON' OR ("country_code" IS NOT NULL AND "city" IS NOT NULL)
  ),
  CONSTRAINT "ccr_hybrid_city_chk" CHECK (
    "work_mode" <> 'HYBRID' OR "city" IS NOT NULL
  )
);

CREATE TABLE IF NOT EXISTS "creator_collaboration_role_requirements" (
  "id" UUID NOT NULL,
  "request_id" UUID NOT NULL REFERENCES "creator_collaboration_requests"("id") ON DELETE CASCADE,
  "role_title" VARCHAR(100) NOT NULL,
  "description" VARCHAR(500),
  "required_count" INTEGER NOT NULL DEFAULT 1 CHECK ("required_count" >= 1 AND "required_count" <= 20),
  "selected_count" INTEGER NOT NULL DEFAULT 0 CHECK ("selected_count" >= 0 AND "selected_count" <= "required_count"),
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_collaboration_role_requirements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "creator_collaboration_skills" (
  "request_id" UUID NOT NULL REFERENCES "creator_collaboration_requests"("id") ON DELETE CASCADE,
  "skill_id" UUID NOT NULL REFERENCES "skills"("id") ON DELETE CASCADE,
  CONSTRAINT "creator_collaboration_skills_pkey" PRIMARY KEY ("request_id", "skill_id")
);

CREATE TABLE IF NOT EXISTS "creator_collaboration_media" (
  "id" UUID NOT NULL,
  "request_id" UUID NOT NULL REFERENCES "creator_collaboration_requests"("id") ON DELETE CASCADE,
  "media_asset_id" UUID NOT NULL REFERENCES "media_assets"("id") ON DELETE CASCADE,
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_collaboration_media_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "creator_collaboration_interests" (
  "id" UUID NOT NULL,
  "request_id" UUID NOT NULL REFERENCES "creator_collaboration_requests"("id") ON DELETE CASCADE,
  "role_requirement_id" UUID NOT NULL REFERENCES "creator_collaboration_role_requirements"("id") ON DELETE CASCADE,
  "responder_user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "pitch" TEXT NOT NULL,
  "portfolio_links" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "attachment_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  "status" "CollabInterestStatus" NOT NULL DEFAULT 'SUBMITTED',
  "author_decision_note" VARCHAR(500),
  "selected_at" TIMESTAMPTZ(3),
  "declined_at" TIMESTAMPTZ(3),
  "withdrawn_at" TIMESTAMPTZ(3),
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_collaboration_interests_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "conversations"
  ADD COLUMN IF NOT EXISTS "collaboration_request_id" UUID REFERENCES "creator_collaboration_requests"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "ccr_discovery_published_idx"
  ON "creator_collaboration_requests" ("status", "is_hidden_by_mod", "deleted_at", "published_at" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "ccr_discovery_deadline_idx"
  ON "creator_collaboration_requests" ("status", "is_hidden_by_mod", "deleted_at", "response_deadline" ASC, "id" ASC);
CREATE INDEX IF NOT EXISTS "ccr_category_status_idx"
  ON "creator_collaboration_requests" ("category_id", "status", "deleted_at");
CREATE INDEX IF NOT EXISTS "ccr_work_mode_loc_idx"
  ON "creator_collaboration_requests" ("work_mode", "country_code", "city", "status", "deleted_at");
CREATE INDEX IF NOT EXISTS "ccr_author_status_idx"
  ON "creator_collaboration_requests" ("author_user_id", "status", "deleted_at", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "ccr_vibe_tags_gin_idx"
  ON "creator_collaboration_requests" USING GIN ("vibe_tags");
CREATE INDEX IF NOT EXISTS "ccr_search_tsv_idx"
  ON "creator_collaboration_requests" USING GIN (
    to_tsvector('english', coalesce("title", '') || ' ' || coalesce("summary", '') || ' ' || coalesce("collaboration_goal", ''))
  );

CREATE INDEX IF NOT EXISTS "ccrr_request_order_idx" ON "creator_collaboration_role_requirements" ("request_id", "display_order");
CREATE INDEX IF NOT EXISTS "ccs_skill_id_idx" ON "creator_collaboration_skills" ("skill_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ccm_request_media_uniq" ON "creator_collaboration_media" ("request_id", "media_asset_id");
CREATE INDEX IF NOT EXISTS "ccm_media_asset_idx" ON "creator_collaboration_media" ("media_asset_id");

CREATE UNIQUE INDEX IF NOT EXISTS "cci_request_responder_uniq" ON "creator_collaboration_interests" ("request_id", "responder_user_id");
CREATE INDEX IF NOT EXISTS "cci_request_status_created_idx" ON "creator_collaboration_interests" ("request_id", "status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "cci_responder_status_created_idx" ON "creator_collaboration_interests" ("responder_user_id", "status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "cci_role_status_idx" ON "creator_collaboration_interests" ("role_requirement_id", "status");
CREATE INDEX IF NOT EXISTS "conversations_collab_req_idx" ON "conversations" ("collaboration_request_id");

-- Rollback notes (additive migration, pre-release only):
-- ALTER TABLE "conversations" DROP COLUMN IF EXISTS "collaboration_request_id";
-- DROP TABLE IF EXISTS "creator_collaboration_interests", "creator_collaboration_media", "creator_collaboration_skills", "creator_collaboration_role_requirements", "creator_collaboration_requests";
-- DROP TYPE IF EXISTS "CollabInterestStatus", "CollabWorkMode", "CollabRequestStatus";
