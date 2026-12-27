import { getPrismaClient, type PayoutRequest, type PrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type { Logger } from 'pino';

export interface PayoutReconciliationResult {
  checked: number;
  settled: number;
  reversed: number;
}

export class PayoutReconciliationWorker {
  private readonly prisma: PrismaClient;
  private readonly logger: Logger;

  constructor(options: { prisma?: PrismaClient; logger: Logger }) {
    this.prisma = options.prisma || getPrismaClient();
    this.logger = options.logger;
  }

  private getKeyId(): string {
    return (process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder_key').trim();
  }

  private getKeySecret(): string {
    return (process.env.RAZORPAY_KEY_SECRET || 'rzp_test_placeholder_secret').trim();
  }

  private isLiveGatewayEnabled(): boolean {
    const providerMode = (process.env.PAYMENTS_PROVIDER || 'mock').trim().toLowerCase();
    const keyId = this.getKeyId();
    return (
      providerMode !== 'mock' &&
      Boolean(keyId) &&
      !keyId.startsWith('<') &&
      keyId !== 'rzp_test_placeholder_key'
    );
  }

  public async runScan(now: Date = new Date()): Promise<PayoutReconciliationResult> {
    const staleThreshold = new Date(now.getTime() - 15 * 60_000);
    const stale = await this.prisma.payoutRequest.findMany({
      where: {
        status: { in: ['QUEUED', 'PROCESSING'] },
        razorpayPayoutId: { not: null },
        updatedAt: { lt: staleThreshold },
      },
      take: 50,
    });

    let settled = 0;
    let reversed = 0;

    if (!this.isLiveGatewayEnabled()) {
      return { checked: stale.length, settled, reversed };
    }

    const authHeader = `Basic ${Buffer.from(`${this.getKeyId()}:${this.getKeySecret()}`).toString('base64')}`;

    for (const payout of stale) {
      if (!payout.razorpayPayoutId || payout.razorpayPayoutId.startsWith('pout_mock_')) {
        continue;
      }

      try {
        const res = await fetch(
          `https://api.razorpay.com/v1/payouts/${encodeURIComponent(payout.razorpayPayoutId)}`,
          { method: 'GET', headers: { Authorization: authHeader } },
        );
        if (!res.ok) continue;

        const data = (await res.json()) as {
          status: string;
          utr?: string;
          failure_reason?: string;
        };

        if (data.status === 'processed') {
          await this.prisma.payoutRequest.update({
            where: { id: payout.id },
            data: {
              status: 'PROCESSED',
              utr: data.utr || payout.utr,
              processedAt: now,
            },
          });
          settled++;
        } else if (
          data.status === 'reversed' ||
          data.status === 'rejected' ||
          data.status === 'cancelled'
        ) {
          await this.reverseStalePayout(
            payout,
            data.failure_reason || data.status,
            data.status === 'reversed',
          );
          reversed++;
        }
      } catch (err: any) {
        this.logger.warn(
          { err: err?.message, payoutId: payout.id },
          'Payout reconciliation poll warning',
        );
      }
    }

    return { checked: stale.length, settled, reversed };
  }

  private async reverseStalePayout(
    payout: PayoutRequest,
    reason: string,
    isReversed: boolean,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.payoutRequest.findUnique({ where: { id: payout.id } });
      if (!current || ['REVERSED', 'FAILED', 'CANCELLED'].includes(current.status)) {
        return;
      }

      const payableCode = `LIABILITIES:CREATOR_PAYABLE:${payout.userId}`;
      const accs = await tx.ledgerAccount.findMany({
        where: {
          code: {
            in: [
              payableCode,
              'ASSETS:BANK_PAYOUT_CLEARING',
              'REVENUE:PAYOUT_FEES',
              'LIABILITIES:TDS_PAYABLE',
            ],
          },
        },
      });
      const accMap = new Map(accs.map((a) => [a.code, a]));

      const txId = generateUuidV7();
      await tx.ledgerTransaction.create({
        data: {
          id: txId,
          type: 'PAYOUT_RECONCILE_REVERSAL',
          description: `Reconciled reversal for payout ${payout.id}: ${reason}`,
        },
      });

      const payableAcc = accMap.get(payableCode);
      const bankAcc = accMap.get('ASSETS:BANK_PAYOUT_CLEARING');
      if (payableAcc && bankAcc) {
        await tx.ledgerEntry.create({
          data: {
            id: generateUuidV7(),
            transactionId: txId,
            accountId: payableAcc.id,
            direction: 'CREDIT',
            amount: payout.grossAmountPaise,
            currency: payout.currency,
          },
        });
        await tx.ledgerAccount.update({
          where: { id: payableAcc.id },
          data: { balance: { increment: payout.grossAmountPaise } },
        });

        await tx.ledgerEntry.create({
          data: {
            id: generateUuidV7(),
            transactionId: txId,
            accountId: bankAcc.id,
            direction: 'DEBIT',
            amount: payout.netAmountPaise,
            currency: payout.currency,
          },
        });
        await tx.ledgerAccount.update({
          where: { id: bankAcc.id },
          data: { balance: { increment: payout.netAmountPaise } },
        });
      }

      await tx.payoutRequest.update({
        where: { id: payout.id },
        data: {
          status: isReversed ? 'REVERSED' : 'FAILED',
          failureReason: reason,
          ...(isReversed ? { reversedAt: new Date() } : {}),
        },
      });
    });
  }
}
