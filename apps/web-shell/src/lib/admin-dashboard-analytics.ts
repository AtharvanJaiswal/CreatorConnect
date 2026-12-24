import type {
  AdminPaymentListItem,
  AdminProjectListItem,
  AdminReportListItem,
  AdminUserListItem,
  DashboardOverviewResponse,
} from '@creatorconnect/contracts';

export type DashboardPeriod = '7d' | '30d' | '90d';

export interface GmvRevenueBucket {
  key: string;
  label: string;
  fullDateLabel: string;
  gmvMinor: number;
  feeMinor: number;
  gmvInr: number;
  feeInr: number;
  feeRatePercent: number;
  transactionCount: number;
}

export interface UserGrowthBucket {
  key: string;
  label: string;
  fullDateLabel: string;
  totalUsers: number;
  activeUsers: number;
  newUsers: number;
  activeRatioPercent: number;
}

export interface SparklinePoint {
  key: string;
  label: string;
  value: number;
}

export interface RoleSplitBreakdown {
  totalUsers: number;
  creators: number;
  brands: number;
  admins: number;
  other: number;
  verifiedCount: number | null;
  verifiedPercent: number | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getPeriodDays(period: DashboardPeriod): number {
  switch (period) {
    case '7d':
      return 7;
    case '30d':
      return 30;
    case '90d':
      return 90;
  }
}

export function getPeriodDateRange(
  period: DashboardPeriod,
  now: Date = new Date(),
): { startDate: string; endDate: string; startMs: number; endMs: number } {
  const days = getPeriodDays(period);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const start = new Date(end.getTime() - (days - 1) * MS_PER_DAY);
  start.setHours(0, 0, 0, 0);
  return {
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    startMs: start.getTime(),
    endMs: end.getTime(),
  };
}

function toLocalDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDate(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

interface DayBucketTemplate {
  key: string;
  startMs: number;
  endMs: number;
  label: string;
  fullDateLabel: string;
}

function buildWindowBuckets(period: DashboardPeriod, now: Date = new Date()): DayBucketTemplate[] {
  const totalDays = getPeriodDays(period);
  const stepDays = period === '90d' ? 3 : 1;
  const anchorEnd = new Date(now);
  anchorEnd.setHours(23, 59, 59, 999);

  const windowStart = new Date(anchorEnd.getTime() - (totalDays - 1) * MS_PER_DAY);
  windowStart.setHours(0, 0, 0, 0);

  const buckets: DayBucketTemplate[] = [];
  const bucketCount = Math.ceil(totalDays / stepDays);

  for (let i = 0; i < bucketCount; i++) {
    const start = new Date(windowStart.getTime() + i * stepDays * MS_PER_DAY);
    start.setHours(0, 0, 0, 0);
    const rawEndMs = start.getTime() + stepDays * MS_PER_DAY - 1;
    const end = new Date(Math.min(rawEndMs, anchorEnd.getTime()));
    const label = formatShortDate(start);
    const fullDateLabel =
      stepDays === 1
        ? start.toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          })
        : `${formatShortDate(start)} – ${formatShortDate(end)}`;

    buckets.push({
      key: toLocalDayKey(start),
      startMs: start.getTime(),
      endMs: end.getTime(),
      label,
      fullDateLabel,
    });
  }

  return buckets;
}

function findBucketIndex(buckets: DayBucketTemplate[], isoDate: string): number {
  const ms = Date.parse(isoDate);
  if (!Number.isFinite(ms)) return -1;
  for (let i = 0; i < buckets.length; i++) {
    const b = buckets[i];
    if (b && ms >= b.startMs && ms <= b.endMs) {
      return i;
    }
  }
  return -1;
}

export function buildGmvRevenueSeries(
  payments: AdminPaymentListItem[],
  period: DashboardPeriod,
  now: Date = new Date(),
): GmvRevenueBucket[] {
  const templates = buildWindowBuckets(period, now);
  const buckets: GmvRevenueBucket[] = templates.map((t) => ({
    key: t.key,
    label: t.label,
    fullDateLabel: t.fullDateLabel,
    gmvMinor: 0,
    feeMinor: 0,
    gmvInr: 0,
    feeInr: 0,
    feeRatePercent: 0,
    transactionCount: 0,
  }));

  for (const payment of payments) {
    if (payment.status.toUpperCase() !== 'SUCCEEDED') continue;
    const idx = findBucketIndex(templates, payment.createdAt);
    const target = idx !== -1 ? buckets[idx] : undefined;
    if (!target) continue;

    const amountMinor = Number(payment.amountMinor);
    const feeMinor = Number(payment.platformFeeMinor);
    if (Number.isFinite(amountMinor)) {
      target.gmvMinor += amountMinor;
    }
    if (Number.isFinite(feeMinor)) {
      target.feeMinor += feeMinor;
    }
    target.transactionCount += 1;
  }

  for (const bucket of buckets) {
    bucket.gmvInr = Math.round(bucket.gmvMinor / 100);
    bucket.feeInr = Math.round(bucket.feeMinor / 100);
    bucket.feeRatePercent =
      bucket.gmvMinor > 0 ? Number(((bucket.feeMinor / bucket.gmvMinor) * 100).toFixed(1)) : 0;
  }

  return buckets;
}

