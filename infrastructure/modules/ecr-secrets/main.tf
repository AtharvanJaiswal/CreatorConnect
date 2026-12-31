data "aws_caller_identity" "current" {}

# ------------------------------------------------------------------------------
# KMS CMK for Secrets Manager & ECR Encryption
# ------------------------------------------------------------------------------

data "aws_iam_policy_document" "kms_secrets" {
  statement {
    sid    = "EnableRootKeyAdministration"
    effect = "Allow"
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"]
    }
    actions   = ["kms:*"]
    resources = ["*"]
  }
}

resource "aws_kms_key" "secrets" {
  description             = "CreatorConnect ${var.environment} Secrets Manager CMK"
  deletion_window_in_days = var.kms_deletion_window_days
  enable_key_rotation     = true
  policy                  = data.aws_iam_policy_document.kms_secrets.json

  tags = {
    Name        = "cc-${var.environment}-secrets-cmk"
    Environment = var.environment
    Component   = "secrets"
  }
}

resource "aws_kms_alias" "secrets" {
  name          = "alias/cc-${var.environment}-secrets"
  target_key_id = aws_kms_key.secrets.key_id
}

# ------------------------------------------------------------------------------
# Immutable ECR Repositories (cc-api, cc-realtime, cc-worker)
# ------------------------------------------------------------------------------

resource "aws_ecr_repository" "backend" {
  for_each             = toset(var.ecr_repositories)
  name                 = each.value
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }

  tags = {
    Name        = each.value
    Environment = var.environment
    Component   = "ecr"
  }
}

