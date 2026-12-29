'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CalendarClock, Gift, RefreshCw, ShieldCheck } from 'lucide-react';
import { AdminCard } from '../../../components/admin/ui/AdminCard';
import { AdminBadge } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import {
  adminMonetizationService,
  type AdminReferralsOverviewResponse,
} from '../../../lib/admin-monetization-service';

export default function AdminReferralsPage() {
  const [overview, setOverview] = useState<AdminReferralsOverviewResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);

  const loadReferrals = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const res = await adminMonetizationService.getReferralsOverview();
      setOverview(res);
    } catch (err) {
      setOverview(null);
      setFetchError(parseAdminApiError(err, 'Failed to fetch referral program status.'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReferrals();
  }, [loadReferrals]);

  return (
    <PermissionGate
      permissions={['referrals.read', 'referrals.manage']}
      showLockedPlaceholder
      lockedRole="alert"
    >
      <div className="space-y-6 font-sans-body">
        {/* Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Gift className="w-6 h-6 text-[#C98A16]" />
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
                Referrals, Rewards &amp; Anti-Fraud
              </h1>
              <AdminBadge variant={overview?.enabled ? 'success' : 'warning'} size="sm">
                {overview?.enabled ? 'Active' : 'Disabled in Backend'}
              </AdminBadge>
            </div>
            <p className="text-xs sm:text-sm text-[#6F675E]">
              Invite attribution, reward eligibility checks, and anti-fraud abuse controls.
              Membership plans &amp; coupons now live in{' '}
              <Link
                href="/admin/subscriptions"
                className="font-bold text-[#14110F] underline hover:text-[#C98A16]"
              >
                Subscriptions &amp; Access
              </Link>
              .
            </p>
          </div>

          <AdminButton
            variant="outline"
            size="sm"
            onClick={() => void loadReferrals()}
            loading={isLoading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </AdminButton>
        </div>

        {fetchError && <AdminErrorBanner error={fetchError} onRetry={() => void loadReferrals()} />}

        <AdminCard padding="lg">
          <div className="max-w-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FBF1DC] text-[#C98A16] flex items-center justify-center">
              <CalendarClock className="w-6 h-6" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-[#14110F] mb-1">
                {overview?.enabled
                  ? 'Referral Program Telemetry'
                  : 'Referral Reward Engine Not Yet Activated'}
              </h2>
              <p className="text-sm text-[#6F675E] leading-relaxed">
                {overview?.message ||
                  'Referral rewards and affiliate attribution are separated cleanly from subscription plans and payout queues.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                  Program State
                </span>
                <p className="text-lg font-extrabold text-[#14110F] mt-0.5">
                  {isLoading ? 'Checking...' : overview?.enabled ? 'Enabled' : 'Inactive'}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5]">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                  Attributed Referrals
                </span>
                <p className="text-lg font-extrabold text-[#14110F] mt-0.5 tabular-nums">
                  {isLoading ? '—' : (overview?.totalReferrals ?? 0).toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF6EF] border border-[#E7E0D5] space-y-3 text-xs">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#C98A16] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#14110F] block mb-0.5">Domain Separation</strong>
                  <span className="text-[#6F675E] leading-relaxed">
                    Strict RBAC isolation (<code className="font-mono-code">referrals.read</code> /{' '}
                    <code className="font-mono-code">referrals.manage</code>) keeps referral reward
                    controls independent from Razorpay subscriptions and creator payout release.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#2E9E6B] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#14110F] block mb-0.5">Anti-Fraud Readiness</strong>
                  <span className="text-[#6F675E] leading-relaxed">
                    Zero simulated referrals or fabricated balances are displayed until referral
                    reward tables and fraud-velocity checks are enabled on the backend.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </AdminCard>
      </div>
    </PermissionGate>
  );
}
