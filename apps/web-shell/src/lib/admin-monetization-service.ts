import type { PlatformSettingResponse } from '@creatorconnect/contracts';
import { ApiError, apiClient } from './api-client';

export type TargetRole = 'CREATOR' | 'BRAND' | 'BOTH';
export type FeatureValueType = 'BOOLEAN' | 'INTEGER_LIMIT' | 'STRING_ENUM';
export type EntitlementScope = 'FREE_DEFAULT' | 'PLAN_OVERRIDE';

export type PlanStatus = 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
export type BillingCycle = 'MONTHLY' | 'QUARTERLY' | 'YEARLY' | 'LIFETIME' | 'CUSTOM';
export type BillingMode = 'PREPAID_ORDER' | 'RECURRING_MANDATE' | 'HYBRID';
export type SubscriptionStatus =
  'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'GRACE_PERIOD' | 'PAUSED' | 'CANCELLED' | 'EXPIRED';
export type SubscriptionProvider =
  'RAZORPAY' | 'MANUAL_ADMIN' | 'FREE_TRIAL' | 'COUPON_100' | 'MOCK';
export type DiscountType = 'PERCENT' | 'FLAT_PAISA' | 'FREE_TRIAL_DAYS';

export type PayoutAccountType = 'BANK_ACCOUNT' | 'UPI';
export type PayoutVerificationStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';
export type PayoutMode = 'UPI' | 'IMPS' | 'RTGS' | 'NEFT';
export type PayoutStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED_STAGE_1'
  | 'APPROVED_STAGE_2'
  | 'QUEUED'
  | 'PROCESSING'
  | 'PROCESSED'
  | 'FAILED'
  | 'REVERSED'
  | 'CANCELLED';

export type CommissionPayerMode = 'CREATOR_DEDUCTED' | 'BRAND_ADDED' | 'SPLIT';

export interface PlanEntitlementSummary {
  featureKey: string;
  targetRole: TargetRole;
  value: string;
}

export interface SubscriptionPlanVersionDto {
  id: string;
  planId: string;
  version: number;
  billingCycle: BillingCycle;
  durationDays: number;
  pricePaise: number;
  currency: string;
  billingMode: BillingMode;
  trialDays: number;
  gracePeriodDays: number;
  razorpayPlanId: string | null;
  gstInclusive: boolean;
  isActiveForNewSignups: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdAt: string;
  entitlements?: PlanEntitlementSummary[];
}

export interface SubscriptionPlanDto {
  id: string;
  code: string;
  name: string;
  description: string | null;
  targetRole: TargetRole;
  status: PlanStatus;
  displayOrder: number;
  badgeText: string | null;
  isPopular: boolean;
  createdAt: string;
  updatedAt: string;
  versions: SubscriptionPlanVersionDto[];
}

export interface CreateSubscriptionPlanInput {
  code: string;
  name: string;
  description?: string;
  targetRole: TargetRole;
  displayOrder?: number;
  badgeText?: string | null;
  isPopular?: boolean;
  status?: PlanStatus;
}

export interface UpdateSubscriptionPlanInput {
  name?: string;
  description?: string | null;
  targetRole?: TargetRole;
  status?: PlanStatus;
  displayOrder?: number;
  badgeText?: string | null;
  isPopular?: boolean;
  reason?: string;
}

export interface CreatePlanVersionInput {
  billingCycle: BillingCycle;
  durationDays: number;
  pricePaise: number;
  currency?: string;
  billingMode?: BillingMode;
  trialDays?: number;
  gracePeriodDays?: number;
  gstInclusive?: boolean;
  syncToRazorpay?: boolean;
  entitlements?: Array<{
    featureKey: string;
    value: string;
    targetRole?: TargetRole;
  }>;
}

export interface UpdatePlanEntitlementsInput {
  entitlements: Array<{
    featureKey: string;
    value: string;
    targetRole?: TargetRole;
  }>;
  reason?: string;
}

