# PROMPT: Full Implementation of CreatorConnect Chat & Messaging Feature (Module I + DLG-56, DLG-59, DLG-65)

You are an expert full-stack engineer and UI/UX designer working on **CreatorConnect**, an enterprise-grade multi-sided creator economy platform powered by Node.js 20 LTS, Fastify v4, TypeScript, Prisma ORM, PostgreSQL, Redis, Socket.IO v4, and Flutter (mobile/web).

Your task is to implement the **complete End-to-End Chat & Messaging Feature**, covering all screens (`I01` through `I07`), introduction request workflows (`DLG-56`), messaging dialogs (`DLG-59`, `DLG-65`), database persistence, backend REST/WebSocket controllers, rate-limiting, and client UI components.

---

## 1. Architectural & Domain Rules (Mandatory)

1. **Single Authoritative Backend**: All business logic (message sequencing, introduction request acceptance, conversation state transitions, read receipts, and spam rate limiting) MUST live in the Fastify backend (`apps/api` and `apps/realtime`). Client applications consume APIs and WebSockets and MUST NOT enforce business rules locally.
2. **Security & Authorization**:
   - Every WebSocket connection and REST endpoint must validate Supabase JWT tokens (`RS256`/`ES256`).
   - Conversations require participation checks via `ConversationAuthorizationService` to prevent IDOR vulnerabilities.
3. **Monotonic Sequencing & Idempotency**:
   - Messages must use atomically incremented conversation sequence numbers.
   - Client message payloads must accept `client_message_id` with unique database constraints to prevent duplicate delivery on network retries.
4. **Spam Prevention (DLG-56)**:
   - Direct message introduction notes are rate-limited to **15 requests per user per day**.
   - Sending an introduction note places the conversation in `PENDING_APPROVAL` status until the recipient explicitly accepts.

---

## 2. Screen & Dialog Scope to Implement

### Screens (`I01` – `I07`):

- **`I01` Inbox Home**: Tabbed view separating active chats (`I02` Conversations) and pending requests (`I03` Requests).
- **`I02` Conversations List**: Active chat threads with last message preview, unread badges, and online presence.
- **`I03` Requests Inbox**: Pending introduction notes from users who are not yet connected, with [Accept] and [Decline] buttons.
- **`I04` Active Chat Room**: Full message history, real-time WebSocket streaming, typing indicators, image/file attachments, voice notes, and milestone escrow status bar.
- **`I05` Conversation Details / Participants**: Participant profile preview, mutual projects, shared escrow contracts, and block/report triggers.
- **`I06` Media & Attachments Gallery**: Grid view of all shared deliverables, images, and PDF contracts in the chat.
- **`I07` Report Conversation**: Trust & Safety escalation flow routing to admin moderation queue.

### Dialogs & Sheets (`DLG-56`, `DLG-59`, `DLG-65`):

- **`DLG-56` Send Message / Introduction Note Sheet**: Appears when messaging someone new. Requires a mandatory introductory note (max 500 chars) and checks daily rate limits (15/day).
- **`DLG-59` Accept Connection Request Dialog**: Confirms accepting an introduction request, which opens the active chat room (`I04`).
- **`DLG-65` Project Agreement Prompt**: Embedded widget in chat allowing brands to initiate a milestone contract directly from the conversation.

---

## 3. Step-by-Step Implementation Instructions

### Step 1: Database Schema & Prisma Migration (`packages/database/prisma/schema.prisma`)

Ensure models exist or add them:

- `Conversation`: `id`, `status` (`PENDING_APPROVAL`, `ACTIVE`, `BLOCKED`, `ARCHIVED`), `createdAt`, `updatedAt`.
- `ConversationParticipant`: `conversationId`, `userId`, `role`, `lastReadAt`.
- `Message`: `id`, `conversationId`, `senderId`, `body`, `clientMessageId` (unique), `sequenceNumber`, `createdAt`.
- `ConversationRequest`: `id`, `senderId`, `receiverId`, `initialMessage`, `status` (`PENDING`, `ACCEPTED`, `DECLINED`), `createdAt`.

### Step 2: Backend REST API (`apps/api/src/modules/messaging/`)

Implement the following Fastify routes:

1. `POST /api/v1/conversations/requests` (Sends intro note, checks 15/day Redis rate limit, emits outbox event).
2. `POST /api/v1/conversations/requests/:requestId/accept` (Converts request to active conversation, creates participants).
3. `POST /api/v1/conversations/requests/:requestId/decline` (Marks request declined).
4. `GET /api/v1/conversations` (Lists active conversations and pending requests).
5. `GET /api/v1/conversations/:id/messages` (Paginated message history).
6. `POST /api/v1/conversations/:id/messages` (Sends message, validates idempotency key, publishes to Redis pub/sub).

### Step 3: Realtime WebSocket Gateway (`apps/realtime/`)

- Authenticate incoming WebSocket handshake via JWT.
- Handle socket events: `join_conversation`, `leave_conversation`, `send_message`, `typing_start`, `typing_stop`.
- Broadcast events across clustered instances using `@socket.io/redis-adapter`.

### Step 4: Unit & Integration Tests (`apps/api/src/modules/messaging/*.spec.ts`)

Write comprehensive test suites verifying:

- Daily rate limiting (15 requests/day enforcement).
- Conversation request acceptance lifecycle.
- Idempotent message delivery with `client_message_id`.
- Unauthorized IDOR prevention via `ConversationAuthorizationService`.

Execute tests with `pnpm test:unit` and verify all checks pass successfully.
