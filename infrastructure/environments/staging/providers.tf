terraform {
  required_version = ">= 1.10.0"

  backend "s3" {
    bucket       = "creatorconnect-terraform-state-545746364834"
    key          = "environments/staging/terraform.tfstate"
    region       = "ap-southeast-2"
    encrypt      = true
    kms_key_id   = "alias/cc-terraform-state"
    use_lockfile = true
  }

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
}

provider "aws" {
  region  = var.aws_region
  profile = var.aws_profile != "" ? var.aws_profile : null

  default_tags {
    tags = {
      Project     = "CreatorConnect"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  }
}
