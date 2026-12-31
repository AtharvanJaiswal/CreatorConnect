data "aws_caller_identity" "current" {}

locals {
  account_id     = data.aws_caller_identity.current.account_id
  ecs_source_arn = "arn:aws:ecs:${var.aws_region}:${local.account_id}:*"
  use_https      = var.acm_certificate_arn != ""
  api_image      = "${var.ecr_repository_urls["cc-api"]}:${var.initial_image_tag}"
  realtime_image = "${var.ecr_repository_urls["cc-realtime"]}:${var.initial_image_tag}"
  worker_image   = "${var.ecr_repository_urls["cc-worker"]}:${var.initial_image_tag}"
}

# ------------------------------------------------------------------------------
# CloudWatch Log Groups for ECS Fargate Runtimes
# ------------------------------------------------------------------------------

resource "aws_cloudwatch_log_group" "ecs" {
  for_each          = toset(["api", "realtime", "worker", "migrator"])
  name              = "/ecs/cc-${var.environment}-${each.value}"
  retention_in_days = 30

  tags = {
    Name        = "/ecs/cc-${var.environment}-${each.value}"
    Environment = var.environment
    Service     = each.value
  }
}

# ------------------------------------------------------------------------------
# ECS Cluster
# ------------------------------------------------------------------------------

resource "aws_ecs_cluster" "main" {
  name = "cc-${var.environment}"

  setting {
    name  = "containerInsights"
    value = "enabled"
  }

  tags = {
    Name        = "cc-${var.environment}"
    Environment = var.environment
    Component   = "compute"
  }
}

# ------------------------------------------------------------------------------
# IAM Execution Role & Minimal Task Roles (Realtime + Migrator)
# ------------------------------------------------------------------------------

data "aws_iam_policy_document" "ecs_assume_role" {
  statement {
    sid     = "AllowEcsTasksAssumeRoleWithConfusedDeputyGuard"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }

    condition {
      test     = "StringEquals"
      variable = "aws:SourceAccount"
      values   = [local.account_id]
    }

    condition {
      test     = "ArnLike"
      variable = "aws:SourceArn"
      values   = [local.ecs_source_arn]
    }
  }
}

resource "aws_iam_role" "ecs_task_execution" {
  name               = "cc-${var.environment}-ecs-execution-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume_role.json

  tags = {
    Name        = "cc-${var.environment}-ecs-execution-role"
    Environment = var.environment
    Component   = "compute"
  }
}

resource "aws_iam_role_policy_attachment" "ecs_execution_managed" {
  role       = aws_iam_role.ecs_task_execution.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy"
}

data "aws_iam_policy_document" "ecs_execution_secrets" {
  statement {
    sid       = "ReadRuntimeSecretsManagerValues"
    effect    = "Allow"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = values(var.secret_arns)
  }

  statement {
    sid       = "ReadRuntimeSsmParameters"
    effect    = "Allow"
    actions   = ["ssm:GetParameters", "ssm:GetParameter"]
    resources = values(var.ssm_parameter_arns)
  }

  statement {
    sid       = "DecryptSecretsKmsKey"
    effect    = "Allow"
    actions   = ["kms:Decrypt"]
    resources = [var.secrets_kms_key_arn]
  }
}

resource "aws_iam_role_policy" "ecs_execution_secrets" {
  name   = "cc-${var.environment}-ecs-execution-secrets"
  role   = aws_iam_role.ecs_task_execution.id
  policy = data.aws_iam_policy_document.ecs_execution_secrets.json
}

resource "aws_iam_role" "realtime_task" {
  name               = "cc-${var.environment}-realtime-task-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume_role.json

  tags = {
    Name        = "cc-${var.environment}-realtime-task-role"
    Environment = var.environment
    Service     = "realtime"
  }
}

resource "aws_iam_role" "migrator_task" {
  name               = "cc-${var.environment}-migrator-task-role"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume_role.json

  tags = {
    Name        = "cc-${var.environment}-migrator-task-role"
    Environment = var.environment
    Service     = "migrator"
  }
}

# ------------------------------------------------------------------------------
# Application Load Balancer (3600s Timeout + Sticky Sessions for Socket.IO)
# ------------------------------------------------------------------------------

resource "aws_lb" "main" {
  name                       = "cc-${var.environment}-alb"
  internal                   = false
  load_balancer_type         = "application"
  security_groups            = [var.alb_security_group_id]
  subnets                    = var.public_subnet_ids
  drop_invalid_header_fields = true
  idle_timeout               = 3600

  tags = {
    Name        = "cc-${var.environment}-alb"
    Environment = var.environment
    Component   = "networking"
  }
}

