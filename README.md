# CreatorConnect — Multi-Sided Creator Economy Platform

[![PR Validation & Quality Gates](https://github.com/AtharvanJaiswal/CreatorConnect/actions/workflows/pr-validation.yml/badge.svg)](https://github.com/AtharvanJaiswal/CreatorConnect/actions/workflows/pr-validation.yml)
[![CodeQL Analysis](https://github.com/AtharvanJaiswal/CreatorConnect/actions/workflows/codeql.yml/badge.svg)](https://github.com/AtharvanJaiswal/CreatorConnect/actions/workflows/codeql.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![TypeScript: 5.5+](https://img.shields.io/badge/TypeScript-5.5+-blue.svg)](https://www.typescriptlang.org/)
[![Node.js: 20 LTS](https://img.shields.io/badge/Node.js-20_LTS-green.svg)](https://nodejs.org/)
[![Fastify: 5.2](https://img.shields.io/badge/Fastify-5.2-black.svg)](https://fastify.dev/)
[![Next.js: 15.5](https://img.shields.io/badge/Next.js-15.5-black.svg)](https://nextjs.org/)
[![PostgreSQL: 16](https://img.shields.io/badge/PostgreSQL-16-blue.svg)](https://www.postgresql.org/)
[![Prisma: 5.18](https://img.shields.io/badge/Prisma-5.18-2D3748.svg)](https://www.prisma.io/)
[![Redis: 7](https://img.shields.io/badge/Redis-7-red.svg)](https://redis.io/)

**CreatorConnect** is a multi-sided creator economy platform orchestrating talent discovery, collaboration requests, brand briefs, contracts, deliverable reviews, real-time messaging, city communities, subscriptions, escrow settlements, and RazorpayX payouts across **Creators**, **Production Professionals**, **Brands**, **Podcasters**, and **Platform Admins**.

---

## 1. Project Overview & Monorepo Architecture

CreatorConnect follows an **API-First, Event-Driven Modular Monolith** architecture backed by TypeBox contracts, Prisma ORM + PostgreSQL 16, Redis 7 + BullMQ workers, Socket.IO WebSockets, Amazon S3 / MinIO media pipelines, and Supabase Auth.

### Repository Layout

| Workspace / Directory                                                              | Role & Responsibilities                                                                                                                                                                                                    |
| :--------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`apps/api`**                                                                     | Fastify 5.2 REST API modular monolith (`@sinclair/typebox` schemas, RFC 7807 `ProblemDetails`, CASL/RBAC guards, Razorpay webhooks, double-entry ledger, payouts)                                                          |
| **`apps/realtime`**                                                                | Dedicated Socket.IO v4 gateway with `@socket.io/redis-adapter`, online presence, typing indicators, and block eviction                                                                                                     |
| **`apps/worker`**                                                                  | Isolated BullMQ runtime + outbox processor (`MediaProcessor`, `EscrowAutoReleaseWorker`, `PayoutReconciliationWorker`, `SubscriptionExpiryWorker`, `WebhookRetryWorker`, ClamAV scan, Sharp image compression)             |
| **`apps/web-shell`**                                                               | Next.js 15.5 App Router frontend serving both the public/creator web app (`/`, `/discover`, `/messages`, `/assignments`, `/portfolio`, `/community`, `/membership`) and the isolated Admin Operations Console (`/admin/*`) |
| **`apps/app`**                                                                     | Flutter mobile client _(intentionally unchanged during recent web & backend monetization/admin/CI updates)_                                                                                                                |
| **`packages/database`**                                                            | Prisma schema, PostgreSQL migrations (`0001`–`0022`), seed scripts, and database repositories                                                                                                                              |
| **`packages/contracts`**                                                           | Shared TypeBox API contracts, DTO schemas, and TypeScript types                                                                                                                                                            |
| **`packages/utils`**                                                               | UUIDv7 generation, AES-256-GCM field crypto, linear ReDoS-safe text helpers, media policies, CSV escaping, Redis presence helpers                                                                                          |
| **`packages/auth` / `validation` / `ui` / `design-system` / `config` / `testing`** | Shared CASL abilities, RFC 7807 helpers, accessible React primitives, Tailwind design tokens, TypeScript configs, and test fixtures                                                                                        |

### High-Level Architecture

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        WS["Next.js Web-Shell (apps/web-shell)"]
        Mob["Flutter App (apps/app — unchanged in recent web/API releases)"]
    end

    subgraph Auth["Managed Identity"]
        SupaAuth["Supabase Auth (RS256/ES256 JWKS)"]
    end

    subgraph Backend["Backend Services"]
        API["REST API (apps/api - Fastify 5)"]
        Realtime["Realtime (apps/realtime - Socket.IO)"]
        Worker["Worker (apps/worker - BullMQ + Outbox)"]
    end

    subgraph Data["Data, Cache & Storage"]
        PG[("PostgreSQL 16 (Prisma)")]
        Redis[("Redis 7 (Presence, Cache, Queues)")]
        S3[("Amazon S3 / MinIO (Private & Media Assets)")]
        RZP["Razorpay Orders, Subscriptions & RazorpayX Payouts"]
    end

    Clients --> WS
    WS -.->|OAuth / Auth| SupaAuth
    Clients -->|Bearer JWT + HTTPS| API
    Clients -.->|WSS| Realtime
    API -->|JWKS Verify| SupaAuth
    API -->|ACID + Double-Entry Ledger| PG
    API -->|Cache & Rate Limit| Redis
    API -->|Presigned URLs| S3
    API <-->|Orders, Payouts, Raw-Body HMAC Webhooks| RZP
    Worker -->|Jobs & Schedulers| Redis
    Worker -->|Escrow Auto-Release, Reconcile, Outbox| PG
    Worker -->|Scan & Compress Images| S3
    Realtime -->|Pub/Sub Adapter| Redis
```

---

## 2. Recently Shipped Features (`origin/dev`)

| Area                                                              | Commit(s)                                             | Summary of Capabilities                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| :---------------------------------------------------------------- | :---------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Monetization, Subscriptions, Ledger & Payouts Backend**         | `9f5d977`, `6c73166`                                  | Migration `0022`: versioned subscription plans & trials, custom promo coupons, entitlement quota engine (`UserEntitlementOverride` > active plan > `FREE_DEFAULT`), dynamic commission + GST calculator (`CREATOR_DEDUCTED`, `BRAND_ADDED`, `SPLIT`), Razorpay Checkout & raw-body HMAC webhooks, AES-256-GCM encrypted Bank/UPI payout accounts, dual-approval RazorpayX payouts with anti-self-approval, double-entry ledger accounting, and `GET /api/v1/admin/payouts/summary`, `/retry`, `/reconcile`, `/api/v1/admin/config/*`. |
| **Module L Creator Web UI (`/membership`)**                       | `b085311`                                             | Complete `L01–L10` & `DLG-79–DLG-88` workspace in `apps/web-shell`: plan catalog, coupon preview, CSP-safe Razorpay Checkout handoff with bounded webhook polling, live feature quota meters, global `403` entitlement gate modal, billing invoices/refund support tickets, earnings wallet, masked Bank/UPI management, and integer-paise withdrawals.                                                                                                                                                                               |
| **Admin Operations Panel UI (`/admin/payouts`, `/admin/config`)** | `6c73166`                                             | Linked **Payouts & Withdrawals** (`/admin/payouts`) with top KPI cards, RazorpayX low-balance alert banner, **Payout Queue** (Stage 1 / Stage 2 dual approval with self-approval lock, Reject modal, Reconcile, Retry), **Bank & UPI KYC Accounts** (masked values only), and **Processed History** (UTR + CSV export). Enhanced `/admin/config` with a **Commission & Payout Rules** editor, live ₹10,000 / ₹20,000 preview calculator, and `PlatformSettingAudit` history.                                                          |
| **Background Workers (`apps/worker`)**                            | `9f5d977`, `6c73166`                                  | Added `EscrowAutoReleaseWorker` (auto-releases undisputed submitted milestones after `payments.auto_release_days`), updated `PayoutReconciliationWorker` (`PROCESSING` > 30m / `QUEUED` > 60m polling + fee/TDS reversal symmetry), added RazorpayX low-balance check vs. pending approved payouts, plus `SubscriptionExpiryWorker` and `WebhookRetryWorker`.                                                                                                                                                                         |
| **Security, Docker & CI Hardening**                               | `8b8c60e`, `ae131d5`, `951e8a4`, `7748fa6`, `dd3ea42` | Route-level Fastify rate limiting across auth/payouts/admin/profiles/discovery/social verification routes, strict `URL`-parsed `http:`/`https:` image allowlisting, `<canvas>` avatar pending preview (zero raw DOM HTML/URL sinks), explicit `switch` tab dispatch in `UserTabAggregator`, linear ReDoS-safe helpers, Docker Compose `S3_BUCKET`/`AWS_REGION`/`PAYOUT_ENCRYPTION_KEY` alignment, deterministic offline auth fonts (`auth-fonts.ts`), and passing `PR Validation & Quality Gates` + `CodeQL Analysis`.                |

Previously shipped core modules already active on `origin/dev` include **Modules A–J**: Supabase Auth & Web Onboarding, 4 Profile Personas & Level-2 Social Verification, Hybrid FTS + `pg_trgm` Discovery, Real-Time Socket.IO Chat & Message Requests, Portfolio & Images/Documents-Only S3 Media Pipeline (with automatic Sharp compression), Assignments/Briefs/Applications/Invites, Projects/Deliverables/Disputes/Reviews, City Communities (2-hub cap + PAN India national hub), and Full Admin RBAC & Moderation Console.

---

## 3. Technology Stack

| Layer                  | Technology                                                         | Purpose                                                                    |
| :--------------------- | :----------------------------------------------------------------- | :------------------------------------------------------------------------- |
| **Monorepo & Runtime** | Node.js `>=20`, `pnpm@9.15.4`, Turborepo `2.1`                     | Workspace dependency graph, strict builds & caching                        |
| **API & Realtime**     | Fastify `5.2`, `@sinclair/typebox`, Socket.IO `4.7`                | Typed REST API, OpenAPI/Scalar docs, multi-node WebSockets                 |
| **Database & Cache**   | PostgreSQL `16` + Prisma `5.18`, Redis `7` + BullMQ `5.8`          | ACID ledger, migrations, presence, rate limiting, job queues               |
| **Frontend**           | Next.js `15.5`, React `18`, Tailwind CSS `3.4`                     | Public/creator modules + isolated Admin Console                            |
| **Auth & Security**    | Supabase Auth (`jose` JWKS), CASL, AES-256-GCM, Helmet, CSP Nonces | 3-tier Auth/RBAC/CASL, encrypted payout details, Gitleaks, Semgrep, CodeQL |
| **Payments & Storage** | Razorpay + RazorpayX, AWS S3 SDK v3 (`MinIO` locally)              | Checkout, subscriptions, payouts, HMAC webhooks, S3 media                  |

---

## 4. Environment Variables

Never commit real secrets. Copy `.env.example` to `.env` (root) and `apps/web-shell/.env.local` for local development.

| Category                                | Variables                                                                                                                                     | Notes / Defaults                                                                                                                          |
| :-------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------- |
| **Server & CORS**                       | `NODE_ENV`, `PORT`, `REALTIME_PORT`, `LOG_LEVEL`, `CORS_ORIGIN`                                                                               | API `:3000`, Realtime `:3001`, Web Shell `:3002`                                                                                          |
| **Database & Redis**                    | `DATABASE_URL`, `DIRECT_URL`, `REDIS_URL`                                                                                                     | Local Docker Compose uses Postgres (`5432` or `5433` host) and Redis (`6379`)                                                             |
| **Supabase Auth**                       | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWKS_URL`, `ALLOW_HTTP_JWKS`                    | Asymmetric RS256/ES256 verification; `ALLOW_HTTP_JWKS=true` for local `jwks-stub` only                                                    |
| **Object Storage (Images & Docs Only)** | `STORAGE_PROVIDER`, `S3_BUCKET`, `AWS_REGION`, `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`              | `STORAGE_PROVIDER=s3`; recommend `AWS_REGION=ap-south-1` (Mumbai) in AWS, or local MinIO endpoint `:9000`                                 |
| **Payments & RazorpayX Payouts**        | `PAYMENTS_PROVIDER`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAYX_ACCOUNT_NUMBER`, `PAYOUT_ENCRYPTION_KEY` | `PAYMENTS_PROVIDER=mock` in CI/local dev (`razorpay` for live); `PAYOUT_ENCRYPTION_KEY` must be a 32-byte hex or base64 key in production |
| **Web Shell Proxy**                     | `API_URL`, `NEXT_PUBLIC_API_URL`                                                                                                              | Rewrites `/api/:path*` to Fastify API; localhost targets blocked when `VERCEL=1`                                                          |

---

## 5. Development Setup & Verification Commands

### Quick Start

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Start local Postgres, Redis, and MinIO containers
pnpm docker:up

# 3. Generate Prisma client, apply migrations, and seed roles + monetization settings
pnpm --filter @creatorconnect/database db:generate
pnpm --filter @creatorconnect/database db:migrate
pnpm --filter @creatorconnect/database db:seed

# 4. Build shared packages and start all services (API, Realtime, Worker, Web Shell)
pnpm build
pnpm dev
```

### Verification Commands

| Check                        | Command                                              | Scope                                                                                                            |
| :--------------------------- | :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------- |
| **Prisma Client**            | `pnpm --filter @creatorconnect/database db:generate` | Generates typed Prisma client & syncs workspace copy                                                             |
| **Format Check**             | `pnpm format:check`                                  | Prettier validation across all workspace files                                                                   |
| **Lint**                     | `pnpm lint`                                          | Turborepo workspace lint tasks                                                                                   |
| **Typecheck**                | `pnpm typecheck`                                     | Strict `tsc --noEmit` across all packages and apps                                                               |
| **Production Build**         | `pnpm build`                                         | Builds all packages (`contracts`, `utils`, `database`, etc.) and apps (`api`, `worker`, `realtime`, `web-shell`) |
| **Unit & Integration Tests** | `pnpm test:unit`                                     | Vitest suite across workspaces (authoritative run executes on Ubuntu in GitHub Actions)                          |
| **Playwright E2E**           | `pnpm test:e2e`                                      | Docker Compose stack (`postgres`, `redis`, `minio`, `api`, `realtime`, `web-shell`) + Chromium E2E smoke tests   |

---

## 6. CI/CD & Staging Deployment Notes

- **PR Validation & Quality Gates (`.github/workflows/pr-validation.yml`):** Runs on pushes to `dev` and PRs to `dev`/`main` on `ubuntu-latest` — covering Prisma generation, Prettier check, lint, typecheck, migrations & seeding, workspace builds, Vitest unit/integration suites, Gitleaks secret scanning, Semgrep SAST, and the Docker Compose Playwright E2E suite.
- **CodeQL Analysis (`.github/workflows/codeql.yml`):** Runs semantic JavaScript/TypeScript security analysis on PRs, `dev`/`main` pushes, and scheduled scans.
- **Staging Backend Auto-Deploy (`.github/workflows/deploy-staging.yml`):** Uses AWS GitHub OIDC (`ap-south-1` target / `aws-actions/configure-aws-credentials`) to build and push backend container images (`cc-api`, `cc-realtime`, `cc-worker`) to ECR and update ECS. Requires an active AWS account and a matching IAM OIDC role trust policy configured for the repository.

---

## 7. Git Branching & License

- **`main`**: Production release branch (promoted from `dev` after passing all CI gates).
- **`dev`**: Active integration branch for verified backend and web changes.
- **License**: [LICENSE](LICENSE)
