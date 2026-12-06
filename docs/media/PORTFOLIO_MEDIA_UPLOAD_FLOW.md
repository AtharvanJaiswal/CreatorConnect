# CreatorConnect — Portfolio Media Upload Flow (`PORTFOLIO_IMAGE`)

## End-to-End Lifecycle & Governance Rules

1. **Portfolio Ownership Verification (`POST /api/v1/media/uploads/initiate`, `purpose: 'PORTFOLIO_IMAGE'`):**
   - If `portfolioId` is supplied, API verifies `PortfolioItem` exists, is not soft-deleted, belongs to `request.user.id`, and has `< 50` attachments (`MAX_PORTFOLIO_ATTACHMENTS`).
   - Writes quarantine object to `quarantine/{env}/{assetId}`.
2. **Multi-Image Direct Upload & Progress ([`PortfolioMediaUploader.tsx`](file:///f:/CreatorConnect/apps/web-shell/src/components/media/PortfolioMediaUploader.tsx) & [`F04DirectMediaUploadScreen`](file:///f:/CreatorConnect/apps/app/lib/features/portfolio/presentation/screens/f04_direct_media_upload_screen.dart)):**
   - Reuses the exact same shared `executeMediaUploadFlow` / `MediaUploadRemoteDataSource` orchestrator (`<= 10 MB`, JPEG/PNG/WebP).
   - Supports per-image progress, cancel (`AbortController` / `CancelToken`), retry on transient failure, and live state badges (`UPLOADING`, `SCANNING`, `PROCESSING`, `READY`, `REJECTED`).
3. **Worker Derivative Pipeline:**
   - Scans via ClamAV, checks magic bytes, strips EXIF/GPS metadata via Sharp re-encoding, writes `256x256` `thumb.webp`, `640x360` `preview.webp`, and stripped `original` under `portfolios/{internalUserId}/{portfolioId|library}/{assetId}/`, and marks `status = 'ACTIVE'`, `processingStage = 'READY'`.
4. **Attachment, Reordering & Publishing Gate ([`PortfolioService`](file:///f:/CreatorConnect/apps/api/src/modules/portfolio/portfolio.service.ts)):**
   - `POST /api/v1/portfolio/items/:id/media` rejects non-owner (`403`), non-`ACTIVE` assets (`400`), duplicate attachments (`409`), and `PROFILE_AVATAR` assets (`400`).
   - `PUT /api/v1/portfolio/items/:id` blocks transitioning `visibility` to `PUBLIC` or `UNLISTED` if **any** attached `PortfolioMedia` item is not `ACTIVE` (`READY`). Both web UI and backend enforce this invariant.
   - `PUT /api/v1/portfolio/items/:id/media/reorder` verifies inside a DB transaction that all `PortfolioMedia` IDs belong to the target portfolio item before updating `displayOrder`.
5. **Safe Removal & Lifecycle Protection:**
   - `DELETE /api/v1/media/:mediaId` returns `409 MEDIA_IN_USE` while attached to any active `PortfolioItem`, forcing clean detachment (`DELETE /api/v1/portfolio/items/:id/media/:mediaAssetId`) before object & record deletion, and blocks deletion under active **Legal Hold** (`409 LEGAL_HOLD_ACTIVE`).
6. **Privacy on Read:**
   - S3 bucket remains strictly private (`4/4` public access block). `GET /api/v1/media/:mediaId` and portfolio API responses check `PortfolioItem.visibility` (`PRIVATE` = owner/admin only) before generating short-lived `300s` presigned S3 GET URLs.