resource "aws_lb_target_group" "api" {
  name                 = "cc-${var.environment}-api-tg"
  port                 = 3000
  protocol             = "HTTP"
  target_type          = "ip"
  vpc_id               = var.vpc_id
  deregistration_delay = 30

  health_check {
    enabled             = true
    path                = "/health"
    protocol            = "HTTP"
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }

  tags = {
    Name        = "cc-${var.environment}-api-tg"
    Environment = var.environment
  }
}

resource "aws_lb_target_group" "realtime" {
  name                 = "cc-${var.environment}-rt-tg"
  port                 = 3001
  protocol             = "HTTP"
  target_type          = "ip"
  vpc_id               = var.vpc_id
  deregistration_delay = 30

  stickiness {
    enabled         = true
    type            = "lb_cookie"
    cookie_duration = 86400
  }

  health_check {
    enabled             = true
    path                = "/health"
    protocol            = "HTTP"
    matcher             = "200"
    interval            = 30
    timeout             = 5
    healthy_threshold   = 2
    unhealthy_threshold = 3
  }

  tags = {
    Name        = "cc-${var.environment}-rt-tg"
    Environment = var.environment
  }
}

resource "aws_lb_listener" "http_forward" {
  count             = local.use_https ? 0 : 1
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "application/json"
      message_body = jsonencode({ error = "Not Found" })
      status_code  = "404"
    }
  }
}

resource "aws_lb_listener" "http_redirect" {
  count             = local.use_https ? 1 : 0
  load_balancer_arn = aws_lb.main.arn
  port              = 80
  protocol          = "HTTP"

  default_action {
    type = "redirect"
    redirect {
      port        = "443"
      protocol    = "HTTPS"
      status_code = "HTTP_301"
    }
  }
}

resource "aws_lb_listener" "https" {
  count             = local.use_https ? 1 : 0
  load_balancer_arn = aws_lb.main.arn
  port              = 443
  protocol          = "HTTPS"
  ssl_policy        = "ELBSecurityPolicy-TLS13-1-2-2021-06"
  certificate_arn   = var.acm_certificate_arn

  default_action {
    type = "fixed-response"
    fixed_response {
      content_type = "application/json"
      message_body = jsonencode({ error = "Not Found" })
      status_code  = "404"
    }
  }
}

locals {
  routing_listener_arn = local.use_https ? aws_lb_listener.https[0].arn : aws_lb_listener.http_forward[0].arn
}

resource "aws_lb_listener_rule" "realtime_socket_io" {
  listener_arn = local.routing_listener_arn
  priority     = 10

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.realtime.arn
  }

  condition {
    path_pattern {
      values = ["/socket.io", "/socket.io/*"]
    }
  }
}

resource "aws_lb_listener_rule" "api_routes" {
  listener_arn = local.routing_listener_arn
  priority     = 20

  action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }

  condition {
    path_pattern {
      values = ["/api/*", "/health", "/ready", "/docs", "/docs/*"]
    }
  }
}

# ------------------------------------------------------------------------------
# ECS Fargate Task Definitions (api, realtime, worker+clamav, migrator)
# ------------------------------------------------------------------------------

