# CreatorConnect — GitHub Actions to AWS OIDC CI/CD Design

**Provisioning Status:** **DESIGN ONLY — NO IAM ROLES OR WORKFLOW DEPLOY CHANGES APPLIED**  
**Repository:** `AtharvanJaiswal/CreatorConnect`  
**Target AWS Region:** `ap-south-1` (Mumbai)

---

## 1. Zero-Secret OIDC Trust Architecture

Replace static long-lived `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` GitHub secrets completely with short-lived (`15–30 min`) **GitHub OpenID Connect (OIDC)** federation (`token.actions.githubusercontent.com`).

### Dedicated Per-Environment IAM Roles

1. **Staging Role (`CreatorConnect-GitHub-StagingDeploy` in Staging Account):**
   - **Trust Condition (`aws:StringEquals` + `aws:StringLike`):**
     - `token.actions.githubusercontent.com:aud` = `sts.amazonaws.com`
     - `token.actions.githubusercontent.com:sub` = `repo:AtharvanJaiswal/CreatorConnect:environment:staging` (OR branch-restricted `ref:refs/heads/dev` for staging automated promotion only — **Environment lock preferred** so GitHub branch/environment rules protect every assume-role call)
   - **Least-Privilege Permissions:** Push images only to `cc-*` staging ECR repos, run `prisma migrate deploy` ECS task definition ARN prefix, update staging ECS services, poll deployment stability, and read staging CloudWatch deployment status. **Zero permissions** on Prod account or IAM user creation.

2. **Production Role (`CreatorConnect-GitHub-ProdDeploy` in Production Account):**
   - **Trust Condition (`sub`):** Strictly `repo:AtharvanJaiswal/CreatorConnect:environment:production`.
   - **GitHub Environment Protection Rules:** Require **manual sign-off by designated Release Approver**, restrict deployment branches to **`main` ONLY**, and enforce wait timer if desired (`5 min` sanity window).
   - **Least-Privilege Permissions:** Replicate/verify promoted ECR image digest, take pre-deploy RDS snapshot tag, execute one-off `prisma migrate deploy` ECS task, trigger Blue/Green ECS deployment & rollback (`aws ecs update-service` / CodeDeploy). **Zero `s3:GetObject` on user media buckets, zero `rds:DeleteDBInstance`, zero IAM policy edits.**

---

## 2. Target End-to-End CI/CD Promotion Pipeline

```mermaid
flowchart LR
    PR["Pull Request -> dev / main"] --> CI["pr-validation.yml + CodeQL + Gitleaks"]
    CI -->|"Merge to dev"| BuildImg["Build 4 Docker Images (git-<sha>) + Trivy HIGH/CRITICAL Gate"]
    BuildImg -->|"OIDC Assume Staging Role"| PushECR["Push to Staging ECR"]
    PushECR -->|"RDS Pre-Deploy Snapshot + ECS Task"| MigStage["prisma migrate deploy (Staging)"]
    MigStage --> DeployStage["Deploy api, realtime, worker, web-shell (Staging ECS)"]
    DeployStage --> SmokeStage["Staging Smoke + E2E CSP/CORS/Auth/ClamAV Checks"]
    SmokeStage -->|"Promote PR dev -> main + Manual Approver"| ProdGate["GitHub Environment: production"]
    ProdGate -->|"OIDC Assume Prod Role (Same Digest)"| MigProd["Pre-Migration Snapshot + prisma migrate deploy (Prod)"]
    MigProd --> BlueGreen["ECS Blue/Green Canary (10% -> 100%) + Alarm Auto-Rollback"]
```

---

## 3. Infrastructure-as-Code (`terraform`) OIDC Plan/Apply Split

- **Separate Infrastructure Roles (`CreatorConnect-Terraform-Plan` vs `CreatorConnect-Terraform-Apply`):**
  - Pull requests touching `infrastructure/**` assume `ReadOnly` Plan role -> post exact `terraform plan` diff on PR (cannot mutate AWS!).
  - Applying `infrastructure/environments/staging` or `production` requires explicit GitHub Environment manual approval + dedicated Apply role with strict permission boundaries.
- **Image Digest Immutability:** Store ECR repository policy with **`image_tag_mutability = "IMMUTABLE"`**, denying overwrites of release tags (`v*` or `sha-*`), so production always deploys the exact cryptographic image digest audited during staging verification.
