import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getPrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { buildApp } from '../../app.js';
import { entitlementService } from '../entitlements/index.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';

describe('Portfolio Domain Integration Tests', () => {
  let app: FastifyInstance;
  const prisma = getPrismaClient();

  let creatorUserId: string;
  let creatorToken: string;
  let otherUserId: string;
  let otherToken: string;

  let quarantinedAssetId: string;
  let activeAssetId: string;

  beforeAll(async () => {
    const testKeySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(testKeySet);

    app = await buildApp();
    await app.ready();

    creatorUserId = generateUuidV7();
    creatorToken = await createTestJwt({
      sub: `sub_c_${generateUuidV7().replace(/-/g, '')}`,
      email: `c_${generateUuidV7().replace(/-/g, '')}@test.com`,
    });
    const decodedCreator: any = await defaultJwtVerifier.verifyToken(creatorToken);
    await prisma.user.create({
      data: {
        id: creatorUserId,
        supabaseAuthId: decodedCreator.sub,
        email: decodedCreator.email,
        status: 'ACTIVE',
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: 'CREATOR' },
                create: { id: generateUuidV7(), name: 'CREATOR' },
              },
            },
          },
        },
      },
    });

    otherUserId = generateUuidV7();
    otherToken = await createTestJwt({
      sub: `sub_o_${generateUuidV7().replace(/-/g, '')}`,
      email: `o_${generateUuidV7().replace(/-/g, '')}@test.com`,
    });
    const decodedOther: any = await defaultJwtVerifier.verifyToken(otherToken);
    await prisma.user.create({
      data: {
        id: otherUserId,
        supabaseAuthId: decodedOther.sub,
        email: decodedOther.email,
        status: 'ACTIVE',
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: 'CREATOR' },
                create: { id: generateUuidV7(), name: 'CREATOR' },
              },
            },
          },
        },
      },
    });

    // Create a quarantined asset
    quarantinedAssetId = generateUuidV7();
    await prisma.mediaAsset.create({
      data: {
        id: quarantinedAssetId,
        userId: creatorUserId,
        storageKey: `quarantine/${creatorUserId}/${quarantinedAssetId}.png`,
        originalName: 'draft.png',
        mimeType: 'image/png',
        byteSize: 100,
        mediaType: 'IMAGE',
        status: 'QUARANTINED',
      },
    });

    // Create an active asset
    activeAssetId = generateUuidV7();
    await prisma.mediaAsset.create({
      data: {
        id: activeAssetId,
        userId: creatorUserId,
        storageKey: `public-assets/${creatorUserId}/${activeAssetId}.png`,
        originalName: 'final.png',
        mimeType: 'image/png',
        byteSize: 200,
        mediaType: 'IMAGE',
        status: 'ACTIVE',
      },
    });

    // Grant unlimited portfolio items override to test users when entitlement definitions are seeded
    const portfolioQuotaFeature = await prisma.featureDefinition.findUnique({
      where: { key: 'creator.portfolio_max_items' },
    });
    if (portfolioQuotaFeature) {
      for (const uid of [creatorUserId, otherUserId]) {
        await prisma.userEntitlementOverride.upsert({
          where: {
            userId_featureKey: {
              userId: uid,
              featureKey: 'creator.portfolio_max_items',
            },
          },
          update: {
            value: '-1',
            expiresAt: null,
            reason: 'Portfolio integration suite unlimited items override',
          },
          create: {
            id: generateUuidV7(),
            userId: uid,
            featureKey: 'creator.portfolio_max_items',
            value: '-1',
            reason: 'Portfolio integration suite unlimited items override',
            grantedBy: uid,
          },
        });
        await entitlementService.invalidateUserCache(uid);
      }
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates a new portfolio item for authenticated creator', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        title: 'Brand Campaign 2026',
        description: 'Multi-episode YouTube documentary series.',
        externalUrl: 'https://youtube.com/watch?v=123',
        displayOrder: 1,
        visibility: 'PUBLIC',
        tags: ['Documentary', 'Editing'],
      },
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.title).toBe('Brand Campaign 2026');
    expect(body.displayOrder).toBe(1);
  });

  it('prohibits attaching QUARANTINED media asset to portfolio item', async () => {
    const itemRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Item for Quarantine Test' },
    });
    const itemId = itemRes.json().id;

    const attachRes = await app.inject({
      method: 'POST',
      url: `/api/v1/portfolio/items/${itemId}/media`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { mediaAssetId: quarantinedAssetId },
    });

    expect(attachRes.statusCode).toBe(400);
    expect(attachRes.json().code).toBe('INVALID_MEDIA_STATE');
  });

  it('attaches ACTIVE media asset and rejects duplicate attachment with 409 Conflict', async () => {
    const itemRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Item for Duplicate Test' },
    });
    const itemId = itemRes.json().id;

    // First attachment succeeds
    const attach1 = await app.inject({
      method: 'POST',
      url: `/api/v1/portfolio/items/${itemId}/media`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { mediaAssetId: activeAssetId, displayOrder: 0, caption: 'Main Shot' },
    });
    expect(attach1.statusCode).toBe(201);

    // Duplicate attachment of same media asset rejected with 409
    const attach2 = await app.inject({
      method: 'POST',
      url: `/api/v1/portfolio/items/${itemId}/media`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { mediaAssetId: activeAssetId },
    });
    expect(attach2.statusCode).toBe(409);
    expect(attach2.json().code).toBe('CONFLICT');
  });

  it('prevents IDOR: user cannot edit or delete another user portfolio item', async () => {
    const itemRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Creator Protected Item' },
    });
    const itemId = itemRes.json().id;

    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/portfolio/items/${itemId}`,
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { title: 'Hacked Title' },
    });
    expect(updateRes.statusCode).toBe(403);

    const deleteRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/portfolio/items/${itemId}`,
      headers: { authorization: `Bearer ${otherToken}` },
    });
    expect(deleteRes.statusCode).toBe(403);
  });

  it('rejects cross-portfolio media reorder attempts and prevents partial mutation (Phase E)', async () => {
    // 1. User A (creator) creates Portfolio A and attaches MediaLink A
    const itemARes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Portfolio A' },
    });
    const portfolioAId = itemARes.json().id;

    const mediaLinkARes = await app.inject({
      method: 'POST',
      url: `/api/v1/portfolio/items/${portfolioAId}/media`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { mediaAssetId: activeAssetId, displayOrder: 0, caption: 'Media A' },
    });
    const mediaLinkAId = mediaLinkARes.json().id;

    // 2. User B (otherUser) creates an active asset, Portfolio B, and attaches MediaLink B
    const assetBId = generateUuidV7();
    await prisma.mediaAsset.create({
      data: {
        id: assetBId,
        userId: otherUserId,
        storageKey: `public-assets/${otherUserId}/${assetBId}.png`,
        originalName: 'other.png',
        mimeType: 'image/png',
        byteSize: 300,
        mediaType: 'IMAGE',
        status: 'ACTIVE',
      },
    });

    const itemBRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { title: 'Portfolio B' },
    });
    const portfolioBId = itemBRes.json().id;

    const mediaLinkBRes = await app.inject({
      method: 'POST',
      url: `/api/v1/portfolio/items/${portfolioBId}/media`,
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { mediaAssetId: assetBId, displayOrder: 0, caption: 'Media B' },
    });
    const mediaLinkBId = mediaLinkBRes.json().id;

    // 3. User A attempts to reorder Portfolio A while maliciously including MediaLink B from Portfolio B
    const attackRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/portfolio/items/${portfolioAId}/media/reorder`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        items: [
          { id: mediaLinkAId, displayOrder: 10 },
          { id: mediaLinkBId, displayOrder: 20 },
        ],
      },
    });

    // Must be rejected
    expect(attackRes.statusCode).toBe(403);

    // Verify Portfolio B remains completely unchanged in DB
    const linkBInDb = await prisma.portfolioMedia.findUnique({
      where: { id: mediaLinkBId },
    });
    expect(linkBInDb).not.toBeNull();
    expect(linkBInDb!.displayOrder).toBe(0);
    expect(linkBInDb!.portfolioItemId).toBe(portfolioBId);

    // Verify Portfolio A did NOT suffer partial mutation (atomic rollback)
    const linkAInDb = await prisma.portfolioMedia.findUnique({
      where: { id: mediaLinkAId },
    });
    expect(linkAInDb).not.toBeNull();
    expect(linkAInDb!.displayOrder).toBe(0);
  });

  it('reorders portfolio items atomically for the authenticated creator', async () => {
    // Create two items
    const item1Res = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Order Item 1', displayOrder: 0 },
    });
    const item1Id = item1Res.json().id;

    const item2Res = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Order Item 2', displayOrder: 1 },
    });
    const item2Id = item2Res.json().id;

    // Reorder them
    const reorderRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/portfolio/items/reorder',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        items: [
          { id: item1Id, displayOrder: 10 },
          { id: item2Id, displayOrder: 20 },
        ],
      },
    });
    expect(reorderRes.statusCode).toBe(204);

    // Verify in DB
    const item1 = await prisma.portfolioItem.findUnique({ where: { id: item1Id } });
    const item2 = await prisma.portfolioItem.findUnique({ where: { id: item2Id } });
    expect(item1?.displayOrder).toBe(10);
    expect(item2?.displayOrder).toBe(20);
  });

  it('prevents IDOR: rejects portfolio items reorder containing items of another user', async () => {
    const creatorItemRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Creator Reorder Item' },
    });
    const creatorItemId = creatorItemRes.json().id;

    const otherItemRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${otherToken}` },
      payload: { title: 'Other Reorder Item' },
    });
    const otherItemId = otherItemRes.json().id;

    // Creator attempts to reorder while including other user's item
    const attackRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/portfolio/items/reorder',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        items: [
          { id: creatorItemId, displayOrder: 1 },
          { id: otherItemId, displayOrder: 2 },
        ],
      },
    });
    expect(attackRes.statusCode).toBe(403);
  });

  it('detaches media asset from owned portfolio item and rejects unauthorized detachment', async () => {
    const itemRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'Item for Detach Test' },
    });
    const itemId = itemRes.json().id;

    // Attach active asset
    await app.inject({
      method: 'POST',
      url: `/api/v1/portfolio/items/${itemId}/media`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { mediaAssetId: activeAssetId },
    });

    // Other user attempts to detach -> 403 Forbidden
    const unauthRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/portfolio/items/${itemId}/media/${activeAssetId}`,
      headers: { authorization: `Bearer ${otherToken}` },
    });
    expect(unauthRes.statusCode).toBe(403);

    // Owner detaches -> 204 No Content
    const detachRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/portfolio/items/${itemId}/media/${activeAssetId}`,
      headers: { authorization: `Bearer ${creatorToken}` },
    });
    expect(detachRes.statusCode).toBe(204);

    // Verify link removed in DB
    const link = await prisma.portfolioMedia.findUnique({
      where: {
        portfolioItemId_mediaAssetId: {
          portfolioItemId: itemId,
          mediaAssetId: activeAssetId,
        },
      },
    });
    expect(link).toBeNull();
  });

  it('validates externalUrl schemes on create/update (accepts https/http, rejects blob/javascript/data/file with 400) and resolves signed URLs on creator profile', async () => {
    for (const badUrl of [
      'blob:http://localhost:8081/15eadfb7-54d5-4427-a2ec-bcc66e5d72f1',
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
    ]) {
      const badCreate = await app.inject({
        method: 'POST',
        url: '/api/v1/portfolio/items',
        headers: { authorization: `Bearer ${creatorToken}` },
        payload: { title: 'Invalid External Link', externalUrl: badUrl },
      });
      expect(badCreate.statusCode).toBe(400);
    }

    const okCreate = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        title: 'Google Drive Showcase',
        externalUrl: 'https://drive.google.com/drive/folders/abc123',
        visibility: 'PUBLIC',
      },
    });
    expect(okCreate.statusCode).toBe(201);
    const createdId = okCreate.json().id;
    expect(okCreate.json().externalUrl).toBe('https://drive.google.com/drive/folders/abc123');

    const badUpdate = await app.inject({
      method: 'PUT',
      url: `/api/v1/portfolio/items/${createdId}`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { externalUrl: 'blob:http://localhost:8081/abc' },
    });
    expect(badUpdate.statusCode).toBe(400);

    const okHttpUpdate = await app.inject({
      method: 'PUT',
      url: `/api/v1/portfolio/items/${createdId}`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { externalUrl: 'http://portfolio.example.com/reel' },
    });
    expect(okHttpUpdate.statusCode).toBe(200);
    expect(okHttpUpdate.json().externalUrl).toBe('http://portfolio.example.com/reel');

    // Attach active S3-backed media to another public item and verify GET /profiles/public/creator/:id returns both
    const s3PortfolioItem = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { title: 'S3 Portfolio Item', visibility: 'PUBLIC' },
    });
    expect(s3PortfolioItem.statusCode).toBe(201);

    await app.inject({
      method: 'POST',
      url: `/api/v1/portfolio/items/${s3PortfolioItem.json().id}/media`,
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { mediaAssetId: activeAssetId },
    });

    await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/creator',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { tagline: 'Filmmaker & Editor', visibility: 'PUBLIC' },
    });

    const publicProfileRes = await app.inject({
      method: 'GET',
      url: `/api/v1/profiles/public/creator/${creatorUserId}`,
    });
    expect(publicProfileRes.statusCode).toBe(200);
    const portfolioList = publicProfileRes.json().portfolio;
    const extEntry = portfolioList.find((p: any) => p.id === createdId);
    const mediaEntry = portfolioList.find((p: any) => p.id === s3PortfolioItem.json().id);
    expect(extEntry?.externalUrl).toBe('http://portfolio.example.com/reel');
    expect(mediaEntry?.media?.[0]?.mediaAsset?.url).toContain('expires=900');
  });

  it('enforces creator.portfolio_max_items entitlement quota when limit is reached', async () => {
    const portfolioQuotaFeature = await prisma.featureDefinition.findUnique({
      where: { key: 'creator.portfolio_max_items' },
    });
    if (!portfolioQuotaFeature) return;

    const quotaUserId = generateUuidV7();
    const quotaToken = await createTestJwt({
      sub: `sub_q_${generateUuidV7().replace(/-/g, '')}`,
      email: `q_${generateUuidV7().replace(/-/g, '')}@test.com`,
    });
    const decodedQuota: any = await defaultJwtVerifier.verifyToken(quotaToken);
    await prisma.user.create({
      data: {
        id: quotaUserId,
        supabaseAuthId: decodedQuota.sub,
        email: decodedQuota.email,
        status: 'ACTIVE',
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: 'CREATOR' },
                create: { id: generateUuidV7(), name: 'CREATOR' },
              },
            },
          },
        },
      },
    });

    await prisma.userEntitlementOverride.create({
      data: {
        id: generateUuidV7(),
        userId: quotaUserId,
        featureKey: 'creator.portfolio_max_items',
        value: '1',
        reason: 'Verify portfolio item quota gate enforcement',
        grantedBy: quotaUserId,
      },
    });
    await entitlementService.invalidateUserCache(quotaUserId);

    const firstRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${quotaToken}` },
      payload: { title: 'Allowed Portfolio Item' },
    });
    expect(firstRes.statusCode).toBe(201);

    const blockedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/portfolio/items',
      headers: { authorization: `Bearer ${quotaToken}` },
      payload: { title: 'Over-Quota Portfolio Item' },
    });
    expect(blockedRes.statusCode).toBe(403);
    expect(blockedRes.json().code).toBe('ENTITLEMENT_REQUIRED');
  });
});
