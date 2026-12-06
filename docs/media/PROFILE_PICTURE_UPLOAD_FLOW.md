# CreatorConnect — Profile Picture Upload Flow (`PROFILE_AVATAR`)

## End-to-End Lifecycle & Concurrency Guarantees

1. **Client Selection & Validation ([`media-upload.ts`](file:///f:/CreatorConnect/apps/web-shell/src/lib/media-upload.ts) & [`C02BasicInformationScreen`](file:///f:/CreatorConnect/apps/app/lib/features/profile/presentation/screens/c02_basic_information_screen.dart)):**
   - Accepts strictly JPEG (`image/jpeg`), PNG (`image/png`), or WebP (`image/webp`), up to `5 MB` (`min 64x64 px` checked client-side in Web DOM).
   - Preserves the **previous authoritative profile avatar visually** until the replacement completes upload, virus scan, EXIF removal, and atomic DB promotion.
2. **Presigned Initiation (`POST /api/v1/media/uploads/initiate`, `purpose: 'PROFILE_AVATAR'`):**
   - API derives `internalUserId` exclusively from verified Supabase `sub` -> `users.id`.
   - Inserts `media_assets` (`status = 'QUARANTINED'`, `processingStage = 'UPLOADING'`, `storageKey = quarantine/{env}/{assetId}`) and returns short-lived S3 presigned `PUT` URL (`900s`).
3. **Direct Browser/Mobile Upload & Cancellation:**
   - Client sends binary `PUT` directly to S3 with live byte progress (`AbortSignal` / `CancelToken` cancels XHR/Dio cleanly; Retry reuses client validation).
4. **Authoritative Verification (`POST /api/v1/media/uploads/:uploadId/complete`):**
   - Checks expiry (`410`), runs CAS `QUARANTINED -> PENDING_SCAN`, verifies `HeadObject` byte length & MIME type, and enqueues BullMQ `media-scan-and-process`.
5. **Worker Security Scan & Metadata Stripping ([`MediaProcessor`](file:///f:/CreatorConnect/apps/worker/src/processors/media-processor.ts)):**
   - Runs ClamAV daemon scan (`INFECTED` purges quarantine & marks `REJECTED_INVALID`; `TIMEOUT`/`ERROR` fails closed for BullMQ retry).
   - Verifies magic bytes (`file-type`).
   - Decodes image via Sharp `.rotate()` and re-encodes **without `.withMetadata()`**—guaranteeing 100% removal of EXIF camera info, GPS coordinates, and ICC/XMP payloads.
   - Generates `256x256` `thumb.webp` & `512x512` `preview.webp` + stripped original under `profiles/{internalUserId}/avatar/{assetId}/`.
6. **Concurrent Avatar Replacement Safe Promotion:**
   - Inside PostgreSQL `$transaction`, `MediaProcessor` promotes `media_assets` (`ACTIVE`, `READY`), acquires `SELECT ... FOR UPDATE` on `users`, verifies `status === 'ACTIVE'`, and updates `users.avatar_media_id` **ONLY if no newer upload (`createdAt`) has already superseded it**.
   - **Post-commit**, the superseded previous avatar's S3 objects (`original`, `thumb.webp`, `preview.webp`) are purged cleanly and its row is marked `DELETED`—guaranteeing the old picture is never removed before the replacement is `READY`.
