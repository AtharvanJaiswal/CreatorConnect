import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import { normalizeRedisTarget } from '@creatorconnect/utils';
import { Redis } from 'ioredis';
import type { Logger } from 'pino';

export interface SubscriptionExpiryScanResult {
  expiredTrials: number;
  movedToGrace: number;
  expiredActive: number;
  expiredGrace: number;
}

export class SubscriptionExpiryWorker {
  private readonly prisma: PrismaClient;
  private readonly logger: Logger;
  private readonly redisUrl: string | undefined;

  constructor(options: { prisma?: PrismaClient; logger: Logger; redisUrl?: string }) {
    this.prisma = options.prisma || getPrismaClient();
    this.logger = options.logger;
    this.redisUrl = options.redisUrl || process.env.REDIS_URL;
  }

  private async bumpEntitlementsVersion(): Promise<void> {
    if (!this.redisUrl) return;
    let client: Redis | null = null;
    try {
      const target = normalizeRedisTarget(this.redisUrl);
      client = new Redis(target.url, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 2000,
        commandTimeout: 1000,
        ...(target.tls ? { tls: target.tls } : {}),
      });
      await client.connect();
      await client.incr('entitlements:version');
    } catch {
      // Non-fatal best-effort cache version bump
    } finally {
      if (client) {
        try {
          await client.quit();
        } catch {
          client.disconnect();
        }
      }
    }
  }

  public async runScan(now: Date = new Date()): Promise<SubscriptionExpiryScanResult> {
    let touched = false;

    // 1. Expired TRIALING subscriptions -> EXPIRED
    const expiredTrialsRes = await this.prisma.userSubscription.updateMany({
      where: {
        status: 'TRIALING',
        trialEndsAt: { lte: now },
      },
      data: { status: 'EXPIRED' },
    });
    if (expiredTrialsRes.count > 0) touched = true;

    // 2. Expired GRACE_PERIOD -> EXPIRED
    const expiredGraceRes = await this.prisma.userSubscription.updateMany({
      where: {
        status: 'GRACE_PERIOD',
        graceEndsAt: { lte: now },
      },
      data: { status: 'EXPIRED' },
    });
    if (expiredGraceRes.count > 0) touched = true;

    // 3. ACTIVE past currentPeriodEnd with autoRenew=false OR cancelAtPeriodEnd=true -> EXPIRED
    const expiredActiveRes = await this.prisma.userSubscription.updateMany({
      where: {
        status: 'ACTIVE',
        currentPeriodEnd: { lte: now },
        OR: [{ autoRenew: false }, { cancelAtPeriodEnd: true }],
      },
      data: { status: 'EXPIRED', autoRenew: false },
    });
    if (expiredActiveRes.count > 0) touched = true;

    // 4. ACTIVE past currentPeriodEnd with autoRenew=true -> GRACE_PERIOD
    const overdueRenewals = await this.prisma.userSubscription.findMany({
      where: {
        status: 'ACTIVE',
        autoRenew: true,
        cancelAtPeriodEnd: false,
        currentPeriodEnd: { lte: now },
      },
      include: { planVersion: { select: { gracePeriodDays: true } } },
      take: 100,
    });

    for (const sub of overdueRenewals) {
      const graceDays = Math.max(1, sub.planVersion.gracePeriodDays || 3);
      const graceEndsAt = new Date(sub.currentPeriodEnd.getTime() + graceDays * 86_400_000);
      await this.prisma.userSubscription.update({
        where: { id: sub.id },
        data: {
          status: 'GRACE_PERIOD',
          graceEndsAt,
        },
      });
      touched = true;
    }

    if (touched) {
      await this.bumpEntitlementsVersion();
      this.logger.info(
        {
          expiredTrials: expiredTrialsRes.count,
          expiredGrace: expiredGraceRes.count,
          expiredActive: expiredActiveRes.count,
          movedToGrace: overdueRenewals.length,
        },
        'Processed subscription expiry & grace transitions',
      );
    }

    return {
      expiredTrials: expiredTrialsRes.count,
      movedToGrace: overdueRenewals.length,
      expiredActive: expiredActiveRes.count,
      expiredGrace: expiredGraceRes.count,
    };
  }
}
