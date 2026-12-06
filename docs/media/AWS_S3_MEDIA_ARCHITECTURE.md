# CreatorConnect — AWS S3 Media Architecture

**Region Target:** `ap-south-1` (Asia Pacific — Mumbai)  
**Provisioning Status:** **DESIGN + CODE READY — ZERO LIVE AWS BUCKETS PROVISIONED**  
**Related ADR:** [`ADR-021: Adoption of Amazon S3 with Provider-Agnostic Storage Abstraction`](file:///f:/CreatorConnect/docs/adr/ADR-021-aws-s3-media-storage-adoption.md)

---

## 1. End-to-End Architecture Overview

CreatorConnect decouples binary object storage from REST request handling and identity verification using a 4-stage **Quarantine-Scan-Reencode-Publish** pipeline across Amazon S3, Fastify (`apps/api`), BullMQ (`apps/worker`), ClamAV, Sharp, and Supabase Auth.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Web / Flutter Client
    participant API as Fastify API (apps/api)
    participant DB as PostgreSQL 16 (RDS)
    participant S3 as Private S3 Bucket (ap-south-1)
    participant Queue as Redis BullMQ (media-processing)
    participant Worker as Background Worker (apps/worker + ClamAV + Sharp)

    Client->>API: POST /api/v1/media/uploads/initiate (JWT + purpose, mime, byteSize, sha256?)
    API->>API: JwtVerifier.verifyToken() -> token.sub
    API->>DB: Verify User status === ACTIVE & resolve internal User.id (UUIDv7)
    API->>DB: Enforce quotas, filename sanitization & optional portfolio ownership
    API->>DB: INSERT media_assets (status=QUARANTINED, stage=UPLOADING, key=quarantine/{env}/{assetId})
    API->>S3: Sign PutObjectCommand via IAM Task Role (no client keys, TTL=900s)
    API-->>Client: 200 { uploadId, assetId, uploadUrl, requiredHeaders, expiresAt }

    Client->>S3: Direct HTTPS PUT binary -> quarantine/{env}/{assetId}
    Client->>API: POST /api/v1/media/uploads/{uploadId}/complete
    API->>DB: Verify ownership, expiry & atomic CAS QUARANTINED -> PENDING_SCAN (SCANNING)
    API->>S3: HeadObjectCommand -> verify existence, non-zero byteSize === declared, Content-Type, checksum
    API->>Queue: Enqueue jobId={assetId} ("media-scan-and-process")

    Worker->>S3: GetObjectCommand(quarantine/{env}/{assetId})
    Worker->>Worker: ClamAV antivirus scan (fail-closed) + file-type magic byte verification
    Worker->>Worker: Sharp .rotate() decode + re-encode WITHOUT .withMetadata() (strips EXIF/GPS/XMP)
    Worker->>S3: PutObject stripped original + thumb.webp + preview.webp -> profiles/... or portfolios/...
    Worker->>DB: TX CAS ACTIVE/READY (+ FOR UPDATE avatar CAS & previous avatar purge for PROFILE_AVATAR)
    Worker->>S3: DeleteObjectCommand(quarantine/{env}/{assetId})

    Client->>API: GET /api/v1/media/{mediaId} (or GET /api/v1/users/me / portfolio)
    API->>DB: Verify authorization (owner, PUBLIC portfolio, ACTIVE account)
    API->>S3: Sign short-lived GetObjectCommand (TTL=300s, private no-store)
    API-->>Client: 200 MediaAssetResponse + presigned GET URLs
```

---

## 2. Storage Provider Abstraction (`ObjectStorageProvider`)

Implemented in [`apps/api/src/modules/media/storage.service.ts`](file:///f:/CreatorConnect/apps/api/src/modules/media/storage.service.ts) and shared worker config [`apps/worker/src/config.ts`](file:///f:/CreatorConnect/apps/worker/src/config.ts):

1. **`S3StorageProvider` (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`):**
   - Uses AWS SDK v3 default credential provider chain (ECS IAM Task Roles / EC2 IMDS / AWS CLI profiles) with **zero static or `'mock_key'` credential fallbacks**.
   - Virtual-hosted-style addressing by default (`forcePathStyle: false`); sets `forcePathStyle: true` strictly when an explicit custom `S3_ENDPOINT` (e.g., local emulator) is provided.
   - Configures `requestChecksumCalculation: 'WHEN_REQUIRED'` & `responseChecksumValidation: 'WHEN_REQUIRED'` to avoid unsolicited SDK CRC32 headers breaking browser/mobile presigned `PUT` signatures.
   - Fails closed when `S3_BUCKET` or `AWS_REGION` is unconfigured.
2. **`R2StorageProvider` (Legacy Preserved):**
   - Retains existing `R2_ENDPOINT` / `R2_BUCKET_NAME` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` compatibility cleanly; zero automatic deletion or migration of legacy R2 objects.
3. **`MockStorageService`:**
   - Strictly blocked when `NODE_ENV === 'production'`; active only during isolated Vitest suites.

---

## 3. Canonical S3 Key Hierarchy (Zero PII)

| Purpose / Lifecycle Stage                  | S3 Key Layout                                                                                                                                                                 | Access & Retention                                                                                                                                                       |
| :----------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Upload Staging / Quarantine**            | `quarantine/{environment}/{assetId}`                                                                                                                                          | Short-lived upload PUT (`900s`); purged after promotion OR by `CleanupScheduler` / S3 7-day lifecycle rule                                                               |
| **Profile Picture (`PROFILE_AVATAR`)**     | `profiles/{internalUserId}/avatar/{assetId}/original`<br>`profiles/{internalUserId}/avatar/{assetId}/thumb.webp`<br>`profiles/{internalUserId}/avatar/{assetId}/preview.webp` | Metadata-stripped re-encoded raster image + WebP derivatives; short-lived presigned GET (`300s`); old superseded avatar purged ONLY after replacement TX commits `READY` |
| **Portfolio Showcase (`PORTFOLIO_IMAGE`)** | `portfolios/{internalUserId}/{portfolioId\|library}/{assetId}/original`<br>`.../thumb.webp`, `.../preview.webp`                                                               | Private S3 object; backend authorizes against parent `PortfolioItem.visibility` & `deletedAt` before issuing `300s` presigned GET                                        |
| **Legacy Non-Purpose Assets**              | `public-assets/{internalUserId}/{assetId}.{ext}`                                                                                                                              | Preserved backward compatibility for existing deliverable/chat tests                                                                                                     |
