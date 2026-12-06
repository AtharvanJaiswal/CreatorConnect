# CreatorConnect — Target AWS Architecture (`ap-south-1` Mumbai)

**Region Primary:** `ap-south-1` (Asia Pacific — Mumbai)  
**Provisioning Status:** **DESIGN ONLY — NO AWS RESOURCES PROVISIONED**  
**Source Baseline:** `dev` @ `c856d52450a0c39a0147a81dc9b9738359c9b97d`  
**Service Architecture Verified From:** [`apps/api`](file:///f:/CreatorConnect/apps/api/src/app.ts), [`apps/realtime`](file:///f:/CreatorConnect/apps/realtime/src/server.ts), [`apps/worker`](file:///f:/CreatorConnect/apps/worker/src/main.ts), [`apps/web-shell`](file:///f:/CreatorConnect/apps/web-shell/next.config.mjs), [`packages/database`](file:///f:/CreatorConnect/packages/database/prisma/schema.prisma)

---

## 1. Actual Monorepo Runtime Topology

CreatorConnect deploys **four distinct Node.js 20 LTS backend/frontend runtimes** plus an antivirus scanner sidecar—not a single monolithic backend container:

| Service / Runtime                           | Source Package                            | Port / Protocol           | Key AWS / External Dependencies                                                                                                                                                                                       | Health Probe / Entrypoint                                              |
| :------------------------------------------ | :---------------------------------------- | :------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------- |
| **Admin Web Console (`web-shell`)**         | `apps/web-shell` (Next.js 15.5)           | `3002` / HTTP             | SSR CSP Nonce Middleware (`middleware.ts`), server rewrite `/api/* -> API_URL`, Supabase JS client                                                                                                                    | `GET /admin/login` (`200`), or planned `/api/health`                   |
| **Core REST API (`api`)**                   | `apps/api` (Fastify 5)                    | `3000` / HTTP             | RDS PostgreSQL 16 (Prisma 5.18), ElastiCache Redis 7, S3 presigned URLs, BullMQ enqueue, Supabase JWKS, Razorpay API                                                                                                  | `GET /health` (liveness), `GET /ready` (DB `$queryRaw` + Redis `PING`) |
| **Realtime WebSocket Gateway (`realtime`)** | `apps/realtime` (Fastify 5 + Socket.IO 4) | `3001` / WS + HTTP        | `@socket.io/redis-adapter` (dual Pub/Sub `ioredis` clients), PostgreSQL 16 membership lookup, Supabase JWKS                                                                                                           | `GET /health` (`200` + `503` readiness)                                |
| **Background Worker (`worker`)**            | `apps/worker`                             | Headless (No ALB ingress) | RDS PostgreSQL 16 (`OutboxProcessor` `50ms` poll + `CleanupScheduler`), ElastiCache Redis 7 (`BullMQ` `system-tasks` + `@socket.io/redis-emitter` bridge), S3 Media read/write + Sharp + `pdf-lib`, TCP `3310` ClamAV | Process liveness + CloudWatch EMF/heartbeat metrics                    |
| **ClamAV Scanner Sidecar**                  | `clamav/clamav`                           | `3310` / TCP (localhost)  | Shared ECS task network namespace (`127.0.0.1:3310`) with Worker + EFS/tmpfs signature cache                                                                                                                          | `clamdcheck` / TCP ping `PING` -> `PONG`                               |

---

## 2. Production Target Architecture (`ap-south-1`, 3-AZ)

```mermaid
flowchart TB
    Clients["Clients: Admin Browser + Android / iOS Mobile Apps"]
    Supabase["External Managed IdP: Supabase Auth (HTTPS JWKS + Admin API)"]
    Razorpay["External Payment Aggregator: Razorpay (Orders, Webhooks, Nodal Route)"]
    PushMail["External Messaging: FCM + Resend (HTTPS)"]

    subgraph Edge["AWS Edge Tier"]
        CF["Amazon CloudFront + AWS WAFv2 + ACM TLS 1.3"]
        MediaCF["Media CloudFront Distribution (OAC -> S3 Public/Derivatives)"]
    end

    subgraph VPC["VPC ap-south-1 (10.10.0.0/16 across 3 AZs: 1a, 1b, 1c)"]
        subgraph Pub["Public Subnets"]
            ALB["Application Load Balancer (HTTPS/TLS + Path Routing)"]
            NAT["NAT Gateways (Redundant AZ-isolated Egress)"]
        end

        subgraph App["Private App Subnets (ECS Fargate)"]
            Web["ECS Service: web-shell (:3002)"]
            API["ECS Service: api (:3000)"]
            RT["ECS Service: realtime (:3001)"]
            Worker["ECS Service: worker + ClamAV Sidecar (:3310)"]
        end

        subgraph Data["Private Isolated Data Subnets"]
            RDS[("Amazon RDS PostgreSQL 16 Multi-AZ (CMK Encrypted)")]
            Redis[("Amazon ElastiCache Redis 7 Multi-AZ (TLS + AUTH)")]
            MigJob["One-Off ECS Fargate Task: prisma migrate deploy"]
        end

        VPCE["VPC Endpoints: S3 Gateway + ECR + Secrets Manager + CloudWatch Logs"]
    end

    S3Media[("Amazon S3 Private Quarantine & Media Bucket (Versioning + CMK)")]

    Clients -->|"HTTPS admin.* & api.*"| CF
    Clients -->|"Presigned PUT (quarantine/) & Signed GET (private)"| S3Media
    Clients -->|"Public Media CDN"| MediaCF
    MediaCF -->|"Origin Access Control (OAC)"| S3Media

    CF -->|"Origin TLS + Custom Origin Verify Header"| ALB
    ALB -->|"Host admin.* (/admin/*, /_next/*)"| Web
    ALB -->|"Host api.* (/api/*, /health, /ready)"| API
    ALB -->|"Host api.* or ws.* (/socket.io/*)"| RT
    Web -->|"SSR Internal Rewrite /api/* (Private Service Connect)"| API

    API --> RDS
    API --> Redis
    API -->|"HTTPS JWKS / Webhook / Orders"| NAT
    RT --> RDS
    RT -->|"Pub/Sub Adapter (rediss://)"| Redis
    RT -->|"HTTPS JWKS"| NAT
    Worker --> RDS
    Worker -->|"BullMQ + @socket.io/redis-emitter"| Redis
    Worker -->|"quarantine/ scan + WebP promote + purge"| VPCE --> S3Media
    Worker -->|"FCM / Resend / ClamAV DB mirror"| NAT
    MigJob -->|"Serial Pre-Deploy Migration"| RDS

    NAT --> Supabase
    NAT --> Razorpay
    NAT --> PushMail
```

---

## 3. Core AWS Component Design Decisions

### 3.1 Compute & Container Orchestration (AWS ECS Fargate)

- **Why ECS Fargate over EKS / EC2:** CreatorConnect runs 4 TypeScript services with modest footprint (`<= 2 vCPU` per task baseline) and zero custom Kubernetes operator dependencies. ECS Fargate removes EC2 OS patching, provides per-task IAM roles, native CloudWatch log drivers, Circuit Breaker rollbacks, and ECS Exec break-glass debugging without SSH bastion hosts.
- **ALB Host & Path Routing Split:**
  - `admin.<domain>` -> CloudFront -> ALB -> `web-shell` target group (`:3002`), **except** `/api/*` routed directly to `api` target group (`:3000`) or proxied cleanly so client API requests avoid extra hops while SSR Next.js keeps `API_URL` targeting the internal API endpoint (`http://api.creatorconnect.internal:3000` via AWS Cloud Map / ECS Service Connect).
  - `api.<domain>` -> ALB path rule `/socket.io/*` -> `realtime` target group (`:3001`, sticky sessions enabled with ALB cookie + `3600s` idle timeout for WebSocket upgrade/polling fallback); default `/api/*`, `/health`, `/ready` -> `api` target group (`:3000`).
  - `worker` runs strictly in private app subnets with **no inbound security group rules** and zero ALB attachment.

### 3.2 Managed Relational Database (Amazon RDS PostgreSQL 16)

- **Engine Justification:** `packages/database` uses Prisma `5.18` with PostgreSQL-specific `pg_trgm`, `tsvector`, `pg_advisory_xact_lock`, `SELECT ... FOR UPDATE`, and double-entry `CHECK` constraints across 15 migrations (`0001`–`0015`). Standard **Amazon RDS for PostgreSQL 16** (Multi-AZ DB Instance in Prod; Single-AZ in Staging) gives predictable fixed-tier pricing, automated snapshots (`35`-day retention in Prod), Point-in-Time Recovery (PITR), Performance Insights, and Enhanced Monitoring without Aurora's higher I/O & ACU baseline cost.
- **Connection Pooling Discipline:** ECS tasks (`api`, `realtime`, `worker`) open independent Prisma pools. Configure explicit `?connection_limit=` per container (`api`: `10`, `realtime`: `5`, `worker`: `5`) calibrated against RDS `max_connections`, keeping total maximum theoretical connections `< 75%` of instance limit; add **RDS Proxy** once horizontal task scaling exceeds `~15` concurrent backend containers.

### 3.3 Managed Cache, Queue & Realtime Backplane (Amazon ElastiCache Redis 7 / Valkey)

- **Single Logical Cluster with Explicit Keyspace Prefixes:**
  - Rate limiter & session cache (`apps/api/src/services/rate-limiter.service.ts`, `redis-cache.ts`): fail-closed on critical upload/auth routes, bounded fallback elsewhere.
  - BullMQ background queues (`apps/worker/src/supervisor.ts`, default `system-tasks`): requires **`maxmemory-policy = noeviction`** so BullMQ job keys and Lua scripts are NEVER evicted under memory pressure.
  - Socket.IO Pub/Sub (`@socket.io/redis-adapter` in `apps/realtime`, `@socket.io/redis-emitter` in `apps/worker`): cross-node fanout and immediate block eviction.
- **Security Configuration:** Cluster mode disabled initially (single shard Replication Group with Multi-AZ auto-failover for Pub/Sub & BullMQ simplicity), **Transit Encryption (`rediss://`) enabled**, Redis AUTH token stored in Secrets Manager, At-Rest Encryption enabled via CMK.

### 3.4 Object Storage & Media Pipeline (Amazon S3 + CloudFront + Presigned URLs)

- **Quarantine-First Presigned Upload Architecture (Matches [`storage.service.ts`](file:///f:/CreatorConnect/apps/api/src/modules/media/storage.service.ts)):**
  - Mobile/web clients upload directly to `quarantine/{userId}/{assetId}.{ext}` via short-lived S3 Presigned PUT URLs (`api` never buffers raw upload bytes).
  - `S3 Storage` versioning enabled + KMS CMK SSE + **Public Access Block (all 4 flags ON)** on the primary bucket.
  - Worker fetches quarantined object via S3 VPC Gateway Endpoint (zero NAT data charges for internal S3 traffic!), scans via ClamAV sidecar (`localhost:3310`), validates magic bytes (`file-type`), generates WebP `256x256` & `640x360` derivatives (`sharp`), promotes clean media to `public/` or `private/`, and purges infected/expired objects cleanly (`DeleteObjectCommand` / `ListObjectVersionsCommand` in [`external-storage-purge.service.ts`](file:///f:/CreatorConnect/apps/api/src/modules/lifecycle/external-storage-purge.service.ts)).
  - **Public Media Delivery:** Served via dedicated CloudFront Distribution + **Origin Access Control (OAC)** scoped strictly to `public/*`, NEVER `quarantine/*` or `private/*`. Private assets use short-lived S3 signed GET URLs.

### 3.5 External SaaS Integrations & Secrets

- **Supabase Auth (Managed IdP):** ECS `api` & `realtime` verify asymmetric JWTs via HTTPS JWKS (`SUPABASE_JWT_ISSUER`, `SUPABASE_JWKS_URL`) with local caching (`jose`); lifecycle erasure calls Supabase Admin REST (`SUPABASE_SERVICE_ROLE_KEY`) via `NAT Gateway`.
- **Payments (Razorpay):** Strictly **`rzp_test_*`** in Staging (enforced by [`StagingPreflight`](file:///f:/CreatorConnect/packages/testing/src/operational/staging-preflight.ts)); **`rzp_live_*`** keys restricted to Production AWS Secrets Manager only after RBI PA / Razorpay Route split-settlement legal & compliance sign-off. Webhook verification validates HMAC signature headers before idempotent ledger entry.
- **Notifications (FCM & Resend):** Outbound HTTPS from `worker` via NAT Gateway with least-privilege API secrets in Secrets Manager.
- **Observability:** Structured JSON logs (`pino`) shipped via `awslogs` to encrypted CloudWatch Log Groups (`30d` staging / `90d`+ prod retention), plus optional Sentry DSN / OpenTelemetry OTLP exporter to ADOT sidecar or managed backend.

---

## 4. Mandatory Pre-Staging Application Code Remediations

| Finding in Repository                                                                                                                                                     | Why It Blocks Clean AWS ECS Deployment                                                                                  | Required Code Fix Before Staging Deploy                                                                                                                                      |
| :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage.service.ts`, `external-storage-purge.service.ts`, `media-processor.ts`, `cleanup-scheduler.ts` pass fallback `'mock_key'` credentials and `forcePathStyle: true` | Overrides ECS Fargate Task Role IAM credentials (`STS` metadata endpoint) and breaks virtual-hosted S3 bucket endpoints | Only inject explicit `credentials` when env keys are non-empty; enable `forcePathStyle` only when `R2_ENDPOINT`/`S3_ENDPOINT` is provided; honor `S3_BUCKET` alias uniformly |
| `apps/web-shell/Dockerfile` runs as `root` & lacks `output: 'standalone'`                                                                                                 | Elevated container privilege risk + oversized container images (~1GB+ vs ~180MB standalone)                             | Enable `output: 'standalone'` in `next.config.mjs`, drop to `USER node`, add lightweight `/api/health` route (`200 OK` JSON) for ALB target group probe                      |
| `apps/realtime/Dockerfile` lacks `HEALTHCHECK`                                                                                                                            | Local/ECS health parity gap                                                                                             | Add `HEALTHCHECK` probing `http://127.0.0.1:3001/health` and bind ECS ALB health check to `/health` (`200`)                                                                  |
| `apps/api/src/modules/admin/jobs/admin-jobs.service.ts` returns static stub queue counts                                                                                  | Queue dashboard does not yet inspect live ElastiCache BullMQ queue depths                                               | Wire `bullmq.Queue.getJobCounts()` read-only inspection cleanly behind RBAC before relying on queue telemetry                                                                |
