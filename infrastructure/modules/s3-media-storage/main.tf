data "aws_caller_identity" "current" {}

locals {
  account_id        = data.aws_caller_identity.current.account_id
  bucket_name       = var.bucket_name_override != "" ? var.bucket_name_override : "creatorconnect-${var.environment}-media-${local.account_id}"
  s3_via_service    = "s3.${var.aws_region}.amazonaws.com"
  ecs_source_arn    = "arn:aws:ecs:${var.aws_region}:${local.account_id}:*"
  kms_alias_name    = "alias/cc-${var.environment}-s3"
  quarantine_prefix = "quarantine/"
}

# ------------------------------------------------------------------------------
# KMS Customer Managed Key (SSE-KMS with Annual Rotation)
# ------------------------------------------------------------------------------

data "aws_iam_policy_document" "kms_s3_media" {
  statement {
    sid    = "EnableRootKeyAdministration"
    effect = "Allow"
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${local.account_id}:root"]
    }
    actions   = ["kms:*"]
    resources = ["*"]
  }

  statement {
    sid    = "AllowS3ServiceDataKeyUsageFromAccount"
    effect = "Allow"
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${local.account_id}:root"]
    }
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:ReEncrypt*",
      "kms:GenerateDataKey*",
      "kms:DescribeKey",
    ]
    resources = ["*"]
    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = [local.s3_via_service]
    }
  }
}

resource "aws_kms_key" "s3_media" {
  description             = "CreatorConnect ${var.environment} S3 media encryption CMK (${var.aws_region})"
  deletion_window_in_days = var.kms_deletion_window_days
  enable_key_rotation     = true
  policy                  = data.aws_iam_policy_document.kms_s3_media.json

  tags = {
    Name        = "cc-${var.environment}-s3-cmk"
    Environment = var.environment
    Component   = "media-storage"
  }
}

resource "aws_kms_alias" "s3_media" {
  name          = local.kms_alias_name
  target_key_id = aws_kms_key.s3_media.key_id
}

# ------------------------------------------------------------------------------
# Private S3 Media Bucket & Baseline Security Controls
# ------------------------------------------------------------------------------

resource "aws_s3_bucket" "media" {
  bucket        = local.bucket_name
  force_destroy = var.force_destroy

  tags = {
    Name        = local.bucket_name
    Environment = var.environment
    Component   = "media-storage"
  }
}

resource "aws_s3_bucket_ownership_controls" "media" {
  bucket = aws_s3_bucket.media.id

  rule {
    object_ownership = "BucketOwnerEnforced"
  }
}

resource "aws_s3_bucket_public_access_block" "media" {
  bucket = aws_s3_bucket.media.id

  block_public_acls       = true
  ignore_public_acls      = true
  block_public_policy     = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "media" {
  bucket = aws_s3_bucket.media.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "media" {
  bucket = aws_s3_bucket.media.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.s3_media.arn
    }
    bucket_key_enabled = true
  }
}

data "aws_iam_policy_document" "media_bucket_policy" {
  statement {
    sid    = "DenyInsecureHTTPTransport"
    effect = "Deny"
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    actions = ["s3:*"]
    resources = [
      aws_s3_bucket.media.arn,
      "${aws_s3_bucket.media.arn}/*",
    ]
    condition {
      test     = "Bool"
      variable = "aws:SecureTransport"
      values   = ["false"]
    }
  }

  # Presigned browser PUTs may omit SSE headers and rely on the bucket's default SSE-KMS;
  # reject only explicit requests that specify an unapproved encryption mode.
  statement {
    sid    = "DenyUnencryptedPutObjectUnlessBucketDefaultHandlesIt"
    effect = "Deny"
    principals {
      type        = "*"
      identifiers = ["*"]
    }
    actions   = ["s3:PutObject"]
    resources = ["${aws_s3_bucket.media.arn}/*"]
    condition {
      test     = "Null"
      variable = "s3:x-amz-server-side-encryption"
      values   = ["false"]
    }
    condition {
      test     = "StringNotEquals"
      variable = "s3:x-amz-server-side-encryption"
      values   = ["AES256", "aws:kms"]
    }
  }
}

resource "aws_s3_bucket_policy" "media" {
  bucket = aws_s3_bucket.media.id
  policy = data.aws_iam_policy_document.media_bucket_policy.json

  depends_on = [aws_s3_bucket_public_access_block.media]
}

# ------------------------------------------------------------------------------
# CORS Configuration (Presigned Browser Direct PUT & Signed Image Reads)
# ------------------------------------------------------------------------------

resource "aws_s3_bucket_cors_configuration" "media" {
  bucket = aws_s3_bucket.media.id

  cors_rule {
    allowed_headers = ["Content-Type", "Content-Length", "x-amz-checksum-sha256"]
    allowed_methods = ["PUT", "GET", "HEAD"]
    allowed_origins = var.cors_allowed_origins
    expose_headers  = ["ETag", "x-amz-checksum-sha256"]
    max_age_seconds = 300
  }
}

# ------------------------------------------------------------------------------
# S3 Lifecycle Management Rules
# ------------------------------------------------------------------------------

resource "aws_s3_bucket_lifecycle_configuration" "media" {
  bucket = aws_s3_bucket.media.id

  depends_on = [aws_s3_bucket_versioning.media]

  rule {
    id     = "abort-incomplete-multipart"
    status = "Enabled"

    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }

  rule {
    id     = "expire-stale-quarantine"
    status = "Enabled"

    filter {
      prefix = local.quarantine_prefix
    }

    expiration {
      days = var.quarantine_expiration_days
    }
  }

  rule {
    id     = "expire-noncurrent-versions"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = var.noncurrent_version_expiration_days
    }
  }
}

