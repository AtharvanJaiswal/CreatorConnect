variable "aws_region" {
  description = "Target AWS region for CreatorConnect staging infrastructure."
  type        = string
  default     = "ap-south-1"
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
    "https://creatorconnect-web.vercel.app",
    "https://admin.staging.creatorconnect.in",
    "http://localhost:3002",
    "http://localhost:3000",
    "http://localhost:8081",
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

variable "vpc_cidr" {
  type        = string
  description = "CIDR block for the staging VPC."
  default     = "10.20.0.0/16"
}

variable "az_count" {
  type        = number
  description = "Number of Availability Zones for staging subnets."
  default     = 2
}

variable "nat_gateway_count" {
  type        = number
  description = "Number of NAT Gateways (1 cost-optimized for staging)."
  default     = 1
}

variable "alb_ingress_cidrs" {
  type        = list(string)
  description = "CIDR blocks permitted to reach the staging Application Load Balancer."
  default     = ["0.0.0.0/0"]
}

variable "supabase_jwt_issuer" {
  type        = string
  description = "Supabase Auth JWT issuer URL stored in SSM Parameter Store."
  default     = "https://<project-ref>.supabase.co/auth/v1"
}

variable "supabase_jwks_url" {
  type        = string
  description = "Supabase Auth JWKS URL stored in SSM Parameter Store."
  default     = "https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json"
}

variable "acm_certificate_arn" {
  type        = string
  description = "Optional ACM certificate ARN for HTTPS ALB listener (empty keeps HTTP listener only)."
  default     = ""
}

variable "initial_image_tag" {
  type        = string
  description = "Placeholder image tag used in Terraform-managed task definitions before CI registers sha-<commit> revisions."
  default     = "bootstrap"
}

variable "service_desired_count" {
  type        = number
  description = "Initial desired task count for ECS services (0 until CI pushes images)."
  default     = 0
}
