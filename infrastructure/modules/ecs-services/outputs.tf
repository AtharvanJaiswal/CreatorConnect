output "ecs_cluster_name" {
  value = aws_ecs_cluster.main.name
}

output "ecs_cluster_arn" {
  value = aws_ecs_cluster.main.arn
}

output "alb_dns_name" {
  value = aws_lb.main.dns_name
}

output "alb_arn" {
  value = aws_lb.main.arn
}

output "ecs_execution_role_arn" {
  value = aws_iam_role.ecs_task_execution.arn
}

output "realtime_task_role_arn" {
  value = aws_iam_role.realtime_task.arn
}

output "migrator_task_role_arn" {
  value = aws_iam_role.migrator_task.arn
}

output "api_service_name" {
  value = aws_ecs_service.api.name
}

output "realtime_service_name" {
  value = aws_ecs_service.realtime.name
}

output "worker_service_name" {
  value = aws_ecs_service.worker.name
}

output "migrator_task_family" {
  value = aws_ecs_task_definition.migrator.family
}
