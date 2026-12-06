# CreatorConnect — AWS Account & Security Baseline (`ap-south-1`)

**Provisioning Status:** **DESIGN ONLY — NO AWS ACCOUNT MUTATIONS EXECUTED**  
**Primary Region:** `ap-south-1` (Mumbai) | Global Control Plane: `us-east-1` (IAM, CloudFront ACM certificates only)  
**Compliance Alignment:** Principle of Least Privilege, Indian DPDP Act / GDPR privacy posture, zero static long-lived cloud keys.

---

## 1. AWS Organization & Multi-Account Isolation

Never run staging, production, and CI runners inside a single flat AWS account. Establish an **AWS Organizations** hierarchy:

```text
Root Organization (Management Account — Billing & SCPs ONLY, Zero Workload Resources)
├── Security & Log Archive OU
│   └── Audit / Log Archive Account (Immutable CloudTrail, GuardDuty delegated admin, KMS backup)
├── Shared Services OU
│   └── Shared-CI Account (Optional centralized ECR registry or OIDC artifact promotion)
└── Workloads OU
    ├── CreatorConnect-Staging Account  (Non-prod VPC, rzp_test_* ONLY, synthetic/masked data ONLY)
    └── CreatorConnect-Production Account (Prod VPC, Multi-AZ, rzp_live_* gated, real PII protected)
```

### Mandatory Service Control Policies (SCPs)

1. **Region Lock (`DenyOutsideApSouth1`):** Deny all resource creation outside `ap-south-1`, exempting global services (`iam:*`, `sts:*`, `cloudfront:*`, `wafv2:*`, `route53:*`, `organizations:*`, `support:*`, and `acm:*` in `us-east-1` strictly for CloudFront certificates).
2. **Root User Restriction:** Deny root user actions across member accounts (`aws:PrincipalArn` ending in `:root`).
3. **Immutable Audit Logs:** Deny disabling CloudTrail, GuardDuty, Config, or S3 Block Public Access in member accounts.
4. **Prevent Unencrypted Storage Creation:** Deny unencrypted EBS volumes and S3 bucket creation without default encryption.

---

## 2. Root Account & Human Access Hardening

1. **AWS Account Root User:**
   - Dedicated security distribution alias email (never personal developer Gmail for org ownership long-term).
   - Enable **Hardware MFA / Passkey (FIDO2)** + backup hardware key stored securely offline.
   - **Delete all root access keys** (`0` active root access keys verified in IAM Credential Report).
2. **Human Workforce Access (No Long-Lived IAM Users):**
   - Enable **AWS IAM Identity Center (SSO)** with MFA required for all console/CLI sessions.
   - Enforce short-lived STS sessions (`1h` production admin break-glass, `4h` staging engineer).
   - Role tiers:
     - `ReadOnlyAuditor` (no secret reads, no S3 object data read)
     - `StagingDeveloper` (view logs, deploy staging ECS, no prod access)
     - `ProductionOperator` (deployment & incident read-only, break-glass elevation required for shell/DB/data access)
     - `SecurityAdmin` (KMS policy, IAM, GuardDuty, WAF)

---

## 3. Secrets & Configuration Governance

