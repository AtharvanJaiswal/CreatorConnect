'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Crown,
  Eye,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import { AdminCard } from '../../../components/admin/ui/AdminCard';
import { AdminBadge } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminModal } from '../../../components/admin/ui/AdminModal';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import { useAuth } from '../../../providers/auth-provider';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../lib/admin-permissions';
import {
  ADMIN_SUBSCRIPTION_CANCEL_SUPPORTED,
  adminMonetizationService,
  formatInrFromPaise,
  type BillingCycle,
  type BillingMode,
  type CouponDto,
  type DiscountType,
  type FeatureDefinitionDto,
  type MonetizationAuditLogItem,
  type PlanEntitlementDto,
  type PlanStatus,
  type SubscriptionPlanDto,
  type TargetRole,
  type UserEntitlementOverrideDto,
  type UserSubscriptionDto,
  type WebhookEventFeedItem,
} from '../../../lib/admin-monetization-service';

type SubTabKey = 'plans' | 'coupons' | 'matrix' | 'subscribers' | 'webhooks';

const BILLING_CYCLES: BillingCycle[] = ['MONTHLY', 'QUARTERLY', 'YEARLY', 'LIFETIME', 'CUSTOM'];
const BILLING_MODES: BillingMode[] = ['PREPAID_ORDER', 'RECURRING_MANDATE', 'HYBRID'];
const TARGET_ROLES: TargetRole[] = ['CREATOR', 'BRAND', 'BOTH'];
const PLAN_STATUSES: PlanStatus[] = ['DRAFT', 'ACTIVE', 'ARCHIVED'];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getLatestVersion(plan: SubscriptionPlanDto) {
  if (!plan.versions || plan.versions.length === 0) return null;
  return [...plan.versions].sort((a, b) => b.version - a.version)[0] ?? null;
}

