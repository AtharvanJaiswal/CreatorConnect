# CreatorConnect — AWS Monthly Cost Estimation (`ap-south-1` Mumbai)

**Provisioning Status:** **PLANNING ESTIMATE ONLY — ZERO AWS CHARGES INCURRED**  
**Region:** `ap-south-1` (Asia Pacific — Mumbai) | **Pricing Model:** On-Demand Baseline (USD)  
**FX Planning Rate:** **`1 USD = ₹85.00 INR`** _(Conservative planning rate; actual INR invoice fluctuates with RBI/FX spot rates and applicable 18% GST for Indian AWS billing entities, which is excluded from pre-tax estimates below.)_

---

## 1. Three-Tier Monthly Cost Summary (Pre-Tax)

| Environment Tier                | Architecture Profile                                                                                                              | Est. Monthly USD | Est. Monthly INR (`₹85/$`) |                  With `1-Yr` Savings Plan / Scheduled Staging |
| :------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------- | ---------------: | -------------------------: | ------------------------------------------------------------: |
| **Tier 1 — Minimal Staging**    | 2-AZ VPC, `1` NAT GW, Single-AZ `db.t4g.small` & `cache.t4g.micro`, `1` task per runtime + ClamAV                                 |      **$211.00** |                **₹17,935** |       **~$161.50 / ₹13,728** _(stop staging tasks off-hours)_ |
| **Tier 2 — Initial Production** | 3-AZ VPC, `2` NAT GWs, Multi-AZ `db.m6g.large`, Multi-AZ `cache.t4g.small`, `2` tasks per runtime + WAFv2                         |      **$870.00** |                **₹73,950** |           **~$665.00 / ₹56,525** _(1-Yr Compute SP + RDS RI)_ |
| **Tier 3 — Scaled Production**  | 3-AZ VPC, `3` NAT GWs, `db.r6g.large` Multi-AZ + Read Replica + RDS Proxy, `cache.r6g.large` HA, `4–6` tasks per runtime + S3 CRR |    **$2,800.00** |              **₹2,38,000** | **~$2,050.00 / ₹1,74,250** _(1-Yr Compute SP + DB/Redis RIs)_ |

---

## 2. Detailed Line-Item Breakdown

### 2.1 Tier 1 — Minimal Staging (`ap-south-1`, `730 hrs/mo`)

| Component                                      | Sizing / Assumptions                                                                 | Monthly USD | Monthly INR |
| :--------------------------------------------- | :----------------------------------------------------------------------------------- | ----------: | ----------: |
| **ECS Fargate (`web-shell`)**                  | `1` task × `0.25 vCPU` / `0.5 GB` (`24x7`)                                           |       $9.50 |        ₹808 |
| **ECS Fargate (`api`)**                        | `1` task × `0.5 vCPU` / `1.0 GB` (`24x7`)                                            |      $19.00 |      ₹1,615 |
| **ECS Fargate (`realtime`)**                   | `1` task × `0.25 vCPU` / `0.5 GB` (`24x7`)                                           |       $9.50 |        ₹808 |
| **ECS Fargate (`worker` + `clamav`)**          | `1` task × (`0.5 vCPU / 1 GB` + `0.5 vCPU / 1.5 GB` sidecar)                         |      $39.50 |      ₹3,358 |
| **RDS PostgreSQL 16 (Single-AZ)**              | `db.t4g.small` (`2 vCPU, 2 GB`) + `20 GB gp3` + snapshots                            |      $28.00 |      ₹2,380 |
| **ElastiCache Redis 7**                        | `cache.t4g.micro` (`1` node, TLS + AUTH)                                             |      $13.00 |      ₹1,105 |
| **Application Load Balancer**                  | `1` ALB + light QA LCUs                                                              |      $24.00 |      ₹2,040 |
| **NAT Gateway**                                | `1` AZ NAT GW + ~30 GB Supabase/Razorpay/ClamAV egress (S3 via free VPC GW Endpoint) |      $42.00 |      ₹3,570 |
| **Amazon S3 + CloudFront + ECR**               | ~50 GB combined media/artifacts + CloudFront QA traffic                              |       $8.00 |        ₹680 |
| **CloudWatch, KMS, Secrets Manager, Route 53** | `4` KMS CMKs, `6` Secrets, ~15 GB logs (`30d` retention)                             |      $18.50 |      ₹1,571 |
| **Tier 1 Subtotal**                            | —                                                                                    | **$211.00** | **₹17,935** |

### 2.2 Tier 2 — Initial Production (`ap-south-1`, Multi-AZ HA Baseline)

