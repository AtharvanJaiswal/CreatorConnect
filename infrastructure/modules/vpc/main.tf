data "aws_availability_zones" "available" {
  state = "available"
}

locals {
  azs = slice(data.aws_availability_zones.available.names, 0, var.az_count)
}

# ------------------------------------------------------------------------------
# VPC & Internet Gateway
# ------------------------------------------------------------------------------

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name        = "cc-${var.environment}-vpc"
    Environment = var.environment
    Component   = "networking"
  }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = {
    Name        = "cc-${var.environment}-igw"
    Environment = var.environment
    Component   = "networking"
  }
}

# ------------------------------------------------------------------------------
# Public, Private-App (ECS), and Private-Data Subnets Across AZs
# ------------------------------------------------------------------------------

resource "aws_subnet" "public" {
  count                   = var.az_count
  vpc_id                  = aws_vpc.main.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 8, count.index)
  availability_zone       = local.azs[count.index]
  map_public_ip_on_launch = false

  tags = {
    Name        = "cc-${var.environment}-public-${local.azs[count.index]}"
    Environment = var.environment
    Tier        = "public"
  }
}

resource "aws_subnet" "private_app" {
  count             = var.az_count
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, 10 + count.index)
  availability_zone = local.azs[count.index]

  tags = {
    Name        = "cc-${var.environment}-private-app-${local.azs[count.index]}"
    Environment = var.environment
    Tier        = "private-app"
  }
}

resource "aws_subnet" "private_data" {
  count             = var.az_count
  vpc_id            = aws_vpc.main.id
  cidr_block        = cidrsubnet(var.vpc_cidr, 8, 20 + count.index)
  availability_zone = local.azs[count.index]

  tags = {
    Name        = "cc-${var.environment}-private-data-${local.azs[count.index]}"
    Environment = var.environment
    Tier        = "private-data"
  }
}

# ------------------------------------------------------------------------------
# NAT Gateway (1 in Staging for Cost Optimization)
# ------------------------------------------------------------------------------

resource "aws_eip" "nat" {
  count  = var.nat_gateway_count
  domain = "vpc"

  tags = {
    Name        = "cc-${var.environment}-nat-eip-${count.index}"
    Environment = var.environment
    Component   = "networking"
  }
}

resource "aws_nat_gateway" "main" {
  count         = var.nat_gateway_count
  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id

  depends_on = [aws_internet_gateway.main]

  tags = {
    Name        = "cc-${var.environment}-nat-${count.index}"
    Environment = var.environment
    Component   = "networking"
  }
}

# ------------------------------------------------------------------------------
# Route Tables & Free S3 Gateway VPC Endpoint
# ------------------------------------------------------------------------------

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = {
    Name        = "cc-${var.environment}-public-rt"
    Environment = var.environment
  }
}

resource "aws_route_table_association" "public" {
  count          = var.az_count
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "private" {
  count  = var.az_count
  vpc_id = aws_vpc.main.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.main[min(count.index, var.nat_gateway_count - 1)].id
  }

  tags = {
    Name        = "cc-${var.environment}-private-rt-${count.index}"
    Environment = var.environment
  }
}

resource "aws_route_table_association" "private_app" {
  count          = var.az_count
  subnet_id      = aws_subnet.private_app[count.index].id
  route_table_id = aws_route_table.private[count.index].id
}

resource "aws_route_table_association" "private_data" {
  count          = var.az_count
  subnet_id      = aws_subnet.private_data[count.index].id
  route_table_id = aws_route_table.private[count.index].id
}

resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.main.id
  service_name      = "com.amazonaws.${var.aws_region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = aws_route_table.private[*].id

  tags = {
    Name        = "cc-${var.environment}-s3-gw-vpce"
    Environment = var.environment
    Component   = "networking"
  }
}

# ------------------------------------------------------------------------------
# Least-Privilege Security Groups (ALB, ECS Tasks, Data Tier)
# ------------------------------------------------------------------------------

