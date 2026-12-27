import type { QuotaTone } from './money-math';

export interface SubscriptionBannerConfig {
  badgeLabel: string;
  pillTone: 'ok' | 'warn' | 'err' | 'info' | 'muted';
  headline: string;
  message: string;
  boxTone: 'ok' | 'warn' | 'err' | 'blue' | null;
}

/**
 * OCP Strategy registry for Subscription status banners (supports both API enums & UI aliases).
 */
export const SUBSCRIPTION_STATUS_STRATEGY: Record<string, SubscriptionBannerConfig> = {
  ACTIVE: {
    badgeLabel: 'Active',
    pillTone: 'ok',
    headline: 'Access Active',
    message: 'Your subscription benefits and upgraded quotas are active.',
    boxTone: null,
  },
  TRIALING: {
    badgeLabel: 'Trial Active',
    pillTone: 'info',
    headline: 'Free Trial Active',
    message: 'Full paid features unlocked during your active trial window.',
    boxTone: 'blue',
  },
  TRIAL: {
    badgeLabel: 'Trial Active',
    pillTone: 'info',
    headline: 'Free Trial Active',
    message: 'Full paid features unlocked during your active trial window.',
    boxTone: 'blue',
  },
  AUTHENTICATED: {
    badgeLabel: 'Authenticated',
    pillTone: 'info',
    headline: 'Mandate Authenticated',
    message: 'Auto-renew mandate verified with Razorpay.',
    boxTone: 'blue',
  },
  GRACE_PERIOD: {
    badgeLabel: 'Grace Period',
    pillTone: 'info',
    headline: 'Grace Period Active',
    message:
      'Renewal payment is pending. Update or complete payment before grace ends to keep quotas.',
    boxTone: 'blue',
  },
  PAST_DUE: {
    badgeLabel: 'Past Due',
    pillTone: 'err',
    headline: 'Renewal Payment Overdue',
    message:
      'Your last renewal failed. Retry payment inside Razorpay Checkout to avoid interruption.',
    boxTone: 'err',
  },
  HALTED: {
    badgeLabel: 'Halted',
    pillTone: 'err',
    headline: 'Auto-Debit Halted',
    message: 'Repeated mandate charges failed. Switch to a prepaid plan or retry payment.',
    boxTone: 'err',
  },
  PAUSED: {
    badgeLabel: 'Awaiting Confirmation',
    pillTone: 'warn',
    headline: 'Payment Pending Verification',
    message: 'Complete checkout or wait for Razorpay webhook confirmation to unlock features.',
    boxTone: 'warn',
  },
  CANCELLED: {
    badgeLabel: 'Cancelled',
    pillTone: 'muted',
    headline: 'Subscription Cancelled',
    message:
      'Paid renewal stopped; free-tier quotas apply once your current billing period finishes.',
    boxTone: 'warn',
  },
  EXPIRED: {
    badgeLabel: 'Expired',
    pillTone: 'muted',
    headline: 'Subscription Expired',
    message: 'Your previous billing period ended. Pick a plan below to re-enable pro limits.',
    boxTone: 'warn',
  },
};

export function resolveSubscriptionBannerConfig(status?: string | null): SubscriptionBannerConfig {
  const key = (status || 'EXPIRED').toUpperCase();
  return SUBSCRIPTION_STATUS_STRATEGY[key] ?? SUBSCRIPTION_STATUS_STRATEGY.EXPIRED!;
}

/**
 * OCP Strategy map for QuotaMeter bar styling (<70% ok, 70-99% gold/warn, 100% locked/error).
 */
export const QUOTA_TONE_STYLES: Record<
  QuotaTone,
  { fillClass: string; badgeClass: string; labelSuffix: string }
> = {
  unlimited: {
    fillClass: 'bg-[#1F8A59]',
    badgeClass: 'text-[#1F8A59]',
    labelSuffix: 'Unlimited',
  },
  ok: {
    fillClass: 'bg-[#1F8A59]',
    badgeClass: 'text-[#6B635A]',
    labelSuffix: '',
  },
  warn: {
    fillClass: 'bg-[#DF9E00]',
    badgeClass: 'text-[#A86F0A]',
    labelSuffix: 'Near limit',
  },
  locked: {
    fillClass: 'bg-[#C94236]',
    badgeClass: 'text-[#C94236]',
    labelSuffix: 'Limit reached',
  },
};
