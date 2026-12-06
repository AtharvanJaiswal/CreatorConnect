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

module "vpc" {
  source = "../../modules/vpc"

  environment       = var.environment
  aws_region        = var.aws_region
  vpc_cidr          = var.vpc_cidr
  az_count          = var.az_count
  nat_gateway_count = var.nat_gateway_count
  alb_ingress_cidrs = var.alb_ingress_cidrs
}

module "ecr_secrets" {
  source = "../../modules/ecr-secrets"

  environment              = var.environment
  ecr_repositories         = ["cc-api", "cc-realtime", "cc-worker"]
  ecr_retain_image_count   = 10
  kms_deletion_window_days = var.kms_deletion_window_days
  cors_origin              = join(",", var.cors_allowed_origins)
  supabase_jwt_issuer      = var.supabase_jwt_issuer
  supabase_jwks_url        = var.supabase_jwks_url
  s3_media_bucket          = module.s3_media_storage.bucket_name
}

module "ecs_services" {
  source = "../../modules/ecs-services"

  environment                 = var.environment
  aws_region                  = var.aws_region
  vpc_id                      = module.vpc.vpc_id
  public_subnet_ids           = module.vpc.public_subnet_ids
  private_app_subnet_ids      = module.vpc.private_app_subnet_ids
  alb_security_group_id       = module.vpc.alb_security_group_id
  ecs_tasks_security_group_id = module.vpc.ecs_tasks_security_group_id
  api_task_role_arn           = module.s3_media_storage.api_task_role_arn
  worker_task_role_arn        = module.s3_media_storage.worker_task_role_arn
  ecr_repository_urls         = module.ecr_secrets.ecr_repository_urls
  secrets_kms_key_arn         = module.ecr_secrets.secrets_kms_key_arn
  secret_arns                 = module.ecr_secrets.secret_arns
  ssm_parameter_arns          = module.ecr_secrets.ssm_parameter_arns
  s3_media_bucket             = module.s3_media_storage.bucket_name
  s3_media_kms_key_arn        = module.s3_media_storage.kms_key_arn
  acm_certificate_arn         = var.acm_certificate_arn
  initial_image_tag           = var.initial_image_tag
  service_desired_count       = var.service_desired_count
}