resource "aws_ecs_task_definition" "api" {
  family                   = "cc-${var.environment}-api"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = var.api_task_role_arn

  container_definitions = jsonencode([
    {
      name      = "api"
      image     = local.api_image
      essential = true
      portMappings = [
        {
          containerPort = 3000
          hostPort      = 3000
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "APP_ENV", value = var.environment },
        { name = "PORT", value = "3000" },
        { name = "HOST", value = "0.0.0.0" },
        { name = "LOG_LEVEL", value = "info" },
        { name = "TRUST_PROXY", value = "true" },
        { name = "STORAGE_PROVIDER", value = "s3" },
        { name = "AWS_REGION", value = var.aws_region },
        { name = "S3_BUCKET", value = var.s3_media_bucket },
        { name = "S3_MEDIA_BUCKET", value = var.s3_media_bucket },
        { name = "AWS_KMS_KEY_ARN", value = var.s3_media_kms_key_arn },
      ]
      secrets = [
        { name = "DATABASE_URL", valueFrom = var.secret_arns["database_url"] },
        { name = "REDIS_URL", valueFrom = var.secret_arns["redis_url"] },
        { name = "SUPABASE_SERVICE_ROLE_KEY", valueFrom = var.secret_arns["supabase_service_role_key"] },
        { name = "RAZORPAY_KEY_ID", valueFrom = var.secret_arns["razorpay_key_id"] },
        { name = "RAZORPAY_KEY_SECRET", valueFrom = var.secret_arns["razorpay_key_secret"] },
        { name = "RAZORPAY_WEBHOOK_SECRET", valueFrom = var.secret_arns["razorpay_webhook_secret"] },
        { name = "PRIVACY_HMAC_SECRET", valueFrom = var.secret_arns["privacy_hmac_secret"] },
        { name = "GOOGLE_CLIENT_SECRET", valueFrom = var.secret_arns["google_client_secret"] },
        { name = "YOUTUBE_API_KEY", valueFrom = var.secret_arns["youtube_api_key"] },
        { name = "META_APP_SECRET", valueFrom = var.secret_arns["meta_app_secret"] },
        { name = "SOCIAL_TOKEN_ENCRYPTION_KEY", valueFrom = var.secret_arns["social_token_encryption_key"] },
        { name = "PAYOUT_ENCRYPTION_KEY", valueFrom = var.secret_arns["payout_encryption_key"] },
        { name = "FIREBASE_SERVICE_ACCOUNT_JSON", valueFrom = var.secret_arns["firebase_service_account_json"] },
        { name = "CORS_ORIGIN", valueFrom = var.ssm_parameter_arns["cors_origin"] },
        { name = "SUPABASE_JWT_ISSUER", valueFrom = var.ssm_parameter_arns["supabase_jwt_issuer"] },
        { name = "SUPABASE_JWKS_URL", valueFrom = var.ssm_parameter_arns["supabase_jwks_url"] },
        { name = "PHASE_3B9_GOVERNANCE_APPROVED", valueFrom = var.ssm_parameter_arns["phase_3b9_governance_approved"] },
        { name = "GOOGLE_CLIENT_ID", valueFrom = var.ssm_parameter_arns["google_client_id"] },
        { name = "META_APP_ID", valueFrom = var.ssm_parameter_arns["meta_app_id"] },
        { name = "SOCIAL_OAUTH_REDIRECT_BASE_URL", valueFrom = var.ssm_parameter_arns["social_oauth_redirect_base_url"] },
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "curl -f http://127.0.0.1:3000/health || exit 1"]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 15
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs["api"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "api"
        }
      }
    }
  ])

  tags = {
    Name        = "cc-${var.environment}-api"
    Environment = var.environment
    Service     = "api"
  }
}

resource "aws_ecs_task_definition" "realtime" {
  family                   = "cc-${var.environment}-realtime"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "256"
  memory                   = "512"
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.realtime_task.arn

  container_definitions = jsonencode([
    {
      name      = "realtime"
      image     = local.realtime_image
      essential = true
      portMappings = [
        {
          containerPort = 3001
          hostPort      = 3001
          protocol      = "tcp"
        }
      ]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "APP_ENV", value = var.environment },
        { name = "PORT", value = "3001" },
        { name = "HOST", value = "0.0.0.0" },
        { name = "LOG_LEVEL", value = "info" },
      ]
      secrets = [
        { name = "DATABASE_URL", valueFrom = var.secret_arns["database_url"] },
        { name = "REDIS_URL", valueFrom = var.secret_arns["redis_url"] },
        { name = "CORS_ORIGIN", valueFrom = var.ssm_parameter_arns["cors_origin"] },
        { name = "SUPABASE_JWT_ISSUER", valueFrom = var.ssm_parameter_arns["supabase_jwt_issuer"] },
        { name = "SUPABASE_JWKS_URL", valueFrom = var.ssm_parameter_arns["supabase_jwks_url"] },
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "curl -f http://127.0.0.1:3001/health || exit 1"]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 15
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs["realtime"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "realtime"
        }
      }
    }
  ])

  tags = {
    Name        = "cc-${var.environment}-realtime"
    Environment = var.environment
    Service     = "realtime"
  }
}

