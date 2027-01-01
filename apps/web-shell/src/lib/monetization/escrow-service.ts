import type {
  CommissionPayerMode,
  ConfirmPaymentIntentInput,
  CreatePaymentIntentInput,
  PaymentIntentResponse,
  PaymentProvider,
  PaymentQuoteResponse,
} from '@creatorconnect/contracts';
import { generateUuidV7 } from '@creatorconnect/utils';
import { apiClient } from '../api-client';
import { createBrowserRazorpayAdapter, type CheckoutAdapter } from './razorpay-loader';

export interface ProjectEscrowBalance {
  projectId: string;
  balance: number;
  currency: string;
}

export interface FundProjectEscrowParams {
  projectId: string;
  amountPaise: number;
  projectTitle?: string | undefined;
  userName?: string | null | undefined;
  userEmail?: string | null | undefined;
  provider?: PaymentProvider | undefined;
  razorpayKeyId?: string | null | undefined;
  checkoutAdapter?: CheckoutAdapter | undefined;
  onStatusChange?:
    ((status: 'CREATING_INTENT' | 'AWAITING_CHECKOUT' | 'CONFIRMING') => void) | undefined;
}

export function getPublicRazorpayKeyId(): string | null {
  const key = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim();
  return key && key.length > 0 ? key : null;
}

export const escrowService = {
  async getProjectEscrow(projectId: string, token?: string | null): Promise<ProjectEscrowBalance> {
    return apiClient.get<ProjectEscrowBalance>(
      `/api/v1/payments/projects/${encodeURIComponent(projectId)}/escrow`,
      { token },
    );
  },

  async getQuote(
    amountPaise: number,
    token?: string | null,
    customCommissionBps?: number,
    signal?: AbortSignal,
  ): Promise<PaymentQuoteResponse> {
    return apiClient.get<PaymentQuoteResponse>('/api/v1/payments/quote', {
      token,
      ...(signal ? { signal } : {}),
      params: {
        amountPaise: Math.max(100, Math.trunc(amountPaise)),
        ...(customCommissionBps !== undefined ? { customCommissionBps } : {}),
      },
    });
  },

  async createPaymentIntent(
    input: CreatePaymentIntentInput,
    token?: string | null,
  ): Promise<PaymentIntentResponse> {
    return apiClient.post<PaymentIntentResponse>('/api/v1/payments/intents', input, {
      token,
    });
  },

  async confirmPaymentIntent(
    intentId: string,
    input: ConfirmPaymentIntentInput,
    token?: string | null,
  ): Promise<PaymentIntentResponse> {
    return apiClient.post<PaymentIntentResponse>(
      `/api/v1/payments/intents/${encodeURIComponent(intentId)}/confirm`,
      input,
      { token },
    );
  },

  async releaseProjectEscrow(
    projectId: string,
    token?: string | null,
  ): Promise<{ releasedAmount: number; currency: string }> {
    return apiClient.post<{ releasedAmount: number; currency: string }>(
      `/api/v1/payments/projects/${encodeURIComponent(projectId)}/escrow/release`,
      {},
      { token },
    );
  },

  async fundProjectEscrow(
    params: FundProjectEscrowParams,
    token?: string | null,
  ): Promise<{ intent: PaymentIntentResponse; escrow: ProjectEscrowBalance }> {
    const publicKey = params.razorpayKeyId ?? getPublicRazorpayKeyId();
    const resolvedProvider: PaymentProvider =
      params.provider ?? (publicKey ? 'RAZORPAY' : 'SANDBOX_MOCK');

    params.onStatusChange?.('CREATING_INTENT');
    const intent = await this.createPaymentIntent(
      {
        projectId: params.projectId,
        amount: Math.max(100, Math.trunc(params.amountPaise)),
        currency: 'INR',
        provider: resolvedProvider,
        idempotencyKey: `escrow_${params.projectId.slice(0, 8)}_${generateUuidV7()}`,
      },
      token,
    );

    const payablePaise = intent.brandTotalPayablePaise ?? intent.amount;

    if (
      resolvedProvider === 'RAZORPAY' &&
      publicKey &&
      intent.providerOrderId &&
      !intent.providerOrderId.startsWith('mock_')
    ) {
      params.onStatusChange?.('AWAITING_CHECKOUT');
      const adapter = params.checkoutAdapter ?? createBrowserRazorpayAdapter();
      const confirmedIntent = await new Promise<PaymentIntentResponse>((resolve, reject) => {
        void adapter
          .openCheckout({
            key: publicKey,
            amount: payablePaise,
            currency: intent.currency,
            name: 'CreatorPeep Escrow',
            description: params.projectTitle
              ? `Project Escrow: ${params.projectTitle}`
              : 'Project Milestone Escrow',
            order_id: intent.providerOrderId ?? undefined,
            prefill: {
              ...(params.userName ? { name: params.userName } : {}),
              ...(params.userEmail ? { email: params.userEmail } : {}),
            },
            theme: { color: '#FFD64A' },
            handler: async (rzpResponse) => {
              try {
                params.onStatusChange?.('CONFIRMING');
                const confirmed = await this.confirmPaymentIntent(
                  intent.id,
                  { providerPaymentId: rzpResponse.razorpay_payment_id },
                  token,
                );
                resolve(confirmed);
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => {
                reject(new Error('Escrow checkout was closed before payment confirmation.'));
              },
            },
          })
          .catch(reject);
      });

      const escrow = await this.getProjectEscrow(params.projectId, token);
      return { intent: confirmedIntent, escrow };
    }

    params.onStatusChange?.('CONFIRMING');
    const confirmed = await this.confirmPaymentIntent(
      intent.id,
      intent.providerOrderId ? { providerPaymentId: intent.providerOrderId } : {},
      token,
    );
    const escrow = await this.getProjectEscrow(params.projectId, token);
    return { intent: confirmed, escrow };
  },
};

export const COMMISSION_MODE_LABELS: Record<
  CommissionPayerMode,
  { title: string; shortLabel: string; description: string }
> = {
  CREATOR_DEDUCTED: {
    title: 'Creator Pays (CREATOR_PAYS)',
    shortLabel: 'Creator Pays',
    description: 'Platform commission and GST on fee are deducted from the creator payout.',
  },
  BRAND_ADDED: {
    title: 'Brand Pays (BRAND_PAYS)',
    shortLabel: 'Brand Pays',
    description: 'Platform commission and GST on fee are added on top of the brand invoice.',
  },
  SPLIT: {
    title: '50/50 Split (SPLIT)',
    shortLabel: '50/50 Split',
    description: 'Platform fee and GST are split 50/50 in integer paise between brand and creator.',
  },
};
