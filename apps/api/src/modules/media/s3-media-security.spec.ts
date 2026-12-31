import crypto from 'node:crypto';
import { describe, expect, it, beforeAll, afterAll, beforeEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { getPrismaClient, RoleType, UserStatus } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import { buildApp } from '../../app.js';
import { defaultJwtVerifier } from '../../services/jwt-verifier.js';
import { redisCache } from '../../services/redis-cache.js';
import { createTestJwt, createTestKeySet } from '../../../../../tests/fixtures/auth-test-helper.js';
import { mediaService } from './media.service.js';
import {
  buildAwsS3ClientConfig,
  createStorageProvider,
  MockStorageService,
  R2StorageProvider,
  S3StorageProvider,
  withFullJitterBackoff,
} from './storage.service.js';
import { startLocalS3TestServer } from '../../../../../tests/fixtures/s3-test-server.js';

describe('S3 Media Upload, Privacy, Authorization & Security Suite', () => {
  let app: FastifyInstance;
  const prisma = getPrismaClient();
  const mockStorage = new MockStorageService();

  let creatorAId: string;
  let creatorAToken: string;
  let creatorBId: string;
  let creatorBToken: string;
  let suspendedUserId: string;
  let suspendedToken: string;

  beforeAll(async () => {
    const testKeySet = await createTestKeySet();
    defaultJwtVerifier.setKeySet(testKeySet);

    (mediaService as any).storage = mockStorage;
    app = await buildApp();
    await app.ready();

    // User A (CREATOR, ACTIVE)
    creatorAId = generateUuidV7();
    const subA = `sub_s3_a_${Date.now()}_${generateUuidV7()}`;
    creatorAToken = await createTestJwt({ sub: subA, email: `s3_a_${Date.now()}@test.com` });
    await prisma.user.create({
      data: {
        id: creatorAId,
        supabaseAuthId: subA,
        email: `s3_a_${Date.now()}@test.com`,
        status: UserStatus.ACTIVE,
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: RoleType.CREATOR },
                create: { id: generateUuidV7(), name: RoleType.CREATOR },
              },
            },
          },
        },
      },
    });

    // User B (CREATOR, ACTIVE)
    creatorBId = generateUuidV7();
    const subB = `sub_s3_b_${Date.now()}_${generateUuidV7()}`;
    creatorBToken = await createTestJwt({ sub: subB, email: `s3_b_${Date.now()}@test.com` });
    await prisma.user.create({
      data: {
        id: creatorBId,
        supabaseAuthId: subB,
        email: `s3_b_${Date.now()}@test.com`,
        status: UserStatus.ACTIVE,
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: RoleType.CREATOR },
                create: { id: generateUuidV7(), name: RoleType.CREATOR },
              },
            },
          },
        },
      },
    });

    // Suspended user
    suspendedUserId = generateUuidV7();
    const subSusp = `sub_s3_susp_${Date.now()}_${generateUuidV7()}`;
    suspendedToken = await createTestJwt({ sub: subSusp, email: `s3_susp_${Date.now()}@test.com` });
    await prisma.user.create({
      data: {
        id: suspendedUserId,
        supabaseAuthId: subSusp,
        email: `s3_susp_${Date.now()}@test.com`,
        status: UserStatus.ACTIVE,
        userRoles: {
          create: {
            id: generateUuidV7(),
            role: {
              connectOrCreate: {
                where: { name: RoleType.CREATOR },
                create: { id: generateUuidV7(), name: RoleType.CREATOR },
              },
            },
          },
        },
      },
    });
  });

  beforeEach(() => {
    (mediaService as any).storage = mockStorage;
    mockStorage.objects.clear();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('1. Storage Provider Abstraction & Fail-Closed Configuration', () => {
    it('fails closed when S3_BUCKET or AWS_REGION is missing and omits static credentials on default ECS chain', () => {
      const prevBucket = process.env.S3_BUCKET;
      const prevAwsBucket = process.env.AWS_S3_BUCKET;
      const prevR2Bucket = process.env.R2_BUCKET_NAME;
      const prevRegion = process.env.AWS_REGION;
      const prevS3Region = process.env.S3_REGION;
      try {
        delete process.env.S3_BUCKET;
        delete process.env.AWS_S3_BUCKET;
        delete process.env.R2_BUCKET_NAME;
        delete process.env.AWS_REGION;
        delete process.env.S3_REGION;

        expect(() => new S3StorageProvider()).toThrow(/S3_BUCKET/);
        expect(() => buildAwsS3ClientConfig({ bucket: 'cc-prod-media' })).toThrow(/AWS_REGION/);
      } finally {
        if (prevBucket !== undefined) process.env.S3_BUCKET = prevBucket;
        if (prevAwsBucket !== undefined) process.env.AWS_S3_BUCKET = prevAwsBucket;
        if (prevR2Bucket !== undefined) process.env.R2_BUCKET_NAME = prevR2Bucket;
        if (prevRegion !== undefined) process.env.AWS_REGION = prevRegion;
        if (prevS3Region !== undefined) process.env.S3_REGION = prevS3Region;
      }

      const prodCfg = buildAwsS3ClientConfig({
        bucket: 'creatorconnect-prod-media',
        region: 'ap-south-1',
      });
      expect(prodCfg.config.forcePathStyle).toBe(false);
      expect(prodCfg.config.credentials).toBeUndefined();

      const minioCfg = buildAwsS3ClientConfig({
        bucket: 'creatorconnect-dev-media',
        region: 'ap-south-1',
        endpoint: 'http://127.0.0.1:9000',
        accessKeyId: 'minio_local_user',
        secretAccessKey: 'minio_local_password',
      });
      expect(minioCfg.config.forcePathStyle).toBe(true);
      expect(minioCfg.config.endpoint).toBe('http://127.0.0.1:9000');
    });

    it('preserves R2StorageProvider fail-closed config and blocks MOCK in production', () => {
      expect(
        () => new R2StorageProvider({ endpoint: 'https://r2.example.com', bucket: 'r2-bkt' }),
      ).toThrow(/R2_ENDPOINT/);

      const prevEnv = process.env.NODE_ENV;
      try {
        process.env.NODE_ENV = 'production';
        expect(() => createStorageProvider('MOCK')).toThrow(/prohibited in production/);
      } finally {
        process.env.NODE_ENV = prevEnv;
      }
    });
  });

  describe('2. Initiation Validation, Identity Mapping & Key Safety', () => {
    it('rejects unauthenticated requests, path traversal, MIME spoofing, and oversized avatars', async () => {
      const unauth = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        payload: {
          originalName: 'avatar.png',
          mimeType: 'image/png',
          byteSize: 1024,
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(unauth.statusCode).toBe(401);

      const traversal = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: '../etc/passwd.png',
          mimeType: 'image/png',
          byteSize: 1024,
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(traversal.statusCode).toBe(400);

      const extMismatch = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'shell.html',
          mimeType: 'image/png',
          byteSize: 1024,
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(extMismatch.statusCode).toBe(400);

      const videoAsAvatar = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'clip.mp4',
          mimeType: 'video/mp4',
          byteSize: 1024,
          mediaType: 'VIDEO',
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(videoAsAvatar.statusCode).toBe(400);

      const videoMp4Chat = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'clip.mp4',
          mimeType: 'video/mp4',
          byteSize: 1024,
          purpose: 'CHAT_ATTACHMENT',
        },
      });
      expect(videoMp4Chat.statusCode).toBe(400);
      expect(videoMp4Chat.json().detail).toContain('Only images (JPG, PNG, WebP) and documents');

      const videoWebmChat = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'clip.webm',
          mimeType: 'video/webm',
          byteSize: 1024,
          purpose: 'CHAT_ATTACHMENT',
        },
      });
      expect(videoWebmChat.statusCode).toBe(400);
      expect(videoWebmChat.json().detail).toContain('Only images (JPG, PNG, WebP) and documents');

      const audioRejected = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'voice.mp3',
          mimeType: 'audio/mpeg',
          byteSize: 2048,
          purpose: 'CHAT_ATTACHMENT',
        },
      });
      expect(audioRejected.statusCode).toBe(400);

      const zipRejected = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'archive.zip',
          mimeType: 'application/zip',
          byteSize: 2048,
          purpose: 'PORTFOLIO_IMAGE',
        },
      });
      expect(zipRejected.statusCode).toBe(400);

      const gifRejected = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'reaction.gif',
          mimeType: 'image/gif',
          byteSize: 2048,
          purpose: 'CHAT_ATTACHMENT',
        },
      });
      expect(gifRejected.statusCode).toBe(400);

      const chatWebpOk = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'storyboard.webp',
          mimeType: 'image/webp',
          byteSize: 2048,
          purpose: 'CHAT_ATTACHMENT',
        },
      });
      expect(chatWebpOk.statusCode).toBe(200);

      const chatPdfOk = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'brief.pdf',
          mimeType: 'application/pdf',
          byteSize: 4096,
          purpose: 'CHAT_ATTACHMENT',
        },
      });
      expect(chatPdfOk.statusCode).toBe(200);

      const okOversizedAvatar = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'oversized_to_compress.png',
          mimeType: 'image/png',
          byteSize: 6 * 1024 * 1024,
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(okOversizedAvatar.statusCode).toBe(200);

      const tooBigAvatar = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'huge.png',
          mimeType: 'image/png',
          byteSize: 26 * 1024 * 1024,
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(tooBigAvatar.statusCode).toBe(400);
    });

    it('rejects initiating upload for another user portfolio (IDOR) and avoids PII in keys', async () => {
      const portfolioB = await prisma.portfolioItem.create({
        data: {
          id: generateUuidV7(),
          userId: creatorBId,
          title: 'B Secret Showcase',
          visibility: 'PRIVATE',
        },
      });

      const idorInit = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'shot.webp',
          mimeType: 'image/webp',
          byteSize: 1024,
          purpose: 'PORTFOLIO_IMAGE',
          portfolioId: portfolioB.id,
        },
      });
      expect(idorInit.statusCode).toBe(403);

      const okInit = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'john_doe_avatar.png',
          mimeType: 'image/png',
          byteSize: 2048,
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(okInit.statusCode).toBe(200);
      const body = okInit.json();
      expect(body.storageKey).toBe(`quarantine/${creatorAId}/avatar/${body.assetId}.png`);
      expect(body.expiresInSeconds).toBe(300);
      expect(body.storageKey).not.toContain('john_doe');
      expect(body.storageKey).not.toContain('@');
      expect(body.method).toBe('PUT');
      expect(body.requiredHeaders['Content-Type']).toBe('image/png');
    });
  });

  describe('3. Completion Expiry, Empty/Mismatched Objects, Replay, IDOR & Suspension', () => {
    it('rejects empty objects, mismatched byte sizes, mismatched Content-Type, and expired uploads', async () => {
      // Empty 0-byte upload object in storage
      const init1 = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'empty.png',
          mimeType: 'image/png',
          byteSize: 1024,
          purpose: 'PROFILE_AVATAR',
        },
      });
      const b1 = init1.json();
      mockStorage.objects.set(b1.storageKey, { buffer: Buffer.alloc(0), contentType: 'image/png' });
      const res1 = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${b1.uploadId}/complete`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {},
      });
      expect(res1.statusCode).toBe(400);

      // Reusing rejected uploadId fails closed
      const replayRejected = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${b1.uploadId}/complete`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {},
      });
      expect(replayRejected.statusCode).toBe(400);

      // Expired upload session -> 410 UPLOAD_SESSION_EXPIRED
      const init2 = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'expired.png',
          mimeType: 'image/png',
          byteSize: 512,
          purpose: 'PROFILE_AVATAR',
        },
      });
      const b2 = init2.json();
      await prisma.mediaAsset.update({
        where: { id: b2.assetId },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      const resExpired = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${b2.uploadId}/complete`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {},
      });
      expect(resExpired.statusCode).toBe(410);

      // Wrong Content-Type at HeadObject
      const init3 = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'spoof.png',
          mimeType: 'image/png',
          byteSize: 512,
          purpose: 'PROFILE_AVATAR',
        },
      });
      const b3 = init3.json();
      mockStorage.objects.set(b3.storageKey, {
        buffer: Buffer.alloc(512),
        contentType: 'text/html',
      });
      const resMime = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${b3.uploadId}/complete`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {},
      });
      expect(resMime.statusCode).toBe(400);
    });

    it('blocks cross-user IDOR on complete/GET/DELETE and handles suspended user mid-upload', async () => {
      const init = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {
          originalName: 'owned.png',
          mimeType: 'image/png',
          byteSize: 512,
          purpose: 'PORTFOLIO_IMAGE',
        },
      });
      const { uploadId, assetId, storageKey } = init.json();
      const pngSample = Buffer.from(
        '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
        'hex',
      );
      mockStorage.objects.set(storageKey, {
        buffer: Buffer.concat([pngSample, Buffer.alloc(512 - pngSample.length)]),
        contentType: 'image/png',
      });

      // User B tries to complete User A upload -> 403
      const completeIdor = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${uploadId}/complete`,
        headers: { authorization: `Bearer ${creatorBToken}` },
        payload: {},
      });
      expect(completeIdor.statusCode).toBe(403);

      // User A completes cleanly & replayed complete is idempotent
      const completeOk = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${uploadId}/complete`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {},
      });
      expect(completeOk.statusCode).toBe(200);
      expect(completeOk.json().processingStage).toBe('SCANNING');

      const replayOk = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${uploadId}/complete`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: {},
      });
      expect(replayOk.statusCode).toBe(200);

      // User B tries to GET or DELETE User A asset -> 403
      expect(
        (
          await app.inject({
            method: 'GET',
            url: `/api/v1/media/${assetId}`,
            headers: { authorization: `Bearer ${creatorBToken}` },
          })
        ).statusCode,
      ).toBe(403);
      expect(
        (
          await app.inject({
            method: 'DELETE',
            url: `/api/v1/media/${assetId}`,
            headers: { authorization: `Bearer ${creatorBToken}` },
          })
        ).statusCode,
      ).toBe(403);

      // Suspend user mid-upload and verify complete rejects with 403 USER_SUSPENDED
      const initSusp = await app.inject({
        method: 'POST',
        url: '/api/v1/media/uploads/initiate',
        headers: { authorization: `Bearer ${suspendedToken}` },
        payload: {
          originalName: 'susp.png',
          mimeType: 'image/png',
          byteSize: 256,
          purpose: 'PROFILE_AVATAR',
        },
      });
      expect(initSusp.statusCode).toBe(200);
      const updatedSusp = await prisma.user.update({
        where: { id: suspendedUserId },
        data: { status: UserStatus.SUSPENDED },
      });
      await redisCache.invalidateUser(updatedSusp.id, updatedSusp.supabaseAuthId);
      const suspComplete = await app.inject({
        method: 'POST',
        url: `/api/v1/media/uploads/${initSusp.json().uploadId}/complete`,
        headers: { authorization: `Bearer ${suspendedToken}` },
        payload: {},
      });
      expect(suspComplete.statusCode).toBe(403);
      expect(suspComplete.json().code).toBe('USER_SUSPENDED');
    });
  });

  describe('4. Privacy, Portfolio Attachment Lifecycle, Avatar Binding & Legal Hold Deletion', () => {
    it('enforces purpose separation, portfolio privacy, attachment lock on delete, legal hold block, and idempotent DELETE', async () => {
      // Create ACTIVE avatar and ACTIVE portfolio asset
      const avatarId = generateUuidV7();
      await prisma.mediaAsset.create({
        data: {
          id: avatarId,
          userId: creatorAId,
          storageKey: `profiles/${creatorAId}/avatar/${avatarId}/original`,
          originalName: 'avatar.png',
          mimeType: 'image/png',
          byteSize: 1024,
          mediaType: 'IMAGE',
          purpose: 'PROFILE_AVATAR',
          processingStage: 'READY',
          storageProvider: 'MOCK',
          status: 'ACTIVE',
        },
      });

      const portfolioImgId = generateUuidV7();
      await prisma.mediaAsset.create({
        data: {
          id: portfolioImgId,
          userId: creatorAId,
          storageKey: `portfolios/${creatorAId}/library/${portfolioImgId}/original`,
          originalName: 'work.png',
          mimeType: 'image/png',
          byteSize: 2048,
          mediaType: 'IMAGE',
          purpose: 'PORTFOLIO_IMAGE',
          processingStage: 'READY',
          storageProvider: 'MOCK',
          status: 'ACTIVE',
        },
      });

      const portfolioA = await prisma.portfolioItem.create({
        data: {
          id: generateUuidV7(),
          userId: creatorAId,
          title: 'Private Portfolio Item',
          visibility: 'PRIVATE',
        },
      });

      // Purpose isolation: cannot attach PROFILE_AVATAR to portfolio
      const attachAvatarRes = await app.inject({
        method: 'POST',
        url: `/api/v1/portfolio/items/${portfolioA.id}/media`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: { mediaAssetId: avatarId },
      });
      expect(attachAvatarRes.statusCode).toBe(400);

      // Purpose isolation: cannot bind PORTFOLIO_IMAGE as avatarMediaId
      const bindPortfolioAsAvatar = await app.inject({
        method: 'PATCH',
        url: '/api/v1/users/me',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: { avatarMediaId: portfolioImgId },
      });
      expect(bindPortfolioAsAvatar.statusCode).toBe(400);

      // Bind valid PROFILE_AVATAR and verify GET /users/me resolves signed URL
      const bindOk = await app.inject({
        method: 'PATCH',
        url: '/api/v1/users/me',
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: { avatarMediaId: avatarId },
      });
      expect(bindOk.statusCode).toBe(200);
      expect(bindOk.json().avatarUrl).toContain(avatarId);

      // Attach portfolio image while portfolio is PRIVATE -> User B denied 403
      const attachOk = await app.inject({
        method: 'POST',
        url: `/api/v1/portfolio/items/${portfolioA.id}/media`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: { mediaAssetId: portfolioImgId },
      });
      expect(attachOk.statusCode).toBe(201);

      expect(
        (
          await app.inject({
            method: 'GET',
            url: `/api/v1/media/${portfolioImgId}`,
            headers: { authorization: `Bearer ${creatorBToken}` },
          })
        ).statusCode,
      ).toBe(403);

      // Cannot DELETE media while attached to portfolio -> 409 MEDIA_IN_USE
      const delInUse = await app.inject({
        method: 'DELETE',
        url: `/api/v1/media/${portfolioImgId}`,
        headers: { authorization: `Bearer ${creatorAToken}` },
      });
      expect(delInUse.statusCode).toBe(409);

      // Publish portfolio -> User B now gets signed GET URL cleanly
      const publishRes = await app.inject({
        method: 'PUT',
        url: `/api/v1/portfolio/items/${portfolioA.id}`,
        headers: { authorization: `Bearer ${creatorAToken}` },
        payload: { visibility: 'PUBLIC' },
      });
      expect(publishRes.statusCode).toBe(200);

      const getPublicRes = await app.inject({
        method: 'GET',
        url: `/api/v1/media/${portfolioImgId}`,
        headers: { authorization: `Bearer ${creatorBToken}` },
      });
      expect(getPublicRes.statusCode).toBe(200);
      expect(getPublicRes.json().url).toBeTruthy();

      // Legal Hold blocks media deletion -> 409 LEGAL_HOLD_ACTIVE
      await prisma.auditLog.create({
        data: {
          id: generateUuidV7(),
          userId: creatorAId,
          action: 'LEGAL_HOLD_APPLIED',
          entity: 'User',
          entityId: creatorAId,
          metadata: {
            holdId: generateUuidV7(),
            userId: creatorAId,
            reason: 'LITIGATION',
            caseReference: 'CASE-S3-HOLD',
            status: 'ACTIVE',
            notes: 'Hold blocks delete',
            appliedById: creatorAId,
            appliedAt: new Date().toISOString(),
          },
        },
      });

      const delUnderHold = await app.inject({
        method: 'DELETE',
        url: `/api/v1/media/${avatarId}`,
        headers: { authorization: `Bearer ${creatorAToken}` },
      });
      expect(delUnderHold.statusCode).toBe(409);
      expect(delUnderHold.json().code).toBe('LEGAL_HOLD_ACTIVE');

      // Release hold (delete synthetic audit record), detach portfolio media, then delete idempotently
      await prisma.auditLog.deleteMany({
        where: { userId: creatorAId, action: 'LEGAL_HOLD_APPLIED' },
      });
      await app.inject({
        method: 'DELETE',
        url: `/api/v1/portfolio/items/${portfolioA.id}/media/${portfolioImgId}`,
        headers: { authorization: `Bearer ${creatorAToken}` },
      });

      const delOk = await app.inject({
        method: 'DELETE',
        url: `/api/v1/media/${portfolioImgId}`,
        headers: { authorization: `Bearer ${creatorAToken}` },
      });
      expect(delOk.statusCode).toBe(200);
      expect(delOk.json().deleted).toBe(true);

      // Idempotent repeat DELETE
      const delReplay = await app.inject({
        method: 'DELETE',
        url: `/api/v1/media/${portfolioImgId}`,
        headers: { authorization: `Bearer ${creatorAToken}` },
      });
      expect(delReplay.statusCode).toBe(200);
      expect(delReplay.json().deleted).toBe(true);

      // Audit logs must never leak presigned URLs
      const logs = await prisma.auditLog.findMany({
        where: { entity: 'MediaAsset', userId: creatorAId },
      });
      const serialized = JSON.stringify(logs);
      expect(serialized).not.toContain('mock-storage.local/upload');
      expect(serialized).not.toContain('X-Amz-Signature');
    });
  });

  describe('5. Local S3-Compatible HTTP Emulator Real Presigned URL Roundtrip', () => {
    it('mints SigV4 presigned PUT, completes HeadObject, and issues valid presigned GET over HTTP', async () => {
      const s3Server = await startLocalS3TestServer(0);
      try {
        const s3 = new S3StorageProvider({
          endpoint: s3Server.endpoint,
          region: 'ap-south-1',
          bucket: 'creatorconnect-dev-media',
          accessKeyId: 'local_test_key',
          secretAccessKey: 'local_test_secret',
          forcePathStyle: true,
        });
        (mediaService as any).storage = s3;

        const pngBytes = Buffer.from(
          '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
          'hex',
        );
        const sha256 = crypto.createHash('sha256').update(pngBytes).digest('hex');

        const initRes = await app.inject({
          method: 'POST',
          url: '/api/v1/media/uploads/initiate',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {
            originalName: 's3_roundtrip.png',
            mimeType: 'image/png',
            byteSize: pngBytes.length,
            purpose: 'PORTFOLIO_IMAGE',
            checksumSha256: sha256,
          },
        });
        expect(initRes.statusCode).toBe(200);
        const initiated = initRes.json();
        expect(initiated.uploadUrl).toContain(`${s3Server.endpoint}/creatorconnect-dev-media`);

        // Direct HTTP PUT using generated SigV4 URL & requiredHeaders
        const putRes = await fetch(initiated.uploadUrl, {
          method: 'PUT',
          headers: initiated.requiredHeaders,
          body: pngBytes,
        });
        if (!putRes.ok) {
          throw new Error(`Local S3 PUT failed (${putRes.status}): ${await putRes.text()}`);
        }
        expect(putRes.ok).toBe(true);

        // Verify local S3 test server rejects untrusted CORS origins rather than reflecting them with credentials
        const evilCors = await fetch(s3Server.endpoint, {
          method: 'OPTIONS',
          headers: { Origin: 'https://evil.example.com' },
        });
        expect(evilCors.status).toBe(204);
        expect(evilCors.headers.get('access-control-allow-origin')).toBeNull();
        expect(evilCors.headers.get('access-control-allow-credentials')).toBeNull();

        const localCors = await fetch(s3Server.endpoint, {
          method: 'OPTIONS',
          headers: { Origin: 'http://localhost:3000' },
        });
        expect(localCors.status).toBe(204);
        expect(localCors.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
        expect(localCors.headers.get('access-control-allow-credentials')).toBe('true');

        const completeRes = await app.inject({
          method: 'POST',
          url: `/api/v1/media/uploads/${initiated.uploadId}/complete`,
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: { checksumSha256: sha256 },
        });
        expect(completeRes.statusCode).toBe(200);
        expect(completeRes.json().status).toBe('PENDING_SCAN');

        // Activate cleanly, then verify real HTTP download through presigned GET URL
        await prisma.mediaAsset.update({
          where: { id: initiated.assetId },
          data: { status: 'ACTIVE', processingStage: 'READY' },
        });

        const assetRes = await app.inject({
          method: 'GET',
          url: `/api/v1/media/${initiated.assetId}`,
          headers: { authorization: `Bearer ${creatorAToken}` },
        });
        expect(assetRes.statusCode).toBe(200);
        const getUrl = assetRes.json().url;
        expect(getUrl).toContain('X-Amz-Signature');

        const dlRes = await fetch(getUrl);
        expect(dlRes.ok).toBe(true);
        const downloaded = Buffer.from(await dlRes.arrayBuffer());
        expect(downloaded.equals(pngBytes)).toBe(true);

        // Clean up local S3 object via API DELETE
        const delRes = await app.inject({
          method: 'DELETE',
          url: `/api/v1/media/${initiated.assetId}`,
          headers: { authorization: `Bearer ${creatorAToken}` },
        });
        expect(delRes.statusCode).toBe(200);
        expect(s3Server.objects.size).toBe(0);
      } finally {
        await s3Server.close();
      }
    });

    it('rejects magic-byte spoofing on range read, applies full-jitter backoff, and promotes mobile avatars cleanly', async () => {
      // 1. Verify full-jitter exponential backoff formula: 0 <= delay < min(cap, base * 2^attempt)
      const recordedDelays: number[] = [];
      let calls = 0;
      const result = await withFullJitterBackoff(
        async () => {
          calls += 1;
          if (calls < 3) {
            const err: any = new Error('Transient 503');
            err.$metadata = { httpStatusCode: 503 };
            throw err;
          }
          return 'ok';
        },
        {
          maxAttempts: 4,
          baseDelayMs: 100,
          capDelayMs: 150,
          randomFn: () => 0.5,
          sleepFn: async (ms) => {
            recordedDelays.push(ms);
          },
        },
      );
      expect(result).toBe('ok');
      expect(calls).toBe(3);
      expect(recordedDelays).toEqual([50, 75]);

      const s3Server = await startLocalS3TestServer(0);
      try {
        const s3 = new S3StorageProvider({
          endpoint: s3Server.endpoint,
          region: 'ap-southeast-2',
          bucket: 'creatorconnect-staging-media-545746364834',
          accessKeyId: 'local_test_key',
          secretAccessKey: 'local_test_secret',
          forcePathStyle: true,
        });
        (mediaService as any).storage = s3;

        // 2. Spoofed non-image bytes uploaded under image/png must fail inline file-type check
        const fakePng = Buffer.from('<html><script>alert(1)</script></html>');
        const spoofInit = await app.inject({
          method: 'POST',
          url: '/api/v1/media/uploads/initiate',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {
            originalName: 'spoof_avatar.png',
            mimeType: 'image/png',
            byteSize: fakePng.length,
            purpose: 'PROFILE_AVATAR',
          },
        });
        expect(spoofInit.statusCode).toBe(200);
        const spoofBody = spoofInit.json();
        await fetch(spoofBody.uploadUrl, {
          method: 'PUT',
          headers: spoofBody.requiredHeaders,
          body: fakePng,
        });
        const spoofComplete = await app.inject({
          method: 'POST',
          url: `/api/v1/media/uploads/${spoofBody.uploadId}/complete`,
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {},
        });
        expect(spoofComplete.statusCode).toBe(400);
        expect(
          s3Server.objects.has(`creatorconnect-staging-media-545746364834/${spoofBody.storageKey}`),
        ).toBe(false);

        // 3. Valid avatar: presign (300s) -> PUT -> complete (Range + magic-byte + SHA-256 -> promote -> bind -> cleanup)
        const pngBytes = Buffer.from(
          '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
          'hex',
        );
        const sha256 = crypto.createHash('sha256').update(pngBytes).digest('hex');

        const init1 = await app.inject({
          method: 'POST',
          url: '/api/v1/media/uploads/initiate',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {
            originalName: 'avatar_v1.png',
            mimeType: 'image/png',
            byteSize: pngBytes.length,
            purpose: 'PROFILE_AVATAR',
            checksumSha256: sha256,
          },
        });
        expect(init1.statusCode).toBe(200);
        const b1 = init1.json();
        expect(b1.expiresInSeconds).toBe(300);
        expect(b1.storageKey).toBe(`quarantine/${creatorAId}/avatar/${b1.assetId}.png`);

        const put1 = await fetch(b1.uploadUrl, {
          method: 'PUT',
          headers: b1.requiredHeaders,
          body: pngBytes,
        });
        expect(put1.ok).toBe(true);

        const comp1 = await app.inject({
          method: 'POST',
          url: `/api/v1/media/uploads/${b1.uploadId}/complete`,
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: { checksumSha256: sha256 },
        });
        expect(comp1.statusCode).toBe(200);
        const c1 = comp1.json();
        // PROFILE_AVATAR now routes through ASYNC_WORKER for ClamAV + EXIF strip + WebP compression
        expect(c1.status).toBe('PENDING_SCAN');
        expect(c1.processingStage).toBe('SCANNING');
        expect(c1.storageKey).toBe(`quarantine/${creatorAId}/avatar/${b1.assetId}.png`);
        expect(c1.url).toBeNull();
        expect(
          s3Server.objects.has(`creatorconnect-staging-media-545746364834/${b1.storageKey}`),
        ).toBe(true);

        // 4. Subsequent upload also transitions cleanly to PENDING_SCAN for worker processing
        const init2 = await app.inject({
          method: 'POST',
          url: '/api/v1/media/uploads/initiate',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {
            originalName: 'avatar_v2.png',
            mimeType: 'image/png',
            byteSize: pngBytes.length,
            purpose: 'PROFILE_AVATAR',
          },
        });
        const b2 = init2.json();
        await fetch(b2.uploadUrl, {
          method: 'PUT',
          headers: b2.requiredHeaders,
          body: pngBytes,
        });
        const comp2 = await app.inject({
          method: 'POST',
          url: `/api/v1/media/uploads/${b2.uploadId}/complete`,
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {},
        });
        expect(comp2.statusCode).toBe(200);
        const c2 = comp2.json();
        expect(c2.status).toBe('PENDING_SCAN');
        expect(c2.storageKey).toBe(`quarantine/${creatorAId}/avatar/${b2.assetId}.png`);
        expect(
          s3Server.objects.has(`creatorconnect-staging-media-545746364834/${b2.storageKey}`),
        ).toBe(true);
      } finally {
        await s3Server.close();
      }
    });

    it('supports portfolio PDF uploads (<=25 MiB), rejects spoofed PDFs, and mints 900s presigned GET URLs for portfolio showcase', async () => {
      const s3Server = await startLocalS3TestServer(0);
      try {
        const s3 = new S3StorageProvider({
          endpoint: s3Server.endpoint,
          region: 'ap-southeast-2',
          bucket: 'creatorconnect-staging-media-545746364834',
          accessKeyId: 'local_test_key',
          secretAccessKey: 'local_test_secret',
          forcePathStyle: true,
        });
        (mediaService as any).storage = s3;

        // 1. Over-limit PDF (>25 MiB) rejected at initiation
        const tooBigPdf = await app.inject({
          method: 'POST',
          url: '/api/v1/media/uploads/initiate',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {
            originalName: 'huge.pdf',
            mimeType: 'application/pdf',
            mediaType: 'DOCUMENT',
            byteSize: 26 * 1024 * 1024,
            purpose: 'PORTFOLIO_IMAGE',
          },
        });
        expect(tooBigPdf.statusCode).toBe(400);

        // 2. Disguised HTML pretending to be application/pdf rejected on complete & purged from S3
        const spoofPdfBytes = Buffer.from('<html><body>not a pdf</body></html>');
        const spoofInit = await app.inject({
          method: 'POST',
          url: '/api/v1/media/uploads/initiate',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {
            originalName: 'spoof.pdf',
            mimeType: 'application/pdf',
            mediaType: 'DOCUMENT',
            byteSize: spoofPdfBytes.length,
            purpose: 'PORTFOLIO_IMAGE',
          },
        });
        expect(spoofInit.statusCode).toBe(200);
        const spoofBody = spoofInit.json();
        await fetch(spoofBody.uploadUrl, {
          method: 'PUT',
          headers: spoofBody.requiredHeaders,
          body: spoofPdfBytes,
        });
        const spoofComplete = await app.inject({
          method: 'POST',
          url: `/api/v1/media/uploads/${spoofBody.uploadId}/complete`,
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {},
        });
        expect(spoofComplete.statusCode).toBe(400);
        expect(
          s3Server.objects.has(`creatorconnect-staging-media-545746364834/${spoofBody.storageKey}`),
        ).toBe(false);

        // 3. Valid PDF uploaded to quarantine -> completed -> promoted -> attached to portfolio -> 900s signed GET URL
        const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
        const pdfSha256 = crypto.createHash('sha256').update(pdfBytes).digest('hex');

        const initPdf = await app.inject({
          method: 'POST',
          url: '/api/v1/media/uploads/initiate',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: {
            originalName: 'portfolio_deck.pdf',
            mimeType: 'application/pdf',
            mediaType: 'DOCUMENT',
            byteSize: pdfBytes.length,
            purpose: 'PORTFOLIO_IMAGE',
            checksumSha256: pdfSha256,
          },
        });
        expect(initPdf.statusCode).toBe(200);
        const initiated = initPdf.json();
        expect(initiated.storageKey).toBe(
          `quarantine/${creatorAId}/portfolio/${initiated.assetId}.pdf`,
        );

        const putRes = await fetch(initiated.uploadUrl, {
          method: 'PUT',
          headers: initiated.requiredHeaders,
          body: pdfBytes,
        });
        expect(putRes.ok).toBe(true);

        const completeRes = await app.inject({
          method: 'POST',
          url: `/api/v1/media/uploads/${initiated.uploadId}/complete`,
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: { checksumSha256: pdfSha256 },
        });
        expect(completeRes.statusCode).toBe(200);
        expect(completeRes.json().status).toBe('PENDING_SCAN');

        // Simulate worker clean scan & PDF promotion into portfolios/{userId}/library/{assetId}/portfolio_deck.pdf
        const promotedKey = `portfolios/${creatorAId}/library/${initiated.assetId}/portfolio_deck.pdf`;
        await s3.copyObject(initiated.storageKey, promotedKey);
        await s3.deleteObject(initiated.storageKey);
        await prisma.mediaAsset.update({
          where: { id: initiated.assetId },
          data: {
            storageKey: promotedKey,
            status: 'ACTIVE',
            processingStage: 'READY',
            thumbnailKey: null,
            previewKey: null,
          },
        });

        const itemRes = await app.inject({
          method: 'POST',
          url: '/api/v1/portfolio/items',
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: { title: 'Media Kit PDF', visibility: 'PUBLIC' },
        });
        expect(itemRes.statusCode).toBe(201);
        const itemId = itemRes.json().id;

        const attachRes = await app.inject({
          method: 'POST',
          url: `/api/v1/portfolio/items/${itemId}/media`,
          headers: { authorization: `Bearer ${creatorAToken}` },
          payload: { mediaAssetId: initiated.assetId },
        });
        expect(attachRes.statusCode).toBe(201);

        const portfolioListRes = await app.inject({
          method: 'GET',
          url: `/api/v1/portfolio/users/${creatorAId}`,
        });
        expect(portfolioListRes.statusCode).toBe(200);
        const pdfItem = portfolioListRes.json().find((i: any) => i.id === itemId);
        expect(pdfItem?.media?.[0]?.mediaAsset?.url).toContain('X-Amz-Expires=900');

        const dlRes = await fetch(pdfItem.media[0].mediaAsset.url);
        expect(dlRes.ok).toBe(true);
        expect(Buffer.from(await dlRes.arrayBuffer()).equals(pdfBytes)).toBe(true);
      } finally {
        await s3Server.close();
      }
    });
  });
});
