'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Crown,
  Landmark,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { AdminCard } from '../../../components/admin/ui/AdminCard';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import {
  GmvRevenueChart,
  KpiSparkline,
  UserGrowthChart,
  UserRoleDonutChart,
} from '../../../components/admin/dashboard/DashboardCharts';
import {
  buildGmvRevenueSeries,
  buildProjectCreationSparkline,
  buildRoleSplitBreakdown,
  buildTrustSafetySparkline,
  buildUserGrowthSeries,
  formatCompactInrFromMinor,
  getPeriodDateRange,
  type DashboardPeriod,
} from '../../../lib/admin-dashboard-analytics';
import { apiClient } from '../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import { useAuth } from '../../../providers/auth-provider';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../lib/admin-permissions';
import {
  adminMonetizationService,
  extractPlatformSettingNumber,
  formatBpsAsPercent,
  formatInrFromPaise,
  type PayoutAccountResponse,
  type PayoutRequestResponse,
  type SubscriptionPlanDto,
  type UserSubscriptionDto,
} from '../../../lib/admin-monetization-service';
import type {
  AdminPaymentListItem,
  AdminPaymentListResponse,
  AdminProjectListItem,
  AdminProjectListResponse,
  AdminReportListItem,
  AdminReportListResponse,
  AdminUserListItem,
  AdminUserListResponse,
  AdminVerificationQueueResponse,
  DashboardOverviewResponse,
  PlatformSettingResponse,
} from '@creatorconnect/contracts';

type DashboardMetrics = DashboardOverviewResponse['metrics'];

const PERIOD_OPTIONS: Array<{ value: DashboardPeriod; label: string }> = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
];

const MAX_SERIES_PAGES = 5;
const SERIES_PAGE_LIMIT = 100;

