variable "aws_region" {
  description = "Target AWS region for shared Terraform remote state and OIDC staging deployment."
  type        = string
  default     = "ap-southeast-2"
}

variable "aws_profile" {
  description = "Optional local AWS CLI profile; leave empty when exporting temporary STS credentials."
  type        = string
  default     = ""
}

variable "github_repository" {
  description = "GitHub owner/repo allowed to assume the GitHub Actions deployment role via OIDC."
  type        = string
  default     = "AtharvanJaiswal/CreatorConnect"
}

variable "state_bucket_name_override" {
  description = "Optional override for the remote state bucket; defaults to creatorconnect-terraform-state-<account_id>."
  type        = string
  default     = ""
}

variable "kms_deletion_window_days" {
  type    = number
  default = 30
}

variable "github_oidc_thumbprints" {
  description = "TLS certificate SHA-1 thumbprints for token.actions.githubusercontent.com."
  type        = list(string)
  default = [
    "6938fd4d98bab03faadb97b34396831e3780aea1",
    "1c58a3a8518e8759bf075b76b750d4f2df264fcd",
  ]
}
