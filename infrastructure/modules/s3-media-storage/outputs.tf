output "bucket_name" {
  description = "Provisioned S3 media bucket name (value for S3_BUCKET env var)."
  value       = aws_s3_bucket.media.id
}

output "bucket_arn" {
  description = "ARN of the private S3 media bucket."
  value       = aws_s3_bucket.media.arn
}

output "kms_key_id" {
  description = "KMS Customer Managed Key ID encrypting the media bucket."
  value       = aws_kms_key.s3_media.key_id
}

output "kms_key_arn" {
  description = "ARN of the KMS Customer Managed Key."
  value       = aws_kms_key.s3_media.arn
}

output "kms_alias_name" {
  description = "KMS alias name."
  value       = aws_kms_alias.s3_media.name
}

output "api_task_role_arn" {
  description = "ARN of the ECS Fargate API task role for presigned S3 media operations."
  value       = aws_iam_role.api_task.arn
}

output "api_task_role_name" {
  description = "Name of the ECS Fargate API task role."
  value       = aws_iam_role.api_task.name
}

output "worker_task_role_arn" {
  description = "ARN of the ECS Fargate Worker task role for quarantine scanning and promotion."
  value       = aws_iam_role.worker_task.arn
}

output "worker_task_role_name" {
  description = "Name of the ECS Fargate Worker task role."
  value       = aws_iam_role.worker_task.name
}
