# CreatorConnect — AWS VPC & Network Security Design (`ap-south-1`)

**Provisioning Status:** **DESIGN ONLY — NO VPC OR NETWORK RESOURCES CREATED**  
**Primary Region:** `ap-south-1` (Mumbai) | **Availability Zones:** `3` (`ap-south-1a`, `ap-south-1b`, `ap-south-1c`)

---

## 1. Non-Overlapping CIDR & Subnet Architecture

Ensure Staging (`10.20.0.0/16`) and Production (`10.10.0.0/16`) use non-overlapping IP spaces so future peering, Transit Gateway, or cross-environment telemetry never collide:

### Production VPC (`10.10.0.0/16` across 3 AZs)

| Subnet Tier               | AZs Covered      | CIDRs                                               | Internet Route (`IGW` / `NAT`)                                 | Hosted Workloads                                                      |
| :------------------------ | :--------------- | :-------------------------------------------------- | :------------------------------------------------------------- | :-------------------------------------------------------------------- |
| **Public Edge Subnets**   | `1a`, `1b`, `1c` | `10.10.0.0/20`, `10.10.16.0/20`, `10.10.32.0/20`    | Direct route to Internet Gateway (`0.0.0.0/0 -> igw`)          | Application Load Balancer (`ALB`), NAT Gateways (`1` per AZ)          |
| **Private App Subnets**   | `1a`, `1b`, `1c` | `10.10.48.0/20`, `10.10.64.0/20`, `10.10.80.0/20`   | Outbound ONLY via AZ-local NAT Gateway (`0.0.0.0/0 -> nat-az`) | ECS Fargate tasks: `web-shell`, `api`, `realtime`, `worker + clamav`  |
| **Isolated Data Subnets** | `1a`, `1b`, `1c` | `10.10.96.0/22`, `10.10.100.0/22`, `10.10.104.0/22` | **NO Internet route (`0.0.0.0/0` absent)**                     | RDS PostgreSQL 16 (Multi-AZ), ElastiCache Redis 7, RDS Proxy (Tier 3) |

### Staging VPC (`10.20.0.0/16` across 2 AZs: `ap-south-1a`, `ap-south-1b`)

- Public: `10.20.0.0/20`, `10.20.16.0/20` (`1` NAT Gateway in `1a`)
- Private App: `10.20.48.0/20`, `10.20.64.0/20` (ECS Fargate tasks + `prisma migrate deploy` one-off tasks)
- Isolated Data: `10.20.96.0/22`, `10.20.100.0/22` (Single-AZ RDS `db.t4g.small` & `cache.t4g.micro`)

---

## 2. Stateful Security Group Matrix (Least Privilege)

Zero `0.0.0.0/0` ingress rules on any compute, database, or cache resource.

| Security Group             | Allowed Inbound Sources & Ports                                                                                                                                                                                                                                                                   | Allowed Outbound Destinations                                                                                                                                                    |
| :------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`sg-alb-edge`**          | **Production:** AWS Managed Prefix List `com.amazonaws.global.cloudfront.origin-facing` (`443` ONLY) OR `0.0.0.0/0` (`443`, `80 -> 301`) behind Regional WAFv2.<br>**Note:** Enforce `X-Origin-Verify` shared secret header on ALB listener rule so direct IP hits bypass attempts receive `403`. | `3002` -> `sg-ecs-webshell`<br>`3000` -> `sg-ecs-api`<br>`3001` -> `sg-ecs-realtime`                                                                                             |
| **`sg-ecs-webshell`**      | `3002/tcp` ONLY from `sg-alb-edge`                                                                                                                                                                                                                                                                | `3000/tcp` -> `sg-ecs-api` (internal SSR `/api/*` rewrite)<br>`443/tcp` -> `0.0.0.0/0` via NAT (Supabase Auth client/SSR, Telemetry)                                             |
| **`sg-ecs-api`**           | `3000/tcp` ONLY from `sg-alb-edge` and `sg-ecs-webshell`                                                                                                                                                                                                                                          | `5432/tcp` -> `sg-rds-postgres`<br>`6379/tcp` -> `sg-elasticache-redis`<br>`443/tcp` -> S3 VPC GW Endpoint + NAT (Supabase JWKS/Admin, Razorpay)                                 |
| **`sg-ecs-realtime`**      | `3001/tcp` ONLY from `sg-alb-edge`                                                                                                                                                                                                                                                                | `5432/tcp` -> `sg-rds-postgres`<br>`6379/tcp` -> `sg-elasticache-redis`<br>`443/tcp` -> NAT (Supabase JWKS)                                                                      |
| **`sg-ecs-worker`**        | **NONE (Zero inbound rules)** (`worker` polls RDS/Redis & calls ClamAV over container task loopback `127.0.0.1:3310`)                                                                                                                                                                             | `5432/tcp` -> `sg-rds-postgres`<br>`6379/tcp` -> `sg-elasticache-redis`<br>`443/tcp` -> S3 VPC GW Endpoint + NAT (FCM, Resend, Supabase Admin erasure, ClamAV signature updates) |
| **`sg-rds-postgres`**      | `5432/tcp` ONLY from `sg-ecs-api`, `sg-ecs-realtime`, `sg-ecs-worker`, and `sg-ecs-migrator`                                                                                                                                                                                                      | **NONE**                                                                                                                                                                         |
| **`sg-elasticache-redis`** | `6379/tcp` (TLS) ONLY from `sg-ecs-api`, `sg-ecs-realtime`, `sg-ecs-worker`                                                                                                                                                                                                                       | **NONE**                                                                                                                                                                         |

---

## 3. Private Connectivity, Routing & Inspection Controls

1. **S3 Gateway VPC Endpoint (`com.amazonaws.ap-south-1.s3`):** Attached to all Private App route tables at **zero hourly or per-GB fee**, keeping presigned uploads/downloads verification (`HeadObject` in `api`), media quarantine scanning & derivative promotion (`worker`), and `external-storage-purge` completely off the public internet & NAT Gateway billing path.
2. **VPC Interface Endpoints (Production Tier 2/3):** `com.amazonaws.ap-south-1.ecr.api`, `ecr.dkr`, `logs`, and `secretsmanager` in Private App subnets with Private DNS enabled so ECS container startup & logging never cross NAT Gateways.
3. **Database Network Policy (`rds.force_ssl = 1`):** Reject non-TLS PostgreSQL TCP connections at the RDS parameter-group layer (`DATABASE_URL` includes `?sslmode=verify-full` with AWS RDS `ap-south-1` CA bundle).
4. **Redis TLS (`rediss://`):** Mandatory in-transit encryption (`transit_encryption_enabled = true`) + AUTH token on port `6379`.
5. **VPC Flow Logs:** Enabled across all VPC subnets streaming to KMS-encrypted CloudWatch Logs (`30d` staging / `90d` prod) to detect unexpected east-west scans or anomalous egress.
6. **Zero Bastion / Zero SSH:** No EC2 jump boxes or open port `22`. Ad-hoc database/container inspection uses audited **AWS Systems Manager Session Manager / ECS Exec** scoped behind IAM Identity Center + MFA.
