import type {
  CancelSubscriptionInput,
  CouponDto,
  CouponPreviewInput,
  CouponPreviewResponse,
  CreatePayoutAccountInput,
  CreatePayoutRequestInput,
  CreateSubscriptionCheckoutInput,
  MyEntitlementsResponse,
  PaymentQuoteResponse,
  PayoutAccountResponse,
  PayoutRequestResponse,
  PayoutWalletSummaryResponse,
  SubscriptionCheckoutResponse,
  SubscriptionPaymentDto,
  SubscriptionPlanDto,
  SupportTicketResponse,
  TargetRole,
  UserSubscriptionDto,
} from '@creatorconnect/contracts';
import { apiClient, type RequestOptions } from '../api-client';

export interface MySubscriptionsBundle {
  active: UserSubscriptionDto | null;
  history: UserSubscriptionDto[];
  payments: SubscriptionPaymentDto[];
}

export class MonetizationService {
  // Subscriptions & Plans
  public listPlans(
    targetRole?: TargetRole,
    token?: string | null,
    signal?: AbortSignal,
  ): Promise<SubscriptionPlanDto[]> {
    return apiClient.get<SubscriptionPlanDto[]>('/api/v1/subscriptions/plans', {
      token,
      ...(signal ? { signal } : {}),
      ...(targetRole ? { params: { targetRole } } : {}),
    });
  }

  public getMySubscriptions(
    token?: string | null,
    signal?: AbortSignal,
  ): Promise<MySubscriptionsBundle> {
    return apiClient.get<MySubscriptionsBundle>('/api/v1/subscriptions/me', {
      token,
      ...(signal ? { signal } : {}),
    });
  }

  public previewCoupon(
    input: CouponPreviewInput,
    token?: string | null,
  ): Promise<CouponPreviewResponse> {
    return apiClient.post<CouponPreviewResponse>('/api/v1/coupons/preview', input, {
      token,
    });
  }

  public listCoupons(token?: string | null, signal?: AbortSignal): Promise<CouponDto[]> {
    return apiClient.get<CouponDto[]>('/api/v1/coupons', {
      token,
      ...(signal ? { signal } : {}),
    });
  }

  public abortCheckout(
    subscriptionId: string,
    token?: string | null,
  ): Promise<UserSubscriptionDto> {
    return apiClient.post<UserSubscriptionDto>(
      `/api/v1/subscriptions/${encodeURIComponent(subscriptionId)}/abort`,
      {},
      { token },
    );
  }

  public checkout(
    input: CreateSubscriptionCheckoutInput,
    token?: string | null,
  ): Promise<SubscriptionCheckoutResponse> {
    return apiClient.post<SubscriptionCheckoutResponse>('/api/v1/subscriptions/checkout', input, {
      token,
    });
  }

  public cancelSubscription(
    subscriptionId: string,
    input: CancelSubscriptionInput,
    token?: string | null,
  ): Promise<UserSubscriptionDto> {
    return apiClient.post<UserSubscriptionDto>(
      `/api/v1/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`,
      input,
      { token },
    );
  }

  // Entitlements
  public getMyEntitlements(
    token?: string | null,
    signal?: AbortSignal,
  ): Promise<MyEntitlementsResponse> {
    return apiClient.get<MyEntitlementsResponse>('/api/v1/entitlements/me', {
      token,
      ...(signal ? { signal } : {}),
    });
  }

  // Commission Quotes
  public getPaymentQuote(
    amountPaise: number,
    token?: string | null,
    signal?: AbortSignal,
  ): Promise<PaymentQuoteResponse> {
    return apiClient.get<PaymentQuoteResponse>('/api/v1/payments/quote', {
      token,
      ...(signal ? { signal } : {}),
      params: { amountPaise },
    });
  }

  // Payout Accounts
  public listPayoutAccounts(
    token?: string | null,
    signal?: AbortSignal,
  ): Promise<PayoutAccountResponse[]> {
    return apiClient.get<PayoutAccountResponse[]>('/api/v1/payout-accounts', {
      token,
      ...(signal ? { signal } : {}),
    });
  }

  public createPayoutAccount(
    input: CreatePayoutAccountInput,
    token?: string | null,
  ): Promise<PayoutAccountResponse> {
    return apiClient.post<PayoutAccountResponse>('/api/v1/payout-accounts', input, {
      token,
    });
  }

  public deletePayoutAccount(accountId: string, token?: string | null): Promise<null> {
    return apiClient.delete<null>(`/api/v1/payout-accounts/${encodeURIComponent(accountId)}`, {
      token,
    });
  }

  // Wallet Summary & Withdrawals
  public getPayoutSummary(
    token?: string | null,
    signal?: AbortSignal,
  ): Promise<PayoutWalletSummaryResponse> {
    return apiClient.get<PayoutWalletSummaryResponse>('/api/v1/payouts/summary', {
      token,
      ...(signal ? { signal } : {}),
    });
  }

  public requestPayout(
    input: CreatePayoutRequestInput,
    token?: string | null,
  ): Promise<PayoutRequestResponse> {
    return apiClient.post<PayoutRequestResponse>('/api/v1/payouts/request', input, {
      token,
    });
  }

  public listMyPayouts(
    token?: string | null,
    signal?: AbortSignal,
  ): Promise<PayoutRequestResponse[]> {
    return apiClient.get<PayoutRequestResponse[]>('/api/v1/payouts/me', {
      token,
      ...(signal ? { signal } : {}),
    });
  }

  // DLG-85: Subscription refund inquiry via live Support Tickets backend
  public submitBillingRefundRequest(
    params: {
      invoiceNumber: string;
      paymentId: string;
      amountLabel: string;
      reason: string;
      note?: string;
    },
    token?: string | null,
    options?: RequestOptions,
  ): Promise<SupportTicketResponse> {
    return apiClient.post<SupportTicketResponse>(
      '/api/v1/support/tickets',
      {
        category: 'PAYMENT_DISPUTE',
        priority: 'NORMAL',
        subject: `Refund request for ${params.invoiceNumber} (${params.amountLabel})`,
        description: [
          `Invoice / Payment ID: ${params.invoiceNumber} (${params.paymentId})`,
          `Requested Reason: ${params.reason}`,
          params.note ? `Notes: ${params.note}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      },
      { ...options, token },
    );
  }
}

export const monetizationService = new MonetizationService();
