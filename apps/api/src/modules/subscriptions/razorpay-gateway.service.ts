import crypto from 'node:crypto';

export interface CreateGatewayOrderParams {
  amountPaise: number;
  currency: string;
  receipt: string;
  offerId?: string | null;
  notes?: Record<string, string>;
}

export interface CreateGatewayPlanParams {
  period: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  name: string;
  amountPaise: number;
  currency: string;
  description?: string;
}

export interface CreateGatewaySubscriptionParams {
  razorpayPlanId: string;
  totalCount: number;
  offerId?: string | null;
  notes?: Record<string, string>;
}

export interface CreateRazorpayXContactParams {
  userId: string;
  name: string;
  email: string;
}

export interface CreateRazorpayXFundAccountParams {
  contactId: string;
  accountType: 'BANK_ACCOUNT' | 'UPI';
  accountHolderName: string;
  accountNumber?: string;
  ifscCode?: string;
  vpa?: string;
}

export interface CreateRazorpayXPayoutParams {
  accountNumber: string;
  fundAccountId: string;
  amountPaise: number;
  currency: string;
  mode: 'UPI' | 'IMPS' | 'RTGS' | 'NEFT';
  idempotencyKey: string;
  referenceId: string;
  narration: string;
}

export class RazorpayGatewayService {
  private getKeyId(): string {
    return (process.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder_key').trim();
  }

  private getKeySecret(): string {
    return (process.env.RAZORPAY_KEY_SECRET || 'rzp_test_placeholder_secret').trim();
  }

  private getWebhookSecret(override?: string): string {
    return (override || process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_webhook_secret_dev').trim();
  }

  public isMockMode(): boolean {
    const providerMode = (process.env.PAYMENTS_PROVIDER || 'mock').trim().toLowerCase();
    const keyId = this.getKeyId();
    return (
      providerMode === 'mock' ||
      !keyId ||
      keyId.startsWith('<') ||
      keyId === 'rzp_test_placeholder_key'
    );
  }

  public getPublicKeyId(): string {
    return this.getKeyId();
  }

  public getAccountNumber(): string | null {
    const raw = (process.env.RAZORPAYX_ACCOUNT_NUMBER || '').trim();
    if (!raw || raw.startsWith('<')) return null;
    return raw;
  }

  public maskAccountNumber(accountNumber: string | null): string | null {
    if (!accountNumber) return null;
    const clean = accountNumber.trim();
    if (clean.length <= 4) return 'XXXX';
    return `${'X'.repeat(clean.length - 4)}${clean.slice(-4)}`;
  }

  private getAuthHeader(): string {
    return `Basic ${Buffer.from(`${this.getKeyId()}:${this.getKeySecret()}`).toString('base64')}`;
  }

  public verifyWebhookSignature(
    rawBody: string | Buffer,
    signature: string,
    secretOverride?: string,
  ): boolean {
    if (!signature || typeof signature !== 'string') return false;
    const secret = this.getWebhookSecret(secretOverride);
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature.trim(), 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  public async createOrder(
    params: CreateGatewayOrderParams,
  ): Promise<{ razorpayOrderId: string; keyId: string; isMock: boolean }> {
    if (this.isMockMode()) {
      const hash = crypto
        .createHash('sha256')
        .update(`order:${params.receipt}:${params.amountPaise}:${Date.now()}`)
        .digest('hex')
        .slice(0, 14);
      return {
        razorpayOrderId: `order_mock_${hash}`,
        keyId: this.getKeyId(),
        isMock: true,
      };
    }

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.getAuthHeader(),
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        currency: params.currency,
        receipt: params.receipt,
        ...(params.offerId ? { offer_id: params.offerId } : {}),
        ...(params.notes ? { notes: params.notes } : {}),
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Razorpay order creation failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { id: string };
    return {
      razorpayOrderId: data.id,
      keyId: this.getKeyId(),
      isMock: false,
    };
  }

  public async createPlan(params: CreateGatewayPlanParams): Promise<{ razorpayPlanId: string }> {
    if (this.isMockMode()) {
      const hash = crypto
        .createHash('sha256')
        .update(`plan:${params.name}:${params.amountPaise}:${params.period}`)
        .digest('hex')
        .slice(0, 14);
      return { razorpayPlanId: `plan_mock_${hash}` };
    }

    const res = await fetch('https://api.razorpay.com/v1/plans', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.getAuthHeader(),
      },
      body: JSON.stringify({
        period: params.period,
        interval: params.interval,
        item: {
          name: params.name,
          amount: params.amountPaise,
          currency: params.currency,
          description: params.description ?? params.name,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Razorpay plan creation failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { id: string };
    return { razorpayPlanId: data.id };
  }

  public async createSubscription(
    params: CreateGatewaySubscriptionParams,
  ): Promise<{ razorpaySubscriptionId: string; keyId: string; isMock: boolean }> {
    if (this.isMockMode()) {
      const hash = crypto
        .createHash('sha256')
        .update(`sub:${params.razorpayPlanId}:${Date.now()}`)
        .digest('hex')
        .slice(0, 14);
      return {
        razorpaySubscriptionId: `sub_mock_${hash}`,
        keyId: this.getKeyId(),
        isMock: true,
      };
    }

    const res = await fetch('https://api.razorpay.com/v1/subscriptions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.getAuthHeader(),
      },
      body: JSON.stringify({
        plan_id: params.razorpayPlanId,
        total_count: params.totalCount,
        customer_notify: 1,
        ...(params.offerId ? { offer_id: params.offerId } : {}),
        ...(params.notes ? { notes: params.notes } : {}),
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Razorpay subscription creation failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { id: string };
    return {
      razorpaySubscriptionId: data.id,
      keyId: this.getKeyId(),
      isMock: false,
    };
  }

  public async cancelSubscription(
    razorpaySubscriptionId: string,
    cancelAtCycleEnd: boolean,
  ): Promise<void> {
    if (this.isMockMode() || razorpaySubscriptionId.startsWith('sub_mock_')) {
      return;
    }

    const res = await fetch(
      `https://api.razorpay.com/v1/subscriptions/${encodeURIComponent(razorpaySubscriptionId)}/cancel`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: this.getAuthHeader(),
        },
        body: JSON.stringify({ cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0 }),
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Razorpay subscription cancel failed (${res.status}): ${errText}`);
    }
  }

  // ============================================================================
  // RazorpayX Contact, Fund Account & Payouts API
  // ============================================================================

  public async createContact(
    params: CreateRazorpayXContactParams,
  ): Promise<{ razorpayContactId: string }> {
    if (this.isMockMode()) {
      const hash = crypto
        .createHash('sha256')
        .update(`cont:${params.userId}`)
        .digest('hex')
        .slice(0, 14);
      return { razorpayContactId: `cont_mock_${hash}` };
    }

    const res = await fetch('https://api.razorpay.com/v1/contacts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.getAuthHeader(),
      },
      body: JSON.stringify({
        name: params.name,
        email: params.email,
        type: 'vendor',
        reference_id: params.userId,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`RazorpayX contact creation failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { id: string };
    return { razorpayContactId: data.id };
  }

  public async createFundAccount(
    params: CreateRazorpayXFundAccountParams,
  ): Promise<{ razorpayFundAccountId: string }> {
    if (this.isMockMode()) {
      const hash = crypto
        .createHash('sha256')
        .update(
          `fa:${params.contactId}:${params.accountType}:${params.accountNumber || params.vpa || ''}`,
        )
        .digest('hex')
        .slice(0, 14);
      return { razorpayFundAccountId: `fa_mock_${hash}` };
    }

    const body =
      params.accountType === 'UPI'
        ? {
            contact_id: params.contactId,
            account_type: 'vpa',
            vpa: { address: params.vpa },
          }
        : {
            contact_id: params.contactId,
            account_type: 'bank_account',
            bank_account: {
              name: params.accountHolderName,
              ifsc: params.ifscCode,
              account_number: params.accountNumber,
            },
          };

    const res = await fetch('https://api.razorpay.com/v1/fund_accounts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.getAuthHeader(),
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`RazorpayX fund account creation failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { id: string };
    return { razorpayFundAccountId: data.id };
  }

  public async createPayout(params: CreateRazorpayXPayoutParams): Promise<{
    razorpayPayoutId: string;
    status: 'queued' | 'processing' | 'processed';
    utr?: string;
  }> {
    if (this.isMockMode()) {
      const hash = crypto
        .createHash('sha256')
        .update(`pout:${params.idempotencyKey}:${params.amountPaise}`)
        .digest('hex')
        .slice(0, 14);
      return {
        razorpayPayoutId: `pout_mock_${hash}`,
        status: 'processing',
      };
    }

    const res = await fetch('https://api.razorpay.com/v1/payouts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: this.getAuthHeader(),
        'X-Payout-Idempotency': params.idempotencyKey,
      },
      body: JSON.stringify({
        account_number: params.accountNumber,
        fund_account_id: params.fundAccountId,
        amount: params.amountPaise,
        currency: params.currency,
        mode: params.mode,
        purpose: 'payout',
        queue_if_low_balance: true,
        reference_id: params.referenceId,
        narration: params.narration,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`RazorpayX payout dispatch failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { id: string; status: string; utr?: string };
    const normalizedStatus =
      data.status === 'processed'
        ? 'processed'
        : data.status === 'queued'
          ? 'queued'
          : 'processing';
    return {
      razorpayPayoutId: data.id,
      status: normalizedStatus,
      ...(data.utr ? { utr: data.utr } : {}),
    };
  }

  public async fetchPayoutStatus(razorpayPayoutId: string): Promise<{
    razorpayPayoutId: string;
    status: string;
    utr?: string;
    failureReason?: string;
  }> {
    if (this.isMockMode() || razorpayPayoutId.startsWith('pout_mock_')) {
      return {
        razorpayPayoutId,
        status: 'processing',
      };
    }

    const res = await fetch(
      `https://api.razorpay.com/v1/payouts/${encodeURIComponent(razorpayPayoutId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: this.getAuthHeader(),
        },
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`RazorpayX payout status fetch failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as {
      id: string;
      status: string;
      utr?: string;
      failure_reason?: string;
    };
    return {
      razorpayPayoutId: data.id,
      status: data.status,
      ...(data.utr ? { utr: data.utr } : {}),
      ...(data.failure_reason ? { failureReason: data.failure_reason } : {}),
    };
  }

  public async fetchBusinessBalance(): Promise<{
    balancePaise: number | null;
    currency: string;
    isMock: boolean;
    accountNumberMasked: string | null;
  }> {
    const accountNumber = this.getAccountNumber();
    const accountNumberMasked = this.maskAccountNumber(accountNumber);

    if (this.isMockMode() || !accountNumber) {
      return {
        balancePaise: null,
        currency: 'INR',
        isMock: this.isMockMode(),
        accountNumberMasked,
      };
    }

    const res = await fetch(
      `https://api.razorpay.com/v1/balance?account_number=${encodeURIComponent(accountNumber)}`,
      {
        method: 'GET',
        headers: {
          Authorization: this.getAuthHeader(),
        },
      },
    );

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`RazorpayX balance fetch failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as { balance?: number; currency?: string };
    return {
      balancePaise:
        typeof data.balance === 'number' && Number.isFinite(data.balance)
          ? Math.floor(data.balance)
          : null,
      currency: data.currency || 'INR',
      isMock: false,
      accountNumberMasked,
    };
  }
}

export const razorpayGatewayService = new RazorpayGatewayService();