| Component                             | Sizing / Assumptions                                                                         | Monthly USD | Monthly INR |
| :------------------------------------ | :------------------------------------------------------------------------------------------- | ----------: | ----------: |
| **ECS Fargate (`web-shell`)**         | `2` tasks × `0.5 vCPU` / `1.0 GB` (`2` AZs)                                                  |      $38.00 |      ₹3,230 |
| **ECS Fargate (`api`)**               | `2` tasks × `1.0 vCPU` / `2.0 GB` (`2` AZs)                                                  |      $76.00 |      ₹6,460 |
| **ECS Fargate (`realtime`)**          | `2` tasks × `0.5 vCPU` / `1.0 GB` (`2` AZs)                                                  |      $38.00 |      ₹3,230 |
| **ECS Fargate (`worker` + `clamav`)** | `2` tasks × (`1.0 vCPU / 2.0 GB` + `1.0 vCPU / 2.0 GB` sidecar)                              |     $158.00 |     ₹13,430 |
| **RDS PostgreSQL 16 Multi-AZ**        | `db.m6g.large` Multi-AZ (`2 vCPU, 8 GB` × 2) + `100 GB gp3` + `35d` PITR backups             |     $265.00 |     ₹22,525 |
| **ElastiCache Redis 7 Multi-AZ**      | `2 × cache.t4g.small` (Primary + Auto-Failover Replica)                                      |      $50.00 |      ₹4,250 |
| **ALB + AWS WAFv2**                   | `1` Multi-AZ ALB + WAF WebACL (`4` managed rule groups + moderate requests)                  |      $48.00 |      ₹4,080 |
| **NAT Gateways (`2` AZs)**            | `2` NAT Gateways + ~150 GB external SaaS egress                                              |      $88.00 |      ₹7,480 |
| **Amazon S3 + CloudFront + ECR**      | ~250 GB S3 versioned storage + ~500 GB CloudFront India egress + ECR                         |      $55.00 |      ₹4,675 |
| **Security, Monitoring & Governance** | CloudWatch (`90d` logs + alarms), CloudTrail, GuardDuty, `5` CMKs, Secrets Manager, Route 53 |      $54.00 |      ₹4,590 |
| **Tier 2 Subtotal**                   | —                                                                                            | **$870.00** | **₹73,950** |

### 2.3 Tier 3 — Scaled Production (`ap-south-1`, High Concurrency)

| Component                                           | Sizing / Assumptions                                                                    |   Monthly USD |   Monthly INR |
| :-------------------------------------------------- | :-------------------------------------------------------------------------------------- | ------------: | ------------: |
| **ECS Fargate (`web-shell`)**                       | `4` tasks × `1.0 vCPU` / `2.0 GB`                                                       |       $152.00 |       ₹12,920 |
| **ECS Fargate (`api`)**                             | `6` tasks × `2.0 vCPU` / `4.0 GB`                                                       |       $456.00 |       ₹38,760 |
| **ECS Fargate (`realtime`)**                        | `4` tasks × `1.0 vCPU` / `2.0 GB`                                                       |       $152.00 |       ₹12,920 |
| **ECS Fargate (`worker` + `clamav`)**               | `4` tasks × `2.0 vCPU` / `4.0 GB` combined                                              |       $316.00 |       ₹26,860 |
| **RDS PostgreSQL 16 + Read Replica + RDS Proxy**    | `db.r6g.large` Multi-AZ + `1` Read Replica + `500 GB gp3` + RDS Proxy + PI              |       $685.00 |       ₹58,225 |
| **ElastiCache Redis 7 Multi-AZ**                    | `2 × cache.r6g.large` (`13 GB` RAM tier for high session/pub-sub/queue headroom)        |       $325.00 |       ₹27,625 |
| **ALB + AWS WAFv2**                                 | High-throughput LCU + WAF request inspection                                            |       $115.00 |        ₹9,775 |
| **NAT Gateways (`3` AZs)**                          | `3` NAT Gateways + ~500 GB external egress                                              |       $155.00 |       ₹13,175 |
| **Amazon S3 (`ap-south-2` CRR) + CloudFront + ECR** | `2 TB` storage + cross-region DR replication + `3 TB` India CDN delivery                |       $315.00 |       ₹26,775 |
| **Observability & Security Suite**                  | CloudWatch, ADOT/metrics, GuardDuty, CloudTrail Data Events, Security Hub, KMS, Secrets |       $129.00 |       ₹10,965 |
| **Tier 3 Subtotal**                                 | —                                                                                       | **$2,800.00** | **₹2,38,000** |

---

## 3. Hidden Cost Drivers & FinOps Controls

1. **VPC Interface Endpoints vs NAT Gateway Breakeven:** In Tier 1 (`~$39/mo` per Interface Endpoint AZ vs `~$36/mo` single NAT GW), avoid spinning up `4+` Interface Endpoints (`ecr`, `logs`, `secretsmanager`) in **minimal staging** unless S3 (`Gateway` Endpoint = **FREE**) already covers bulk media transfers; use Interface Endpoints in **Production** (`Tier 2/3`) to eliminate NAT per-GB fees on ECR pulls & CloudWatch log shipping.
2. **S3 `quarantine/` Lifecycle Rule:** Configure S3 lifecycle expiration (`7 days`) on unfinished `quarantine/` uploads & noncurrent object versions cleanly aligned with [`cleanup-scheduler.ts`](file:///f:/CreatorConnect/apps/worker/src/schedulers/cleanup-scheduler.ts) so rejected/abandoned uploads never bloat storage bills.
3. **Mandatory AWS Budget Alerts:** Configure `$50`, `$100`, `$150` actual + forecasted budgets in Staging (`$500`, `$900` in Tier 2 Prod) with **AWS Cost Anomaly Detection** alerts Day 0.
4. **External SaaS Costs Excluded Above:** Managed **Supabase Pro** (`~$25+/mo`), **Razorpay PG MDR transaction fees**, **Resend** email plan, **FCM** (free tier for standard pushes), and external **Sentry** quota are billed outside AWS.
