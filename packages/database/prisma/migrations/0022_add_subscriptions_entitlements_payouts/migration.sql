-- Migration 0022: Subscriptions, Entitlements, Dynamic Commission, Razorpay Webhooks & Dual-Approval Payouts

-- 1. Extend existing enums additively
ALTER TYPE "CommunityType" ADD VALUE IF NOT EXISTS 'NATIONAL';

-- 2. Extend existing community_memberships & payment_intents tables additively
ALTER TABLE "community_memberships"
  ADD COLUMN IF NOT EXISTS "is_dm_blocked" BOOLEAN NOT NULL DEFAULT FALSE;

-- Create new monetization enums
DO $$ BEGIN
  CREATE TYPE "TargetRole" AS ENUM ('CREATOR', 'BRAND', 'BOTH');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'QUARTERLY', 'YEARLY', 'LIFETIME', 'CUSTOM');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "BillingMode" AS ENUM ('PREPAID_ORDER', 'RECURRING_MANDATE', 'HYBRID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "SubscriptionStatus" AS ENUM (
    'TRIALING', 'ACTIVE', 'PAST_DUE', 'GRACE_PERIOD', 'PAUSED', 'CANCELLED', 'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "SubscriptionProvider" AS ENUM (
    'RAZORPAY', 'MANUAL_ADMIN', 'FREE_TRIAL', 'COUPON_100', 'MOCK'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "SubPaymentStatus" AS ENUM (
    'CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'REFUNDED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DiscountType" AS ENUM ('PERCENT', 'FLAT_PAISA', 'FREE_TRIAL_DAYS');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CouponRedemptionStatus" AS ENUM ('RESERVED', 'COMMITTED', 'RELEASED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "EntitlementScope" AS ENUM ('FREE_DEFAULT', 'PLAN_OVERRIDE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "FeatureValueType" AS ENUM ('BOOLEAN', 'INTEGER_LIMIT', 'STRING_ENUM');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "UsagePeriod" AS ENUM ('DAILY', 'MONTHLY', 'LIFETIME');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "CommissionPayerMode" AS ENUM ('CREATOR_DEDUCTED', 'BRAND_ADDED', 'SPLIT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PayoutAccountType" AS ENUM ('BANK_ACCOUNT', 'UPI');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PayoutVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PayoutMode" AS ENUM ('UPI', 'IMPS', 'RTGS', 'NEFT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "PayoutStatus" AS ENUM (
    'PENDING_REVIEW', 'APPROVED_STAGE_1', 'APPROVED_STAGE_2', 'QUEUED',
    'PROCESSING', 'PROCESSED', 'FAILED', 'REVERSED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "WebhookStatus" AS ENUM (
    'RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'DEAD_LETTER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. Extend payment_intents with immutable commission, tax & escrow release snapshots
ALTER TABLE "payment_intents"
  ADD COLUMN IF NOT EXISTS "commission_bps_snapshot" INTEGER,
  ADD COLUMN IF NOT EXISTS "commission_payer_mode_snapshot" "CommissionPayerMode",
  ADD COLUMN IF NOT EXISTS "gst_on_commission_bps_snapshot" INTEGER,
  ADD COLUMN IF NOT EXISTS "project_amount_paise" INTEGER,
  ADD COLUMN IF NOT EXISTS "platform_fee_paise" INTEGER,
  ADD COLUMN IF NOT EXISTS "gst_on_fee_paise" INTEGER,
  ADD COLUMN IF NOT EXISTS "brand_total_payable_paise" INTEGER,
  ADD COLUMN IF NOT EXISTS "creator_net_receivable_paise" INTEGER,
  ADD COLUMN IF NOT EXISTS "escrow_released_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "withdrawable_after" TIMESTAMP(3);

-- 4. Subscriptions & Plans
CREATE TABLE IF NOT EXISTS "subscription_plans" (
  "id" UUID NOT NULL,
  "code" VARCHAR(64) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "target_role" "TargetRole" NOT NULL,
  "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "badge_text" VARCHAR(48),
  "is_popular" BOOLEAN NOT NULL DEFAULT FALSE,
  "metadata_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_plans_code_key" UNIQUE ("code")
);

CREATE INDEX IF NOT EXISTS "subscription_plans_role_status_order_idx"
  ON "subscription_plans" ("target_role", "status", "display_order");

CREATE TABLE IF NOT EXISTS "subscription_plan_versions" (
  "id" UUID NOT NULL,
  "plan_id" UUID NOT NULL REFERENCES "subscription_plans"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL,
  "billing_cycle" "BillingCycle" NOT NULL,
  "duration_days" INTEGER NOT NULL,
  "price_paise" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
  "billing_mode" "BillingMode" NOT NULL DEFAULT 'PREPAID_ORDER',
  "trial_days" INTEGER NOT NULL DEFAULT 0,
  "grace_period_days" INTEGER NOT NULL DEFAULT 3,
  "razorpay_plan_id" VARCHAR(128),
  "gst_inclusive" BOOLEAN NOT NULL DEFAULT TRUE,
  "is_active_for_new_signups" BOOLEAN NOT NULL DEFAULT TRUE,
  "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effective_to" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_plan_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_plan_versions_plan_id_version_key" UNIQUE ("plan_id", "version")
);

CREATE INDEX IF NOT EXISTS "subscription_plan_versions_plan_active_idx"
  ON "subscription_plan_versions" ("plan_id", "is_active_for_new_signups");

-- 5. Coupons & Redemptions
CREATE TABLE IF NOT EXISTS "coupons" (
  "id" UUID NOT NULL,
  "code" VARCHAR(64) NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "discount_type" "DiscountType" NOT NULL,
  "discount_value" INTEGER NOT NULL,
  "max_discount_paise" INTEGER,
  "min_order_paise" INTEGER,
  "applicable_target_role" "TargetRole",
  "applicable_plan_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  "first_time_users_only" BOOLEAN NOT NULL DEFAULT FALSE,
  "max_total_redemptions" INTEGER,
  "max_per_user" INTEGER NOT NULL DEFAULT 1,
  "current_redemptions" INTEGER NOT NULL DEFAULT 0,
  "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "valid_until" TIMESTAMP(3),
  "razorpay_offer_id" VARCHAR(128),
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupons_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "coupons_code_key" UNIQUE ("code")
);

CREATE INDEX IF NOT EXISTS "coupons_active_validity_idx"
  ON "coupons" ("is_active", "valid_from", "valid_until");

CREATE TABLE IF NOT EXISTS "user_subscriptions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "plan_version_id" UUID NOT NULL REFERENCES "subscription_plan_versions"("id") ON DELETE RESTRICT,
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "provider" "SubscriptionProvider" NOT NULL,
  "provider_subscription_id" VARCHAR(128),
  "provider_customer_id" VARCHAR(128),
  "trial_starts_at" TIMESTAMP(3),
  "trial_ends_at" TIMESTAMP(3),
  "current_period_start" TIMESTAMP(3) NOT NULL,
  "current_period_end" TIMESTAMP(3) NOT NULL,
  "grace_ends_at" TIMESTAMP(3),
  "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT FALSE,
  "cancelled_at" TIMESTAMP(3),
  "cancel_reason" VARCHAR(500),
  "applied_coupon_id" UUID REFERENCES "coupons"("id") ON DELETE SET NULL,
  "auto_renew" BOOLEAN NOT NULL DEFAULT FALSE,
  "metadata_json" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_subscriptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_subscriptions_provider_subscription_id_key" UNIQUE ("provider_subscription_id")
);

CREATE INDEX IF NOT EXISTS "user_subscriptions_user_status_idx"
  ON "user_subscriptions" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "user_subscriptions_status_period_end_idx"
  ON "user_subscriptions" ("status", "current_period_end");
CREATE INDEX IF NOT EXISTS "user_subscriptions_status_grace_end_idx"
  ON "user_subscriptions" ("status", "grace_ends_at");

CREATE TABLE IF NOT EXISTS "subscription_payments" (
  "id" UUID NOT NULL,
  "subscription_id" UUID NOT NULL REFERENCES "user_subscriptions"("id") ON DELETE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "gross_amount_paise" INTEGER NOT NULL,
  "discount_paise" INTEGER NOT NULL DEFAULT 0,
  "tax_paise" INTEGER NOT NULL DEFAULT 0,
  "net_paid_paise" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
  "razorpay_order_id" VARCHAR(128),
  "razorpay_payment_id" VARCHAR(128),
  "status" "SubPaymentStatus" NOT NULL DEFAULT 'CREATED',
  "failure_reason" TEXT,
  "paid_at" TIMESTAMP(3),
  "invoice_number" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscription_payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscription_payments_razorpay_order_id_key" UNIQUE ("razorpay_order_id"),
  CONSTRAINT "subscription_payments_razorpay_payment_id_key" UNIQUE ("razorpay_payment_id"),
  CONSTRAINT "subscription_payments_invoice_number_key" UNIQUE ("invoice_number")
);

CREATE INDEX IF NOT EXISTS "subscription_payments_sub_created_idx"
  ON "subscription_payments" ("subscription_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "subscription_payments_user_status_idx"
  ON "subscription_payments" ("user_id", "status");

CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
  "id" UUID NOT NULL,
  "coupon_id" UUID NOT NULL REFERENCES "coupons"("id") ON DELETE CASCADE,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "subscription_id" UUID,
  "order_id" VARCHAR(128),
  "discount_paise" INTEGER NOT NULL DEFAULT 0,
  "status" "CouponRedemptionStatus" NOT NULL DEFAULT 'RESERVED',
  "redeemed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "coupon_redemptions_coupon_user_status_idx"
  ON "coupon_redemptions" ("coupon_id", "user_id", "status");
CREATE INDEX IF NOT EXISTS "coupon_redemptions_order_id_idx"
  ON "coupon_redemptions" ("order_id");

-- 6. Feature Definitions, Plan Entitlements, Overrides & Usage Counters
CREATE TABLE IF NOT EXISTS "feature_definitions" (
  "key" VARCHAR(64) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "module" VARCHAR(48) NOT NULL,
  "value_type" "FeatureValueType" NOT NULL,
  "default_value" VARCHAR(128) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feature_definitions_pkey" PRIMARY KEY ("key")
);

CREATE INDEX IF NOT EXISTS "feature_definitions_module_active_idx"
  ON "feature_definitions" ("module", "is_active");

CREATE TABLE IF NOT EXISTS "plan_entitlements" (
  "id" UUID NOT NULL,
  "scope" "EntitlementScope" NOT NULL DEFAULT 'PLAN_OVERRIDE',
  "plan_version_id" UUID REFERENCES "subscription_plan_versions"("id") ON DELETE CASCADE,
  "feature_key" VARCHAR(64) NOT NULL REFERENCES "feature_definitions"("key") ON DELETE CASCADE,
  "target_role" "TargetRole" NOT NULL DEFAULT 'BOTH',
  "value" VARCHAR(128) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "plan_entitlements_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "plan_entitlements_scope_plan_feature_idx"
  ON "plan_entitlements" ("scope", "plan_version_id", "feature_key");

-- Enforce PostgreSQL partial uniqueness when plan_version_id is NULL vs non-NULL
CREATE UNIQUE INDEX IF NOT EXISTS "plan_entitlements_free_default_uidx"
  ON "plan_entitlements" ("feature_key")
  WHERE "scope" = 'FREE_DEFAULT' AND "plan_version_id" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "plan_entitlements_plan_override_uidx"
  ON "plan_entitlements" ("plan_version_id", "feature_key")
  WHERE "plan_version_id" IS NOT NULL;

CREATE TABLE IF NOT EXISTS "user_entitlement_overrides" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "feature_key" VARCHAR(64) NOT NULL REFERENCES "feature_definitions"("key") ON DELETE CASCADE,
  "value" VARCHAR(128) NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "granted_by" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_entitlement_overrides_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_entitlement_overrides_user_feature_key" UNIQUE ("user_id", "feature_key")
);

CREATE INDEX IF NOT EXISTS "user_entitlement_overrides_user_exp_idx"
  ON "user_entitlement_overrides" ("user_id", "expires_at");

CREATE TABLE IF NOT EXISTS "feature_usage_counters" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "feature_key" VARCHAR(64) NOT NULL REFERENCES "feature_definitions"("key") ON DELETE CASCADE,
  "period" "UsagePeriod" NOT NULL,
  "period_start" TIMESTAMPTZ(3) NOT NULL,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "feature_usage_counters_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "feature_usage_counters_user_feature_period_key"
    UNIQUE ("user_id", "feature_key", "period", "period_start")
);

CREATE INDEX IF NOT EXISTS "feature_usage_counters_user_feature_idx"
  ON "feature_usage_counters" ("user_id", "feature_key");

-- 7. Creator Payout Accounts & Dual-Approval Payout Requests
CREATE TABLE IF NOT EXISTS "payout_accounts" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "account_type" "PayoutAccountType" NOT NULL,
  "account_holder_name" VARCHAR(120) NOT NULL,
  "encrypted_account_number" TEXT,
  "masked_account_number" VARCHAR(32),
  "encrypted_ifsc_code" TEXT,
  "bank_name" VARCHAR(120),
  "encrypted_vpa" TEXT,
  "masked_vpa" VARCHAR(120),
  "encrypted_pan_number" TEXT,
  "masked_pan_number" VARCHAR(16),
  "razorpay_contact_id" VARCHAR(128),
  "razorpay_fund_account_id" VARCHAR(128),
  "verification_status" "PayoutVerificationStatus" NOT NULL DEFAULT 'PENDING',
  "verified_by_admin_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "verified_at" TIMESTAMP(3),
  "rejection_reason" VARCHAR(500),
  "is_primary" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payout_accounts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "payout_accounts_user_active_primary_idx"
  ON "payout_accounts" ("user_id", "is_active", "is_primary");
CREATE INDEX IF NOT EXISTS "payout_accounts_verification_created_idx"
  ON "payout_accounts" ("verification_status", "created_at");

CREATE TABLE IF NOT EXISTS "payout_requests" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "payout_account_id" UUID NOT NULL REFERENCES "payout_accounts"("id") ON DELETE RESTRICT,
  "mode" "PayoutMode" NOT NULL,
  "gross_amount_paise" INTEGER NOT NULL,
  "payout_fee_paise" INTEGER NOT NULL DEFAULT 0,
  "tds_paise" INTEGER NOT NULL DEFAULT 0,
  "net_amount_paise" INTEGER NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
  "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approver_1_admin_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "approved_1_at" TIMESTAMP(3),
  "approver_2_admin_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "approved_2_at" TIMESTAMP(3),
  "rejected_by_admin_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "rejected_at" TIMESTAMP(3),
  "rejection_reason" VARCHAR(500),
  "idempotency_key" VARCHAR(128) NOT NULL,
  "razorpay_payout_id" VARCHAR(128),
  "utr" VARCHAR(128),
  "failure_reason" TEXT,
  "processed_at" TIMESTAMP(3),
  "reversed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payout_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payout_requests_idempotency_key_key" UNIQUE ("idempotency_key"),
  CONSTRAINT "payout_requests_razorpay_payout_id_key" UNIQUE ("razorpay_payout_id")
);

CREATE INDEX IF NOT EXISTS "payout_requests_user_status_requested_idx"
  ON "payout_requests" ("user_id", "status", "requested_at" DESC);
CREATE INDEX IF NOT EXISTS "payout_requests_status_requested_idx"
  ON "payout_requests" ("status", "requested_at" ASC);

-- 8. Webhook Logs & Append-Only Monetization Audit Trail
CREATE TABLE IF NOT EXISTS "webhook_event_logs" (
  "id" UUID NOT NULL,
  "provider" VARCHAR(48) NOT NULL,
  "event_id" VARCHAR(128) NOT NULL,
  "event_type" VARCHAR(128) NOT NULL,
  "signature_valid" BOOLEAN NOT NULL,
  "payload_hash" VARCHAR(64) NOT NULL,
  "raw_payload" JSONB NOT NULL,
  "status" "WebhookStatus" NOT NULL DEFAULT 'RECEIVED',
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webhook_event_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webhook_event_logs_event_id_key" UNIQUE ("event_id")
);

CREATE INDEX IF NOT EXISTS "webhook_event_logs_provider_status_created_idx"
  ON "webhook_event_logs" ("provider", "status", "created_at");
CREATE INDEX IF NOT EXISTS "webhook_event_logs_event_type_created_idx"
  ON "webhook_event_logs" ("event_type", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "monetization_audit_logs" (
  "id" UUID NOT NULL,
  "actor_user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "actor_role" VARCHAR(64),
  "action" VARCHAR(128) NOT NULL,
  "entity_type" VARCHAR(64) NOT NULL,
  "entity_id" VARCHAR(128) NOT NULL,
  "before_json" JSONB,
  "after_json" JSONB,
  "reason" VARCHAR(500),
  "ip_address" VARCHAR(64),
  "user_agent" VARCHAR(512),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "monetization_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "monetization_audit_logs_entity_idx"
  ON "monetization_audit_logs" ("entity_type", "entity_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "monetization_audit_logs_actor_idx"
  ON "monetization_audit_logs" ("actor_user_id", "created_at" DESC);
