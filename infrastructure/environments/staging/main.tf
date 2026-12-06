module "s3_media_storage" {
  source = "../../modules/s3-media-storage"

  environment                        = var.environment
  aws_region                         = var.aws_region
  bucket_name_override               = var.bucket_name_override
  cors_allowed_origins               = var.cors_allowed_origins
  kms_deletion_window_days           = var.kms_deletion_window_days
  quarantine_expiration_days         = var.quarantine_expiration_days
  noncurrent_version_expiration_days = var.noncurrent_version_expiration_days
  force_destroy                      = false
}
