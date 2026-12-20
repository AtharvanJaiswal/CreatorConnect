import { describe, it, expect, vi, beforeEach } from 'vitest';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import pino from 'pino';
import { MediaProcessor } from './media-processor.js';
import { CleanupScheduler } from '../schedulers/cleanup-scheduler.js';
import { MockMalwareScanner } from '../scanners/malware-scanner.js';
import { createWorkerS3Client } from '../config.js';

describe('Worker S3 MediaProcessor EXIF Stripping, Concurrency & Cleanup Suite', () => {
  const logger = pino({ level: 'silent' });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('decodes, re-encodes JPEG, strips all EXIF/GPS metadata, and promotes to profiles/{userId}/avatar/{assetId}/original', async () => {
    const jpegWithExif = await sharp({
      create: {
        width: 240,
        height: 240,
        channels: 3,
        background: { r: 255, g: 214, b: 74 },
      },
    })
      .withMetadata({
        exif: {
          IFD0: { Make: 'TestCam', Copyright: 'Secret GPS Owner' },
        },
      })
      .jpeg({ quality: 90 })
      .toBuffer();

    const metaWithExif = await sharp(jpegWithExif).metadata();
    expect(metaWithExif.exif).toBeDefined();

    const putObjects = new Map<string, Buffer>();
    const deletedKeys: string[] = [];

    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        const name = cmd.constructor?.name;
        if (name === 'GetObjectCommand') {
          return {
            Body: {
              on(event: string, cb: (arg?: any) => void) {
                if (event === 'data') cb(jpegWithExif);
                if (event === 'end') cb();
                return this;
              },
            },
          };
        }
        if (name === 'PutObjectCommand') {
          putObjects.set(cmd.input.Key, cmd.input.Body);
          return {};
        }
        if (name === 'DeleteObjectCommand') {
          deletedKeys.push(cmd.input.Key);
          return {};
        }
        return {};
      }),
    };

    const processor = new MediaProcessor(logger, new MockMalwareScanner(), {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });

    const userId = '018f0000-0000-7000-8000-000000000111';
    const assetId = '018f0000-0000-7000-8000-000000000222';
    const oldAvatarId = '018f0000-0000-7000-8000-000000000099';

    const mockUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const mockUserUpdate = vi.fn().mockResolvedValue({});
    const mockTx = {
      mediaAsset: {
        updateMany: mockUpdateMany,
        findUnique: vi
          .fn()
          .mockResolvedValueOnce({ createdAt: new Date('2026-11-30T10:05:00Z') })
          .mockResolvedValueOnce({
            id: oldAvatarId,
            createdAt: new Date('2026-11-30T10:00:00Z'),
            storageKey: `profiles/${userId}/avatar/${oldAvatarId}/original`,
            thumbnailKey: `profiles/${userId}/avatar/${oldAvatarId}/thumb.webp`,
            previewKey: `profiles/${userId}/avatar/${oldAvatarId}/preview.webp`,
          }),
      },
      user: {
        update: mockUserUpdate,
      },
      $queryRaw: vi
        .fn()
        .mockResolvedValue([{ id: userId, status: 'ACTIVE', avatar_media_id: oldAvatarId }]),
    };

    (processor as any).prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ id: assetId, status: 'PENDING_SCAN' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn(async (cb: any) => cb(mockTx)),
    };

    const result = await processor.process({
      data: {
        assetId,
        userId,
        storageKey: `quarantine/development/${assetId}`,
        mimeType: 'image/jpeg',
        mediaType: 'IMAGE',
        byteSize: jpegWithExif.length,
        purpose: 'PROFILE_AVATAR',
      },
    } as any);

    expect(result).toEqual({ success: true, status: 'ACTIVE' });

    const originalKey = `profiles/${userId}/avatar/${assetId}/original`;
    const thumbKey = `profiles/${userId}/avatar/${assetId}/thumb.webp`;
    const previewKey = `profiles/${userId}/avatar/${assetId}/preview.webp`;

    expect(putObjects.has(originalKey)).toBe(true);
    expect(putObjects.has(thumbKey)).toBe(true);
    expect(putObjects.has(previewKey)).toBe(true);

    // Re-encoded output MUST have ZERO EXIF/GPS metadata
    const strippedMeta = await sharp(putObjects.get(originalKey)!).metadata();
    expect(strippedMeta.exif).toBeUndefined();
    expect(strippedMeta.width).toBe(240);
    expect(strippedMeta.height).toBe(240);

    // User avatar atomically promoted & old avatar + quarantine deleted
    expect(mockUserUpdate).toHaveBeenCalledWith({
      where: { id: userId },
      data: { avatarMediaId: assetId, avatarUrl: null },
    });
    expect(deletedKeys).toContain(`quarantine/development/${assetId}`);
    expect(deletedKeys).toContain(`profiles/${userId}/avatar/${oldAvatarId}/original`);
  });

  it('prevents older concurrent avatar upload from overwriting a newer active avatar', async () => {
    const validPng = await sharp({
      create: { width: 80, height: 80, channels: 4, background: { r: 10, g: 20, b: 30, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        if (cmd.constructor?.name === 'GetObjectCommand') {
          return {
            Body: {
              on(event: string, cb: (arg?: any) => void) {
                if (event === 'data') cb(validPng);
                if (event === 'end') cb();
                return this;
              },
            },
          };
        }
        return {};
      }),
    };

    const processor = new MediaProcessor(logger, new MockMalwareScanner(), {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });

    const userId = '018f0000-0000-7000-8000-000000000111';
    const staleAssetId = '018f0000-0000-7000-8000-000000000333';
    const newerAvatarId = '018f0000-0000-7000-8000-000000000444';
    const mockUserUpdate = vi.fn();

    const mockTx = {
      mediaAsset: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        findUnique: vi
          .fn()
          // stale upload created earlier (10:00)
          .mockResolvedValueOnce({ createdAt: new Date('2026-11-30T10:00:00Z') })
          // active user avatar already created AFTER (10:05)
          .mockResolvedValueOnce({
            id: newerAvatarId,
            createdAt: new Date('2026-11-30T10:05:00Z'),
            storageKey: `profiles/${userId}/avatar/${newerAvatarId}/original`,
            thumbnailKey: null,
            previewKey: null,
          }),
      },
      user: { update: mockUserUpdate },
      $queryRaw: vi
        .fn()
        .mockResolvedValue([{ id: userId, status: 'ACTIVE', avatar_media_id: newerAvatarId }]),
    };

    (processor as any).prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ id: staleAssetId, status: 'PENDING_SCAN' }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({}),
      },
      $transaction: vi.fn(async (cb: any) => cb(mockTx)),
    };

    const res = await processor.process({
      data: {
        assetId: staleAssetId,
        userId,
        storageKey: `quarantine/development/${staleAssetId}`,
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: validPng.length,
        purpose: 'PROFILE_AVATAR',
      },
    } as any);

    expect(res.success).toBe(true);
    // Must NOT overwrite newer avatar
    expect(mockUserUpdate).not.toHaveBeenCalled();
  });

  it('rejects corrupt image bytes cleanly and fails closed on worker S3 misconfiguration in prod', async () => {
    const corruptPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0xff, 0x00]);
    const deleted: string[] = [];
    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        if (cmd.constructor?.name === 'GetObjectCommand') {
          return {
            Body: {
              on(event: string, cb: (arg?: any) => void) {
                if (event === 'data') cb(corruptPng);
                if (event === 'end') cb();
                return this;
              },
            },
          };
        }
        if (cmd.constructor?.name === 'DeleteObjectCommand') {
          deleted.push(cmd.input.Key);
        }
        return {};
      }),
    };

    const processor = new MediaProcessor(logger, new MockMalwareScanner(), {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });
    const mockAssetUpdate = vi.fn().mockResolvedValue({});
    (processor as any).prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ id: 'corrupt-1', status: 'PENDING_SCAN' }),
        update: mockAssetUpdate,
      },
    };

    const res = await processor.process({
      data: {
        assetId: 'corrupt-1',
        userId: 'user-1',
        storageKey: 'quarantine/development/corrupt-1',
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: corruptPng.length,
        purpose: 'PORTFOLIO_IMAGE',
      },
    } as any);

    expect(res).toEqual({ success: false, status: 'REJECTED_INVALID' });
    expect(mockAssetUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'REJECTED_INVALID', processingStage: 'REJECTED' }),
      }),
    );
    expect(deleted).toContain('quarantine/development/corrupt-1');

    // Verify fail-closed worker S3 config when NODE_ENV=production and bucket missing
    const prevNodeEnv = process.env.NODE_ENV;
    const prevVitest = process.env.VITEST;
    const prevBucket = process.env.S3_BUCKET;
    const prevR2Bucket = process.env.R2_BUCKET_NAME;
    try {
      process.env.NODE_ENV = 'production';
      delete process.env.VITEST;
      delete process.env.S3_BUCKET;
      delete process.env.R2_BUCKET_NAME;
      expect(() => createWorkerS3Client()).toThrow(/S3_BUCKET/);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      if (prevVitest !== undefined) process.env.VITEST = prevVitest;
      if (prevBucket !== undefined) process.env.S3_BUCKET = prevBucket;
      if (prevR2Bucket !== undefined) process.env.R2_BUCKET_NAME = prevR2Bucket;
    }
  });

  it('cleans up expired quarantine objects in CleanupScheduler', async () => {
    const deletedKeys: string[] = [];
    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        if (cmd.constructor?.name === 'DeleteObjectCommand') {
          deletedKeys.push(cmd.input.Key);
        }
        return {};
      }),
    };
    const mockUpdate = vi.fn().mockResolvedValue({});
    const fakePrisma: any = {
      mediaAsset: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: 'exp-1',
            storageKey: 'quarantine/development/exp-1',
            quarantineKey: 'quarantine/development/exp-1',
          },
        ]),
        update: mockUpdate,
      },
    };
    const scheduler = new CleanupScheduler(logger, fakePrisma, {} as any, {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });

    const count = await scheduler.cleanupExpiredQuarantine();
    expect(count).toBe(1);
    expect(deletedKeys).toEqual(['quarantine/development/exp-1']);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'exp-1' },
        data: expect.objectContaining({ status: 'DELETED', processingStage: 'DELETED' }),
      }),
    );
  });

  it('processes PORTFOLIO_IMAGE raster upload with EXIF stripping, thumb/preview WebP, and portfolios/ promotion', async () => {
    const jpegWithExif = await sharp({
      create: { width: 320, height: 180, channels: 3, background: { r: 30, g: 120, b: 220 } },
    })
      .withMetadata({ exif: { IFD0: { Make: 'PortfolioCam' } } })
      .jpeg({ quality: 90 })
      .toBuffer();

    const putKeys: string[] = [];
    const deletedKeys: string[] = [];
    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        const name = cmd.constructor?.name;
        if (name === 'GetObjectCommand') {
          return {
            Body: {
              on(event: string, cb: (arg?: any) => void) {
                if (event === 'data') cb(jpegWithExif);
                if (event === 'end') cb();
                return this;
              },
            },
          };
        }
        if (name === 'PutObjectCommand') putKeys.push(cmd.input.Key);
        if (name === 'DeleteObjectCommand') deletedKeys.push(cmd.input.Key);
        return {};
      }),
    };

    const processor = new MediaProcessor(logger, new MockMalwareScanner(), {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });
    const mockUpdate = vi.fn().mockResolvedValue({});
    (processor as any).prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ id: 'port-img-1', status: 'PENDING_SCAN' }),
        update: mockUpdate,
      },
    };

    const userId = '018f0000-0000-7000-8000-000000000111';
    const assetId = '018f0000-0000-7000-8000-000000000555';
    const scopeId = '018f0000-0000-7000-8000-000000000777';

    const res = await processor.process({
      data: {
        assetId,
        userId,
        storageKey: `quarantine/${userId}/portfolio/${assetId}.jpg`,
        mimeType: 'image/jpeg',
        mediaType: 'IMAGE',
        byteSize: jpegWithExif.length,
        purpose: 'PORTFOLIO_IMAGE',
        targetEntityId: scopeId,
        originalName: 'lookbook.jpg',
      },
    } as any);

    expect(res).toEqual({ success: true, status: 'ACTIVE' });
    expect(putKeys).toEqual(
      expect.arrayContaining([
        `portfolios/${userId}/${scopeId}/${assetId}/thumb.webp`,
        `portfolios/${userId}/${scopeId}/${assetId}/preview.webp`,
        `portfolios/${userId}/${scopeId}/${assetId}/original`,
      ]),
    );
    expect(deletedKeys).toContain(`quarantine/${userId}/portfolio/${assetId}.jpg`);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: assetId },
        data: expect.objectContaining({
          status: 'ACTIVE',
          processingStage: 'READY',
          storageKey: `portfolios/${userId}/${scopeId}/${assetId}/original`,
          thumbnailKey: `portfolios/${userId}/${scopeId}/${assetId}/thumb.webp`,
          previewKey: `portfolios/${userId}/${scopeId}/${assetId}/preview.webp`,
        }),
      }),
    );
  });

  it('scans portfolio PDF via ClamAV, skips sharp transforms, and promotes to portfolios/{userId}/{scope}/{assetId}/{filename}.pdf', async () => {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([300, 400]);
    const pdfBuffer = Buffer.from(await pdfDoc.save());

    const putKeys: string[] = [];
    const copyCmds: Array<{ CopySource: string; Key: string }> = [];
    const deletedKeys: string[] = [];

    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        const name = cmd.constructor?.name;
        if (name === 'GetObjectCommand') {
          return {
            Body: {
              on(event: string, cb: (arg?: any) => void) {
                if (event === 'data') cb(pdfBuffer);
                if (event === 'end') cb();
                return this;
              },
            },
          };
        }
        if (name === 'HeadObjectCommand') {
          throw new Error('NotFound');
        }
        if (name === 'PutObjectCommand') putKeys.push(cmd.input.Key);
        if (name === 'CopyObjectCommand') {
          copyCmds.push({ CopySource: cmd.input.CopySource, Key: cmd.input.Key });
        }
        if (name === 'DeleteObjectCommand') deletedKeys.push(cmd.input.Key);
        return {};
      }),
    };

    const processor = new MediaProcessor(logger, new MockMalwareScanner(), {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });
    const mockUpdate = vi.fn().mockResolvedValue({});
    (processor as any).prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ id: 'port-pdf-1', status: 'PENDING_SCAN' }),
        update: mockUpdate,
      },
    };

    const userId = '018f0000-0000-7000-8000-000000000111';
    const assetId = '018f0000-0000-7000-8000-000000000666';

    const res = await processor.process({
      data: {
        assetId,
        userId,
        storageKey: `quarantine/${userId}/portfolio/${assetId}.pdf`,
        mimeType: 'application/pdf',
        mediaType: 'DOCUMENT',
        byteSize: pdfBuffer.length,
        purpose: 'PORTFOLIO_IMAGE',
        originalName: 'Brand Deck 2026.pdf',
      },
    } as any);

    expect(res).toEqual({ success: true, status: 'ACTIVE' });
    // No sharp PutObject WebP derivatives for PDF documents
    expect(putKeys).toEqual([]);
    const expectedKey = `portfolios/${userId}/library/${assetId}/Brand_Deck_2026.pdf`;
    expect(copyCmds).toEqual([
      {
        CopySource: `cc-test-media/quarantine/${userId}/portfolio/${assetId}.pdf`,
        Key: expectedKey,
      },
    ]);
    expect(deletedKeys).toContain(`quarantine/${userId}/portfolio/${assetId}.pdf`);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: assetId },
        data: expect.objectContaining({
          status: 'ACTIVE',
          processingStage: 'READY',
          storageKey: expectedKey,
          thumbnailKey: null,
          previewKey: null,
        }),
      }),
    );
  });

  it('rejects infected portfolio PDF via EICAR, purges quarantine, and never promotes to portfolios/', async () => {
    const eicarPdf = Buffer.from(
      '%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
    );
    const copyKeys: string[] = [];
    const deletedKeys: string[] = [];

    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        const name = cmd.constructor?.name;
        if (name === 'GetObjectCommand') {
          return {
            Body: {
              on(event: string, cb: (arg?: any) => void) {
                if (event === 'data') cb(eicarPdf);
                if (event === 'end') cb();
                return this;
              },
            },
          };
        }
        if (name === 'CopyObjectCommand') copyKeys.push(cmd.input.Key);
        if (name === 'DeleteObjectCommand') deletedKeys.push(cmd.input.Key);
        return {};
      }),
    };

    const processor = new MediaProcessor(logger, new MockMalwareScanner(), {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });
    const mockUpdate = vi.fn().mockResolvedValue({});
    (processor as any).prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ id: 'port-pdf-inf', status: 'PENDING_SCAN' }),
        update: mockUpdate,
      },
    };

    const res = await processor.process({
      data: {
        assetId: 'port-pdf-inf',
        userId: '018f0000-0000-7000-8000-000000000111',
        storageKey: 'quarantine/u/portfolio/port-pdf-inf.pdf',
        mimeType: 'application/pdf',
        mediaType: 'DOCUMENT',
        byteSize: eicarPdf.length,
        purpose: 'PORTFOLIO_IMAGE',
        originalName: 'infected.pdf',
      },
    } as any);

    expect(res).toEqual({ success: false, status: 'REJECTED_INVALID' });
    expect(copyKeys).toEqual([]);
    expect(deletedKeys).toEqual(['quarantine/u/portfolio/port-pdf-inf.pdf']);
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'port-pdf-inf' },
        data: expect.objectContaining({
          status: 'REJECTED_INVALID',
          processingStage: 'REJECTED',
        }),
      }),
    );
  });

  it('auto-compresses oversized PROFILE_AVATAR and CHAT_ATTACHMENT images to image/webp and persists updated metadata', async () => {
    const rawNoise = Buffer.alloc(1400 * 1050 * 3);
    for (let i = 0; i < rawNoise.length; i++) {
      rawNoise[i] = (i * 73 + (i >> 8) * 19) & 0xff;
    }
    const oversizedPng = await sharp(rawNoise, {
      raw: { width: 1400, height: 1050, channels: 3 },
    })
      .png({ compressionLevel: 0 })
      .toBuffer();
    expect(oversizedPng.length).toBeGreaterThan(1 * 1024 * 1024);

    const putObjects = new Map<string, { body: Buffer; contentType?: string }>();
    const fakeS3: any = {
      send: vi.fn(async (cmd: any) => {
        const name = cmd.constructor?.name;
        if (name === 'GetObjectCommand') {
          return {
            Body: {
              on(event: string, cb: (arg?: any) => void) {
                if (event === 'data') cb(oversizedPng);
                if (event === 'end') cb();
                return this;
              },
            },
          };
        }
        if (name === 'PutObjectCommand') {
          putObjects.set(cmd.input.Key, {
            body: cmd.input.Body,
            contentType: cmd.input.ContentType,
          });
        }
        return {};
      }),
    };

    const processor = new MediaProcessor(logger, new MockMalwareScanner(), {
      s3Client: fakeS3,
      bucket: 'cc-test-media',
    });

    const assetId = '018f0000-0000-7000-8000-000000000888';
    const userId = '018f0000-0000-7000-8000-000000000777';
    const mockChatUpdate = vi.fn().mockResolvedValue({});
    (processor as any).prisma = {
      mediaAsset: {
        findUnique: vi.fn().mockResolvedValue({ id: assetId, status: 'PENDING_SCAN' }),
        update: mockChatUpdate,
      },
    };

    const res = await processor.process({
      data: {
        assetId,
        userId,
        storageKey: `quarantine/${userId}/chat/${assetId}.png`,
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: oversizedPng.length,
        purpose: 'CHAT_ATTACHMENT',
      },
    } as any);

    expect(res).toEqual({ success: true, status: 'ACTIVE' });
    const chatOriginalKey = `chat/${userId}/${assetId}/original.webp`;
    expect(putObjects.has(chatOriginalKey)).toBe(true);
    expect(putObjects.get(chatOriginalKey)!.contentType).toBe('image/webp');
    expect(putObjects.get(chatOriginalKey)!.body.length).toBeLessThanOrEqual(2 * 1024 * 1024);

    expect(mockChatUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: assetId },
        data: expect.objectContaining({
          status: 'ACTIVE',
          storageKey: chatOriginalKey,
          mimeType: 'image/webp',
          wasCompressed: true,
          originalByteSize: oversizedPng.length,
        }),
      }),
    );
  });
});
