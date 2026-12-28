import { getPrismaClient, type PrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type { Logger } from 'pino';

export interface EscrowAutoReleaseResult {
  checked: number;
  releasedProjects: number;
  releasedAmountPaise: number;
  skippedDisputed: number;
}

export class EscrowAutoReleaseWorker {
  private readonly prisma: PrismaClient;
  private readonly logger: Logger;

  constructor(options: { prisma?: PrismaClient; logger: Logger }) {
    this.prisma = options.prisma || getPrismaClient();
    this.logger = options.logger;
  }

  private toInt(raw: unknown, fallback: number): number {
    if (raw === null || raw === undefined) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.floor(n) : fallback;
  }

  public async runScan(now: Date = new Date()): Promise<EscrowAutoReleaseResult> {
    const settings = await this.prisma.platformSetting.findMany({
      where: {
        key: { in: ['payments.auto_release_days', 'platform.payout.escrow_hold_days'] },
      },
    });
    const settingsMap = new Map(settings.map((s) => [s.key, s.value]));

    const autoReleaseDays = this.toInt(settingsMap.get('payments.auto_release_days'), 7);
    const holdDays = Math.max(
      0,
      this.toInt(settingsMap.get('platform.payout.escrow_hold_days'), 0),
    );

    if (autoReleaseDays <= 0) {
      return { checked: 0, releasedProjects: 0, releasedAmountPaise: 0, skippedDisputed: 0 };
    }

    const cutoff = new Date(now.getTime() - autoReleaseDays * 86_400_000);
    const overdueDeliverables = await this.prisma.projectDeliverable.findMany({
      where: {
        status: 'SUBMITTED',
        submittedAt: { not: null, lte: cutoff },
        project: {
          status: { notIn: ['DISPUTED', 'CANCELLED', 'COMPLETED'] },
        },
      },
      select: {
        id: true,
        projectId: true,
      },
      take: 100,
    });

    const projectIds = Array.from(new Set(overdueDeliverables.map((d) => d.projectId)));
    let releasedProjects = 0;
    let releasedAmountPaise = 0;
    let skippedDisputed = 0;

    for (const projectId of projectIds) {
      try {
        const outcome = await this.prisma.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT id FROM "projects" WHERE id = ${projectId}::uuid FOR UPDATE`;

          const project = await tx.project.findUnique({ where: { id: projectId } });
          if (!project || ['DISPUTED', 'CANCELLED', 'COMPLETED'].includes(project.status)) {
            return { status: 'skipped_status' as const, amount: 0 };
          }

          const openDisputes = await tx.dispute.count({
            where: {
              projectId,
              status: { in: ['OPEN', 'UNDER_REVIEW', 'EVIDENCE_REQUESTED'] },
            },
          });
          if (openDisputes > 0) {
            return { status: 'skipped_disputed' as const, amount: 0 };
          }

          const inFlightRefunds = await tx.refund.count({
            where: {
              projectId,
              status: { in: ['PENDING', 'PROCESSING'] },
            },
          });
          if (inFlightRefunds > 0) {
            return { status: 'skipped_refund' as const, amount: 0 };
          }

          const escrowAccountCode = `LIABILITIES:ESCROW_HOLDING:${projectId}`;
          const escrowAcc = await tx.ledgerAccount.findUnique({
            where: { code: escrowAccountCode },
          });
          const escrowBalance = Number(escrowAcc?.balance ?? 0n);
          if (!escrowAcc || escrowBalance <= 0) {
            return { status: 'no_balance' as const, amount: 0 };
          }

          const creatorPayableCode = `LIABILITIES:CREATOR_PAYABLE:${project.talentId}`;
          const payableAcc = await tx.ledgerAccount.upsert({
            where: { code: creatorPayableCode },
            update: { balance: { increment: BigInt(escrowBalance) } },
            create: {
              id: generateUuidV7(),
              code: creatorPayableCode,
              name: `Creator Payable for ${project.talentId}`,
              type: 'LIABILITY',
              currency: project.currency,
              userId: project.talentId,
              balance: BigInt(escrowBalance),
            },
          });

          await tx.ledgerAccount.update({
            where: { id: escrowAcc.id },
            data: { balance: { decrement: BigInt(escrowBalance) } },
          });

          const ledgerTxId = generateUuidV7();
          await tx.ledgerTransaction.create({
            data: {
              id: ledgerTxId,
              type: 'ESCROW_RELEASE_TO_CREATOR',
              description: `Auto-released milestone escrow after ${autoReleaseDays}d review window for project ${projectId}`,
            },
          });

          await tx.ledgerEntry.createMany({
            data: [
              {
                id: generateUuidV7(),
                transactionId: ledgerTxId,
                accountId: escrowAcc.id,
                direction: 'DEBIT',
                amount: escrowBalance,
                currency: project.currency,
              },
              {
                id: generateUuidV7(),
                transactionId: ledgerTxId,
                accountId: payableAcc.id,
                direction: 'CREDIT',
                amount: escrowBalance,
                currency: project.currency,
              },
            ],
          });

          await tx.projectDeliverable.updateMany({
            where: {
              projectId,
              status: 'SUBMITTED',
              submittedAt: { lte: cutoff },
            },
            data: {
              status: 'APPROVED',
              approvedAt: now,
            },
          });

          const withdrawableAfter = new Date(now.getTime() + holdDays * 86_400_000);
          await tx.paymentIntent.updateMany({
            where: {
              projectId,
              status: 'SUCCEEDED',
              escrowReleasedAt: null,
            },
            data: {
              escrowReleasedAt: now,
              withdrawableAfter,
            },
          });

          await tx.outboxEvent.create({
            data: {
              id: generateUuidV7(),
              eventType: 'escrow.released.v1',
              aggregateType: 'Project',
              aggregateId: projectId,
              payload: {
                projectId,
                talentId: project.talentId,
                releasedAmount: escrowBalance,
                currency: project.currency,
                autoReleased: true,
                autoReleaseDays,
              },
              status: 'PENDING',
            },
          });

          await tx.auditLog.create({
            data: {
              id: generateUuidV7(),
              action: 'ESCROW_AUTO_RELEASED',
              entity: 'Project',
              entityId: projectId,
              metadata: {
                projectId,
                talentId: project.talentId,
                releasedAmountPaise: escrowBalance,
                autoReleaseDays,
              },
            },
          });

          return { status: 'released' as const, amount: escrowBalance };
        });

        if (outcome.status === 'released') {
          releasedProjects++;
          releasedAmountPaise += outcome.amount;
        } else if (outcome.status === 'skipped_disputed') {
          skippedDisputed++;
        }
      } catch (err: any) {
        this.logger.warn(
          { err: err?.message, projectId },
          'EscrowAutoReleaseWorker project scan warning',
        );
      }
    }

    return {
      checked: projectIds.length,
      releasedProjects,
      releasedAmountPaise,
      skippedDisputed,
    };
  }
}
