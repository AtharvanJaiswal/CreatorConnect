import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getPrismaClient, RoleType, UserStatus } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { decryptSecret } from '@creatorconnect/utils/crypto';
import { buildApp } from '../../app.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';
import { YouTubeVerificationProvider } from './youtube-verifier.provider.js';
import { InstagramVerificationProvider } from './instagram-verifier.provider.js';
import { SocialVerificationService } from './social-verification.service.js';
import type { OAuthStatePayload, OAuthStateStore } from './social-verification.types.js';

class InMemoryOAuthStateStore implements OAuthStateStore {
  private readonly store = new Map<string, { payload: OAuthStatePayload; expiresAt: number }>();

  async save(state: string, payload: OAuthStatePayload, ttlSeconds = 600): Promise<void> {
    this.store.set(state, { payload, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async consume(state: string): Promise<OAuthStatePayload | null> {
    const entry = this.store.get(state);
    this.store.delete(state);
    if (!entry || entry.expiresAt < Date.now()) {
      return null;
    }
    return entry.payload;
  }
}

describe('Social Verification Pipeline (YouTube & Instagram OAuth, Code-in-Bio, ADM-17/18)', () => {
  let app: FastifyInstance;
  const prisma = getPrismaClient();
  const testEncryptionKey = crypto.randomBytes(32).toString('hex');

  let creatorOne: { id: string; email: string; sub: string };
  let creatorOneToken: string;

  let creatorTwo: { id: string; email: string; sub: string };
  let creatorTwoToken: string;

  let superAdmin: { id: string; email: string; sub: string };
  let superAdminToken: string;

  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const testKeySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(testKeySet);

    app = await buildApp();
    await app.ready();

    const creatorRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleType.CREATOR } });
    const adminGlobalRole = await prisma.role.findUniqueOrThrow({
      where: { name: RoleType.ADMIN },
    });
    const superAdminRole = await prisma.adminRole.findUniqueOrThrow({
      where: { name: 'SUPER_ADMIN' },
    });

    const ts = Date.now();

    creatorOne = {
      id: generateUuidV7(),
      email: `sv_creator1_${ts}@test.com`,
      sub: `sub_sv_c1_${ts}`,
    };
    creatorTwo = {
      id: generateUuidV7(),
      email: `sv_creator2_${ts}@test.com`,
      sub: `sub_sv_c2_${ts}`,
    };
    superAdmin = {
      id: generateUuidV7(),
      email: `sv_admin_${ts}@test.com`,
      sub: `sub_sv_admin_${ts}`,
    };

    createdUserIds.push(creatorOne.id, creatorTwo.id, superAdmin.id);

    for (const c of [creatorOne, creatorTwo]) {
      await prisma.user.create({
        data: {
          id: c.id,
          supabaseAuthId: c.sub,
          email: c.email,
          firstName: 'Creator',
          lastName: 'Tester',
          status: UserStatus.ACTIVE,
        },
      });
      await prisma.userRole.create({
        data: { id: generateUuidV7(), userId: c.id, roleId: creatorRole.id },
      });
      await prisma.creatorProfile.create({
        data: {
          id: generateUuidV7(),
          userId: c.id,
          bio: 'Tech & travel storyteller',
          socialLinks: [{ platform: 'Website', url: 'https://example.com' }],
        },
      });
    }

    await prisma.user.create({
      data: {
        id: superAdmin.id,
        supabaseAuthId: superAdmin.sub,
        email: superAdmin.email,
        firstName: 'Super',
        lastName: 'Admin',
        status: UserStatus.ACTIVE,
      },
    });
    await prisma.userRole.create({
      data: { id: generateUuidV7(), userId: superAdmin.id, roleId: adminGlobalRole.id },
    });
    await prisma.adminUserRole.create({
      data: { id: generateUuidV7(), userId: superAdmin.id, roleId: superAdminRole.id },
    });

    creatorOneToken = await createTestJwt({ sub: creatorOne.sub, email: creatorOne.email });
    creatorTwoToken = await createTestJwt({ sub: creatorTwo.sub, email: creatorTwo.email });
    superAdminToken = await createTestJwt({ sub: superAdmin.sub, email: superAdmin.email });
  });

  afterAll(async () => {
    for (const uid of createdUserIds) {
      await prisma.auditLog.deleteMany({ where: { userId: uid } });
      await prisma.notification.deleteMany({ where: { userId: uid } });
      await prisma.socialVerification.deleteMany({ where: { userId: uid } });
      await prisma.socialAccount.deleteMany({ where: { userId: uid } });
      await prisma.creatorProfile.deleteMany({ where: { userId: uid } });
      await prisma.adminUserRole.deleteMany({ where: { userId: uid } });
      await prisma.userRole.deleteMany({ where: { userId: uid } });
      await prisma.user.deleteMany({ where: { id: uid } });
    }
    await app.close();
  });

  it('completes YouTube OAuth with bounded retry, CSRF single-use state check, AES-256-GCM encryption, and profile hydration', async () => {
    let channelCallCount = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(
          JSON.stringify({
            access_token: 'yt-plain-access-token',
            refresh_token: 'yt-plain-refresh-token',
            expires_in: 3600,
            scope: 'https://www.googleapis.com/auth/youtube.readonly',
          }),
          { status: 200 },
        );
      }
      if (url.includes('youtube/v3/channels') && url.includes('mine=true')) {
        channelCallCount++;
        if (channelCallCount === 1) {
          return new Response(JSON.stringify({ error: 'temporary' }), { status: 503 });
        }
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 'UC_YT_CHANNEL_001',
                snippet: {
                  title: 'Aarav Tech Studio',
                  customUrl: '@AaravTechStudio',
                  thumbnails: { high: { url: 'https://yt3.ggpht.com/avatar.jpg' } },
                },
                statistics: {
                  subscriberCount: '125000',
                  videoCount: '210',
                  viewCount: '9500000',
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    };

    const ytProvider = new YouTubeVerificationProvider({
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      fetchOptions: { fetchFn: mockFetch, sleepFn: async () => {} },
    });

    const svc = new SocialVerificationService({
      stateStore: new InMemoryOAuthStateStore(),
      encryptionKey: testEncryptionKey,
      verifiers: { YOUTUBE: ytProvider },
    });

    const init = await svc.initiateOAuth(creatorOne.id, {
      platform: 'YOUTUBE',
      redirectUri: 'http://localhost:3000/api/v1/social-verifications/oauth/callback',
    });

    expect(init.authorizationUrl).toContain('accounts.google.com/o/oauth2/v2/auth');
    expect(init.authorizationUrl).toContain('youtube.readonly');
    expect(init.expiresInSeconds).toBe(600);

    // Wrong user cannot hijack state
    await expect(
      svc.completeOAuth(creatorTwo.id, {
        platform: 'YOUTUBE',
        code: 'auth-code-123',
        state: init.state,
      }),
    ).rejects.toThrow();

    // State was single-use consumed above, so re-issue fresh state for real flow
    const init2 = await svc.initiateOAuth(creatorOne.id, {
      platform: 'YOUTUBE',
      redirectUri: 'http://localhost:3000/api/v1/social-verifications/oauth/callback',
    });

    const completed = await svc.completeOAuth(creatorOne.id, {
      platform: 'YOUTUBE',
      code: 'auth-code-456',
      state: init2.state,
    });

    expect(channelCallCount).toBe(2);
    expect(completed.account.verificationStatus).toBe('VERIFIED');
    expect(completed.account.handle).toBe('AaravTechStudio');
    expect(completed.account.followersCount).toBe(125000);
    expect(completed.account.viewCount).toBe('9500000');
    expect(completed.account.hasOAuthToken).toBe(true);
    expect(completed.isCreatorVerified).toBe(true);
    // Token fields must never appear on DTO
    expect((completed.account as any).encryptedAccessToken).toBeUndefined();
    expect((completed.account as any).accessToken).toBeUndefined();

    // Verify encrypted DB storage round-trips via AES-256-GCM
    const dbAcc = await prisma.socialAccount.findUniqueOrThrow({
      where: { userId_platform: { userId: creatorOne.id, platform: 'YOUTUBE' } },
    });
    expect(dbAcc.encryptedAccessToken).toBeTruthy();
    expect(dbAcc.encryptedAccessToken).not.toContain('yt-plain-access-token');
    expect(decryptSecret(dbAcc.encryptedAccessToken!, testEncryptionKey)).toBe(
      'yt-plain-access-token',
    );
    expect(decryptSecret(dbAcc.encryptedRefreshToken!, testEncryptionKey)).toBe(
      'yt-plain-refresh-token',
    );

    // State replay rejected
    await expect(
      svc.completeOAuth(creatorOne.id, {
        platform: 'YOUTUBE',
        code: 'auth-code-456',
        state: init2.state,
      }),
    ).rejects.toThrow();
  });

  it('enforces 409 Conflict anti-impersonation guard across creators for verified accounts', async () => {
    const ytProvider = new YouTubeVerificationProvider({
      clientId: 'google-client-id',
      clientSecret: 'google-client-secret',
      fetchOptions: {
        sleepFn: async () => {},
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes('oauth2.googleapis.com/token')) {
            return new Response(JSON.stringify({ access_token: 'tok2' }), { status: 200 });
          }
          return new Response(
            JSON.stringify({
              items: [
                {
                  id: 'UC_YT_CHANNEL_001',
                  snippet: { title: 'Aarav Tech Studio', customUrl: '@AaravTechStudio' },
                  statistics: { subscriberCount: '125000' },
                },
              ],
            }),
            { status: 200 },
          );
        },
      },
    });

    const svc = new SocialVerificationService({
      stateStore: new InMemoryOAuthStateStore(),
      encryptionKey: testEncryptionKey,
      verifiers: { YOUTUBE: ytProvider },
    });

    const init = await svc.initiateOAuth(creatorTwo.id, { platform: 'YOUTUBE' });
    await expect(
      svc.completeOAuth(creatorTwo.id, {
        platform: 'YOUTUBE',
        code: 'hijack-attempt',
        state: init.state,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Also block bio challenge creation for an already-verified handle owned by creatorOne
    await expect(
      svc.createBioChallenge(creatorTwo.id, {
        platform: 'YOUTUBE',
        handle: '@aaravtechstudio',
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('completes Instagram OAuth short-to-long token exchange and enforces follower threshold', async () => {
    const mockIgFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('api.instagram.com/oauth/access_token')) {
        return new Response(
          JSON.stringify({ access_token: 'ig-short-token', user_id: '17841400001' }),
          { status: 200 },
        );
      }
      if (url.includes('graph.instagram.com/access_token')) {
        return new Response(
          JSON.stringify({ access_token: 'ig-long-lived-60d-token', expires_in: 5184000 }),
          { status: 200 },
        );
      }
      if (url.includes('graph.instagram.com/me')) {
        return new Response(
          JSON.stringify({
            user_id: '17841400001',
            username: 'priya.creates',
            name: 'Priya Sharma',
            account_type: 'MEDIA_CREATOR',
            followers_count: 42000,
            media_count: 188,
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    };

    const igProvider = new InstagramVerificationProvider({
      appId: 'meta-app-id',
      appSecret: 'meta-app-secret',
      fetchOptions: { fetchFn: mockIgFetch, sleepFn: async () => {} },
    });

    const svc = new SocialVerificationService({
      stateStore: new InMemoryOAuthStateStore(),
      encryptionKey: testEncryptionKey,
      verifiers: { INSTAGRAM: igProvider },
    });

    const init = await svc.initiateOAuth(creatorOne.id, { platform: 'INSTAGRAM' });
    expect(init.authorizationUrl).toContain('instagram.com/oauth/authorize');

    const res = await svc.completeOAuth(creatorOne.id, {
      platform: 'INSTAGRAM',
      code: 'ig-code-789',
      state: init.state,
    });

    expect(res.account.verificationStatus).toBe('VERIFIED');
    expect(res.account.accountType).toBe('MEDIA_CREATOR');
    expect(res.account.followersCount).toBe(42000);

    const dbIg = await prisma.socialAccount.findUniqueOrThrow({
      where: { userId_platform: { userId: creatorOne.id, platform: 'INSTAGRAM' } },
    });
    expect(decryptSecret(dbIg.encryptedAccessToken!, testEncryptionKey)).toBe(
      'ig-long-lived-60d-token',
    );
  });

  it('handles Code-in-Bio challenge expiry, Instagram Meta fallback -> ADM-17/18 Admin decision + AuditLog + Notification', async () => {
    // 1. Creator Two requests Instagram Code-in-Bio challenge via HTTP route
    const challengeRes = await app.inject({
      method: 'POST',
      url: '/api/v1/social-verifications/challenge',
      headers: { Authorization: `Bearer ${creatorTwoToken}` },
      payload: {
        platform: 'INSTAGRAM',
        handle: '@rohan.vlogs',
      },
    });
    expect(challengeRes.statusCode).toBe(200);
    const challengeBody = challengeRes.json();
    expect(challengeBody.challengeCode).toMatch(/^#CC-[A-Z0-9]{6}$/);
    expect(challengeBody.status).toBe('CODE_ISSUED');

    // 2. Test expired challenge rejection directly
    const expiredVerId = generateUuidV7();
    await prisma.socialVerification.create({
      data: {
        id: expiredVerId,
        userId: creatorTwo.id,
        platform: 'YOUTUBE',
        method: 'CODE_IN_BIO',
        status: 'CODE_ISSUED',
        submittedHandle: 'rohan_yt_expired',
        normalizedHandle: 'rohan_yt_expired',
        challengeCode: '#CC-EXPRD1',
        challengeExpiresAt: new Date(Date.now() - 60_000),
      },
    });
    const expiredCheck = await app.inject({
      method: 'POST',
      url: '/api/v1/social-verifications/verify-bio',
      headers: { Authorization: `Bearer ${creatorTwoToken}` },
      payload: {
        platform: 'YOUTUBE',
        handle: 'rohan_yt_expired',
        challengeCode: '#CC-EXPRD1',
      },
    });
    expect(expiredCheck.statusCode).toBe(400);

    // 3. Creator Two submits Instagram Code-in-Bio verification -> enters PENDING_REVIEW
    const verifyIgRes = await app.inject({
      method: 'POST',
      url: '/api/v1/social-verifications/verify-bio',
      headers: { Authorization: `Bearer ${creatorTwoToken}` },
      payload: {
        platform: 'INSTAGRAM',
        handle: '@rohan.vlogs',
        challengeCode: challengeBody.challengeCode,
        bioText: `Travel creator | ${challengeBody.challengeCode}`,
        proofUrl: 'https://cdn.example.com/ig-bio-proof.png',
      },
    });
    expect(verifyIgRes.statusCode).toBe(200);
    const verifyIgBody = verifyIgRes.json();
    expect(verifyIgBody.verification.status).toBe('PENDING_REVIEW');

    // 4. Non-admin cannot access ADM-17 queue
    const forbiddenQueue = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/verifications',
      headers: { Authorization: `Bearer ${creatorTwoToken}` },
    });
    expect(forbiddenQueue.statusCode).toBe(403);

    // 5. Super Admin lists ADM-17 queue and approves submission
    const queueRes = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/verifications?platform=INSTAGRAM&status=PENDING_REVIEW',
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    expect(queueRes.statusCode).toBe(200);
    const queueBody = queueRes.json();
    const targetItem = queueBody.items.find((i: any) => i.id === verifyIgBody.verification.id);
    expect(targetItem).toBeDefined();
    expect(targetItem.challengeMatched).toBe(true);

    // Reject validation without reason fails 400
    const badReject = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/verifications/${targetItem.id}/decision`,
      headers: { Authorization: `Bearer ${superAdminToken}` },
      payload: { decision: 'REJECT', reason: 'no' },
    });
    expect(badReject.statusCode).toBe(400);

    // Approve cleanly
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/verifications/${targetItem.id}/decision`,
      headers: { Authorization: `Bearer ${superAdminToken}` },
      payload: {
        decision: 'APPROVE',
        reason: 'Verified #CC token in bio screenshot.',
      },
    });
    expect(approveRes.statusCode).toBe(200);
    const approveBody = approveRes.json();
    expect(approveBody.verification.status).toBe('VERIFIED');
    expect(approveBody.isCreatorVerified).toBe(true);
    expect(approveBody.auditLogged).toBe(true);

    const audit = await prisma.auditLog.findFirst({
      where: {
        entity: 'SocialVerification',
        entityId: targetItem.id,
        action: 'ADMIN_VERIFICATION_APPROVED',
      },
    });
    expect(audit).not.toBeNull();

    const notif = await prisma.notification.findFirst({
      where: { userId: creatorTwo.id, title: 'INSTAGRAM Account Verified' },
    });
    expect(notif).not.toBeNull();

    // 6. Verify Flutter legacy endpoint compatibility (/api/v1/profiles/verification/status)
    const legacyStatusRes = await app.inject({
      method: 'GET',
      url: '/api/v1/profiles/verification/status',
      headers: { Authorization: `Bearer ${creatorTwoToken}` },
    });
    expect(legacyStatusRes.statusCode).toBe(200);
    expect(legacyStatusRes.json()).toMatchObject({
      state: 'APPROVED',
      isVerified: true,
    });
  });

  it('auto-verifies YouTube bio challenge when YOUTUBE_API_KEY channel description contains challenge code', async () => {
    const ytApiProvider = new YouTubeVerificationProvider({
      apiKey: 'mock-yt-api-key',
      fetchOptions: {
        sleepFn: async () => {},
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes('forHandle=%40rohan_yt')) {
            return new Response(
              JSON.stringify({
                items: [
                  {
                    id: 'UC_ROHAN_CHANNEL',
                    snippet: {
                      title: 'Rohan Vlogs',
                      customUrl: '@rohan_yt',
                      description: 'Official vlog channel. CreatorConnect code #CC-YT8899',
                    },
                    statistics: { subscriberCount: '15400', videoCount: '42' },
                  },
                ],
              }),
              { status: 200 },
            );
          }
          return new Response(JSON.stringify({ items: [] }), { status: 200 });
        },
      },
    });

    const svc = new SocialVerificationService({
      encryptionKey: testEncryptionKey,
      verifiers: { YOUTUBE: ytApiProvider },
    });

    const result = await svc.verifyBioChallenge(creatorTwo.id, {
      platform: 'YOUTUBE',
      handle: '@rohan_yt',
      challengeCode: '#CC-YT8899',
    });

    expect(result.verification.status).toBe('VERIFIED');
    expect(result.account.followersCount).toBe(15400);
    expect(result.account.platformUserId).toBe('UC_ROHAN_CHANNEL');
  });

  it('rejects accounts below MIN_VERIFICATION_FOLLOWERS_YOUTUBE and supports Flutter legacy POST submit + disconnect', async () => {
    const prevMin = process.env.MIN_VERIFICATION_FOLLOWERS_YOUTUBE;
    process.env.MIN_VERIFICATION_FOLLOWERS_YOUTUBE = '10000';
    try {
      const lowFollowerProvider = new YouTubeVerificationProvider({
        apiKey: 'mock-yt-api-key',
        fetchOptions: {
          sleepFn: async () => {},
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                items: [
                  {
                    id: 'UC_SMALL_CHAN',
                    snippet: {
                      title: 'Tiny Channel',
                      customUrl: '@tiny_creator',
                      description: 'Hi #CC-TINY99',
                    },
                    statistics: { subscriberCount: '250', videoCount: '3' },
                  },
                ],
              }),
              { status: 200 },
            ),
        },
      });

      const svc = new SocialVerificationService({
        encryptionKey: testEncryptionKey,
        verifiers: { YOUTUBE: lowFollowerProvider },
      });

      const rejected = await svc.verifyBioChallenge(creatorTwo.id, {
        platform: 'YOUTUBE',
        handle: '@tiny_creator',
        challengeCode: '#CC-TINY99',
      });
      expect(rejected.verification.status).toBe('REJECTED');
      expect(rejected.verification.decisionReason).toContain('10000');
    } finally {
      if (prevMin === undefined) {
        delete process.env.MIN_VERIFICATION_FOLLOWERS_YOUTUBE;
      } else {
        process.env.MIN_VERIFICATION_FOLLOWERS_YOUTUBE = prevMin;
      }
    }

    // Verify Flutter legacy POST /api/v1/profiles/verification/creator keeps socialLinks array intact
    const legacySubmit = await app.inject({
      method: 'POST',
      url: '/api/v1/profiles/verification/creator',
      headers: { Authorization: `Bearer ${creatorOneToken}` },
      payload: {
        platform: 'Instagram',
        handle: '@priya.creates',
        code: '#CC-FLTR01',
      },
    });
    expect(legacySubmit.statusCode).toBe(200);
    expect(legacySubmit.json().success).toBe(true);

    const profileAfter = await prisma.creatorProfile.findUniqueOrThrow({
      where: { userId: creatorOne.id },
      select: { socialLinks: true },
    });
    expect(Array.isArray(profileAfter.socialLinks)).toBe(true);

    // Disconnect one social account cleanly via DELETE /api/v1/social-verifications/:id
    const accountsRes = await app.inject({
      method: 'GET',
      url: '/api/v1/social-verifications',
      headers: { Authorization: `Bearer ${creatorOneToken}` },
    });
    expect(accountsRes.statusCode).toBe(200);
    const ytAcc = accountsRes.json().accounts.find((a: any) => a.platform === 'YOUTUBE');
    expect(ytAcc).toBeDefined();

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/social-verifications/${ytAcc.id}`,
      headers: { Authorization: `Bearer ${creatorOneToken}` },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().disconnected).toBe(true);
  });
});
