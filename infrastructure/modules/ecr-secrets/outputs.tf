output "ecr_repository_urls" {
  value = { for k, v in aws_ecr_repository.backend : k => v.repository_url }
}

output "secrets_kms_key_arn" {
  value = aws_kms_key.secrets.arn
}

output "secret_arns" {
  value = { for k, v in aws_secretsmanager_secret.runtime : k => v.arn }
}

output "ssm_parameter_arns" {
  value = {
    cors_origin                    = aws_ssm_parameter.cors_origin.arn
    supabase_jwt_issuer            = aws_ssm_parameter.supabase_jwt_issuer.arn
    supabase_jwks_url              = aws_ssm_parameter.supabase_jwks_url.arn
    s3_media_bucket                = aws_ssm_parameter.s3_media_bucket.arn
    phase_3b9_governance_approved  = aws_ssm_parameter.phase_3b9_governance_approved.arn
    google_client_id               = aws_ssm_parameter.google_client_id.arn
    meta_app_id                    = aws_ssm_parameter.meta_app_id.arn
    social_oauth_redirect_base_url = aws_ssm_parameter.social_oauth_redirect_base_url.arn
  }
}