Derived directly from [`PRODUCTION_CONFIGURATION_RULES`](file:///f:/CreatorConnect/packages/testing/src/operational/configuration-verifier.ts) and [`StagingPreflight`](file:///f:/CreatorConnect/packages/testing/src/operational/staging-preflight.ts):

| Key Category                   | Exact Variable Names                                                                                                                                                                     | Storage Service                                                 | Rotation / Access Control                                                                                                          |
| :----------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------- |
| **Database Credentials**       | `DATABASE_URL`                                                                                                                                                                           | **AWS Secrets Manager** (KMS CMK)                               | Auto-rotation or `90`-day managed rotation; separate migration role vs app role                                                    |
| **Redis Auth & TLS URL**       | `REDIS_URL` (`rediss://:...`)                                                                                                                                                            | **AWS Secrets Manager** (KMS CMK)                               | `90`-day token rotation via ElastiCache dual-auth-token grace flow                                                                 |
| **Supabase Admin Secret**      | `SUPABASE_SERVICE_ROLE_KEY`                                                                                                                                                              | **AWS Secrets Manager** (KMS CMK)                               | Granted ONLY to `api` & `worker` Task Roles (NOT `web-shell`, NOT `realtime`)                                                      |
| **Razorpay Keys**              | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`                                                                                                                      | **AWS Secrets Manager** (KMS CMK)                               | Staging strictly allows `rzp_test_*` only; Prod `rzp_live_*` isolated in Prod account                                              |
| **Notifications & Monitoring** | `RESEND_API_KEY`, `FCM_CREDENTIALS_JSON`, `SENTRY_DSN`                                                                                                                                   | **AWS Secrets Manager** (KMS CMK)                               | Granted per-service (`worker` for FCM/Resend; all runtimes for Sentry DSN)                                                         |
| **Non-Secret Runtime Config**  | `NODE_ENV`, `PORT`, `CORS_ORIGIN`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWKS_URL`, `AWS_REGION`, `S3_BUCKET`, `MEDIA_CDN_URL`, `CLAMAV_HOST`, `CLAMAV_PORT`, `PHASE_3B9_GOVERNANCE_APPROVED` | **AWS SSM Parameter Store** / ECS Task Definition `environment` | Strict IAM policy; **`PHASE_3B9_GOVERNANCE_APPROVED`** explicitly omitted / `'false'` until all `12/12` legal approvals are signed |

**Zero-Disclosure Rule:** Inject secrets into ECS containers strictly via `secrets` ARNs in ECS Task Execution Role (`ecsTaskExecutionRole`), NEVER plaintext inside Docker images, GitHub repository secrets dump logs, Terraform state plaintext outputs (`sensitive = true` + encrypted remote state), or Pino logs.

---

## 4. Encryption, KMS Key Taxonomy & Data Protection

Create dedicated **Customer Managed Keys (CMKs)** in `ap-south-1` with automatic annual key rotation enabled:

1. `alias/cc-<env>-rds` — RDS storage, automated snapshots, and Performance Insights.
2. `alias/cc-<env>-redis` — ElastiCache at-rest encryption.
3. `alias/cc-<env>-s3` — S3 private/quarantine/media & Terraform/backup buckets.
4. `alias/cc-<env>-secrets` — Secrets Manager & SSM `SecureString` parameters.
5. `alias/cc-<env>-logs` — CloudWatch Log Groups, CloudTrail logs, VPC Flow Logs.

- **S3 Security Posture:** Enforce **Block All Public Access (`4/4` flags)** on EVERY bucket, `aws:SecureTransport = false` bucket policy DENY (TLS-only), bucket versioning enabled (supporting `external-storage-purge.service.ts` historical version eradication during GDPR/DPDP account erasure), and CloudFront OAC restricted strictly to `public/*`.
- **CloudWatch Log PII Redaction:** Rely on Fastify/Pino `logger.ts` redaction PLUS CloudWatch Logs Data Protection Policies masking emails, bearer tokens, credit cards, and Aadhaar/PAN patterns.

---

## 5. Edge Security (CloudFront + AWS WAFv2) & Threat Detection

- **AWS WAFv2 (Attached to CloudFront in `us-east-1`, or ALB Regional WAF in `ap-south-1` if API bypasses CloudFront):**
  - `AWSManagedRulesCommonRuleSet`
  - `AWSManagedRulesKnownBadInputsRuleSet`
  - `AWSManagedRulesSQLiRuleSet` (tuning false-positive exclusions for rich-text/markdown admin moderation notes if triggered)
  - `AWSManagedRulesAmazonIpReputationList`
  - Custom rate-based rules complementing Fastify Redis rate limiting (`/api/v1/auth/*`, `/api/v1/media/upload-url`, `/api/v1/admin/*` stricter IP thresholds).
- **Admin Portal Access Defense-in-Depth:** Consider IP allowlist / Cloudflare Zero Trust or WAF geo/VPN rule on `admin.<domain>` before general access, plus mandatory MFA enforcement in Supabase Auth for `ADMIN` accounts.
- **Continuous Security Telemetry (Enabled Day 0 in both Staging & Prod):**
  - **AWS CloudTrail:** Multi-region organizational trail logging Management Events + S3 Object Data Events (for sensitive buckets) with Log File Validation enabled.
  - **Amazon GuardDuty:** Core + ECS Runtime + S3 Protection + RDS Login Activity monitoring.
  - **AWS Config + Security Hub:** CIS AWS Foundations Benchmark v3 & AWS Foundational Security Best Practices.
  - **AWS Budgets & Cost Anomaly Detection:** Automated SNS email/Slack alerts at `$50`, `$100`, `$150` monthly staging thresholds + `80%`/`100%` forecasted spend alerts + daily anomaly monitor (`> 25%` or `> $15/day` spike).
