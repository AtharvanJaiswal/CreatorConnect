# CreatorConnect — AWS Database Migration & Backup Plan (RDS PostgreSQL 16)

**Provisioning Status:** **DESIGN ONLY — NO DATABASE MIGRATIONS OR RDS SNAPSHOTS EXECUTED**  
**ORM / Engine:** Prisma `5.18.0` -> PostgreSQL `16` (`packages/database`)  
**Current Schema Baseline on `dev`:** `15` applied migrations (`0001` through `0015`) — **`Database schema is up to date!`**

---

## 1. Verified Prisma Migration Inventory & Checksums

Every `migration.sql` file in `packages/database/prisma/migrations/` was hashed locally on `2026-11-28` (`SHA-256`) so CI and staging/prod pre-flight jobs can detect unintended edits to applied migrations:

| #      | Migration Directory                                | SHA-256 Digest (`migration.sql`)                                   |
| :----- | :------------------------------------------------- | :----------------------------------------------------------------- |
| `0001` | `0001_init_identity_and_roles`                     | `cf834576cc8730cc2f50f948bb5b999e7f38e6df2edd4013714182e7cee7d894` |
| `0002` | `0002_profiles_portfolio_assignments_applications` | `df2edb73bb144e7a3c1de8bb02a57654f31d70a8fbd4cf4ddb9fb57c80dc7c85` |
| `0003` | `0003_messaging_outbox_notifications_moderation`   | `29ad0abbd05b9e0ed1075cf3ec419a6d3a10f150486aef18ef50bcf10c8ff24d` |
| `0004` | `0004_notifications_event_id_idempotency`          | `16b68d0e43fe760e9a0b96bfcdaf63cc72e018b61ea4781cac5772088146e039` |
| `0005` | `0005_projects_and_deliverables`                   | `706f621af2eda79127fc98a2a20b3ddee4832d622b2de662848f3875e2fd987c` |
| `0006` | `0006_payments_ledger_and_escrow`                  | `f714100bfd8250981341cb50dfcad7259aac261f7f4066f69e4840f353bbca16` |
| `0007` | `0007_disputes_cancellations_and_refunds`          | `29e030566f598cb9c49e9831ba8f7711d9aa69779cb1e4bae76a5e72a35eb501` |
| `0008` | `0008_reviews_and_reputation`                      | `01ea7d0a4e462ecc7ee445348d546600a6832591073401b6cdd52bacf047eda8` |
| `0009` | `0009_deliverable_submissions`                     | `046346a51040f7927692c943547d5e8aca087af1b566d66d7b3eb4d04f5928a4` |
| `0010` | `0010_saved_creators_shortlists_invitations`       | `3425faa8721a96b1fd969249c5fc6be6cd6e9af88f2f2e6d72aac0a62ad1b515` |
| `0011` | `0011_add_message_requests`                        | `986d3baf53713b5c8acab7f5276f9dab9303b7f1243caa37336ef0c66bb0b49c` |
| `0012` | `0012_add_community_hub`                           | `323b8d782927546866eed0d2ca9b8818e6ab1b23a41f3baf69276b4e79634f6c` |
| `0013` | `0013_add_support_ticketing`                       | `fa02a3052e2e978e89d31b3bb408afef19133da4e9c88691df97132e667ebcc1` |
| `0014` | `0014_add_participant_last_delivered_sequence`     | `ccd3a8162256b024c35e7ec06b52bb4866754eddc2d71244d62227fb3531a661` |
| `0015` | `0015_add_admin_system_and_rbac`                   | `dc62c496e59c9296ed58b65f86d0368b0264aed55a2cb7e0712a2e4930be6cf1` |

> [!IMPORTANT]
> **Migration Numbering Conflict Prevented:** Repo slot `0014` is already occupied and applied by messaging `0014_add_participant_last_delivered_sequence`, and `0015` is occupied by `0015_add_admin_system_and_rbac`. When Phase 3B.9 Legal/Privacy governance is ratified (`12/12` LDR items), the lifecycle erasure & legal-hold migration proposed in [`migration-0014-design-proposal.md`](file:///f:/CreatorConnect/docs/database/migration-0014-design-proposal.md) **MUST be authored cleanly as `0016_*` (or higher)**—never overwriting `0014`. Similarly, proposed composite `audit_logs` performance indexes (`PHASE_4_3_DATABASE_QUERY_REVIEW.md`) must be shipped as an additive `CREATE INDEX CONCURRENTLY` migration (`0016` / `0017`).

---

## 2. Zero-Downtime RDS Migration Protocol

1. **Never Run `prisma migrate dev` or `prisma db push` in Staging/Prod:** Only run `prisma migrate deploy` inside an isolated, non-public **one-off ECS Fargate Migration Task** (`sg-ecs-migrator`) before ECS rolling service replacement.
2. **Pre-Migration Backup Mandate:** Every CI release job must trigger `aws rds create-db-snapshot --db-snapshot-identifier pre-mig-<sha>` and wait for `available` status before launching `prisma migrate deploy`.
3. **Expand-Migrate-Contract Rule:**
   - Phase 1 (Deploy-Safe): Only nullable columns, additive tables, additive enums, or `CREATE INDEX CONCURRENTLY` (`lock_timeout = '2s'`, `statement_timeout = '30s'`).
   - Phase 2: Application release reads/writes new schema while backward-compatible with `N-1` containers during ECS Blue/Green window.
   - Phase 3: Destructive column/constraint cleanup only in a subsequent release once `N-1` tasks are terminated.
4. **Prisma Lock & Drift Prevention:** Never execute `prisma migrate deploy` from `api`/`worker` container boot commands (`start.sh`) because parallel Fargate replicas cause advisory lock contention and partial deploy failures. Run serially from the single migration task.

---

## 3. RDS Backup, Retention & Compliance Strategy

| Control                                      | Staging (`ap-south-1`)                                                            | Production (`ap-south-1`)                                                                                                                                                              |
| :------------------------------------------- | :-------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Automated Daily Backups (PITR)**           | `7` days retention (`02:00 UTC` / `07:30 IST` off-peak window)                    | **`35` days retention** (`00:30 UTC` / `06:00 IST`), PITR continuous WAL archiving to S3                                                                                               |
| **Encryption**                               | KMS CMK (`alias/cc-staging-rds`)                                                  | KMS CMK (`alias/cc-prod-rds`) + Copy Snapshot KMS encrypted                                                                                                                            |
| **Deletion Protection & Final Snapshot**     | `deletion_protection = false` (or `true` once QA active); final snapshot optional | **`deletion_protection = true` STRICT** + `skip_final_snapshot = false`                                                                                                                |
| **Immutable Ledger / Logical Audit Exports** | —                                                                                 | Scheduled logical ledger invariant & erasure-tombstone export to S3 Object Lock (`Compliance/Governance` retention) supporting post-restore GDPR/DPDP re-erasure                       |
| **Restore Verification Drill**               | Bi-weekly automated staging PITR restore test                                     | **Monthly isolated clone restore test** checking schema `0001`–`0015`, double-entry `CREDIT = DEBIT` balance (`direction = 'CREDIT'` vs `'DEBIT'`), and `DeletionTombstone` re-erasure |
