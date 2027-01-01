'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Tag } from 'lucide-react';
import type {
  CouponPreviewResponse,
  SubscriptionPlanDto,
  SubscriptionPlanVersionDto,
  UserSubscriptionDto,
} from '@creatorconnect/contracts';
import { calculateCheckoutPreview, formatInrFromPaise } from '../../lib/monetization/money-math';
import { monetizationService } from '../../lib/monetization/monetization-service';
import {
  createBrowserRazorpayAdapter,
  type CheckoutAdapter,
} from '../../lib/monetization/razorpay-loader';
import { pollSubscriptionUntilActivated } from '../../hooks/useMonetization';
import { OrderSummaryCard } from './OrderSummaryCard';
import { PlanCard } from './PlanCard';
import { StatusPill } from './StatusPill';
import type { ModuleLDialogId } from './MembershipDialogs';

export interface MembershipPlansCheckoutProps {
  mode: 'plans' | 'checkout';
  plans: SubscriptionPlanDto[];
  activeSubscription: UserSubscriptionDto | null;
  accessToken: string | null;
  userName?: string | undefined;
  userEmail?: string | undefined;
  checkoutAdapter?: CheckoutAdapter | undefined;
  selectedPlanId: string | null;
  selectedVersionId: string | null;
  onSelectPlanVersion: (planId: string, versionId: string) => void;
  onGoToCheckout: () => void;
  onOpenDialog: (
    id: ModuleLDialogId,
    ctx?: {
      paymentId?: string | null;
      invoiceNumber?: string | null;
      errorDetail?: string | null;
      pollTimedOut?: boolean;
    },
  ) => void;
  onRefreshAfterPayment: () => Promise<void>;
}

