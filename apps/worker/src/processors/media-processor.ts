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
import {
  buildProcessedDestinationKeys,
  isValidPlainTextBuffer,
  resolveImageCompressionProfile,
  resolveMimePolicy,
} from '@creatorconnect/utils';
import type { Job } from 'bullmq';
import type { Logger } from 'pino';
import { createWorkerS3Client } from '../config.js';
import { ImageCompressionService } from './image-compression.service.js';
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
  mediaType: 'IMAGE' | 'AUDIO' | 'DOCUMENT';
  byteSize: number;
  purpose?: MediaUploadPurpose | undefined;
  originalName?: string | undefined;
  targetEntityId?: string | undefined;
}

function encodeCopySource(bucket: string, key: string): string {
  return `${bucket}/${key
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/')}`;
}

export class MediaProcessor {
  private s3: S3Client;
  private bucket: string;
  private prisma = getPrismaClient();
  private scanner: IMalwareScanner;
  private compressionService: ImageCompressionService;

  constructor(
    private logger: Logger,
    scanner?: IMalwareScanner,
    options?: {
      s3Client?: S3Client;
      bucket?: string;
      compressionService?: ImageCompressionService;
    },
  ) {
    this.scanner =
      scanner ||
      (process.env.NODE_ENV === 'test' ? new MockMalwareScanner() : new ClamAvDaemonScanner());
    this.compressionService = options?.compressionService || new ImageCompressionService();

    if (options?.s3Client) {
      this.s3 = options.s3Client;
      this.bucket =
        options.bucket ||
        process.env.S3_BUCKET ||
        process.env.AWS_S3_BUCKET ||
        'creatorconnect-media-test';
    } else {
      const configured = createWorkerS3Client();
      this.s3 = configured.client;
      this.bucket = options?.bucket || configured.bucket;
    }
  }

  private async markRejected(assetId: string, purpose?: MediaUploadPurpose, reason?: string) {
    const isStructuredPurpose =
      purpose === 'PROFILE_AVATAR' ||
      purpose === 'PORTFOLIO_IMAGE' ||
      purpose === 'CHAT_ATTACHMENT' ||
      purpose === 'COMMUNITY_MEDIA';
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

    if ((mediaType as string) === 'VIDEO' || mimeType.trim().toLowerCase().startsWith('video/')) {
      this.logger.warn(
        { assetId, mimeType, mediaType },
        'Rejected unsupported video asset in worker',
      );
      await this.markRejected(
        assetId,
        purpose,
        'Video uploads are not supported. Only images and documents are allowed.',
      );
      await this.s3
        .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
        .catch(() => {});
      return { success: false, status: 'REJECTED_INVALID' };
    }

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

    // 3. Magic-byte signature verification via file-type (with UTF-8 plain text fallback for text/plain)
    const normalizedDeclaredMime = mimeType.trim().toLowerCase();
    const detected = await fileTypeFromBuffer(buffer);
    const mimePolicy = resolveMimePolicy(normalizedDeclaredMime);
    if (mediaType === 'DOCUMENT' && normalizedDeclaredMime === 'text/plain') {
      if (detected || !isValidPlainTextBuffer(buffer)) {
        this.logger.warn(
          { assetId, declared: mimeType, detected: detected?.mime },
          'Invalid or spoofed plain text document detected',
        );
        await this.markRejected(
          assetId,
          purpose,
          `MIME spoofing rejected: declared ${mimeType}, detected ${detected?.mime || 'binary/non-text bytes'}`,
        );
        await this.s3
          .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
          .catch(() => {});
        return { success: false, status: 'REJECTED_INVALID' };
      }
    } else {
      if (!detected) {
        this.logger.warn({ assetId, mimeType }, 'Could not identify magic bytes for file');
        await this.markRejected(assetId, purpose, 'Unrecognized file magic bytes');
        await this.s3
          .send(new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey }))
          .catch(() => {});
        return { success: false, status: 'REJECTED_INVALID' };
      }

