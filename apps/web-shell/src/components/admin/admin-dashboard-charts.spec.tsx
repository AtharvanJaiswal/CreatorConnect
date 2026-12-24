import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  buildGmvRevenueSeries,
  buildProjectCreationSparkline,
  buildRoleSplitBreakdown,
  buildTrustSafetySparkline,
  buildUserGrowthSeries,
} from '../../lib/admin-dashboard-analytics';
import { GmvRevenueChart, UserGrowthChart, UserRoleDonutChart } from './dashboard/DashboardCharts';
import AdminDashboardPage from '../../app/admin/dashboard/page';
import type {
  AdminPaymentListItem,
  AdminProjectListItem,
  AdminReportListItem,
  AdminUserListItem,
} from '@creatorconnect/contracts';

const mockUseAuth = vi.fn();
vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('Admin Executive Operations Dashboard — Real-Data Analytics & Charts', () => {
  const fixedNow = new Date('2026-12-24T12:00:00.000Z');

  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000001',
        email: 'ops@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['SUPER_ADMIN'],
        adminPermissions: ['*'],
      },
    });
  });

  it('buckets only SUCCEEDED payments into GMV and fee revenue series', () => {
    const payments: AdminPaymentListItem[] = [
      {
        id: '0192a0e2-1234-7000-8000-000000000001',
        projectId: '0192a0e2-1234-7000-8000-000000000011',
        deliverableId: null,
        clientId: '0192a0e2-1234-7000-8000-000000000021',
        clientEmail: 'brand@test.com',
        amountMinor: '150000',
        currency: 'INR',
        platformFeeMinor: '15000',
        status: 'SUCCEEDED',
        provider: 'RAZORPAY',
        providerOrderId: null,
        providerPaymentId: null,
        refundsCount: 0,
        createdAt: '2026-12-24T08:00:00.000Z',
        updatedAt: '2026-12-24T08:00:00.000Z',
      },
      {
        id: '0192a0e2-1234-7000-8000-000000000002',
        projectId: '0192a0e2-1234-7000-8000-000000000012',
        deliverableId: null,
        clientId: '0192a0e2-1234-7000-8000-000000000022',
        clientEmail: 'brand2@test.com',
        amountMinor: '500000',
        currency: 'INR',
        platformFeeMinor: '50000',
        status: 'FAILED',
        provider: 'RAZORPAY',
        providerOrderId: null,
        providerPaymentId: null,
        refundsCount: 0,
        createdAt: '2026-12-24T09:00:00.000Z',
        updatedAt: '2026-12-24T09:00:00.000Z',
      },
    ];

    const series7d = buildGmvRevenueSeries(payments, '7d', fixedNow);
    expect(series7d).toHaveLength(7);
    const todayBucket = series7d[series7d.length - 1];
    expect(todayBucket).toBeDefined();
    if (!todayBucket) throw new Error('Expected todayBucket');
    expect(todayBucket.gmvMinor).toBe(150000);
    expect(todayBucket.gmvInr).toBe(1500);
    expect(todayBucket.feeInr).toBe(150);
    expect(todayBucket.feeRatePercent).toBe(10);
    expect(todayBucket.transactionCount).toBe(1);
  });

  it('reconstructs historical cumulative total and active user counts from real DB users', () => {
    const users: AdminUserListItem[] = [
      {
        id: '0192a0e2-1234-7000-8000-000000000101',
        email: 'u1@test.com',
        firstName: 'U',
        lastName: '1',
        status: 'ACTIVE',
        effectiveStatus: 'ACTIVE',
        roles: ['CREATOR'],
        isVerified: true,
        profileCompleteness: 100,
        totalProjects: 1,
        hasActiveHold: false,
        createdAt: '2026-12-24T06:00:00.000Z',
        updatedAt: '2026-12-24T06:00:00.000Z',
      },
      {
        id: '0192a0e2-1234-7000-8000-000000000102',
        email: 'u2@test.com',
        firstName: 'U',
        lastName: '2',
        status: 'SUSPENDED',
        effectiveStatus: 'SUSPENDED',
        roles: ['CREATOR'],
        isVerified: false,
        profileCompleteness: 60,
        totalProjects: 0,
        hasActiveHold: false,
        createdAt: '2026-12-23T06:00:00.000Z',
        updatedAt: '2026-12-23T06:00:00.000Z',
      },
    ];

    const series = buildUserGrowthSeries(users, 19, 15, '7d', fixedNow);
    expect(series).toHaveLength(7);
    expect(series[6]?.totalUsers).toBe(19);
    expect(series[6]?.activeUsers).toBe(15);
    expect(series[5]?.totalUsers).toBe(18);
    expect(series[5]?.activeUsers).toBe(14);
    // Dec 23 signup was SUSPENDED, so activeUsers stayed 14 before Dec 23 while totalUsers dropped to 17.
    expect(series[4]?.totalUsers).toBe(17);
    expect(series[4]?.activeUsers).toBe(14);
  });

  it('builds project, trust/safety sparklines and role donut split cleanly', () => {
    const projects: AdminProjectListItem[] = [
      {
        id: '0192a0e2-1234-7000-8000-000000000201',
        title: 'Launch Film',
        status: 'COMPLETED',
        clientId: '0192a0e2-1234-7000-8000-000000000202',
        clientEmail: 'b@test.com',
        talentId: '0192a0e2-1234-7000-8000-000000000203',
        talentEmail: 'c@test.com',
        totalAmountMinor: '1800000',
        deliverablesCount: 2,
        hasDispute: false,
        createdAt: '2026-12-24T05:00:00.000Z',
        updatedAt: '2026-12-24T05:00:00.000Z',
      },
    ];
    const reports: AdminReportListItem[] = [
      {
        id: '0192a0e2-1234-7000-8000-000000000301',
        reporterId: '0192a0e2-1234-7000-8000-000000000302',
        reporterEmail: 'r@test.com',
        targetType: 'USER',
        targetId: '0192a0e2-1234-7000-8000-000000000303',
        category: 'SPAM',
        details: 'Spam message report',
        status: 'PENDING',
        createdAt: '2026-12-24T04:00:00.000Z',
        updatedAt: '2026-12-24T04:00:00.000Z',
      },
    ];

    const projSeries = buildProjectCreationSparkline(projects, '90d', fixedNow);
    const repSeries = buildTrustSafetySparkline(reports, '30d', fixedNow);
    expect(projSeries).toHaveLength(30);
    expect(projSeries[projSeries.length - 1]?.value).toBe(1);
    expect(repSeries).toHaveLength(30);
    expect(repSeries[repSeries.length - 1]?.value).toBe(1);

    const split = buildRoleSplitBreakdown({
      overview: {
        totalUsers: 19,
        activeUsers: 15,
        newRegistrations: 9,
        registrationGrowthPercent: 83.33,
        suspendedAccounts: 1,
        activeCreators: 14,
        activeClients: 4,
        projectsCreated: 1,
        projectsInProgress: 0,
        projectsCompleted: 1,
        projectsDisputed: 0,
        projectCompletionRate: 100,
        totalTransactions: 1,
        successfulPayments: 1,
        failedPayments: 0,
        paymentSuccessRate: 100,
        totalTransactionVolumeMinor: '1800000',
        platformRevenueMinor: '180000',
        pendingRefundsCount: 0,
        pendingRefundsVolumeMinor: '0',
        openSupportTickets: 1,
        pendingModerationReports: 0,
        averageSupportResponseMinutes: 12,
      },
      adminCount: 1,
      verifiedCount: 16,
    });

    expect(split).toEqual({
      totalUsers: 19,
      creators: 14,
      brands: 4,
      admins: 1,
      other: 0,
      verifiedCount: 16,
      verifiedPercent: 84,
    });
  });

  it('renders executive dashboard sections, SVG charts, and permission gates', () => {
    const html = renderToStaticMarkup(<AdminDashboardPage />);
    expect(html).toContain('Executive');
    expect(html).toContain('Operations');
    expect(html).toContain('GMV Liquidity &amp; Platform Fee Revenue');
    expect(html).toContain('User Growth &amp; Active Ratio');
    expect(html).toContain('User Role &amp; Verification Split');
    expect(html).toContain('High-Priority Operational Actions');
    expect(html).toContain('Security Architecture');
    expect(html).toContain('JWKS Asymmetric Auth:');
    expect(html).toContain('Anti-Self-Approval:');

    const gmvRestricted = renderToStaticMarkup(
      <GmvRevenueChart buckets={[]} loading={false} permitted={false} />,
    );
    expect(gmvRestricted).toContain('payments.read');

    const userRestricted = renderToStaticMarkup(
      <UserGrowthChart buckets={[]} loading={false} permitted={false} />,
    );
    expect(userRestricted).toContain('users.read');

    const donutHtml = renderToStaticMarkup(
      <UserRoleDonutChart
        split={{
          totalUsers: 19,
          creators: 14,
          brands: 4,
          admins: 1,
          other: 0,
          verifiedCount: 16,
          verifiedPercent: 84,
        }}
        loading={false}
      />,
    );
    expect(donutHtml).toContain('19');
    expect(donutHtml).toContain('84%');

    mockUseAuth.mockReturnValue({
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000002',
        email: 'viewer@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['SUPPORT_ADMIN'],
        adminPermissions: ['support.manage'],
      },
    });
    const gatedHtml = renderToStaticMarkup(<AdminDashboardPage />);
    expect(gatedHtml).toContain('analytics.read');
  });
});
