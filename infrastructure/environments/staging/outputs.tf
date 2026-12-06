output "s3_bucket_name" {
  value = module.s3_media_storage.bucket_name
}

output "s3_bucket_arn" {
  value = module.s3_media_storage.bucket_arn
}

output "kms_key_arn" {
  value = module.s3_media_storage.kms_key_arn
}

output "kms_alias_name" {
  value = module.s3_media_storage.kms_alias_name
}

output "api_task_role_arn" {
  value = module.s3_media_storage.api_task_role_arn
}

output "worker_task_role_arn" {
  value = module.s3_media_storage.worker_task_role_arn
}
