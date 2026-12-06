# CreatorConnect — AWS Staging Deployment Plan (`ap-south-1`)

**Provisioning Status:** **PLAN READY FOR APPROVAL — ZERO RESOURCES PROVISIONED**  
**Target Region:** `ap-south-1` (Mumbai) | Availability Zones: `ap-south-1a`, `ap-south-1b` (2 AZs)  
**Environment Guardrails:** Test/sandbox integrations ONLY (`rzp_test_*`, dedicated Staging Supabase project, zero real customer PII).

---

## 1. Staging Infrastructure Bill of Materials (BOM)

| Tier              | AWS Service                                                                              | Staging Specification                                                                                                                                                                                     | Security / Configuration Detail                                                                                                                                                                                       |
| :---------------- | :--------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Network**       | VPC (`10.20.0.0/16`)                                                                     | 2 Public, 2 Private App, 2 Private Isolated Data subnets (`2` AZs)                                                                                                                                        | `1` NAT Gateway (`ap-south-1a` — single-NAT cost optimization acceptable ONLY in non-prod staging) + S3 VPC Gateway Endpoint                                                                                          |
| **Edge / TLS**    | ALB + ACM + CloudFront (optional in minimal staging, enabled for CSP/HTTPS verification) | Internet-facing HTTPS (`443`) ALB; TLS 1.3 (`ELBSecurityPolicy-TLS13-1-2-2021-06`); HTTP (`80`) -> `301` HTTPS redirect                                                                                   | Host/path routing: `admin.staging.*` -> `web-shell`, `api.staging.* /api/*` -> `api`, `/socket.io/*` -> `realtime`                                                                                                    |
| **Registry**      | Amazon ECR                                                                               | 4 private repositories (`cc-api`, `cc-realtime`, `cc-worker`, `cc-web-shell`)                                                                                                                             | Immutable image tags (`git-<sha>`), Scan-on-Push enabled, lifecycle policy keeping last `15` images                                                                                                                   |
| **Compute**       | ECS Fargate Cluster (`cc-staging`)                                                       | `web-shell`: `0.25 vCPU / 0.5 GB` (`1` task)<br>`api`: `0.5 vCPU / 1 GB` (`1` task)<br>`realtime`: `0.25 vCPU / 0.5 GB` (`1` task)<br>`worker`: `0.5 vCPU / 1 GB` + ClamAV `0.5 vCPU / 1.5 GB` (`1` task) | ClamAV daemon requires >= `1.2–1.5 GB` RAM in Fargate sidecar to load `main.cvd` / `daily.cvd` without OOM; **Fargate Spot (`50%`) optional ONLY on `worker`/`web-shell` in staging**, On-Demand recommended on `api` |
| **Database**      | Amazon RDS PostgreSQL 16                                                                 | `db.t4g.small` (`2 vCPU, 2 GB RAM`), Single-AZ, `20 GB gp3`                                                                                                                                               | Automated daily backups (`7d` retention), `rds.force_ssl=1`, CMK encrypted, isolated data subnet SG `5432` from App SG only                                                                                           |
| **Cache / Queue** | Amazon ElastiCache Redis 7 / Valkey                                                      | `cache.t4g.micro` (`2 vCPU, 0.5 GB`), Single-node                                                                                                                                                         | TLS in-transit (`rediss://`), AUTH token, `maxmemory-policy = noeviction` for BullMQ safety                                                                                                                           |
| **Storage**       | Amazon S3                                                                                | `cc-staging-media-<account>`, `cc-staging-logs-<account>`                                                                                                                                                 | Private buckets, `4/4` Public Access Block, Versioning ON, KMS CMK, `30d` lifecycle expiry on `quarantine/`                                                                                                           |
| **Secrets**       | Secrets Manager + SSM                                                                    | Staging secrets (`DATABASE_URL`, `REDIS_URL`, `RAZORPAY_KEY_*` test keys, `SUPABASE_SERVICE_ROLE_KEY`)                                                                                                    | `PHASE_3B9_GOVERNANCE_APPROVED` explicitly unset (`false`)                                                                                                                                                            |

---

## 2. Pre-Deployment App & CI Prerequisites

