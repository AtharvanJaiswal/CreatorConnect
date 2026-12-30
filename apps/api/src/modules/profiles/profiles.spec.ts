import { describe, expect, it, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getPrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { buildApp } from '../../app.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';
import { mediaService } from '../media/media.service.js';
import { MockStorageService } from '../media/storage.service.js';

describe('Profiles Domain Integration Tests', () => {
  let app: FastifyInstance;
  const prisma = getPrismaClient();

  let creatorUserId: string;
  let creatorToken: string;

  let brandUserId: string;
  let brandToken: string;

  let proUserId: string;
  let proToken: string;

  let podcasterUserId: string;
  let podcasterToken: string;

  let activeCategoryId: string;
  let inactiveCategoryId: string;
  let activeSkillId: string;

  beforeAll(async () => {
    const testKeySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(testKeySet);

    app = await buildApp();
    await app.ready();

    // Create taxonomy entries
    activeCategoryId = generateUuidV7();
    await prisma.category.create({
      data: {
        id: activeCategoryId,
        slug: `active-cat-${Date.now()}`,
        name: 'Active Category',
        isActive: true,
      },
    });

    inactiveCategoryId = generateUuidV7();
    await prisma.category.create({
      data: {
        id: inactiveCategoryId,
        slug: `inactive-cat-${Date.now()}`,
        name: 'Inactive Category',
        isActive: false,
      },
    });

    activeSkillId = generateUuidV7();
    await prisma.skill.create({
      data: {
        id: activeSkillId,
        slug: `skill-${Date.now()}`,
        name: 'TypeScript',
        isActive: true,
      },
    });

    // Create users
    creatorUserId = generateUuidV7();
    creatorToken = await createTestJwt({
      sub: `sub_creator_${Date.now()}_${generateUuidV7()}`,
      email: `creator_${Date.now()}_${generateUuidV7()}@test.com`,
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

    brandUserId = generateUuidV7();
    brandToken = await createTestJwt({
      sub: `sub_brand_${Date.now()}_${generateUuidV7()}`,
      email: `brand_${Date.now()}_${generateUuidV7()}@test.com`,
    });
    const decodedBrand: any = await defaultJwtVerifier.verifyToken(brandToken);
    await prisma.user.create({
      data: {
        id: brandUserId,
        supabaseAuthId: decodedBrand.sub,
        email: decodedBrand.email,
        status: 'ACTIVE',
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: 'BRAND' },
                create: { id: generateUuidV7(), name: 'BRAND' },
              },
            },
          },
        },
      },
    });

    proUserId = generateUuidV7();
    proToken = await createTestJwt({
      sub: `sub_pro_${Date.now()}_${generateUuidV7()}`,
      email: `pro_${Date.now()}_${generateUuidV7()}@test.com`,
    });
    const decodedPro: any = await defaultJwtVerifier.verifyToken(proToken);
    await prisma.user.create({
      data: {
        id: proUserId,
        supabaseAuthId: decodedPro.sub,
        email: decodedPro.email,
        status: 'ACTIVE',
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: 'PROFESSIONAL' },
                create: { id: generateUuidV7(), name: 'PROFESSIONAL' },
              },
            },
          },
        },
      },
    });

    podcasterUserId = generateUuidV7();
    podcasterToken = await createTestJwt({
      sub: `sub_pod_${Date.now()}_${generateUuidV7()}`,
      email: `pod_${Date.now()}_${generateUuidV7()}@test.com`,
    });
    const decodedPod: any = await defaultJwtVerifier.verifyToken(podcasterToken);
    await prisma.user.create({
      data: {
        id: podcasterUserId,
        supabaseAuthId: decodedPod.sub,
        email: decodedPod.email,
        status: 'ACTIVE',
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: 'PODCASTER' },
                create: { id: generateUuidV7(), name: 'PODCASTER' },
              },
            },
          },
        },
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows CREATOR to update creator profile with active categories', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/creator',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        tagline: 'Leading Tech & Design Creator',
        bio: 'Creating videos on software and modern tech.',
        locationCountry: 'IN',
        locationCity: 'Bengaluru',
        startingRate: 50000,
        categoryIds: [activeCategoryId],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.tagline).toBe('Leading Tech & Design Creator');
    expect(body.completionScore).toBeGreaterThanOrEqual(80);
    expect(body.categories[0].id).toBe(activeCategoryId);
  });

  it('rejects inactive taxonomy category when updating creator profile', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/creator',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        tagline: 'Tech Creator',
        categoryIds: [inactiveCategoryId],
      },
    });

    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.code).toBe('INACTIVE_TAXONOMY_ENTRY');
  });

  it('prohibits CREATOR from mutating BRAND profile (role protection)', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/brand',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        companyName: 'Creator Pretending to be Brand',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = res.json();
    expect(body.code).toBe('AUTH_INSUFFICIENT_ROLE');
  });

  it('enforces visibility isolation: PRIVATE profile returns 403 to non-owner', async () => {
    // Creator marks profile PRIVATE
    await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/creator',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: { visibility: 'PRIVATE' },
    });

    // Brand attempts to read creator profile directly
    const res = await app.inject({
      method: 'GET',
      url: `/api/v1/profiles/creator/${creatorUserId}`,
      headers: { authorization: `Bearer ${brandToken}` },
    });

    expect(res.statusCode).toBe(403);
  });

  it('allows user to configure skills with SkillProficiency enum', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/v1/profiles/skills',
      headers: { authorization: `Bearer ${creatorToken}` },
      payload: {
        skills: [{ skillId: activeSkillId, proficiency: 'EXPERT' }],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body[0].skillId).toBe(activeSkillId);
    expect(body[0].proficiency).toBe('EXPERT');
  });

  describe('PATCH-like Profile Update Semantics (Phase C)', () => {
    it('preserves omitted fields when performing partial updates on CREATOR profile', async () => {
      // 1. Initial full creation
      const initialRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/creator',
        headers: { authorization: `Bearer ${creatorToken}` },
        payload: {
          tagline: 'Initial Creator Tagline',
          bio: 'Initial Bio Content',
          locationCity: 'Bengaluru',
          locationCountry: 'IN',
          startingRate: 50000,
          visibility: 'PUBLIC',
        },
      });
      expect(initialRes.statusCode).toBe(200);
      const initial = initialRes.json();
      expect(initial.tagline).toBe('Initial Creator Tagline');
      expect(initial.bio).toBe('Initial Bio Content');
      expect(initial.locationCity).toBe('Bengaluru');

      // 2. Partial update: ONLY provide new tagline
      const patchRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/creator',
        headers: { authorization: `Bearer ${creatorToken}` },
        payload: {
          tagline: 'Updated Creator Tagline Only',
        },
      });
      expect(patchRes.statusCode).toBe(200);
      const patched = patchRes.json();

      // Tagline was updated
      expect(patched.tagline).toBe('Updated Creator Tagline Only');
      // Omitted fields were NOT cleared or overwritten
      expect(patched.bio).toBe('Initial Bio Content');
      expect(patched.locationCity).toBe('Bengaluru');
      expect(patched.locationCountry).toBe('IN');
      expect(patched.startingRate).toBe(50000);
      expect(patched.visibility).toBe('PUBLIC');
    });

    it('preserves omitted fields when performing partial updates on PROFESSIONAL profile', async () => {
      // 1. Initial setup
      const initialRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/professional',
        headers: { authorization: `Bearer ${proToken}` },
        payload: {
          headline: 'Senior Sound Designer & Mixer',
          bio: 'Decade of post-production audio engineering.',
          dayRate: 75000,
          yearsExperience: 10,
          locationCity: 'Mumbai',
          locationCountry: 'IN',
          equipmentList: ['ProTools HD', 'Genelec 8040'],
          visibility: 'PUBLIC',
        },
      });
      expect(initialRes.statusCode).toBe(200);
      const initial = initialRes.json();
      expect(initial.headline).toBe('Senior Sound Designer & Mixer');
      expect(initial.dayRate).toBe(75000);

      // 2. Partial update: only headline and dayRate
      const patchRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/professional',
        headers: { authorization: `Bearer ${proToken}` },
        payload: {
          headline: 'Lead Audio Director',
        },
      });
      expect(patchRes.statusCode).toBe(200);
      const patched = patchRes.json();

      expect(patched.headline).toBe('Lead Audio Director');
      // Omitted fields remain intact
      expect(patched.bio).toBe('Decade of post-production audio engineering.');
      expect(patched.dayRate).toBe(75000);
      expect(patched.yearsExperience).toBe(10);
      expect(patched.locationCity).toBe('Mumbai');
      expect(patched.equipmentList).toEqual(['ProTools HD', 'Genelec 8040']);
    });

    it('preserves omitted fields when performing partial updates on BRAND profile', async () => {
      // 1. Initial setup
      const initialRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/brand',
        headers: { authorization: `Bearer ${brandToken}` },
        payload: {
          companyName: 'Acme Media Labs',
          industry: 'Film Production',
          bio: 'Independent storytelling and documentary production.',
          websiteUrl: 'https://acmemedia.example.com',
          companySize: '11-50',
          visibility: 'PUBLIC',
        },
      });
      expect(initialRes.statusCode).toBe(200);
      const initial = initialRes.json();
      expect(initial.companyName).toBe('Acme Media Labs');
      expect(initial.industry).toBe('Film Production');

      // 2. Partial update: only update industry
      const patchRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/brand',
        headers: { authorization: `Bearer ${brandToken}` },
        payload: {
          companyName: 'Acme Media Labs',
          industry: 'Commercial & Advertising',
        },
      });
      expect(patchRes.statusCode).toBe(200);
      const patched = patchRes.json();

      expect(patched.industry).toBe('Commercial & Advertising');
      expect(patched.companyName).toBe('Acme Media Labs');
      // Omitted fields remain intact
      expect(patched.bio).toBe('Independent storytelling and documentary production.');
      expect(patched.websiteUrl).toBe('https://acmemedia.example.com');
      expect(patched.companySize).toBe('11-50');
    });

    it('preserves omitted fields when performing partial updates on PODCASTER profile', async () => {
      // 1. Initial setup
      const initialRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/podcaster',
        headers: { authorization: `Bearer ${podcasterToken}` },
        payload: {
          podcastName: 'The Creative Frontier',
          description: 'Weekly deep dives with top creators.',
          rssFeedUrl: 'https://feeds.example.com/creative-frontier',
          guestGuidelines: 'Seeking tech and media visionaries.',
          visibility: 'PUBLIC',
        },
      });
      expect(initialRes.statusCode).toBe(200);
      const initial = initialRes.json();
      expect(initial.podcastName).toBe('The Creative Frontier');
      expect(initial.rssFeedUrl).toBe('https://feeds.example.com/creative-frontier');

      // 2. Partial update: only description
      const patchRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/podcaster',
        headers: { authorization: `Bearer ${podcasterToken}` },
        payload: {
          podcastName: 'The Creative Frontier',
          description: 'Updated weekly deep dive descriptions.',
        },
      });
      expect(patchRes.statusCode).toBe(200);
      const patched = patchRes.json();

      expect(patched.description).toBe('Updated weekly deep dive descriptions.');
      // Omitted fields remain intact
      expect(patched.rssFeedUrl).toBe('https://feeds.example.com/creative-frontier');
      expect(patched.guestGuidelines).toBe('Seeking tech and media visionaries.');
    });
  });

  describe('Creator & Brand Profiles — Dedicated /me, Diagnostics, Audit & Public Read Model', () => {
    it('retrieves current authenticated creator profile via /creator/me', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/profiles/creator/me',
        headers: { authorization: `Bearer ${creatorToken}` },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.userId).toBe(creatorUserId);
      expect(body.tagline).toBeDefined();
    });

    it('retrieves creator profile completion diagnostics and validation recommendations', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/profiles/creator/completion',
        headers: { authorization: `Bearer ${creatorToken}` },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.completionScore).toBeGreaterThanOrEqual(0);
      expect(body.completionScore).toBeLessThanOrEqual(100);
      expect(Array.isArray(body.completedSections)).toBe(true);
      expect(Array.isArray(body.missingSections)).toBe(true);
      expect(Array.isArray(body.sectionBreakdown)).toBe(true);
      expect(Array.isArray(body.validationTips)).toBe(true);

      const taglineSec = body.sectionBreakdown.find((s: any) => s.section === 'tagline');
      expect(taglineSec).toBeDefined();
      expect(taglineSec.isComplete).toBe(true);
    });

    it('retrieves current authenticated brand profile via /brand/me', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/profiles/brand/me',
        headers: { authorization: `Bearer ${brandToken}` },
      });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.userId).toBe(brandUserId);
      expect(body.companyName).toBe('Acme Media Labs');
    });

    it('records audit log on brand profile update and exposes via /brand/audit', async () => {
      // 1. Update brand profile
      const updateRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/brand',
        headers: { authorization: `Bearer ${brandToken}` },
        payload: {
          companyName: 'Acme Media Labs International',
          industry: 'Global Media & Film',
        },
      });
      expect(updateRes.statusCode).toBe(200);

      // 2. Query audit logs
      const auditRes = await app.inject({
        method: 'GET',
        url: '/api/v1/profiles/brand/audit',
        headers: { authorization: `Bearer ${brandToken}` },
      });

      expect(auditRes.statusCode).toBe(200);
      const logs = auditRes.json();
      expect(Array.isArray(logs)).toBe(true);
      expect(logs.length).toBeGreaterThan(0);
      expect(logs[0].entity).toBe('BrandProfile');
      expect(logs[0].action).toBe('BRAND_PROFILE_UPDATED');
      expect(logs[0].metadata.companyName).toBe('Acme Media Labs International');

      // 3. Seed an audit entry with sensitive metadata keys and confirm sanitization
      const sensitiveAuditId = generateUuidV7();
      await prisma.auditLog.create({
        data: {
          id: sensitiveAuditId,
          userId: brandUserId,
          action: 'BRAND_PROFILE_UPDATED',
          entity: 'BrandProfile',
          entityId: bodyIdFromBrandProfile(logs[0].entityId),
          metadata: {
            companyName: 'Sanitized Lab',
            apiSecret: 'super-secret-value',
            dbUrl: 'postgresql://admin:pass@db.internal:5432/prod',
          },
        },
      });
      try {
        const sanitizedRes = await app.inject({
          method: 'GET',
          url: '/api/v1/profiles/brand/audit',
          headers: { authorization: `Bearer ${brandToken}` },
        });
        expect(sanitizedRes.statusCode).toBe(200);
        const match = sanitizedRes
          .json()
          .find((entry: { id: string }) => entry.id === sensitiveAuditId);
        expect(match).toBeDefined();
        expect(match.metadata.companyName).toBe('Sanitized Lab');
        expect(match.metadata.apiSecret).toBe('[REDACTED]');
        expect(match.metadata.dbUrl).toBe('[REDACTED_CONNECTION_STRING]');
      } finally {
        await prisma.auditLog.deleteMany({ where: { id: sensitiveAuditId } });
      }
    });

    function bodyIdFromBrandProfile(id: string | null): string | null {
      return id;
    }

    it('retrieves public creator profile with strict allowlist (zero email/phone/sub leakage)', async () => {
      // Ensure profile is PUBLIC
      await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/creator',
        headers: { authorization: `Bearer ${creatorToken}` },
        payload: { visibility: 'PUBLIC' },
      });

      // Anonymous / public GET
      const publicRes = await app.inject({
        method: 'GET',
        url: `/api/v1/profiles/public/creator/${creatorUserId}`,
      });

      expect(publicRes.statusCode).toBe(200);
      const publicProfile = publicRes.json();

      // Check expected public fields
      expect(publicProfile.id).toBeDefined();
      expect(publicProfile.displayName).toBeDefined();
      expect(publicProfile.tagline).toBeDefined();
      expect(publicProfile.bio).toBeDefined();
      expect(publicProfile.locationCountry).toBe('IN');
      expect(Array.isArray(publicProfile.categories)).toBe(true);
      expect(Array.isArray(publicProfile.skills)).toBe(true);
      expect(Array.isArray(publicProfile.portfolio)).toBe(true);

      // STRICT PRIVACY ALLOWLIST ASSERTIONS:
      // Must NOT leak user email, phone, supabaseAuthId, or internal audit fields
      expect((publicProfile as any).email).toBeUndefined();
      expect((publicProfile as any).phone).toBeUndefined();
      expect((publicProfile as any).supabaseAuthId).toBeUndefined();
      expect((publicProfile as any).completionScore).toBeUndefined();
      expect((publicProfile as any).deletedAt).toBeUndefined();
      expect((publicProfile as any).userId).toBeUndefined();
    });

    it('retrieves public brand profile with strict allowlist', async () => {
      const publicRes = await app.inject({
        method: 'GET',
        url: `/api/v1/profiles/public/brand/${brandUserId}`,
      });

      expect(publicRes.statusCode).toBe(200);
      const publicBrand = publicRes.json();

      expect(publicBrand.id).toBeDefined();
      expect(publicBrand.companyName).toBe('Acme Media Labs International');
      expect(publicBrand.industry).toBe('Global Media & Film');

      // STRICT PRIVACY ALLOWLIST ASSERTIONS:
      expect((publicBrand as any).email).toBeUndefined();
      expect((publicBrand as any).phone).toBeUndefined();
      expect((publicBrand as any).supabaseAuthId).toBeUndefined();
      expect((publicBrand as any).userId).toBeUndefined();
      expect((publicBrand as any).deletedAt).toBeUndefined();
    });

    it('enforces privacy protections: PRIVATE creator profile returns 404 to anonymous callers', async () => {
      // Set to PRIVATE
      await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/creator',
        headers: { authorization: `Bearer ${creatorToken}` },
        payload: { visibility: 'PRIVATE' },
      });

      // Anonymous request returns 404 (does not leak resource existence)
      const anonymousRes = await app.inject({
        method: 'GET',
        url: `/api/v1/profiles/public/creator/${creatorUserId}`,
      });
      expect(anonymousRes.statusCode).toBe(404);

      // Other user returns 404
      const otherUserRes = await app.inject({
        method: 'GET',
        url: `/api/v1/profiles/public/creator/${creatorUserId}`,
        headers: { authorization: `Bearer ${brandToken}` },
      });
      expect(otherUserRes.statusCode).toBe(404);

      // Restore to PUBLIC
      await app.inject({
        method: 'PUT',
        url: '/api/v1/profiles/creator',
        headers: { authorization: `Bearer ${creatorToken}` },
        payload: { visibility: 'PUBLIC' },
      });
    });

    it('supports full PROFILE_BANNER upload-url -> confirm -> read -> delete protection -> detach lifecycle', async () => {
      const prevStorage = (mediaService as any).storage;
      const mockStorage = new MockStorageService();
      (mediaService as any).storage = mockStorage;

      try {
        // 1. Rejects non-image MIME and oversized > 8 MiB banner
        const badMime = await app.inject({
          method: 'POST',
          url: '/api/v1/profiles/banner/upload-url',
          headers: { authorization: `Bearer ${creatorToken}` },
          payload: {
            originalName: 'banner.pdf',
            mimeType: 'application/pdf',
            byteSize: 2048,
          },
        });
        expect(badMime.statusCode).toBe(400);

        const oversized = await app.inject({
          method: 'POST',
          url: '/api/v1/profiles/banner/upload-url',
          headers: { authorization: `Bearer ${creatorToken}` },
          payload: {
            originalName: 'banner.jpg',
            mimeType: 'image/jpeg',
            byteSize: 8 * 1024 * 1024 + 1,
          },
        });
        expect(oversized.statusCode).toBe(400);

        // 2. Initiate valid PROFILE_BANNER upload
        const pngHeader = Buffer.from([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
          0x52,
        ]);
        const initRes = await app.inject({
          method: 'POST',
          url: '/api/v1/profiles/banner/upload-url',
          headers: { authorization: `Bearer ${creatorToken}` },
          payload: {
            originalName: 'cover.png',
            mimeType: 'image/png',
            byteSize: pngHeader.length,
          },
        });
        expect(initRes.statusCode).toBe(200);
        const initiated = initRes.json();
        expect(initiated.purpose).toBe('PROFILE_BANNER');
        expect(initiated.storageKey).toBe(
          `quarantine/${creatorUserId}/banner/${initiated.assetId}.png`,
        );

        // Seed quarantined object in mock storage & confirm upload
        mockStorage.objects.set(initiated.storageKey, {
          buffer: pngHeader,
          contentType: 'image/png',
        });
        const confirmRes = await app.inject({
          method: 'POST',
          url: `/api/v1/profiles/banner/${initiated.assetId}/confirm`,
          headers: { authorization: `Bearer ${creatorToken}` },
          payload: {},
        });
        expect(confirmRes.statusCode).toBe(200);
        expect(confirmRes.json().status).toBe('PENDING_SCAN');

        // 3. Simulate worker promotion to ACTIVE + atomic user.bannerMediaAssetId bind
        const promotedOriginal = `profiles/${creatorUserId}/banner/${initiated.assetId}/original.png`;
        const promotedBanner = `profiles/${creatorUserId}/banner/${initiated.assetId}/banner.webp`;
        const promotedThumb = `profiles/${creatorUserId}/banner/${initiated.assetId}/thumb.webp`;
        await prisma.$transaction([
          prisma.mediaAsset.update({
            where: { id: initiated.assetId },
            data: {
              status: 'ACTIVE',
              processingStage: 'READY',
              storageKey: promotedOriginal,
              previewKey: promotedBanner,
              thumbnailKey: promotedThumb,
              width: 1600,
              height: 400,
            },
          }),
          prisma.user.update({
            where: { id: creatorUserId },
            data: { bannerMediaAssetId: initiated.assetId },
          }),
        ]);

        // 4. Verify signed bannerUrl & bannerMediaAssetId on /users/me, /profiles/creator/me, public profile & /media/:id
        const meUserRes = await app.inject({
          method: 'GET',
          url: '/api/v1/users/me',
          headers: { authorization: `Bearer ${creatorToken}` },
        });
        expect(meUserRes.statusCode).toBe(200);
        expect(meUserRes.json().bannerMediaAssetId).toBe(initiated.assetId);
        expect(meUserRes.json().bannerUrl).toContain('banner.webp');

        const creatorMeRes = await app.inject({
          method: 'GET',
          url: '/api/v1/profiles/creator/me',
          headers: { authorization: `Bearer ${creatorToken}` },
        });
        expect(creatorMeRes.statusCode).toBe(200);
        expect(creatorMeRes.json().bannerMediaAssetId).toBe(initiated.assetId);
        expect(creatorMeRes.json().bannerUrl).toContain('banner.webp');

        const publicCreatorRes = await app.inject({
          method: 'GET',
          url: `/api/v1/profiles/public/creator/${creatorUserId}`,
        });
        expect(publicCreatorRes.statusCode).toBe(200);
        expect(publicCreatorRes.json().bannerMediaAssetId).toBe(initiated.assetId);
        expect(publicCreatorRes.json().bannerUrl).toContain('banner.webp');

        const getAssetRes = await app.inject({
          method: 'GET',
          url: `/api/v1/media/${initiated.assetId}`,
          headers: { authorization: `Bearer ${brandToken}` },
        });
        expect(getAssetRes.statusCode).toBe(200);
        expect(getAssetRes.json().previewUrl).toContain('banner.webp');

        // 5. Direct DELETE /api/v1/media/:id must be blocked while bound as active banner
        const blockedDelete = await app.inject({
          method: 'DELETE',
          url: `/api/v1/media/${initiated.assetId}`,
          headers: { authorization: `Bearer ${creatorToken}` },
        });
        expect(blockedDelete.statusCode).toBe(409);

        // 6. DELETE /api/v1/profiles/banner detaches bannerMediaAssetId & soft-deletes asset
        const detachRes = await app.inject({
          method: 'DELETE',
          url: '/api/v1/profiles/banner',
          headers: { authorization: `Bearer ${creatorToken}` },
        });
        expect(detachRes.statusCode).toBe(200);
        expect(detachRes.json()).toEqual({
          deleted: true,
          mediaId: initiated.assetId,
          bannerMediaAssetId: null,
          bannerUrl: null,
        });

        const creatorAfterDelete = await app.inject({
          method: 'GET',
          url: '/api/v1/profiles/creator/me',
          headers: { authorization: `Bearer ${creatorToken}` },
        });
        expect(creatorAfterDelete.statusCode).toBe(200);
        expect(creatorAfterDelete.json().bannerMediaAssetId).toBeNull();
        expect(creatorAfterDelete.json().bannerUrl).toBeNull();
      } finally {
        (mediaService as any).storage = prevStorage;
      }
    });
  });
});
