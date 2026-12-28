import { getPrismaClient, type PayoutRequest, type PrismaClient } from '@creatorconnect/database';
import { generateUuidV7 } from '@creatorconnect/utils';
import type { Logger } from 'pino';

export interface PayoutReconciliationResult {
  checked: number;
  settled: number;
  reversed: number;
}

export interface LowBalanceCheckResult {
  balancePaise: number | null;
  pendingApprovedPaise: number;
  lowBalanceAlert: boolean;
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

  private getAccountNumber(): string | null {
    const raw = (process.env.RAZORPAYX_ACCOUNT_NUMBER || '').trim();
    if (!raw || raw.startsWith('<')) return null;
    return raw;
  }

  private getAuthHeader(): string {
    return `Basic ${Buffer.from(`${this.getKeyId()}:${this.getKeySecret()}`).toString('base64')}`;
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

  public async fetchPayoutStatus(razorpayPayoutId: string): Promise<{
    status: string;
    utr?: string;
    failure_reason?: string;
  } | null> {
    const res = await fetch(
      `https://api.razorpay.com/v1/payouts/${encodeURIComponent(razorpayPayoutId)}`,
      { method: 'GET', headers: { Authorization: this.getAuthHeader() } },
    );
    if (!res.ok) return null;
    return (await res.json()) as {
      status: string;
      utr?: string;
      failure_reason?: string;
    };
  }

  public async checkLowBalance(): Promise<LowBalanceCheckResult> {
    const agg = await this.prisma.payoutRequest.aggregate({
      where: { status: { in: ['APPROVED_STAGE_1', 'APPROVED_STAGE_2', 'QUEUED'] } },
      _sum: { netAmountPaise: true },
    });
    const pendingApprovedPaise = Number(agg._sum.netAmountPaise ?? 0);

    const accountNumber = this.getAccountNumber();
    if (!this.isLiveGatewayEnabled() || !accountNumber) {
      return {
        balancePaise: null,
        pendingApprovedPaise,
        lowBalanceAlert: false,
      };
    }

    try {
      const res = await fetch(
        `https://api.razorpay.com/v1/balance?account_number=${encodeURIComponent(accountNumber)}`,
        { method: 'GET', headers: { Authorization: this.getAuthHeader() } },
      );
      if (!res.ok) {
        return { balancePaise: null, pendingApprovedPaise, lowBalanceAlert: false };
      }

      const data = (await res.json()) as { balance?: number };
      const balancePaise =
        typeof data.balance === 'number' && Number.isFinite(data.balance)
          ? Math.floor(data.balance)
          : null;
      const lowBalanceAlert = balancePaise !== null && balancePaise < pendingApprovedPaise;

      if (lowBalanceAlert) {
        this.logger.warn(
          { balancePaise, pendingApprovedPaise },
          'RazorpayX low balance alert: business balance is below pending approved payouts',
        );
      }

      return { balancePaise, pendingApprovedPaise, lowBalanceAlert };
    } catch (err: any) {
      this.logger.warn({ err: err?.message }, 'RazorpayX business balance check warning');
      return { balancePaise: null, pendingApprovedPaise, lowBalanceAlert: false };
    }
  }

  public async runScan(now: Date = new Date()): Promise<PayoutReconciliationResult> {
    const processingCutoff = new Date(now.getTime() - 30 * 60_000);
    const queuedCutoff = new Date(now.getTime() - 60 * 60_000);
    const stale = await this.prisma.payoutRequest.findMany({
      where: {
        razorpayPayoutId: { not: null },
        OR: [
          { status: 'PROCESSING', updatedAt: { lt: processingCutoff } },
          { status: 'QUEUED', updatedAt: { lt: queuedCutoff } },
        ],
      },
      take: 50,
    });

    let settled = 0;
    let reversed = 0;

    if (!this.isLiveGatewayEnabled()) {
      return { checked: stale.length, settled, reversed };
    }

    for (const payout of stale) {
      if (!payout.razorpayPayoutId || payout.razorpayPayoutId.startsWith('pout_mock_')) {
        continue;
      }

      try {
        const data = await this.fetchPayoutStatus(payout.razorpayPayoutId);
        if (!data) continue;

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

        const feeAcc = accMap.get('REVENUE:PAYOUT_FEES');
        if (feeAcc && payout.payoutFeePaise > 0) {
          await tx.ledgerEntry.create({
            data: {
              id: generateUuidV7(),
              transactionId: txId,
              accountId: feeAcc.id,
              direction: 'DEBIT',
              amount: payout.payoutFeePaise,
              currency: payout.currency,
            },
          });
          await tx.ledgerAccount.update({
            where: { id: feeAcc.id },
            data: { balance: { decrement: payout.payoutFeePaise } },
          });
        }

        const tdsAcc = accMap.get('LIABILITIES:TDS_PAYABLE');
        if (tdsAcc && payout.tdsPaise > 0) {
          await tx.ledgerEntry.create({
            data: {
              id: generateUuidV7(),
              transactionId: txId,
              accountId: tdsAcc.id,
              direction: 'DEBIT',
              amount: payout.tdsPaise,
              currency: payout.currency,
            },
          });
          await tx.ledgerAccount.update({
            where: { id: tdsAcc.id },
            data: { balance: { decrement: payout.tdsPaise } },
          });
        }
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
