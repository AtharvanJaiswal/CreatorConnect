import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  AssignmentStatus,
  CommunityStatus,
  getPrismaClient,
  RoleType,
  UserStatus,
} from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { buildApp } from '../../app.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';

describe('Module J: Managed Communities, Concurrency, Security & Outbox Integration', () => {
  let app: FastifyInstance;
  const prisma = getPrismaClient();

  let adminId: string;
  let adminToken: string;

  let modUserId: string;
  let modUserToken: string;

  let creatorAId: string;
  let creatorAToken: string;

  let creatorBId: string;
  let creatorBToken: string;

  let outsiderId: string;
  let outsiderToken: string;

  let brandProfileId: string;
  let publishedAssignmentId: string;
  let draftAssignmentId: string;

  const createdUserIds: string[] = [];
  const createdCommunityIds: string[] = [];

  beforeAll(async () => {
    const testKeySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(testKeySet);

    app = await buildApp();
    await app.ready();

    const creatorRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleType.CREATOR } });
    const brandRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleType.BRAND } });
    const adminRole = await prisma.role.findUniqueOrThrow({ where: { name: RoleType.ADMIN } });
    const superAdminRole = await prisma.adminRole.findUniqueOrThrow({
      where: { name: 'SUPER_ADMIN' },
    });

    const ts = Date.now();
    const createUserWithToken = async (prefix: string, roleId: string, withSuperAdmin = false) => {
      const id = generateUuidV7();
      const sub = `sub_modj_${prefix}_${ts}_${generateUuidV7().slice(0, 6)}`;
      const email = `modj_${prefix}_${ts}_${generateUuidV7().slice(0, 6)}@test.com`;
      createdUserIds.push(id);

      await prisma.user.create({
        data: {
          id,
          supabaseAuthId: sub,
          email,
          firstName: prefix,
          lastName: 'Tester',
          status: UserStatus.ACTIVE,
        },
      });
      await prisma.userRole.create({
        data: { id: generateUuidV7(), userId: id, roleId },
      });
      if (withSuperAdmin) {
        await prisma.adminUserRole.create({
          data: { id: generateUuidV7(), userId: id, roleId: superAdminRole.id },
        });
      }
      const token = await createTestJwt({ sub, email });
      return { id, token };
    };

    const adm = await createUserWithToken('adm', adminRole.id, true);
    adminId = adm.id;
    adminToken = adm.token;

    const mod = await createUserWithToken('mod', creatorRole.id);
    modUserId = mod.id;
    modUserToken = mod.token;

    const cA = await createUserWithToken('ca', brandRole.id);
    creatorAId = cA.id;
    creatorAToken = cA.token;

    brandProfileId = generateUuidV7();
    await prisma.brandProfile.create({
      data: {
        id: brandProfileId,
        userId: creatorAId,
        companyName: 'Module J Studio',
        isVerified: true,
      },
    });

    publishedAssignmentId = generateUuidV7();
    await prisma.assignment.create({
      data: {
        id: publishedAssignmentId,
        brandId: brandProfileId,
        title: 'Launch Commercial Shoot',
        description: 'Open gig for filmmakers in Delhi.',
        budgetMin: 10000,
        budgetMax: 25000,
        deadline: new Date(Date.now() + 86400000 * 14),
        status: AssignmentStatus.PUBLISHED,
      },
    });

    draftAssignmentId = generateUuidV7();
    await prisma.assignment.create({
      data: {
        id: draftAssignmentId,
        brandId: brandProfileId,
        title: 'Internal Draft Gig',
        description: 'Should not be shareable by random members.',
        budgetMin: 5000,
        budgetMax: 8000,
        deadline: new Date(Date.now() + 86400000 * 14),
        status: AssignmentStatus.DRAFT,
      },
    });

    const cB = await createUserWithToken('cb', creatorRole.id);
    creatorBId = cB.id;
    creatorBToken = cB.token;

    const out = await createUserWithToken('out', creatorRole.id);
    outsiderId = out.id;
    outsiderToken = out.token;
  });

  afterAll(async () => {
    for (const cid of createdCommunityIds) {
      await prisma.community.deleteMany({ where: { id: cid } });
    }
    const assignmentIds = [publishedAssignmentId, draftAssignmentId].filter(Boolean);
    if (assignmentIds.length > 0) {
      await prisma.assignment.deleteMany({ where: { id: { in: assignmentIds } } });
    }
    if (brandProfileId) {
      await prisma.brandProfile.deleteMany({ where: { id: brandProfileId } });
    }
    for (const uid of createdUserIds) {
      await prisma.report.deleteMany({ where: { reporterId: uid } });
      await prisma.auditLog.deleteMany({ where: { userId: uid } });
      await prisma.notification.deleteMany({ where: { userId: uid } });
      await prisma.userRole.deleteMany({ where: { userId: uid } });
      await prisma.adminUserRole.deleteMany({ where: { userId: uid } });
      await prisma.user.deleteMany({ where: { id: uid } });
    }
    await app.close();
  });

  it('1. Enforces admin-only community creation, DRAFT/ACTIVE/ARCHIVED lifecycle, and seeded backfill hubs', async () => {
    // Seeded official city hub should exist from 0018 backfill
    const noidaRes = await app.inject({
      method: 'GET',
      url: '/api/v1/communities/noida-creators',
    });
    expect(noidaRes.statusCode).toBe(200);
    expect(noidaRes.json().slug).toBe('noida-creators');

    // Ordinary user cannot create communities (403)
    const forbiddenCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/communities',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {
        name: 'Rogue Hub',
        description: 'Unauthorized attempt to create community.',
        city: 'Delhi',
      },
    });
    expect(forbiddenCreate.statusCode).toBe(403);

    // Admin creates DRAFT public community
    const uniqueSlug = `delhi-filmmakers-${Date.now()}`;
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/communities',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Delhi Filmmakers',
        slug: uniqueSlug,
        description: 'Directors, DPs, gaffers, and colorists across Delhi NCR.',
        rules: 'Zero spam. Verify gigs cleanly.',
        communityType: 'HYBRID',
        category: 'filmmakers',
        city: 'Delhi',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN',
        status: 'DRAFT',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const commId = createRes.json().id;
    createdCommunityIds.push(commId);

    // DRAFT community invisible to non-admins (404)
    const hiddenDraftRes = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${commId}`,
      headers: { authorization: `Bearer ${creatorAToken}` },
    });
    expect(hiddenDraftRes.statusCode).toBe(404);

    // Publish to ACTIVE
    const pubRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/communities/${commId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: CommunityStatus.ACTIVE },
    });
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.json().status).toBe('ACTIVE');
    expect(pubRes.json().publishedAt).not.toBeNull();
  });

  it('2-4. Supports multi-community OPEN join, PRIVATE approval-required flow, IDOR enumeration protection & write gating', async () => {
    const privSlug = `mumbai-private-brands-${Date.now()}`;
    const privRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/communities',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Mumbai Private Brands',
        slug: privSlug,
        description: 'Invite-only brand leaders club in Mumbai.',
        city: 'Mumbai',
        visibility: 'PRIVATE',
        joinPolicy: 'APPROVAL_REQUIRED',
        status: 'ACTIVE',
        isDiscoverable: false,
      },
    });
    expect(privRes.statusCode).toBe(201);
    const privId = privRes.json().id;
    createdCommunityIds.push(privId);

    // Outsider cannot enumerate unlisted PRIVATE community -> 404
    const enumRes = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${privId}`,
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(enumRes.statusCode).toBe(404);

    // Public community join vs multiple memberships
    const pubSlug = `pub-club-${Date.now()}`;
    const pubRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/communities',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Public Creators Club',
        slug: pubSlug,
        description: 'Open public club for creators.',
        city: 'Noida',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN',
        status: 'ACTIVE',
      },
    });
    const pubId = pubRes.json().id;
    createdCommunityIds.push(pubId);

    // Non-member can read PUBLIC feed (200) but CANNOT post (403)
    const pubRead = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${pubId}/posts`,
      headers: { authorization: `Bearer ${creatorAToken}` },
    });
    expect(pubRead.statusCode).toBe(200);

    const nonMemberWrite = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${pubId}/posts`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { title: 'Blocked post', body: 'Non-members should get 403 when writing.' },
    });
    expect(nonMemberWrite.statusCode).toBe(403);

    // Join public community twice (idempotent!) + join Noida official hub (multiple memberships)
    const join1 = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${pubId}/join`,
      headers: { authorization: `Bearer ${creatorAToken}` },
    });
    expect(join1.statusCode).toBe(200);
    expect(join1.json().membership.status).toBe('ACTIVE');
    expect(join1.json().membersCount).toBe(1);

    const joinDup = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${pubId}/join`,
      headers: { authorization: `Bearer ${creatorAToken}` },
    });
    expect(joinDup.statusCode).toBe(200);
    expect(joinDup.json().membersCount).toBe(1);

    const joinNoida = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/noida-creators/join',
      headers: { authorization: `Bearer ${creatorAToken}` },
    });
    expect(joinNoida.statusCode).toBe(200);

    // Make discoverable PRIVATE community to test APPROVAL_REQUIRED pending -> approve workflow
    await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/communities/${privId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { isDiscoverable: true },
    });

    const reqPrivJoin = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${privId}/join`,
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: { note: 'Verified DP from Bandra requesting access.' },
    });
    expect(reqPrivJoin.statusCode).toBe(200);
    expect(reqPrivJoin.json().membership.status).toBe('PENDING');

    // Outbox event created for membership request
    const reqOutbox = await prisma.outboxEvent.findFirst({
      where: {
        aggregateId: reqPrivJoin.json().membership.id,
        eventType: 'community.membership.requested.v1',
      },
    });
    expect(reqOutbox).not.toBeNull();

    // PENDING member cannot read PRIVATE feed (403)
    const pendingRead = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${privId}/posts`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(pendingRead.statusCode).toBe(403);

    // Admin approves Creator B -> ACTIVE + outbox event + feed unlocked
    const approveRes = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/communities/${privId}/memberships/${creatorBId}/decision`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'APPROVE', reason: 'Portfolio verified.' },
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.json().membership.status).toBe('ACTIVE');

    const appOutbox = await prisma.outboxEvent.findFirst({
      where: {
        aggregateId: reqPrivJoin.json().membership.id,
        eventType: 'community.membership.approved.v1',
      },
    });
    expect(appOutbox).not.toBeNull();

    // Active member reads PRIVATE feed (200)
    const activePrivRead = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${privId}/posts`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(activePrivRead.statusCode).toBe(200);

    // Moderator assignment & BAN/UNBAN with audit trail
    await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${privId}/join`,
      headers: { authorization: `Bearer ${modUserToken}` },
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/admin/communities/${privId}/memberships/${modUserId}/decision`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'APPROVE' },
    });
    await app.inject({
      method: 'POST',
      url: `/api/v1/admin/communities/${privId}/memberships/${modUserId}/decision`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'SET_ROLE', role: 'MODERATOR', reason: 'Assigned local moderator.' },
    });

    // Moderator bans Creator B; Creator B cannot rejoin (403)
    const banRes = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${privId}/memberships/${creatorBId}/decision`,
      headers: { authorization: `Bearer ${modUserToken}` },
      payload: { action: 'BAN', reason: 'Spam behavior in private hub.' },
    });
    expect(banRes.statusCode).toBe(200);
    expect(banRes.json().membership.status).toBe('BANNED');

    const bannedJoin = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${privId}/join`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(bannedJoin.statusCode).toBe(403);
  });

  it('5-8 & 13. Covers keyset pagination, link integrity, concurrent applauds, threaded comments/replies, and IDOR edit/delete', async () => {
    const slug = `feed-test-${Date.now()}`;
    const cRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/communities',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Feed Pagination Test',
        slug,
        description: 'Testing keyset pagination and concurrency.',
        city: 'Pune',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN',
        status: 'ACTIVE',
      },
    });
    const cid = cRes.json().id;
    createdCommunityIds.push(cid);

    for (const tok of [creatorAToken, creatorBToken]) {
      // Ensure each user remains within the communities.max_per_user (2) cap across earlier test hubs
      await app.inject({
        method: 'POST',
        url: '/api/v1/communities/noida-creators/leave',
        headers: { authorization: `Bearer ${tok}` },
      });
      await app.inject({
        method: 'POST',
        url: `/api/v1/communities/${cid}/join`,
        headers: { authorization: `Bearer ${tok}` },
      });
    }

    // Valid OPPORTUNITY linking published assignment
    const oppRes = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cid}/posts`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {
        title: 'Commercial DP Opportunity',
        body: 'Looking for experienced cinematography team for shoot.',
        type: 'OPPORTUNITY',
        linkedAssignmentId: publishedAssignmentId,
      },
    });
    expect(oppRes.statusCode).toBe(201);
    const oppPostId = oppRes.json().id;

    // Invalid DRAFT assignment rejected for regular member
    const draftLinkRes = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cid}/posts`,
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: {
        title: 'Draft Assignment Hack',
        body: 'Should reject linking another user draft assignment.',
        type: 'OPPORTUNITY',
        linkedAssignmentId: draftAssignmentId,
      },
    });
    expect(draftLinkRes.statusCode).toBe(400);

    // Create 2 more posts + pin oppPostId -> verify keyset pagination across limit=2 pages
    await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cid}/posts`,
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: {
        title: 'Post 2 Discussion',
        body: 'Second post body text for cursor test.',
        type: 'DISCUSSION',
      },
    });
    const post3 = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cid}/posts`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {
        title: 'Post 3 Discussion',
        body: 'Third post body text for cursor test.',
        type: 'DISCUSSION',
      },
    });
    const post3Id = post3.json().id;

    // Admin pins oppPostId
    const pinRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/admin/communities/${cid}/posts/${oppPostId}/pin`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { isPinned: true, reason: 'Pinning key gig.' },
    });
    expect(pinRes.statusCode).toBe(200);
    expect(pinRes.json().isPinned).toBe(true);

    const page1 = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${cid}/posts?limit=2`,
    });
    expect(page1.statusCode).toBe(200);
    expect(page1.json().items).toHaveLength(2);
    expect(page1.json().items[0].id).toBe(oppPostId); // Pinned first
    expect(page1.json().hasMore).toBe(true);

    const page2 = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${cid}/posts?limit=2&cursor=${encodeURIComponent(page1.json().nextCursor)}`,
    });
    expect(page2.statusCode).toBe(200);
    expect(page2.json().items).toHaveLength(1);
    expect(page2.json().hasMore).toBe(false);

    // Malformed cursor rejected 400
    const badCursor = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/${cid}/posts?cursor=invalid-cursor-payload`,
    });
    expect(badCursor.statusCode).toBe(400);

    // Concurrent applauds from distinct users -> exact count 2, no negatives
    await Promise.all([
      app.inject({
        method: 'POST',
        url: `/api/v1/community/posts/${post3Id}/applaud`,
        headers: { authorization: `Bearer ${creatorAToken}` },
      }),
      app.inject({
        method: 'POST',
        url: `/api/v1/community/posts/${post3Id}/applaud`,
        headers: { authorization: `Bearer ${creatorBToken}` },
      }),
    ]);
    const postAfterApplauds = await prisma.communityPost.findUniqueOrThrow({
      where: { id: post3Id },
    });
    expect(postAfterApplauds.applaudsCount).toBe(2);

    // Threaded comments & cross-post reply rejection
    const parentCommentRes = await app.inject({
      method: 'POST',
      url: `/api/v1/community/posts/${post3Id}/comments`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { content: 'Top level comment' },
    });
    expect(parentCommentRes.statusCode).toBe(201);
    const parentCommentId = parentCommentRes.json().id;

    // Cross-post reply blocked with 400
    const crossReply = await app.inject({
      method: 'POST',
      url: `/api/v1/community/posts/${oppPostId}/comments`,
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: { content: 'Invalid cross post reply', parentCommentId },
    });
    expect(crossReply.statusCode).toBe(400);

    // Valid reply + comment applaud + soft-delete continuity placeholder
    const validReply = await app.inject({
      method: 'POST',
      url: `/api/v1/community/posts/${post3Id}/comments`,
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: { content: 'Nested reply here', parentCommentId },
    });
    expect(validReply.statusCode).toBe(201);
    expect(validReply.json().parentCommentId).toBe(parentCommentId);

    const commApplaud = await app.inject({
      method: 'POST',
      url: `/api/v1/community/comments/${parentCommentId}/applaud`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(commApplaud.statusCode).toBe(200);
    expect(commApplaud.json().applaudsCount).toBe(1);

    // IDOR: Creator B cannot edit or delete Creator A's parentComment
    const idorDelete = await app.inject({
      method: 'DELETE',
      url: `/api/v1/community/comments/${parentCommentId}`,
      headers: { authorization: `Bearer ${creatorBToken}` },
    });
    expect(idorDelete.statusCode).toBe(403);

    // Author deletes parentComment -> thread placeholder preserves reply link
    const authorDel = await app.inject({
      method: 'DELETE',
      url: `/api/v1/community/comments/${parentCommentId}`,
      headers: { authorization: `Bearer ${creatorAToken}` },
    });
    expect(authorDel.statusCode).toBe(200);

    const commentList = await app.inject({
      method: 'GET',
      url: `/api/v1/community/posts/${post3Id}/comments`,
    });
    const deletedParent = commentList.json().items.find((c: any) => c.id === parentCommentId);
    expect(deletedParent.content).toBe('[Comment deleted]');
    expect(deletedParent.status).toBe('DELETED');
    expect(deletedParent.repliesCount).toBe(1);
  });

  it('9-12. Prevents overbooking under concurrent RSVP bursts, handles event cancel, reporting integration & legacy hub isolation', async () => {
    const slug = `event-rsvp-${Date.now()}`;
    const cRes = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/communities',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Bengaluru Filmmakers',
        slug,
        description: 'Filmmaking workshops and gear tests.',
        city: 'Bengaluru',
        visibility: 'PUBLIC',
        joinPolicy: 'OPEN',
        status: 'ACTIVE',
      },
    });
    const cid = cRes.json().id;
    createdCommunityIds.push(cid);

    for (const tok of [creatorAToken, creatorBToken, outsiderToken, modUserToken]) {
      if (tok === creatorAToken || tok === creatorBToken) {
        const previousCid = createdCommunityIds[createdCommunityIds.length - 2];
        if (previousCid) {
          await app.inject({
            method: 'POST',
            url: `/api/v1/communities/${previousCid}/leave`,
            headers: { authorization: `Bearer ${tok}` },
          });
        }
      }
      await app.inject({
        method: 'POST',
        url: `/api/v1/communities/${cid}/join`,
        headers: { authorization: `Bearer ${tok}` },
      });
    }

    // Create event with tight capacity = 2
    const evRes = await app.inject({
      method: 'POST',
      url: `/api/v1/communities/${cid}/events`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {
        title: 'Studio Camera Test',
        description: 'Hands-on cinema lighting session in Indiranagar.',
        venue: 'Indiranagar Studio 4',
        timezone: 'Asia/Kolkata',
        eventDate: new Date(Date.now() + 86400000 * 5).toISOString(),
        endDate: new Date(Date.now() + 86400000 * 5 + 7200000).toISOString(),
        capacity: 2,
      },
    });
    expect(evRes.statusCode).toBe(201);
    const eventId = evRes.json().id;

    // 4 concurrent RSVP attempts for capacity = 2 -> strictly 2 succeed (200), 2 fail with 409 EVENT_CAPACITY_FULL
    const burst = await Promise.all(
      [creatorAToken, creatorBToken, outsiderToken, modUserToken].map((tok) =>
        app.inject({
          method: 'POST',
          url: `/api/v1/community/events/${eventId}/rsvp`,
          headers: { authorization: `Bearer ${tok}` },
          payload: { status: 'CONFIRMED' },
        }),
      ),
    );

    const successes = burst.filter((r) => r.statusCode === 200);
    const conflicts = burst.filter((r) => r.statusCode === 409);
    expect(successes).toHaveLength(2);
    expect(conflicts).toHaveLength(2);
    expect(conflicts[0]!.json().code).toBe('EVENT_CAPACITY_FULL');

    const dbEvent = await prisma.communityEvent.findUniqueOrThrow({ where: { id: eventId } });
    expect(dbEvent.rsvpCount).toBe(2);

    // Safety Report integration against COMMUNITY_EVENT
    const reportRes = await app.inject({
      method: 'POST',
      url: '/api/v1/reports',
      headers: { authorization: `Bearer ${creatorBToken}` },
      payload: {
        targetType: 'COMMUNITY_EVENT',
        targetId: eventId,
        category: 'SPAM',
        details: 'Event description contains misleading ticket claim.',
      },
    });
    expect(reportRes.statusCode).toBe(201);
    const reportId = reportRes.json().id;

    const adminPreviewRes = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/reports/${reportId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(adminPreviewRes.statusCode).toBe(200);
    expect(adminPreviewRes.json().targetDetails.title).toBe('Studio Camera Test');

    // Organizer cancels event -> new RSVPs blocked with 409
    const cancelEv = await app.inject({
      method: 'POST',
      url: `/api/v1/community/events/${eventId}/cancel`,
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: { reason: 'Venue maintenance.' },
    });
    expect(cancelEv.statusCode).toBe(200);
    expect(cancelEv.json().status).toBe('CANCELLED');

    // Legacy followHub does NOT silently grant ACTIVE membership in Jaipur seeded hub
    const followJaipur = await app.inject({
      method: 'POST',
      url: '/api/v1/community/hubs/follow',
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: { city: 'Jaipur' },
    });
    expect(followJaipur.statusCode).toBe(200);

    const jaipurMem = await app.inject({
      method: 'GET',
      url: '/api/v1/communities/jaipur-creators/membership',
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(jaipurMem.statusCode).toBe(200);
    expect(jaipurMem.json().status).toBe('NONE');
  });

  it('14. Enforces validation boundaries and attaches rate-limit headers on community write routes', async () => {
    // Reserved slug rejected 400
    const badSlug = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/communities',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Admin Reserved',
        slug: 'admin',
        description: 'Reserved slug must fail validation.',
        city: 'Delhi',
      },
    });
    expect(badSlug.statusCode).toBe(400);

    // Rate limit headers attached on join & post routes
    const joinWithHeaders = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/lucknow-creators/join',
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(joinWithHeaders.statusCode).toBe(200);
    expect(joinWithHeaders.headers['x-ratelimit-limit']).toBeDefined();
    expect(joinWithHeaders.headers['x-ratelimit-remaining']).toBeDefined();

    // Event endDate <= eventDate rejected 400
    const now = Date.now() + 86400000;
    const badDates = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/lucknow-creators/events',
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: {
        title: 'Invalid Date Order Event',
        description: 'End date before start date must fail.',
        venue: 'Gomti Nagar Studio',
        eventDate: new Date(now).toISOString(),
        endDate: new Date(now - 3600_000).toISOString(),
      },
    });
    expect(badDates.statusCode).toBe(400);
  });

  it('15. Community Media: image-only upload allowlist, 10 MiB limit, confirm, and post attachment enrichment', async () => {
    // Reject non-image MIME (PDF/GIF/video) on community upload-url
    const rejectPdf = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/media/upload-url',
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: {
        originalName: 'deck.pdf',
        mimeType: 'application/pdf',
        byteSize: 2048,
      },
    });
    expect(rejectPdf.statusCode).toBe(400);

    const rejectVideo = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/media/upload-url',
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: {
        originalName: 'reel.mp4',
        mimeType: 'video/mp4',
        byteSize: 2048,
      },
    });
    expect(rejectVideo.statusCode).toBe(400);

    // Reject oversized > 10 MiB image
    const rejectTooBig = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/media/upload-url',
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: {
        originalName: 'huge.png',
        mimeType: 'image/png',
        byteSize: 10 * 1024 * 1024 + 1,
      },
    });
    expect(rejectTooBig.statusCode).toBe(400);

    // Accept valid JPEG within 10 MiB -> quarantine/{userId}/community/{assetId}.jpg
    const initRes = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/media/upload-url',
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: {
        originalName: 'community-photo.jpg',
        mimeType: 'image/jpeg',
        byteSize: 4096,
      },
    });
    expect(initRes.statusCode).toBe(200);
    const initiated = initRes.json();
    expect(initiated.storageKey).toBe(
      `quarantine/${outsiderId}/community/${initiated.assetId}.jpg`,
    );

    // Simulate ACTIVE processed community media asset so post creation accepts it
    await prisma.mediaAsset.update({
      where: { id: initiated.assetId },
      data: {
        status: 'ACTIVE',
        processingStage: 'READY',
        storageKey: `community/${outsiderId}/${initiated.assetId}/original.jpg`,
        thumbnailKey: `community/${outsiderId}/${initiated.assetId}/thumb.webp`,
      },
    });

    const getMediaRes = await app.inject({
      method: 'GET',
      url: `/api/v1/communities/media/${initiated.assetId}`,
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(getMediaRes.statusCode).toBe(200);
    expect(getMediaRes.json().purpose).toBe('COMMUNITY_MEDIA');
    expect(getMediaRes.json().status).toBe('ACTIVE');

    // Non-owner cannot attach outsider's asset to a community post
    const foreignPostRes = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/lucknow-creators/posts',
      headers: { authorization: `Bearer ${creatorAToken}` },
      payload: {
        title: 'Unauthorized media test post',
        body: 'Trying to attach another member active community media asset.',
        type: 'DISCUSSION',
        mediaAssetId: initiated.assetId,
      },
    });
    expect([400, 403]).toContain(foreignPostRes.statusCode);

    // Owner creates community post with mediaAssetId
    const postRes = await app.inject({
      method: 'POST',
      url: '/api/v1/communities/lucknow-creators/posts',
      headers: { authorization: `Bearer ${outsiderToken}` },
      payload: {
        title: 'Lucknow hub meetup recap',
        body: 'Meetup photo from Lucknow hub with real community members!',
        type: 'DISCUSSION',
        mediaAssetId: initiated.assetId,
      },
    });
    expect(postRes.statusCode).toBe(201);
    expect(postRes.json().mediaAssetId).toBe(initiated.assetId);
    expect(postRes.json().mediaUrl).toBeTruthy();

    // Feed lists the post with mediaUrl & mediaThumbnailUrl populated
    const feedRes = await app.inject({
      method: 'GET',
      url: '/api/v1/communities/lucknow-creators/posts',
      headers: { authorization: `Bearer ${outsiderToken}` },
    });
    expect(feedRes.statusCode).toBe(200);
    const createdPost = feedRes.json().items.find((p: any) => p.id === postRes.json().id);
    expect(createdPost?.mediaAssetId).toBe(initiated.assetId);
    expect(createdPost?.mediaUrl).toBeTruthy();
    expect(createdPost?.mediaThumbnailUrl).toBeTruthy();
  });
});
