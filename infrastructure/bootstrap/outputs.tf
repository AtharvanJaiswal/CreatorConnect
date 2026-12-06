output "terraform_state_bucket_name" {
  description = "S3 bucket storing Terraform remote state and native .tflock locks."
  value       = aws_s3_bucket.terraform_state.id
}

output "terraform_state_bucket_arn" {
  description = "ARN of the Terraform remote state bucket."
  value       = aws_s3_bucket.terraform_state.arn
}

output "terraform_state_kms_key_arn" {
  description = "ARN of the KMS CMK encrypting the Terraform state bucket."
  value       = aws_kms_key.terraform_state.arn
}

output "github_oidc_provider_arn" {
  description = "ARN of the GitHub Actions OIDC identity provider."
  value       = aws_iam_openid_connect_provider.github_actions.arn
}

output "github_staging_deploy_role_arn" {
  description = "ARN of the least-privilege GitHub Actions IAM role for staging deployments."
  value       = aws_iam_role.github_staging_deploy.arn
}
