import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MediaProcessor } from './media-processor.js';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import pino from 'pino';
import { MockMalwareScanner } from '../scanners/malware-scanner.js';

// Mock AWS S3 Client
vi.mock('@aws-sdk/client-s3', () => {
  class MockGetObjectCommand {
    type = 'GetObjectCommand';
    constructor(public input: any) {}
  }
  class MockPutObjectCommand {
    type = 'PutObjectCommand';
    constructor(public input: any) {}
  }
  class MockDeleteObjectCommand {
    type = 'DeleteObjectCommand';
    constructor(public input: any) {}
  }
  class MockHeadObjectCommand {
    type = 'HeadObjectCommand';
    constructor(public input: any) {}
  }
  class MockCopyObjectCommand {
    type = 'CopyObjectCommand';
    constructor(public input: any) {}
  }
  const mockSend = vi.fn();
  class MockS3Client {
    send = mockSend;
  }

  return {
    S3Client: MockS3Client,
    GetObjectCommand: MockGetObjectCommand,
    PutObjectCommand: MockPutObjectCommand,
    DeleteObjectCommand: MockDeleteObjectCommand,
    HeadObjectCommand: MockHeadObjectCommand,
    CopyObjectCommand: MockCopyObjectCommand,
  };
});

// Mock Prisma
const mockPrismaUpdate = vi.fn();
vi.mock('@creatorconnect/database', () => ({
  getPrismaClient: () => ({
    mediaAsset: {
      update: mockPrismaUpdate,
    },
  }),
}));

