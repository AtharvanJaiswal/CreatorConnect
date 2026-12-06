variable "aws_region" {
  description = "Target AWS region for CreatorConnect staging infrastructure."
  type        = string
  default     = "ap-southeast-2"
}

variable "aws_profile" {
  description = "Optional local AWS CLI profile; leave empty when passing temporary STS env vars or CI OIDC."
  type        = string
  default     = ""
}

variable "environment" {
  description = "Environment identifier."
  type        = string
  default     = "staging"
}

variable "bucket_name_override" {
  description = "Optional custom bucket name; empty defaults to creatorconnect-staging-media-<account_id>."
  type        = string
  default     = ""
}

variable "cors_allowed_origins" {
  description = "Frontend origins allowed to upload/read media via presigned S3 URLs."
  type        = list(string)
  default = [
    "https://admin.staging.creatorconnect.in",
    "http://localhost:3002",
    "http://localhost:3000",
  ]
}

variable "kms_deletion_window_days" {
  type    = number
  default = 30
}

variable "quarantine_expiration_days" {
  type    = number
  default = 7
}

variable "noncurrent_version_expiration_days" {
  type    = number
  default = 30
}
