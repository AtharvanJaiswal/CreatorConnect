variable "environment" {
  description = "Deployment environment name (e.g., staging, production)."
  type        = string
}

variable "aws_region" {
  description = "Target AWS region for S3, KMS, and IAM trust scoping."
  type        = string
}

variable "bucket_name_override" {
  description = "Optional explicit S3 bucket name; defaults to creatorconnect-<env>-media-<account_id>."
  type        = string
  default     = ""
}

variable "cors_allowed_origins" {
  description = "Strict allowlist of frontend origins permitted for direct browser presigned S3 PUT/GET."
  type        = list(string)
}

variable "kms_deletion_window_days" {
  description = "Waiting period in days before KMS CMK destruction."
  type        = number
  default     = 30
}

variable "quarantine_expiration_days" {
  description = "Days before unconfirmed quarantine/ objects expire."
  type        = number
  default     = 7
}

variable "noncurrent_version_expiration_days" {
  description = "Days before noncurrent S3 object versions expire."
  type        = number
  default     = 30
}

variable "force_destroy" {
  description = "Whether Terraform may delete a non-empty bucket on destroy (keep false outside ephemeral sandboxes)."
  type        = bool
  default     = false
}
