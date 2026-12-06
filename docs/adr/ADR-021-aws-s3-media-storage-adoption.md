# ADR-021: Adoption of Amazon S3 (`ap-south-1`) with Provider-Agnostic Storage Abstraction

## Status

Proposed / Approved for Profile & Portfolio Media Baseline (Supersedes R2 as default storage target for new AWS workloads while preserving R2 compatibility)

## Context

[ADR-010](./ADR-010-cloudflare-r2-presigned-media.md) originally standardized on Cloudflare R2 (`R2_ENDPOINT`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`) via `@aws-sdk/client-s3`. Following the infrastructure decision to deploy CreatorConnect's compute, PostgreSQL 16 (RDS), ElastiCache Redis 7, CloudFront CDN, and ECS Fargate tasks inside AWS `ap-south-1` (Mumbai), direct private VPC Gateway Endpoint integration with Amazon S3 (`com.amazonaws.ap-south-1.s3`), IAM Task Role short-lived credentials, KMS server-side encryption, and CloudFront Origin Access Control (OAC) are required.

At the same time:

- Existing R2 configuration, documentation, and any objects already stored in R2 remain authoritative for their existing environment until an explicit, audited offline backfill is approved.
- Application constructors previously fell back to `'mock_key'` / `'mock_secret'` and unconditional `forcePathStyle: true`, which would override ECS Task Role metadata credentials and fail against native AWS S3 virtual-hosted endpoints.

## Decision

1. **Formal `ObjectStorageProvider` Abstraction (`apps/api/src/modules/media/storage.service.ts`):**
   - Decouple media upload, `HeadObject` verification, presigned `GET` generation, and deletion behind a provider-agnostic `ObjectStorageProvider` (backward-compatible with `IStorageService`) interface.
   - Maintain **two distinct concrete adapters** plus a local/unit test mock:
     - **`S3StorageProvider`** (AWS SDK v3 `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`): Primary provider for AWS `ap-south-1`. Uses the SDK default credential provider chain (ECS IAM Task Roles / local AWS profile), virtual-hosted-style addressing by default (`forcePathStyle` enabled ONLY when an explicit custom emulator endpoint is supplied), KMS/SSE-S3 encryption headers where configured, and fails closed if `S3_BUCKET` or `AWS_REGION` is missing.
     - **`R2StorageProvider`** (legacy adapter preserving `R2_ENDPOINT` / `R2_BUCKET_NAME` / `forcePathStyle: true` compatibility): Retained for environments still reading or serving legacy Cloudflare R2 assets.
2. **Database Provider Tracking (`media_assets.storage_provider`):**
   - Record `storage_provider` (`S3` | `R2` | `MOCK`) and `purpose` (`PROFILE_AVATAR` | `PORTFOLIO_IMAGE` | `DELIVERABLE` | `GENERAL`) on `MediaAsset` rows cleanly via additive Migration `0016` so reads and lifecycle purges know which provider owns an asset.
3. **Strict Non-Migration / Non-Deletion Guarantee for Existing R2 Objects:**
   - No background job, startup hook, or lifecycle cleanup script may automatically copy, rewrite, move, or delete pre-existing Cloudflare R2 objects when `STORAGE_PROVIDER=s3` is enabled.
   - Cross-provider backfills remain strictly manual, verified via SHA-256 parity checks, and gated on explicit release approval.

## Alternatives Evaluated

- **Replacing R2 Support Outright:** Rejected. Breaking R2 configuration would strand existing R2 media keys and break coexistence during gradual rollout.
- **Custom SigV4 Presigner:** Rejected under CreatorConnect's Library-First policy; `@aws-sdk/s3-request-presigner` and `@aws-sdk/client-s3` already exist in the workspace and track AWS credential & checksum specs.

## Consequences

- **Positive:** Zero static AWS credentials in ECS/containers; native IAM Task Role least-privilege; VPC Gateway Endpoint transfers avoid NAT egress cost; coexistence with legacy R2 data.
- **Negative:** Requires explicit S3 CORS configuration (`PUT` from client origins with `Content-Type`, `Content-Length`, and optional `x-amz-checksum-sha256` headers) and bucket configuration in each environment (`dev`, `staging`, `production`) before live AWS activation.
