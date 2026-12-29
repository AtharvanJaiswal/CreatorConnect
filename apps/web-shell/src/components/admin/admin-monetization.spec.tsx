import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiError } from '../../lib/api-client';
import {
  adminMonetizationService,
  formatBpsAsPercent,
  formatInrFromPaise,
  formatMaskedPayoutDestination,
} from '../../lib/admin-monetization-service';
import { NAV_SECTIONS } from './AdminSidebar';
import AdminReferralsPage from '../../app/admin/referrals/page';
import AdminSubscriptionsPage from '../../app/admin/subscriptions/page';
import AdminPayoutsPage from '../../app/admin/payouts/page';

const mockUseAuth = vi.fn();
vi.mock('../../providers/auth-provider', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/admin/subscriptions',
  useSearchParams: () => new URLSearchParams(),
}));

describe('Admin Monetization, Subscriptions & Payouts Delta', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockUseAuth.mockReturnValue({
      accessToken: 'admin-jwt-token',
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000001',
        email: 'finance@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['FINANCE_ADMIN'],
        adminPermissions: [
          'subscriptions.read',
          'subscriptions.manage',
          'entitlements.manage',
          'coupons.manage',
          'payouts.read',
          'payouts.verify',
          'payouts.approve',
          'referrals.read',
        ],
      },
    });
  });

  it('updates Finance & Ledger sidebar links cleanly with distinct Subscriptions and Referrals routes', () => {
    const finance = NAV_SECTIONS.find((s) => s.title === 'Finance & Ledger');
    expect(finance).toBeDefined();
    const names = finance?.items.map((i) => i.name) ?? [];
    expect(names).toEqual([
      'Payments & Escrows',
      'Creator Payouts',
      'Dual-Approval Refunds',
      'Ledger Reconciliation',
      'Subscriptions & Access',
      'Referrals',
    ]);

    const payoutsItem = finance?.items.find((i) => i.href === '/admin/payouts');
    expect(payoutsItem?.permissions).toEqual(['payouts.read', 'payouts.verify', 'payouts.approve']);

    const subsItem = finance?.items.find((i) => i.href === '/admin/subscriptions');
    expect(subsItem?.permissions).toEqual([
      'subscriptions.read',
      'subscriptions.manage',
      'entitlements.manage',
      'coupons.manage',
    ]);

    const refItem = finance?.items.find((i) => i.href === '/admin/referrals');
    expect(refItem?.permissions).toEqual(['referrals.read', 'referrals.manage']);
  });

  it('formats paise, bps, and strictly masked payout destinations without exposing raw secrets', () => {
    expect(formatInrFromPaise(2000000)).toBe('₹20,000');
    expect(formatInrFromPaise(49950)).toBe('₹499.50');
    expect(formatBpsAsPercent(1000)).toBe('10%');
    expect(formatBpsAsPercent(1800)).toBe('18%');

    expect(
      formatMaskedPayoutDestination({
        accountType: 'BANK_ACCOUNT',
        maskedAccountNumber: 'XXXX1234',
        ifscCode: 'HDFC0001234',
        bankName: 'HDFC Bank',
        maskedVpa: null,
      }),
    ).toBe('XXXX1234 (HDFC Bank · HDFC0001234)');

    expect(
      formatMaskedPayoutDestination({
        accountType: 'UPI',
        maskedAccountNumber: null,
        ifscCode: null,
        bankName: null,
        maskedVpa: 'pr***@okhdfcbank',
      }),
    ).toBe('pr***@okhdfcbank');
  });

  it('calls exact Fastify monetization, entitlement, coupon, and dual-approval payout endpoints', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue([]);
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({});
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue([]);

    await adminMonetizationService.listPlans();
    expect(getSpy).toHaveBeenCalledWith('/api/v1/admin/subscriptions/plans');

    await adminMonetizationService.listCoupons();
    expect(getSpy).toHaveBeenCalledWith('/api/v1/admin/coupons');

    await adminMonetizationService.updateFreeDefaults({
      items: [{ featureKey: 'max_active_applications', value: '5', targetRole: 'CREATOR' }],
      reason: 'Free limit adjustment',
    });
    expect(putSpy).toHaveBeenCalledWith('/api/v1/admin/entitlements/free-defaults', {
      items: [{ featureKey: 'max_active_applications', value: '5', targetRole: 'CREATOR' }],
      reason: 'Free limit adjustment',
    });

    await adminMonetizationService.approvePayoutStage1('payout-1');
    expect(postSpy).toHaveBeenCalledWith('/api/v1/admin/payouts/payout-1/approve-stage-1');

    await adminMonetizationService.approvePayoutStage2('payout-1');
    expect(postSpy).toHaveBeenCalledWith('/api/v1/admin/payouts/payout-1/approve-stage-2');

    await adminMonetizationService.verifyPayoutAccount('acct-1', {
      decision: 'REJECTED',
      rejectionReason: 'PAN mismatch',
    });
    expect(postSpy).toHaveBeenCalledWith('/api/v1/admin/payouts/accounts/acct-1/verify', {
      decision: 'REJECTED',
      rejectionReason: 'PAN mismatch',
    });
  });

  it('handles 404 webhook feed probe gracefully without inventing fake webhook events', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
      new ApiError('Not Found', 404, '/api/v1/admin/subscriptions/webhooks', 'GET'),
    );
    const res = await adminMonetizationService.listWebhookEvents();
    expect(res).toEqual({ supported: false, items: [] });
  });

  it('renders permission-gated Subscriptions, Payouts, and Referrals pages and locks unauthorized staff', () => {
    const subsHtml = renderToStaticMarkup(<AdminSubscriptionsPage />);
    expect(subsHtml).toContain('Subscriptions &amp; Access');

    const payoutsHtml = renderToStaticMarkup(<AdminPayoutsPage />);
    expect(payoutsHtml).toContain('Creator Payouts');

    const referralsHtml = renderToStaticMarkup(<AdminReferralsPage />);
    expect(referralsHtml).toContain('Referrals, Rewards &amp; Anti-Fraud');

    mockUseAuth.mockReturnValue({
      accessToken: 'staff-jwt',
      user: {
        id: '018f3a5e-2b1c-7f4d-9a8b-000000000099',
        email: 'moderator@creatorconnect.test',
        roles: ['ADMIN'],
        adminRoles: ['MODERATOR'],
        adminPermissions: ['reports.review'],
      },
    });

    const lockedSubs = renderToStaticMarkup(<AdminSubscriptionsPage />);
    expect(lockedSubs).not.toContain('Plans &amp; Pricing');
    const lockedPayouts = renderToStaticMarkup(<AdminPayoutsPage />);
    expect(lockedPayouts).not.toContain('Payout Queue');
  });
});