Before building images for Staging, complete these verified prerequisite tasks on `dev`:

1. Apply the 5 container/SDK remediations documented in [`PHASE_4_4_GIT_PUSH_REPORT.md` Section 3](file:///f:/CreatorConnect/docs/deployment/PHASE_4_4_GIT_PUSH_REPORT.md):
   - Fix `'mock_key'` / `forcePathStyle: true` S3 client fallback in `storage.service.ts`, `external-storage-purge.service.ts`, `media-processor.ts`, and `cleanup-scheduler.ts` so ECS Task IAM Roles authenticate natively.
   - Add `output: 'standalone'`, `USER node`, and `/api/health` to `apps/web-shell`; add `HEALTHCHECK` to `apps/realtime/Dockerfile`.
2. Provision dedicated **Staging Supabase project** (`auth` emails restricted or test domain only) and **Razorpay Test account** (`rzp_test_*` strictly verified).
3. Run [`StagingPreflight`](file:///f:/CreatorConnect/packages/testing/src/operational/staging-preflight.ts) against the staging environment config to confirm **0 `rzp_live_*` secrets** and HTTPS `SUPABASE_JWT_ISSUER` / `CORS_ORIGIN`.

---

## 3. Step-by-Step Staging Provisioning & Deployment Sequence

1. **Account & Remote State Bootstrap (Manual / Privileged One-Time):**
   - Enable Organization, SCPs, root hardware MFA, IAM Identity Center SSO, CloudTrail, GuardDuty, and Billing Alarms.
   - Bootstrap S3 Terraform state bucket (versioned + CMK + `use_lockfile = true` in Terraform `1.10+` or DynamoDB lock table) + GitHub OIDC Identity Provider & `cc-staging-deploy-role`.
2. **Infrastructure Provisioning (`terraform apply` — Staging):**
   - Apply VPC, Security Groups, KMS CMKs, RDS PostgreSQL 16, ElastiCache Redis 7, S3 buckets, ECR repos, ALB, ACM DNS-validated cert, CloudFront + WAFv2, ECS Cluster, and Log Groups.
3. **Database Initialization & Seed:**
   - Run **one-off ECS Fargate Migration Task** executing `pnpm --filter @creatorconnect/database exec prisma migrate deploy` (verifying all `15` migrations `0001`–`0015` apply cleanly).
   - Seed baseline roles/permissions (`pnpm --filter @creatorconnect/database exec prisma db seed`) and bootstrap initial Staging `SUPER_ADMIN` user mapped cleanly to the Staging Supabase Auth test admin UID.
4. **Build & Deploy ECS Services:**
   - CI builds Docker images tagged with immutable Git SHA (`c856d52...`), scans with Trivy (`CRITICAL/HIGH` fail gate), pushes to ECR, registers new ECS Task Definitions, and deploys `api` -> `realtime` -> `worker` -> `web-shell` sequentially.
5. **Post-Deploy Staging Smoke & Security Verification Gate:**
   - Verify `GET https://api.staging.<domain>/health` (`200`), `GET https://api.staging.<domain>/ready` (`200` DB+Redis OK), and `GET https://admin.staging.<domain>/admin/login` (`200` with `Strict-Transport-Security`, dynamic `Content-Security-Policy` nonce, `X-Frame-Options: DENY`).
   - Run live **Supabase Auth admin login + MFA challenge + RBAC check** in browser.
   - Verify CORS blocks untrusted origins cleanly while permitting `admin.staging.<domain>`.
   - Verify presigned upload -> S3 `quarantine/` -> ClamAV EICAR test rejection (`REJECTED_INVALID` + purge) -> clean image WebP promotion -> CloudFront public delivery + private signed URL check.
   - Verify Socket.IO WebSocket upgrade & Redis Adapter event fanout across `2` temporary `realtime` tasks during staging check.
   - Verify `POST /api/v1/admin/privacy/requests/:id/execute` remains **fail-closed `403 STAGE_A_GOVERNANCE_BLOCKED`**.
   - Execute non-destructive load rehearsal (`k6`) and full RDS Snapshot + PITR restore drill onto a temporary clone DB before unlocking Production approval.
