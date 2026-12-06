variable "environment" {
  description = "Deployment environment name (e.g., staging, production)."
  type        = string
}

variable "aws_region" {
  description = "AWS region for VPC and Gateway VPC endpoints."
  type        = string
}

variable "vpc_cidr" {
  description = "IPv4 CIDR block for the VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "az_count" {
  description = "Number of Availability Zones (2 for staging, 3 for production)."
  type        = number
  default     = 2
}

variable "nat_gateway_count" {
  description = "Number of NAT Gateways (1 cost-optimized for staging, az_count for HA prod)."
  type        = number
  default     = 1
}

variable "alb_ingress_cidrs" {
  description = "Allowed IPv4 CIDRs for ALB ingress (restrict to CloudFront / office CIDRs in prod)."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}
