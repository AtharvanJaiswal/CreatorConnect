'use client';

import React, { useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import type {
  MyEntitlementsResponse,
  ResolvedFeatureEntitlement,
  SubscriptionPaymentDto,
  SubscriptionPlanDto,
  UserSubscriptionDto,
} from '@creatorconnect/contracts';
import { formatInrFromPaise } from '../../lib/monetization/money-math';
import { resolveSubscriptionBannerConfig } from '../../lib/monetization/subscription-status-config';
import type { EntitlementGatePayload } from '../../lib/api-client';
import { QuotaMeter } from './QuotaMeter';
import { StatusPill } from './StatusPill';
import type { ModuleLDialogId } from './MembershipDialogs';

export interface MembershipStatusInvoicesProps {
  mode: 'subscription' | 'invoices' | 'boost';
  entitlements: MyEntitlementsResponse | null;
  activeSubscription: UserSubscriptionDto | null;
  payments: SubscriptionPaymentDto[];
  plans: SubscriptionPlanDto[];
  isBrand: boolean;
  displayName: string;
  onGoToPlans: () => void;
  onOpenDialog: (
    id: ModuleLDialogId,
    ctx?: { targetInvoice?: SubscriptionPaymentDto; boostDays?: number; boostPriceRupees?: number },
  ) => void;
  onPreviewGate: (payload: EntitlementGatePayload) => void;
}

const BOOST_TIERS = [
  { days: 3, priceRupees: 149, label: '3 Days' },
  { days: 7, priceRupees: 299, label: '7 Days', badge: 'Best Value' },
  { days: 14, priceRupees: 499, label: '14 Days' },
] as const;

export function MembershipStatusInvoicesSection({
  mode,
  entitlements,
  activeSubscription,
  payments,
  isBrand,
  displayName,
  onGoToPlans,
  onOpenDialog,
  onPreviewGate,
}: MembershipStatusInvoicesProps) {
  const [selectedBoostIdx, setSelectedBoostIdx] = useState(1);

  if (mode === 'subscription') {
    const statusKey = activeSubscription?.status ?? (entitlements?.subscription?.status || 'FREE');
    const banner = activeSubscription
      ? resolveSubscriptionBannerConfig(activeSubscription.status)
      : {
          badgeLabel: 'Free Tier',
          pillTone: 'muted' as const,
          headline: 'Free Membership',
          message: 'Active on platform Free-Tier entitlements.',
          boxTone: null,
        };

    const featureList: ResolvedFeatureEntitlement[] = Object.values(entitlements?.features ?? {});
    const roleFiltered = featureList.filter((f) => {
      if (f.featureKey.startsWith('brand.')) return isBrand;
      if (f.featureKey.startsWith('creator.')) return !isBrand;
      return true;
    });

    const periodWindow = activeSubscription
      ? `${new Date(activeSubscription.currentPeriodStart).toLocaleDateString('en-IN')} – ${new Date(activeSubscription.currentPeriodEnd).toLocaleDateString('en-IN')}`
      : 'No recurring billing cycle';

    return (
      <section aria-label="Subscription and Quotas" className="space-y-5">
        <div className="rounded-[20px] bg-[#161311] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#C8BFB5]">
              {banner.headline}
            </div>
            <div className="flex flex-wrap items-center gap-2.5 mt-1">
              <h2 className="text-[26px] font-extrabold tracking-[-0.03em] m-0">
                {activeSubscription?.planName ||
                  entitlements?.subscription?.planName ||
                  'Free Tier'}
              </h2>
              <StatusPill tone={banner.pillTone}>{banner.badgeLabel}</StatusPill>
            </div>
            <div className="text-[12.5px] text-[#D6CEC4] mt-1">{periodWindow}</div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToPlans}
              className="min-h-[40px] px-4 rounded-full border border-white/25 bg-white/10 hover:bg-white/15 text-[12.5px] font-bold text-white"
            >
              Change Plan
            </button>
            {activeSubscription && !activeSubscription.cancelAtPeriodEnd ? (
              <button
                type="button"
                onClick={() => onOpenDialog('DLG-83')}
                className="min-h-[40px] px-4 rounded-full border border-[#C94236]/40 bg-[#FCECEB] text-[#C94236] text-[12.5px] font-extrabold"
              >
                Cancel Plan
              </button>
            ) : null}
          </div>
        </div>

        {activeSubscription?.cancelAtPeriodEnd ? (
          <div className="rounded-[14px] border border-[#A86F0A]/25 bg-[#FCF4E3] px-4 py-3 text-[12.5px] font-semibold text-[#7A5B00]">
            Cancellation scheduled at period end (
            {new Date(activeSubscription.currentPeriodEnd).toLocaleDateString('en-IN')}). Benefits
            remain active until then.
          </div>
        ) : banner.boxTone ? (
          <div
            className={`rounded-[14px] border px-4 py-3 text-[12.5px] font-semibold ${
              banner.boxTone === 'err'
                ? 'border-[#C94236]/25 bg-[#FCECEB] text-[#C94236]'
                : banner.boxTone === 'blue'
                  ? 'border-[#1D4ED8]/20 bg-[#EEF4FE] text-[#1E3A8A]'
                  : 'border-[#A86F0A]/25 bg-[#FCF4E3] text-[#7A5B00]'
            }`}
          >
            {banner.message}
          </div>
        ) : null}

        <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-extrabold text-[#161311] m-0">
                Live Feature Quotas &amp; Entitlements
              </h3>
              <p className="text-[12px] text-[#6B635A] mt-0.5 mb-0">
                Resolved live from your active plan, overrides, and free-tier baseline ({statusKey}
                ).
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onPreviewGate({
                  code: 'QUOTA_EXCEEDED',
                  featureKey: isBrand ? 'brand.active_briefs_limit' : 'creator.daily_pitch_limit',
                  usedCount: 5,
                  limitValue: 5,
                  upgradePrompt:
                    'You have reached your current plan quota. Upgrade your tier for higher daily limits.',
                })
              }
              className="rounded-full border border-[#E8E1D6] bg-[#F2EDE4] hover:border-[#161311] px-3 py-1 text-[11.5px] font-bold text-[#161311]"
            >
              Preview Quota Lock (DLG-87)
            </button>
          </div>

          {roleFiltered.length === 0 ? (
            <div className="text-[13px] text-[#6B635A]">No feature definitions available.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {roleFiltered.map((feature) => (
                <QuotaMeter
                  key={feature.featureKey}
                  feature={feature}
                  onLimitAction={(f) =>
                    onPreviewGate({
                      code: 'QUOTA_EXCEEDED',
                      featureKey: f.featureKey,
                      usedCount: f.usedCount,
                      limitValue: typeof f.typedValue === 'number' ? f.typedValue : undefined,
                    })
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (mode === 'invoices') {
    const handleDownloadSummary = (payment: SubscriptionPaymentDto) => {
      if (typeof window === 'undefined') return;
      const lines = [
        'CreatorConnect Tax & Subscription Receipt',
        `Invoice: ${payment.invoiceNumber || payment.id}`,
        `Date: ${new Date(payment.paidAt || payment.createdAt).toISOString()}`,
        `Gross: ${formatInrFromPaise(payment.grossAmountPaise)}`,
        `Discount: -${formatInrFromPaise(payment.discountPaise)}`,
        `GST: ${formatInrFromPaise(payment.taxPaise)}`,
        `Net Paid: ${formatInrFromPaise(payment.netPaidPaise)}`,
        `Status: ${payment.status}`,
      ].join('\n');
      const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${payment.invoiceNumber || payment.id}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <section aria-label="Payment History and Invoices" className="space-y-4">
        <div className="overflow-x-auto rounded-[18px] border border-[#E8E1D6] bg-white">
          <table className="w-full text-left text-[12.8px] min-w-[680px]">
            <thead>
              <tr className="bg-[#F2EDE4] text-[#6B635A] text-[10.5px] font-extrabold uppercase tracking-[0.08em] border-b border-[#E8E1D6]">
                <th className="py-3 px-4">Invoice / ID</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Gross</th>
                <th className="py-3 px-4">Discount / GST</th>
                <th className="py-3 px-4">Net Paid</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE1] tabular-nums">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-[#6B635A]">
                    No subscription invoices yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => {
                  const statusTone =
                    p.status === 'CAPTURED'
                      ? 'ok'
                      : p.status === 'REFUNDED'
                        ? 'warn'
                        : p.status === 'FAILED'
                          ? 'err'
                          : 'muted';
                  return (
                    <tr key={p.id}>
                      <td className="py-3.5 px-4 font-mono font-bold text-[#161311]">
                        {p.invoiceNumber || p.razorpayPaymentId || p.id.slice(0, 8)}
                      </td>
                      <td className="py-3.5 px-4 text-[#6B635A]">
                        {new Date(p.paidAt || p.createdAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-3.5 px-4">{formatInrFromPaise(p.grossAmountPaise)}</td>
                      <td className="py-3.5 px-4 text-[#6B635A]">
                        -{formatInrFromPaise(p.discountPaise)} · GST{' '}
                        {formatInrFromPaise(p.taxPaise)}
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-[#161311]">
                        {formatInrFromPaise(p.netPaidPaise)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusPill tone={statusTone}>{p.status}</StatusPill>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadSummary(p)}
                            className="rounded-full border border-[#E8E1D6] bg-[#F2EDE4] hover:border-[#161311] px-2.5 py-1 text-[11px] font-bold text-[#161311] inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" aria-hidden="true" />
                            <span>Receipt</span>
                          </button>
                          {p.status === 'CAPTURED' && p.netPaidPaise > 0 ? (
                            <button
                              type="button"
                              onClick={() => onOpenDialog('DLG-85', { targetInvoice: p })}
                              className="rounded-full border border-[#E8E1D6] bg-white hover:border-[#161311] px-2.5 py-1 text-[11px] font-bold text-[#161311]"
                            >
                              Request Refund
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  // L06 Profile Boost
  const chosenBoost = BOOST_TIERS[selectedBoostIdx] ?? BOOST_TIERS[1];
  return (
    <section
      aria-label="Profile Boost"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      <div className="lg:col-span-7 rounded-[20px] border border-[#E8E1D6] bg-white p-5 sm:p-6 space-y-3">
        <h3 className="text-[17px] font-extrabold text-[#161311] m-0">Boost My Profile</h3>
        <p className="text-[12.5px] text-[#6B635A] m-0">
          Select a featured discovery slot window to preview your spotlight placement.
        </p>

        <div className="space-y-2.5 pt-1">
          {BOOST_TIERS.map((tier, idx) => (
            <button
              key={tier.days}
              type="button"
              onClick={() => setSelectedBoostIdx(idx)}
              className={`w-full flex items-center justify-between gap-3 rounded-[16px] border p-4 text-left transition-colors ${
                selectedBoostIdx === idx
                  ? 'border-2 border-[#161311] bg-[#FFFDF6]'
                  : 'border-[#E8E1D6] bg-white hover:border-[#D8CFC2]'
              }`}
            >
              <div>
                <div className="flex items-center gap-2 font-extrabold text-[14px] text-[#161311]">
                  <span>{tier.label}</span>
                  {'badge' in tier && tier.badge ? (
                    <StatusPill tone="gold">{tier.badge}</StatusPill>
                  ) : null}
                </div>
                <div className="text-[12px] text-[#8E857B] mt-0.5">
                  Featured priority placement across Discovery results
                </div>
              </div>
              <strong className="text-[17px] font-extrabold text-[#161311] tabular-nums">
                ₹{tier.priceRupees}
              </strong>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenDialog('DLG-86', {
              boostDays: chosenBoost.days,
              boostPriceRupees: chosenBoost.priceRupees,
            })
          }
          className="w-full min-h-[44px] mt-2 rounded-full border border-[#161311] bg-[#FFD64A] hover:bg-[#F4C832] text-[13px] font-extrabold text-[#161311] shadow-[0_2px_0_#161311]"
        >
          Boost Profile · ₹{chosenBoost.priceRupees}
        </button>
      </div>

      <div className="lg:col-span-5 rounded-[20px] border-2 border-[#DF9E00] bg-gradient-to-br from-[#FFFDF4] to-white p-5 sm:p-6 space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#161311] text-[#FFD64A] px-3 py-1 text-[11px] font-extrabold">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Featured in Brand Discovery</span>
        </span>
        <h3 className="text-[19px] font-extrabold text-[#161311] m-0">{displayName}</h3>
        <p className="text-[12.5px] text-[#6B635A] m-0">
          Preview how your creator card stands out when featured slots are enabled.
        </p>
        <StatusPill tone="ok">Spotlight Preview Ready</StatusPill>
      </div>
    </section>
  );
}
