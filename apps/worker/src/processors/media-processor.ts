import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  CopyObjectCommand,
} from '@aws-sdk/client-s3';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { getPrismaClient, type MediaUploadPurpose } from '@creatorconnect/database';
import type { Job } from 'bullmq';
import type { Logger } from 'pino';
import { createWorkerS3Client } from '../config.js';
import {
  type IMalwareScanner,
  MockMalwareScanner,
  ClamAvDaemonScanner,
} from '../scanners/malware-scanner.js';

export interface MediaJobData {
  assetId: string;
  userId: string;
  storageKey: string;
  mimeType: string;
  mediaType: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
  byteSize: number;
  purpose?: MediaUploadPurpose | undefined;
  targetEntityId?: string | undefined;
}

function buildDestinationKeys(job: MediaJobData): {
  originalKey: string;
  thumbKey: string;
  previewKey: string;
} {
  const { assetId, userId, storageKey, purpose, targetEntityId } = job;
  if (purpose === 'PROFILE_AVATAR') {
    const base = `profiles/${userId}/avatar/${assetId}`;
    return {
      originalKey: `${base}/original`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/preview.webp`,
    };
  }
  if (purpose === 'PORTFOLIO_IMAGE') {
    const scope = targetEntityId || 'library';
    const base = `portfolios/${userId}/${scope}/${assetId}`;
    return {
      originalKey: `${base}/original`,
      thumbKey: `${base}/thumb.webp`,
      previewKey: `${base}/preview.webp`,
    };
  }
  const ext = storageKey.includes('.') ? storageKey.split('.').pop() || 'bin' : 'bin';
  return {
    originalKey: `public-assets/${userId}/${assetId}.${ext}`,
    thumbKey: `public-assets/${userId}/${assetId}_thumb.webp`,
    previewKey: `public-assets/${userId}/${assetId}_preview.webp`,
  };
}

async function reencodeRasterImageStrippingMetadata(
  buffer: Buffer,
  mimeType: string,
): Promise<{ cleanBuffer: Buffer; width: number | null; height: number | null }> {
  // .rotate() normalizes orientation prior to Sharp stripping all EXIF/GPS/XMP tags
  const pipeline = sharp(buffer, { limitInputPixels: 40_000_000 }).rotate();
  const metadata = await pipeline.metadata();
  const width = metadata.width ?? null;
  const height = metadata.height ?? null;

  let cleanBuffer: Buffer;
  if (mimeType === 'image/jpeg') {
    cleanBuffer = await sharp(buffer, { limitInputPixels: 40_000_000 })
      .rotate()
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
  } else if (mimeType === 'image/png') {
    cleanBuffer = await sharp(buffer, { limitInputPixels: 40_000_000 })
      .rotate()
      .png({ compressionLevel: 9 })
      .toBuffer();
  } else if (mimeType === 'image/webp') {
    cleanBuffer = await sharp(buffer, { limitInputPixels: 40_000_000 })
      .rotate()
      .webp({ quality: 88 })
      .toBuffer();
  } else {
    cleanBuffer = await pipeline.toBuffer();
  }

  return { cleanBuffer, width, height };
}

export class MediaProcessor {
  private s3: S3Client;
  private bucket: string;
  private prisma = getPrismaClient();
  private scanner: IMalwareScanner;

  constructor(
    private logger: Logger,
    scanner?: IMalwareScanner,
    options?: { s3Client?: S3Client; bucket?: string },
  ) {
    this.scanner =
      scanner ||
      (process.env.NODE_ENV === 'test' ? new MockMalwareScanner() : new ClamAvDaemonScanner());

    if (options?.s3Client) {
      this.s3 = options.s3Client;
      this.bucket =
        options.bucket ||
        process.env.S3_BUCKET ||
        process.env.AWS_S3_BUCKET ||
        process.env.R2_BUCKET_NAME ||
        'creatorconnect-media-test';
    } else {
      const configured = createWorkerS3Client();
      this.s3 = configured.client;
      this.bucket = options?.bucket || configured.bucket;
    }
  }

  private async markRejected(assetId: string, purpose?: MediaUploadPurpose, reason?: string) {
    const isStructuredPurpose = purpose === 'PROFILE_AVATAR' || purpose === 'PORTFOLIO_IMAGE';
    await this.prisma.mediaAsset.update({
      where: { id: assetId },
      data: isStructuredPurpose
        ? {
            status: 'REJECTED_INVALID',
            processingStage: 'REJECTED',
            ...(reason ? { failureReason: reason.slice(0, 500) } : {}),
          }
        : { status: 'REJECTED_INVALID' },
    });
  }

  async process(job: Job<MediaJobData>): Promise<{ success: boolean; status: string }> {
    const { assetId, userId, storageKey, mimeType, mediaType, purpose } = job.data;
    this.logger.info({ assetId, mediaType, purpose }, 'Processing media asset');

    // Idempotency guard when real Prisma repository is available
    if (typeof (this.prisma.mediaAsset as any)?.findUnique === 'function') {
      const existing = await this.prisma.mediaAsset.findUnique({
        where: { id: assetId },
        select: { id: true, status: true, createdAt: true },
      });
      if (existing && (existing.status === 'ACTIVE' || existing.status === 'DELETED')) {
        this.logger.info({ assetId, status: existing.status }, 'Skipping already processed asset');
        return { success: existing.status === 'ACTIVE', status: existing.status };
      }
    }

    // 1. Fetch source object from quarantine storage
    let buffer: Buffer;
    try {
      const getRes = await this.s3.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
      );
      const streamToBuffer = (stream: any): Promise<Buffer> =>
        new Promise((resolve, reject) => {
          const chunks: any[] = [];
          stream.on('data', (chunk: any) => chunks.push(chunk));
          stream.on('error', reject);
          stream.on('end', () => resolve(Buffer.concat(chunks)));
        });
      buffer = await streamToBuffer(getRes.Body);
      if (!buffer || buffer.length === 0) {
        throw new Error('Quarantined object is empty');
      }
    } catch (err: any) {
      this.logger.error(
        { err: err?.message, assetId },
        'Failed to retrieve quarantined file from storage',
      );
      await this.markRejected(assetId, purpose, 'Quarantined object missing or unreadable');
      return { success: false, status: 'REJECTED_INVALID' };
    }

    // 2. Antivirus malware scan (ClamAV / IMalwareScanner)
    const scanResult = await this.scanner.scanBuffer(buffer);
    if (scanResult.verdict === 'INFECTED') {
      this.logger.error(
        { assetId, userId, virusName: scanResult.virusName },
        'MALWARE DETECTED: ClamAV positive match. Rejecting asset and purging from storage.',
      );
      await this.markRejected(
        assetId,
        purpose,
        `Malware detected: ${scanResult.virusName || 'INFECTED'}`,
      );
      await this.s3
        .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
        .catch(() => {});
      return { success: false, status: 'REJECTED_INVALID' };
    }

    if (scanResult.verdict === 'TIMEOUT' || scanResult.verdict === 'ERROR') {
      this.logger.warn(
        { assetId, verdict: scanResult.verdict, details: scanResult.details },
        'Antivirus scan failed or timed out. Asset remains quarantined.',
      );
      throw new Error(
        `Antivirus scan failure: ${scanResult.verdict} - ${scanResult.details || 'unknown error'}`,
      );
    }

    this.logger.info({ assetId }, 'ClamAV malware scan passed clean');

    // 3. Magic-byte signature verification via file-type
    const detected = await fileTypeFromBuffer(buffer);
    if (!detected && mediaType !== 'DOCUMENT') {
      this.logger.warn({ assetId, mimeType }, 'Could not identify magic bytes for file');
      await this.markRejected(assetId, purpose, 'Unrecognized file magic bytes');
      await this.s3
        .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
        .catch(() => {});
      return { success: false, status: 'REJECTED_INVALID' };
    }

    if (detected && detected.mime !== mimeType) {
      this.logger.warn(
        { assetId, declared: mimeType, detected: detected.mime },
        'MIME type mismatch detected by magic bytes',
      );
      await this.markRejected(
        assetId,
        purpose,
        `MIME spoofing rejected: declared ${mimeType}, detected ${detected.mime}`,
      );
      await this.s3
        .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
        .catch(() => {});
      return { success: false, status: 'REJECTED_INVALID' };
    }

    // 4. Re-encode / Strip EXIF/GPS & generate derivatives
    let width: number | null = null;
    let height: number | null = null;
    const durationSec: number | null = null;
    let thumbnailKey: string | null = null;
    let previewKey: string | null = null;

    const destination = buildDestinationKeys(job.data);
    const publicDestinationKey = destination.originalKey;
    const isReencodedPurposeImage =
      mediaType === 'IMAGE' && (purpose === 'PROFILE_AVATAR' || purpose === 'PORTFOLIO_IMAGE');

    try {
      if (mediaType === 'IMAGE') {
        const {
          cleanBuffer,
          width: w,
          height: h,
        } = await reencodeRasterImageStrippingMetadata(buffer, mimeType);
        width = w;
        height = h;

        // Generate 256x256 square WebP thumbnail (metadata-free)
        const thumbBuffer = await sharp(cleanBuffer)
          .resize(256, 256, { fit: 'cover' })
          .webp({ quality: 80 })
          .toBuffer();
        thumbnailKey = destination.thumbKey;
        await this.s3.send(
          new PutObjectCommand({
            Bucket: this.bucket,
            Key: thumbnailKey,
            Body: thumbBuffer,
            ContentType: 'image/webp',
          }),
        );

        // Generate preview card (512x512 for PROFILE_AVATAR, 640x360 for PORTFOLIO_IMAGE / GENERAL)
        const previewDimensions =
          purpose === 'PROFILE_AVATAR' ? { width: 512, height: 512 } : { width: 640, height: 360 };
        const previewBuffer = await sharp(cleanBuffer)
          .resize(previewDimensions.width, previewDimensions.height, { fit: 'cover' })
          .webp({ quality: 85 })
          .toBuffer();
        previewKey = destination.previewKey;
        await this.s3.send(
          new PutObjectCommand({
            Bucket: this.bucket,
            Key: previewKey,
            Body: previewBuffer,
            ContentType: 'image/webp',
          }),
        );

        if (isReencodedPurposeImage) {
          // Upload metadata-stripped re-encoded original rather than raw untrusted upload bytes
          await this.s3.send(
            new PutObjectCommand({
              Bucket: this.bucket,
              Key: publicDestinationKey,
              Body: cleanBuffer,
              ContentType: mimeType,
            }),
          );
        }
      } else if (mediaType === 'VIDEO') {
        thumbnailKey = destination.thumbKey;
        previewKey = destination.previewKey;
        const placeholder = await sharp({
          create: {
            width: 640,
            height: 360,
            channels: 4,
            background: { r: 18, g: 24, b: 38, alpha: 1 },
          },
        })
          .webp()
          .toBuffer();

        await Promise.all([
          this.s3.send(
            new PutObjectCommand({
              Bucket: this.bucket,
              Key: thumbnailKey,
              Body: placeholder,
              ContentType: 'image/webp',
            }),
          ),
          this.s3.send(
            new PutObjectCommand({
              Bucket: this.bucket,
              Key: previewKey,
              Body: placeholder,
              ContentType: 'image/webp',
            }),
          ),
        ]);
      } else if (mediaType === 'DOCUMENT') {
        const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const pageCount = pdf.getPageCount();
        if (pageCount > 100) {
          throw new Error('PDF exceeds 100 page limit');
        }
      }

      // 5. Idempotent copy promotion for legacy/non-reencoded assets
      if (!isReencodedPurposeImage) {
        let destinationExists = false;
        try {
          await this.s3.send(
            new HeadObjectCommand({ Bucket: this.bucket, Key: publicDestinationKey }),
          );
          destinationExists = true;
        } catch {
          destinationExists = false;
        }

        if (!destinationExists) {
          await this.s3.send(
            new CopyObjectCommand({
              Bucket: this.bucket,
              CopySource: `${this.bucket}/${storageKey}`,
              Key: publicDestinationKey,
            }),
          );
        }
      }

      // 6. Transactionally mark READY / ACTIVE (and atomically promote PROFILE_AVATAR with CAS)
      let supersededAvatar: {
        id: string;
        storageKey: string;
        thumbnailKey: string | null;
        previewKey: string | null;
      } | null = null;

      if (purpose === 'PROFILE_AVATAR' && typeof (this.prisma as any).$transaction === 'function') {
        await this.prisma.$transaction(async (tx) => {
          const updatedCount = await tx.mediaAsset.updateMany({
            where: {
              id: assetId,
              status: { in: ['PENDING_SCAN', 'QUARANTINED'] },
            },
            data: {
              status: 'ACTIVE',
              processingStage: 'READY',
              storageKey: publicDestinationKey,
              width,
              height,
              durationSec,
              thumbnailKey,
              previewKey,
              failureReason: null,
            },
          });

          if (updatedCount.count === 0) return;

          const lockedUsers = await tx.$queryRaw<
            Array<{ id: string; status: string; avatar_media_id: string | null }>
          >`
            SELECT id, status::text, avatar_media_id
            FROM users
            WHERE id = ${userId}::uuid
            FOR UPDATE
          `;
          const userRow = lockedUsers[0];
          if (!userRow || userRow.status !== 'ACTIVE') {
            return;
          }

          const currentNewAsset = await tx.mediaAsset.findUnique({
            where: { id: assetId },
            select: { createdAt: true },
          });

          let shouldReplaceAvatar = true;
          if (userRow.avatar_media_id && userRow.avatar_media_id !== assetId) {
            const existingAvatar = await tx.mediaAsset.findUnique({
              where: { id: userRow.avatar_media_id },
              select: {
                id: true,
                createdAt: true,
                storageKey: true,
                thumbnailKey: true,
                previewKey: true,
              },
            });
            if (
              existingAvatar &&
              currentNewAsset &&
              existingAvatar.createdAt.getTime() > currentNewAsset.createdAt.getTime()
            ) {
              // Concurrent newer avatar upload already won — never overwrite newer update
              shouldReplaceAvatar = false;
            } else if (existingAvatar) {
              supersededAvatar = existingAvatar;
            }
          }

          if (shouldReplaceAvatar) {
            await tx.user.update({
              where: { id: userId },
              data: {
                avatarMediaId: assetId,
                avatarUrl: null,
              },
            });
          }
        });
      } else {
        const isStructured = purpose === 'PROFILE_AVATAR' || purpose === 'PORTFOLIO_IMAGE';
        await this.prisma.mediaAsset.update({
          where: { id: assetId },
          data: {
            status: 'ACTIVE',
            ...(isStructured ? { processingStage: 'READY' as const, failureReason: null } : {}),
            storageKey: publicDestinationKey,
            width,
            height,
            durationSec,
            thumbnailKey,
            previewKey,
          },
        });
      }

      // 7. Cleanly purge quarantined source after promotion succeeds
      await this.s3
        .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
        .catch(() => {});

      // 8. Post-commit cleanup of replaced older avatar S3 objects & DB status
      if (supersededAvatar) {
        const old = supersededAvatar as {
          id: string;
          storageKey: string;
          thumbnailKey: string | null;
          previewKey: string | null;
        };
        try {
          await this.prisma.mediaAsset.updateMany({
            where: { id: old.id, status: { not: 'DELETED' } },
            data: { status: 'DELETED', processingStage: 'DELETED', deletedAt: new Date() },
          });
          const keysToPurge = [old.storageKey, old.thumbnailKey, old.previewKey].filter(
            (k): k is string => Boolean(k),
          );
          await Promise.all(
            keysToPurge.map((key) =>
              this.s3
                .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
                .catch(() => {}),
            ),
          );
        } catch {
          // CleanupScheduler reconciles any missed post-commit delete cleanly
        }
      }

      this.logger.info(
        { assetId, publicDestinationKey },
        'Media asset successfully promoted to ACTIVE',
      );
      return { success: true, status: 'ACTIVE' };
    } catch (err: any) {
      this.logger.error(
        { err: err?.message, assetId },
        'Error processing media derivatives or promoting asset',
      );
      await this.markRejected(assetId, purpose, err?.message || 'Image processing failure');
      await this.s3
        .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
        .catch(() => {});
      return { success: false, status: 'REJECTED_INVALID' };
    }
  }
}
