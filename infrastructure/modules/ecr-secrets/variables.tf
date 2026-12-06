variable "environment" {
  description = "Deployment environment name (e.g., staging)."
  type        = string
}

variable "ecr_repositories" {
  description = "Backend ECR repository names."
  type        = list(string)
  default     = ["cc-api", "cc-realtime", "cc-worker"]
}

variable "ecr_retain_image_count" {
  description = "Maximum number of tagged container images retained per ECR repository."
  type        = number
  default     = 10
}

variable "kms_deletion_window_days" {
  type    = number
  default = 30
}

variable "cors_origin" {
  description = "Comma-separated CORS origins allowed by API and Realtime services."
  type        = string
}

variable "supabase_jwt_issuer" {
  description = "HTTPS Supabase Auth JWT issuer URI."
  type        = string
}

variable "supabase_jwks_url" {
  description = "HTTPS Supabase JWKS verification endpoint URL."
  type        = string
}

variable "s3_media_bucket" {
  description = "S3 media bucket name for SSM configuration parity."
  type        = string
}
