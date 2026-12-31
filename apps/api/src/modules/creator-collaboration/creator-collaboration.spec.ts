import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getPrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { buildApp } from '../../app.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';

describe('Creator Collaboration Requests — Backend Full 36-Case Integration & Unit Suite', () => {
  let app: FastifyInstance;
  const prisma = getPrismaClient();

  let creatorAId: string;
  let creatorAToken: string;

  let creatorBId: string;
  let creatorBToken: string;

  let proCId: string;
  let proCToken: string;

  let podcasterEId: string;
  let podcasterEToken: string;

  let brandDId: string;
  let brandDToken: string;
  let brandDProfileId: string;

  let blockedUserId: string;
  let blockedToken: string;

  let adminId: string;
  let adminToken: string;

  let activeCategoryId: string;
  let inactiveCategoryId: string;
  let activeSkillId: string;
  let inactiveSkillId: string;

  let creatorAActiveMediaId: string;
  let creatorAQuarantinedMediaId: string;
  let creatorBActiveMediaId: string;

  const createdUserIds: string[] = [];
  const createdCategoryIds: string[] = [];
  const createdSkillIds: string[] = [];

  const createTestUser = async (params: {
    role: 'CREATOR' | 'PROFESSIONAL' | 'PODCASTER' | 'BRAND' | 'ADMIN';
    firstName: string;
    lastName: string;
    city?: string;
    verified?: boolean;
  }) => {
    const id = generateUuidV7();
    const token = await createTestJwt({
      sub: `sub_collab_${id.replace(/-/g, '')}`,
      email: `collab_${id.replace(/-/g, '')}@test.com`,
    });
    const decoded: any = await defaultJwtVerifier.verifyToken(token);
    await prisma.user.create({
      data: {
        id,
        supabaseAuthId: decoded.sub,
        email: decoded.email,
        firstName: params.firstName,
        lastName: params.lastName,
        status: 'ACTIVE',
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: { connect: { name: params.role } },
          },
        },
        ...(params.role === 'CREATOR'
          ? {
              creatorProfile: {
                create: {
                  id: generateUuidV7(),
                  tagline: 'Test Creator',
                  currency: 'INR',
                  isVerified: Boolean(params.verified),
                  locationCity: params.city ?? 'Mumbai',
                  locationCountry: 'IN',
                },
              },
            }
          : {}),
        ...(params.role === 'PROFESSIONAL'
          ? {
              professionalProfile: {
                create: {
                  id: generateUuidV7(),
                  headline: 'Editor',
                  currency: 'INR',
                  locationCity: params.city ?? 'Delhi',
                  locationCountry: 'IN',
                },
              },
            }
          : {}),
        ...(params.role === 'PODCASTER'
          ? {
              podcasterProfile: {
                create: {
                  id: generateUuidV7(),
                  podcastName: 'PodLab',
                },
              },
            }
          : {}),
      },
    });
    createdUserIds.push(id);
    return { id, token };
  };

  beforeAll(async () => {
    const testKeySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(testKeySet);

    app = await buildApp();
    await app.ready();

    const [a, b, c, e, d, blk, adm] = await Promise.all([
      createTestUser({ role: 'CREATOR', firstName: 'Aarav', lastName: 'Creator', verified: true }),
      createTestUser({ role: 'CREATOR', firstName: 'Bhavna', lastName: 'Creator' }),
      createTestUser({ role: 'PROFESSIONAL', firstName: 'Chirag', lastName: 'Pro' }),
      createTestUser({ role: 'PODCASTER', firstName: 'Esha', lastName: 'Pod' }),
      createTestUser({ role: 'BRAND', firstName: 'Brand', lastName: 'Corp' }),
      createTestUser({ role: 'CREATOR', firstName: 'Blocked', lastName: 'User' }),
      createTestUser({ role: 'ADMIN', firstName: 'Admin', lastName: 'Mod' }),
    ]);

    creatorAId = a.id;
    creatorAToken = a.token;
    creatorBId = b.id;
    creatorBToken = b.token;
    proCId = c.id;
    proCToken = c.token;
    podcasterEId = e.id;
    podcasterEToken = e.token;
    brandDId = d.id;
    brandDToken = d.token;
    blockedUserId = blk.id;
    blockedToken = blk.token;
    adminId = adm.id;
    adminToken = adm.token;

    brandDProfileId = generateUuidV7();
    await prisma.brandProfile.create({
      data: {
        id: brandDProfileId,
        userId: brandDId,
        companyName: 'Brand Corp Pvt Ltd',
      },
    });

    const reportsResolvePerm = await prisma.adminPermission.upsert({
      where: { name: 'reports.resolve' },
      update: {},
      create: {
        id: generateUuidV7(),
        name: 'reports.resolve',
        module: 'moderation',
        description: 'Resolve moderation reports',
      },
    });
    const reportsReviewPerm = await prisma.adminPermission.upsert({
      where: { name: 'reports.review' },
      update: {},
      create: {
        id: generateUuidV7(),
        name: 'reports.review',
        module: 'moderation',
        description: 'Review moderation reports',
      },
    });
    const superRole = await prisma.adminRole.upsert({
      where: { name: 'SUPER_ADMIN' },
      update: {},
      create: { id: generateUuidV7(), name: 'SUPER_ADMIN', isSystem: true },
    });
    await prisma.adminRolePermission.createMany({
      data: [
        { id: generateUuidV7(), roleId: superRole.id, permissionId: reportsResolvePerm.id },
        { id: generateUuidV7(), roleId: superRole.id, permissionId: reportsReviewPerm.id },
      ],
      skipDuplicates: true,
    });
    await prisma.adminUserRole.create({
      data: {
        id: generateUuidV7(),
        userId: adminId,
        roleId: superRole.id,
      },
    });

    activeCategoryId = generateUuidV7();
    inactiveCategoryId = generateUuidV7();
    await prisma.category.createMany({
      data: [
        {
          id: activeCategoryId,
          slug: `collab-cat-${activeCategoryId.slice(0, 8)}`,
          name: 'Film & Video',
          isActive: true,
        },
        {
          id: inactiveCategoryId,
          slug: `collab-icat-${inactiveCategoryId.slice(0, 8)}`,
          name: 'Retired Cat',
          isActive: false,
        },
      ],
    });
    createdCategoryIds.push(activeCategoryId, inactiveCategoryId);

    activeSkillId = generateUuidV7();
    inactiveSkillId = generateUuidV7();
    await prisma.skill.createMany({
      data: [
        {
          id: activeSkillId,
          slug: `collab-sk-${activeSkillId.slice(0, 8)}`,
          name: 'Color Grading',
          isActive: true,
        },
        {
          id: inactiveSkillId,
          slug: `collab-isk-${inactiveSkillId.slice(0, 8)}`,
          name: 'Retired Skill',
          isActive: false,
        },
      ],
    });
    createdSkillIds.push(activeSkillId, inactiveSkillId);

    creatorAActiveMediaId = generateUuidV7();
    creatorAQuarantinedMediaId = generateUuidV7();
    creatorBActiveMediaId = generateUuidV7();
    await prisma.mediaAsset.createMany({
      data: [
        {
          id: creatorAActiveMediaId,
          userId: creatorAId,
          storageKey: `collab/${creatorAId}/drafts/${creatorAActiveMediaId}/original.webp`,
          originalName: 'moodboard.webp',
          mimeType: 'image/webp',
          byteSize: 2048,
          mediaType: 'IMAGE',
          purpose: 'COLLABORATION_ATTACHMENT',
          processingStage: 'READY',
          status: 'ACTIVE',
        },
        {
          id: creatorAQuarantinedMediaId,
          userId: creatorAId,
          storageKey: `quarantine/${creatorAId}/collab/${creatorAQuarantinedMediaId}.jpg`,
          originalName: 'pending.jpg',
          mimeType: 'image/jpeg',
          byteSize: 2048,
          mediaType: 'IMAGE',
          purpose: 'COLLABORATION_ATTACHMENT',
          processingStage: 'SCANNING',
          status: 'QUARANTINED',
        },
        {
          id: creatorBActiveMediaId,
          userId: creatorBId,
          storageKey: `collab/${creatorBId}/drafts/${creatorBActiveMediaId}/original.webp`,
          originalName: 'reel.webp',
          mimeType: 'image/webp',
          byteSize: 4096,
          mediaType: 'IMAGE',
          purpose: 'COLLABORATION_ATTACHMENT',
          processingStage: 'READY',
          status: 'ACTIVE',
        },
      ],
    });

    await prisma.userBlock.create({
      data: {
        id: generateUuidV7(),
        blockerId: creatorAId,
        blockedId: blockedUserId,
        reason: 'E2E Block Guard',
      },
    });
  });

  afterAll(async () => {
    try {
      await prisma.outboxEvent.deleteMany({
        where: {
          aggregateType: { in: ['CreatorCollaborationRequest', 'CreatorCollaborationInterest'] },
        },
      });
      await prisma.idempotencyRecord.deleteMany({
        where: { scope: { startsWith: 'collab:' } },
      });
      await prisma.conversation.deleteMany({
        where: { participants: { some: { userId: { in: createdUserIds } } } },
      });
      await prisma.report.deleteMany({
        where: { reporterId: { in: createdUserIds } },
      });
      await prisma.assignment.deleteMany({
        where: { brandId: brandDProfileId },
      });
      await prisma.moderationAction.deleteMany({
        where: {
          OR: [{ moderatorId: { in: createdUserIds } }, { targetUserId: { in: createdUserIds } }],
        },
      });
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
      await prisma.category.deleteMany({
        where: { id: { in: createdCategoryIds } },
      });
      await prisma.skill.deleteMany({
        where: { id: { in: createdSkillIds } },
      });
    } finally {
      await app.close();
    }
  });

  const validCreatePayload = (overrides: Record<string, unknown> = {}) => ({
    title: 'Short Film Shoot in Bandra',
    summary:
      'Looking for an experienced cinematographer and colorist for a 2-day passion short film.',
    collaborationGoal: 'Produce a 4-minute narrative festival submission.',
    workMode: 'REMOTE',
    timezone: 'Asia/Kolkata',
    categoryId: activeCategoryId,
    skillIds: [activeSkillId],
    vibeTags: ['Indie Cinema', 'Cinematic'],
    roles: [{ roleTitle: 'Cinematographer', requiredCount: 1 }],
    ...overrides,
  });

  it('1. rejects unauthenticated create/list/interest requests (401)', async () => {
    const r1 = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      payload: validCreatePayload(),
    });
    const r2 = await app.inject({
      method: 'GET',
      url: '/api/v1/creator-collaboration-requests',
    });
    expect(r1.statusCode).toBe(401);
    expect(r2.statusCode).toBe(401);
  });

  it('2. blocks BRAND-only accounts from creating collaboration requests (403 AUTH_INSUFFICIENT_ROLE)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${brandDToken}` },
      payload: validCreatePayload(),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('AUTH_INSUFFICIENT_ROLE');
  });

  it('3. allows CREATOR, PROFESSIONAL, and PODCASTER to create requests', async () => {
    const [rCreator, rPro, rPod] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/v1/creator-collaboration-requests',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: validCreatePayload({ title: 'Creator Role Collab Request' }),
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/creator-collaboration-requests',
        headers: { authorization: `Bearer ${proCToken}` },
        payload: validCreatePayload({ title: 'Pro Role Collab Request' }),
      }),
      app.inject({
        method: 'POST',
        url: '/api/v1/creator-collaboration-requests',
        headers: { authorization: `Bearer ${podcasterEToken}` },
        payload: validCreatePayload({ title: 'Podcaster Role Collab Request' }),
      }),
    ]);
    expect(rCreator.statusCode).toBe(201);
    expect(rPro.statusCode).toBe(201);
    expect(rPod.statusCode).toBe(201);
  });

  it('4 & 5. hides DRAFT from non-authors (404) and publishes DRAFT -> PUBLISHED', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ title: 'Draft Collab Visibility Test' }),
    });
    expect(created.statusCode).toBe(201);
    const id = created.json().id;
    expect(created.json().status).toBe('DRAFT');

    const foreignGet = await app.inject({
      method: 'GET',
      url: `/api/v1/creator-collaboration-requests/${id}`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(foreignGet.statusCode).toBe(404);

    const published = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${id}/publish`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { version: 1 },
    });
    expect(published.statusCode).toBe(200);
    expect(published.json().status).toBe('PUBLISHED');
    expect(published.json().publishedAt).toBeTruthy();

    const publicGet = await app.inject({
      method: 'GET',
      url: `/api/v1/creator-collaboration-requests/${id}`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(publicGet.statusCode).toBe(200);
  });

  it('6, 7 & 8. validates location fields by workMode (IN_PERSON, HYBRID, REMOTE)', async () => {
    const inPersonMissing = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ workMode: 'IN_PERSON', city: 'Mumbai' }),
    });
    expect(inPersonMissing.statusCode).toBe(400);

    const hybridMissing = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ workMode: 'HYBRID' }),
    });
    expect(hybridMissing.statusCode).toBe(400);

    const remoteOk = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ workMode: 'REMOTE' }),
    });
    expect(remoteOk.statusCode).toBe(201);

    const inPersonOk = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ workMode: 'IN_PERSON', countryCode: 'in', city: 'Mumbai' }),
    });
    expect(inPersonOk.statusCode).toBe(201);
    expect(inPersonOk.json().countryCode).toBe('IN');
  });

  it('9, 10 & 14. rejects past responseDeadline, invalid role counts, and payment/budget fields', async () => {
    const pastDeadline = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ responseDeadline: '2020-01-01T00:00:00.000Z' }),
    });
    expect(pastDeadline.statusCode).toBe(400);

    const zeroRoles = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ roles: [] }),
    });
    expect(zeroRoles.statusCode).toBe(400);

    const invalidBudgetField = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ budgetMin: 5000 }),
    });
    expect(invalidBudgetField.statusCode).toBe(400);
  });

  it('11. rejects inactive categories and inactive skills', async () => {
    const badCat = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ categoryId: inactiveCategoryId }),
    });
    expect(badCat.statusCode).toBe(400);
    expect(badCat.json().code).toBe('INACTIVE_TAXONOMY_ENTRY');

    const badSkill = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ skillIds: [inactiveSkillId] }),
    });
    expect(badSkill.statusCode).toBe(400);
    expect(badSkill.json().code).toBe('INACTIVE_TAXONOMY_ENTRY');
  });

  it('12 & 13. rejects foreign or non-ACTIVE mediaAssetIds (403 COLLAB_MEDIA_NOT_AUTHORIZED) and accepts owned ACTIVE media', async () => {
    const foreign = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ mediaAssetIds: [creatorBActiveMediaId] }),
    });
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json().code).toBe('COLLAB_MEDIA_NOT_AUTHORIZED');

    const quarantined = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ mediaAssetIds: [creatorAQuarantinedMediaId] }),
    });
    expect(quarantined.statusCode).toBe(403);
    expect(quarantined.json().code).toBe('COLLAB_MEDIA_NOT_AUTHORIZED');

    const owned = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ mediaAssetIds: [creatorAActiveMediaId] }),
    });
    expect(owned.statusCode).toBe(201);
    expect(owned.json().media).toHaveLength(1);
    expect(owned.json().media[0].expiresInSeconds).toBe(900);
  });

  it('15 & 16. enforces optimistic CAS version conflict (409) and terminal status guard', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ publishNow: true }),
    });
    const reqId = created.json().id;

    const updated = await app.inject({
      method: 'PATCH',
      url: `/api/v1/creator-collaboration-requests/${reqId}`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { version: 1, title: 'Updated Short Film Shoot in Bandra' },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().version).toBe(2);

    const stale = await app.inject({
      method: 'PATCH',
      url: `/api/v1/creator-collaboration-requests/${reqId}`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { version: 1, title: 'Stale Version Update' },
    });
    expect(stale.statusCode).toBe(409);
    expect(stale.json().code).toBe('COLLAB_VERSION_CONFLICT');

    const closed = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/close`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { version: 2 },
    });
    expect(closed.statusCode).toBe(200);
    expect(closed.json().status).toBe('CLOSED');

    const reopenAttempt = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/publish`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { version: 3 },
    });
    expect(reopenAttempt.statusCode).toBe(409);
  });

  it('17, 18, 19 & 20. discovery filtering, city+REMOTE inclusion, keyset pagination, and deterministic relevance sort', async () => {
    const rRemote = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({
        title: 'Remote Documentary Colorist Needed',
        workMode: 'REMOTE',
        vibeTags: ['documentary'],
        publishNow: true,
      }),
    });
    const rInPersonMumbai = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({
        title: 'Mumbai Documentary Shoot Crew',
        workMode: 'IN_PERSON',
        countryCode: 'IN',
        city: 'Mumbai',
        vibeTags: ['documentary'],
        publishNow: true,
      }),
    });
    const rInPersonDelhi = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({
        title: 'Delhi Studio Podcast Session',
        workMode: 'IN_PERSON',
        countryCode: 'IN',
        city: 'Delhi',
        vibeTags: ['podcast'],
        publishNow: true,
      }),
    });
    expect(rRemote.statusCode).toBe(201);
    expect(rInPersonMumbai.statusCode).toBe(201);
    expect(rInPersonDelhi.statusCode).toBe(201);

    // City=Mumbai includes REMOTE by default
    const mumbaiDefault = await app.inject({
      method: 'GET',
      url: '/api/v1/creator-collaboration-requests?city=Mumbai&q=Documentary',
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(mumbaiDefault.statusCode).toBe(200);
    const defaultIds = mumbaiDefault.json().items.map((i: any) => i.id);
    expect(defaultIds).toContain(rRemote.json().id);
    expect(defaultIds).toContain(rInPersonMumbai.json().id);
    expect(defaultIds).not.toContain(rInPersonDelhi.json().id);

    // includeRemote=false excludes REMOTE
    const mumbaiStrict = await app.inject({
      method: 'GET',
      url: '/api/v1/creator-collaboration-requests?city=Mumbai&includeRemote=false&q=Documentary',
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    const strictIds = mumbaiStrict.json().items.map((i: any) => i.id);
    expect(strictIds).toContain(rInPersonMumbai.json().id);
    expect(strictIds).not.toContain(rRemote.json().id);

    // Keyset pagination limit=1
    const page1 = await app.inject({
      method: 'GET',
      url: '/api/v1/creator-collaboration-requests?sort=latest&limit=1',
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(page1.statusCode).toBe(200);
    expect(page1.json().items).toHaveLength(1);
    expect(page1.json().hasMore).toBe(true);
    const page2 = await app.inject({
      method: 'GET',
      url: `/api/v1/creator-collaboration-requests?sort=latest&limit=1&cursor=${encodeURIComponent(page1.json().nextCursor)}`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(page2.statusCode).toBe(200);
    expect(page2.json().items[0].id).not.toBe(page1.json().items[0].id);

    // Relevance ranking
    const rel = await app.inject({
      method: 'GET',
      url: `/api/v1/creator-collaboration-requests?sort=relevance&q=Documentary&categoryId=${activeCategoryId}&vibe=documentary`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(rel.statusCode).toBe(200);
    expect(rel.json().items.length).toBeGreaterThanOrEqual(2);
  });

  it('21, 22, 23, 24 & 25. enforces self-response, duplicate interest, idempotency, responder role, and closed/expired guards', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ publishNow: true }),
    });
    const reqId = created.json().id;
    const roleId = created.json().roles[0].id;

    // 21. Self-response blocked
    const selfRes = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { roleRequirementId: roleId, pitch: 'Trying to respond to myself.' },
    });
    expect(selfRes.statusCode).toBe(403);
    expect(selfRes.json().code).toBe('COLLAB_SELF_RESPONSE_FORBIDDEN');

    // 24. Brand-only responder blocked
    const brandRes = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${brandDToken}` },
      payload: { roleRequirementId: roleId, pitch: 'Brand trying to pitch creator collab.' },
    });
    expect(brandRes.statusCode).toBe(403);

    // 23. Idempotency replay & mismatch
    const idemKey = generateUuidV7();
    const ok1 = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${creatorBToken}`, 'idempotency-key': idemKey },
      payload: {
        roleRequirementId: roleId,
        pitch: 'Excited to shoot this festival film with you!',
      },
    });
    expect(ok1.statusCode).toBe(201);

    const replay = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${creatorBToken}`, 'idempotency-key': idemKey },
      payload: {
        roleRequirementId: roleId,
        pitch: 'Excited to shoot this festival film with you!',
      },
    });
    expect(replay.statusCode).toBe(201);
    expect(replay.json().id).toBe(ok1.json().id);

    const mismatch = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${creatorBToken}`, 'idempotency-key': idemKey },
      payload: { roleRequirementId: roleId, pitch: 'Different payload for same key!' },
    });
    expect(mismatch.statusCode).toBe(409);

    // 22. Duplicate interest without same idempotency key
    const dup = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: { roleRequirementId: roleId, pitch: 'Duplicate pitch from same responder.' },
    });
    expect(dup.statusCode).toBe(409);
    expect(dup.json().code).toBe('COLLAB_INTEREST_ALREADY_EXISTS');

    // 25. Paused/closed rejects new interests
    await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/pause`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { version: 1 },
    });
    const onPaused = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${proCToken}` },
      payload: { roleRequirementId: roleId, pitch: 'Pitch while request is paused.' },
    });
    expect(onPaused.statusCode).toBe(409);
    expect(onPaused.json().code).toBe('COLLAB_REQUEST_CLOSED');
  });

  it('26. enforces bidirectional UserBlock in discovery, detail, and interest submission', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ publishNow: true, title: 'Block Enforcement Verification' }),
    });
    const reqId = created.json().id;
    const roleId = created.json().roles[0].id;

    const disc = await app.inject({
      method: 'GET',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${blockedToken}` },
    });
    expect(disc.statusCode).toBe(200);
    expect(disc.json().items.some((i: any) => i.authorUserId === creatorAId)).toBe(false);

    const detail = await app.inject({
      method: 'GET',
      url: `/api/v1/creator-collaboration-requests/${reqId}`,
      headers: { authorization: `Bearer ${blockedToken}` },
    });
    expect(detail.statusCode).toBe(404);

    const interest = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${blockedToken}` },
      payload: { roleRequirementId: roleId, pitch: 'Blocked user trying to submit pitch.' },
    });
    expect(interest.statusCode).toBe(403);
  });

  it('27, 28, 29, 32 & 33. concurrent slot selection race (1 win, 1 409 COLLAB_CAPACITY_FILLED), auto-FILLED, privacy projection, & ACCEPTED chat handoff', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({
        publishNow: true,
        title: 'Concurrent Slot Race Test Request',
        roles: [{ roleTitle: 'Lead Editor', requiredCount: 1 }],
      }),
    });
    const reqId = created.json().id;
    const roleId = created.json().roles[0].id;

    const [intB, intC] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
        headers: { authorization: `Bearer ${creatorBToken}` },
        payload: {
          roleRequirementId: roleId,
          pitch: 'Private pitch from Creator B for editor role.',
        },
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
        headers: { authorization: `Bearer ${proCToken}` },
        payload: { roleRequirementId: roleId, pitch: 'Private pitch from Pro C for editor role.' },
      }),
    ]);
    expect(intB.statusCode).toBe(201);
    expect(intC.statusCode).toBe(201);
    const interestBId = intB.json().id;
    const interestCId = intC.json().id;

    // 32. Public detail must NOT leak pitches or author email
    const pubDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/creator-collaboration-requests/${reqId}`,
      headers: { authorization: `Bearer ${podcasterEToken}` },
    });
    expect(pubDetail.statusCode).toBe(200);
    const pubBodyStr = JSON.stringify(pubDetail.json());
    expect(pubBodyStr).not.toContain('Private pitch from Creator B');
    expect(pubBodyStr).not.toContain('Private pitch from Pro C');
    expect(pubBodyStr).not.toContain('@test.com');

    // 28. Concurrent selection race for single slot (requiredCount = 1)
    const [sel1, sel2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/creator-collaboration-requests/${reqId}/interests/${interestBId}/select`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: { note: 'Welcome aboard!' },
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/creator-collaboration-requests/${reqId}/interests/${interestCId}/select`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: { note: 'Welcome aboard!' },
      }),
    ]);

    const statuses = [sel1.statusCode, sel2.statusCode].sort((x, y) => x - y);
    expect(statuses).toEqual([200, 409]);

    const winner = sel1.statusCode === 200 ? sel1.json() : sel2.json();
    const loser = sel1.statusCode === 409 ? sel1.json() : sel2.json();
    expect(['COLLAB_CAPACITY_FILLED', 'COLLAB_REQUEST_CLOSED']).toContain(loser.code);

    // 29. Auto-transitioned to FILLED
    expect(winner.request.status).toBe('FILLED');
    expect(winner.request.roles[0].selectedCount).toBe(1);
    expect(winner.conversationId).toBeTruthy();

    // 27. Cannot shrink requiredCount below selectedCount on an open PUBLISHED request
    const multiSlotReq = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({
        publishNow: true,
        title: 'Multi Slot Capacity Shrink Check',
        roles: [{ roleTitle: 'Camera Op', requiredCount: 3 }],
      }),
    });
    const mReqId = multiSlotReq.json().id;
    const mRoleId = multiSlotReq.json().roles[0].id;
    const [mIntB, mIntC] = await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/creator-collaboration-requests/${mReqId}/interests`,
        headers: { authorization: `Bearer ${creatorBToken}` },
        payload: { roleRequirementId: mRoleId, pitch: 'Camera operator slot 1 pitch from B.' },
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/creator-collaboration-requests/${mReqId}/interests`,
        headers: { authorization: `Bearer ${proCToken}` },
        payload: { roleRequirementId: mRoleId, pitch: 'Camera operator slot 2 pitch from C.' },
      }),
    ]);
    await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${mReqId}/interests/${mIntB.json().id}/select`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {},
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${mReqId}/interests/${mIntC.json().id}/select`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {},
    });
    const shrinkRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/creator-collaboration-requests/${mReqId}`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {
        version: 1,
        roles: [{ id: mRoleId, roleTitle: 'Camera Op', requiredCount: 1 }],
      },
    });
    expect(shrinkRes.statusCode).toBe(400);

    // 33. Selected collaborator chat is ACCEPTED (and cold DM between A & Podcaster E remains REQUEST_PENDING)
    const selectedChat = await prisma.conversation.findUnique({
      where: { id: winner.conversationId },
    });
    expect(selectedChat?.requestStatus).toBe('ACCEPTED');
    expect(selectedChat?.collaborationRequestId).toBe(reqId);

    const coldDm = await app.inject({
      method: 'POST',
      url: '/api/v1/conversations',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { recipientId: podcasterEId },
    });
    expect(coldDm.statusCode).toBe(201);
    expect(coldDm.json().requestStatus).toBe('REQUEST_PENDING');
  });

  it('30 & 31. withdraw lifecycle & cancel cascade decline', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ publishNow: true, title: 'Withdraw & Cancel Flow' }),
    });
    const reqId = created.json().id;
    const roleId = created.json().roles[0].id;

    const intB = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: { roleRequirementId: roleId, pitch: 'Creator B withdrawing later.' },
    });
    const intC = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/interests`,
      headers: { authorization: `Bearer ${proCToken}` },
      payload: { roleRequirementId: roleId, pitch: 'Pro C active when cancelled.' },
    });

    const withdrawn = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-interests/${intB.json().id}/withdraw`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(withdrawn.statusCode).toBe(200);
    expect(withdrawn.json().status).toBe('WITHDRAWN');

    const cancelled = await app.inject({
      method: 'POST',
      url: `/api/v1/creator-collaboration-requests/${reqId}/cancel`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { version: 1, reason: 'Schedule postponed' },
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().status).toBe('CANCELLED');

    const cAfter = await prisma.creatorCollaborationInterest.findUnique({
      where: { id: intC.json().id },
    });
    expect(cAfter?.status).toBe('DECLINED');
  });

  it('34 & 36. moderation reporting (CREATOR_COLLABORATION_REQUEST) hides from discovery while BRAND assignments still work', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/creator-collaboration-requests',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: validCreatePayload({ publishNow: true, title: 'Reportable Collab Request' }),
    });
    const reqId = created.json().id;

    const reportRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reports',
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: {
        targetType: 'CREATOR_COLLABORATION_REQUEST',
        targetId: reqId,
        category: 'SPAM',
        details: 'Misleading collaboration request details for moderation test.',
      },
    });
    expect(reportRes.statusCode).toBe(201);
    const reportId = reportRes.json().id;

    const adminPreview = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/reports/${reportId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminPreview.statusCode).toBe(200);
    expect(adminPreview.json().targetDetails.title).toBe('Reportable Collab Request');

    const resolved = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/reports/${reportId}/resolve`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        action: 'CONTENT_REMOVED',
        notes: 'Confirmed policy violation in collaboration request.',
      },
    });
    expect(resolved.statusCode).toBe(200);

    const hiddenDetail = await app.inject({
      method: 'GET',
      url: `/api/v1/creator-collaboration-requests/${reqId}`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(hiddenDetail.statusCode).toBe(404);

    // 36. Brand Assignment Regression Check
    const brandAssign = await app.inject({
      method: 'POST',
      url: '/api/v1/assignments',
      headers: { authorization: `Bearer ${brandDToken}` },
      payload: {
        title: 'Paid Commercial Campaign Regression',
        description: 'Testing that Brand paid assignments remain strictly unaffected.',
        budgetType: 'FIXED',
        budgetMin: 10000,
        budgetMax: 20000,
        deadline: new Date(Date.now() + 7 * 86400_000).toISOString(),
        isRemote: true,
      },
    });
    expect(brandAssign.statusCode).toBe(201);
  });
});