resource "aws_security_group" "alb" {
  name        = "cc-${var.environment}-alb-sg"
  description = "Internet-facing ALB ingress for HTTPS/HTTP traffic"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name        = "cc-${var.environment}-alb-sg"
    Environment = var.environment
  }
}

resource "aws_vpc_security_group_ingress_rule" "alb_http" {
  for_each          = toset(var.alb_ingress_cidrs)
  security_group_id = aws_security_group.alb.id
  cidr_ipv4         = each.value
  from_port         = 80
  to_port           = 80
  ip_protocol       = "tcp"
  description       = "Allow HTTP ingress on ALB"
}

resource "aws_vpc_security_group_ingress_rule" "alb_https" {
  for_each          = toset(var.alb_ingress_cidrs)
  security_group_id = aws_security_group.alb.id
  cidr_ipv4         = each.value
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
  description       = "Allow HTTPS ingress on ALB"
}

resource "aws_vpc_security_group_egress_rule" "alb_to_api" {
  security_group_id            = aws_security_group.alb.id
  referenced_security_group_id = aws_security_group.ecs_tasks.id
  from_port                    = 3000
  to_port                      = 3000
  ip_protocol                  = "tcp"
  description                  = "Forward API requests to ECS API tasks"
}

resource "aws_vpc_security_group_egress_rule" "alb_to_realtime" {
  security_group_id            = aws_security_group.alb.id
  referenced_security_group_id = aws_security_group.ecs_tasks.id
  from_port                    = 3001
  to_port                      = 3001
  ip_protocol                  = "tcp"
  description                  = "Forward Socket.IO WebSocket requests to ECS Realtime tasks"
}

resource "aws_security_group" "ecs_tasks" {
  name        = "cc-${var.environment}-ecs-tasks-sg"
  description = "Private ECS Fargate tasks (api, realtime, worker, migrator)"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name        = "cc-${var.environment}-ecs-tasks-sg"
    Environment = var.environment
  }
}

resource "aws_vpc_security_group_ingress_rule" "ecs_api_from_alb" {
  security_group_id            = aws_security_group.ecs_tasks.id
  referenced_security_group_id = aws_security_group.alb.id
  from_port                    = 3000
  to_port                      = 3000
  ip_protocol                  = "tcp"
  description                  = "Allow API HTTP traffic strictly from ALB"
}

resource "aws_vpc_security_group_ingress_rule" "ecs_realtime_from_alb" {
  security_group_id            = aws_security_group.ecs_tasks.id
  referenced_security_group_id = aws_security_group.alb.id
  from_port                    = 3001
  to_port                      = 3001
  ip_protocol                  = "tcp"
  description                  = "Allow Realtime Socket.IO traffic strictly from ALB"
}

resource "aws_vpc_security_group_egress_rule" "ecs_egress_all" {
  security_group_id = aws_security_group.ecs_tasks.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "-1"
  description       = "Allow ECS tasks outbound traffic to S3 endpoint, NAT HTTPS (Supabase/Razorpay/ClamAV), and DB/Redis"
}

resource "aws_security_group" "data" {
  name        = "cc-${var.environment}-data-sg"
  description = "Isolated PostgreSQL (5432) and Redis (6379) data tier security group"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name        = "cc-${var.environment}-data-sg"
    Environment = var.environment
  }
}

resource "aws_vpc_security_group_ingress_rule" "data_postgres_from_ecs" {
  security_group_id            = aws_security_group.data.id
  referenced_security_group_id = aws_security_group.ecs_tasks.id
  from_port                    = 5432
  to_port                      = 5432
  ip_protocol                  = "tcp"
  description                  = "Allow PostgreSQL strictly from ECS tasks"
}

resource "aws_vpc_security_group_ingress_rule" "data_redis_from_ecs" {
  security_group_id            = aws_security_group.data.id
  referenced_security_group_id = aws_security_group.ecs_tasks.id
  from_port                    = 6379
  to_port                      = 6379
  ip_protocol                  = "tcp"
  description                  = "Allow Redis strictly from ECS tasks"
}