export function buildUserGrowthSeries(
  users: AdminUserListItem[],
  overviewTotalUsers: number,
  overviewActiveUsers: number,
  period: DashboardPeriod,
  now: Date = new Date(),
): UserGrowthBucket[] {
  const templates = buildWindowBuckets(period, now);
  const newPerBucket = new Array<number>(templates.length).fill(0);
  const newActivePerBucket = new Array<number>(templates.length).fill(0);

  for (const user of users) {
    const idx = findBucketIndex(templates, user.createdAt);
    if (idx === -1) continue;
    newPerBucket[idx] = (newPerBucket[idx] ?? 0) + 1;
    const isActive = (user.effectiveStatus ?? user.status).toUpperCase() === 'ACTIVE';
    if (isActive) {
      newActivePerBucket[idx] = (newActivePerBucket[idx] ?? 0) + 1;
    }
  }

  // Reconstruct cumulative historical totals walking backward from exact DB counts.
  const cumulativeTotal = new Array<number>(templates.length).fill(0);
  const cumulativeActive = new Array<number>(templates.length).fill(0);

  let runningTotal = Math.max(0, overviewTotalUsers);
  let runningActive = Math.max(0, overviewActiveUsers);

  for (let i = templates.length - 1; i >= 0; i--) {
    cumulativeTotal[i] = runningTotal;
    cumulativeActive[i] = Math.min(runningTotal, runningActive);
    runningTotal = Math.max(0, runningTotal - (newPerBucket[i] ?? 0));
    runningActive = Math.max(0, runningActive - (newActivePerBucket[i] ?? 0));
  }

  return templates.map((t, i) => {
    const total = cumulativeTotal[i] ?? 0;
    const active = cumulativeActive[i] ?? 0;
    const added = newPerBucket[i] ?? 0;
    return {
      key: t.key,
      label: t.label,
      fullDateLabel: t.fullDateLabel,
      totalUsers: total,
      activeUsers: active,
      newUsers: added,
      activeRatioPercent: total > 0 ? Number(((active / total) * 100).toFixed(1)) : 0,
    };
  });
}

export function buildProjectCreationSparkline(
  projects: AdminProjectListItem[],
  period: DashboardPeriod,
  now: Date = new Date(),
): SparklinePoint[] {
  const templates = buildWindowBuckets(period, now);
  const counts = new Array<number>(templates.length).fill(0);
  for (const project of projects) {
    const idx = findBucketIndex(templates, project.createdAt);
    if (idx !== -1) counts[idx] = (counts[idx] ?? 0) + 1;
  }
  return templates.map((t, i) => ({
    key: t.key,
    label: t.label,
    value: counts[i] ?? 0,
  }));
}

export function buildTrustSafetySparkline(
  reports: AdminReportListItem[],
  period: DashboardPeriod,
  now: Date = new Date(),
): SparklinePoint[] {
  const templates = buildWindowBuckets(period, now);
  const counts = new Array<number>(templates.length).fill(0);
  for (const report of reports) {
    const idx = findBucketIndex(templates, report.createdAt);
    if (idx !== -1) counts[idx] = (counts[idx] ?? 0) + 1;
  }
  return templates.map((t, i) => ({
    key: t.key,
    label: t.label,
    value: counts[i] ?? 0,
  }));
}

export function buildRoleSplitBreakdown(params: {
  overview: DashboardOverviewResponse['metrics'];
  adminCount: number | null;
  verifiedCount: number | null;
}): RoleSplitBreakdown {
  const { overview, adminCount, verifiedCount } = params;
  const totalUsers = Math.max(0, overview.totalUsers);
  const creators = Math.max(0, overview.activeCreators);
  const brands = Math.max(0, overview.activeClients);
  const admins = Math.max(0, adminCount ?? 0);
  const accountAssigned = creators + brands + admins;
  const other = Math.max(0, totalUsers - accountAssigned);
  const verifiedPercent =
    verifiedCount !== null && totalUsers > 0
      ? Math.min(100, Math.round((verifiedCount / totalUsers) * 100))
      : null;

  return {
    totalUsers,
    creators,
    brands,
    admins,
    other,
    verifiedCount,
    verifiedPercent,
  };
}

export function formatCompactInrFromMinor(minorStr: string): string {
  const minor = Number(minorStr);
  if (!Number.isFinite(minor)) return '₹0';
  const rupees = minor / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rupees);
}

export function formatShortInr(rupees: number): string {
  if (!Number.isFinite(rupees) || rupees <= 0) return '₹0';
  if (rupees >= 10000000) return `₹${(rupees / 10000000).toFixed(1)}Cr`;
  if (rupees >= 100000) return `₹${(rupees / 100000).toFixed(1)}L`;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(rupees);
}
