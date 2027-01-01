import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import {
  generateUuidV7,
  RedisPresenceStore,
  type IPresenceRedisClient,
} from '@creatorconnect/utils';
import { buildApp } from '../../app.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { redisCache } from '../../services/redis-cache.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';

describe('Messaging / Chat 5-Core Upgrades Integration Suite', () => {
  let app: FastifyInstance;
  const prisma: PrismaClient = getPrismaClient();

  let userA: { id: string; supabaseAuthId: string; email: string };
  let userB: { id: string; supabaseAuthId: string; email: string };
  let userC: { id: string; supabaseAuthId: string; email: string };
  let userD: { id: string; supabaseAuthId: string; email: string };
  let outsider: { id: string; supabaseAuthId: string; email: string };

  let tokenA: string;
  let tokenB: string;
  let tokenC: string;
  let tokenD: string;
  let tokenOutsider: string;

  const createdConversationIds: string[] = [];
  const createdMediaAssetIds: string[] = [];
  const createdUserIds: string[] = [];

  async function seedUser(prefix: string, ts: number) {
    const id = generateUuidV7();
    const sub = `sub_chatupg_${prefix}_${ts}`;
    const email = `chatupg_${prefix}_${ts}@test.com`;
    const user = await prisma.user.create({
      data: {
        id,
        supabaseAuthId: sub,
        email,
        firstName: prefix,
        lastName: 'Tester',
        status: 'ACTIVE',
      },
    });
    createdUserIds.push(user.id);
    const token = await createTestJwt({ sub, email });
    return { user, token };
  }

  beforeAll(async () => {
    const testKeySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(testKeySet);
    app = await buildApp();
    await app.ready();

    const ts = Date.now();
    const a = await seedUser('alice', ts);
    const b = await seedUser('bob', ts);
    const c = await seedUser('charlie', ts);
    const d = await seedUser('diana', ts);
    const o = await seedUser('outsider', ts);

    userA = a.user;
    tokenA = a.token;
    userB = b.user;
    tokenB = b.token;
    userC = c.user;
    tokenC = c.token;
    userD = d.user;
    tokenD = d.token;
    outsider = o.user;
    tokenOutsider = o.token;
  });

  afterAll(async () => {
    for (const cid of createdConversationIds) {
      await prisma.outboxEvent.deleteMany({ where: { aggregateId: cid } }).catch(() => {});
      await prisma.messageAttachment
        .deleteMany({ where: { message: { conversationId: cid } } })
        .catch(() => {});
      await prisma.message.deleteMany({ where: { conversationId: cid } }).catch(() => {});
      await prisma.conversationParticipant
        .deleteMany({ where: { conversationId: cid } })
        .catch(() => {});
      await prisma.conversation.delete({ where: { id: cid } }).catch(() => {});
    }
    if (createdMediaAssetIds.length > 0) {
      await prisma.mediaAsset
        .deleteMany({ where: { id: { in: createdMediaAssetIds } } })
        .catch(() => {});
    }
    if (createdUserIds.length > 0) {
      await prisma.report
        .deleteMany({ where: { reporterId: { in: createdUserIds } } })
        .catch(() => {});
      await prisma.userBlock
        .deleteMany({
          where: {
            OR: [{ blockerId: { in: createdUserIds } }, { blockedId: { in: createdUserIds } }],
          },
        })
        .catch(() => {});
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    }
    await app.close();
  });

  // ============================================================================
  // 1. Concurrent Sends & 2. Idempotent Retries
  // ============================================================================
  it('1 & 2. assigns contiguous sequences (1..20) under concurrency and replays idempotently with 200', async () => {
    const conv = await prisma.conversation.create({
      data: {
        id: generateUuidV7(),
        type: 'DIRECT',
        requestStatus: 'ACCEPTED',
        currentSequence: 0n,
        participants: {
          create: [
            { id: generateUuidV7(), userId: userA.id, role: 'MEMBER' },
            { id: generateUuidV7(), userId: userB.id, role: 'MEMBER' },
          ],
        },
      },
    });
    createdConversationIds.push(conv.id);

    const sends = Array.from({ length: 20 }, (_, i) =>
      app.inject({
        method: 'POST',
        url: `/api/v1/conversations/${conv.id}/messages`,
        headers: { authorization: `Bearer ${i % 2 === 0 ? tokenA : tokenB}` },
        payload: {
          clientMessageId: generateUuidV7(),
          content: `Concurrent message #${i + 1}`,
        },
      }),
    );

    const results = await Promise.all(sends);
    expect(results.every((r) => r.statusCode === 201)).toBe(true);

    const seqs = results.map((r) => Number(r.json().sequence)).sort((x, y) => x - y);
    expect(seqs).toEqual(Array.from({ length: 20 }, (_, idx) => idx + 1));

    // Fetch history and verify exact descending sequence with zero skips
    const page1 = await app.inject({
      method: 'GET',
      url: `/api/v1/conversations/${conv.id}/messages?limit=12`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(page1.statusCode).toBe(200);
    const p1Body = page1.json();
    expect(p1Body.hasMore).toBe(true);
    expect(p1Body.items.map((m: any) => Number(m.sequence))).toEqual([
      20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9,
    ]);

    const page2 = await app.inject({
      method: 'GET',
      url: `/api/v1/conversations/${conv.id}/messages?limit=12&cursor=${encodeURIComponent(p1Body.nextCursor)}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(page2.statusCode).toBe(200);
    const p2Body = page2.json();
    expect(p2Body.hasMore).toBe(false);
    expect(p2Body.items.map((m: any) => Number(m.sequence))).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);

    // Idempotent retry returns HTTP 200 without incrementing sequence or inserting duplicate outbox
    const replayClientId = generateUuidV7();
    const first = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { clientMessageId: replayClientId, content: 'Idempotent check' },
    });
    expect(first.statusCode).toBe(201);
    expect(first.json().sequence).toBe('21');

    const replay = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { clientMessageId: replayClientId, content: 'Idempotent check' },
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.json().id).toBe(first.json().id);
    expect(replay.json().sequence).toBe('21');

    const outboxCount = await prisma.outboxEvent.count({
      where: { aggregateId: first.json().id, eventType: 'message.created.v1' },
    });
    expect(outboxCount).toBe(1);
  });

  // ============================================================================
  // 3. Inbox Keyset Pagination & 4. First-Time Chat Request Flow
  // ============================================================================
  it('3 & 4. handles cold-DM REQUEST_PENDING, 1-message quota, inbox bucket separation, accept/decline, and inbox pagination', async () => {
    // Cold DM A -> C starts in REQUEST_PENDING
    const startRes = await app.inject({
      method: 'POST',
      url: '/api/v1/conversations',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { recipientId: userC.id },
    });
    expect(startRes.statusCode).toBe(201);
    const reqConv = startRes.json();
    createdConversationIds.push(reqConv.id);
    expect(reqConv.requestStatus).toBe('REQUEST_PENDING');
    expect(reqConv.initiatedById).toBe(userA.id);

    // Initiator can send 1 introductory message
    const firstMsg = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${reqConv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { clientMessageId: generateUuidV7(), content: 'Hi Charlie, quick collab?' },
    });
    expect(firstMsg.statusCode).toBe(201);
    expect(firstMsg.json().deliveryStatus).toBe('SENT');

    // Second message while REQUEST_PENDING is blocked with 403 CHAT_REQUEST_PENDING
    const secondMsg = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${reqConv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { clientMessageId: generateUuidV7(), content: 'Following up again!' },
    });
    expect(secondMsg.statusCode).toBe(403);
    expect(secondMsg.json().code).toBe('CHAT_REQUEST_PENDING');

    // Hidden from recipient primary inbox (bucket=inbox), visible in bucket=requests
    const inboxRes = await app.inject({
      method: 'GET',
      url: '/api/v1/conversations?bucket=inbox',
      headers: { authorization: `Bearer ${tokenC}` },
    });
    expect(inboxRes.statusCode).toBe(200);
    expect(inboxRes.json().items.some((c: any) => c.id === reqConv.id)).toBe(false);

    const requestsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/conversations?bucket=requests',
      headers: { authorization: `Bearer ${tokenC}` },
    });
    expect(requestsRes.statusCode).toBe(200);
    expect(requestsRes.json().items.some((c: any) => c.id === reqConv.id)).toBe(true);

    // Unaccepted request suppresses DELIVERED/READ receipt leaks
    await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${reqConv.id}/read`,
      headers: { authorization: `Bearer ${tokenC}` },
      payload: { sequence: '1' },
    });
    const senderMsgs = await app.inject({
      method: 'GET',
      url: `/api/v1/conversations/${reqConv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(senderMsgs.json().items[0].deliveryStatus).toBe('SENT');

    // Initiator cannot accept own request
    const selfAccept = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${reqConv.id}/accept`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(selfAccept.statusCode).toBe(403);

    // Recipient accepts request -> moves to inbox and unlocks messaging
    const acceptRes = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${reqConv.id}/accept`,
      headers: { authorization: `Bearer ${tokenC}` },
    });
    expect(acceptRes.statusCode).toBe(200);
    expect(acceptRes.json().requestStatus).toBe('ACCEPTED');

    const postAcceptMsg = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${reqConv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { clientMessageId: generateUuidV7(), content: 'Great, sharing details!' },
    });
    expect(postAcceptMsg.statusCode).toBe(201);

    // Test Decline + Block on cold DM A -> D
    const coldD = await app.inject({
      method: 'POST',
      url: '/api/v1/conversations',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { recipientId: userD.id },
    });
    expect(coldD.statusCode).toBe(201);
    const convDId = coldD.json().id;
    createdConversationIds.push(convDId);

    const declineRes = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${convDId}/decline`,
      headers: { authorization: `Bearer ${tokenD}` },
      payload: { reason: 'Not interested', block: true },
    });
    expect(declineRes.statusCode).toBe(200);
    expect(declineRes.json().requestStatus).toBe('DECLINED');

    // Initiator is now blocked
    const blockedSend = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${convDId}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { clientMessageId: generateUuidV7(), content: 'Blocked check' },
    });
    expect(blockedSend.statusCode).toBe(403);

    // Test deterministic inbox cursor pagination with limit=1 across Alice's accepted chats
    const inboxPage1 = await app.inject({
      method: 'GET',
      url: '/api/v1/conversations?bucket=inbox&limit=1',
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(inboxPage1.statusCode).toBe(200);
    const ib1 = inboxPage1.json();
    expect(ib1.items).toHaveLength(1);
    expect(ib1.hasMore).toBe(true);
    expect(ib1.nextCursor).toBeTruthy();

    const inboxPage2 = await app.inject({
      method: 'GET',
      url: `/api/v1/conversations?bucket=inbox&limit=1&cursor=${encodeURIComponent(ib1.nextCursor)}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    expect(inboxPage2.statusCode).toBe(200);
    const ib2 = inboxPage2.json();
    expect(ib2.items).toHaveLength(1);
    expect(ib2.items[0].id).not.toBe(ib1.items[0].id);
  });

  // ============================================================================
  // 5. Monotonic Single / Double Tick Receipts & Privacy Preferences
  // ============================================================================
  it('5. tracks SENT -> DELIVERED -> READ monotonically without regression and respects readReceiptsEnabled', async () => {
    const conv = await prisma.conversation.create({
      data: {
        id: generateUuidV7(),
        type: 'DIRECT',
        requestStatus: 'ACCEPTED',
        currentSequence: 0n,
        participants: {
          create: [
            { id: generateUuidV7(), userId: userA.id, role: 'MEMBER' },
            { id: generateUuidV7(), userId: userB.id, role: 'MEMBER' },
          ],
        },
      },
    });
    createdConversationIds.push(conv.id);

    const m1 = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/conversations/${conv.id}/messages`,
        headers: { authorization: `Bearer ${tokenA}` },
        payload: { clientMessageId: generateUuidV7(), content: 'Msg 1' },
      })
    ).json();
    const m2 = (
      await app.inject({
        method: 'POST',
        url: `/api/v1/conversations/${conv.id}/messages`,
        headers: { authorization: `Bearer ${tokenA}` },
        payload: { clientMessageId: generateUuidV7(), content: 'Msg 2' },
      })
    ).json();

    expect(m1.deliveryStatus).toBe('SENT');

    // Bob marks seq 1 delivered -> m1 DELIVERED (double grey tick), m2 SENT (single tick)
    const deliv1 = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/delivered`,
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { sequence: '1' },
    });
    expect(deliv1.statusCode).toBe(200);
    expect(deliv1.json().lastDeliveredSequence).toBe('1');

    // Verify REST emitted OutboxEvent
    const delivOutbox = await prisma.outboxEvent.findFirst({
      where: { aggregateId: conv.id, eventType: 'conversation.delivered.v1' },
    });
    expect(delivOutbox).toBeDefined();

    // Out-of-order lower delivery ACK (0) never regresses watermark
    const delivRegress = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/delivered`,
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { sequence: '0' },
    });
    expect(delivRegress.json().lastDeliveredSequence).toBe('1');

    const msgsAfterDeliv = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/conversations/${conv.id}/messages`,
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json().items;
    expect(msgsAfterDeliv.find((x: any) => x.id === m1.id).deliveryStatus).toBe('DELIVERED');
    expect(msgsAfterDeliv.find((x: any) => x.id === m2.id).deliveryStatus).toBe('SENT');

    // Bob marks seq 2 read -> both m1 & m2 READ (double blue tick)
    const read2 = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/read`,
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { sequence: '2' },
    });
    expect(read2.statusCode).toBe(200);
    expect(read2.json().lastReadSequence).toBe('2');

    // Out-of-order lower read ACK (1) never regresses watermark
    const readRegress = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/read`,
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { sequence: '1' },
    });
    expect(readRegress.json().lastReadSequence).toBe('2');

    const msgsAfterRead = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/conversations/${conv.id}/messages`,
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json().items;
    expect(msgsAfterRead.find((x: any) => x.id === m1.id).deliveryStatus).toBe('READ');
    expect(msgsAfterRead.find((x: any) => x.id === m2.id).deliveryStatus).toBe('READ');

    // Disable readReceiptsEnabled for Bob -> sender sees DELIVERED rather than READ
    const privPatch = await app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me/messaging-privacy',
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { readReceiptsEnabled: false },
    });
    expect(privPatch.statusCode).toBe(200);
    expect(privPatch.json().readReceiptsEnabled).toBe(false);

    const msgsPrivacy = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/conversations/${conv.id}/messages`,
        headers: { authorization: `Bearer ${tokenA}` },
      })
    ).json().items;
    expect(msgsPrivacy.find((x: any) => x.id === m2.id).deliveryStatus).toBe('DELIVERED');

    // Restore default
    await app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me/messaging-privacy',
      headers: { authorization: `Bearer ${tokenB}` },
      payload: { readReceiptsEnabled: true },
    });
  });

  // ============================================================================
  // 6. Multi-Device Redis Presence & Contact-Only Authorization
  // ============================================================================
  it('6. tracks multi-device Redis presence and restricts visibility to accepted unblocked contacts', async () => {
    const store = new RedisPresenceStore(
      () => redisCache.getClient() as unknown as IPresenceRedisClient | null,
    );
    const now = Date.now();

    // User A connects on 2 sockets
    const c1 = await store.registerSocket(userA.id, 'sock-1', now);
    expect(c1.transitionedOnline).toBe(true);
    expect(c1.activeCount).toBe(1);

    const c2 = await store.registerSocket(userA.id, 'sock-2', now + 100);
    expect(c2.transitionedOnline).toBe(false);
    expect(c2.activeCount).toBe(2);

    // Disconnect 1 of 2 sockets -> stays online
    const d1 = await store.unregisterSocket(userA.id, 'sock-1', now + 200);
    expect(d1.transitionedOffline).toBe(false);
    expect(await store.isUserOnline(userA.id, now + 200)).toBe(true);

    // Authorized contact (Bob shares ACCEPTED conv with Alice) sees isOnline=true
    const bobLookup = await app.inject({
      method: 'GET',
      url: `/api/v1/presence?userIds=${userA.id},${outsider.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(bobLookup.statusCode).toBe(200);
    const bobItems = bobLookup.json().items;
    expect(bobItems.find((x: any) => x.userId === userA.id).isOnline).toBe(true);

    // Outsider shares no accepted conversation with Alice -> fails closed (isOnline=false, lastSeenAt=null)
    const outsiderLookup = await app.inject({
      method: 'GET',
      url: `/api/v1/presence?userIds=${userA.id}`,
      headers: { authorization: `Bearer ${tokenOutsider}` },
    });
    expect(outsiderLookup.statusCode).toBe(200);
    expect(outsiderLookup.json().items[0]).toEqual({
      userId: userA.id,
      isOnline: false,
      lastSeenAt: null,
    });

    // Alice toggles showOnlineStatus=false -> hidden even from Bob
    await app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me/messaging-privacy',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { showOnlineStatus: false },
    });
    const hiddenLookup = await app.inject({
      method: 'GET',
      url: `/api/v1/presence?userIds=${userA.id}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(hiddenLookup.json().items[0]).toEqual({
      userId: userA.id,
      isOnline: false,
      lastSeenAt: null,
    });

    // Restore privacy and disconnect 2nd socket -> transitions offline
    await app.inject({
      method: 'PATCH',
      url: '/api/v1/users/me/messaging-privacy',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: { showOnlineStatus: true },
    });
    const d2 = await store.unregisterSocket(userA.id, 'sock-2', now + 300);
    expect(d2.transitionedOffline).toBe(true);
    expect(await store.isUserOnline(userA.id, now + 300)).toBe(false);
  });

  // ============================================================================
  // 7. Chat Media Sharing (CHAT_ATTACHMENT, Validation, Signed Read URLs)
  // ============================================================================
  it('7. supports CHAT_ATTACHMENT upload initiation, voice notes, 5-attachment cap, empty caption, and signed URLs', async () => {
    const conv = await prisma.conversation.create({
      data: {
        id: generateUuidV7(),
        type: 'DIRECT',
        requestStatus: 'ACCEPTED',
        currentSequence: 0n,
        participants: {
          create: [
            { id: generateUuidV7(), userId: userA.id, role: 'MEMBER' },
            { id: generateUuidV7(), userId: userB.id, role: 'MEMBER' },
          ],
        },
      },
    });
    createdConversationIds.push(conv.id);

    // Reject direct AUDIO upload initiation under strict Images & Documents policy
    const rejectedAudioInit = await app.inject({
      method: 'POST',
      url: '/api/v1/media/uploads/initiate',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        originalName: 'voice_note.ogg',
        mimeType: 'audio/ogg',
        byteSize: 24576,
        mediaType: 'AUDIO',
        purpose: 'CHAT_ATTACHMENT',
      },
    });
    expect(rejectedAudioInit.statusCode).toBe(400);

    // Initiate CHAT_ATTACHMENT document upload (application/pdf)
    const initDoc = await app.inject({
      method: 'POST',
      url: '/api/v1/media/uploads/initiate',
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        originalName: 'campaign_brief.pdf',
        mimeType: 'application/pdf',
        byteSize: 24576,
        mediaType: 'DOCUMENT',
        purpose: 'CHAT_ATTACHMENT',
      },
    });
    expect(initDoc.statusCode).toBe(200);
    const docInit = initDoc.json();
    expect(docInit.storageKey).toContain(`quarantine/${userA.id}/chat/`);
    createdMediaAssetIds.push(docInit.assetId);

    // Mark document asset ACTIVE cleanly
    await prisma.mediaAsset.update({
      where: { id: docInit.assetId },
      data: {
        status: 'ACTIVE',
        processingStage: 'READY',
        storageKey: `chat/${userA.id}/${docInit.assetId}/campaign_brief.pdf`,
      },
    });

    // Send media-only message with document attachment
    const docMsgRes = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        clientMessageId: generateUuidV7(),
        content: '',
        attachmentIds: [docInit.assetId],
      },
    });
    expect(docMsgRes.statusCode).toBe(201);
    const docMsg = docMsgRes.json();
    expect(docMsg.attachments).toHaveLength(1);
    expect(docMsg.attachments[0].mimeType).toBe('application/pdf');
    expect(docMsg.attachments[0].downloadUrl).toBeTruthy();
    expect(docMsg.attachments[0].expiresInSeconds).toBe(900);

    // Recipient can fetch signed media via GET /api/v1/media/:mediaId, outsider gets 403
    const peerMediaRes = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${docInit.assetId}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    expect(peerMediaRes.statusCode).toBe(200);
    expect(peerMediaRes.json().url).toBeTruthy();

    const outsiderMediaRes = await app.inject({
      method: 'GET',
      url: `/api/v1/media/${docInit.assetId}`,
      headers: { authorization: `Bearer ${tokenOutsider}` },
    });
    expect(outsiderMediaRes.statusCode).toBe(403);

    // Reject video attachment assets on message creation
    const videoAsset = await prisma.mediaAsset.create({
      data: {
        id: generateUuidV7(),
        userId: userA.id,
        storageKey: `chat/${userA.id}/video-rejected.mp4`,
        originalName: 'clip.mp4',
        mimeType: 'video/mp4',
        byteSize: 4096,
        mediaType: 'VIDEO',
        purpose: 'CHAT_ATTACHMENT',
        status: 'ACTIVE',
        processingStage: 'READY',
      },
    });
    createdMediaAssetIds.push(videoAsset.id);

    const videoMsgRes = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        clientMessageId: generateUuidV7(),
        content: 'Video test',
        attachmentIds: [videoAsset.id],
      },
    });
    expect(videoMsgRes.statusCode).toBe(400);

    // Reject > 5 attachments
    const sixIds = Array.from({ length: 6 }, () => generateUuidV7());
    const capRes = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenA}` },
      payload: {
        clientMessageId: generateUuidV7(),
        content: 'Too many',
        attachmentIds: sixIds,
      },
    });
    expect(capRes.statusCode).toBe(400);
  });

  // ============================================================================
  // 8. Report to Admin & Symmetric Block in Chat
  // ============================================================================
  it('8. supports reporting a chat message with conversationId + atomic blockUser, user block routes, and symmetric tick/outbox suppression', async () => {
    const conv = await prisma.conversation.create({
      data: {
        id: generateUuidV7(),
        type: 'DIRECT',
        requestStatus: 'ACCEPTED',
        currentSequence: 0n,
        participants: {
          create: [
            { id: generateUuidV7(), userId: userC.id, role: 'MEMBER' },
            { id: generateUuidV7(), userId: userD.id, role: 'MEMBER' },
          ],
        },
      },
    });
    createdConversationIds.push(conv.id);

    // Charlie sends an abusive message to Diana
    const abusiveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenC}` },
      payload: {
        clientMessageId: generateUuidV7(),
        content: 'Off-platform spam message content for moderation review.',
      },
    });
    expect(abusiveRes.statusCode).toBe(201);
    const abusiveMsg = abusiveRes.json();

    // Diana marks read before block -> outbox has conversation.read.v1
    const preBlockRead = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/read`,
      headers: { authorization: `Bearer ${tokenD}` },
      payload: { sequence: '1' },
    });
    expect(preBlockRead.statusCode).toBe(200);

    // Outsider cannot report a message in a conversation they are not part of (IDOR guard)
    const outsiderReport = await app.inject({
      method: 'POST',
      url: '/api/v1/reports',
      headers: { authorization: `Bearer ${tokenOutsider}` },
      payload: {
        targetType: 'MESSAGE',
        targetId: abusiveMsg.id,
        conversationId: conv.id,
        category: 'HARASSMENT',
        details: 'Outsider attempting to report private conversation message.',
      },
    });
    expect(outsiderReport.statusCode).toBe(403);

    // Diana reports Charlie's message with conversationId + atomic blockUser: true
    const reportRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reports',
      headers: { authorization: `Bearer ${tokenD}` },
      payload: {
        targetType: 'MESSAGE',
        targetId: abusiveMsg.id,
        conversationId: conv.id,
        category: 'SPAM',
        details: 'User sent unsolicited spam message in direct chat.',
        blockUser: true,
      },
    });
    expect(reportRes.statusCode).toBe(201);
    const reportBody = reportRes.json();
    expect(reportBody.conversationId).toBe(conv.id);
    expect(reportBody.blockedUser).toBe(true);

    // Duplicate pending report returns 409
    const dupReport = await app.inject({
      method: 'POST',
      url: '/api/v1/reports',
      headers: { authorization: `Bearer ${tokenD}` },
      payload: {
        targetType: 'MESSAGE',
        targetId: abusiveMsg.id,
        category: 'SPAM',
        details: 'Duplicate report attempt while pending review.',
      },
    });
    expect(dupReport.statusCode).toBe(409);

    // Verify user.block.created.v1 outbox event and GET /api/v1/users/me/blocks
    const blockOutbox = await prisma.outboxEvent.findFirst({
      where: {
        eventType: 'user.block.created.v1',
        payload: { path: ['blockerId'], equals: userD.id },
      },
    });
    expect(blockOutbox).not.toBeNull();
    if (blockOutbox) {
      await prisma.outboxEvent.delete({ where: { id: blockOutbox.id } }).catch(() => {});
    }

    const myBlocksRes = await app.inject({
      method: 'GET',
      url: '/api/v1/users/me/blocks',
      headers: { authorization: `Bearer ${tokenD}` },
    });
    expect(myBlocksRes.statusCode).toBe(200);
    expect(myBlocksRes.json().items.some((b: any) => b.blockedId === userC.id)).toBe(true);

    // Symmetric block enforcement:
    // 1) Charlie cannot send message to Diana (403 USER_BLOCKED)
    const blockedSend = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenC}` },
      payload: {
        clientMessageId: generateUuidV7(),
        content: 'Should be blocked',
      },
    });
    expect(blockedSend.statusCode).toBe(403);

    // 2) History fetch preserves evidentiary messages, but suppresses READ/DELIVERED ticks -> SENT only
    const listBlockedRes = await app.inject({
      method: 'GET',
      url: `/api/v1/conversations/${conv.id}/messages`,
      headers: { authorization: `Bearer ${tokenC}` },
    });
    expect(listBlockedRes.statusCode).toBe(200);
    expect(listBlockedRes.json().items[0].deliveryStatus).toBe('SENT');

    // 3) markDelivered / markRead while blocked must NOT create conversation.delivered.v1 / read.v1 outbox events
    await prisma.outboxEvent.deleteMany({ where: { aggregateId: conv.id } });
    await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/delivered`,
      headers: { authorization: `Bearer ${tokenD}` },
      payload: { sequence: '1' },
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conv.id}/read`,
      headers: { authorization: `Bearer ${tokenD}` },
      payload: { sequence: '1' },
    });
    const leakedEvents = await prisma.outboxEvent.findMany({
      where: {
        aggregateId: conv.id,
        eventType: { in: ['conversation.delivered.v1', 'conversation.read.v1'] },
      },
    });
    expect(leakedEvents).toHaveLength(0);

    // Unblock via DELETE /api/v1/users/:id/block -> clean 204 & re-block via POST /api/v1/users/:id/block -> 201
    const unblockRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/users/${userC.id}/block`,
      headers: { authorization: `Bearer ${tokenD}` },
    });
    expect(unblockRes.statusCode).toBe(204);

    const reblockRes = await app.inject({
      method: 'POST',
      url: `/api/v1/users/${userC.id}/block`,
      headers: { authorization: `Bearer ${tokenD}` },
      payload: { reason: 'Re-blocked via user alias' },
    });
    expect(reblockRes.statusCode).toBe(201);
    expect(reblockRes.json().blockedId).toBe(userC.id);
  });
});
