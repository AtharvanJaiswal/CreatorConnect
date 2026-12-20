import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as jose from 'jose';
import type { AddressInfo } from 'node:net';
import { io as createClient, type Socket as ClientSocket } from 'socket.io-client';
import { createRealtimeServer } from './server.js';
import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import { JwtVerifier } from '@creatorconnect/auth';

describe('Realtime Multi-Device Presence & Receipt Suppression', () => {
  let serverInstance: Awaited<ReturnType<typeof createRealtimeServer>>;
  let serverUrl: string;
  let prisma: PrismaClient;
  let es256KeyPair: jose.GenerateKeyPairResult<jose.KeyLike>;
  let jwtVerifier: JwtVerifier;

  let userA: { id: string; sub: string; email: string };
  let userB: { id: string; sub: string; email: string };
  let userOutsider: { id: string; sub: string; email: string };
  let acceptedConvId: string;
  let pendingConvId: string;
  const socketsToClose: ClientSocket[] = [];

  async function signToken(sub: string, email: string) {
    return await new jose.SignJWT({ sub, email, role: 'authenticated' })
      .setProtectedHeader({ alg: 'ES256', kid: 'test-key-1' })
      .setIssuer('https://auth.presence.local/auth/v1')
      .setAudience('authenticated')
      .setExpirationTime('1h')
      .sign(es256KeyPair.privateKey);
  }

  beforeAll(async () => {
    prisma = getPrismaClient();
    es256KeyPair = await jose.generateKeyPair('ES256');
    jwtVerifier = new JwtVerifier({
      issuer: 'https://auth.presence.local/auth/v1',
      audience: 'authenticated',
      localKeySet: async () => es256KeyPair.publicKey,
    });

    const ts = Date.now();
    const createU = async (tag: string) => {
      const id = crypto.randomUUID();
      const sub = `sub-pres-${tag}-${ts}`;
      const email = `pres-${tag}-${ts}@creatorconnect.test`;
      await prisma.user.create({
        data: { id, supabaseAuthId: sub, email, firstName: tag, status: 'ACTIVE' },
      });
      return { id, sub, email };
    };

    userA = await createU('alice');
    userB = await createU('bob');
    userOutsider = await createU('outsider');

    acceptedConvId = crypto.randomUUID();
    await prisma.conversation.create({
      data: {
        id: acceptedConvId,
        type: 'DIRECT',
        requestStatus: 'ACCEPTED',
        currentSequence: 1n,
        participants: {
          create: [
            { id: crypto.randomUUID(), userId: userA.id, role: 'MEMBER' },
            { id: crypto.randomUUID(), userId: userB.id, role: 'MEMBER' },
          ],
        },
      },
    });

    pendingConvId = crypto.randomUUID();
    await prisma.conversation.create({
      data: {
        id: pendingConvId,
        type: 'DIRECT',
        requestStatus: 'REQUEST_PENDING',
        initiatedById: userA.id,
        requestMessageCount: 1,
        currentSequence: 1n,
        participants: {
          create: [
            { id: crypto.randomUUID(), userId: userA.id, role: 'MEMBER' },
            { id: crypto.randomUUID(), userId: userOutsider.id, role: 'MEMBER' },
          ],
        },
      },
    });

    const redisUrl = process.env.REDIS_URL || 'redis://:redis_local_password@localhost:6379/0';
    serverInstance = await createRealtimeServer({
      port: 0,
      redisUrl,
      jwtVerifier,
      prisma,
    });
    await serverInstance.app.listen({ port: 0, host: '127.0.0.1' });
    const addr = serverInstance.app.server.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    for (const s of socketsToClose) {
      s.disconnect();
    }
    await serverInstance?.close();
    await prisma.conversationParticipant.deleteMany({
      where: { conversationId: { in: [acceptedConvId, pendingConvId] } },
    });
    await prisma.conversation.deleteMany({
      where: { id: { in: [acceptedConvId, pendingConvId] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [userA.id, userB.id, userOutsider.id] } },
    });
  });

  async function connectSocket(token: string): Promise<ClientSocket> {
    const s = createClient(serverUrl, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    socketsToClose.push(s);
    await new Promise<void>((resolve, reject) => {
      s.once('connect', () => resolve());
      s.once('connect_error', reject);
    });
    return s;
  }

  it('tracks multi-device presence across 2 sockets for Alice and restricts Bob vs Outsider', async () => {
    const tokenA = await signToken(userA.sub, userA.email);
    const tokenB = await signToken(userB.sub, userB.email);
    const tokenOut = await signToken(userOutsider.sub, userOutsider.email);

    const sockB = await connectSocket(tokenB);
    const sockOut = await connectSocket(tokenOut);

    const sockA1 = await connectSocket(tokenA);
    const sockA2 = await connectSocket(tokenA);

    // Heartbeat refreshes presence
    const hbAck = await sockA1.emitWithAck('presence:heartbeat', {});
    expect(hbAck.success).toBe(true);
    expect(hbAck.data.isOnline).toBe(true);
    expect(hbAck.data.activeCount).toBe(2);

    // Bob subscribes to Alice -> sees isOnline: true
    const bobSub = await sockB.emitWithAck('presence:subscribe', { userIds: [userA.id] });
    expect(bobSub.success).toBe(true);
    expect(bobSub.data.items[0].isOnline).toBe(true);

    // Outsider only has REQUEST_PENDING with Alice -> sees isOnline: false, lastSeenAt: null
    const outSub = await sockOut.emitWithAck('presence:subscribe', { userIds: [userA.id] });
    expect(outSub.success).toBe(true);
    expect(outSub.data.items[0]).toEqual({
      userId: userA.id,
      isOnline: false,
      lastSeenAt: null,
    });

    // Disconnect 1 of 2 Alice sockets -> Alice stays online
    sockA1.disconnect();
    await new Promise((r) => setTimeout(r, 150));
    const bobSubMid = await sockB.emitWithAck('presence:subscribe', { userIds: [userA.id] });
    expect(bobSubMid.data.items[0].isOnline).toBe(true);

    // Disconnect 2nd Alice socket
    sockA2.disconnect();
    await new Promise((r) => setTimeout(r, 150));
    expect(await serverInstance.presenceService.getStore().isUserOnline(userA.id)).toBe(false);
  });

  it('suppresses message:read and conversation:typing broadcasts on REQUEST_PENDING chats', async () => {
    const tokenA = await signToken(userA.sub, userA.email);
    const tokenOut = await signToken(userOutsider.sub, userOutsider.email);

    const sockA = await connectSocket(tokenA);
    const sockOut = await connectSocket(tokenOut);

    await sockA.emitWithAck('conversation:join', { conversationId: pendingConvId });
    await sockOut.emitWithAck('conversation:join', { conversationId: pendingConvId });

    let leakedRead = false;
    let leakedTyping = false;
    sockA.once('message:read', () => {
      leakedRead = true;
    });
    sockA.once('conversation:typing', () => {
      leakedTyping = true;
    });

    await sockOut.emitWithAck('message:read', { conversationId: pendingConvId, sequence: '1' });
    await sockOut.emitWithAck('conversation:typing', {
      conversationId: pendingConvId,
      isTyping: true,
    });
    await new Promise((r) => setTimeout(r, 150));

    expect(leakedRead).toBe(false);
    expect(leakedTyping).toBe(false);
  });
});
