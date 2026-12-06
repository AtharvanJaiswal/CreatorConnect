# CreatorConnect — AWS Go-Live Readiness Checklist & Terraform Blueprint (`ap-south-1`)

**Provisioning Status:** **DESIGN ONLY — AWAITING EXPLICIT ACCOUNT & STAGING APPROVALS**  
**Code Baseline:** `dev` @ `c856d52450a0c39a0147a81dc9b9738359c9b97d`  
**Current Classification:** **`READY FOR AWS ACCOUNT CONFIGURATION`** _(Pre-staging code fixes & AWS account setup required prior to Staging IaC provisioning)_

---

## 1. Proposed Modular Terraform Repository Structure (`infrastructure/`)

> **Note:** No Terraform (`*.tf`) files were created or applied during Stage 2 design. When authorized for Stage 3 IaC authoring, structure `infrastructure/` cleanly without duplicating code across environments:

```text
infrastructure/
├── modules/
│   ├── vpc/                 # 3-AZ public, private-app, isolated-data subnets, NAT GW, Flow Logs, S3 GW Endpoint
│   ├── kms/                 # Environment CMKs (rds, redis, s3, secrets, logs) with annual rotation
│   ├── iam-oidc/            # GitHub Actions OIDC provider + strictly scoped Deploy/Migration IAM Roles
│   ├── ecr/                 # 4 immutable ECR repos (api, realtime, worker, web-shell) + scan-on-push + lifecycle
│   ├── rds-postgres/        # RDS PostgreSQL 16 (Single-AZ staging vs Multi-AZ prod), parameter group (force_ssl=1), PITR
│   ├── elasticache-redis/   # Redis 7 / Valkey (TLS rediss://, AUTH token, noeviction, Multi-AZ failover)
│   ├── s3-cloudfront-media/ # Private versioned media bucket + 4/4 public block + CloudFront OAC (public/* only)
│   ├── alb-waf-edge/        # Internet ALB + CloudFront + AWS WAFv2 + ACM TLS 1.3 + X-Origin-Verify header
│   ├── ecs-services/        # Fargate cluster, Service Connect, api, realtime, web-shell, worker+clamav, migrator task
│   └── observability/       # CloudWatch Log Groups (KMS + PII data protection), Budgets, Alarms, SNS, CloudTrail/GuardDuty
├── environments/
│   ├── staging/             # Calls shared modules (ap-south-1, 2 AZ, db.t4g.small, cache.t4g.micro, rzp_test_*)
│   └── production/          # Calls shared modules (ap-south-1, 3 AZ, db.m6g.large Multi-AZ, cache.t4g.small HA, WAFv2)
├── policies/                # AWS Organization SCP JSON + WAF rule overrides + bucket policy templates
└── monitoring/              # CloudWatch Dashboard JSON definitions (API p95, OutboxLag, RDS CPU/Conns, Redis mem)
```

---

## 2. Gated Go-Live Sign-Off Matrix

### Gate 1 — AWS Account & Security Baseline (Blocking Staging Bootstrap)

- [ ] AWS Organizations created (`Management`, `Audit/Log Archive`, `Staging`, `Production` accounts).
- [ ] Root user MFA (hardware FIDO2) enabled + **0 active root access keys**.
- [ ] IAM Identity Center (SSO) enabled for human engineers (no long-lived IAM user keys).
- [ ] SCPs enforcing `ap-south-1` (+ `us-east-1` ACM/CloudFront), root block, and CloudTrail protection active.
- [ ] CloudTrail, GuardDuty, AWS Config, Security Hub, and Budgets (`$50/$100/$150` + anomaly monitor) active.

### Gate 2 — Repository & Container Prerequisites (Blocking Staging ECS Deploy)

- [ ] Remove hardcoded `'mock_key'` / unconditional `forcePathStyle: true` fallbacks in [`storage.service.ts`](file:///f:/CreatorConnect/apps/api/src/modules/media/storage.service.ts), [`external-storage-purge.service.ts`](file:///f:/CreatorConnect/apps/api/src/modules/lifecycle/external-storage-purge.service.ts), [`media-processor.ts`](file:///f:/CreatorConnect/apps/worker/src/processors/media-processor.ts), and [`cleanup-scheduler.ts`](file:///f:/CreatorConnect/apps/worker/src/schedulers/cleanup-scheduler.ts) so ECS IAM Task Roles authenticate natively.
- [ ] Harden [`apps/web-shell/Dockerfile`](file:///f:/CreatorConnect/apps/web-shell/Dockerfile) (`output: 'standalone'`, `USER node`, unauthenticated `/api/health` route) and add `HEALTHCHECK` to [`apps/realtime/Dockerfile`](file:///f:/CreatorConnect/apps/realtime/Dockerfile).
- [ ] Replace static stub queue counts in [`admin-jobs.service.ts`](file:///f:/CreatorConnect/apps/api/src/modules/admin/jobs/admin-jobs.service.ts) if queue dashboard live metrics are required at staging launch.
- [ ] GitHub Actions OIDC roles (`staging`, `production`) configured cleanly with zero static AWS keys.

### Gate 3 — Staging Verification Sign-Off (Blocking Production Promotion)

- [ ] Staging Terraform applied; `0001`–`0015` Prisma migrations verified via one-off ECS Migrator task.
- [ ] [`StagingPreflight`](file:///f:/CreatorConnect/packages/testing/src/operational/staging-preflight.ts) & [`ConfigurationVerifier`](file:///f:/CreatorConnect/packages/testing/src/operational/configuration-verifier.ts) pass (`rzp_test_*` ONLY, HTTPS `SUPABASE_JWT_ISSUER` & strict `CORS_ORIGIN`, `CLAMAV_HOST=127.0.0.1`).
- [ ] Live HTTPS + HSTS + dynamic CSP nonce verified via Playwright/browser across `admin.staging.*`.
- [ ] Live Supabase Auth login + MFA challenge + RBAC `401/403` enforcement verified.
- [ ] Presigned S3 upload -> ClamAV EICAR quarantine block -> clean image WebP promotion -> CloudFront delivery & private signed URL verified.
- [ ] Socket.IO `/socket.io/*` multi-task Redis Adapter broadcast & block eviction verified.
- [ ] Non-destructive `k6` load check & full RDS Snapshot/PITR restore + double-entry ledger balance drill passed.

### Gate 4 — Production & Governance Release Gate (Blocking Production Go-Live)

- [ ] Exact Staging-verified immutable container SHA digests replicated cleanly to Prod ECR.
- [ ] Multi-AZ RDS (`35d` PITR, `deletion_protection = true`), Multi-AZ ElastiCache Redis (`noeviction`, `rediss://`), and CloudFront + WAFv2 verified.
- [ ] Pre-deploy RDS snapshot completed before `prisma migrate deploy`.
- [ ] **Phase 3B.9 Privacy Erasure Governance Gate (`12/12` LDR legal approvals + DB-enforced orchestrator check):** Either intentionally left **`PHASE_3B9_GOVERNANCE_APPROVED=false`** (`403 STAGE_A_GOVERNANCE_BLOCKED` fail-closed verified) OR formally unlocked after all `12` legal approvals & orchestrator remediation.
- [ ] **RBI PA / Razorpay Live Key Gate:** `rzp_live_*` secrets verified only after formal Razorpay Route nodal escrow onboarding & webhook HMAC verification test.
- [ ] On-call escalation roster, CloudWatch Alarms -> SNS/PagerDuty/Slack, and Rollback runbook signed off.