resource "aws_ecs_task_definition" "worker" {
  family                   = "cc-${var.environment}-worker"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "1024"
  memory                   = "3072"
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = var.worker_task_role_arn

  container_definitions = jsonencode([
    {
      name              = "clamav"
      image             = "clamav/clamav:1.4.7-debian13-slim"
      essential         = true
      memoryReservation = 1536
      portMappings = [
        {
          containerPort = 3310
          hostPort      = 3310
          protocol      = "tcp"
        }
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "clamdcheck.sh || exit 1"]
        interval    = 30
        timeout     = 10
        retries     = 5
        startPeriod = 300
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs["worker"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "clamav"
        }
      }
    },
    {
      name              = "worker"
      image             = local.worker_image
      essential         = true
      memoryReservation = 1024
      dependsOn = [
        {
          containerName = "clamav"
          condition     = "HEALTHY"
        }
      ]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "APP_ENV", value = var.environment },
        { name = "LOG_LEVEL", value = "info" },
        { name = "STORAGE_PROVIDER", value = "s3" },
        { name = "AWS_REGION", value = var.aws_region },
        { name = "S3_BUCKET", value = var.s3_media_bucket },
        { name = "S3_MEDIA_BUCKET", value = var.s3_media_bucket },
        { name = "CLAMAV_HOST", value = "127.0.0.1" },
        { name = "CLAMAV_PORT", value = "3310" },
      ]
      secrets = [
        { name = "DATABASE_URL", valueFrom = var.secret_arns["database_url"] },
        { name = "REDIS_URL", valueFrom = var.secret_arns["redis_url"] },
        { name = "SUPABASE_SERVICE_ROLE_KEY", valueFrom = var.secret_arns["supabase_service_role_key"] },
        { name = "PAYOUT_ENCRYPTION_KEY", valueFrom = var.secret_arns["payout_encryption_key"] },
        { name = "FIREBASE_SERVICE_ACCOUNT_JSON", valueFrom = var.secret_arns["firebase_service_account_json"] },
      ]
      healthCheck = {
        command     = ["CMD-SHELL", "tr '\\0' ' ' < /proc/1/cmdline | grep -q \"apps/worker/dist/main.js\" || exit 1"]
        interval    = 30
        timeout     = 5
        retries     = 3
        startPeriod = 30
      }
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs["worker"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "worker"
        }
      }
    }
  ])

  tags = {
    Name        = "cc-${var.environment}-worker"
    Environment = var.environment
    Service     = "worker"
  }
}

resource "aws_ecs_task_definition" "migrator" {
  family                   = "cc-${var.environment}-migrator"
  network_mode             = "awsvpc"
  requires_compatibilities = ["FARGATE"]
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.ecs_task_execution.arn
  task_role_arn            = aws_iam_role.migrator_task.arn

  container_definitions = jsonencode([
    {
      name      = "migrator"
      image     = local.api_image
      essential = true
      command   = ["sh", "-c", "pnpm --filter @creatorconnect/database db:migrate && pnpm --filter @creatorconnect/database db:seed"]
      environment = [
        { name = "NODE_ENV", value = "production" },
        { name = "APP_ENV", value = var.environment },
      ]
      secrets = [
        { name = "DATABASE_URL", valueFrom = var.secret_arns["database_url"] },
        { name = "DIRECT_URL", valueFrom = var.secret_arns["direct_url"] },
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.ecs["migrator"].name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "migrator"
        }
      }
    }
  ])

  tags = {
    Name        = "cc-${var.environment}-migrator"
    Environment = var.environment
    Service     = "migrator"
  }
}

# ------------------------------------------------------------------------------
# ECS Fargate Services (with Circuit-Breaker Auto-Rollback)
# ------------------------------------------------------------------------------

resource "aws_ecs_service" "api" {
  name                              = "cc-${var.environment}-api"
  cluster                           = aws_ecs_cluster.main.id
  task_definition                   = aws_ecs_task_definition.api.arn
  desired_count                     = var.service_desired_count
  launch_type                       = "FARGATE"
  health_check_grace_period_seconds = 60

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = var.private_app_subnet_ids
    security_groups  = [var.ecs_tasks_security_group_id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.api.arn
    container_name   = "api"
    container_port   = 3000
  }

  lifecycle {
    ignore_changes = [task_definition, desired_count]
  }

  depends_on = [aws_lb_listener_rule.api_routes]

  tags = {
    Name        = "cc-${var.environment}-api-service"
    Environment = var.environment
  }
}

resource "aws_ecs_service" "realtime" {
  name                              = "cc-${var.environment}-realtime"
  cluster                           = aws_ecs_cluster.main.id
  task_definition                   = aws_ecs_task_definition.realtime.arn
  desired_count                     = var.service_desired_count
  launch_type                       = "FARGATE"
  health_check_grace_period_seconds = 60

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = var.private_app_subnet_ids
    security_groups  = [var.ecs_tasks_security_group_id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.realtime.arn
    container_name   = "realtime"
    container_port   = 3001
  }

  lifecycle {
    ignore_changes = [task_definition, desired_count]
  }

  depends_on = [aws_lb_listener_rule.realtime_socket_io]

  tags = {
    Name        = "cc-${var.environment}-realtime-service"
    Environment = var.environment
  }
}

resource "aws_ecs_service" "worker" {
  name            = "cc-${var.environment}-worker"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.worker.arn
  desired_count   = var.service_desired_count
  launch_type     = "FARGATE"

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = var.private_app_subnet_ids
    security_groups  = [var.ecs_tasks_security_group_id]
    assign_public_ip = false
  }

  lifecycle {
    ignore_changes = [task_definition, desired_count]
  }

  tags = {
    Name        = "cc-${var.environment}-worker-service"
    Environment = var.environment
  }
}