# ------------------------------------------------------------------------------
# Least-Privilege ECS Fargate Task IAM Roles (Zero Static Keys)
# ------------------------------------------------------------------------------

data "aws_iam_policy_document" "ecs_task_assume_role" {
  statement {
    sid     = "AllowEcsTasksAssumeRoleWithConfusedDeputyGuard"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [local.account_id]
    }

    condition {
      test     = "ArnLike"
      variable = "aws:SourceArn"
      values   = [local.ecs_source_arn]
    }
  }
}

resource "aws_iam_role" "api_task" {
  name               = "cc-${var.environment}-api-task-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume_role.json

  tags = {
    Name        = "cc-${var.environment}-api-task-role"
    Environment = var.environment
    Service     = "api"
  }
}

# Note: AWS S3 evaluates s3:HeadObject requests against the s3:GetObject IAM action.
data "aws_iam_policy_document" "api_task_s3" {
  statement {
    sid    = "ApiPresignQuarantinePutAndInspect"
    effect = "Allow"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:DeleteObject",
    ]
    resources = [
      "${aws_s3_bucket.media.arn}/quarantine/*",
    ]
  }

  statement {
    sid    = "ApiPromoteProfileAvatarFromQuarantine"
    effect = "Allow"
    actions = [
      "s3:PutObject",
    ]
    resources = [
      "${aws_s3_bucket.media.arn}/profiles/*",
    ]
  }

  statement {
    sid    = "ApiSignReadAndDeletePromotedUserMedia"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:DeleteObject",
      "s3:DeleteObjectVersion",
      "s3:AbortMultipartUpload",
    ]
    resources = [
      "${aws_s3_bucket.media.arn}/profiles/*",
      "${aws_s3_bucket.media.arn}/portfolios/*",
      "${aws_s3_bucket.media.arn}/chat/*",
      "${aws_s3_bucket.media.arn}/collab/*",
      "${aws_s3_bucket.media.arn}/community/*",
      "${aws_s3_bucket.media.arn}/public-assets/*",
    ]
  }

  statement {
    sid    = "ApiScopedBucketListForErasureOnly"
    effect = "Allow"
    actions = [
      "s3:ListBucket",
      "s3:ListBucketVersions",
      "s3:ListBucketMultipartUploads",
    ]
    resources = [aws_s3_bucket.media.arn]
    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values = [
        "users/*",
        "profiles/*",
        "portfolios/*",
        "chat/*",
        "collab/*",
        "community/*",
        "public-assets/*",
        "quarantine/*",
      ]
    }
  }

  statement {
    sid    = "KmsDataKeyForPresignedS3Objects"
    effect = "Allow"
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:ReEncrypt*",
      "kms:GenerateDataKey*",
    ]
    resources = [aws_kms_key.s3_media.arn]
    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = [local.s3_via_service]
    }
  }
}

resource "aws_iam_role_policy" "api_task_s3" {
  name   = "cc-${var.environment}-api-s3-media-policy"
  role   = aws_iam_role.api_task.id
  policy = data.aws_iam_policy_document.api_task_s3.json
}

resource "aws_iam_role" "worker_task" {
  name               = "cc-${var.environment}-worker-task-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_task_assume_role.json

  tags = {
    Name        = "cc-${var.environment}-worker-task-role"
    Environment = var.environment
    Service     = "worker"
  }
}

data "aws_iam_policy_document" "worker_task_s3" {
  statement {
    sid    = "WorkerReadAndPurgeQuarantine"
    effect = "Allow"
    actions = [
      "s3:GetObject",
      "s3:DeleteObject",
      "s3:DeleteObjectVersion",
    ]
    resources = [
      "${aws_s3_bucket.media.arn}/quarantine/*",
    ]
  }

  statement {
    sid    = "WorkerPublishAndPurgeSupersededMedia"
    effect = "Allow"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:DeleteObject",
      "s3:DeleteObjectVersion",
    ]
    resources = [
      "${aws_s3_bucket.media.arn}/profiles/*",
      "${aws_s3_bucket.media.arn}/portfolios/*",
      "${aws_s3_bucket.media.arn}/chat/*",
      "${aws_s3_bucket.media.arn}/collab/*",
      "${aws_s3_bucket.media.arn}/community/*",
      "${aws_s3_bucket.media.arn}/public-assets/*",
    ]
  }

  statement {
    sid    = "WorkerScopedBucketListForVersionCleanup"
    effect = "Allow"
    actions = [
      "s3:ListBucket",
      "s3:ListBucketVersions",
    ]
    resources = [aws_s3_bucket.media.arn]
    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values = [
        "quarantine/*",
        "profiles/*",
        "portfolios/*",
        "chat/*",
        "collab/*",
        "community/*",
        "public-assets/*",
      ]
    }
  }

  statement {
    sid    = "KmsForWorkerMediaCrypto"
    effect = "Allow"
    actions = [
      "kms:Encrypt",
      "kms:Decrypt",
      "kms:GenerateDataKey*",
    ]
    resources = [aws_kms_key.s3_media.arn]
    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = [local.s3_via_service]
    }
  }
}

resource "aws_iam_role_policy" "worker_task_s3" {
  name   = "cc-${var.environment}-worker-s3-media-policy"
  role   = aws_iam_role.worker_task.id
  policy = data.aws_iam_policy_document.worker_task_s3.json
}
