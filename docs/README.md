# CreatorConnect — Architectural Documentation Suite (Phase 0 Lock)

Welcome to the authoritative engineering and architectural documentation suite for the **CreatorConnect** multi-sided creator economy platform.

---

## Primary Integration Manuals

- [**Root Repository Entry Point**](file:///f:/CreatorConnect/README.md)
- [**BACKEND.MD (The Master Backend Integration Manual)**](file:///f:/CreatorConnect/BACKEND.md)
- [**Mobile Integration Manual (Android & iOS)**](file:///f:/CreatorConnect/docs/api/mobile-integration.md)
- [**Web Frontend Integration Manual**](file:///f:/CreatorConnect/docs/api/web-integration.md)

---

## Documentation Index

### 1. Architecture & Domain Design

- [Product Architecture](file:///f:/CreatorConnect/docs/architecture/product-architecture.md): Personas, user journeys, marketplace lifecycle, capabilities.
- [System Architecture](file:///f:/CreatorConnect/docs/architecture/system-architecture.md): C4 context and container models, sync vs async communications.
- [Microservices & Domain Boundary Analysis](file:///f:/CreatorConnect/docs/architecture/microservices.md): 26-domain Service Boundary Decision Matrix, physical extraction triggers.
- [Microfrontends & Shared Packages](file:///f:/CreatorConnect/docs/architecture/microfrontends.md): Multi-zone domain apps, shared packages, server vs client state.
- [Architecture Diagrams Catalog](file:///f:/CreatorConnect/docs/architecture/diagrams.md): All 14 authoritative Mermaid architecture and flow diagrams.
- [Dependency Governance Policy](file:///f:/CreatorConnect/docs/architecture/dependency-policy.md): Library-First mandate, 7-point vetting checklist, duplicate prevention.
- [Engineering Standards](file:///f:/CreatorConnect/docs/architecture/engineering-standards.md): SOLID, DRY, KISS, clean architecture, RFC 7807 error envelopes, Definition of Done.
- [Reliability Engineering & Fail-Safe Architecture](file:///f:/CreatorConnect/docs/architecture/reliability-engineering.md): Expand-Migrate-Contract, concurrency defense, idempotency, synthetic testing, DoD.
- [Architecture Risk Register](file:///f:/CreatorConnect/docs/architecture/risk-register.md): Quantified matrix of technical, financial, operational, and security risks.

### 2. Data & API Architecture

- [Database Architecture Specification](file:///f:/CreatorConnect/docs/database/database-architecture.md): Conceptual ERD, 42 canonical entities, indexing, ledger, UUIDv7.
- [API Architecture Specification](file:///f:/CreatorConnect/docs/api/api-architecture.md): OpenAPI 3.1, TypeBox, Fastify Swagger, Orval client generation, cursor pagination.
- [Mobile Integration Manual](file:///f:/CreatorConnect/docs/api/mobile-integration.md): 20-point guide for native/RN Android & iOS developers.
- [Web Frontend Integration Manual](file:///f:/CreatorConnect/docs/api/web-integration.md): Guide for typed TanStack Query microfrontend consumers.

### 3. Security & Privacy Architecture

- [Security Architecture & Threat Model](file:///f:/CreatorConnect/docs/security/security-architecture.md): STRIDE analysis, Supabase Auth decoupling, RBAC, presigned uploads, webhook security.
- [Account Lifecycle Threat Model](file:///f:/CreatorConnect/docs/security/account-lifecycle-threat-model.md): 15-scenario STRIDE threat analysis for account deactivation, deletion, and cache invalidation.
- [Comprehensive PII Data Inventory](file:///f:/CreatorConnect/docs/security/pii-data-inventory.md): Exhaustive platform data inventory, PII sensitivity classification, and relational deletion behaviors.
- [Data Retention & Erasure Architectural Assessment](file:///f:/CreatorConnect/docs/architecture/data-retention-and-erasure-assessment.md): Phase 3B.8 comprehensive technical investigation, state machine, and modular design.
- [Legal & Compliance Decision Register](file:///f:/CreatorConnect/docs/compliance/data-retention-decision-register.md): 12-question formal legal approval register for statutory retention and erasure governance.
- [Migration 0014 Design Proposal](file:///f:/CreatorConnect/docs/database/migration-0014-design-proposal.md): Future schema changes, pseudonymization tombstone design, and zero-downtime rollout plan.
- [Account Erasure Operational Runbook](file:///f:/CreatorConnect/docs/runbooks/account-erasure-operational-runbook.md): SRE/Operator SOP for suspension, deactivation, erasure, and post-restore re-erasure.

### 4. Quality Assurance & Testing

- [Quality Engineering & Testing Strategy](file:///f:/CreatorConnect/docs/testing/testing-strategy.md): Testing pyramid, Vitest, Testcontainers, contract tests, k6 load testing.
- [Playwright E2E Strategy](file:///f:/CreatorConnect/docs/testing/playwright-strategy.md): Specification and fixtures for the 21 critical customer journeys.

### 5. DevOps, Deployment & Operations

- [CI/CD Pipeline Strategy](file:///f:/CreatorConnect/docs/deployment/cicd.md): Automated PR checks, staging rehearsal, blue/green production deployment, Trivy scans.
- [Environment & Containerization Strategy](file:///f:/CreatorConnect/docs/deployment/environments.md): Local/Dev/Staging/Prod isolation, multi-stage Dockerfiles, safe `.env.example`.
- [Disaster Recovery & Business Continuity (Legacy Phase 0)](file:///f:/CreatorConnect/docs/deployment/disaster-recovery.md): Legacy baseline DR plan (superseded by AWS DR Plan below).
- [Phase 4.3.1 Dev Push Report](file:///f:/CreatorConnect/docs/release/PHASE_4_3_1_DEV_PUSH_REPORT.md): Verification and remote parity report for `origin/dev` commit `c856d52`.
- [Phase 4.4 Git Push & CI Handoff Report](file:///f:/CreatorConnect/docs/deployment/PHASE_4_4_GIT_PUSH_REPORT.md): Stage 1 push evidence and pre-staging Dockerfile/SDK hardening findings.
- [AWS Architecture (`ap-south-1` Mumbai)](file:///f:/CreatorConnect/docs/deployment/AWS_ARCHITECTURE.md): Target 4-service ECS Fargate, RDS PostgreSQL 16, ElastiCache Redis 7, S3+CloudFront, and ClamAV design.
- [AWS Account & Security Baseline](file:///f:/CreatorConnect/docs/deployment/AWS_ACCOUNT_SECURITY_BASELINE.md): Organizations, SCPs, root hardware MFA, IAM Identity Center, KMS CMKs, Secrets Manager, WAFv2, Budgets.
- [AWS Staging Deployment Plan](file:///f:/CreatorConnect/docs/deployment/AWS_STAGING_DEPLOYMENT_PLAN.md): `ap-south-1` staging topology, test-only keys (`rzp_test_*`), migration/seed, and verification gates.
- [AWS Production Deployment Plan](file:///f:/CreatorConnect/docs/deployment/AWS_PRODUCTION_DEPLOYMENT_PLAN.md): Multi-AZ HA architecture, autoscaling, Blue/Green promotion, and governance/payment holds.
- [AWS Cost Estimation (`ap-south-1`)](file:///f:/CreatorConnect/docs/deployment/AWS_COST_ESTIMATION.md): 3-tier monthly USD & INR (`₹85/$`) cost models covering compute, DB, cache, NAT, CDN, and security controls.
- [AWS VPC & Network Security Design](file:///f:/CreatorConnect/docs/deployment/AWS_NETWORK_SECURITY_DESIGN.md): Non-overlapping VPC CIDRs, least-privilege SG matrix, VPC endpoints, TLS/SSL enforcement.
- [GitHub Actions to AWS OIDC CI/CD Design](file:///f:/CreatorConnect/docs/deployment/AWS_CICD_OIDC_DESIGN.md): Passwordless OIDC federation, environment locks, immutable SHA digests, Terraform Plan/Apply roles.
- [AWS Database Migration & Backup Plan](file:///f:/CreatorConnect/docs/deployment/AWS_DATABASE_MIGRATION_AND_BACKUP_PLAN.md): Checksummed migrations (`0001`–`0015`), Expand-Migrate-Contract, PITR, WORM post-restore erasure checks.
- [AWS Disaster Recovery Plan](file:///f:/CreatorConnect/docs/deployment/AWS_DISASTER_RECOVERY_PLAN.md): Tiered RPO/RTO, AZ/region failover, corrected `direction = 'DEBIT'` ledger checks, ransomware runbook.
- [AWS Go-Live Checklist & Terraform Blueprint](file:///f:/CreatorConnect/docs/deployment/AWS_GO_LIVE_CHECKLIST.md): Gated staging/prod readiness checklist and modular `infrastructure/` Terraform directory layout.
- [Incident Response & Security Runbook](file:///f:/CreatorConnect/docs/operations/incident-response.md): 10-step incident lifecycle, P1-P4 escalation, active attack containment playbooks.
- [Observability & Telemetry Specification](file:///f:/CreatorConnect/docs/operations/observability.md): Pino logging, Sentry error monitoring, OpenTelemetry metrics, alerting thresholds.

### 6. Engineering Roadmap & Phase README System

- [Master 16-Phase Roadmap](file:///f:/CreatorConnect/docs/roadmap/phase-roadmap.md): Milestone objectives, dependencies, deliverables, and DoD for Phases 0 through 15.
- [Phase 00 — Product & Architecture Lock](file:///f:/CreatorConnect/docs/roadmap/PHASE-00-README.md) _(COMPLETED)_
- [Phase 01 — Monorepo & Dev Environment](file:///f:/CreatorConnect/docs/roadmap/PHASE-01-README.md) _(COMPLETED)_
- [Phase 02 — Design System & MFE Foundation](file:///f:/CreatorConnect/docs/roadmap/PHASE-02-README.md) _(COMPLETED)_
- [Phase 03 — Identity & Authentication Foundation](file:///f:/CreatorConnect/docs/roadmap/PHASE-03-README.md) _(COMPLETED)_
- [Phase 04 — Core Business Domains & Discovery](file:///f:/CreatorConnect/docs/roadmap/PHASE-04-README.md) _(COMPLETED)_
- [Phase 05 — Profiles & Portfolio (R2 Uploads)](file:///f:/CreatorConnect/docs/roadmap/PHASE-05-README.md) _(NOT STARTED)_
- [Phase 06 — Discovery, FTS & Matcher](file:///f:/CreatorConnect/docs/roadmap/PHASE-06-README.md) _(NOT STARTED)_
- [Phase 07 — Campaigns & Applications](file:///f:/CreatorConnect/docs/roadmap/PHASE-07-README.md) _(NOT STARTED)_
- [Phase 08 — Projects, Deliverables & Hiring](file:///f:/CreatorConnect/docs/roadmap/PHASE-08-README.md) _(NOT STARTED)_
- [Phase 09 — Messaging (Socket.IO) & Community](file:///f:/CreatorConnect/docs/roadmap/PHASE-09-README.md) _(NOT STARTED)_
- [Phase 10 — Notifications (FCM/Resend) & Worker](file:///f:/CreatorConnect/docs/roadmap/PHASE-10-README.md) _(NOT STARTED)_
- [Phase 11 — Payments (Razorpay Escrow) & Ledger](file:///f:/CreatorConnect/docs/roadmap/PHASE-11-README.md) _(NOT STARTED)_
- [Phase 12 — Reviews, Moderation & Admin](file:///f:/CreatorConnect/docs/roadmap/PHASE-12-README.md) _(NOT STARTED)_
- [Phase 13 — Analytics, Performance (k6) & Security](file:///f:/CreatorConnect/docs/roadmap/PHASE-13-README.md) _(NOT STARTED)_
- [Phase 14 — Full QA, Staging Rehearsal & Launch](file:///f:/CreatorConnect/docs/roadmap/PHASE-14-README.md) _(NOT STARTED)_
- [Phase 15 — Scale & AI Semantic Matching](file:///f:/CreatorConnect/docs/roadmap/PHASE-15-README.md) _(NOT STARTED)_

### 7. Architecture Decision Records (ADRs)

- [ADR-001: Modular Monolith Core with Physically Isolated Specialist Services](file:///f:/CreatorConnect/docs/adr/ADR-001-microservices-boundary.md)
- [ADR-002: Multi-Zone Domain Microfrontends with Shared Monorepo Packages](file:///f:/CreatorConnect/docs/adr/ADR-002-microfrontend-shell-architecture.md)
- [ADR-003: Adoption of Fastify as the Core HTTP Framework](file:///f:/CreatorConnect/docs/adr/ADR-003-fastify-backend-runtime.md)
- [ADR-004: PostgreSQL 16 with Prisma ORM for Persistence](file:///f:/CreatorConnect/docs/adr/ADR-004-postgresql-prisma-orm.md)
- [ADR-005: OpenAPI 3.1 Contract-First Architecture & Automated Client Generation](file:///f:/CreatorConnect/docs/adr/ADR-005-openapi-first-contract-generation.md)
- [ADR-006: Supabase Auth for Managed Identity & Token Lifecycle](file:///f:/CreatorConnect/docs/adr/ADR-006-supabase-auth-identity-provider.md)
- [ADR-007: Backend-Owned Multi-Tier RBAC & Resource Authorization](file:///f:/CreatorConnect/docs/adr/ADR-007-backend-owned-rbac-authorization.md)
- [ADR-008: Redis 7 and BullMQ for Asynchronous Queues & Event Processing](file:///f:/CreatorConnect/docs/adr/ADR-008-redis-bullmq-async-queues.md)
- [ADR-009: Socket.IO with Redis Adapter for Realtime Collaboration](file:///f:/CreatorConnect/docs/adr/ADR-009-socketio-realtime-engine.md)
- [ADR-010: Cloudflare R2 for Object Storage with Presigned Direct Uploads](file:///f:/CreatorConnect/docs/adr/ADR-010-cloudflare-r2-presigned-media.md)
- [ADR-011: Razorpay Integration with Provider Abstraction & Double-Entry Ledger](file:///f:/CreatorConnect/docs/adr/ADR-011-razorpay-idempotent-payments.md)
- [ADR-012: Multi-Channel Notification Engine with Firebase Cloud Messaging & Resend](file:///f:/CreatorConnect/docs/adr/ADR-012-fcm-multi-channel-notifications.md)
- [ADR-013: Automated Testing Framework Standardization: Vitest and Playwright](file:///f:/CreatorConnect/docs/adr/ADR-013-playwright-vitest-testing.md)
- [ADR-014: Continuous Integration & Deployment with GitHub Actions](file:///f:/CreatorConnect/docs/adr/ADR-014-github-actions-cicd-pipeline.md)
- [ADR-015: Unified Observability Stack: Pino, Sentry, and OpenTelemetry](file:///f:/CreatorConnect/docs/adr/ADR-015-pino-sentry-opentelemetry.md)
- [ADR-016: Enforcing Library-First Development & Prohibiting Reinvention](file:///f:/CreatorConnect/docs/adr/ADR-016-library-first-governance.md)
- [ADR-017: Engineering Standards: Enforcing SOLID, DRY, and Clean Architecture](file:///f:/CreatorConnect/docs/adr/ADR-017-solid-and-reusability-standards.md)
- [ADR-018: Search Architecture: PostgreSQL Full-Text Search and Trigram Matching](file:///f:/CreatorConnect/docs/adr/ADR-018-postgresql-fts-search-strategy.md)
- [ADR-019: Explainable Rule-Based Candidate Matching & Recommendation Architecture](file:///f:/CreatorConnect/docs/adr/ADR-019-explainable-rule-based-matching.md)

### 8. Admin Console Security & Staging Readiness (Phase 4.3)

- [Phase 4.3 Implementation Report](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_IMPLEMENTATION_REPORT.md)
- [Phase 4.3 Security Review](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_SECURITY_REVIEW.md)
- [Phase 4.3 Authorization Matrix](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_AUTHORIZATION_MATRIX.md)
- [Phase 4.3 CSP Nonce Review](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_CSP_NONCE_REVIEW.md)
- [Phase 4.3 Database Query Review](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_DATABASE_QUERY_REVIEW.md)
- [Phase 4.3 Test Evidence](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_TEST_EVIDENCE.md)
- [Phase 4.3 Cross-Browser Report](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_CROSS_BROWSER_REPORT.md)
- [Phase 4.3 Performance Report](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_PERFORMANCE_REPORT.md)
- [Phase 4.3 Dependency Review](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_DEPENDENCY_REVIEW.md)
- [Phase 4.3 Staging Readiness Checklist](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_STAGING_READINESS_CHECKLIST.md)
- [Phase 4.3 Known Limitations](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_KNOWN_LIMITATIONS.md)
- [ADR-020: Microservice Extraction Strategy & Trigger Criteria](file:///f:/CreatorConnect/docs/adr/ADR-020-microservice-extraction-triggers.md)

### 9. Release Candidate Stabilization & Independent Verification (Phase 4.3.1)

- [Phase 4.3.1 Stabilization Report](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_STABILIZATION_REPORT.md)
- [Phase 4.3.1 Realtime Failure Analysis](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_REALTIME_FAILURE_ANALYSIS.md)
- [Phase 4.3.1 Mobile Responsiveness Report](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_MOBILE_RESPONSIVENESS_REPORT.md)
- [Phase 4.3.1 CLS Remediation Report](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_CLS_REMEDIATION_REPORT.md)
- [Phase 4.3.1 Privacy Governance Gate Review](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_PRIVACY_GOVERNANCE_GATE_REVIEW.md)
- [Phase 4.3.1 Financial Data Integrity Review](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_FINANCIAL_DATA_INTEGRITY_REVIEW.md)
- [Phase 4.3.1 Regression Test Evidence](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_REGRESSION_TEST_EVIDENCE.md)
- [Phase 4.3.1 Known Limitations](file:///f:/CreatorConnect/docs/frontend/PHASE_4_3_1_KNOWN_LIMITATIONS.md)
- [ADR-021: Adoption of Amazon S3 (`ap-south-1`) with Provider-Agnostic Storage Abstraction](file:///f:/CreatorConnect/docs/adr/ADR-021-aws-s3-media-storage-adoption.md)

### 10. AWS S3 Profile & Portfolio Media Architecture (`docs/media/`)

- [AWS S3 Media Architecture](file:///f:/CreatorConnect/docs/media/AWS_S3_MEDIA_ARCHITECTURE.md): End-to-end Quarantine-Scan-Reencode-Publish design for `ap-south-1`, coexistence with R2, and non-migration guarantees.
- [Supabase Auth to S3 Identity Mapping](file:///f:/CreatorConnect/docs/media/SUPABASE_S3_IDENTITY_MAPPING.md): `sub` -> PostgreSQL UUIDv7 resolution, PII-free key hierarchy, and zero-trust ownership rules.
- [S3 Bucket Security Configuration](file:///f:/CreatorConnect/docs/media/S3_BUCKET_SECURITY_CONFIGURATION.md): Public Access Block, KMS SSE, CORS allowlist, bucket policies, and quarantine lifecycle rules.
- [S3 IAM Task Role Policy](file:///f:/CreatorConnect/docs/media/S3_IAM_TASK_ROLE_POLICY.md): Least-privilege ECS Fargate API vs Worker IAM policies using SDK default credential chain.
- [Media Upload API Contract](file:///f:/CreatorConnect/docs/media/MEDIA_UPLOAD_API_CONTRACT.md): Authoritative TypeBox/REST contract for `/uploads/initiate`, `/uploads/:uploadId/complete`, `GET /:mediaId`, `DELETE /:mediaId`, and avatar binding.
- [Profile Picture Upload Flow](file:///f:/CreatorConnect/docs/media/PROFILE_PICTURE_UPLOAD_FLOW.md): Avatar lifecycle, EXIF/GPS stripping, `FOR UPDATE` CAS concurrency protection, and atomic replacement cleanup.
- [Portfolio Media Upload Flow](file:///f:/CreatorConnect/docs/media/PORTFOLIO_MEDIA_UPLOAD_FLOW.md): Multi-image portfolio draft/publish flow, reordering, attachment locks, and safe detachment.
- [Media Migration and Rollback Plan](file:///f:/CreatorConnect/docs/media/MEDIA_MIGRATION_AND_ROLLBACK.md): Migration `0016` Expand-Migrate-Contract, `STORAGE_PROVIDER` rollback toggles, and R2 preservation guarantees.
- [Media Security & E2E Verification Report](file:///f:/CreatorConnect/docs/media/MEDIA_SECURITY_TEST_REPORT.md): Post-edit Vitest, cross-browser Playwright, Turbo build/typecheck/lint evidence, and environment honesty boundaries.
