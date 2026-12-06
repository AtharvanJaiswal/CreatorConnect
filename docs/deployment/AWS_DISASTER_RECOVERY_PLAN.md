# CreatorConnect — AWS Disaster Recovery & Continuity Plan (`ap-south-1`)

**Provisioning Status:** **DESIGN ONLY — NO DR AUTOMATION DEPLOYED YET**  
**Supersedes Legacy Assumptions In:** [`disaster-recovery.md`](file:///f:/CreatorConnect/docs/deployment/disaster-recovery.md) _(Correcting stale `entry_type = 'DEBIT'` SQL to authoritative column `direction = 'DEBIT'` and updating migration baseline from `0004` to `0015`)_

---

## 1. Recovery Objectives (RPO / RTO) by Tier

| Failure Tier & Scope                                                                  | Target RPO                                                                             | Target RTO                                     | Primary AWS Recovery Mechanism                                                                                                                               |
| :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------- | :--------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tier 1 — Single Container / Task Crash (`api`, `realtime`, `worker`, `web-shell`)** | `0` (`stateless`)                                                                      | `< 90s`                                        | ECS Service desired count auto-recovery + ALB health check removal (`unhealthy_threshold = 2`)                                                               |
| **Tier 1 — Single AZ Failure (`ap-south-1a` outage)**                                 | `0` (synchronous Multi-AZ DB + Redis)                                                  | **`< 2–3 min`** (`< 15 min` full steady state) | RDS Multi-AZ synchronous standby automatic DNS promotion (`< 60s`), ElastiCache Multi-AZ Auto-Failover, ECS multi-AZ task rebalancing across `1b`/`1c`       |
| **Tier 2 — Data Corruption / Accidental Destructive SQL**                             | **`<= 5 min`** (WAL archive granularity)                                               | **`<= 30 min`**                                | RDS Point-in-Time Recovery (PITR) to last known-good second on new RDS instance + DNS/Secrets endpoint swap + **Post-Restore Ledger & Erasure Verification** |
| **Tier 3 — Full `ap-south-1` (Mumbai) Regional Outage**                               | `<= 15 min` (RDS cross-region automated backup/snapshot copy + S3 CRR to `ap-south-2`) | `<= 2–4 hrs`                                   | Promote `ap-south-2` (Hyderabad) replicated RDS snapshot + S3 bucket + Terraform DR apply (`infrastructure/environments/prod-dr`) + Route 53 DNS cutover     |

---

## 2. Corrected Financial Ledger & Post-Restore Integrity Checks

After ANY RDS PITR restore or cross-region promotion, run **three mandatory verification queries BEFORE re-opening external ALB traffic**:

1. **Migration Integrity:** Confirm `_prisma_migrations` reflects expected production release (`0001` through `0015`, zero `rolled_back_at` nulls with `finished_at IS NULL`).
2. **Double-Entry Ledger Trial Balance (`direction` Column):**
   Verify global double-entry conservation (`CREDIT == DEBIT`) on `ledger_entries` cleanly using the schema's actual `direction` column (verified in Phase 4.3.1 against `ledger_accounts` & `ledger_entries`):
   ```sql
   SELECT
     COALESCE(SUM(CASE WHEN direction = 'CREDIT' THEN amount ELSE 0 END), 0) AS total_credits,
     COALESCE(SUM(CASE WHEN direction = 'DEBIT'  THEN amount ELSE 0 END), 0) AS total_debits
   FROM ledger_entries;
   ```
   Assert `total_credits = total_debits`, `0` negative balances on restricted escrow accounts, and `0` over-refunded payment intents.
3. **GDPR / DPDP Post-Restore Re-Erasure Enforcement:**
   - Restoring RDS from a `T-24h` backup re-hydrates PII for users who executed irreversible erasure within the last 24 hours!
   - Prior to re-enabling ingress, inspect the immutable external **Audit / DeletionTombstone WORM S3 archive** for any completed erasures since the restore timestamp (`T_restore -> T_now`), re-run idempotent anonymization + Supabase Auth check + [`S3StoragePurgeAdapter.purgeUserAssets`](file:///f:/CreatorConnect/apps/api/src/modules/lifecycle/external-storage-purge.service.ts), and log completion before traffic restoration.

---

## 3. Ransomware / Malicious Secret Compromise Runbook

1. **Contain Immediately:** Detach infected ECS task SG egress, disable compromised IAM Role/OIDC trust, rotate `RAZORPAY_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, and `REDIS_URL` auth token via Secrets Manager, and force ECS `--force-new-deployment`.
2. **Preserve Forensics:** Export VPC Flow Logs, CloudTrail, ALB logs, and RDS Audit Logs to immutable Audit S3 bucket before terminating tasks.
3. **S3 Protection:** Because S3 versioning + KMS CMK + MFA/Object Lock protect backups and media buckets, recover clean object versions cleanly via `ListObjectVersions`.
4. **Chaos & Game-Day Cadence:** Staging PITR + ECS AZ-drain game days **monthly**; Production non-disruptive PITR clone restore + ledger integrity verification **quarterly**.
