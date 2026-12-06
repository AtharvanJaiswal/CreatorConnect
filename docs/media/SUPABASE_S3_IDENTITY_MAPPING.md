# CreatorConnect — Supabase Auth to Internal Identity & S3 Ownership Mapping

**Identity Provider:** Supabase Auth (`sub` UUID in ES256/RS256 JWT)  
**Data Authority:** CreatorConnect PostgreSQL 16 (`users.id` UUIDv7)

---

## 1. Non-Interchangeability of Supabase UID and Internal User ID

CreatorConnect **never equates Supabase's external `sub` UUID with `users.id`**. Every account maintains an immutable mapping in PostgreSQL `users`:

| Concept                            | Source / Column                                     | Format                           | Usage Rule                                                                                                                                                                                                                       |
| :--------------------------------- | :-------------------------------------------------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **External Identity Subject**      | Verified JWT `sub` claim (`users.supabase_auth_id`) | Supabase UUID string (`@unique`) | Verified exclusively by [`JwtVerifier`](file:///f:/CreatorConnect/packages/auth/src/jwt-verifier.ts) via HTTPS JWKS; resolved to internal identity inside [`authPlugin`](file:///f:/CreatorConnect/apps/api/src/plugins/auth.ts) |
| **Authoritative Internal User ID** | PostgreSQL `users.id`                               | UUIDv7 (`@id @db.Uuid`)          | Sole identifier used for `media_assets.user_id`, `portfolio_items.user_id`, `users.avatar_media_id`, audit logs, and S3 object key prefixes (`profiles/{internalUserId}/...`, `portfolios/{internalUserId}/...`)                 |
| **Email Address & PII**            | PostgreSQL `users.email`                            | String                           | Checked during initial `/api/v1/auth/sync` to prevent cross-sub account merge (`IdentityEmailConflictError` `409`); **NEVER stored in S3 object keys or tags**                                                                   |

---

## 2. Fail-Closed Authentication & Ownership Verification Sequence

On every protected media operation (`initiate`, `complete`, `GET /:mediaId`, `DELETE /:mediaId`, `PATCH /users/me`, `DELETE /users/me/avatar`):

1. **Cryptographic JWT Verification:** `JwtVerifier.verifyToken(token)` verifies signature (`ES256`/`RS256` against cached remote JWKS), `iss` (`SUPABASE_JWT_ISSUER`), `aud: 'authenticated'`, and `exp`.
2. **PostgreSQL Authoritative Status Check (`userRepo.getStatusBySub(tokenPayload.sub)`):**
   - Missing row -> `401 IDENTITY_NOT_SYNCED`.
   - `SUSPENDED` -> `403 USER_SUSPENDED` (Redis cache NEVER overrides DB status).
   - `DEACTIVATED` -> `403 USER_DEACTIVATED`.
   - Only `ACTIVE` accounts proceed, populating `request.user.id` (the internal UUIDv7).
3. **Zero Trust of Client Identity Inputs:** Request schemas (`InitiateMediaUploadInputSchema`, `CompleteMediaUploadInputSchema`, `UpdateProfileRequestSchema`) contain **no `userId` ownership field**; any `userId`, path, or bucket injected by a client is ignored or rejected.
4. **Resource Ownership & Purpose Isolation:**
   - Upload `complete`: checks `asset.userId === request.user.id`.
   - Avatar bind (`PATCH /api/v1/users/me { avatarMediaId }`): checks `asset.userId === request.user.id`, `asset.status === 'ACTIVE'`, and `asset.purpose === 'PROFILE_AVATAR'`.
   - Portfolio attach (`POST /api/v1/portfolio/items/:id/media`): checks `portfolio.userId === request.user.id`, `asset.userId === request.user.id`, `asset.status === 'ACTIVE'`, and `asset.purpose !== 'PROFILE_AVATAR'`.
5. **Frontend Consistency Fix Applied (`apps/app`):**
   - Remediated [`OwnerPortfolioNotifier.loadPortfolio`](file:///f:/CreatorConnect/apps/app/lib/features/portfolio/presentation/controllers/portfolio_controllers.dart) so missing cached internal IDs are resolved from `GET /api/v1/users/me` instead of falling back to `Supabase.instance.client.auth.currentUser?.id`.