async function fetchPaginatedItems<TItem, TResponse extends { items: TItem[]; totalPages: number }>(
  path: string,
  params: Record<string, string | number | boolean | undefined>,
): Promise<TItem[]> {
  const firstPage = await apiClient.get<TResponse>(path, {
    params: { ...params, page: 1, limit: SERIES_PAGE_LIMIT },
  });
  const collected = [...(firstPage?.items ?? [])];
  const pagesToFetch = Math.min(firstPage?.totalPages ?? 1, MAX_SERIES_PAGES);
  if (pagesToFetch <= 1) return collected;

  const restPages = await Promise.all(
    Array.from({ length: pagesToFetch - 1 }, (_, i) =>
      apiClient.get<TResponse>(path, {
        params: { ...params, page: i + 2, limit: SERIES_PAGE_LIMIT },
      }),
    ),
  );
  for (const res of restPages) {
    if (res?.items?.length) collected.push(...res.items);
  }
  return collected;
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const adminUser = user as AdminUserLike | null | undefined;
  const canReadAnalytics = hasAnyAdminPermission(adminUser, ['analytics.read']);
  const canReadUsers = hasAnyAdminPermission(adminUser, ['users.read']);
  const canReadPayments = hasAnyAdminPermission(adminUser, ['payments.read']);
  const canReadProjects = hasAnyAdminPermission(adminUser, ['projects.read']);
  const canReadReports = hasAnyAdminPermission(adminUser, ['reports.review']);
  const canReadSettings = hasAnyAdminPermission(adminUser, ['settings.read']);
  const canReadSubscriptions = hasAnyAdminPermission(adminUser, [
    'subscriptions.read',
    'subscriptions.manage',
  ]);
  const canReadPayouts = hasAnyAdminPermission(adminUser, [
    'payouts.read',
    'payouts.verify',
    'payouts.approve',
  ]);

  const [period, setPeriod] = useState<DashboardPeriod>('30d');
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [payments, setPayments] = useState<AdminPaymentListItem[]>([]);
  const [usersList, setUsersList] = useState<AdminUserListItem[]>([]);
  const [projectsList, setProjectsList] = useState<AdminProjectListItem[]>([]);
  const [reportsList, setReportsList] = useState<AdminReportListItem[]>([]);
  const [adminCount, setAdminCount] = useState<number | null>(null);
  const [verifiedCount, setVerifiedCount] = useState<number | null>(null);
  const [pendingL2Count, setPendingL2Count] = useState<number | null>(null);
  const [configuredCommissionBps, setConfiguredCommissionBps] = useState<number | null>(null);
  const [subscriptionsList, setSubscriptionsList] = useState<UserSubscriptionDto[]>([]);
  const [plansList, setPlansList] = useState<SubscriptionPlanDto[]>([]);
  const [payoutRequestsList, setPayoutRequestsList] = useState<PayoutRequestResponse[]>([]);
  const [pendingKycAccounts, setPendingKycAccounts] = useState<PayoutAccountResponse[]>([]);
  const [gatewayModeSetting, setGatewayModeSetting] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  const fetchDashboardData = useCallback(async () => {
    if (!canReadAnalytics) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setFetchError(null);
    const { startDate, endDate } = getPeriodDateRange(period);

    try {
      const [
        overviewResult,
        paymentsResult,
        usersResult,
        adminsResult,
        verificationsResult,
        projectsResult,
        reportsResult,
        settingsResult,
        subscriptionsResult,
        plansResult,
        payoutsResult,
        payoutAccountsResult,
      ] = await Promise.allSettled([
        apiClient.get<DashboardOverviewResponse>('/api/v1/admin/dashboard/overview', {
          params: { period },
        }),
        canReadPayments
          ? fetchPaginatedItems<AdminPaymentListItem, AdminPaymentListResponse>(
              '/api/v1/admin/payments',
              { startDate, endDate },
            )
          : Promise.resolve<AdminPaymentListItem[]>([]),
        canReadUsers
          ? fetchPaginatedItems<AdminUserListItem, AdminUserListResponse>('/api/v1/admin/users', {
              sortBy: 'createdAt',
              sortOrder: 'desc',
            })
          : Promise.resolve<AdminUserListItem[]>([]),
        canReadUsers
          ? apiClient.get<AdminUserListResponse>('/api/v1/admin/users', {
              params: { role: 'ADMIN', limit: 1, page: 1 },
            })
          : Promise.resolve(null),
        canReadUsers
          ? apiClient.get<AdminVerificationQueueResponse>('/api/v1/admin/verifications', {
              params: { status: 'PENDING_REVIEW', limit: 1, page: 1 },
            })
          : Promise.resolve(null),
        canReadProjects
          ? fetchPaginatedItems<AdminProjectListItem, AdminProjectListResponse>(
              '/api/v1/admin/projects',
              {},
            )
          : Promise.resolve<AdminProjectListItem[]>([]),
        canReadReports
          ? fetchPaginatedItems<AdminReportListItem, AdminReportListResponse>(
              '/api/v1/admin/reports',
              {},
            )
          : Promise.resolve<AdminReportListItem[]>([]),
        canReadSettings
          ? apiClient.get<PlatformSettingResponse[]>('/api/v1/admin/settings')
          : Promise.resolve<PlatformSettingResponse[]>([]),
        canReadSubscriptions
          ? adminMonetizationService.listSubscribers(100)
          : Promise.resolve<UserSubscriptionDto[]>([]),
        canReadSubscriptions
          ? adminMonetizationService.listPlans()
          : Promise.resolve<SubscriptionPlanDto[]>([]),
        canReadPayouts
          ? adminMonetizationService.listPayoutRequests()
          : Promise.resolve<PayoutRequestResponse[]>([]),
        canReadPayouts
          ? adminMonetizationService.listPayoutAccounts('PENDING')
          : Promise.resolve<PayoutAccountResponse[]>([]),
      ]);

      if (overviewResult.status === 'rejected') {
        throw overviewResult.reason;
      }

      const overviewData = overviewResult.value;
      setMetrics(overviewData?.metrics ?? null);

      setPayments(paymentsResult.status === 'fulfilled' ? paymentsResult.value : []);

      if (usersResult.status === 'fulfilled') {
        setUsersList(usersResult.value);
      } else {
        setUsersList([]);
      }

      if (adminsResult.status === 'fulfilled' && adminsResult.value) {
        setAdminCount(adminsResult.value.total);
        if (adminsResult.value.facets?.verifiedCount !== undefined) {
          setVerifiedCount(adminsResult.value.facets.verifiedCount);
        } else if (usersResult.status === 'fulfilled') {
          setVerifiedCount(usersResult.value.filter((u) => u.isVerified).length);
        }
      } else {
        setAdminCount(null);
        setVerifiedCount(null);
      }

      if (verificationsResult.status === 'fulfilled' && verificationsResult.value) {
        setPendingL2Count(verificationsResult.value.counts?.pendingReview ?? 0);
      } else {
        setPendingL2Count(null);
      }

      setProjectsList(projectsResult.status === 'fulfilled' ? projectsResult.value : []);
      setReportsList(reportsResult.status === 'fulfilled' ? reportsResult.value : []);

      if (settingsResult.status === 'fulfilled' && Array.isArray(settingsResult.value)) {
        const feeBps = extractPlatformSettingNumber(
          settingsResult.value,
          'platform.commission.default_bps',
        );
        setConfiguredCommissionBps(feeBps);
        const modeSetting = settingsResult.value.find(
          (s) =>
            s.key === 'platform.payments.gateway_mode' ||
            s.key === 'payments.razorpay_webhook_enabled',
        );
        setGatewayModeSetting(modeSetting ? String(modeSetting.value) : null);
      } else {
        setConfiguredCommissionBps(null);
        setGatewayModeSetting(null);
      }

      setSubscriptionsList(
        subscriptionsResult.status === 'fulfilled' && Array.isArray(subscriptionsResult.value)
          ? subscriptionsResult.value
          : [],
      );
      setPlansList(
        plansResult.status === 'fulfilled' && Array.isArray(plansResult.value)
          ? plansResult.value
          : [],
      );
      setPayoutRequestsList(
        payoutsResult.status === 'fulfilled' && Array.isArray(payoutsResult.value)
          ? payoutsResult.value
          : [],
      );
      setPendingKycAccounts(
        payoutAccountsResult.status === 'fulfilled' && Array.isArray(payoutAccountsResult.value)
          ? payoutAccountsResult.value
          : [],
      );
      setLastRefreshed(new Date());
    } catch (err) {
      setMetrics(null);
      setPayments([]);
      setUsersList([]);
      setProjectsList([]);
      setReportsList([]);
      setSubscriptionsList([]);
      setPlansList([]);
      setPayoutRequestsList([]);
      setPendingKycAccounts([]);
      setFetchError(parseAdminApiError(err, 'Failed to load dashboard overview.'));
    } finally {
      setIsLoading(false);
    }
  }, [
    canReadAnalytics,
    canReadPayments,
    canReadPayouts,
    canReadProjects,
    canReadReports,
    canReadSettings,
    canReadSubscriptions,
    canReadUsers,
    period,
  ]);

  useEffect(() => {
    void fetchDashboardData();
  }, [fetchDashboardData]);

  const gmvSeries = useMemo(() => buildGmvRevenueSeries(payments, period), [payments, period]);

  const userGrowthSeries = useMemo(
    () =>
      buildUserGrowthSeries(usersList, metrics?.totalUsers ?? 0, metrics?.activeUsers ?? 0, period),
    [metrics?.activeUsers, metrics?.totalUsers, period, usersList],
  );

  const projectSparkline = useMemo(
    () => buildProjectCreationSparkline(projectsList, period),
    [period, projectsList],
  );

  const trustSafetySparkline = useMemo(
    () => buildTrustSafetySparkline(reportsList, period),
    [period, reportsList],
  );

  const gmvSparkline = useMemo(
    () => gmvSeries.map((b) => ({ key: b.key, label: b.label, value: b.gmvInr })),
    [gmvSeries],
  );

  const userSparkline = useMemo(
    () =>
      userGrowthSeries.map((b) => ({
        key: b.key,
        label: b.label,
        value: b.totalUsers,
      })),
    [userGrowthSeries],
  );

  const roleSplit = useMemo(
    () =>
      metrics
        ? buildRoleSplitBreakdown({
            overview: metrics,
            adminCount,
            verifiedCount,
          })
        : {
            totalUsers: 0,
            creators: 0,
            brands: 0,
            admins: 0,
            other: 0,
            verifiedCount: null,
            verifiedPercent: null,
          },
    [adminCount, metrics, verifiedCount],
  );

  const effectiveFeeRateLabel = useMemo(() => {
    if (metrics) {
      const gmv = Number(metrics.totalTransactionVolumeMinor);
      const fee = Number(metrics.platformRevenueMinor);
      if (Number.isFinite(gmv) && gmv > 0 && Number.isFinite(fee)) {
        return `${((fee / gmv) * 100).toFixed(fee % gmv === 0 ? 0 : 1)}%`;
      }
    }
    if (configuredCommissionBps !== null) {
      return formatBpsAsPercent(configuredCommissionBps);
    }
    return '0%';
  }, [configuredCommissionBps, metrics]);

  const monetizationHealth = useMemo(() => {
    const versionPriceById = new Map<
      string,
      { pricePaise: number; durationDays: number; targetRole: string }
    >();
    for (const plan of plansList) {
      for (const ver of plan.versions) {
        versionPriceById.set(ver.id, {
          pricePaise: ver.pricePaise,
          durationDays: Math.max(1, ver.durationDays),
          targetRole: plan.targetRole,
        });
      }
    }

    const activeSubs = subscriptionsList.filter(
      (s) => s.status === 'ACTIVE' || s.status === 'TRIALING' || s.status === 'GRACE_PERIOD',
    );
    let mrrPaise = 0;
    let creatorCount = 0;
    let brandCount = 0;

    for (const sub of activeSubs) {
      const verMeta = versionPriceById.get(sub.planVersionId);
      if (verMeta) {
        if (verMeta.targetRole === 'BRAND') brandCount += 1;
        else if (verMeta.targetRole === 'CREATOR') creatorCount += 1;
        if (sub.status === 'ACTIVE' && verMeta.pricePaise > 0) {
          mrrPaise += Math.round((verMeta.pricePaise * 30) / verMeta.durationDays);
        }
      }
    }

    const pendingPayouts = payoutRequestsList.filter(
      (p) => p.status === 'PENDING_REVIEW' || p.status === 'APPROVED_STAGE_1',
    );
    const pendingPayoutTotalPaise = pendingPayouts.reduce((sum, p) => sum + p.netAmountPaise, 0);

    return {
      activeSubscribers: activeSubs.length,
      creatorCount,
      brandCount,
      mrrPaise,
      pendingPayoutCount: pendingPayouts.length,
      pendingPayoutTotalPaise,
      pendingKycCount: pendingKycAccounts.length,
    };
  }, [pendingKycAccounts.length, payoutRequestsList, plansList, subscriptionsList]);

  const activeRatioPercent = useMemo(() => {
    if (!metrics || metrics.totalUsers <= 0) return '0.0';
    return ((metrics.activeUsers / metrics.totalUsers) * 100).toFixed(1);
  }, [metrics]);

  const trustAndSafetyTotal = metrics
    ? metrics.pendingModerationReports + metrics.projectsDisputed
    : 0;

  return (
    <PermissionGate permission="analytics.read" showLockedPlaceholder lockedRole="alert">
      <div className="space-y-5">
        {/* Executive Header & Time Period Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-tight font-bold text-[#14110F] tracking-tight">
              Executive{' '}
              <span className="font-serif-title italic font-normal text-[#14110F]">Operations</span>{' '}
              Dashboard
            </h1>
            <p className="text-sm text-[#7A746B] mt-1">
              Real-time platform health, liquidity, and trust metrics.{' '}
              {lastRefreshed
                ? `Last updated at ${lastRefreshed.toLocaleTimeString()}.`
                : 'Synchronizing live ledger telemetry...'}
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start md:self-auto">
            <div
              className="inline-flex items-center rounded-[12px] border border-[#E6E0D4] bg-[#FBF9F4] p-1"
              role="group"
              aria-label="Analytics timeframe"
            >
              {PERIOD_OPTIONS.map((opt) => {
                const isSelected = period === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setPeriod(opt.value)}
                    disabled={isLoading && period === opt.value}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-[9px] transition-colors ${
                      isSelected
                        ? 'bg-[#FFD64A] text-[#14110F] shadow-xs'
                        : 'text-[#6E6A63] hover:text-[#14110F]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void fetchDashboardData()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#E6E0D4] bg-[#FBF9F4] px-3.5 py-2 text-xs font-semibold text-[#14110F] hover:bg-[#F3EFE6] disabled:opacity-60 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {fetchError && (
          <AdminErrorBanner error={fetchError} onRetry={() => void fetchDashboardData()} />
        )}

        {/* 4 Top KPI Cards with Real Sparklines */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Card 1: User Directory */}
          <AdminCard className="p-4.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7A746B]">
                <Users className="w-3.5 h-3.5 text-[#7A746B]" />
                <span>User Directory</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2.5 flex-wrap">
                <span className="text-[28px] font-bold text-[#14110F] tabular-nums leading-none">
                  {metrics ? metrics.totalUsers.toLocaleString('en-IN') : isLoading ? '—' : '0'}
                </span>
                {metrics && (
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      metrics.registrationGrowthPercent >= 0
                        ? 'bg-[#E5F6EE] text-[#1D7A52]'
                        : 'bg-[#FCECE9] text-[#B93829]'
                    }`}
                  >
                    {metrics.registrationGrowthPercent >= 0 ? '+' : ''}
                    {metrics.registrationGrowthPercent}% this period
                  </span>
                )}
              </div>
            </div>

            <KpiSparkline
              points={userSparkline}
              tone="charcoal"
              ariaLabel="User directory growth sparkline"
              loading={isLoading}
              unavailable={!canReadUsers}
            />

            <div className="pt-2 border-t border-[#F0EBE1] flex items-center justify-between text-xs text-[#7A746B]">
              <span className="tabular-nums">
                Active: {metrics ? metrics.activeUsers.toLocaleString('en-IN') : '—'}
              </span>
              <Link
                href="/admin/users"
                className="inline-flex items-center gap-0.5 font-medium text-[#544F47] hover:text-[#14110F]"
              >
                View <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
          </AdminCard>

          {/* Card 2: Gross Volume (GMV) */}
          <AdminCard className="p-4.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7A746B]">
                <TrendingUp className="w-3.5 h-3.5 text-[#7A746B]" />
                <span>Gross Volume (GMV)</span>
              </div>
              <div className="mt-2">
                <p className="text-[28px] font-bold text-[#14110F] tabular-nums leading-none">
                  {metrics
                    ? formatCompactInrFromMinor(metrics.totalTransactionVolumeMinor)
                    : isLoading
                      ? '—'
                      : '₹0'}
                </p>
                <p className="mt-1.5 text-xs text-[#7A746B] tabular-nums">
                  Fee Revenue:{' '}
                  {metrics
                    ? `${formatCompactInrFromMinor(metrics.platformRevenueMinor)} (${effectiveFeeRateLabel})`
                    : '—'}
                </p>
              </div>
            </div>

            <KpiSparkline
              points={gmvSparkline}
              tone="emerald"
              ariaLabel="Gross volume trend sparkline"
              loading={isLoading}
              unavailable={!canReadPayments}
            />

            <div className="pt-2 border-t border-[#F0EBE1] flex items-center justify-between text-xs text-[#7A746B]">
              <span className="tabular-nums">
                Success Rate: {metrics ? `${metrics.paymentSuccessRate}%` : '—'}
              </span>
              <Link
                href="/admin/payments"
                className="inline-flex items-center gap-0.5 font-medium text-[#544F47] hover:text-[#14110F]"
              >
                Ledger <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
          </AdminCard>

          {/* Card 3: Marketplace Projects */}
          <AdminCard className="p-4.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7A746B]">
                <Briefcase className="w-3.5 h-3.5 text-[#7A746B]" />
                <span>Marketplace Projects</span>
              </div>
              <div className="mt-2">
                <p className="text-[28px] font-bold text-[#14110F] tabular-nums leading-none">
                  {metrics
                    ? metrics.projectsCreated.toLocaleString('en-IN')
                    : isLoading
                      ? '—'
                      : '0'}
                </p>
                <p className="mt-1.5 text-xs text-[#7A746B] tabular-nums">
                  In Escrow / Active:{' '}
                  {metrics ? metrics.projectsInProgress.toLocaleString('en-IN') : '—'}
                </p>
              </div>
            </div>

            <KpiSparkline
              points={projectSparkline}
              tone="blue"
              ariaLabel="Marketplace projects creation sparkline"
              loading={isLoading}
              unavailable={!canReadProjects}
            />

            <div className="pt-2 border-t border-[#F0EBE1] flex items-center justify-between text-xs text-[#7A746B]">
              <span className="tabular-nums">
                Completed: {metrics ? metrics.projectsCompleted.toLocaleString('en-IN') : '—'}
              </span>
              <Link
                href="/admin/assignments"
                className="inline-flex items-center gap-0.5 font-medium text-[#544F47] hover:text-[#14110F]"
              >
                Inspect <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
          </AdminCard>

          {/* Card 4: Trust & Safety */}
          <AdminCard className="p-4.5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7A746B]">
                <AlertTriangle className="w-3.5 h-3.5 text-[#7A746B]" />
                <span>Trust &amp; Safety</span>
              </div>
              <div className="mt-2">
                <p className="text-[28px] font-bold text-[#14110F] tabular-nums leading-none">
                  {metrics ? trustAndSafetyTotal.toLocaleString('en-IN') : isLoading ? '—' : '0'}
                </p>
                <p className="mt-1.5 text-xs text-[#7A746B] tabular-nums">
                  Reports: {metrics ? metrics.pendingModerationReports : '—'} · Disputes:{' '}
                  {metrics ? metrics.projectsDisputed : '—'}
                </p>
              </div>
            </div>

            <KpiSparkline
              points={trustSafetySparkline}
              tone="coral"
              ariaLabel="Trust and safety incident sparkline"
              loading={isLoading}
              unavailable={!canReadReports}
            />

            <div className="pt-2 border-t border-[#F0EBE1] flex items-center justify-between text-xs text-[#7A746B]">
              <span className="tabular-nums">
                Support: {metrics ? `${metrics.openSupportTickets} open` : '—'}
              </span>
              <Link
                href="/admin/moderation"
                className="inline-flex items-center gap-0.5 font-medium text-[#544F47] hover:text-[#14110F]"
              >
                Triage Queue <ArrowUpRight className="w-3 h-3" />
              </Link>
            </div>
          </AdminCard>
        </div>

        {/* Subscription & Payout Health Strip (4 compact cards) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <AdminCard className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7A746B]">
                <Crown className="w-3.5 h-3.5 text-[#C98A16]" />
                <span>Active Subscribers</span>
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#14110F] tabular-nums leading-tight">
                {canReadSubscriptions
                  ? monetizationHealth.activeSubscribers.toLocaleString('en-IN')
                  : '—'}
              </p>
              <p className="text-[11px] text-[#6F675E] truncate tabular-nums">
                {canReadSubscriptions
                  ? `${monetizationHealth.creatorCount} Creators · ${monetizationHealth.brandCount} Brands`
                  : 'Requires subscriptions.read'}
              </p>
            </div>
            <Link
              href="/admin/subscriptions"
              className="shrink-0 rounded-full bg-[#FAF6EF] hover:bg-[#FFD64A] px-2.5 py-1 text-[11px] font-bold text-[#14110F] transition-colors"
            >
              Manage →
            </Link>
          </AdminCard>

          <AdminCard className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A746B]">
                Subscription MRR
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#14110F] tabular-nums leading-tight">
                {canReadSubscriptions ? formatInrFromPaise(monetizationHealth.mrrPaise) : '—'}
              </p>
              <p className="text-[11px] text-[#6F675E] truncate tabular-nums">
                {configuredCommissionBps !== null
                  ? `Escrow Rate: ${formatBpsAsPercent(configuredCommissionBps)}`
                  : 'Normalized 30d run-rate'}
              </p>
            </div>
            <Link
              href="/admin/subscriptions?tab=plans"
              className="shrink-0 rounded-full bg-[#FAF6EF] hover:bg-[#FFD64A] px-2.5 py-1 text-[11px] font-bold text-[#14110F] transition-colors"
            >
              Plans →
            </Link>
          </AdminCard>

          <AdminCard className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7A746B]">
                <Landmark className="w-3.5 h-3.5 text-[#C98A16]" />
                <span>Pending Creator Payouts</span>
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#14110F] tabular-nums leading-tight">
                {canReadPayouts
                  ? monetizationHealth.pendingPayoutCount.toLocaleString('en-IN')
                  : '—'}
              </p>
              <p className="text-[11px] text-[#6F675E] truncate tabular-nums">
                {canReadPayouts
                  ? `${formatInrFromPaise(monetizationHealth.pendingPayoutTotalPaise)} awaiting approval`
                  : 'Requires payouts.read'}
              </p>
            </div>
            <Link
              href="/admin/payouts?tab=queue"
              className="shrink-0 rounded-full bg-[#FAF6EF] hover:bg-[#FFD64A] px-2.5 py-1 text-[11px] font-bold text-[#14110F] transition-colors"
            >
              Queue →
            </Link>
          </AdminCard>

          <AdminCard className="p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A746B]">
                Pending Bank / UPI KYC
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#14110F] tabular-nums leading-tight">
                {canReadPayouts ? monetizationHealth.pendingKycCount.toLocaleString('en-IN') : '—'}
              </p>
              <p className="text-[11px] text-[#6F675E] truncate">
                {canReadPayouts ? 'Masked accounts awaiting verify' : 'Requires payouts.verify'}
              </p>
            </div>
            <Link
              href="/admin/payouts?tab=accounts"
              className="shrink-0 rounded-full bg-[#FAF6EF] hover:bg-[#FFD64A] px-2.5 py-1 text-[11px] font-bold text-[#14110F] transition-colors"
            >
              Verify →
            </Link>
          </AdminCard>
        </div>

        {/* 2 Main Analytics Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Left Chart: GMV Liquidity & Platform Fee Revenue */}
          <AdminCard className="p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-[15px] font-bold text-[#14110F]">
                GMV Liquidity &amp; Platform Fee Revenue
              </h2>
              <span className="inline-flex items-center rounded-full border border-[#E6E0D4] bg-[#FAF6EF] px-2.5 py-1 text-[11px] font-semibold text-[#544F47] tabular-nums">
                {period.toUpperCase()} ·{' '}
                {metrics
                  ? `${formatCompactInrFromMinor(metrics.totalTransactionVolumeMinor)} Total`
                  : 'Loading'}
              </span>
            </div>

            <GmvRevenueChart buckets={gmvSeries} loading={isLoading} permitted={canReadPayments} />

            <div className="flex items-center justify-center gap-5 text-xs text-[#544F47]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#14110F]" />
                GMV
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C98A16]" />
                {effectiveFeeRateLabel} Platform fee revenue
              </span>
            </div>
          </AdminCard>

          {/* Right Chart: User Growth & Active Ratio */}
          <AdminCard className="p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h2 className="text-[15px] font-bold text-[#14110F]">
                User Growth &amp; Active Ratio
              </h2>
              <span className="inline-flex items-center rounded-full border border-[#E6E0D4] bg-[#FAF6EF] px-2.5 py-1 text-[11px] font-semibold text-[#544F47] tabular-nums">
                {metrics ? `${activeRatioPercent}% Active` : 'Loading'}
              </span>
            </div>

            <UserGrowthChart
              buckets={userGrowthSeries}
              loading={isLoading}
              permitted={canReadUsers}
            />

            <div className="flex items-center justify-center gap-5 text-xs text-[#544F47]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2E9E6B]" />
                Total Users
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2B73C2]" />
                Active Users
              </span>
            </div>
          </AdminCard>
        </div>

        {/* 3 Bottom Row Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Card 1: User Role & Verification Split */}
          <AdminCard className="p-5 flex flex-col justify-between gap-4">
            <h2 className="text-[15px] font-bold text-[#14110F]">
              User Role &amp; Verification Split
            </h2>
            <UserRoleDonutChart split={roleSplit} loading={isLoading} />
          </AdminCard>

          {/* Card 2: High-Priority Operational Actions */}
          <AdminCard className="p-5 flex flex-col justify-between gap-4">
            <h2 className="text-[15px] font-bold text-[#14110F]">
              High-Priority Operational Actions
            </h2>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="text-xs sm:text-[13px] text-[#544F47]">
                  Creator Verification Submissions (
                  {canReadUsers
                    ? pendingL2Count !== null
                      ? `${pendingL2Count} in queue`
                      : isLoading
                        ? 'checking...'
                        : '0 in queue'
                    : 'restricted'}
                  )
                </div>
                <Link
                  href="/admin/verification"
                  className="shrink-0 inline-flex items-center justify-center rounded-[10px] bg-[#FFD64A] hover:bg-[#F5CA38] px-3 py-1.5 text-xs font-semibold text-[#14110F] transition-colors"
                >
                  Verify Creators
                </Link>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F2EDE4]">
                <div className="text-xs sm:text-[13px] text-[#544F47] tabular-nums">
                  Pending Dual-Approval Refunds ({metrics?.pendingRefundsCount ?? 0})
                </div>
                <Link
                  href="/admin/refunds"
                  className="shrink-0 inline-flex items-center justify-center rounded-[10px] border border-[#E6E0D4] bg-[#FAF6EF] hover:bg-[#F0ECE3] px-3 py-1.5 text-xs font-semibold text-[#14110F] transition-colors"
                >
                  Dual-Approval Refunds
                </Link>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F2EDE4]">
                <div className="text-xs sm:text-[13px] text-[#544F47] tabular-nums">
                  Open Contract Disputes ({metrics?.projectsDisputed ?? 0})
                </div>
                <Link
                  href="/admin/disputes"
                  className="shrink-0 inline-flex items-center justify-center rounded-[10px] border border-[#E6E0D4] bg-[#FAF6EF] hover:bg-[#F0ECE3] px-3 py-1.5 text-xs font-semibold text-[#544F47] hover:text-[#14110F] transition-colors"
                >
                  Inspect Disputes
                </Link>
              </div>

              {canReadPayouts && (
                <>
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F2EDE4]">
                    <div className="text-xs sm:text-[13px] text-[#544F47] tabular-nums">
                      Creator Payouts Awaiting Approval ({monetizationHealth.pendingPayoutCount})
                    </div>
                    <Link
                      href="/admin/payouts?tab=queue"
                      className="shrink-0 inline-flex items-center justify-center rounded-[10px] border border-[#E6E0D4] bg-[#FAF6EF] hover:bg-[#F0ECE3] px-3 py-1.5 text-xs font-semibold text-[#14110F] transition-colors"
                    >
                      Review Payouts
                    </Link>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F2EDE4]">
                    <div className="text-xs sm:text-[13px] text-[#544F47] tabular-nums">
                      Bank/UPI KYC Verifications ({monetizationHealth.pendingKycCount})
                    </div>
                    <Link
                      href="/admin/payouts?tab=accounts"
                      className="shrink-0 inline-flex items-center justify-center rounded-[10px] border border-[#E6E0D4] bg-[#FAF6EF] hover:bg-[#F0ECE3] px-3 py-1.5 text-xs font-semibold text-[#14110F] transition-colors"
                    >
                      Verify KYC
                    </Link>
                  </div>
                </>
              )}
            </div>
          </AdminCard>

          {/* Card 3: Security Architecture */}
          <AdminCard className="p-5 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9E7823]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#9E7823]" />
                <span>Security Architecture</span>
              </div>
              <p className="mt-1.5 text-xs text-[#6E6A63] leading-relaxed">
                Cryptographic audit logs and strict segregation of duties.
              </p>
            </div>

            <div className="rounded-[12px] bg-[#14110F] px-4 py-3.5 font-mono-code text-xs space-y-1.5 shadow-inner">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#C7BFA9]">JWKS Asymmetric Auth:</span>
                <span className="font-semibold text-[#FFD64A]">Active</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#C7BFA9]">Anti-Self-Approval:</span>
                <span className="font-semibold text-[#41C98A]">Enforced</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#C7BFA9]">Razorpay Webhook HMAC:</span>
                <span className="font-semibold text-[#41C98A]">
                  {gatewayModeSetting ? `Enforced (${gatewayModeSetting})` : 'Enforced'}
                </span>
              </div>
            </div>
          </AdminCard>
        </div>
      </div>
    </PermissionGate>
  );
}
