import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../lib/api-client';
import {
  computeProjectStageProgress,
  fetchProjectDetailWorkspace,
  formatInrMinor,
  type AdminProjectDetailData,
} from '../../lib/admin-assignments-service';
import AdminAssignmentsPage from '../../app/admin/assignments/page';

const mockUseAuth = vi.fn();
vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockPush = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/admin/assignments',
}));

describe('Admin Assignments & Project Detail Governance', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      accessToken: 'admin-jwt-token',
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000001',
        email: 'ops@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['PLATFORM_ADMIN'],
        adminPermissions: [
          'projects.read',
          'projects.moderate',
          'payments.read',
          'users.read',
          'audit.read',
        ],
      },
    });
  });

  it('renders /admin/assignments with expanded status filters and PermissionGate protection', () => {
    const html = renderToStaticMarkup(<AdminAssignmentsPage />);
    expect(html).toContain('Assignments &amp; Projects Governance');
    expect(html).toContain('SUBMITTED');
    expect(html).toContain('IN_PROGRESS');
    expect(html).toContain('COMPLETED');
    expect(html).toContain('CANCELLED');

    mockUseAuth.mockReturnValue({
      accessToken: 'limited-jwt',
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000099',
        email: 'support@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['SUPPORT'],
        adminPermissions: ['support.manage'],
      },
    });

    const lockedHtml = renderToStaticMarkup(<AdminAssignmentsPage />);
    expect(lockedHtml).not.toContain('All Project Statuses');
    expect(lockedHtml).toContain('Restricted action: Requires projects.read');
  });

  it('computes accurate 6-stage lifecycle progress including dispute/cancelled warnings', () => {
    const baseDetail: AdminProjectDetailData = {
      id: 'proj-1',
      title: 'Festive Reel Campaign',
      description: '3 reels for festive launch',
      status: 'IN_PROGRESS',
      totalAmountMinor: '1500000',
      currency: 'INR',
      client: { id: 'client-1', email: 'brand@example.com' },
      talent: { id: 'talent-1', email: 'creator@example.com' },
      assignment: null,
      applications: [],
      applicationsAvailable: true,
      applicationSummary: {
        totalApplicants: 0,
        shortlistedCount: 0,
        rejectedCount: 0,
        selectedCount: 1,
      },
      invites: [],
      deliverables: [
        {
          id: 'del-1',
          title: 'Reel Draft 1',
          amountMinor: '1500000',
          status: 'PENDING',
          submissionsCount: 0,
          latestSubmission: null,
        },
      ],
      disputes: [],
      cancellations: [],
      payments: [],
      refunds: [],
      financialSummary: {
        contractValueMinor: '1500000',
        escrowedMinor: '0',
        releasedMinor: '0',
        refundedMinor: '0',
        platformFeeMinor: null,
      },
      auditLogs: [],
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-02T10:00:00.000Z',
    };

    const inProgress = computeProjectStageProgress(baseDetail);
    expect(inProgress.hasWarning).toBe(false);
    expect(inProgress.steps[3]?.state).toBe('active');
    expect(inProgress.steps[2]?.state).toBe('completed');

    const completed = computeProjectStageProgress({
      ...baseDetail,
      status: 'COMPLETED',
    });
    expect(completed.steps[5]?.state).toBe('completed');

    const disputed = computeProjectStageProgress({
      ...baseDetail,
      status: 'DISPUTED',
      disputes: [{ id: 'disp-1', status: 'OPEN' }],
    });
    expect(disputed.hasWarning).toBe(true);
    expect(disputed.warningLabel).toBe('Dispute Raised');
    expect(disputed.steps.some((s) => s.state === 'warning')).toBe(true);
  });

  it('merges /admin/projects/:id with payments, refunds, audit logs, and direct-hire defaults cleanly', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/api/v1/admin/projects/proj-123') {
        return {
          id: 'proj-123',
          title: 'Smartphone Review Campaign',
          description: 'Produce YouTube dedicated review',
          status: 'IN_PROGRESS',
          totalAmountMinor: '2000000',
          currency: 'INR',
          client: { id: 'c1', email: 'brand@acme.in' },
          talent: { id: 't1', email: 'tech@creator.in' },
          deliverables: [
            {
              id: 'd1',
              title: 'Full Video Cut',
              amountMinor: '2000000',
              status: 'APPROVED',
              submissionsCount: 1,
              latestSubmission: { id: 's1', submissionNotes: 'Final 4K render' },
            },
          ],
          disputes: [],
          cancellations: [],
          payments: [
            {
              id: 'pi-1',
              amountMinor: '2000000',
              status: 'SUCCEEDED',
              provider: 'RAZORPAY',
              providerOrderId: 'order_123',
              refundsCount: 0,
            },
          ],
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-22T00:00:00.000Z',
        };
      }
      if (path === '/api/v1/admin/payments') {
        return {
          items: [
            {
              id: 'pi-1',
              projectId: 'proj-123',
              deliverableId: null,
              clientId: 'c1',
              clientEmail: 'brand@acme.in',
              amountMinor: '2000000',
              currency: 'INR',
              platformFeeMinor: '200000',
              status: 'SUCCEEDED',
              provider: 'RAZORPAY',
              providerOrderId: 'order_123',
              providerPaymentId: 'pay_999',
              refundsCount: 0,
              createdAt: '2026-12-20T00:00:00.000Z',
              updatedAt: '2026-12-20T00:00:00.000Z',
            },
          ],
          total: 1,
          page: 1,
          limit: 100,
          totalPages: 1,
          totalVolumeMinor: '2000000',
        };
      }
      if (path === '/api/v1/admin/refunds') {
        return { items: [], total: 0, page: 1, limit: 100, totalPages: 1 };
      }
      if (path === '/api/v1/admin/audit-logs') {
        return {
          items: [
            {
              id: 'aud-1',
              userId: 'admin-1',
              actorEmail: 'ops@creatorconnect.test',
              action: 'PROJECT_MODERATED',
              entity: 'Project',
              entityId: 'proj-123',
              metadata: { reason: 'Routine review passed' },
              createdAt: '2026-12-22T12:00:00.000Z',
            },
          ],
          nextCursor: null,
          hasMore: false,
        };
      }
      if (path === '/api/v1/admin/users/c1') {
        return {
          user: {
            id: 'c1',
            email: 'brand@acme.in',
            displayName: 'Acme India',
            cityState: 'Bengaluru',
            isVerified: true,
          },
          profile: { companyName: 'Acme Tech Pvt Ltd', industry: 'Consumer Electronics' },
        };
      }
      if (path === '/api/v1/admin/users/t1') {
        return {
          user: {
            id: 't1',
            email: 'tech@creator.in',
            displayName: 'Arjun Tech',
            handle: '@arjuntech',
            cityState: 'Noida',
            isVerified: true,
          },
          profile: null,
        };
      }
      return null;
    });

    const data = await fetchProjectDetailWorkspace('proj-123', {
      canReadPayments: true,
      canReadUsers: true,
      canReadAudit: true,
    });

    expect(getSpy).toHaveBeenCalledWith('/api/v1/admin/projects/proj-123');
    expect(data.client.companyName).toBe('Acme Tech Pvt Ltd');
    expect(data.talent?.handle).toBe('@arjuntech');
    expect(data.financialSummary.escrowedMinor).toBe('2000000');
    expect(data.financialSummary.releasedMinor).toBe('2000000');
    expect(data.financialSummary.platformFeeMinor).toBe('200000');
    expect(data.auditLogs).toHaveLength(1);
    expect(data.applicationsAvailable).toBe(false);
    expect(formatInrMinor(data.totalAmountMinor)).toBe('₹20,000');
  });
});
