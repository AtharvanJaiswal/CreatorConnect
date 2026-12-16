-- Module J: Managed Communities, Memberships, Threaded Comments & Comment Reactions
-- Strictly additive & non-destructive migration + idempotent city hub backfill.
-- Note: Existing community_hub_follows rows remain city-topic subscriptions and are NOT
-- silently converted into ACTIVE community_memberships.

DO $$ BEGIN
  CREATE TYPE "CommunityVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityJoinPolicy" AS ENUM ('OPEN', 'APPROVAL_REQUIRED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityType" AS ENUM ('CITY', 'INTEREST', 'HYBRID');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityMemberRole" AS ENUM ('MEMBER', 'MODERATOR', 'COMMUNITY_ADMIN');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityMemberStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'LEFT', 'BANNED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "CommunityCommentStatus" AS ENUM ('ACTIVE', 'HIDDEN', 'DELETED');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- 1. CreateTable: communities
CREATE TABLE IF NOT EXISTS "communities" (
  "id" UUID NOT NULL,
  "slug" VARCHAR(120) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT NOT NULL,
  "rules" TEXT,
  "community_type" "CommunityType" NOT NULL DEFAULT 'CITY',
  "category" VARCHAR(64),
  "city" VARCHAR(80) NOT NULL,
  "normalized_city" VARCHAR(80) NOT NULL,
  "state" VARCHAR(80),
  "country" VARCHAR(2) NOT NULL DEFAULT 'IN',
  "visibility" "CommunityVisibility" NOT NULL DEFAULT 'PUBLIC',
  "join_policy" "CommunityJoinPolicy" NOT NULL DEFAULT 'OPEN',
  "status" "CommunityStatus" NOT NULL DEFAULT 'DRAFT',
  "is_discoverable" BOOLEAN NOT NULL DEFAULT true,
  "is_official" BOOLEAN NOT NULL DEFAULT true,
  "cover_media_id" UUID,
  "created_by_id" UUID,
  "members_count" INTEGER NOT NULL DEFAULT 0,
  "posts_count" INTEGER NOT NULL DEFAULT 0,
  "published_at" TIMESTAMP(3),
  "archived_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "communities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "communities_cover_media_id_fkey"
    FOREIGN KEY ("cover_media_id") REFERENCES "media_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "communities_created_by_id_fkey"
    FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "communities_slug_key" ON "communities"("slug");
CREATE INDEX IF NOT EXISTS "communities_status_visibility_is_discoverable_normalized_city_idx"
  ON "communities"("status", "visibility", "is_discoverable", "normalized_city");
CREATE INDEX IF NOT EXISTS "communities_normalized_city_category_status_idx"
  ON "communities"("normalized_city", "category", "status");
CREATE INDEX IF NOT EXISTS "communities_community_type_status_idx"
  ON "communities"("community_type", "status");

-- 2. CreateTable: community_memberships
CREATE TABLE IF NOT EXISTS "community_memberships" (
  "id" UUID NOT NULL,
  "community_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "role" "CommunityMemberRole" NOT NULL DEFAULT 'MEMBER',
  "status" "CommunityMemberStatus" NOT NULL DEFAULT 'ACTIVE',
  "request_note" VARCHAR(500),
  "moderation_reason" VARCHAR(500),
  "decided_by_id" UUID,
  "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "joined_at" TIMESTAMP(3),
  "approved_at" TIMESTAMP(3),
  "left_at" TIMESTAMP(3),
  "banned_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "community_memberships_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_memberships_community_id_fkey"
    FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_memberships_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_memberships_decided_by_id_fkey"
    FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "community_memberships_community_id_user_id_key"
  ON "community_memberships"("community_id", "user_id");
CREATE INDEX IF NOT EXISTS "community_memberships_community_id_status_created_at_idx"
  ON "community_memberships"("community_id", "status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "community_memberships_user_id_status_created_at_idx"
  ON "community_memberships"("user_id", "status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "community_memberships_community_id_role_status_idx"
  ON "community_memberships"("community_id", "role", "status");

-- 3. CreateTable: community_comment_reactions
CREATE TABLE IF NOT EXISTS "community_comment_reactions" (
  "id" UUID NOT NULL,
  "comment_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "reaction_type" VARCHAR(24) NOT NULL DEFAULT 'APPLAUD',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "community_comment_reactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_comment_reactions_comment_id_fkey"
    FOREIGN KEY ("comment_id") REFERENCES "community_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "community_comment_reactions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "community_comment_reactions_comment_id_user_id_reaction_type_key"
  ON "community_comment_reactions"("comment_id", "user_id", "reaction_type");
CREATE INDEX IF NOT EXISTS "community_comment_reactions_user_id_idx"
  ON "community_comment_reactions"("user_id");

-- 4. Additive alterations to existing community tables (preserve IDs, data, timestamps, counters)
ALTER TABLE "community_posts"
  ADD COLUMN IF NOT EXISTS "community_id" UUID,
  ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMP(3);

DO $$ BEGIN
  ALTER TABLE "community_posts"
    ADD CONSTRAINT "community_posts_community_id_fkey"
    FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "community_posts_community_id_status_is_pinned_created_at_id_idx"
  ON "community_posts"("community_id", "status", "is_pinned", "created_at" DESC, "id" DESC);
CREATE INDEX IF NOT EXISTS "community_posts_community_id_type_status_created_at_id_idx"
  ON "community_posts"("community_id", "type", "status", "created_at" DESC, "id" DESC);

ALTER TABLE "community_comments"
  ADD COLUMN IF NOT EXISTS "parent_comment_id" UUID,
  ADD COLUMN IF NOT EXISTS "status" "CommunityCommentStatus" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMP(3);

DO $$ BEGIN
  ALTER TABLE "community_comments"
    ADD CONSTRAINT "community_comments_parent_comment_id_fkey"
    FOREIGN KEY ("parent_comment_id") REFERENCES "community_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "community_comments_post_id_status_created_at_id_idx"
  ON "community_comments"("post_id", "status", "created_at" ASC, "id" ASC);
CREATE INDEX IF NOT EXISTS "community_comments_parent_comment_id_created_at_id_idx"
  ON "community_comments"("parent_comment_id", "created_at" ASC, "id" ASC);

ALTER TABLE "community_events"
  ADD COLUMN IF NOT EXISTS "community_id" UUID,
  ADD COLUMN IF NOT EXISTS "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  ADD COLUMN IF NOT EXISTS "cancellation_reason" VARCHAR(500),
  ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3);

DO $$ BEGIN
  ALTER TABLE "community_events"
    ADD CONSTRAINT "community_events_community_id_fkey"
    FOREIGN KEY ("community_id") REFERENCES "communities"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

CREATE INDEX IF NOT EXISTS "community_events_community_id_status_event_date_id_idx"
  ON "community_events"("community_id", "status", "event_date" ASC, "id" ASC);

-- 5. Idempotent Seed of 15 Official City Hubs + Backfill of Distinct Legacy Cities
INSERT INTO "communities" (
  "id", "slug", "name", "description", "rules", "community_type",
  "city", "normalized_city", "country", "visibility", "join_policy", "status",
  "is_discoverable", "is_official", "published_at", "updated_at"
) VALUES
  ('01940001-0000-7000-8000-000000000001', 'mumbai-creators', 'Mumbai Creators', 'Official creator, filmmaker, and brand collaboration hub for Mumbai.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Mumbai', 'mumbai', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000002', 'delhi-creators', 'Delhi Creators', 'Official creator, filmmaker, and production hub for Delhi NCR.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Delhi', 'delhi', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000003', 'noida-creators', 'Noida Creators', 'Official creator and digital production community for Noida.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Noida', 'noida', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000004', 'bengaluru-creators', 'Bengaluru Creators', 'Official tech, design, and video creator hub for Bengaluru.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Bengaluru', 'bengaluru', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000005', 'hyderabad-creators', 'Hyderabad Creators', 'Official creator and film production community for Hyderabad.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Hyderabad', 'hyderabad', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000006', 'chennai-creators', 'Chennai Creators', 'Official creator, audio, and visual production hub for Chennai.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Chennai', 'chennai', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000007', 'pune-creators', 'Pune Creators', 'Official creator and podcasting community for Pune.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Pune', 'pune', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000008', 'kolkata-creators', 'Kolkata Creators', 'Official filmmaker, writer, and creator hub for Kolkata.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Kolkata', 'kolkata', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000009', 'ahmedabad-creators', 'Ahmedabad Creators', 'Official brand and creator hub for Ahmedabad.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Ahmedabad', 'ahmedabad', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000010', 'jaipur-creators', 'Jaipur Creators', 'Official travel, lifestyle, and studio creator hub for Jaipur.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Jaipur', 'jaipur', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000011', 'chandigarh-creators', 'Chandigarh Creators', 'Official creator and music video community for Chandigarh.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Chandigarh', 'chandigarh', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000012', 'kochi-creators', 'Kochi Creators', 'Official cinema and coastal creator community for Kochi.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Kochi', 'kochi', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000013', 'goa-creators', 'Goa Creators', 'Official travel, hospitality, and indie creator hub for Goa.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Goa', 'goa', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000014', 'indore-creators', 'Indore Creators', 'Official digital creator hub for Indore.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Indore', 'indore', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('01940001-0000-7000-8000-000000000015', 'lucknow-creators', 'Lucknow Creators', 'Official creator and storytelling hub for Lucknow.', 'Be respectful, tag opportunities clearly, no spam or off-platform phishing.', 'CITY', 'Lucknow', 'lucknow', 'IN', 'PUBLIC', 'OPEN', 'ACTIVE', true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("slug") DO NOTHING;

-- Discover & create any extra distinct normalized cities referenced in legacy posts or events
INSERT INTO "communities" (
  "id", "slug", "name", "description", "community_type",
  "city", "normalized_city", "country", "visibility", "join_policy", "status",
  "is_discoverable", "is_official", "published_at", "updated_at"
)
SELECT
  (
    substr(md5(norm_city || '-community-seed'), 1, 8) || '-' ||
    substr(md5(norm_city || '-community-seed'), 9, 4) || '-4' ||
    substr(md5(norm_city || '-community-seed'), 14, 3) || '-a' ||
    substr(md5(norm_city || '-community-seed'), 18, 3) || '-' ||
    substr(md5(norm_city || '-community-seed'), 21, 12)
  )::UUID,
  regexp_replace(norm_city, '[^a-z0-9]+', '-', 'g') || '-creators',
  initcap(norm_city) || ' Creators',
  'Creator community hub for ' || initcap(norm_city) || '.',
  'CITY',
  initcap(norm_city),
  norm_city,
  'IN',
  'PUBLIC',
  'OPEN',
  'ACTIVE',
  true,
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT LOWER(TRIM("city")) AS norm_city FROM "community_posts" WHERE TRIM("city") <> ''
  UNION
  SELECT DISTINCT LOWER(TRIM("city")) AS norm_city FROM "community_events" WHERE TRIM("city") <> ''
) AS legacy_cities
WHERE NOT EXISTS (
  SELECT 1 FROM "communities" c WHERE c."normalized_city" = legacy_cities.norm_city
)
ON CONFLICT ("slug") DO NOTHING;

-- Backfill existing community_posts.community_id without modifying city, timestamps, or IDs
UPDATE "community_posts" p
SET "community_id" = c."id"
FROM "communities" c
WHERE p."community_id" IS NULL
  AND c."community_type" = 'CITY'
  AND c."normalized_city" = LOWER(TRIM(p."city"));

-- Backfill existing community_events.community_id without modifying city, timestamps, or IDs
UPDATE "community_events" e
SET "community_id" = c."id"
FROM "communities" c
WHERE e."community_id" IS NULL
  AND c."community_type" = 'CITY'
  AND c."normalized_city" = LOWER(TRIM(e."city"));

-- Reconcile denormalized posts_count on communities from ACTIVE, non-deleted posts
UPDATE "communities" c
SET "posts_count" = COALESCE(sub.cnt, 0)
FROM (
  SELECT "community_id", COUNT(*)::INTEGER AS cnt
  FROM "community_posts"
  WHERE "community_id" IS NOT NULL AND "deleted_at" IS NULL AND "status" = 'ACTIVE'
  GROUP BY "community_id"
) sub
WHERE c."id" = sub."community_id";

-- ==============================================================================
-- Verification Queries (Run post-deploy to validate backfill parity):
--   SELECT COUNT(*) AS unmapped_posts FROM community_posts WHERE community_id IS NULL;
--   SELECT COUNT(*) AS unmapped_events FROM community_events WHERE community_id IS NULL;
--   SELECT c.slug, c.posts_count, COUNT(p.id) AS actual_active_posts
--     FROM communities c LEFT JOIN community_posts p ON p.community_id = c.id AND p.status = 'ACTIVE' AND p.deleted_at IS NULL
--     GROUP BY c.id, c.slug, c.posts_count;
--
-- Non-Destructive Rollback Reference (if ever reverting additive schema before drop):
--   ALTER TABLE "community_events" DROP COLUMN IF EXISTS "cancelled_at", DROP COLUMN IF EXISTS "cancellation_reason", DROP COLUMN IF EXISTS "timezone", DROP COLUMN IF EXISTS "community_id";
--   ALTER TABLE "community_comments" DROP COLUMN IF EXISTS "edited_at", DROP COLUMN IF EXISTS "status", DROP COLUMN IF EXISTS "parent_comment_id";
--   ALTER TABLE "community_posts" DROP COLUMN IF EXISTS "edited_at", DROP COLUMN IF EXISTS "community_id";
--   DROP TABLE IF EXISTS "community_comment_reactions", "community_memberships", "communities";
-- ==============================================================================
