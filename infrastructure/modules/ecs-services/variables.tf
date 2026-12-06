variable "environment" {
  type = string
}

variable "aws_region" {
  type = string
}

variable "vpc_id" {
  type = string
}

variable "public_subnet_ids" {
  type = list(string)
}

variable "private_app_subnet_ids" {
  type = list(string)
}

variable "alb_security_group_id" {
  type = string
}

variable "ecs_tasks_security_group_id" {
  type = string
}

variable "api_task_role_arn" {
  type = string
}

variable "worker_task_role_arn" {
  type = string
}

variable "ecr_repository_urls" {
  type = map(string)
}

variable "secrets_kms_key_arn" {
  type = string
}

variable "secret_arns" {
  type = map(string)
}

variable "ssm_parameter_arns" {
  type = map(string)
}

variable "s3_media_bucket" {
  type = string
}

variable "s3_media_kms_key_arn" {
  type = string
}

variable "acm_certificate_arn" {
  description = "Optional ACM certificate ARN for HTTPS:443 ALB listener; empty uses HTTP:80 for initial staging bootstrap."
  type        = string
  default     = ""
}

variable "initial_image_tag" {
  description = "Bootstrap container image tag prior to first GitHub Actions SHA rollout."
  type        = string
  default     = "bootstrap"
}

variable "service_desired_count" {
  description = "Initial ECS service desired task count (set 0 before first ECR image push; CI scales/updates on deploy)."
  type        = number
  default     = 0
}