export function MembershipPlansCheckoutSection({
  mode,
  plans,
  activeSubscription,
  accessToken,
  userName,
  userEmail,
  checkoutAdapter,
  selectedPlanId,
  selectedVersionId,
  onSelectPlanVersion,
  onGoToCheckout,
  onOpenDialog,
  onRefreshAfterPayment,
}: MembershipPlansCheckoutProps) {
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreviewResponse | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [preferredBillingMode, setPreferredBillingMode] = useState<
    'PREPAID_ORDER' | 'RECURRING_MANDATE'
  >('PREPAID_ORDER');

  const resolveVersionForPlan = (plan: SubscriptionPlanDto): SubscriptionPlanVersionDto | null => {
    const activeVersions = (plan.versions || []).filter((v) => v.isActiveForNewSignups);
    return (
      activeVersions.find((v) => v.billingCycle === billingCycle) ??
      activeVersions[0] ??
      plan.versions[0] ??
      null
    );
  };

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? plans[0] ?? null,
    [plans, selectedPlanId],
  );

  const selectedVersion = useMemo(() => {
    if (!selectedPlan) return null;
    if (selectedVersionId) {
      const explicit = selectedPlan.versions.find((v) => v.id === selectedVersionId);
      if (explicit) return explicit;
    }
    return resolveVersionForPlan(selectedPlan);
  }, [selectedPlan, selectedVersionId, billingCycle]);

  useEffect(() => {
    setAppliedCoupon(null);
    setCouponError(null);
  }, [selectedVersion?.id]);

  const fallbackOrderSummary = useMemo(() => {
    const base = selectedVersion?.pricePaise ?? 0;
    const gstInclusive = selectedVersion?.gstInclusive ?? true;
    const gstBps = selectedVersion?.gstBps ?? 1800;
    return calculateCheckoutPreview({
      basePricePaise: base,
      gstBps,
      gstInclusive,
    });
  }, [selectedVersion]);

  const activeOrderSummary = appliedCoupon?.valid
    ? {
        basePricePaise: appliedCoupon.basePricePaise,
        discountPaise: appliedCoupon.discountPaise,
        bonusTrialDays: appliedCoupon.bonusTrialDays,
        taxPaise: appliedCoupon.taxPaise,
        finalPayablePaise: appliedCoupon.finalPayablePaise,
      }
    : {
        basePricePaise: fallbackOrderSummary.basePricePaise,
        discountPaise: fallbackOrderSummary.discountAmountPaise,
        bonusTrialDays: fallbackOrderSummary.bonusTrialDays,
        taxPaise: fallbackOrderSummary.taxAmountPaise,
        finalPayablePaise: fallbackOrderSummary.netAmountPaise,
      };

  const handleApplyCoupon = async (overrideCode?: string) => {
    const clean = (overrideCode ?? promoCodeInput).trim().toUpperCase();
    if (!clean || !selectedVersion || !accessToken) return;
    setPreviewLoading(true);
    setCouponError(null);
    try {
      const preview = await monetizationService.previewCoupon(
        { code: clean, planVersionId: selectedVersion.id },
        accessToken,
      );
      if (!preview.valid) {
        setAppliedCoupon(null);
        setCouponError(preview.reason || `Promo code ${clean} cannot be applied.`);
        return;
      }
      setPromoCodeInput(clean);
      setAppliedCoupon(preview);
    } catch (err: unknown) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Unable to verify promo code.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCheckoutSubmit = async () => {
    if (!selectedVersion || !accessToken) return;
    setCheckoutSubmitting(true);
    setCouponError(null);

    try {
      const res = await monetizationService.checkout(
        {
          planVersionId: selectedVersion.id,
          ...(appliedCoupon?.valid ? { couponCode: appliedCoupon.code } : {}),
          ...(selectedVersion.billingMode === 'HYBRID' ? { preferredBillingMode } : {}),
        },
        accessToken,
      );

      // Zero-rupee bypass for 100%-off coupons or free trial
      if (res.activatedImmediately) {
        await onRefreshAfterPayment();
        onOpenDialog('DLG-82', {
          paymentId: 'COUPON_100_INSTANT',
          invoiceNumber: 'Instant Activation',
        });
        return;
      }

      if (!res.razorpayKeyId || (!res.razorpayOrderId && !res.razorpaySubscriptionId)) {
        onOpenDialog('DLG-81', {
          errorDetail: 'Payment gateway session could not be initialized. Please try again.',
        });
        return;
      }

      const adapter = checkoutAdapter ?? createBrowserRazorpayAdapter();
      onOpenDialog('DLG-79');

      await adapter.openCheckout({
        key: res.razorpayKeyId,
        amount: res.finalPayablePaise,
        currency: res.currency,
        name: 'CreatorPeep',
        description: `${selectedPlan?.name ?? 'Subscription'} (${selectedVersion.billingCycle})`,
        ...(res.razorpayOrderId ? { order_id: res.razorpayOrderId } : {}),
        ...(res.razorpaySubscriptionId ? { subscription_id: res.razorpaySubscriptionId } : {}),
        prefill: {
          ...(userName ? { name: userName } : {}),
          ...(userEmail ? { email: userEmail } : {}),
        },
        theme: { color: '#FFD64A' },
        handler: async (rzpResponse) => {
          // NEVER unlock client-side: enter DLG-80 bounded exponential backoff polling
          onOpenDialog('DLG-80', { pollTimedOut: false });
          const outcome = await pollSubscriptionUntilActivated({
            subscriptionId: res.subscriptionId,
            fetcher: (signal) => monetizationService.getMySubscriptions(accessToken, signal),
          });
          if (outcome.status === 'ACTIVATED') {
            await onRefreshAfterPayment();
            onOpenDialog('DLG-82', {
              paymentId: rzpResponse.razorpay_payment_id,
            });
          } else if (outcome.status === 'TIMEOUT') {
            onOpenDialog('DLG-80', { pollTimedOut: true });
          }
        },
        modal: {
          ondismiss: () => {
            void monetizationService.abortCheckout(res.subscriptionId, accessToken).catch(() => {});
            onOpenDialog('DLG-81', {
              errorDetail:
                'Checkout dismissed before completion. No charge was captured and any reserved promo code has been released.',
            });
          },
        },
      });
    } catch (err: unknown) {
      onOpenDialog('DLG-81', {
        errorDetail:
          err instanceof Error
            ? err.message
            : 'Checkout could not be started. Any reserved coupon has been released.',
      });
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  if (mode === 'plans') {
    const activeVersionPrice =
      plans.flatMap((p) => p.versions).find((v) => v.id === activeSubscription?.planVersionId)
        ?.pricePaise ?? 0;

    return (
      <section aria-label="Plans and Pricing" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 rounded-full bg-[#F2EDE4] border border-[#E8E1D6] p-1">
            <button
              type="button"
              onClick={() => setBillingCycle('MONTHLY')}
              className={`px-4 py-1.5 rounded-full text-[12px] font-bold transition-colors ${
                billingCycle === 'MONTHLY'
                  ? 'bg-white text-[#161311] shadow-xs'
                  : 'text-[#6B635A] hover:text-[#161311]'
              }`}
            >
              Monthly billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('YEARLY')}
              className={`px-4 py-1.5 rounded-full text-[12px] font-bold transition-colors ${
                billingCycle === 'YEARLY'
                  ? 'bg-white text-[#161311] shadow-xs'
                  : 'text-[#6B635A] hover:text-[#161311]'
              }`}
            >
              Yearly billing
            </button>
          </div>

          <span className="text-[12px] text-[#6B635A]">
            Prices and limits load live from the server catalog.
          </span>
        </div>

        {plans.length === 0 ? (
          <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-8 text-center text-[13.5px] text-[#6B635A]">
            No active paid plans are published yet. Your account uses current Free-Tier entitlements
            from the Entitlements engine.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {plans.map((plan) => {
              const version = resolveVersionForPlan(plan);
              const isCurrentPlan = Boolean(
                activeSubscription &&
                version &&
                activeSubscription.planVersionId === version.id &&
                ['ACTIVE', 'TRIALING', 'GRACE_PERIOD'].includes(activeSubscription.status),
              );
              const isLowerTier = Boolean(
                activeSubscription && version && version.pricePaise < activeVersionPrice,
              );

              return (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  version={version}
                  isSelected={selectedPlan?.id === plan.id}
                  isCurrentPlan={isCurrentPlan}
                  isLowerTier={isLowerTier}
                  onSelect={(pickedPlan, pickedVersion) => {
                    if (!pickedVersion) return;
                    if (isLowerTier) {
                      onOpenDialog('DLG-84');
                    }
                    onSelectPlanVersion(pickedPlan.id, pickedVersion.id);
                    onGoToCheckout();
                  }}
                />
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-label="Subscription Checkout"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      <div className="lg:col-span-7 space-y-4">
        <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-extrabold text-[#161311] inline-flex items-center gap-2 m-0">
              <Tag className="w-4 h-4 text-[#9E6B00]" aria-hidden="true" />
              <span>Promo Code &amp; Offers</span>
            </h3>
            <button
              type="button"
              onClick={() => onOpenDialog('DLG-88')}
              className="rounded-full border border-[#E8E1D6] bg-[#F2EDE4] hover:border-[#161311] px-3 py-1 text-[11.5px] font-bold text-[#161311]"
            >
              View Offers (DLG-88)
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={promoCodeInput}
              onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
              placeholder="Enter coupon code (e.g. WELCOME10)"
              className="flex-1 min-w-0 rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] focus:bg-white focus:border-[#161311] px-3.5 py-2.5 text-[13px] font-mono font-bold text-[#161311] outline-none"
            />
            <button
              type="button"
              disabled={!promoCodeInput.trim() || !selectedVersion || previewLoading}
              onClick={() => handleApplyCoupon()}
              className="min-h-[42px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] hover:bg-[#F4C832] disabled:opacity-50 text-[12.5px] font-extrabold text-[#161311] shrink-0"
            >
              {previewLoading ? 'Checking...' : 'Apply'}
            </button>
          </div>

          {couponError ? (
            <div className="rounded-[12px] border border-[#C94236]/25 bg-[#FCECEB] px-3 py-2 text-[12.5px] font-semibold text-[#C94236]">
              {couponError}
            </div>
          ) : null}

          {appliedCoupon?.valid ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusPill tone="ok">
                {appliedCoupon.code} applied (-{formatInrFromPaise(appliedCoupon.discountPaise)})
              </StatusPill>
              <button
                type="button"
                onClick={() => {
                  setAppliedCoupon(null);
                  setPromoCodeInput('');
                }}
                className="text-[12px] font-bold text-[#6B635A] hover:text-[#161311]"
              >
                Remove
              </button>
            </div>
          ) : null}
        </div>

        {selectedVersion?.billingMode === 'HYBRID' ? (
          <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5 space-y-2.5">
            <div className="text-[13.5px] font-extrabold text-[#161311]">Payment Preference</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'PREPAID_ORDER', label: 'One-Time Prepaid Order' },
                  { id: 'RECURRING_MANDATE', label: 'Auto-Renew Mandate' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreferredBillingMode(opt.id)}
                  className={`rounded-[12px] border px-3.5 py-2.5 text-left text-[12.5px] font-bold transition-colors ${
                    preferredBillingMode === opt.id
                      ? 'border-[#161311] bg-[#FFFDF6] text-[#161311]'
                      : 'border-[#E8E1D6] bg-[#FAF7F2] text-[#6B635A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="rounded-[16px] border border-[#1D4ED8]/20 bg-[#EEF4FE] p-4 text-[12.5px] text-[#1E3A8A] flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            <strong>Razorpay Secure Handoff:</strong> UPI, Credit/Debit Cards, Net Banking, and
            Wallets are handled securely inside Razorpay Checkout (DLG-79). Your subscription
            activates only after server-side webhook verification.
          </span>
        </div>
      </div>

      <div className="lg:col-span-5">
        {selectedPlan && selectedVersion ? (
          <OrderSummaryCard
            planLabel={`${selectedPlan.name} (${selectedVersion.billingCycle})`}
            basePricePaise={activeOrderSummary.basePricePaise}
            discountPaise={activeOrderSummary.discountPaise}
            couponCode={appliedCoupon?.code}
            bonusTrialDays={activeOrderSummary.bonusTrialDays}
            taxPaise={activeOrderSummary.taxPaise}
            finalPayablePaise={activeOrderSummary.finalPayablePaise}
            gstInclusive={selectedVersion.gstInclusive}
            billingModeLabel={
              selectedVersion.billingMode === 'RECURRING_MANDATE' ||
              (selectedVersion.billingMode === 'HYBRID' &&
                preferredBillingMode === 'RECURRING_MANDATE')
                ? 'Auto-renew Mandate'
                : 'One-time Prepaid'
            }
            submitting={checkoutSubmitting}
            onSubmit={handleCheckoutSubmit}
          />
        ) : (
          <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-6 text-[13px] text-[#6B635A]">
            Select an active plan from the Plans tab first to compute checkout totals.
          </div>
        )}
      </div>
    </section>
  );
}
