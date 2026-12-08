import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminUsersPage from '../../app/admin/users/page';
import { AdminUserDetailTabs } from './users/AdminUserDetailTabs';
import {
  buildUsersCsvContent,
  formatInrMinor,
  formatRoleLabel,
  getAccountStatusBadge,
  getMembershipBadge,
  validateBanConfirmation,
} from './users/user-ui-helpers';

const mockUseAuth = vi.fn();
vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/admin/users',
}));

describe('User Management Console (ADM-05..ADM-16) UI & Helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000001',
        email: 'super@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['SUPER_ADMIN'],
        adminPermissions: ['*'],
      },
    });
  });

  it('maps roles, statuses, memberships, INR amounts, and validates permanent ban confirmations', () => {
    expect(formatRoleLabel('PROFESSIONAL')).toBe('Production Pro');
    expect(formatRoleLabel('BRAND')).toBe('Brand');
    expect(getAccountStatusBadge({ status: 'SUSPENDED', isBanned: true })).toEqual({
      label: 'Banned',
      variant: 'danger',
    });
    expect(getMembershipBadge('BRAND_PREMIUM')).toEqual({
      label: 'Brand Premium',
      variant: 'purple',
    });
    expect(formatInrMinor(299700)).toBe('₹2,997');

    expect(validateBanConfirmation('Too short', 'BAN Priya Sharma', 'Priya Sharma')).toContain(
      'at least 20 characters',
    );
    expect(
      validateBanConfirmation(
        'Severe verified Terms of Service violation.',
        'BAN Wrong',
        'Priya Sharma',
      ),
    ).toContain('BAN Priya Sharma');
    expect(
      validateBanConfirmation(
        'Severe verified Terms of Service violation.',
        'BAN Priya Sharma',
        'Priya Sharma',
      ),
    ).toBeNull();
  });

  it('builds safe CSV output escaping spreadsheet formula triggers', () => {
    const csv = buildUsersCsvContent([
      {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000010',
        email: 'priya@test.in',
        maskedEmail: 'priya****@test.in',
        maskedPhone: '+91 ••••• •4819',
        firstName: '=Priya',
        lastName: 'Sharma',
        displayName: '=Priya Sharma',
        handle: '@priya_creates',
        cityState: 'Mumbai, MH',
        status: 'ACTIVE',
        effectiveStatus: 'ACTIVE',
        roles: ['CREATOR'],
        isVerified: true,
        verificationStatus: 'VERIFIED',
        membershipPlan: 'PREMIUM',
        profileCompleteness: 100,
        totalProjects: 4,
        reportsCount: 0,
        hasActiveHold: false,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
    ]);

    expect(csv).toContain('User ID');
    expect(csv).toContain('"\'=Priya Sharma"');
    expect(csv).toContain('priya****@test.in');
  });

  it('renders ADM-05 Users Directory with semantic filters, action controls, and zero hardcoded mock users', () => {
    const html = renderToStaticMarkup(<AdminUsersPage />);
    expect(html).toContain('Users (ADM-05)');
    expect(html).toContain('Export CSV');
    expect(html).toContain('Add User');
    expect(html).toContain('Has Reports (0)');
    expect(html).toContain('Production Pro');
    expect(html).toContain('Brand Premium');
    expect(html).not.toContain('vikram.cinematographer');
  });

  it('renders all 9 accessible ADM-06..ADM-14 tabs and Profile metadata cleanly', () => {
    const noopAsync = async () => {};
    const html = renderToStaticMarkup(
      <AdminUserDetailTabs
        userId="018f3a5e-2b1c-7f4d-9a8b-000000000010"
        activeTab="profile"
        onSelectTab={() => {}}
        tabLoading={false}
        tabError={null}
        onRetryTab={() => {}}
        profileTab={{
          fullName: 'Test Creator',
          handle: '@test_creator',
          email: 'creator@example.com',
          emailVerified: true,
          phone: '+91 98201 44819',
          phoneVerified: true,
          location: 'Mumbai, IN',
          languages: ['English', 'Hindi'],
          primaryCategory: 'Lifestyle Influencer',
          subcategories: ['Fashion'],
          commercialPricing: '₹15,000 starting rate',
          profileCompleteness: 100,
          registeredAt: '2026-01-01T00:00:00.000Z',
          authMethod: 'Supabase Auth',
          bio: 'Crafting visual stories.',
          skills: ['Reels', 'Photography'],
          adminTags: [
            {
              tag: 'VIP Creator',
              color: 'amber',
              addedById: null,
              addedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
          adminNotes: [
            {
              id: '018f3a5e-2b1c-7f4d-9a8b-000000000099',
              authorId: null,
              authorName: 'Super Admin',
              authorRole: 'SUPER_ADMIN',
              note: 'Verified identity profile.',
              createdAt: '2026-01-02T00:00:00.000Z',
            },
          ],
        }}
        rolesTab={null}
        socialTab={null}
        portfolioTab={null}
        assignmentsTab={null}
        reviewsTab={null}
        paymentsTab={null}
        activityTab={null}
        reportsTab={null}
        onOpenAddTag={() => {}}
        onAppendNote={noopAsync}
        onAddRole={noopAsync}
        onRemoveRole={noopAsync}
        onTogglePortfolioVisibility={noopAsync}
        onToggleReviewVisibility={noopAsync}
      />,
    );

    expect(html).toContain('role="tablist"');
    expect(html).toContain('Profile (ADM-06)');
    expect(html).toContain('Roles (ADM-07)');
    expect(html).toContain('Social Accounts (ADM-08)');
    expect(html).toContain('Portfolio (ADM-09)');
    expect(html).toContain('Assignments (ADM-10)');
    expect(html).toContain('Reviews (ADM-11)');
    expect(html).toContain('Subscriptions &amp; Payments (ADM-12)');
    expect(html).toContain('Activity Log (ADM-13)');
    expect(html).toContain('Reports &amp; Flags (ADM-14)');
    expect(html).toContain('VIP Creator');
    expect(html).toContain('Verified identity profile.');
  });
});
