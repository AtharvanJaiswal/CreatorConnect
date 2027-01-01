'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  CouponDto,
  PaymentQuoteResponse,
  PayoutAccountResponse,
  PayoutRequestResponse,
  PayoutWalletSummaryResponse,
  SubscriptionPlanDto,
  TargetRole,
  UserSubscriptionDto,
} from '@creatorconnect/contracts';
import {
  monetizationService,
  type MySubscriptionsBundle,
} from '../lib/monetization/monetization-service';
import { useAuth } from '../providers/auth-provider';

export const WEBHOOK_POLL_BACKOFF_MS = [1000, 2000, 4000, 6000, 8000] as const;

export type WebhookPollOutcome =
  | { status: 'ACTIVATED'; subscription: UserSubscriptionDto }
  | { status: 'TIMEOUT'; lastCheckedAt: string }
  | { status: 'ABORTED' };

const ACTIVATED_STATUSES = new Set([
  'ACTIVE',
  'TRIALING',
  'TRIAL',
  'AUTHENTICATED',
  'GRACE_PERIOD',
]);

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function pollSubscriptionUntilActivated(params: {
  subscriptionId?: string | undefined;
  fetcher: (signal?: AbortSignal) => Promise<MySubscriptionsBundle>;
  delaysMs?: readonly number[];
  signal?: AbortSignal;
}): Promise<WebhookPollOutcome> {
  const schedule = params.delaysMs ?? WEBHOOK_POLL_BACKOFF_MS;

  for (let i = 0; i < schedule.length; i += 1) {
    try {
      await sleepWithAbort(schedule[i]!, params.signal);
      const bundle = await params.fetcher(params.signal);
      const matched = params.subscriptionId
        ? (bundle.history.find((s) => s.id === params.subscriptionId) ?? bundle.active)
        : bundle.active;

      if (matched && ACTIVATED_STATUSES.has(matched.status.toUpperCase())) {
        return { status: 'ACTIVATED', subscription: matched };
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { status: 'ABORTED' };
      }
    }
  }

  return { status: 'TIMEOUT', lastCheckedAt: new Date().toISOString() };
}

export interface UseMonetizationState {
  plans: SubscriptionPlanDto[];
  coupons: CouponDto[];
  subscriptions: MySubscriptionsBundle | null;
  walletSummary: PayoutWalletSummaryResponse | null;
  payoutAccounts: PayoutAccountResponse[];
  payoutHistory: PayoutRequestResponse[];
  sampleQuote: PaymentQuoteResponse | null;
  isBrand: boolean;
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  refreshBilling: () => Promise<MySubscriptionsBundle | null>;
  refreshPayouts: () => Promise<void>;
}

export function useMonetization(): UseMonetizationState {
  const { user, accessToken } = useAuth();
  const roles = Array.isArray(user?.roles) ? user.roles : [];
  const isBrand = roles.includes('BRAND');
  const targetRole: TargetRole = isBrand ? 'BRAND' : 'CREATOR';

  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [subscriptions, setSubscriptions] = useState<MySubscriptionsBundle | null>(null);
  const [walletSummary, setWalletSummary] = useState<PayoutWalletSummaryResponse | null>(null);
  const [payoutAccounts, setPayoutAccounts] = useState<PayoutAccountResponse[]>([]);
  const [payoutHistory, setPayoutHistory] = useState<PayoutRequestResponse[]>([]);
  const [sampleQuote, setSampleQuote] = useState<PaymentQuoteResponse | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshBilling = useCallback(
    async (signal?: AbortSignal): Promise<MySubscriptionsBundle | null> => {
      if (!user || !accessToken) return null;
      const [planRows, subBundle, couponRows, quote] = await Promise.all([
        monetizationService.listPlans(targetRole, accessToken, signal),
        monetizationService.getMySubscriptions(accessToken, signal),
        monetizationService.listCoupons(accessToken, signal).catch(() => [] as CouponDto[]),
        monetizationService.getPaymentQuote(100_000, accessToken, signal).catch(() => null),
      ]);
      if (!signal?.aborted) {
        setPlans(planRows);
        setSubscriptions(subBundle);
        setCoupons(couponRows);
        if (quote) setSampleQuote(quote);
      }
      return subBundle;
    },
    [user, accessToken, targetRole],
  );

  const refreshPayouts = useCallback(
    async (signal?: AbortSignal) => {
      if (!user || !accessToken || isBrand) return;
      const [summary, accounts, history] = await Promise.all([
        monetizationService.getPayoutSummary(accessToken, signal),
        monetizationService.listPayoutAccounts(accessToken, signal),
        monetizationService.listMyPayouts(accessToken, signal),
      ]);
      if (!signal?.aborted) {
        setWalletSummary(summary);
        setPayoutAccounts(accounts);
        setPayoutHistory(history);
      }
    },
    [user, accessToken, isBrand],
  );

  const refreshAll = useCallback(
    async (signal?: AbortSignal) => {
      if (!user || !accessToken) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        await Promise.all([refreshBilling(signal), refreshPayouts(signal)]);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(err instanceof Error ? err.message : 'Unable to load membership workspace.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [user, accessToken, refreshBilling, refreshPayouts],
  );

  useEffect(() => {
    const controller = new AbortController();
    void refreshAll(controller.signal);
    return () => {
      controller.abort();
    };
  }, [refreshAll]);

  return {
    plans,
    coupons,
    subscriptions,
    walletSummary,
    payoutAccounts,
    payoutHistory,
    sampleQuote,
    isBrand,
    loading,
    error,
    refreshAll,
    refreshBilling,
    refreshPayouts,
  };
}
