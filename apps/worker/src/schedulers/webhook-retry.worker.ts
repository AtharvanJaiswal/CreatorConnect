import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import type { Logger } from 'pino';

export class WebhookRetryWorker {
  private readonly prisma: PrismaClient;
  private readonly logger: Logger;

  constructor(options: { prisma?: PrismaClient; logger: Logger }) {
    this.prisma = options.prisma || getPrismaClient();
    this.logger = options.logger;
  }

  public async runScan(): Promise<{ deadLettered: number; staleRetried: number }> {
    // 1. Move signature-valid webhooks with >= 5 failed attempts to DEAD_LETTER
    const deadLetterRes = await this.prisma.webhookEventLog.updateMany({
      where: {
        status: 'FAILED',
        signatureValid: true,
        attemptCount: { gte: 5 },
      },
      data: {
        status: 'DEAD_LETTER',
      },
    });

    // 2. Identify stuck PROCESSING webhooks older than 5 minutes back to FAILED for retry
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000);
    const staleResetRes = await this.prisma.webhookEventLog.updateMany({
      where: {
        status: 'PROCESSING',
        signatureValid: true,
        updatedAt: { lt: fiveMinutesAgo },
      },
      data: {
        status: 'FAILED',
        lastError: 'Webhook lease expired during worker processing; eligible for retry',
      },
    });

    if (deadLetterRes.count > 0 || staleResetRes.count > 0) {
      this.logger.info(
        {
          deadLettered: deadLetterRes.count,
          staleReset: staleResetRes.count,
        },
        'Processed Razorpay webhook retry & dead-letter maintenance',
      );
    }

    return {
      deadLettered: deadLetterRes.count,
      staleRetried: staleResetRes.count,
    };
  }
}
