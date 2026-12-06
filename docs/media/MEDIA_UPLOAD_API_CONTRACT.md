# CreatorConnect — Media Upload, Retrieval & Deletion API Contracts

**Contract Authority:** [`packages/contracts/src/media.ts`](file:///f:/CreatorConnect/packages/contracts/src/media.ts), [`packages/contracts/src/users.ts`](file:///f:/CreatorConnect/packages/contracts/src/users.ts), [`packages/contracts/src/portfolio.ts`](file:///f:/CreatorConnect/packages/contracts/src/portfolio.ts)  
**Authentication:** `Authorization: Bearer <Supabase JWT>` (`fastify.authenticate` -> PostgreSQL `ACTIVE` check + internal `users.id`)

---

## 1. Initiate Upload — `POST /api/v1/media/uploads/initiate`

- **Rate Limit:** `20 req / 60s` per user (`onRedisFailure: 'fail-closed'`).
- **Quota:** Max `15` concurrent `QUARANTINED`/`PENDING_SCAN` assets and `100` uploads per `24h` per user (`429 UPLOAD_QUOTA_EXCEEDED`).

### Request Body (`InitiateMediaUploadInputSchema`)

```json
{
  "originalName": "portrait.png",
  "mimeType": "image/png",
  "byteSize": 245760,
  "mediaType": "IMAGE",
  "purpose": "PROFILE_AVATAR",
  "portfolioId": "optional-uuidv7-only-for-PORTFOLIO_IMAGE",
  "checksumSha256": "optional-64-char-hex-sha256"
}
```

- **`PROFILE_AVATAR` Rules:** Strictly `image/jpeg`, `image/png`, or `image/webp` (`jpg`, `jpeg`, `png`, `webp` matching extension), max `5 MB` (`5,242,880` bytes), path-traversal filenames rejected (`400`).
- **`PORTFOLIO_IMAGE` Rules:** Strictly `image/jpeg`, `image/png`, or `image/webp`, max `10 MB` (`10,485,760` bytes); if `portfolioId` supplied, verifies caller owns portfolio item (`403`) and attachment count `< 50`.

### Response (`200 OK` — `InitiateMediaUploadResponseSchema`)

```json
{
  "uploadId": "0194b1e0-...",
  "assetId": "0194b1e0-...",
  "uploadUrl": "https://creatorconnect-prod-media.s3.ap-south-1.amazonaws.com/quarantine/...",
  "method": "PUT",
  "requiredHeaders": {
    "Content-Type": "image/png"
  },
  "storageKey": "quarantine/production/0194b1e0-...",
  "expiresAt": "2026-11-30T14:00:00.000Z",
  "purpose": "PROFILE_AVATAR",
  "status": "UPLOADING",
  "dbStatus": "QUARANTINED"
}
```

---

## 2. Complete Upload — `POST /api/v1/media/uploads/:uploadId/complete`

- **Rate Limit:** `30 req / 60s` per user.
- **Behavior:**
  - Verifies ownership (`asset.userId === request.user.id`, else `403`).
  - Returns `410 UPLOAD_SESSION_EXPIRED` if `expiresAt < now` while still `QUARANTINED`.
  - Executes atomic CAS `QUARANTINED -> PENDING_SCAN` (`processingStage = 'SCANNING'`).
  - Replaying while `PENDING_SCAN` or `ACTIVE` returns `200 OK` idempotently.
  - Verifies S3 `HeadObject`: rejects missing, empty (`0` bytes), size-mismatched (`400 UPLOAD_SIZE_MISMATCH`), `Content-Type`-mismatched, or SHA-256-mismatched objects, deletes quarantine object, and records `REJECTED_INVALID` / `REJECTED`.
  - Enqueues deterministic BullMQ job `media-scan-and-process` (`jobId = assetId`).

---

## 3. Retrieve Authorized Media — `GET /api/v1/media/:mediaId`

- Returns `MediaAssetResponse` (`id`, `status`, `processingStage`, `purpose`, `width`, `height`, `url`, `thumbnailUrl`, `previewUrl`, ...).
- **Privacy Enforcement:**
  - Non-`ACTIVE` assets -> metadata ONLY (`url = null`) for owner/admin; `403` to others.
  - Owner `SUSPENDED` / `DEACTIVATED` -> `403`.
  - `PROFILE_AVATAR` -> short-lived (`300s`) presigned GET URL only when active owner or authenticated viewer reading currently bound avatar.
  - `PORTFOLIO_IMAGE` -> checks current `PortfolioItem.visibility` (`PRIVATE` strictly owner/admin; `PUBLIC` / `UNLISTED` issues `300s` presigned GET URL).
  - Unattached assets & verification documents -> strictly owner/admin.

---

## 4. Delete Media & Clear Avatar

- **`DELETE /api/v1/media/:mediaId`:**
  - Checks ownership (`asset.userId === request.user.id || isAdmin`), blocks under active **Legal Hold** (`409 LEGAL_HOLD_ACTIVE`), blocks if attached to active portfolio/deliverable/dispute/ticket/message (`409 MEDIA_IN_USE`), transactionally marks `DELETED` & detaches `users.avatarMediaId`, then deletes S3 objects idempotently (`200 { mediaId, status: "DELETED", processingStage: "DELETED", deleted: true }`).
- **`PATCH /api/v1/users/me` (`{ avatarMediaId }`):** Binds verified `ACTIVE` + `PROFILE_AVATAR` asset owned by caller.
- **`DELETE /api/v1/users/me/avatar`:** Idempotently removes current avatar cleanly under legal-hold protection.
- **Backward Compatibility Preserved:** `POST /api/v1/media/upload-url` and `POST /api/v1/media/upload-confirm` remain operational for legacy deliverables/chat callers.
