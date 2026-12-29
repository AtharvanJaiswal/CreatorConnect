import { describe, expect, it, vi } from 'vitest';
import pino from 'pino';
import { SubscriptionExpiryWorker } from './subscription-expiry.worker.js';
import { WebhookRetryWorker } from './webhook-retry.worker.js';
import { PayoutReconciliationWorker } from './payout-reconciliation.worker.js';
import { EscrowAutoReleaseWorker } from './escrow-auto-release.worker.js';

describe('Monetization Background Workers', () => {
  const logger = pino({ level: 'silent' });

  it('transitions expired trials, grace periods, and overdue renewals in SubscriptionExpiryWorker', async () => {
    const updateMany = vi
      .fn()
      .mockResolvedValueOnce({ count: 2 }) // expiredTrials
      .mockResolvedValueOnce({ count: 1 }) // expiredGrace
      .mockResolvedValueOnce({ count: 3 }); // expiredActive
    const findMany = vi.fn().mockResolvedValueOnce([
      {
        id: 'sub-1',
        currentPeriodEnd: new Date('2026-01-01T00:00:00.000Z'),
        planVersion: { gracePeriodDays: 3 },
      },
    ]);
    const update = vi.fn().mockResolvedValue({});

    const fakePrisma: any = {
      userSubscription: { updateMany, findMany, update },
    };

    const worker = new SubscriptionExpiryWorker({ prisma: fakePrisma, logger });
    const res = await worker.runScan(new Date('2026-01-02T00:00:00.000Z'));

    expect(res).toEqual({
      expiredTrials: 2,
      expiredGrace: 1,
      expiredActive: 3,
      movedToGrace: 1,
      releasedStaleReservations: 0,
    });
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('sweeps stale RESERVED coupon redemptions after 30 min while preserving CAPTURED ones', async () => {
    const updateManyZero = vi.fn().mockResolvedValue({ count: 0 });
    const txUpdateRed = vi.fn().mockResolvedValue({ count: 1 });
    const txExecuteRaw = vi.fn().mockResolvedValue(1);
    const txUpdatePay = vi.fn().mockResolvedValue({ count: 1 });
    const txUpdateSub = vi.fn().mockResolvedValue({ count: 1 });

    const fakeTxCaptured: any = {
      subscriptionPayment: { count: vi.fn().mockResolvedValue(1) },
      couponRedemption: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    const fakeTxStale: any = {
      subscriptionPayment: {
        count: vi.fn().mockResolvedValue(0),
        updateMany: txUpdatePay,
      },
      couponRedemption: { updateMany: txUpdateRed },
      userSubscription: { updateMany: txUpdateSub },
      $executeRaw: txExecuteRaw,
    };

    const fakePrisma: any = {
      userSubscription: {
        updateMany: updateManyZero,
        findMany: vi.fn().mockResolvedValue([]),
      },
      couponRedemption: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'red-cap', couponId: 'c1', subscriptionId: 'sub-cap' },
          { id: 'red-stale', couponId: 'c2', subscriptionId: 'sub-stale' },
        ]),
      },
      $transaction: vi
        .fn()
        .mockImplementationOnce((cb) => cb(fakeTxCaptured))
        .mockImplementationOnce((cb) => cb(fakeTxStale)),
    };

    const worker = new SubscriptionExpiryWorker({ prisma: fakePrisma, logger });
    const res = await worker.runScan(new Date('2026-01-02T01:00:00.000Z'));

    expect(res.releasedStaleReservations).toBe(1);
    expect(txExecuteRaw).toHaveBeenCalledTimes(1);
    expect(txUpdatePay).toHaveBeenCalledTimes(1);
    expect(txUpdateSub).toHaveBeenCalledTimes(1);
  });

  it('dead-letters exhausted failed webhooks and resets stale processing leases in WebhookRetryWorker', async () => {
    const updateMany = vi
      .fn()
      .mockResolvedValueOnce({ count: 2 })
      .mockResolvedValueOnce({ count: 1 });
    const fakePrisma: any = { webhookEventLog: { updateMany } };

    const worker = new WebhookRetryWorker({ prisma: fakePrisma, logger });
    const res = await worker.runScan();

    expect(res).toEqual({ deadLettered: 2, staleRetried: 1 });
  });

  it('scans stale queued/processing payouts safely in mock mode and checks low balance in PayoutReconciliationWorker', async () => {
    const findMany = vi.fn().mockResolvedValueOnce([]);
    const aggregate = vi.fn().mockResolvedValueOnce({ _sum: { netAmountPaise: 150000 } });
    const fakePrisma: any = { payoutRequest: { findMany, aggregate } };

    const worker = new PayoutReconciliationWorker({ prisma: fakePrisma, logger });
    const res = await worker.runScan();
    expect(res).toEqual({ checked: 0, settled: 0, reversed: 0 });

    const balRes = await worker.checkLowBalance();
    expect(balRes).toEqual({
      balancePaise: null,
      pendingApprovedPaise: 150000,
      lowBalanceAlert: false,
    });
  });

  it('releases undisputed escrow after auto_release_days and skips disputed projects in EscrowAutoReleaseWorker', async () => {
    const delivUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const piUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    const outboxCreate = vi.fn().mockResolvedValue({});
    const auditCreate = vi.fn().mockResolvedValue({});
    const ledgerTxCreate = vi.fn().mockResolvedValue({});
    const ledgerEntryCreateMany = vi.fn().mockResolvedValue({ count: 2 });
    const ledgerAccountUpsert = vi.fn().mockResolvedValue({ id: 'acc-payable' });
    const ledgerAccountUpdate = vi.fn().mockResolvedValue({});

    const fakeTxForDisputed: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      project: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'proj-disp',
          status: 'ACTIVE',
          talentId: 'c1',
          currency: 'INR',
        }),
      },
      dispute: { count: vi.fn().mockResolvedValue(1) },
    };
    const fakeTxForRelease: any = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      project: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ id: 'proj-ok', status: 'ACTIVE', talentId: 'c1', currency: 'INR' }),
      },
      dispute: { count: vi.fn().mockResolvedValue(0) },
      refund: { count: vi.fn().mockResolvedValue(0) },
      ledgerAccount: {
        findUnique: vi.fn().mockResolvedValue({ id: 'acc-escrow', balance: 50000n }),
        upsert: ledgerAccountUpsert,
        update: ledgerAccountUpdate,
      },
      ledgerTransaction: { create: ledgerTxCreate },
      ledgerEntry: { createMany: ledgerEntryCreateMany },
      projectDeliverable: { updateMany: delivUpdateMany },
      paymentIntent: { updateMany: piUpdateMany },
      outboxEvent: { create: outboxCreate },
      auditLog: { create: auditCreate },
    };

    const fakePrisma: any = {
      platformSetting: {
        findMany: vi.fn().mockResolvedValue([
          { key: 'payments.auto_release_days', value: 7 },
          { key: 'platform.payout.escrow_hold_days', value: 2 },
        ]),
      },
      projectDeliverable: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'd1', projectId: 'proj-disp' },
          { id: 'd2', projectId: 'proj-ok' },
        ]),
      },
      $transaction: vi
        .fn()
        .mockImplementationOnce((cb) => cb(fakeTxForDisputed))
        .mockImplementationOnce((cb) => cb(fakeTxForRelease)),
    };

    const worker = new EscrowAutoReleaseWorker({ prisma: fakePrisma, logger });
    const res = await worker.runScan(new Date('2026-01-20T00:00:00.000Z'));

    expect(res).toEqual({
      checked: 2,
      releasedProjects: 1,
      releasedAmountPaise: 50000,
      skippedDisputed: 1,
    });
    expect(outboxCreate).toHaveBeenCalledTimes(1);
    expect(auditCreate).toHaveBeenCalledTimes(1);
  });
});
