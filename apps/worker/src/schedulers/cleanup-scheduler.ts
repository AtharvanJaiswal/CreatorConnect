import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import type { Queue } from 'bullmq';
import type { Logger } from 'pino';
import { createWorkerS3Client } from '../config.js';
import { MessageRequestExpiryWorker } from './message-request-expiry.worker.js';

export class CleanupScheduler {
  private prisma: PrismaClient;
  private s3: S3Client;
  private bucket: string;
  private expiryWorker: MessageRequestExpiryWorker;

  constructor(
    private logger: Logger,
    prisma?: PrismaClient,
    expiryWorker?: MessageRequestExpiryWorker,
    options?: { s3Client?: S3Client; bucket?: string },
  ) {
    this.prisma = prisma || getPrismaClient();
    this.expiryWorker =
      expiryWorker ||
      new MessageRequestExpiryWorker({
        prisma: this.prisma,
        logger: this.logger,
      });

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

  async cleanupExpiredQuarantine(): Promise<number> {
    const now = new Date();
    const expired = await this.prisma.mediaAsset.findMany({
      where: {
        status: 'QUARANTINED',
        expiresAt: { lt: now },
      },
      take: 100,
    });

    for (const asset of expired) {
      const keysToDelete = Array.from(
        new Set([asset.storageKey, asset.quarantineKey].filter((k): k is string => Boolean(k))),
      );
      for (const key of keysToDelete) {
        try {
          await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
        } catch (err) {
          this.logger.warn(
            { err: (err as Error)?.message, assetId: asset.id },
            'Failed to delete expired quarantine object from S3',
          );
        }
      }

      await this.prisma.mediaAsset.update({
        where: { id: asset.id },
        data: {
          status: 'DELETED',
          processingStage: 'DELETED',
          deletedAt: new Date(),
        },
      });
    }

    if (expired.length > 0) {
      this.logger.info({ count: expired.length }, 'Cleaned up expired quarantined uploads');
    }
    return expired.length;
  }

  async reconcileStalePendingScan(queue?: Queue): Promise<number> {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
    const stale = await this.prisma.mediaAsset.findMany({
      where: {
        status: 'PENDING_SCAN',
        updatedAt: { lt: thirtyMinutesAgo },
      },
      take: 50,
    });

    if (queue && stale.length > 0) {
      for (const asset of stale) {
        await queue.add(
          'media-scan-and-process',
          {
            assetId: asset.id,
            userId: asset.userId,
            storageKey: asset.storageKey,
            mimeType: asset.mimeType,
            mediaType: asset.mediaType,
            byteSize: asset.byteSize,
            purpose: asset.purpose,
            targetEntityId: asset.targetEntityId ?? undefined,
          },
          { jobId: asset.id, attempts: 3, removeOnComplete: true },
        );
      }
      this.logger.info({ count: stale.length }, 'Re-enqueued stale PENDING_SCAN media assets');
    }

    return stale.length;
  }

  async closeExpiredAssignments(): Promise<number> {
    const res = await this.prisma.assignment.updateMany({
      where: {
        status: 'PUBLISHED',
        deadline: { lte: new Date() },
      },
      data: {
        status: 'CLOSED',
      },
    });

    if (res.count > 0) {
      this.logger.info({ count: res.count }, 'Closed expired published assignments');
    }
    return res.count;
  }

  async sweepExpiredMessageRequests(): Promise<number> {
    const sweepResult = await this.expiryWorker.expirePendingRequests();
    return sweepResult.expired;
  }
}
