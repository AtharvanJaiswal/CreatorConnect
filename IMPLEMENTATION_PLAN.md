# Comprehensive Implementation & Testing Plan: Chat Requests, Referrals (INR), and Full Feature Parity

## Objective

Implement complete backend and frontend UI/UX feature parity for **Chat Requests (Messaging & Introduction Notes)** and **Referrals & Rewards (Module M, Denominated in INR ₹)** in CreatorConnect, following the authoritative specifications in `BACKEND.md` and the screen/dialog catalogues.

---

## Part 1: Backend Architecture & Implementation Steps

### 1. Chat Request Feature (Messaging / Introduction Notes - DLG-56)

- **Database Schema (`prisma/schema.prisma`)**:
  - Add `ConversationRequest` (or extend `Conversation` with status `PENDING_APPROVAL`, `ACCEPTED`, `DECLINED`).
  - Fields: `id`, `senderId`, `receiverId`, `initialMessage`, `status` (Enum: `PENDING`, `ACCEPTED`, `DECLINED`), `createdAt`, `updatedAt`.
- **Backend Modules (`apps/api/src/modules/messaging/`)**:
  - `POST /api/v1/conversations/requests`: Send a chat introduction note (rate-limited to 15 per day per user per DLG-56/SOW).
  - `POST /api/v1/conversations/requests/:requestId/accept`: Accept chat request -> creates active conversation & room.
  - `POST /api/v1/conversations/requests/:requestId/decline`: Decline chat request.
  - `GET /api/v1/conversations/requests`: List pending requests for current user.
- **Outbox & Notifications**:
  - Emit `conversation.request.created.v1` outbox event.
  - Trigger push/in-app notification to receiver.

### 2. Referrals & Rewards Module M (INR ₹2,500 Incentive Engine)

- **Database Schema (`prisma/schema.prisma`)**:
  - Add `ReferralCode`: `id`, `userId`, `code`, `createdAt`.
  - Add `Referral`: `id`, `referrerId`, `referredId`, `status` (`PENDING`, `QUALIFIED`, `REWARDED`, `FLAGGED`), `rewardAmountInPaise` (default `250000` = ₹2,500), `milestoneId`, `createdAt`.
  - Add `AffiliateLedger`: Double-entry balanced ledger entries for referral earnings.
  - Add `PayoutRequest`: Razorpay UPI / Bank payout requests (`id`, `userId`, `amountInPaise`, `upiHandle`, `status`).
- **Backend Modules (`apps/api/src/modules/referrals/`)**:
  - `GET /api/v1/referrals/me`: Fetch user's referral code, link, QR code data, total invited, qualified count, and total earnings in INR.
  - `GET /api/v1/referrals/history`: List invited creators and milestone status.
  - `POST /api/v1/referrals/withdraw`: Request UPI payout via Razorpay Payouts API (min ₹1,000 threshold).
  - Escrow Release Hook: When `project.status === 'COMPLETED'` and milestone is released, check if referee was referred and automatically trigger `ReferralService.rewardReferrer(refereeId)`.
  - Anti-Fraud Check (Admin R18): Verify IP heuristics, self-referral blocks (`referrerId != referredId`).

---

## Part 2: Frontend & UI Specification Alignment

- **Flutter App / Web UI integration**:
  - Implement `Module M` screens (`M01` Referral Home, `M02` History, `M03` Tiers, `M04` Ledger, `M05` Contacts Sync, `M06` Leaderboard, `M07` UPI Payouts, `M08` Fraud/Security, `M09` Guidelines, `M10` Analytics).
  - Implement Dialogs (`DLG-87` Share Sheet, `DLG-87A` QR Code, `DLG-87B` UPI Payout Confirmation, `DLG-87C` Reward Credited Popup).
  - Ensure currency is strictly formatted in Indian Rupees (₹).

---

## Part 3: Rigorous Testing Suite

- **Unit & Integration Tests (`apps/api/src/modules/.../*.spec.ts`)**:
  - `chat-requests.spec.ts`: Test rate limiting (15/day), request creation, acceptance, and rejection.
  - `referrals.spec.ts`: Test referral code generation, escrow milestone trigger for ₹2,500 reward, double-entry ledger balance verification ($\sum \text{debits} \equiv \sum \text{credits}$), and UPI withdrawal idempotency.
- **Operational Readiness**:
  - Run database migration and test execution.
