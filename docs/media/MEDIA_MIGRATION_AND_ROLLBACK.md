# CreatorConnect — Media Storage Migration (`R2` -> `AWS S3`) & Rollback Plan

**Baseline Schema:** Migration `0016_add_s3_media_purpose_and_avatar_ref` (`packages/database`)  
**Policy:** Zero automatic copy, move, or deletion of pre-existing Cloudflare R2 objects.

---

## 1. Non-Destructive Coexistence Strategy (`STORAGE_PROVIDER`)

- **Database Tagging:** Every newly created `MediaAsset` stores `storage_provider` (`'S3' | 'R2' | 'MOCK'`). Pre-existing R2 rows keep functioning without forced re-upload or migration.
- **Explicit R2 Preservation:** `R2StorageProvider` stays intact inside [`storage.service.ts`](file:///f:/CreatorConnect/apps/api/src/modules/media/storage.service.ts). Switching `STORAGE_PROVIDER=s3` routes **new uploads only** to Amazon S3 (`ap-south-1`). `deleteAsset()` purges S3 keys strictly for objects matching the configured active provider (`asset.storageProvider === this.storage.providerType`).
- **Additive Schema Only (`0016`):** Adds nullable/defaulted columns (`purpose`, `processing_stage`, `storage_provider`, `target_entity_id`, `checksum_sha256`, `quarantine_key`, `failure_reason`, `deleted_at` on `media_assets` and `avatar_media_id` on `users`), preserving `N-1` compatibility during rolling/Blue-Green ECS deploys.

---

## 2. Rollout Checklist (Environment by Environment)

1. Verify bucket security baseline ([`S3_BUCKET_SECURITY_CONFIGURATION.md`](file:///f:/CreatorConnect/docs/media/S3_BUCKET_SECURITY_CONFIGURATION.md)) and ECS Task IAM roles ([`S3_IAM_TASK_ROLE_POLICY.md`](file:///f:/CreatorConnect/docs/media/S3_IAM_TASK_ROLE_POLICY.md)).
2. Take manual pre-migration RDS snapshot, then execute `prisma migrate deploy` via single-task migrator (`0016`).
3. Deploy `worker` first (handles both `'media-processing'` & `'system-tasks'` queues + EXIF stripping), followed by `api` (`STORAGE_PROVIDER=s3`, `AWS_REGION=ap-south-1`, `S3_BUCKET=...`) and `web-shell`.
4. Smoke test `/api/v1/media/uploads/initiate` -> direct S3 `PUT` -> `/complete` -> `MediaProcessor` -> `GET /api/v1/media/:mediaId`.

---

## 3. Instant Zero-Data-Loss Rollback Plan

1. **Revert ECS Config Env (`STORAGE_PROVIDER=r2`):** Returning ECS Task Definition `STORAGE_PROVIDER` to `r2` + `R2_*` env values immediately restores R2 presigning in `< 2 minutes` without rolling back schema migration `0016` (additive columns remain benign).
2. **Rollback Application Image Only:** ECS Blue/Green or prior task definition revision handles legacy `/api/v1/media/upload-url` + `/upload-confirm` and ignores additive `0016` columns cleanly.
3. **Never Drop `0016` Columns During Incident Rollback:** Dropping `avatar_media_id` or `purpose` during an active outage risks table locks; leave schema forward-compatible until steady state.