      const allowedMagicMimes = mimePolicy?.magicByteMimes || [normalizedDeclaredMime];
      if (!allowedMagicMimes.includes(detected.mime.toLowerCase())) {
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
    }

    // 4. Re-encode / Strip EXIF/GPS, compress oversized images to budget, & generate derivatives
    let width: number | null = null;
    let height: number | null = null;
    const durationSec: number | null = null;
    let thumbnailKey: string | null = null;
    let previewKey: string | null = null;
    let outputMimeType = mimeType;
    let processedByteSize = buffer.length;
    let originalByteSize: number | null = null;
    let wasCompressed = false;
    let destination = buildProcessedDestinationKeys(job.data);
    let publicDestinationKey = destination.originalKey;
    let uploadedProcessedImage = false;

    try {
      if (mediaType === 'IMAGE') {
        const compressionProfile = resolveImageCompressionProfile(purpose);
        if (buffer.length > compressionProfile.rawMaxBytes) {
          throw new Error(
            `Image exceeds raw upload ceiling (${compressionProfile.rawMaxBytes} bytes).`,
          );
        }

        const compressed = await this.compressionService.compressToBudget(buffer, {
          mimeType,
          purpose,
          profile: compressionProfile,
        });

        width = compressed.width;
        height = compressed.height;
        outputMimeType = compressed.mimeType;
        processedByteSize = compressed.byteSize;
        wasCompressed = compressed.wasCompressed;
        originalByteSize = compressed.wasCompressed ? compressed.originalByteSize : null;

        destination = buildProcessedDestinationKeys({
          ...job.data,
          mimeType: outputMimeType,
          wasCompressed,
        });
        publicDestinationKey = destination.originalKey;

        if (destination.thumbKey) {
          // Generate 256x256 square WebP thumbnail (metadata-free)
          const thumbBuffer = await sharp(compressed.buffer)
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
        }

        if (destination.previewKey) {
          // Generate preview card (512x512 for PROFILE_AVATAR, 640x360 for PORTFOLIO_IMAGE / GENERAL)
          const previewDimensions =
            purpose === 'PROFILE_AVATAR'
              ? { width: 512, height: 512 }
              : { width: 640, height: 360 };
          const previewBuffer = await sharp(compressed.buffer)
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
        }

        if (destination.reencodeRasterImage || wasCompressed) {
          // Upload metadata-stripped (and compressed, if oversized) image rather than raw bytes
          await this.s3.send(
            new PutObjectCommand({
              Bucket: this.bucket,
              Key: publicDestinationKey,
              Body: compressed.buffer,
              ContentType: outputMimeType,
            }),
          );
          uploadedProcessedImage = true;
        }
      } else if (mediaType === 'DOCUMENT' && normalizedDeclaredMime === 'application/pdf') {
        const pdf = await PDFDocument.load(buffer, { ignoreEncryption: true });
        const pageCount = pdf.getPageCount();
        if (pageCount > 100) {
          throw new Error('PDF exceeds 100 page limit');
        }
      }

      // 5. Idempotent copy promotion for non-reencoded assets (e.g. PDFs, audio, uncompressed general)
      if (!uploadedProcessedImage) {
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
              CopySource: encodeCopySource(this.bucket, storageKey),
              Key: publicDestinationKey,
              MetadataDirective: 'COPY',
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
              mimeType: outputMimeType,
              byteSize: processedByteSize,
              wasCompressed,
              originalByteSize,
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
        await this.prisma.mediaAsset.update({
          where: { id: assetId },
          data: {
            status: 'ACTIVE',
            processingStage: 'READY' as const,
            failureReason: null,
            storageKey: publicDestinationKey,
            mimeType: outputMimeType,
            byteSize: processedByteSize,
            wasCompressed,
            originalByteSize,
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