describe('MediaProcessor Unit Tests', () => {
  const logger = pino({ level: 'silent' });
  let processor: MediaProcessor;

  beforeEach(() => {
    vi.clearAllMocks();
    processor = new MediaProcessor(logger);
  });

  it('successfully processes valid image and generates derivatives', async () => {
    // Generate valid 100x100 PNG
    const validPng = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 4,
        background: { r: 255, g: 0, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(validPng);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'HeadObjectCommand') {
        throw new Error('NotFound');
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-123',
        userId: 'user-123',
        storageKey: 'quarantine/user-123/asset-123.png',
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: validPng.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(true);
    expect(result.status).toBe('ACTIVE');
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-123' },
        data: expect.objectContaining({
          status: 'ACTIVE',
          width: 100,
          height: 100,
        }),
      }),
    );
  });

  it('rejects image when mime type does not match magic bytes', async () => {
    // Generate valid PNG but claim it is JPEG
    const validPng = await sharp({
      create: {
        width: 50,
        height: 50,
        channels: 4,
        background: { r: 0, g: 255, b: 0, alpha: 1 },
      },
    })
      .png()
      .toBuffer();

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(validPng);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    (processor as any).s3.send = vi.fn().mockResolvedValue({ Body: mockReadableStream });

    const job: any = {
      data: {
        assetId: 'asset-spoofed',
        userId: 'user-123',
        storageKey: 'quarantine/user-123/asset-spoofed.jpg',
        mimeType: 'image/jpeg', // Mismatch! Real is image/png
        mediaType: 'IMAGE',
        byteSize: validPng.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(false);
    expect(result.status).toBe('REJECTED_INVALID');
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-spoofed' },
        data: { status: 'REJECTED_INVALID' },
      }),
    );
  });

  it('validates and accepts valid PDF document', async () => {
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage([200, 200]);
    const pdfBytes = await pdfDoc.save();
    const pdfBuffer = Buffer.from(pdfBytes);

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(pdfBuffer);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'HeadObjectCommand') {
        throw new Error('NotFound');
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-pdf',
        userId: 'user-123',
        storageKey: 'quarantine/user-123/asset-pdf.pdf',
        mimeType: 'application/pdf',
        mediaType: 'DOCUMENT',
        byteSize: pdfBuffer.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(true);
    expect(result.status).toBe('ACTIVE');
  });

  it('rejects and purges quarantined file when malware / EICAR signature is detected', async () => {
    const mockScanner = new MockMalwareScanner();
    const processorWithScanner = new MediaProcessor(logger, mockScanner);

    const eicarPayload = Buffer.from(
      'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*',
    );

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(eicarPayload);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    let deleteCalled = false;
    (processorWithScanner as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'DeleteObjectCommand') {
        deleteCalled = true;
        return {};
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-infected',
        userId: 'user-malicious',
        storageKey: 'quarantine/user-malicious/asset-infected.png',
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: eicarPayload.length,
      },
    };

    const result = await processorWithScanner.process(job);
    expect(result.success).toBe(false);
    expect(result.status).toBe('REJECTED_INVALID');
    expect(deleteCalled).toBe(true);
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-infected' },
        data: { status: 'REJECTED_INVALID' },
      }),
    );
  });

  it('fails closed on scanner timeout and throws to allow worker retry backoff', async () => {
    const mockScanner = new MockMalwareScanner();
    mockScanner.setVerdict('TIMEOUT', undefined, 'ClamAV timeout');
    const processorWithScanner = new MediaProcessor(logger, mockScanner);

    const cleanPayload = Buffer.from('some data');
    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(cleanPayload);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    (processorWithScanner as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-timeout',
        userId: 'user-123',
        storageKey: 'quarantine/user-123/asset-timeout.png',
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: cleanPayload.length,
      },
    };

    await expect(processorWithScanner.process(job)).rejects.toThrow(
      'Antivirus scan failure: TIMEOUT',
    );
    // Asset must NOT be marked ACTIVE
    expect(mockPrismaUpdate).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-timeout' },
        data: expect.objectContaining({ status: 'ACTIVE' }),
      }),
    );
  });

  it('fails closed on scanner error or unavailable and throws to allow worker retry backoff', async () => {
    const mockScanner = new MockMalwareScanner();
    mockScanner.setVerdict('ERROR', undefined, 'Scanner connection refused');
    const processorWithScanner = new MediaProcessor(logger, mockScanner);

    const cleanPayload = Buffer.from('some data');
    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(cleanPayload);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    (processorWithScanner as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-unavailable',
        userId: 'user-123',
        storageKey: 'quarantine/user-123/asset-unavailable.png',
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: cleanPayload.length,
      },
    };

    await expect(processorWithScanner.process(job)).rejects.toThrow(
      'Antivirus scan failure: ERROR',
    );
    expect(mockPrismaUpdate).not.toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-unavailable' },
        data: expect.objectContaining({ status: 'ACTIVE' }),
      }),
    );
  });

  it('validates plain text chat document without calling PDF parser and promotes to chat prefix', async () => {
    const txtBuffer = Buffer.from(
      'CreatorConnect campaign deliverable checklist\nLine 2\n',
      'utf-8',
    );

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(txtBuffer);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    const s3Commands: any[] = [];
    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      s3Commands.push(command);
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'HeadObjectCommand') {
        throw new Error('NotFound');
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-txt-1',
        userId: 'user-123',
        purpose: 'CHAT_ATTACHMENT',
        originalName: 'notes.txt',
        storageKey: 'quarantine/user-123/chat/asset-txt-1.txt',
        mimeType: 'text/plain',
        mediaType: 'DOCUMENT',
        byteSize: txtBuffer.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(true);
    expect(result.status).toBe('ACTIVE');
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-txt-1' },
        data: expect.objectContaining({
          status: 'ACTIVE',
          storageKey: 'chat/user-123/asset-txt-1/notes.txt',
        }),
      }),
    );
    expect(
      s3Commands.some(
        (cmd) =>
          cmd.type === 'CopyObjectCommand' &&
          cmd.input?.Key === 'chat/user-123/asset-txt-1/notes.txt',
      ),
    ).toBe(true);
  });

  it('strips EXIF and promotes COMMUNITY_MEDIA image to community/{userId}/{assetId} prefix', async () => {
    const validJpg = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: { r: 24, g: 120, b: 200 },
      },
    })
      .jpeg()
      .toBuffer();

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(validJpg);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    const putKeys: string[] = [];
    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'HeadObjectCommand') {
        throw new Error('NotFound');
      }
      if (command.type === 'PutObjectCommand' && command.input?.Key) {
        putKeys.push(command.input.Key);
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-comm-1',
        userId: 'user-999',
        purpose: 'COMMUNITY_MEDIA',
        originalName: 'meetup.jpg',
        storageKey: 'quarantine/user-999/community/asset-comm-1.jpg',
        mimeType: 'image/jpeg',
        mediaType: 'IMAGE',
        byteSize: validJpg.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(true);
    expect(result.status).toBe('ACTIVE');
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-comm-1' },
        data: expect.objectContaining({
          status: 'ACTIVE',
          storageKey: 'community/user-999/asset-comm-1/original.jpg',
          thumbnailKey: 'community/user-999/asset-comm-1/thumb.webp',
          previewKey: 'community/user-999/asset-comm-1/preview.webp',
        }),
      }),
    );
    expect(putKeys).toEqual(
      expect.arrayContaining([
        'community/user-999/asset-comm-1/original.jpg',
        'community/user-999/asset-comm-1/thumb.webp',
        'community/user-999/asset-comm-1/preview.webp',
      ]),
    );
  });

  it('validates plain text chat document without calling PDF parser and promotes to chat prefix', async () => {
    const txtBuffer = Buffer.from(
      'CreatorConnect campaign deliverable checklist\nLine 2\n',
      'utf-8',
    );

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(txtBuffer);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    const s3Commands: any[] = [];
    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      s3Commands.push(command);
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'HeadObjectCommand') {
        throw new Error('NotFound');
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-txt-1',
        userId: 'user-123',
        purpose: 'CHAT_ATTACHMENT',
        originalName: 'notes.txt',
        storageKey: 'quarantine/user-123/chat/asset-txt-1.txt',
        mimeType: 'text/plain',
        mediaType: 'DOCUMENT',
        byteSize: txtBuffer.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(true);
    expect(result.status).toBe('ACTIVE');
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-txt-1' },
        data: expect.objectContaining({
          status: 'ACTIVE',
          storageKey: 'chat/user-123/asset-txt-1/notes.txt',
        }),
      }),
    );
    expect(
      s3Commands.some(
        (cmd) =>
          cmd.type === 'CopyObjectCommand' &&
          cmd.input?.Key === 'chat/user-123/asset-txt-1/notes.txt',
      ),
    ).toBe(true);
  });

  it('strips EXIF and promotes COMMUNITY_MEDIA image to community/{userId}/{assetId} prefix', async () => {
    const validJpg = await sharp({
      create: {
        width: 120,
        height: 80,
        channels: 3,
        background: { r: 24, g: 120, b: 200 },
      },
    })
      .jpeg()
      .toBuffer();

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(validJpg);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    const putKeys: string[] = [];
    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'HeadObjectCommand') {
        throw new Error('NotFound');
      }
      if (command.type === 'PutObjectCommand' && command.input?.Key) {
        putKeys.push(command.input.Key);
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-comm-1',
        userId: 'user-999',
        purpose: 'COMMUNITY_MEDIA',
        originalName: 'meetup.jpg',
        storageKey: 'quarantine/user-999/community/asset-comm-1.jpg',
        mimeType: 'image/jpeg',
        mediaType: 'IMAGE',
        byteSize: validJpg.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(true);
    expect(result.status).toBe('ACTIVE');
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-comm-1' },
        data: expect.objectContaining({
          status: 'ACTIVE',
          storageKey: 'community/user-999/asset-comm-1/original.jpg',
          thumbnailKey: 'community/user-999/asset-comm-1/thumb.webp',
          previewKey: 'community/user-999/asset-comm-1/preview.webp',
        }),
      }),
    );
    expect(putKeys).toEqual(
      expect.arrayContaining([
        'community/user-999/asset-comm-1/original.jpg',
        'community/user-999/asset-comm-1/thumb.webp',
        'community/user-999/asset-comm-1/preview.webp',
      ]),
    );
  });

  it('strips EXIF and generates 1584x396 banner.webp and 792x198 thumb.webp for PROFILE_BANNER', async () => {
    const validBannerJpg = await sharp({
      create: {
        width: 1600,
        height: 400,
        channels: 3,
        background: { r: 30, g: 80, b: 160 },
      },
    })
      .withMetadata({ exif: { IFD0: { ImageDescription: 'GPS_SECRET_EXIF' } } })
      .jpeg()
      .toBuffer();

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(validBannerJpg);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    const uploadedObjects = new Map<string, Buffer>();
    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'HeadObjectCommand') {
        throw new Error('NotFound');
      }
      if (command.type === 'PutObjectCommand' && command.input?.Key) {
        uploadedObjects.set(command.input.Key, command.input.Body as Buffer);
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-banner-1',
        userId: 'user-banner',
        purpose: 'PROFILE_BANNER',
        originalName: 'linkedin-cover.jpg',
        storageKey: 'quarantine/user-banner/banner/asset-banner-1.jpg',
        mimeType: 'image/jpeg',
        mediaType: 'IMAGE',
        byteSize: validBannerJpg.length,
      },
    };

    const result = await processor.process(job);
    expect(result.success).toBe(true);
    expect(result.status).toBe('ACTIVE');

    const originalBuf = uploadedObjects.get(
      'profiles/user-banner/banner/asset-banner-1/original.jpg',
    );
    const bannerBuf = uploadedObjects.get('profiles/user-banner/banner/asset-banner-1/banner.webp');
    const thumbBuf = uploadedObjects.get('profiles/user-banner/banner/asset-banner-1/thumb.webp');
    expect(originalBuf).toBeDefined();
    expect(bannerBuf).toBeDefined();
    expect(thumbBuf).toBeDefined();

    const [origMeta, bannerMeta, thumbMeta] = await Promise.all([
      sharp(originalBuf!).metadata(),
      sharp(bannerBuf!).metadata(),
      sharp(thumbBuf!).metadata(),
    ]);
    expect(origMeta.exif).toBeUndefined();
    expect(bannerMeta).toMatchObject({ width: 1584, height: 396, format: 'webp' });
    expect(thumbMeta).toMatchObject({ width: 792, height: 198, format: 'webp' });

    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-banner-1' },
        data: expect.objectContaining({
          status: 'ACTIVE',
          storageKey: 'profiles/user-banner/banner/asset-banner-1/original.jpg',
          previewKey: 'profiles/user-banner/banner/asset-banner-1/banner.webp',
          thumbnailKey: 'profiles/user-banner/banner/asset-banner-1/thumb.webp',
        }),
      }),
    );
  });

  it('rejects PROFILE_BANNER outside dimension/aspect-ratio bounds and purges quarantine', async () => {
    const squareImg = await sharp({
      create: {
        width: 1000,
        height: 1000,
        channels: 3,
        background: { r: 200, g: 50, b: 50 },
      },
    })
      .png()
      .toBuffer();

    const mockReadableStream = {
      on: (event: string, callback: any) => {
        if (event === 'data') callback(squareImg);
        if (event === 'end') callback();
        return mockReadableStream;
      },
    };

    let deletedQuarantine = false;
    let putCount = 0;
    (processor as any).s3.send = vi.fn().mockImplementation(async (command: any) => {
      if (command.type === 'GetObjectCommand') {
        return { Body: mockReadableStream };
      }
      if (command.type === 'DeleteObjectCommand') {
        deletedQuarantine = true;
      }
      if (command.type === 'PutObjectCommand') {
        putCount++;
      }
      return {};
    });

    const job: any = {
      data: {
        assetId: 'asset-banner-bad-ratio',
        userId: 'user-banner',
        purpose: 'PROFILE_BANNER',
        originalName: 'square.png',
        storageKey: 'quarantine/user-banner/banner/asset-banner-bad-ratio.png',
        mimeType: 'image/png',
        mediaType: 'IMAGE',
        byteSize: squareImg.length,
      },
    };

    const result = await processor.process(job);
    expect(result).toEqual({ success: false, status: 'REJECTED_INVALID' });
    expect(deletedQuarantine).toBe(true);
    expect(putCount).toBe(0);
    expect(mockPrismaUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'asset-banner-bad-ratio' },
        data: expect.objectContaining({
          status: 'REJECTED_INVALID',
          processingStage: 'REJECTED',
          failureReason: expect.stringContaining('aspect ratio'),
        }),
      }),
    );
  });
});