resource "aws_ecr_lifecycle_policy" "backend" {
  for_each   = toset(var.ecr_repositories)
  repository = aws_ecr_repository.backend[each.key].name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Expire untagged dangling image layers after 7 days"
        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = 7
        }
        action = {
          type = "expire"
        }
      },
      {
        rulePriority = 2
        description  = "Keep only the last ${var.ecr_retain_image_count} tagged images"
        selection = {
          tagStatus     = "tagged"
          tagPrefixList = ["sha-", "v", "staging-"]
          countType     = "imageCountMoreThan"
          countNumber   = var.ecr_retain_image_count
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

# ------------------------------------------------------------------------------
# AWS Secrets Manager Runtime Secrets (Placeholder Containers Ignored After Seed)
# ------------------------------------------------------------------------------

locals {
  runtime_secrets = {
    database_url                  = { name = "/creatorconnect/${var.environment}/database-url", placeholder = "postgresql://CHANGE_ME@CHANGE_ME:6543/postgres?pgbouncer=true&sslmode=require" }
    direct_url                    = { name = "/creatorconnect/${var.environment}/direct-url", placeholder = "postgresql://CHANGE_ME@CHANGE_ME:5432/postgres?sslmode=require" }
    redis_url                     = { name = "/creatorconnect/${var.environment}/redis-url", placeholder = "rediss://default:CHANGE_ME@CHANGE_ME:6379" }
    supabase_service_role_key     = { name = "/creatorconnect/${var.environment}/supabase-service-role-key", placeholder = "CHANGE_ME_SUPABASE_SERVICE_ROLE" }
    razorpay_key_id               = { name = "/creatorconnect/${var.environment}/razorpay-key-id", placeholder = "CHANGE_ME_TEST_RAZORPAY_KEY_ID" }
    razorpay_key_secret           = { name = "/creatorconnect/${var.environment}/razorpay-key-secret", placeholder = "CHANGE_ME_TEST_RAZORPAY_SECRET" }
    razorpay_webhook_secret       = { name = "/creatorconnect/${var.environment}/razorpay-webhook-secret", placeholder = "CHANGE_ME_TEST_RAZORPAY_WEBHOOK" }
    privacy_hmac_secret           = { name = "/creatorconnect/${var.environment}/privacy-hmac-secret", placeholder = "CHANGE_ME_PRIVACY_HMAC_32_BYTES" }
    google_client_secret          = { name = "/creatorconnect/${var.environment}/google-client-secret", placeholder = "CHANGE_ME_GOOGLE_CLIENT_SECRET" }
    youtube_api_key               = { name = "/creatorconnect/${var.environment}/youtube-api-key", placeholder = "CHANGE_ME_YOUTUBE_API_KEY" }
    meta_app_secret               = { name = "/creatorconnect/${var.environment}/meta-app-secret", placeholder = "CHANGE_ME_META_APP_SECRET" }
    social_token_encryption_key   = { name = "/creatorconnect/${var.environment}/social-token-encryption-key", placeholder = "CHANGE_ME_SOCIAL_TOKEN_ENCRYPTION_KEY_64_HEX" }
    payout_encryption_key         = { name = "/creatorconnect/${var.environment}/payout-encryption-key", placeholder = "CHANGE_ME_PAYOUT_ENCRYPTION_KEY_64_HEX" }
    firebase_service_account_json = { name = "/creatorconnect/${var.environment}/firebase-service-account-json", placeholder = "CHANGE_ME_FIREBASE_SERVICE_ACCOUNT_JSON" }
  }
}

resource "aws_secretsmanager_secret" "runtime" {
  for_each                = local.runtime_secrets
  name                    = each.value.name
  kms_key_id              = aws_kms_key.secrets.arn
  recovery_window_in_days = 7

  tags = {
    Name        = each.value.name
    Environment = var.environment
    Component   = "secrets"
  }
}

resource "aws_secretsmanager_secret_version" "runtime_placeholder" {
  for_each      = local.runtime_secrets
  secret_id     = aws_secretsmanager_secret.runtime[each.key].id
  secret_string = each.value.placeholder

  lifecycle {
    ignore_changes = [secret_string]
  }
}

# ------------------------------------------------------------------------------
# AWS SSM Parameter Store (Non-Secret Runtime Configuration)
# ------------------------------------------------------------------------------

resource "aws_ssm_parameter" "cors_origin" {
  name  = "/creatorconnect/${var.environment}/app/cors-origin"
  type  = "String"
  value = var.cors_origin

  lifecycle {
    ignore_changes = [value]
  }
}

resource "aws_ssm_parameter" "supabase_jwt_issuer" {
  name  = "/creatorconnect/${var.environment}/app/supabase-jwt-issuer"
  type  = "String"
  value = var.supabase_jwt_issuer

  lifecycle {
    ignore_changes = [value]
  }
}

resource "aws_ssm_parameter" "supabase_jwks_url" {
  name  = "/creatorconnect/${var.environment}/app/supabase-jwks-url"
  type  = "String"
  value = var.supabase_jwks_url

  lifecycle {
    ignore_changes = [value]
  }
}

resource "aws_ssm_parameter" "s3_media_bucket" {
  name  = "/creatorconnect/${var.environment}/app/s3-media-bucket"
  type  = "String"
  value = var.s3_media_bucket
}

resource "aws_ssm_parameter" "phase_3b9_governance_approved" {
  name  = "/creatorconnect/${var.environment}/app/phase-3b9-governance-approved"
  type  = "String"
  value = "false"

  lifecycle {
    ignore_changes = [value]
  }
}

resource "aws_ssm_parameter" "google_client_id" {
  name  = "/creatorconnect/${var.environment}/app/google-client-id"
  type  = "String"
  value = "UNCONFIGURED"

  lifecycle {
    ignore_changes = [value]
  }
}

resource "aws_ssm_parameter" "meta_app_id" {
  name  = "/creatorconnect/${var.environment}/app/meta-app-id"
  type  = "String"
  value = "UNCONFIGURED"

  lifecycle {
    ignore_changes = [value]
  }
}

resource "aws_ssm_parameter" "social_oauth_redirect_base_url" {
  name  = "/creatorconnect/${var.environment}/app/social-oauth-redirect-base-url"
  type  = "String"
  value = "http://localhost:3000/api/v1/social-verifications/oauth/callback"

  lifecycle {
    ignore_changes = [value]
  }
}
