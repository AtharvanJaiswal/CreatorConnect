import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaymentQuoteResponse } from '@creatorconnect/contracts';
import { EscrowQuoteCalculator } from './EscrowQuoteCalculator';
import { escrowService } from '../../lib/monetization/escrow-service';
import { apiClient } from '../../lib/api-client';
import {
  calculateCommissionBreakdown,
  formatInrFromPaise,
} from '../../lib/monetization/money-math';

const BASE_QUOTE: PaymentQuoteResponse = {
  projectAmountPaise: 1000000,
  currency: 'INR',
  commissionBps: 1000,
  commissionPayerMode: 'CREATOR_DEDUCTED',
  gstOnCommissionBps: 1800,
  platformFeePaise: 100000,
  gstOnFeePaise: 18000,
  totalFeeWithGstPaise: 118000,
  creatorCommissionSharePaise: 118000,
  brandCommissionSharePaise: 0,
  brandTotalPayablePaise: 1000000,
  creatorNetReceivablePaise: 882000,
};

describe('EscrowQuoteCalculator & escrowService', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders CREATOR_DEDUCTED (CREATOR_PAYS) breakdown in exact integer paise', () => {
    const html = renderToStaticMarkup(
      React.createElement(EscrowQuoteCalculator, {
        initialRupees: '10000',
        defaultMode: 'CREATOR_DEDUCTED',
        initialQuote: BASE_QUOTE,
      }),
    );

    expect(html).toContain('Creator Pays (CREATOR_PAYS)');
    expect(html).toContain(formatInrFromPaise(1000000));
    expect(html).toContain(formatInrFromPaise(882000));
  });

  it('renders BRAND_ADDED (BRAND_PAYS) breakdown so creator receives 100% of contract value', () => {
    const html = renderToStaticMarkup(
      React.createElement(EscrowQuoteCalculator, {
        initialRupees: '10000',
        defaultMode: 'BRAND_ADDED',
        initialQuote: BASE_QUOTE,
      }),
    );

    expect(html).toContain('Brand Pays (BRAND_PAYS)');
    expect(html).toContain(formatInrFromPaise(1118000));
    expect(html).toContain(formatInrFromPaise(1000000));
  });

  it('renders SPLIT mode breakdown cleanly and preserves integer-paise invariants', () => {
    const html = renderToStaticMarkup(
      React.createElement(EscrowQuoteCalculator, {
        initialRupees: '10000',
        defaultMode: 'SPLIT',
        initialQuote: BASE_QUOTE,
      }),
    );

    expect(html).toContain('50/50 Split (SPLIT)');
    expect(html).toContain(formatInrFromPaise(1059000));
    expect(html).toContain(formatInrFromPaise(941000));

    // Odd-paisa invariance check
    const oddSplit = calculateCommissionBreakdown({
      projectAmountPaise: 1001,
      commissionBps: 1000,
      gstOnCommissionBps: 1800,
      payerMode: 'SPLIT',
    });
    expect(oddSplit.brandFeePaise + oddSplit.creatorFeePaise).toBe(oddSplit.platformFeePaise);
    expect(oddSplit.brandGstPaise + oddSplit.creatorGstPaise).toBe(oddSplit.gstOnFeePaise);
  });

  it('creates intent, opens Razorpay checkout, confirms intent, and refreshes escrow balance', async () => {
    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        id: 'intent-1',
        projectId: 'proj-1',
        deliverableId: null,
        clientId: 'brand-1',
        amount: 500000,
        currency: 'INR',
        platformFee: 50000,
        brandTotalPayablePaise: 500000,
        status: 'REQUIRES_PAYMENT_METHOD',
        provider: 'RAZORPAY',
        providerOrderId: 'order_Live123',
        providerPaymentId: null,
        idempotencyKey: 'idem-1',
        clientSecret: null,
        errorMessage: null,
        version: 1,
        createdAt: '2026-12-20T10:00:00.000Z',
        updatedAt: '2026-12-20T10:00:00.000Z',
      })
      .mockResolvedValueOnce({
        id: 'intent-1',
        status: 'SUCCEEDED',
        providerPaymentId: 'pay_Rzp999',
      });

    vi.spyOn(apiClient, 'get').mockResolvedValue({
      projectId: 'proj-1',
      balance: 500000,
      currency: 'INR',
    });

    const openCheckout = vi.fn(async (opts) => {
      await opts.handler({ razorpay_payment_id: 'pay_Rzp999', razorpay_order_id: 'order_Live123' });
    });

    const result = await escrowService.fundProjectEscrow(
      {
        projectId: '11111111-1111-4111-8111-111111111111',
        amountPaise: 500000,
        projectTitle: 'Diwali Reel Campaign',
        razorpayKeyId: 'rzp_test_key',
        checkoutAdapter: { openCheckout },
      },
      'tok-brand',
    );

    expect(openCheckout).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenNthCalledWith(
      2,
      '/api/v1/payments/intents/intent-1/confirm',
      { providerPaymentId: 'pay_Rzp999' },
      { token: 'tok-brand' },
    );
    expect(result.escrow.balance).toBe(500000);
  });
});