function SubscriptionsConsoleContent() {
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const adminUser = user as AdminUserLike | null | undefined;

  const canManagePlans = hasAnyAdminPermission(adminUser, ['subscriptions.manage']);
  const canManageCoupons = hasAnyAdminPermission(adminUser, ['coupons.manage']);
  const canManageEntitlements = hasAnyAdminPermission(adminUser, ['entitlements.manage']);

  const initialTabParam = searchParams.get('tab') as SubTabKey | null;
  const initialUserIdParam = searchParams.get('userId') || '';

  const [activeTab, setActiveTab] = useState<SubTabKey>(
    initialTabParam &&
      ['plans', 'coupons', 'matrix', 'subscribers', 'webhooks'].includes(initialTabParam)
      ? initialTabParam
      : 'plans',
  );

  // Core data
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [coupons, setCoupons] = useState<CouponDto[]>([]);
  const [features, setFeatures] = useState<FeatureDefinitionDto[]>([]);
  const [freeDefaults, setFreeDefaults] = useState<PlanEntitlementDto[]>([]);
  const [subscribers, setSubscribers] = useState<UserSubscriptionDto[]>([]);
  const [auditLogs, setAuditLogs] = useState<MonetizationAuditLogItem[]>([]);
  const [webhookFeed, setWebhookFeed] = useState<{
    supported: boolean;
    items: WebhookEventFeedItem[];
  }>({ supported: false, items: [] });

  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Filters
  const [roleFilter, setRoleFilter] = useState<'ALL' | TargetRole>('ALL');
  const [subscriberSearch, setSubscriberSearch] = useState('');
  const [subscriberStatusFilter, setSubscriberStatusFilter] = useState('ALL');

  // Plan Drawer State
  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanDto | null>(null);
  const [planCode, setPlanCode] = useState('');
  const [planName, setPlanName] = useState('');
  const [planDesc, setPlanDesc] = useState('');
  const [planTargetRole, setPlanTargetRole] = useState<TargetRole>('CREATOR');
  const [planStatus, setPlanStatus] = useState<PlanStatus>('DRAFT');
  const [planBadgeText, setPlanBadgeText] = useState('');
  const [planIsPopular, setPlanIsPopular] = useState(false);
  const [planDisplayOrder, setPlanDisplayOrder] = useState(1);
  const [planReason, setPlanReason] = useState('');
  // New Version / Initial Version fields
  const [publishVersionWithSave, setPublishVersionWithSave] = useState(false);
  const [verCycle, setVerCycle] = useState<BillingCycle>('MONTHLY');
  const [verDurationDays, setVerDurationDays] = useState(30);
  const [verPriceInr, setVerPriceInr] = useState('499');
  const [verBillingMode, setVerBillingMode] = useState<BillingMode>('PREPAID_ORDER');
  const [verTrialDays, setVerTrialDays] = useState(0);
  const [verGraceDays, setVerGraceDays] = useState(3);
  const [verGstInclusive, setVerGstInclusive] = useState(true);
  const [verSyncRazorpay, setVerSyncRazorpay] = useState(true);
  const [planFormError, setPlanFormError] = useState<string | null>(null);

  // Coupon Drawer State
  const [couponDrawerOpen, setCouponDrawerOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponDto | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [couponDesc, setCouponDesc] = useState('');
  const [couponType, setCouponType] = useState<DiscountType>('PERCENT');
  const [couponValue, setCouponValue] = useState('20');
  const [couponMaxDiscountInr, setCouponMaxDiscountInr] = useState('');
  const [couponMinOrderInr, setCouponMinOrderInr] = useState('');
  const [couponTargetRole, setCouponTargetRole] = useState<'ALL' | TargetRole>('ALL');
  const [couponFirstTimeOnly, setCouponFirstTimeOnly] = useState(false);
  const [couponMaxTotal, setCouponMaxTotal] = useState('');
  const [couponMaxPerUser, setCouponMaxPerUser] = useState('1');
  const [couponValidUntil, setCouponValidUntil] = useState('');
  const [couponRazorpayOfferId, setCouponRazorpayOfferId] = useState('');
  const [couponActive, setCouponActive] = useState(true);
  const [couponFormError, setCouponFormError] = useState<string | null>(null);

  // Matrix dirty edits
  const [freeDrafts, setFreeDrafts] = useState<
    Record<string, { value: string; targetRole: TargetRole }>
  >({});
  const [planVerDrafts, setPlanVerDrafts] = useState<Record<string, Record<string, string>>>({});
  const [matrixReason, setMatrixReason] = useState('');
  const [matrixError, setMatrixError] = useState<string | null>(null);

  // User Override Inspector / Modal
  const [overrideUserId, setOverrideUserId] = useState(initialUserIdParam);
  const [userOverrides, setUserOverrides] = useState<UserEntitlementOverrideDto[]>([]);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [overrideFeatureKey, setOverrideFeatureKey] = useState('');
  const [overrideValue, setOverrideValue] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideExpiresAt, setOverrideExpiresAt] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);

  // Subscribers Grant & Extend Modals
  const [grantModalOpen, setGrantModalOpen] = useState(false);
  const [grantUserId, setGrantUserId] = useState(initialUserIdParam);
  const [grantPlanVersionId, setGrantPlanVersionId] = useState('');
  const [grantDurationDays, setGrantDurationDays] = useState('');
  const [grantTrialDays, setGrantTrialDays] = useState('');
  const [grantReason, setGrantReason] = useState('');
  const [grantError, setGrantError] = useState<string | null>(null);

  const [extendTarget, setExtendTarget] = useState<UserSubscriptionDto | null>(null);
  const [extendDays, setExtendDays] = useState('30');
  const [extendReason, setExtendReason] = useState('');
  const [extendError, setExtendError] = useState<string | null>(null);

  // JSON Inspector Modal (Webhooks / Audit)
  const [inspectedPayload, setInspectedPayload] = useState<{
    title: string;
    data: unknown;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const [
        plansRes,
        couponsRes,
        featuresRes,
        freeDefaultsRes,
        subscribersRes,
        auditRes,
        webhookRes,
      ] = await Promise.allSettled([
        adminMonetizationService.listPlans(),
        adminMonetizationService.listCoupons(),
        adminMonetizationService.listFeatures(),
        adminMonetizationService.listFreeDefaults(),
        adminMonetizationService.listSubscribers(100),
        adminMonetizationService.listMonetizationAuditLogs(),
        adminMonetizationService.listWebhookEvents(),
      ]);

      if (plansRes.status === 'rejected' && subscribersRes.status === 'rejected') {
        throw plansRes.reason;
      }

      if (plansRes.status === 'fulfilled') setPlans(plansRes.value ?? []);
      if (couponsRes.status === 'fulfilled') setCoupons(couponsRes.value ?? []);
      if (featuresRes.status === 'fulfilled') setFeatures(featuresRes.value ?? []);
      if (freeDefaultsRes.status === 'fulfilled') setFreeDefaults(freeDefaultsRes.value ?? []);
      if (subscribersRes.status === 'fulfilled') setSubscribers(subscribersRes.value ?? []);
      if (auditRes.status === 'fulfilled') setAuditLogs(auditRes.value ?? []);
      if (webhookRes.status === 'fulfilled') setWebhookFeed(webhookRes.value);
    } catch (err) {
      setFetchError(parseAdminApiError(err, 'Failed to load monetization console data.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadUserOverrides = useCallback(async (uid: string) => {
    if (!uid.trim()) {
      setUserOverrides([]);
      return;
    }
    try {
      const rows = await adminMonetizationService.listUserOverrides(uid.trim());
      setUserOverrides(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setOverrideError(parseAdminApiError(err, 'Failed to load user overrides.').detail);
    }
  }, []);

  useEffect(() => {
    if (initialUserIdParam) {
      void loadUserOverrides(initialUserIdParam);
    }
  }, [initialUserIdParam, loadUserOverrides]);

  // Derived lists & maps
  const filteredPlans = useMemo(() => {
    if (roleFilter === 'ALL') return plans;
    return plans.filter((p) => p.targetRole === roleFilter);
  }, [plans, roleFilter]);

  const allPlanVersions = useMemo(() => {
    const items: Array<{
      plan: SubscriptionPlanDto;
      version: NonNullable<ReturnType<typeof getLatestVersion>>;
    }> = [];
    for (const plan of plans) {
      const latest = getLatestVersion(plan);
      if (latest) items.push({ plan, version: latest });
    }
    return items;
  }, [plans]);

  const versionLookup = useMemo(() => {
    const map = new Map<
      string,
      { planName: string; planCode: string; pricePaise: number; cycle: string }
    >();
    for (const plan of plans) {
      for (const ver of plan.versions) {
        map.set(ver.id, {
          planName: plan.name,
          planCode: plan.code,
          pricePaise: ver.pricePaise,
          cycle: ver.billingCycle,
        });
      }
    }
    return map;
  }, [plans]);

  const freeDefaultByKey = useMemo(() => {
    const map = new Map<string, PlanEntitlementDto>();
    for (const row of freeDefaults) {
      map.set(row.featureKey, row);
    }
    return map;
  }, [freeDefaults]);

  const featuresByModule = useMemo(() => {
    const groups = new Map<string, FeatureDefinitionDto[]>();
    for (const f of features) {
      const mod = f.module || 'general';
      const arr = groups.get(mod) ?? [];
      arr.push(f);
      groups.set(mod, arr);
    }
    return Array.from(groups.entries());
  }, [features]);

  const dirtyMatrixCount = useMemo(() => {
    const freeCount = Object.keys(freeDrafts).length;
    const planCount = Object.values(planVerDrafts).reduce(
      (sum, record) => sum + Object.keys(record).length,
      0,
    );
    return freeCount + planCount;
  }, [freeDrafts, planVerDrafts]);

  const filteredSubscribers = useMemo(() => {
    const q = subscriberSearch.trim().toLowerCase();
    return subscribers.filter((s) => {
      if (subscriberStatusFilter !== 'ALL' && s.status !== subscriberStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        s.userId.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.planCode || '').toLowerCase().includes(q) ||
        (s.planName || '').toLowerCase().includes(q) ||
        s.provider.toLowerCase().includes(q)
      );
    });
  }, [subscriberSearch, subscriberStatusFilter, subscribers]);

  // Plan Handlers
  const openCreatePlan = () => {
    setEditingPlan(null);
    setPlanCode('');
    setPlanName('');
    setPlanDesc('');
    setPlanTargetRole('CREATOR');
    setPlanStatus('DRAFT');
    setPlanBadgeText('');
    setPlanIsPopular(false);
    setPlanDisplayOrder(plans.length + 1);
    setPlanReason('');
    setPublishVersionWithSave(true);
    setVerCycle('MONTHLY');
    setVerDurationDays(30);
    setVerPriceInr('499');
    setVerBillingMode('PREPAID_ORDER');
    setVerTrialDays(0);
    setVerGraceDays(3);
    setVerGstInclusive(true);
    setVerSyncRazorpay(true);
    setPlanFormError(null);
    setPlanDrawerOpen(true);
  };

  const openEditPlan = (plan: SubscriptionPlanDto) => {
    const latest = getLatestVersion(plan);
    setEditingPlan(plan);
    setPlanCode(plan.code);
    setPlanName(plan.name);
    setPlanDesc(plan.description || '');
    setPlanTargetRole(plan.targetRole);
    setPlanStatus(plan.status);
    setPlanBadgeText(plan.badgeText || '');
    setPlanIsPopular(plan.isPopular);
    setPlanDisplayOrder(plan.displayOrder);
    setPlanReason('');
    setPublishVersionWithSave(!latest);
    setVerCycle(latest?.billingCycle ?? 'MONTHLY');
    setVerDurationDays(latest?.durationDays ?? 30);
    setVerPriceInr(latest ? String(latest.pricePaise / 100) : '499');
    setVerBillingMode(latest?.billingMode ?? 'PREPAID_ORDER');
    setVerTrialDays(latest?.trialDays ?? 0);
    setVerGraceDays(latest?.gracePeriodDays ?? 3);
    setVerGstInclusive(latest?.gstInclusive ?? true);
    setVerSyncRazorpay(true);
    setPlanFormError(null);
    setPlanDrawerOpen(true);
  };

  const handleSavePlanDrawer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionBusy) return;
    setPlanFormError(null);

    const parsedInr = Number(verPriceInr);
    const pricePaise = Math.round(parsedInr * 100);
    if (publishVersionWithSave && (!Number.isFinite(parsedInr) || pricePaise < 0)) {
      setPlanFormError('Enter a valid non-negative price in INR.');
      return;
    }

    if (editingPlan && planReason.trim().length > 0 && planReason.trim().length < 3) {
      setPlanFormError('Audit reason must be at least 3 characters.');
      return;
    }

    setActionBusy(true);
    try {
      let savedPlan: SubscriptionPlanDto;
      if (editingPlan) {
        savedPlan = await adminMonetizationService.updatePlan(editingPlan.id, {
          name: planName.trim(),
          description: planDesc.trim() || null,
          targetRole: planTargetRole,
          status: planStatus,
          displayOrder: Number(planDisplayOrder) || 0,
          badgeText: planBadgeText.trim() || null,
          isPopular: planIsPopular,
          ...(planReason.trim() ? { reason: planReason.trim() } : {}),
        });
      } else {
        savedPlan = await adminMonetizationService.createPlan({
          code: planCode.trim().toLowerCase(),
          name: planName.trim(),
          ...(planDesc.trim() ? { description: planDesc.trim() } : {}),
          targetRole: planTargetRole,
          displayOrder: Number(planDisplayOrder) || 0,
          badgeText: planBadgeText.trim() || null,
          isPopular: planIsPopular,
          status: planStatus,
        });
      }

      if (publishVersionWithSave) {
        const latestExisting = editingPlan ? getLatestVersion(editingPlan) : null;
        await adminMonetizationService.createPlanVersion(savedPlan.id, {
          billingCycle: verCycle,
          durationDays: Math.max(1, Number(verDurationDays) || 30),
          pricePaise,
          currency: 'INR',
          billingMode: verBillingMode,
          trialDays: Math.max(0, Number(verTrialDays) || 0),
          gracePeriodDays: Math.max(0, Number(verGraceDays) || 0),
          gstInclusive: verGstInclusive,
          syncToRazorpay: verSyncRazorpay,
          ...(latestExisting?.entitlements
            ? {
                entitlements: latestExisting.entitlements.map((ent) => ({
                  featureKey: ent.featureKey,
                  value: ent.value,
                  targetRole: ent.targetRole,
                })),
              }
            : {}),
        });
      }

      setPlanDrawerOpen(false);
      showToast(
        editingPlan
          ? publishVersionWithSave
            ? `Updated "${savedPlan.name}" & published new immutable version`
            : `Updated plan "${savedPlan.name}"`
          : `Created plan "${savedPlan.name}"`,
      );
      await loadAll();
    } catch (err) {
      setPlanFormError(parseAdminApiError(err, 'Failed to save plan.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  const handleQuickPlanStatus = async (plan: SubscriptionPlanDto, nextStatus: PlanStatus) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await adminMonetizationService.updatePlan(plan.id, {
        status: nextStatus,
        reason: `Status changed from ${plan.status} to ${nextStatus} via Admin Console`,
      });
      showToast(`Plan "${plan.name}" marked ${nextStatus}`);
      await loadAll();
    } catch (err) {
      showToast(parseAdminApiError(err, 'Failed to change plan status.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSyncRazorpayVersion = async (plan: SubscriptionPlanDto) => {
    const latest = getLatestVersion(plan);
    if (!latest || actionBusy) return;
    setActionBusy(true);
    try {
      await adminMonetizationService.createPlanVersion(plan.id, {
        billingCycle: latest.billingCycle,
        durationDays: latest.durationDays,
        pricePaise: latest.pricePaise,
        currency: latest.currency,
        billingMode: latest.billingMode,
        trialDays: latest.trialDays,
        gracePeriodDays: latest.gracePeriodDays,
        gstInclusive: latest.gstInclusive,
        syncToRazorpay: true,
        ...(latest.entitlements
          ? {
              entitlements: latest.entitlements.map((ent) => ({
                featureKey: ent.featureKey,
                value: ent.value,
                targetRole: ent.targetRole,
              })),
            }
          : {}),
      });
      showToast(`Synced new version of "${plan.name}" to Razorpay`);
      await loadAll();
    } catch (err) {
      showToast(parseAdminApiError(err, 'Razorpay plan sync failed.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  // Coupon Handlers
  const openCreateCoupon = () => {
    setEditingCoupon(null);
    setCouponCode('');
    setCouponTitle('');
    setCouponDesc('');
    setCouponType('PERCENT');
    setCouponValue('20');
    setCouponMaxDiscountInr('');
    setCouponMinOrderInr('');
    setCouponTargetRole('ALL');
    setCouponFirstTimeOnly(false);
    setCouponMaxTotal('');
    setCouponMaxPerUser('1');
    setCouponValidUntil('');
    setCouponRazorpayOfferId('');
    setCouponActive(true);
    setCouponFormError(null);
    setCouponDrawerOpen(true);
  };

  const openEditCoupon = (c: CouponDto) => {
    setEditingCoupon(c);
    setCouponCode(c.code);
    setCouponTitle(c.title);
    setCouponDesc(c.description || '');
    setCouponType(c.discountType);
    setCouponValue(
      c.discountType === 'FLAT_PAISA' ? String(c.discountValue / 100) : String(c.discountValue),
    );
    setCouponMaxDiscountInr(c.maxDiscountPaise !== null ? String(c.maxDiscountPaise / 100) : '');
    setCouponMinOrderInr(c.minOrderPaise !== null ? String(c.minOrderPaise / 100) : '');
    setCouponTargetRole(c.applicableTargetRole ?? 'ALL');
    setCouponFirstTimeOnly(c.firstTimeUsersOnly);
    setCouponMaxTotal(c.maxTotalRedemptions !== null ? String(c.maxTotalRedemptions) : '');
    setCouponMaxPerUser(String(c.maxPerUser));
    setCouponValidUntil(c.validUntil ? c.validUntil.slice(0, 10) : '');
    setCouponRazorpayOfferId(c.razorpayOfferId || '');
    setCouponActive(c.isActive);
    setCouponFormError(null);
    setCouponDrawerOpen(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionBusy) return;
    setCouponFormError(null);

    const parsedVal = Number(couponValue);
    if (!Number.isFinite(parsedVal) || parsedVal <= 0) {
      setCouponFormError('Enter a valid positive discount value.');
      return;
    }

    const parsedMaxDiscount = couponMaxDiscountInr.trim() ? Number(couponMaxDiscountInr) : 0;
    const maxDiscountPaise =
      Number.isFinite(parsedMaxDiscount) && parsedMaxDiscount > 0
        ? Math.round(parsedMaxDiscount * 100)
        : null;
    const minOrderPaise = couponMinOrderInr.trim()
      ? Math.round(Number(couponMinOrderInr) * 100)
      : null;
    const maxTotalRedemptions = couponMaxTotal.trim() ? Number(couponMaxTotal) : null;
    const maxPerUser = couponMaxPerUser.trim() ? Math.max(1, Number(couponMaxPerUser)) : 1;
    const validUntilIso = couponValidUntil.trim()
      ? new Date(`${couponValidUntil.trim()}T23:59:59.000Z`).toISOString()
      : null;

    setActionBusy(true);
    try {
      if (editingCoupon) {
        await adminMonetizationService.updateCoupon(editingCoupon.id, {
          title: couponTitle.trim(),
          description: couponDesc.trim() || null,
          maxDiscountPaise,
          minOrderPaise,
          maxTotalRedemptions,
          maxPerUser,
          validUntil: validUntilIso,
          razorpayOfferId: couponRazorpayOfferId.trim() || null,
          isActive: couponActive,
        });
        showToast(`Updated coupon ${editingCoupon.code}`);
      } else {
        const discountValue =
          couponType === 'FLAT_PAISA' ? Math.round(parsedVal * 100) : Math.round(parsedVal);
        await adminMonetizationService.createCoupon({
          code: couponCode.trim().toUpperCase(),
          title: couponTitle.trim(),
          ...(couponDesc.trim() ? { description: couponDesc.trim() } : {}),
          discountType: couponType,
          discountValue,
          maxDiscountPaise,
          minOrderPaise,
          applicableTargetRole: couponTargetRole === 'ALL' ? null : couponTargetRole,
          firstTimeUsersOnly: couponFirstTimeOnly,
          maxTotalRedemptions,
          maxPerUser,
          validUntil: validUntilIso,
          ...(couponRazorpayOfferId.trim()
            ? { razorpayOfferId: couponRazorpayOfferId.trim() }
            : {}),
          isActive: couponActive,
        });
        showToast(`Created coupon ${couponCode.trim().toUpperCase()}`);
      }
      setCouponDrawerOpen(false);
      await loadAll();
    } catch (err) {
      setCouponFormError(parseAdminApiError(err, 'Failed to save coupon.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleCouponActive = async (c: CouponDto) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await adminMonetizationService.updateCoupon(c.id, { isActive: !c.isActive });
      showToast(`${c.code} ${!c.isActive ? 'activated' : 'paused'}`);
      await loadAll();
    } catch (err) {
      showToast(parseAdminApiError(err, 'Failed to toggle coupon state.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  // Matrix Handlers
  const updateFreeDraft = (featureKey: string, value: string, targetRole: TargetRole) => {
    setFreeDrafts((prev) => ({
      ...prev,
      [featureKey]: { value, targetRole },
    }));
  };

  const updatePlanVerDraft = (versionId: string, featureKey: string, value: string) => {
    setPlanVerDrafts((prev) => ({
      ...prev,
      [versionId]: {
        ...(prev[versionId] ?? {}),
        [featureKey]: value,
      },
    }));
  };

  const handleSaveMatrix = async () => {
    if (actionBusy || dirtyMatrixCount === 0) return;
    setMatrixError(null);
    const reasonText =
      matrixReason.trim().length >= 3
        ? matrixReason.trim()
        : 'Updated entitlement matrix via Admin Console';

    setActionBusy(true);
    try {
      if (Object.keys(freeDrafts).length > 0) {
        const items = Object.entries(freeDrafts).map(([featureKey, entry]) => ({
          featureKey,
          value: entry.value,
          targetRole: entry.targetRole,
        }));
        await adminMonetizationService.updateFreeDefaults({
          items,
          reason: reasonText,
        });
      }

      for (const [versionId, featureChanges] of Object.entries(planVerDrafts)) {
        const matchingPlanVer = allPlanVersions.find((pv) => pv.version.id === versionId)?.version;
        if (!matchingPlanVer) continue;

        const merged = new Map<
          string,
          { featureKey: string; value: string; targetRole?: TargetRole }
        >();
        for (const existing of matchingPlanVer.entitlements ?? []) {
          merged.set(existing.featureKey, {
            featureKey: existing.featureKey,
            value: existing.value,
            targetRole: existing.targetRole,
          });
        }
        for (const [fk, val] of Object.entries(featureChanges)) {
          const prevEntry = merged.get(fk);
          merged.set(fk, {
            featureKey: fk,
            value: val,
            targetRole: prevEntry?.targetRole ?? 'BOTH',
          });
        }
        await adminMonetizationService.updatePlanVersionEntitlements(versionId, {
          entitlements: Array.from(merged.values()),
          reason: reasonText,
        });
      }

      setFreeDrafts({});
      setPlanVerDrafts({});
      setMatrixReason('');
      showToast('Entitlement matrix saved & Redis cache invalidated');
      await loadAll();
    } catch (err) {
      setMatrixError(parseAdminApiError(err, 'Failed to save entitlement matrix.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  // User Override Handlers
  const openGrantOverrideModal = (prefillUid?: string) => {
    if (prefillUid) setOverrideUserId(prefillUid);
    setOverrideFeatureKey(features[0]?.key || '');
    setOverrideValue(features[0]?.defaultValue || 'true');
    setOverrideReason('');
    setOverrideExpiresAt('');
    setOverrideError(null);
    setOverrideModalOpen(true);
  };

  const handleSaveUserOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionBusy) return;
    if (!overrideUserId.trim()) {
      setOverrideError('Target User ID is required.');
      return;
    }
    if (overrideReason.trim().length < 3) {
      setOverrideError('Audit reason (at least 3 characters) is required.');
      return;
    }
    setActionBusy(true);
    setOverrideError(null);
    try {
      await adminMonetizationService.upsertUserOverride(overrideUserId.trim(), {
        featureKey: overrideFeatureKey.trim(),
        value: overrideValue.trim(),
        reason: overrideReason.trim(),
        expiresAt: overrideExpiresAt.trim()
          ? new Date(`${overrideExpiresAt.trim()}T23:59:59.000Z`).toISOString()
          : null,
      });
      setOverrideModalOpen(false);
      showToast(`Granted feature override "${overrideFeatureKey}"`);
      await loadUserOverrides(overrideUserId.trim());
    } catch (err) {
      setOverrideError(parseAdminApiError(err, 'Failed to save user override.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteUserOverride = async (featureKey: string) => {
    if (actionBusy || !overrideUserId.trim()) return;
    setActionBusy(true);
    try {
      await adminMonetizationService.deleteUserOverride(overrideUserId.trim(), featureKey);
      showToast(`Removed override "${featureKey}"`);
      await loadUserOverrides(overrideUserId.trim());
    } catch (err) {
      showToast(parseAdminApiError(err, 'Failed to delete override.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  // Subscribers Grant & Extend
  const openGrantSubscriptionModal = () => {
    setGrantUserId(overrideUserId || '');
    setGrantPlanVersionId(allPlanVersions[0]?.version.id || '');
    setGrantDurationDays('');
    setGrantTrialDays('');
    setGrantReason('');
    setGrantError(null);
    setGrantModalOpen(true);
  };

  const handleGrantSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionBusy) return;
    if (!grantUserId.trim() || !grantPlanVersionId) {
      setGrantError('User UUID and plan version are required.');
      return;
    }
    if (grantReason.trim().length < 3) {
      setGrantError('Mandatory reason (at least 3 characters) is required.');
      return;
    }
    setActionBusy(true);
    setGrantError(null);
    try {
      await adminMonetizationService.grantSubscription({
        userId: grantUserId.trim(),
        planVersionId: grantPlanVersionId,
        ...(grantDurationDays.trim() ? { durationDaysOverride: Number(grantDurationDays) } : {}),
        ...(grantTrialDays.trim() ? { trialDaysOverride: Number(grantTrialDays) } : {}),
        reason: grantReason.trim(),
      });
      setGrantModalOpen(false);
      showToast('Granted manual subscription');
      await loadAll();
    } catch (err) {
      setGrantError(parseAdminApiError(err, 'Failed to grant subscription.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  const handleExtendSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extendTarget || actionBusy) return;
    const days = Number(extendDays);
    if (!Number.isInteger(days) || days < 1) {
      setExtendError('Extension days must be at least 1.');
      return;
    }
    if (extendReason.trim().length < 3) {
      setExtendError('Mandatory reason (at least 3 characters) is required.');
      return;
    }
    setActionBusy(true);
    setExtendError(null);
    try {
      await adminMonetizationService.extendSubscription(extendTarget.id, {
        extendDays: days,
        reason: extendReason.trim(),
      });
      setExtendTarget(null);
      showToast(`Extended subscription by ${days} days`);
      await loadAll();
    } catch (err) {
      setExtendError(parseAdminApiError(err, 'Failed to extend subscription.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  const handleRetryWebhook = async (id: string) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await adminMonetizationService.retryWebhookEvent(id);
      showToast('Webhook retry triggered');
      await loadAll();
    } catch (err) {
      showToast(parseAdminApiError(err, 'Failed to retry webhook.').detail);
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <PermissionGate
      permissions={[
        'subscriptions.read',
        'subscriptions.manage',
        'entitlements.manage',
        'coupons.manage',
      ]}
      showLockedPlaceholder
      lockedRole="alert"
    >
      <div className="space-y-6 font-sans-body pb-24">
        {/* Live Toast */}
        <div aria-live="polite" aria-atomic="true" className="fixed top-20 right-6 z-50">
          {toast && (
            <div
              role="status"
              className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#14110F] text-white text-xs font-bold shadow-[0_12px_36px_rgba(20,17,15,0.2)]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#FFD64A] shrink-0" />
              <span>{toast}</span>
            </div>
          )}
        </div>

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-6 h-6 text-[#C98A16]" />
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
                Subscriptions &amp; Access{' '}
                <span className="font-serif-title italic font-normal">Control</span>
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
              Manage versioned plans, promotional coupons, free-tier entitlement gates, subscriber
              grants, and Razorpay sync state.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => void loadAll()}
              loading={isLoading}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              Refresh
            </AdminButton>
            {activeTab === 'plans' && canManagePlans && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={openCreatePlan}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Create Plan
              </AdminButton>
            )}
            {activeTab === 'coupons' && canManageCoupons && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={openCreateCoupon}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Create Coupon
              </AdminButton>
            )}
            {activeTab === 'subscribers' && canManagePlans && (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={openGrantSubscriptionModal}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Grant Subscription
              </AdminButton>
            )}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div
          className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E7E0D5] bg-white p-1.5 w-fit max-w-full"
          role="tablist"
          aria-label="Subscriptions console sections"
        >
          {[
            { key: 'plans' as const, label: 'Plans & Pricing', icon: Crown, count: plans.length },
            {
              key: 'coupons' as const,
              label: 'Coupons & Offers',
              icon: Ticket,
              count: coupons.length,
            },
            {
              key: 'matrix' as const,
              label: 'Free-Tier Access',
              icon: Layers,
              count: features.length,
            },
            {
              key: 'subscribers' as const,
              label: 'Active Subscribers',
              icon: Users,
              count: subscribers.length,
            },
            { key: 'webhooks' as const, label: 'Webhooks & Sync', icon: Webhook },
          ].map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                  isSelected
                    ? 'bg-[#FFD64A] text-[#14110F]'
                    : 'text-[#6F675E] hover:bg-[#FAF6EF] hover:text-[#14110F]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                      isSelected ? 'bg-[#14110F] text-[#FFD64A]' : 'bg-[#FAF6EF] text-[#6F675E]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {fetchError && <AdminErrorBanner error={fetchError} onRetry={() => void loadAll()} />}

        {/* SUB-TAB 1: PLANS & PRICING */}
        {activeTab === 'plans' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', ...TARGET_ROLES] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRoleFilter(r)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                      roleFilter === r
                        ? 'bg-[#14110F] border-[#14110F] text-white'
                        : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:border-[#14110F]'
                    }`}
                  >
                    {r === 'ALL' ? 'All Roles' : r}
                  </button>
                ))}
              </div>
              <span className="text-xs text-[#6F675E]">
                Price or cycle edits publish immutable new versions — existing active subscribers
                keep their current version terms.
              </span>
            </div>

            {isLoading && plans.length === 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {[1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-60 rounded-2xl border border-[#E7E0D5] bg-white p-5 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredPlans.length === 0 ? (
              <AdminCard className="p-10 text-center">
                <p className="text-sm font-bold text-[#14110F]">No subscription plans found</p>
                <p className="text-xs text-[#6F675E] mt-1">
                  Create a plan to configure pricing versions, Razorpay sync, and feature gates.
                </p>
              </AdminCard>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredPlans.map((plan) => {
                  const latest = getLatestVersion(plan);
                  return (
                    <AdminCard
                      key={plan.id}
                      className={`p-5 flex flex-col justify-between gap-4 ${
                        plan.isPopular ? 'border-[#E5B91C] ring-1 ring-[#FFD64A]/40' : ''
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-code text-[11px] font-bold text-[#6F675E]">
                                {plan.code}
                              </span>
                              <AdminBadge variant="info" size="sm">
                                {plan.targetRole}
                              </AdminBadge>
                              {plan.badgeText && (
                                <AdminBadge variant="brand" size="sm">
                                  {plan.badgeText}
                                </AdminBadge>
                              )}
                            </div>
                            <h2 className="text-lg font-extrabold text-[#14110F] mt-1">
                              {plan.name}
                            </h2>
                          </div>

                          <AdminBadge
                            variant={
                              plan.status === 'ACTIVE'
                                ? 'success'
                                : plan.status === 'DRAFT'
                                  ? 'warning'
                                  : 'neutral'
                            }
                            size="sm"
                            dot
                          >
                            {plan.status}
                          </AdminBadge>
                        </div>

                        {plan.description && (
                          <p className="text-xs text-[#6F675E] line-clamp-2">{plan.description}</p>
                        )}

                        <div className="rounded-xl bg-[#FAF6EF] border border-[#E7E0D5] p-3.5">
                          {latest ? (
                            <div className="space-y-2">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-2xl font-extrabold text-[#14110F] tabular-nums">
                                  {formatInrFromPaise(latest.pricePaise)}
                                </span>
                                <span className="text-xs font-bold text-[#6F675E]">
                                  v{latest.version} · {latest.billingCycle} ({latest.durationDays}d)
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5 text-[11px]">
                                <AdminBadge variant="neutral" size="sm">
                                  {latest.billingMode}
                                </AdminBadge>
                                <AdminBadge variant="neutral" size="sm">
                                  {latest.gstInclusive ? 'GST Inclusive' : '+18% GST'}
                                </AdminBadge>
                                {latest.trialDays > 0 && (
                                  <AdminBadge variant="purple" size="sm">
                                    {latest.trialDays}d trial
                                  </AdminBadge>
                                )}
                              </div>
                              <div className="text-[11px] font-mono-code text-[#6F675E] pt-1 border-t border-[#E7E0D5] flex items-center justify-between gap-2">
                                <span>Razorpay Plan ID:</span>
                                <span className="font-bold text-[#14110F] truncate">
                                  {latest.razorpayPlanId || 'Not synced'}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-[#C98A16] font-semibold">
                              No published pricing version yet.
                            </p>
                          )}
                        </div>

                        {latest?.entitlements && latest.entitlements.length > 0 && (
                          <div className="text-xs space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A39A8F]">
                              Included Entitlements ({latest.entitlements.length})
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {latest.entitlements.slice(0, 5).map((ent) => (
                                <span
                                  key={ent.featureKey}
                                  className="rounded-md bg-[#FAF6EF] border border-[#E7E0D5] px-2 py-0.5 text-[11px] font-mono-code text-[#14110F]"
                                >
                                  {ent.featureKey}: {ent.value}
                                </span>
                              ))}
                              {latest.entitlements.length > 5 && (
                                <span className="text-[11px] text-[#6F675E] px-1">
                                  +{latest.entitlements.length - 5} more
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {canManagePlans && (
                        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#EFE9DF]">
                          <AdminButton
                            variant="outline"
                            size="sm"
                            onClick={() => openEditPlan(plan)}
                          >
                            Edit / New Version
                          </AdminButton>
                          {latest && !latest.razorpayPlanId && (
                            <AdminButton
                              variant="secondary"
                              size="sm"
                              disabled={actionBusy}
                              onClick={() => void handleSyncRazorpayVersion(plan)}
                              icon={<Rocket className="w-3 h-3" />}
                            >
                              Sync Razorpay
                            </AdminButton>
                          )}
                          {plan.status !== 'ACTIVE' && (
                            <AdminButton
                              variant="primary"
                              size="sm"
                              disabled={actionBusy}
                              onClick={() => void handleQuickPlanStatus(plan, 'ACTIVE')}
                            >
                              Publish
                            </AdminButton>
                          )}
                          {plan.status === 'ACTIVE' && (
                            <AdminButton
                              variant="ghost"
                              size="sm"
                              disabled={actionBusy}
                              onClick={() => void handleQuickPlanStatus(plan, 'ARCHIVED')}
                              icon={<Archive className="w-3 h-3" />}
                            >
                              Archive
                            </AdminButton>
                          )}
                        </div>
                      )}
                    </AdminCard>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 2: COUPONS & OFFERS */}
        {activeTab === 'coupons' && (
          <AdminCard padding="none" className="overflow-hidden">
            {isLoading && coupons.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#6F675E]">Loading coupons...</div>
            ) : coupons.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-bold text-[#14110F]">No coupons configured</p>
                <p className="text-xs text-[#6F675E] mt-1">
                  Create promotional discount codes or trial bonus coupons for creators and brands.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 font-bold">Code &amp; Title</th>
                      <th className="py-3 px-4 font-bold">Discount</th>
                      <th className="py-3 px-4 font-bold">Role Scope</th>
                      <th className="py-3 px-4 font-bold">Redemptions</th>
                      <th className="py-3 px-4 font-bold">Validity &amp; Razorpay Offer</th>
                      <th className="py-3 px-4 font-bold">Status</th>
                      <th className="py-3 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE9DF]">
                    {coupons.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FDFBF7]">
                        <td className="py-3 px-4">
                          <span className="font-mono-code font-extrabold text-[#14110F] bg-[#FFF8D6] border border-[#FCE192] px-2 py-0.5 rounded-md">
                            {c.code}
                          </span>
                          <div className="font-semibold text-[#14110F] mt-1">{c.title}</div>
                        </td>
                        <td className="py-3 px-4 tabular-nums font-bold text-[#14110F]">
                          {c.discountType === 'PERCENT'
                            ? `${c.discountValue}% OFF`
                            : c.discountType === 'FLAT_PAISA'
                              ? `${formatInrFromPaise(c.discountValue)} OFF`
                              : `+${c.discountValue} Trial Days`}
                          {c.maxDiscountPaise !== null && (
                            <div className="text-[11px] font-normal text-[#6F675E]">
                              Max: {formatInrFromPaise(c.maxDiscountPaise)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <AdminBadge variant="neutral" size="sm">
                            {c.applicableTargetRole || 'ALL'}
                          </AdminBadge>
                          {c.firstTimeUsersOnly && (
                            <span className="block text-[10px] text-[#7C5CBF] font-bold mt-1">
                              First-time only
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 tabular-nums">
                          <span className="font-bold text-[#14110F]">{c.currentRedemptions}</span> /{' '}
                          <span className="text-[#6F675E]">{c.maxTotalRedemptions ?? '∞'}</span>
                          <div className="text-[10px] text-[#A39A8F]">Max {c.maxPerUser}/user</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-[#14110F]">
                            Until: {c.validUntil ? formatDate(c.validUntil) : 'No expiry'}
                          </div>
                          <div className="font-mono-code text-[11px] text-[#6F675E]">
                            {c.razorpayOfferId || 'DB Coupon Only'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <AdminBadge variant={c.isActive ? 'success' : 'neutral'} size="sm" dot>
                            {c.isActive ? 'Active' : 'Paused'}
                          </AdminBadge>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          {canManageCoupons && (
                            <>
                              <AdminButton
                                variant="outline"
                                size="sm"
                                onClick={() => openEditCoupon(c)}
                              >
                                Edit
                              </AdminButton>
                              <AdminButton
                                variant={c.isActive ? 'ghost' : 'secondary'}
                                size="sm"
                                disabled={actionBusy}
                                onClick={() => void handleToggleCouponActive(c)}
                              >
                                {c.isActive ? 'Pause' : 'Enable'}
                              </AdminButton>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </AdminCard>
        )}

        {/* SUB-TAB 3: FREE-TIER ACCESS MATRIX & OVERRIDES */}
        {activeTab === 'matrix' && (
          <div className="space-y-5">
            {matrixError && (
              <div className="p-3.5 rounded-2xl bg-[#FBE9E7] border border-[#F6C4C0] text-[#D8483C] text-xs font-bold">
                {matrixError}
              </div>
            )}

            <AdminCard padding="none" className="overflow-hidden">
              <div className="p-4 border-b border-[#E7E0D5] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FDFBF7]">
                <div>
                  <h2 className="text-sm font-extrabold text-[#14110F]">
                    Free-Tier Defaults &amp; Plan Entitlements Matrix
                  </h2>
                  <p className="text-xs text-[#6F675E]">
                    Values resolve live in backend order: User Override &gt; Active Plan &gt; Free
                    Default. Editing pushes straight to PostgreSQL and busts Redis caches.
                  </p>
                </div>
                {canManageEntitlements && (
                  <AdminButton
                    variant="outline"
                    size="sm"
                    onClick={() => openGrantOverrideModal()}
                    icon={<KeyRound className="w-3.5 h-3.5" />}
                  >
                    + Grant User Override
                  </AdminButton>
                )}
              </div>

              {features.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#6F675E]">
                  No feature definitions found.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[920px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4 font-bold">Feature Key &amp; Purpose</th>
                        <th className="py-3 px-4 font-bold">Type</th>
                        <th className="py-3 px-4 font-bold">Free Default</th>
                        <th className="py-3 px-4 font-bold">Free Scope</th>
                        {allPlanVersions.map(({ plan, version }) => (
                          <th key={version.id} className="py-3 px-4 font-bold whitespace-nowrap">
                            {plan.name}{' '}
                            <span className="text-[10px] font-mono-code text-[#A39A8F]">
                              v{version.version}
                            </span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE9DF]">
                      {featuresByModule.map(([modName, modFeatures]) => (
                        <React.Fragment key={modName}>
                          <tr className="bg-[#F5EFE4]">
                            <td
                              colSpan={4 + allPlanVersions.length}
                              className="py-2 px-4 text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]"
                            >
                              Module: {modName}
                            </td>
                          </tr>
                          {modFeatures.map((feat) => {
                            const existingFree = freeDefaultByKey.get(feat.key);
                            const freeDraft = freeDrafts[feat.key];
                            const currentFreeVal =
                              freeDraft?.value ?? existingFree?.value ?? feat.defaultValue;
                            const currentFreeRole: TargetRole =
                              freeDraft?.targetRole ?? existingFree?.targetRole ?? 'BOTH';

                            return (
                              <tr key={feat.key} className="hover:bg-[#FDFBF7]">
                                <td className="py-3 px-4">
                                  <div className="font-mono-code font-bold text-[#14110F]">
                                    {feat.key}
                                  </div>
                                  <div className="text-[11px] text-[#6F675E]">
                                    {feat.name}
                                    {feat.description ? ` — ${feat.description}` : ''}
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  <AdminBadge variant="neutral" size="sm">
                                    {feat.valueType}
                                  </AdminBadge>
                                </td>
                                <td className="py-3 px-4">
                                  {feat.valueType === 'BOOLEAN' ? (
                                    <label className="inline-flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        disabled={!canManageEntitlements}
                                        checked={currentFreeVal === 'true'}
                                        onChange={(e) =>
                                          updateFreeDraft(
                                            feat.key,
                                            e.target.checked ? 'true' : 'false',
                                            currentFreeRole,
                                          )
                                        }
                                        className="w-4 h-4 accent-[#14110F]"
                                      />
                                      <span className="font-mono-code font-bold">
                                        {currentFreeVal}
                                      </span>
                                    </label>
                                  ) : (
                                    <input
                                      type={feat.valueType === 'INTEGER_LIMIT' ? 'number' : 'text'}
                                      disabled={!canManageEntitlements}
                                      value={currentFreeVal}
                                      onChange={(e) =>
                                        updateFreeDraft(feat.key, e.target.value, currentFreeRole)
                                      }
                                      className="w-24 rounded-lg border border-[#E7E0D5] bg-white px-2.5 py-1 text-xs font-mono-code font-bold text-[#14110F] tabular-nums"
                                    />
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <select
                                    disabled={!canManageEntitlements}
                                    value={currentFreeRole}
                                    onChange={(e) =>
                                      updateFreeDraft(
                                        feat.key,
                                        currentFreeVal,
                                        e.target.value as TargetRole,
                                      )
                                    }
                                    className="rounded-lg border border-[#E7E0D5] bg-white px-2 py-1 text-xs font-semibold text-[#14110F]"
                                  >
                                    {TARGET_ROLES.map((r) => (
                                      <option key={r} value={r}>
                                        {r}
                                      </option>
                                    ))}
                                  </select>
                                </td>
                                {allPlanVersions.map(({ version }) => {
                                  const existingPlanEnt = version.entitlements?.find(
                                    (e) => e.featureKey === feat.key,
                                  );
                                  const draftVal = planVerDrafts[version.id]?.[feat.key];
                                  const cellVal = draftVal ?? existingPlanEnt?.value ?? '';

                                  return (
                                    <td key={version.id} className="py-3 px-4">
                                      {feat.valueType === 'BOOLEAN' ? (
                                        <select
                                          disabled={!canManageEntitlements && !canManagePlans}
                                          value={cellVal}
                                          onChange={(e) =>
                                            updatePlanVerDraft(version.id, feat.key, e.target.value)
                                          }
                                          className="rounded-lg border border-[#E7E0D5] bg-white px-2 py-1 text-xs font-mono-code text-[#14110F]"
                                        >
                                          <option value="">(inherit free)</option>
                                          <option value="true">true</option>
                                          <option value="false">false</option>
                                        </select>
                                      ) : (
                                        <input
                                          type="text"
                                          disabled={!canManageEntitlements && !canManagePlans}
                                          placeholder="inherit"
                                          value={cellVal}
                                          onChange={(e) =>
                                            updatePlanVerDraft(version.id, feat.key, e.target.value)
                                          }
                                          className="w-24 rounded-lg border border-[#E7E0D5] bg-white px-2 py-1 text-xs font-mono-code text-[#14110F] tabular-nums"
                                        />
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminCard>

            {/* User Overrides Lookup Panel */}
            <AdminCard className="p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#14110F]">
                    Per-User Feature Overrides
                  </h3>
                  <p className="text-xs text-[#6F675E]">
                    Inspect or revoke temporary VIP feature overrides for a specific user UUID.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Enter user UUID..."
                    value={overrideUserId}
                    onChange={(e) => setOverrideUserId(e.target.value)}
                    className="w-64 rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] px-3 py-1.5 text-xs font-mono-code"
                  />
                  <AdminButton
                    variant="outline"
                    size="sm"
                    onClick={() => void loadUserOverrides(overrideUserId)}
                  >
                    Load Overrides
                  </AdminButton>
                  {canManageEntitlements && (
                    <AdminButton
                      variant="primary"
                      size="sm"
                      onClick={() => openGrantOverrideModal(overrideUserId)}
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Add Override
                    </AdminButton>
                  )}
                </div>
              </div>

              {userOverrides.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-[#E7E0D5]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] text-[11px] uppercase">
                        <th className="py-2.5 px-4 font-bold">Feature</th>
                        <th className="py-2.5 px-4 font-bold">Override Value</th>
                        <th className="py-2.5 px-4 font-bold">Reason</th>
                        <th className="py-2.5 px-4 font-bold">Expires</th>
                        <th className="py-2.5 px-4 font-bold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE9DF]">
                      {userOverrides.map((ov) => (
                        <tr key={ov.id}>
                          <td className="py-2.5 px-4 font-mono-code font-bold">{ov.featureKey}</td>
                          <td className="py-2.5 px-4 font-mono-code text-[#2E9E6B] font-bold">
                            {ov.value}
                          </td>
                          <td className="py-2.5 px-4 text-[#6F675E]">{ov.reason}</td>
                          <td className="py-2.5 px-4 text-[#6F675E]">
                            {ov.expiresAt ? formatDate(ov.expiresAt) : 'Never'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {canManageEntitlements && (
                              <AdminButton
                                variant="danger"
                                size="sm"
                                disabled={actionBusy}
                                onClick={() => void handleDeleteUserOverride(ov.featureKey)}
                                icon={<Trash2 className="w-3 h-3" />}
                              >
                                Revoke
                              </AdminButton>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[#A39A8F]">
                  Enter a user UUID and click &ldquo;Load Overrides&rdquo; to inspect active
                  overrides.
                </p>
              )}
            </AdminCard>
          </div>
        )}

        {/* SUB-TAB 4: ACTIVE SUBSCRIBERS */}
        {activeTab === 'subscribers' && (
          <div className="space-y-4">
            {!ADMIN_SUBSCRIPTION_CANCEL_SUPPORTED && (
              <div className="rounded-2xl border border-[#F5DFB3] bg-[#FBF1DC] px-4 py-3 text-xs text-[#7A5B00] flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Note: Granting and extending subscriptions are live. Self-service cancellation is
                  available to users; admin force-cancel by subscription ID is not exposed in this
                  API build.
                </span>
              </div>
            )}

            <AdminCard padding="none" className="overflow-hidden">
              <div className="p-4 border-b border-[#E7E0D5] flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[240px] max-w-sm">
                  <Search className="w-4 h-4 text-[#A39A8F] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={subscriberSearch}
                    onChange={(e) => setSubscriberSearch(e.target.value)}
                    placeholder="Filter by User UUID, plan code, or provider..."
                    className="w-full h-9 pl-9 pr-3 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-xs"
                  />
                </div>

                <select
                  value={subscriberStatusFilter}
                  onChange={(e) => setSubscriberStatusFilter(e.target.value)}
                  className="h-9 px-3 rounded-full border border-[#E7E0D5] bg-white text-xs font-semibold"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="TRIALING">TRIALING</option>
                  <option value="GRACE_PERIOD">GRACE_PERIOD</option>
                  <option value="PAST_DUE">PAST_DUE</option>
                  <option value="CANCELLED">CANCELLED</option>
                  <option value="EXPIRED">EXPIRED</option>
                </select>
              </div>

              {filteredSubscribers.length === 0 ? (
                <div className="p-10 text-center text-xs text-[#6F675E]">
                  No subscriber records match your filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[880px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                        <th className="py-3 px-4 font-bold">Subscriber User</th>
                        <th className="py-3 px-4 font-bold">Plan &amp; Version</th>
                        <th className="py-3 px-4 font-bold">Provider</th>
                        <th className="py-3 px-4 font-bold">Period End</th>
                        <th className="py-3 px-4 font-bold">Status</th>
                        <th className="py-3 px-4 font-bold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE9DF]">
                      {filteredSubscribers.map((sub) => {
                        const verInfo = versionLookup.get(sub.planVersionId);
                        return (
                          <tr key={sub.id} className="hover:bg-[#FDFBF7]">
                            <td className="py-3 px-4">
                              <Link
                                href={`/admin/users/${sub.userId}`}
                                className="font-mono-code font-bold text-[#2B73C2] hover:underline"
                              >
                                {sub.userId}
                              </Link>
                              <div className="text-[10px] text-[#A39A8F] font-mono-code">
                                Sub ID: {sub.id.slice(0, 12)}...
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-[#14110F]">
                                {sub.planName || verInfo?.planName || 'Plan'}
                              </div>
                              <div className="text-[11px] font-mono-code text-[#6F675E] tabular-nums">
                                {sub.planCode || verInfo?.planCode || sub.planVersionId.slice(0, 8)}
                                {verInfo ? ` · ${formatInrFromPaise(verInfo.pricePaise)}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <AdminBadge variant="neutral" size="sm">
                                {sub.provider}
                              </AdminBadge>
                              {sub.providerSubscriptionId && (
                                <div className="text-[10px] font-mono-code text-[#A39A8F] mt-0.5">
                                  {sub.providerSubscriptionId}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 tabular-nums">
                              <div className="font-semibold text-[#14110F]">
                                {formatDate(sub.currentPeriodEnd)}
                              </div>
                              <div className="text-[10px] text-[#6F675E]">
                                {sub.autoRenew && !sub.cancelAtPeriodEnd
                                  ? 'Auto-renew on'
                                  : 'Ends at period'}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <AdminBadge
                                variant={
                                  sub.status === 'ACTIVE'
                                    ? 'success'
                                    : sub.status === 'TRIALING'
                                      ? 'purple'
                                      : sub.status === 'GRACE_PERIOD' || sub.status === 'PAST_DUE'
                                        ? 'warning'
                                        : 'neutral'
                                }
                                size="sm"
                                dot
                              >
                                {sub.status}
                              </AdminBadge>
                            </td>
                            <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                              {canManagePlans && (
                                <AdminButton
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setExtendTarget(sub);
                                    setExtendDays('30');
                                    setExtendReason('');
                                    setExtendError(null);
                                  }}
                                >
                                  Extend Days
                                </AdminButton>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminCard>
          </div>
        )}

        {/* SUB-TAB 5: WEBHOOKS & RAZORPAY SYNC */}
        {activeTab === 'webhooks' && (
          <div className="space-y-4">
            {!webhookFeed.supported && (
              <div className="rounded-2xl border border-[#BDD8F8] bg-[#EBF3FD] px-4 py-3.5 text-xs text-[#1B4E8A] flex items-start gap-2.5">
                <Webhook className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong className="block">Live Webhook Delivery Feed Not Exposed Yet</strong>
                  <span>
                    The backend verifies Razorpay HMAC signatures at{' '}
                    <code className="font-mono-code">/api/v1/webhooks/razorpay</code>, and records
                    subscription &amp; plan mutations in{' '}
                    <code className="font-mono-code">/api/v1/admin/monetization/audit-logs</code>{' '}
                    shown below. A dedicated admin webhook replay table requires exposing{' '}
                    <code className="font-mono-code">GET /api/v1/admin/subscriptions/webhooks</code>
                    .
                  </span>
                </div>
              </div>
            )}

            {webhookFeed.supported && (
              <AdminCard padding="none" className="overflow-hidden">
                <div className="p-4 border-b border-[#E7E0D5] bg-[#FDFBF7]">
                  <h2 className="text-sm font-extrabold text-[#14110F]">Razorpay Webhook Events</h2>
                </div>
                {webhookFeed.items.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#6F675E]">
                    No Razorpay webhook deliveries recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase text-[11px]">
                          <th className="py-3 px-4 font-bold">Event</th>
                          <th className="py-3 px-4 font-bold">External ID</th>
                          <th className="py-3 px-4 font-bold">Status</th>
                          <th className="py-3 px-4 font-bold">Timestamp</th>
                          <th className="py-3 px-4 font-bold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE9DF]">
                        {webhookFeed.items.map((ev) => (
                          <tr key={ev.id}>
                            <td className="py-3 px-4 font-mono-code font-bold">{ev.eventType}</td>
                            <td className="py-3 px-4 font-mono-code text-[#6F675E]">
                              {ev.externalEventId || ev.id}
                            </td>
                            <td className="py-3 px-4">
                              <AdminBadge
                                variant={ev.status === 'FAILED' ? 'danger' : 'success'}
                                size="sm"
                              >
                                {ev.status}
                              </AdminBadge>
                            </td>
                            <td className="py-3 px-4 text-[#6F675E]">
                              {formatDate(ev.receivedAt || ev.createdAt)}
                            </td>
                            <td className="py-3 px-4 text-right space-x-2">
                              <AdminButton
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setInspectedPayload({
                                    title: `Webhook ${ev.eventType}`,
                                    data: ev.payload ?? ev,
                                  })
                                }
                                icon={<Eye className="w-3.5 h-3.5" />}
                              >
                                Inspect
                              </AdminButton>
                              {ev.status === 'FAILED' && canManagePlans && (
                                <AdminButton
                                  variant="outline"
                                  size="sm"
                                  disabled={actionBusy}
                                  onClick={() => void handleRetryWebhook(ev.id)}
                                >
                                  Retry
                                </AdminButton>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </AdminCard>
            )}

            {/* Monetization Audit Stream & Sync Ledger */}
            <AdminCard padding="none" className="overflow-hidden">
              <div className="p-4 border-b border-[#E7E0D5] flex items-center justify-between gap-2 bg-[#FDFBF7]">
                <div>
                  <h2 className="text-sm font-extrabold text-[#14110F]">
                    Monetization Sync &amp; State Audit Events
                  </h2>
                  <p className="text-xs text-[#6F675E]">
                    Live append-only log from{' '}
                    <code className="font-mono-code">/api/v1/admin/monetization/audit-logs</code>
                  </p>
                </div>
              </div>

              {auditLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#6F675E]">
                  No monetization audit events recorded yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase text-[11px]">
                        <th className="py-3 px-4 font-bold">Action</th>
                        <th className="py-3 px-4 font-bold">Entity</th>
                        <th className="py-3 px-4 font-bold">Reason</th>
                        <th className="py-3 px-4 font-bold">Timestamp</th>
                        <th className="py-3 px-4 font-bold text-right">Payload</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE9DF]">
                      {auditLogs.slice(0, 25).map((log) => (
                        <tr key={log.id} className="hover:bg-[#FDFBF7]">
                          <td className="py-3 px-4">
                            <AdminBadge variant="brand" size="sm">
                              {log.action}
                            </AdminBadge>
                          </td>
                          <td className="py-3 px-4 font-mono-code">
                            {log.entityType} ({log.entityId.slice(0, 10)}...)
                          </td>
                          <td className="py-3 px-4 text-[#6F675E]">{log.reason || '—'}</td>
                          <td className="py-3 px-4 font-mono-code text-[#6F675E]">
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <AdminButton
                              variant="ghost"
                              size="sm"
                              onClick={() =>
                                setInspectedPayload({
                                  title: `${log.action} (${log.entityType})`,
                                  data: { before: log.beforeJson, after: log.afterJson },
                                })
                              }
                              icon={<Eye className="w-3.5 h-3.5" />}
                            >
                              Payload
                            </AdminButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </AdminCard>
          </div>
        )}

        {/* STICKY MATRIX SAVE BAR */}
        {activeTab === 'matrix' && dirtyMatrixCount > 0 && (
          <div className="fixed bottom-4 left-4 lg:left-72 right-6 z-40 rounded-2xl bg-[#14110F] text-white px-5 py-3.5 shadow-[0_12px_36px_rgba(20,17,15,0.28)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 text-[#FFD64A] shrink-0" />
              <div className="text-xs">
                <span className="font-extrabold text-[#FFD64A] tabular-nums">
                  {dirtyMatrixCount} unsaved entitlement change{dirtyMatrixCount === 1 ? '' : 's'}
                </span>
                <span className="text-[#C7BFA9] ml-2">
                  Publishing invalidates Redis entitlement caches immediately.
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={matrixReason}
                onChange={(e) => setMatrixReason(e.target.value)}
                placeholder="Reason for change..."
                className="h-8 rounded-lg bg-white/10 border border-white/20 px-3 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-[#FFD64A]"
              />
              <AdminButton
                variant="outline"
                size="sm"
                className="text-white border-white/25 hover:bg-white/10"
                onClick={() => {
                  setFreeDrafts({});
                  setPlanVerDrafts({});
                  setMatrixError(null);
                }}
              >
                Discard
              </AdminButton>
              <AdminButton
                variant="primary"
                size="sm"
                loading={actionBusy}
                onClick={() => void handleSaveMatrix()}
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Save Matrix
              </AdminButton>
            </div>
          </div>
        )}

        {/* PLAN SLIDE-OVER DRAWER */}
        {planDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-[#14110F]/40 backdrop-blur-[2px]">
            <div className="w-full max-w-lg bg-white h-full border-l border-[#E7E0D5] flex flex-col shadow-2xl">
              <div className="px-6 py-4 border-b border-[#E7E0D5] flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-[#14110F]">
                    {editingPlan ? `Edit Plan: ${editingPlan.name}` : 'Create Subscription Plan'}
                  </h2>
                  <p className="text-xs text-[#6F675E]">
                    Configure plan metadata &amp; immutable Razorpay-synced pricing versions
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPlanDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[#FAF6EF] text-[#6F675E]"
                  aria-label="Close drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleSavePlanDrawer}
                className="flex-1 overflow-y-auto p-6 space-y-4"
              >
                {planFormError && (
                  <div className="p-3 rounded-xl bg-[#FBE9E7] text-[#D8483C] text-xs font-bold">
                    {planFormError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Plan Code *
                    </label>
                    <input
                      type="text"
                      disabled={Boolean(editingPlan)}
                      required
                      value={planCode}
                      onChange={(e) => setPlanCode(e.target.value)}
                      placeholder="creator_pro_monthly"
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-mono-code disabled:bg-[#FAF6EF]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Target Role *
                    </label>
                    <select
                      value={planTargetRole}
                      onChange={(e) => setPlanTargetRole(e.target.value as TargetRole)}
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-semibold"
                    >
                      {TARGET_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#14110F] block mb-1">Plan Name *</label>
                  <input
                    type="text"
                    required
                    value={planName}
                    onChange={(e) => setPlanName(e.target.value)}
                    placeholder="Creator Pro"
                    className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-[#14110F] block mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={planDesc}
                    onChange={(e) => setPlanDesc(e.target.value)}
                    className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">Status</label>
                    <select
                      value={planStatus}
                      onChange={(e) => setPlanStatus(e.target.value as PlanStatus)}
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-semibold"
                    >
                      {PLAN_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Badge Text
                    </label>
                    <input
                      type="text"
                      value={planBadgeText}
                      onChange={(e) => setPlanBadgeText(e.target.value)}
                      placeholder="Most Popular"
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Sort Order
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={planDisplayOrder}
                      onChange={(e) => setPlanDisplayOrder(Number(e.target.value))}
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-xs font-semibold text-[#14110F]">
                  <input
                    type="checkbox"
                    checked={planIsPopular}
                    onChange={(e) => setPlanIsPopular(e.target.checked)}
                    className="w-4 h-4 accent-[#14110F]"
                  />
                  Highlight as Popular Plan in apps
                </label>

                {editingPlan && (
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Change Reason (Audit)
                    </label>
                    <input
                      type="text"
                      value={planReason}
                      onChange={(e) => setPlanReason(e.target.value)}
                      placeholder="Reason for plan metadata update..."
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs"
                    />
                  </div>
                )}

                <div className="pt-3 border-t border-[#EFE9DF] space-y-3">
                  <label className="flex items-center gap-2 text-xs font-extrabold text-[#14110F]">
                    <input
                      type="checkbox"
                      checked={publishVersionWithSave}
                      onChange={(e) => setPublishVersionWithSave(e.target.checked)}
                      className="w-4 h-4 accent-[#14110F]"
                    />
                    Publish Immutable Pricing Version
                  </label>

                  {publishVersionWithSave && (
                    <div className="p-4 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5] space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-[#6F675E] block mb-1">
                            Price (INR) *
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={verPriceInr}
                            onChange={(e) => setVerPriceInr(e.target.value)}
                            className="w-full rounded-xl border border-[#E7E0D5] bg-white px-3 py-2 text-xs font-bold tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#6F675E] block mb-1">
                            Billing Cycle
                          </label>
                          <select
                            value={verCycle}
                            onChange={(e) => setVerCycle(e.target.value as BillingCycle)}
                            className="w-full rounded-xl border border-[#E7E0D5] bg-white px-3 py-2 text-xs font-semibold"
                          >
                            {BILLING_CYCLES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="text-[11px] font-bold text-[#6F675E] block mb-1">
                            Duration (Days)
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={verDurationDays}
                            onChange={(e) => setVerDurationDays(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#E7E0D5] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#6F675E] block mb-1">
                            Trial Days
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={verTrialDays}
                            onChange={(e) => setVerTrialDays(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#E7E0D5] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-[#6F675E] block mb-1">
                            Grace Days
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={verGraceDays}
                            onChange={(e) => setVerGraceDays(Number(e.target.value))}
                            className="w-full rounded-xl border border-[#E7E0D5] bg-white px-2.5 py-1.5 text-xs tabular-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-[#6F675E] block mb-1">
                          Billing Mode
                        </label>
                        <select
                          value={verBillingMode}
                          onChange={(e) => setVerBillingMode(e.target.value as BillingMode)}
                          className="w-full rounded-xl border border-[#E7E0D5] bg-white px-3 py-2 text-xs font-semibold"
                        >
                          {BILLING_MODES.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex flex-col gap-1.5 text-xs">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={verGstInclusive}
                            onChange={(e) => setVerGstInclusive(e.target.checked)}
                            className="w-4 h-4 accent-[#14110F]"
                          />
                          Price is GST Inclusive
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={verSyncRazorpay}
                            onChange={(e) => setVerSyncRazorpay(e.target.checked)}
                            className="w-4 h-4 accent-[#14110F]"
                          />
                          Sync recurring plan with Razorpay immediately
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-[#E7E0D5] flex justify-end gap-2">
                  <AdminButton variant="outline" size="sm" onClick={() => setPlanDrawerOpen(false)}>
                    Cancel
                  </AdminButton>
                  <AdminButton type="submit" variant="primary" size="sm" loading={actionBusy}>
                    {editingPlan ? 'Save Plan Changes' : 'Create Plan'}
                  </AdminButton>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* COUPON SLIDE-OVER DRAWER */}
        {couponDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-[#14110F]/40 backdrop-blur-[2px]">
            <div className="w-full max-w-lg bg-white h-full border-l border-[#E7E0D5] flex flex-col shadow-2xl">
              <div className="px-6 py-4 border-b border-[#E7E0D5] flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-[#14110F]">
                    {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create Coupon'}
                  </h2>
                  <p className="text-xs text-[#6F675E]">
                    Promotional discount rules and Razorpay Offer mapping
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCouponDrawerOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-[#FAF6EF] text-[#6F675E]"
                  aria-label="Close coupon drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveCoupon} className="flex-1 overflow-y-auto p-6 space-y-4">
                {couponFormError && (
                  <div className="p-3 rounded-xl bg-[#FBE9E7] text-[#D8483C] text-xs font-bold">
                    {couponFormError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Coupon Code *
                    </label>
                    <input
                      type="text"
                      disabled={Boolean(editingCoupon)}
                      required
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="CREATOR20"
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-mono-code uppercase disabled:bg-[#FAF6EF]"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Target Role
                    </label>
                    <select
                      disabled={Boolean(editingCoupon)}
                      value={couponTargetRole}
                      onChange={(e) => setCouponTargetRole(e.target.value as 'ALL' | TargetRole)}
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-semibold disabled:bg-[#FAF6EF]"
                    >
                      <option value="ALL">ALL</option>
                      {TARGET_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#14110F] block mb-1">Title *</label>
                  <input
                    type="text"
                    required
                    value={couponTitle}
                    onChange={(e) => setCouponTitle(e.target.value)}
                    placeholder="Launch Offer 20% Off"
                    className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Discount Type
                    </label>
                    <select
                      disabled={Boolean(editingCoupon)}
                      value={couponType}
                      onChange={(e) => setCouponType(e.target.value as DiscountType)}
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-semibold disabled:bg-[#FAF6EF]"
                    >
                      <option value="PERCENT">Percentage (%)</option>
                      <option value="FLAT_PAISA">Flat INR Discount (₹)</option>
                      <option value="FREE_TRIAL_DAYS">Bonus Free Trial Days</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      {couponType === 'PERCENT'
                        ? 'Percent (%)'
                        : couponType === 'FLAT_PAISA'
                          ? 'Flat Amount (INR)'
                          : 'Trial Days'}
                    </label>
                    <input
                      type="number"
                      min={1}
                      disabled={Boolean(editingCoupon)}
                      required
                      value={couponValue}
                      onChange={(e) => setCouponValue(e.target.value)}
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-bold tabular-nums disabled:bg-[#FAF6EF]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Max Discount Cap (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={couponMaxDiscountInr}
                      onChange={(e) => setCouponMaxDiscountInr(e.target.value)}
                      placeholder="Optional"
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Min Order (INR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={couponMinOrderInr}
                      onChange={(e) => setCouponMinOrderInr(e.target.value)}
                      placeholder="Optional"
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Max Total Uses
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={couponMaxTotal}
                      onChange={(e) => setCouponMaxTotal(e.target.value)}
                      placeholder="Unlimited"
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Max / User
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={couponMaxPerUser}
                      onChange={(e) => setCouponMaxPerUser(e.target.value)}
                      className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#14110F] block mb-1">
                      Valid Until
                    </label>
                    <input
                      type="date"
                      value={couponValidUntil}
                      onChange={(e) => setCouponValidUntil(e.target.value)}
                      className="w-full rounded-xl border border-[#E7E0D5] px-2.5 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#14110F] block mb-1">
                    Razorpay Offer ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={couponRazorpayOfferId}
                    onChange={(e) => setCouponRazorpayOfferId(e.target.value)}
                    placeholder="offer_..."
                    className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 text-xs font-mono-code"
                  />
                </div>

                <div className="flex flex-col gap-1.5 text-xs">
                  {!editingCoupon && (
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={couponFirstTimeOnly}
                        onChange={(e) => setCouponFirstTimeOnly(e.target.checked)}
                        className="w-4 h-4 accent-[#14110F]"
                      />
                      First-time subscribers only
                    </label>
                  )}
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={couponActive}
                      onChange={(e) => setCouponActive(e.target.checked)}
                      className="w-4 h-4 accent-[#14110F]"
                    />
                    Coupon active for redemption
                  </label>
                </div>

                <div className="pt-4 border-t border-[#E7E0D5] flex justify-end gap-2">
                  <AdminButton
                    variant="outline"
                    size="sm"
                    onClick={() => setCouponDrawerOpen(false)}
                  >
                    Cancel
                  </AdminButton>
                  <AdminButton type="submit" variant="primary" size="sm" loading={actionBusy}>
                    {editingCoupon ? 'Save Coupon' : 'Create Coupon'}
                  </AdminButton>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* GRANT SUBSCRIPTION MODAL */}
        <AdminModal
          isOpen={grantModalOpen}
          onClose={() => setGrantModalOpen(false)}
          title="Manually Grant Subscription"
          subtitle="Creates an active MANUAL_ADMIN subscription in PostgreSQL and records an audit entry"
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setGrantModalOpen(false)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant="primary"
                size="sm"
                loading={actionBusy}
                onClick={() =>
                  void handleGrantSubscription({ preventDefault: () => {} } as React.FormEvent)
                }
              >
                Grant Plan
              </AdminButton>
            </>
          }
        >
          <div className="space-y-3 text-xs">
            {grantError && (
              <div className="p-3 rounded-xl bg-[#FBE9E7] text-[#D8483C] font-bold">
                {grantError}
              </div>
            )}
            <div>
              <label className="font-bold text-[#14110F] block mb-1">User UUID *</label>
              <input
                type="text"
                value={grantUserId}
                onChange={(e) => setGrantUserId(e.target.value)}
                placeholder="UUID of Creator or Brand"
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 font-mono-code"
              />
            </div>
            <div>
              <label className="font-bold text-[#14110F] block mb-1">Plan Version *</label>
              <select
                value={grantPlanVersionId}
                onChange={(e) => setGrantPlanVersionId(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 font-semibold"
              >
                {allPlanVersions.map(({ plan, version }) => (
                  <option key={version.id} value={version.id}>
                    {plan.name} (v{version.version} · {version.billingCycle} ·{' '}
                    {formatInrFromPaise(version.pricePaise)})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#14110F] block mb-1">
                  Duration Override (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  value={grantDurationDays}
                  onChange={(e) => setGrantDurationDays(e.target.value)}
                  placeholder="Default plan days"
                  className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="font-bold text-[#14110F] block mb-1">Trial Override (Days)</label>
                <input
                  type="number"
                  min={0}
                  value={grantTrialDays}
                  onChange={(e) => setGrantTrialDays(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="font-bold text-[#14110F] block mb-1">Mandatory Reason *</label>
              <textarea
                rows={2}
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="e.g. Partner creator onboarding comp..."
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2"
              />
            </div>
          </div>
        </AdminModal>

        {/* EXTEND SUBSCRIPTION MODAL */}
        <AdminModal
          isOpen={Boolean(extendTarget)}
          onClose={() => setExtendTarget(null)}
          title="Extend Subscription Period"
          subtitle={`Subscription: ${extendTarget?.planName || extendTarget?.id}`}
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setExtendTarget(null)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant="primary"
                size="sm"
                loading={actionBusy}
                onClick={() =>
                  void handleExtendSubscription({ preventDefault: () => {} } as React.FormEvent)
                }
              >
                Extend Period
              </AdminButton>
            </>
          }
        >
          <div className="space-y-3 text-xs">
            {extendError && (
              <div className="p-3 rounded-xl bg-[#FBE9E7] text-[#D8483C] font-bold">
                {extendError}
              </div>
            )}
            <div>
              <label className="font-bold text-[#14110F] block mb-1">Additional Days *</label>
              <input
                type="number"
                min={1}
                value={extendDays}
                onChange={(e) => setExtendDays(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 font-bold tabular-nums"
              />
            </div>
            <div>
              <label className="font-bold text-[#14110F] block mb-1">Mandatory Reason *</label>
              <textarea
                rows={2}
                value={extendReason}
                onChange={(e) => setExtendReason(e.target.value)}
                placeholder="e.g. SLA credit for billing support ticket..."
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2"
              />
            </div>
          </div>
        </AdminModal>

        {/* USER FEATURE OVERRIDE MODAL */}
        <AdminModal
          isOpen={overrideModalOpen}
          onClose={() => setOverrideModalOpen(false)}
          title="Grant User Feature Override"
          subtitle="Highest priority gate override (supersedes Active Plan and Free Default)"
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setOverrideModalOpen(false)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant="primary"
                size="sm"
                loading={actionBusy}
                onClick={() =>
                  void handleSaveUserOverride({ preventDefault: () => {} } as React.FormEvent)
                }
              >
                Save Override
              </AdminButton>
            </>
          }
        >
          <div className="space-y-3 text-xs">
            {overrideError && (
              <div className="p-3 rounded-xl bg-[#FBE9E7] text-[#D8483C] font-bold">
                {overrideError}
              </div>
            )}
            <div>
              <label className="font-bold text-[#14110F] block mb-1">Target User UUID *</label>
              <input
                type="text"
                value={overrideUserId}
                onChange={(e) => setOverrideUserId(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 font-mono-code"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#14110F] block mb-1">Feature Key *</label>
                <select
                  value={overrideFeatureKey}
                  onChange={(e) => setOverrideFeatureKey(e.target.value)}
                  className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 font-mono-code"
                >
                  {features.map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.key} ({f.valueType})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-bold text-[#14110F] block mb-1">Override Value *</label>
                <input
                  type="text"
                  value={overrideValue}
                  onChange={(e) => setOverrideValue(e.target.value)}
                  placeholder="true / 50"
                  className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2 font-mono-code"
                />
              </div>
            </div>
            <div>
              <label className="font-bold text-[#14110F] block mb-1">Expires At (Optional)</label>
              <input
                type="date"
                value={overrideExpiresAt}
                onChange={(e) => setOverrideExpiresAt(e.target.value)}
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2"
              />
            </div>
            <div>
              <label className="font-bold text-[#14110F] block mb-1">Mandatory Reason *</label>
              <textarea
                rows={2}
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="e.g. Temporary campaign quota increase..."
                className="w-full rounded-xl border border-[#E7E0D5] px-3 py-2"
              />
            </div>
          </div>
        </AdminModal>

        {/* JSON PAYLOAD INSPECTOR MODAL */}
        <AdminModal
          isOpen={Boolean(inspectedPayload)}
          onClose={() => setInspectedPayload(null)}
          title={inspectedPayload?.title || 'Payload Inspector'}
          footer={
            <AdminButton variant="outline" size="sm" onClick={() => setInspectedPayload(null)}>
              Close
            </AdminButton>
          }
        >
          <pre className="p-3.5 rounded-xl bg-[#14110F] text-[#FAF6EF] font-mono-code text-[11px] overflow-x-auto max-h-80">
            {JSON.stringify(inspectedPayload?.data ?? {}, null, 2)}
          </pre>
        </AdminModal>
      </div>
    </PermissionGate>
  );
}

export default function AdminSubscriptionsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-xs font-semibold text-[#6F675E]">
          Loading Subscriptions &amp; Access console...
        </div>
      }
    >
      <SubscriptionsConsoleContent />
    </Suspense>
  );
}
