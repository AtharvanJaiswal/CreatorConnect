# CreatorConnect — AWS Production Deployment Plan (`ap-south-1`)

**Provisioning Status:** **DESIGN ONLY — REQUIRES STAGING SIGN-OFF & GOVERNANCE GATE**  
**Primary Region:** `ap-south-1` (Mumbai) | Availability Zones: `3` (`ap-south-1a`, `ap-south-1b`, `ap-south-1c`)  
**Traffic Targets:** Admin Web Console + Android/iOS Mobile API + Realtime Socket.IO + Background Worker  
**Production Branch:** `main` (Promotion strictly `dev` -> `staging` soak & QA -> Manual Approval -> PR to `main`)

---

## 1. High-Availability Production Topology

| Tier                | Service / Sizing Baseline                                                                              | HA & Scaling Architecture                                                                                                                                                                                                              |
| :------------------ | :----------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Edge**            | **Amazon CloudFront + AWS WAFv2 + ACM**                                                                | Edge TLS 1.3 termination, DDoS protection (Shield Standard / optional Shield Advanced if scale requires), custom origin verification header (`X-Origin-Verify` rotated in Secrets Manager) so ALB rejects direct internet bypass       |
| **Ingress**         | **Application Load Balancer (Multi-AZ)**                                                               | `3` AZ public subnets, WAFv2 or SG restricted to CloudFront Managed Prefix List (`com.amazonaws.global.cloudfront.origin-facing`), `idle_timeout = 3600s` for `/socket.io/*`, sticky sessions (`lb_cookie`) on `realtime` target group |
| **Egress**          | **NAT Gateways (`2–3` AZs)**                                                                           | `1` NAT Gateway per active AZ (`ap-south-1a`, `1b`, optional `1c`) eliminating cross-AZ NAT charges & single-AZ egress SPOF for Supabase JWKS, Razorpay, FCM, Resend                                                                   |
| **ECS `web-shell`** | Fargate `0.5 vCPU / 1 GB` (`2–6` tasks across `3` AZs)                                                 | Target tracking autoscaling @ `65%` CPU & ALB `RequestCountPerTarget`; Blue/Green weighted deployment                                                                                                                                  |
| **ECS `api`**       | Fargate `1 vCPU / 2 GB` (`2–10` tasks across `3` AZs)                                                  | Minimum `2` tasks across `2+` AZs; target tracking @ `60%` CPU & `p95` response alarm; `deregistration_delay = 30s`                                                                                                                    |
| **ECS `realtime`**  | Fargate `0.5 vCPU / 1 GB` (`2–8` tasks across `3` AZs)                                                 | `@socket.io/redis-adapter` cross-node Pub/Sub; `deregistration_delay = 60s` + graceful `SIGTERM` socket drain (`apps/realtime/src/main.ts`) avoiding thundering-herd reconnect spikes                                                  |
| **ECS `worker`**    | Fargate `worker` (`1 vCPU / 2 GB`) + `clamav` sidecar (`1 vCPU / 2 GB`), `2–4` tasks                   | Outbox lease locking (`claimOutboxEvents` DB leases) guarantees safe concurrent worker polling across replicas (`2+` tasks for AZ redundancy); scales on custom CloudWatch metric `OutboxLag` + BullMQ `WaitingJobs`                   |
| **Database**        | **Amazon RDS PostgreSQL 16 Multi-AZ** (`db.m6g.large` initial; `db.r6g.large` scaled)                  | Synchronous standby replica across AZs (< `60s` automatic failover), `100 GB+ gp3` storage (`3000 IOPS` base, storage autoscaling capped), `35d` automated backup retention + final snapshot deletion protection ON                    |
| **Cache / Queue**   | **Amazon ElastiCache Redis 7 Replication Group** (`cache.t4g.small` initial; `cache.r6g.large` scaled) | Primary + `1–2` Multi-AZ read replicas with Auto-Failover ON, `rediss://` TLS + AUTH token, `noeviction` parameter group                                                                                                               |
| **Storage**         | **Amazon S3 (Standard + Intelligent-Tiering)**                                                         | Same-region KMS CMK encryption, Versioning ON, Object Lock (Compliance/Governance mode) on financial/audit backup export bucket, cross-region replication (`ap-south-2` Hyderabad) recommended for DR critical assets                  |

---

## 2. Production Rollout & Blue/Green Promotion Strategy

1. **CI Gate (`main` PR + Merge):**
   - Requires PR review approval, clean CI (`gitleaks`, `format:check`, `lint`, `typecheck`, `build`, Postgres/Redis Vitest suites, `pnpm audit --prod`), Container Trivy scan pass, and full **Staging verification sign-off** on exact candidate commit SHA.
   - **No rebuild from source for Prod:** Promote the **exact immutable Git-SHA container digest** verified on Staging (re-tagged/replicated to Prod ECR with KMS signing / image digest pinning).
2. **Pre-Deploy Backup & Migration Gate:**
   - Automated manual-tag RDS snapshot taken immediately prior to schema change (`pre-release-<sha>`).
   - Dedicated ECS Fargate one-off task runs `prisma migrate deploy` (Expand-Migrate-Contract strict rules — zero breaking column drops on live traffic).
3. **Progressive Traffic Shift (ECS Blue/Green / Weighted Target Groups):**
   - Worker & Realtime services roll safely with lease/drain handling.
   - `api` & `web-shell` shift `10%` canary for `10 min` -> CloudWatch `5xx` error rate `< 0.5%`, `p95 < 500ms`, zero `AUTH`/`DB` errors -> `100%` cutover; retain old task set warm `15 min` for instant `< 60s` rollback.
4. **Hard Governance & Regulatory Holds:**
   - **Privacy Erasure Route:** Remains **fail-closed** (`PHASE_3B9_GOVERNANCE_APPROVED` unset -> `403 STAGE_A_GOVERNANCE_BLOCKED`) until all `12/12` Phase 3B.9 Legal/Compliance Decision Register items (`docs/compliance/PHASE_3B_9_EXECUTIVE_APPROVAL_PACKAGE.md`) are ratified and orchestrator-level DB governance lock is implemented.
   - **Live Payments (`rzp_live_*`):** Activated ONLY after RBI PA / Razorpay Route nodal split-settlement agreement verification and production webhook secret rotation.
