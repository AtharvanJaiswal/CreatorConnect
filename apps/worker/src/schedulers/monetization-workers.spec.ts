import { describe, expect, it, vi } from 'vitest';
import pino from 'pino';
import { SubscriptionExpiryWorker } from './subscription-expiry.worker.js';
import { WebhookRetryWorker } from './webhook-retry.worker.js';
import { PayoutReconciliationWorker } from './payout-reconciliation.worker.js';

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
    });
    expect(update).toHaveBeenCalledTimes(1);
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

  it('scans stale queued/processing payouts safely in mock mode in PayoutReconciliationWorker', async () => {
    const findMany = vi.fn().mockResolvedValueOnce([]);
    const fakePrisma: any = { payoutRequest: { findMany } };

    const worker = new PayoutReconciliationWorker({ prisma: fakePrisma, logger });
    const res = await worker.runScan();

    expect(res).toEqual({ checked: 0, settled: 0, reversed: 0 });
  });
});