export interface CouponDto {
  id: string;
  code: string;
  title: string;
  description: string | null;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountPaise: number | null;
  minOrderPaise: number | null;
  applicableTargetRole: TargetRole | null;
  applicablePlanIds: string[];
  firstTimeUsersOnly: boolean;
  maxTotalRedemptions: number | null;
  maxPerUser: number;
  currentRedemptions: number;
  validFrom: string;
  validUntil: string | null;
  razorpayOfferId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateCouponInput {
  code: string;
  title: string;
  description?: string;
  discountType: DiscountType;
  discountValue: number;
  maxDiscountPaise?: number | null;
  minOrderPaise?: number | null;
  applicableTargetRole?: TargetRole | null;
  applicablePlanIds?: string[];
  firstTimeUsersOnly?: boolean;
  maxTotalRedemptions?: number | null;
  maxPerUser?: number;
  validFrom?: string;
  validUntil?: string | null;
  razorpayOfferId?: string | null;
  isActive?: boolean;
}

export interface UpdateCouponInput {
  title?: string;
  description?: string | null;
  maxDiscountPaise?: number | null;
  minOrderPaise?: number | null;
  maxTotalRedemptions?: number | null;
  maxPerUser?: number;
  validUntil?: string | null;
  razorpayOfferId?: string | null;
  isActive?: boolean;
}

export interface UserSubscriptionDto {
  id: string;
  userId: string;
  planVersionId: string;
  planCode?: string;
  planName?: string;
  status: SubscriptionStatus;
  provider: SubscriptionProvider;
  providerSubscriptionId: string | null;
  trialStartsAt: string | null;
  trialEndsAt: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  graceEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  cancelReason: string | null;
  autoRenew: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminGrantSubscriptionInput {
  userId: string;
  planVersionId: string;
  durationDaysOverride?: number;
  trialDaysOverride?: number;
  reason: string;
}

export interface AdminExtendSubscriptionInput {
  extendDays: number;
  reason: string;
}

export interface FeatureDefinitionDto {
  key: string;
  name: string;
  description: string | null;
  module: string;
  valueType: FeatureValueType;
  defaultValue: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlanEntitlementDto {
  id: string;
  scope: EntitlementScope;
  planVersionId: string | null;
  featureKey: string;
  targetRole: TargetRole;
  value: string;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateFreeDefaultEntitlementsInput {
  items: Array<{
    featureKey: string;
    value: string;
    targetRole?: TargetRole;
  }>;
  reason?: string;
}

export interface UpsertUserEntitlementOverrideInput {
  featureKey: string;
  value: string;
  reason: string;
  expiresAt?: string | null;
}

export interface UserEntitlementOverrideDto {
  id: string;
  userId: string;
  featureKey: string;
  value: string;
  reason: string;
  grantedBy: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PayoutAccountResponse {
  id: string;
  userId: string;
  accountType: PayoutAccountType;
  accountHolderName: string;
  maskedAccountNumber: string | null;
  ifscCode: string | null;
  bankName: string | null;
  maskedVpa: string | null;
  maskedPanNumber: string | null;
  razorpayContactId: string | null;
  razorpayFundAccountId: string | null;
  verificationStatus: PayoutVerificationStatus;
  rejectionReason: string | null;
  isPrimary: boolean;
  isActive: boolean;
  creatorEmail?: string | null;
  creatorName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminPayoutAccountDetailResponse extends PayoutAccountResponse {
  accountNumber: string | null;
  ifscCode: string | null;
  vpa: string | null;
  panNumber: string | null;
  verifiedByAdminId: string | null;
  verifiedAt: string | null;
  creatorUserId: string;
}

export interface AdminVerifyPayoutAccountInput {
  decision: 'VERIFIED' | 'REJECTED';
  rejectionReason?: string;
}

export interface PayoutRequestResponse {
  id: string;
  userId: string;
  payoutAccountId: string;
  mode: PayoutMode;
  grossAmountPaise: number;
  payoutFeePaise: number;
  tdsPaise: number;
  netAmountPaise: number;
  currency: string;
  status: PayoutStatus;
  requestedAt: string;
  approver1AdminId: string | null;
  approved1At: string | null;
  approver2AdminId: string | null;
  approved2At: string | null;
  rejectedByAdminId: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  idempotencyKey: string;
  razorpayPayoutId: string | null;
  utr: string | null;
  failureReason: string | null;
  processedAt: string | null;
  reversedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRejectPayoutInput {
  reason: string;
}

export interface PaymentQuoteResponse {
  projectAmountPaise: number;
  currency: string;
  commissionBps: number;
  commissionPayerMode: CommissionPayerMode;
  gstOnCommissionBps: number;
  platformFeePaise: number;
  gstOnFeePaise: number;
  totalFeeWithGstPaise: number;
  creatorCommissionSharePaise: number;
  brandCommissionSharePaise: number;
  brandTotalPayablePaise: number;
  creatorNetReceivablePaise: number;
  appliedDiscountBps?: number;
}

export interface MonetizationAuditLogItem {
  id: string;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeJson: unknown;
  afterJson: unknown;
  reason: string | null;
  createdAt: string;
}

export interface AdminReferralsOverviewResponse {
  enabled: boolean;
  message: string;
  totalReferrals: number;
}

export interface WebhookEventFeedItem {
  id: string;
  provider?: string;
  eventType: string;
  externalEventId?: string | null;
  status: string;
  attempts?: number;
  errorMessage?: string | null;
  payload?: unknown;
  receivedAt?: string;
  createdAt?: string;
}

export interface WebhookEventsFeedResult {
  supported: boolean;
  items: WebhookEventFeedItem[];
}

export const ADMIN_SUBSCRIPTION_CANCEL_SUPPORTED = false;
export const ADMIN_PAYOUT_RECONCILE_ENDPOINT_SUPPORTED = false;

export function formatInrFromPaise(paise: number, options?: { decimals?: number }): string {
  const decimals = options?.decimals ?? (Math.abs(paise) % 100 === 0 ? 0 : 2);
  const inr = (Number.isFinite(paise) ? paise : 0) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(inr);
}

export function formatBpsAsPercent(bps: number): string {
  const pct = (Number.isFinite(bps) ? bps : 0) / 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(2)}%`;
}

/**
 * Ensures any displayed bank account or UPI VPA stays strictly masked in the UI.
 */
export function formatMaskedPayoutDestination(account: {
  accountType: PayoutAccountType;
  maskedAccountNumber: string | null;
  ifscCode: string | null;
  bankName: string | null;
  maskedVpa: string | null;
}): string {
  if (account.accountType === 'UPI') {
    return account.maskedVpa || '****@upi';
  }
  const maskedNum = account.maskedAccountNumber || 'XXXX****';
  const bankLabel = [account.bankName, account.ifscCode].filter(Boolean).join(' · ');
  return bankLabel ? `${maskedNum} (${bankLabel})` : maskedNum;
}

export function extractPlatformSettingNumber(
  settings: PlatformSettingResponse[],
  key: string,
): number | null {
  const found = settings.find((s) => s.key === key);
  if (!found || found.value === null || found.value === undefined) return null;
  const parsed = Number(found.value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function extractPlatformSettingString(
  settings: PlatformSettingResponse[],
  key: string,
): string | null {
  const found = settings.find((s) => s.key === key);
  if (!found || found.value === null || found.value === undefined) return null;
  return String(found.value);
}

export const adminMonetizationService = {
  // Subscriptions & Plans
  listPlans(): Promise<SubscriptionPlanDto[]> {
    return apiClient.get<SubscriptionPlanDto[]>('/api/v1/admin/subscriptions/plans');
  },

  createPlan(input: CreateSubscriptionPlanInput): Promise<SubscriptionPlanDto> {
    return apiClient.post<SubscriptionPlanDto>('/api/v1/admin/subscriptions/plans', input);
  },

  updatePlan(id: string, input: UpdateSubscriptionPlanInput): Promise<SubscriptionPlanDto> {
    return apiClient.patch<SubscriptionPlanDto>(`/api/v1/admin/subscriptions/plans/${id}`, input);
  },

  createPlanVersion(
    planId: string,
    input: CreatePlanVersionInput,
  ): Promise<SubscriptionPlanVersionDto> {
    return apiClient.post<SubscriptionPlanVersionDto>(
      `/api/v1/admin/subscriptions/plans/${planId}/versions`,
      input,
    );
  },

  updatePlanVersionEntitlements(
    versionId: string,
    input: UpdatePlanEntitlementsInput,
  ): Promise<SubscriptionPlanVersionDto> {
    return apiClient.put<SubscriptionPlanVersionDto>(
      `/api/v1/admin/subscriptions/versions/${versionId}/entitlements`,
      input,
    );
  },

  // Coupons
  listCoupons(): Promise<CouponDto[]> {
    return apiClient.get<CouponDto[]>('/api/v1/admin/coupons');
  },

  createCoupon(input: CreateCouponInput): Promise<CouponDto> {
    return apiClient.post<CouponDto>('/api/v1/admin/coupons', input);
  },

  updateCoupon(id: string, input: UpdateCouponInput): Promise<CouponDto> {
    return apiClient.patch<CouponDto>(`/api/v1/admin/coupons/${id}`, input);
  },

  // Subscribers
  listSubscribers(limit = 100): Promise<UserSubscriptionDto[]> {
    return apiClient.get<UserSubscriptionDto[]>('/api/v1/admin/subscriptions', {
      params: { limit },
    });
  },

  grantSubscription(input: AdminGrantSubscriptionInput): Promise<UserSubscriptionDto> {
    return apiClient.post<UserSubscriptionDto>('/api/v1/admin/subscriptions/grant', input);
  },

  extendSubscription(
    id: string,
    input: AdminExtendSubscriptionInput,
  ): Promise<UserSubscriptionDto> {
    return apiClient.post<UserSubscriptionDto>(`/api/v1/admin/subscriptions/${id}/extend`, input);
  },

  // Entitlements & Overrides
  listFeatures(): Promise<FeatureDefinitionDto[]> {
    return apiClient.get<FeatureDefinitionDto[]>('/api/v1/admin/entitlements/features');
  },

  listFreeDefaults(): Promise<PlanEntitlementDto[]> {
    return apiClient.get<PlanEntitlementDto[]>('/api/v1/admin/entitlements/free-defaults');
  },

  updateFreeDefaults(input: UpdateFreeDefaultEntitlementsInput): Promise<PlanEntitlementDto[]> {
    return apiClient.put<PlanEntitlementDto[]>('/api/v1/admin/entitlements/free-defaults', input);
  },

  listUserOverrides(userId: string): Promise<UserEntitlementOverrideDto[]> {
    return apiClient.get<UserEntitlementOverrideDto[]>(
      `/api/v1/admin/entitlements/users/${userId}/overrides`,
    );
  },

  upsertUserOverride(
    userId: string,
    input: UpsertUserEntitlementOverrideInput,
  ): Promise<UserEntitlementOverrideDto> {
    return apiClient.post<UserEntitlementOverrideDto>(
      `/api/v1/admin/entitlements/users/${userId}/overrides`,
      input,
    );
  },

  deleteUserOverride(userId: string, featureKey: string): Promise<unknown> {
    return apiClient.delete(
      `/api/v1/admin/entitlements/users/${userId}/overrides/${encodeURIComponent(featureKey)}`,
    );
  },

  // Payout Accounts & Dual-Approval Queue
  listPayoutAccounts(status?: PayoutVerificationStatus): Promise<PayoutAccountResponse[]> {
    return apiClient.get<PayoutAccountResponse[]>('/api/v1/admin/payouts/accounts', {
      params: status ? { status } : undefined,
    });
  },

  getPayoutAccountDetails(id: string): Promise<AdminPayoutAccountDetailResponse> {
    return apiClient.get<AdminPayoutAccountDetailResponse>(
      `/api/v1/admin/payouts/accounts/${encodeURIComponent(id)}/details`,
      { cache: 'no-store' },
    );
  },

  verifyPayoutAccount(
    id: string,
    input: AdminVerifyPayoutAccountInput,
  ): Promise<PayoutAccountResponse> {
    return apiClient.post<PayoutAccountResponse>(
      `/api/v1/admin/payouts/accounts/${id}/verify`,
      input,
    );
  },

  listPayoutRequests(status?: PayoutStatus): Promise<PayoutRequestResponse[]> {
    return apiClient.get<PayoutRequestResponse[]>('/api/v1/admin/payouts', {
      params: status ? { status } : undefined,
    });
  },

  approvePayoutStage1(id: string): Promise<PayoutRequestResponse> {
    return apiClient.post<PayoutRequestResponse>(`/api/v1/admin/payouts/${id}/approve-stage-1`);
  },

  approvePayoutStage2(id: string): Promise<PayoutRequestResponse> {
    return apiClient.post<PayoutRequestResponse>(`/api/v1/admin/payouts/${id}/approve-stage-2`);
  },

  rejectPayout(id: string, input: AdminRejectPayoutInput): Promise<PayoutRequestResponse> {
    return apiClient.post<PayoutRequestResponse>(`/api/v1/admin/payouts/${id}/reject`, input);
  },

  // Audit, Referrals, Config & Live Quote
  listMonetizationAuditLogs(): Promise<MonetizationAuditLogItem[]> {
    return apiClient.get<MonetizationAuditLogItem[]>('/api/v1/admin/monetization/audit-logs');
  },

  getReferralsOverview(): Promise<AdminReferralsOverviewResponse> {
    return apiClient.get<AdminReferralsOverviewResponse>('/api/v1/admin/referrals');
  },

  getPaymentQuote(
    amountPaise: number,
    customCommissionBps?: number,
  ): Promise<PaymentQuoteResponse> {
    return apiClient.get<PaymentQuoteResponse>('/api/v1/payments/quote', {
      params:
        customCommissionBps !== undefined ? { amountPaise, customCommissionBps } : { amountPaise },
    });
  },

  listSettings(): Promise<PlatformSettingResponse[]> {
    return apiClient.get<PlatformSettingResponse[]>('/api/v1/admin/settings');
  },

  updateSetting(key: string, value: unknown, reason: string): Promise<PlatformSettingResponse> {
    return apiClient.post<PlatformSettingResponse>(
      `/api/v1/admin/settings/${encodeURIComponent(key)}`,
      { value, reason },
    );
  },

  async listWebhookEvents(): Promise<WebhookEventsFeedResult> {
    try {
      const items = await apiClient.get<WebhookEventFeedItem[]>(
        '/api/v1/admin/subscriptions/webhooks',
      );
      return {
        supported: true,
        items: Array.isArray(items) ? items : [],
      };
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
        return { supported: false, items: [] };
      }
      throw err;
    }
  },

  retryWebhookEvent(id: string): Promise<unknown> {
    return apiClient.post(`/api/v1/admin/subscriptions/webhooks/${encodeURIComponent(id)}/retry`);
  },
};
