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

output "vpc_id" {
  description = "Staging VPC ID."
  value       = module.vpc.vpc_id
}

output "public_subnet_ids" {
  description = "Staging public subnet IDs for ALB."
  value       = module.vpc.public_subnet_ids
}

output "private_app_subnet_ids" {
  description = "Staging private app subnet IDs for ECS tasks."
  value       = module.vpc.private_app_subnet_ids
}

output "private_data_subnet_ids" {
  description = "Staging private data subnet IDs."
  value       = module.vpc.private_data_subnet_ids
}

output "nat_public_ips" {
  description = "Staging NAT Gateway Elastic IP addresses."
  value       = module.vpc.nat_public_ips
}

output "ecr_repository_urls" {
  description = "ECR repository URLs keyed by service name."
  value       = module.ecr_secrets.ecr_repository_urls
}

output "secrets_kms_key_arn" {
  description = "KMS CMK ARN encrypting staging secrets."
  value       = module.ecr_secrets.secrets_kms_key_arn
}

output "secret_arns" {
  description = "AWS Secrets Manager ARNs for runtime configuration."
  value       = module.ecr_secrets.secret_arns
}

output "ssm_parameter_arns" {
  description = "SSM Parameter Store ARNs for non-secret staging config."
  value       = module.ecr_secrets.ssm_parameter_arns
}

output "ecs_cluster_name" {
  description = "Staging ECS cluster name."
  value       = module.ecs_services.ecs_cluster_name
}

output "alb_dns_name" {
  description = "Staging Application Load Balancer DNS name."
  value       = module.ecs_services.alb_dns_name
}

output "ecs_service_names" {
  description = "Staging ECS service names."
  value = {
    api      = module.ecs_services.api_service_name
    realtime = module.ecs_services.realtime_service_name
    worker   = module.ecs_services.worker_service_name
  }
}

output "migrator_task_family" {
  description = "Task definition family for one-off Prisma migrations."
  value       = module.ecs_services.migrator_task_family
}
