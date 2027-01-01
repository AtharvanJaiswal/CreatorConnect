'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { SubscriptionPaymentDto } from '@creatorconnect/contracts';
import type { EntitlementGatePayload } from '../../lib/api-client';
import { formatInrFromPaise } from '../../lib/monetization/money-math';
import { monetizationService } from '../../lib/monetization/monetization-service';
import type { CheckoutAdapter } from '../../lib/monetization/razorpay-loader';
import { useAuth } from '../../providers/auth-provider';
import { useEntitlements } from '../../hooks/useEntitlements';
import { useMonetization } from '../../hooks/useMonetization';
import { EntitlementGateModal } from './EntitlementGateModal';
import { MembershipDialogs, type ModuleLDialogId } from './MembershipDialogs';
import { MembershipPlansCheckoutSection } from './MembershipPlansCheckoutSection';
import { MembershipStatusInvoicesSection } from './MembershipStatusInvoicesSection';
import { CreatorPayoutsSection } from './CreatorPayoutsSection';
import { EscrowQuoteCalculator } from './EscrowQuoteCalculator';
import { StatusPill } from './StatusPill';

export type MembershipTabKey =
  'plans' | 'checkout' | 'subscription' | 'invoices' | 'boost' | 'wallet' | 'accounts' | 'withdraw';

const ALL_TABS: Array<{ key: MembershipTabKey; label: string; creatorOnly?: boolean }> = [
  { key: 'plans', label: 'L01 · Plans' },
  { key: 'checkout', label: 'L02 · Checkout' },
  { key: 'subscription', label: 'L04 · Subscription' },
  { key: 'invoices', label: 'L05 · History & Refunds' },
  { key: 'boost', label: 'L06 · Profile Boost', creatorOnly: true },
  { key: 'wallet', label: 'L08 · Earnings Wallet', creatorOnly: true },
  { key: 'accounts', label: 'L09 · Bank & UPI', creatorOnly: true },
  { key: 'withdraw', label: 'L10 · Withdraw', creatorOnly: true },
];

export interface MembershipWorkspaceProps {
  checkoutAdapter?: CheckoutAdapter | undefined;
}

export function MembershipWorkspace({ checkoutAdapter }: MembershipWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, accessToken } = useAuth();
  const { entitlements, refresh: refreshEntitlements } = useEntitlements();
  const {
    plans,
    coupons,
    subscriptions,
    walletSummary,
    payoutAccounts,
    payoutHistory,
    sampleQuote,
    isBrand,
    loading,
    error,
    refreshAll,
    refreshBilling,
    refreshPayouts,
  } = useMonetization();

  const visibleTabs = useMemo(() => ALL_TABS.filter((t) => !(isBrand && t.creatorOnly)), [isBrand]);

  const requestedTab = searchParams?.get('tab') as MembershipTabKey | null;
  const [activeTab, setActiveTab] = useState<MembershipTabKey>('plans');

  useEffect(() => {
    if (requestedTab && visibleTabs.some((t) => t.key === requestedTab)) {
      setActiveTab(requestedTab);
    }
  }, [requestedTab, visibleTabs]);

  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedPlanId && plans.length > 0) {
      const firstPlan = plans[0]!;
      const firstVer =
        firstPlan.versions.find((v) => v.isActiveForNewSignups) ?? firstPlan.versions[0];
      setSelectedPlanId(firstPlan.id);
      if (firstVer) setSelectedVersionId(firstVer.id);
    }
  }, [plans, selectedPlanId]);

  const [activeDialog, setActiveDialog] = useState<ModuleLDialogId | null>(null);
  const [dialogCtx, setDialogCtx] = useState<{
    paymentId?: string | null;
    invoiceNumber?: string | null;
    errorDetail?: string | null;
    pollTimedOut?: boolean;
    targetInvoice?: SubscriptionPaymentDto;
    boostDays?: number;
    boostPriceRupees?: number;
  }>({});
  const [dialogSubmitting, setDialogSubmitting] = useState(false);
  const [previewGate, setPreviewGate] = useState<EntitlementGatePayload | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const navigateTab = (tab: MembershipTabKey) => {
    setActiveTab(tab);
    router.replace(`/membership?tab=${encodeURIComponent(tab)}`, { scroll: false });
  };

  const openDialog = (
    id: ModuleLDialogId,
    ctx?: {
      paymentId?: string | null;
      invoiceNumber?: string | null;
      errorDetail?: string | null;
      pollTimedOut?: boolean;
      targetInvoice?: SubscriptionPaymentDto;
      boostDays?: number;
      boostPriceRupees?: number;
    },
  ) => {
    setDialogCtx(ctx ?? {});
    setActiveDialog(id);
  };

  const handleRefreshAll = async () => {
    await Promise.all([refreshAll(), refreshEntitlements()]);
  };

  const activeSub = subscriptions?.active ?? null;
  const communityHubEntitlement = entitlements?.features?.['community.max_joined_hubs'];
  const communityHubLimit =
    typeof communityHubEntitlement?.typedValue === 'number'
      ? communityHubEntitlement.typedValue
      : null;
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
    user?.email?.split('@')[0] ||
    'Creator';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <StatusPill tone={activeSub ? 'ok' : 'muted'}>
              {activeSub?.planName || entitlements?.subscription?.planName || 'Free Tier'}
            </StatusPill>
            {communityHubLimit !== null ? (
              <StatusPill tone="muted">
                {communityHubEntitlement?.usedCount ?? 0} / {communityHubLimit} community hubs
              </StatusPill>
            ) : null}
          </div>
          <h1 className="cc-h1 font-extrabold tracking-[-0.03em] text-[#161311] m-0">
            {isBrand ? 'Membership, Plans & Billing' : 'Membership, Earnings & Payouts'}
          </h1>
          <p className="text-[13.5px] text-[#6B635A] mt-1 mb-0">
            {isBrand
              ? 'Manage your Brand subscription, coupons, feature quotas, and GST invoices.'
              : 'Manage your subscription, coupons, profile boosts, escrow earnings, Bank/UPI accounts, and withdrawals.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openDialog('DLG-88')}
            className="min-h-[40px] px-4 rounded-full border border-[#D8CFC2] bg-white hover:border-[#161311] text-[12.5px] font-bold text-[#161311]"
          >
            View Offers
          </button>
          {!isBrand ? (
            <button
              type="button"
              onClick={() => navigateTab('withdraw')}
              className="min-h-[40px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] hover:bg-[#F4C832] text-[12.5px] font-extrabold text-[#161311] shadow-[0_2px_0_#161311] tabular-nums"
            >
              Withdraw {formatInrFromPaise(walletSummary?.withdrawablePaise ?? 0)}
            </button>
          ) : null}
        </div>
      </div>

      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="Membership sections"
        className="flex items-center gap-1 overflow-x-auto no-scrollbar border-b border-[#E8E1D6]"
      >
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => navigateTab(tab.key)}
              className={`px-3.5 py-2.5 text-[12.5px] font-bold whitespace-nowrap border-b-[2.5px] transition-colors ${
                isActive
                  ? 'border-[#161311] text-[#161311] font-extrabold'
                  : 'border-transparent text-[#6B635A] hover:text-[#161311]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {error ? (
        <div className="rounded-[16px] border border-[#C94236]/25 bg-[#FCECEB] p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] font-semibold text-[#C94236]">{error}</span>
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            className="rounded-full border border-[#C94236]/30 bg-white px-4 py-1.5 text-[12px] font-bold text-[#C94236]"
          >
            Retry
          </button>
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4" aria-busy="true">
          <div className="h-56 rounded-[20px] bg-white border border-[#E8E1D6] animate-pulse" />
          <div className="h-56 rounded-[20px] bg-white border border-[#E8E1D6] animate-pulse" />
          <div className="h-56 rounded-[20px] bg-white border border-[#E8E1D6] animate-pulse" />
        </div>
      ) : (
        <>
          {(activeTab === 'plans' || activeTab === 'checkout') && (
            <MembershipPlansCheckoutSection
              mode={activeTab}
              plans={plans}
              activeSubscription={activeSub}
              accessToken={accessToken}
              userName={displayName}
              userEmail={user?.email}
              checkoutAdapter={checkoutAdapter}
              selectedPlanId={selectedPlanId}
              selectedVersionId={selectedVersionId}
              onSelectPlanVersion={(planId, versionId) => {
                setSelectedPlanId(planId);
                setSelectedVersionId(versionId);
              }}
              onGoToCheckout={() => navigateTab('checkout')}
              onOpenDialog={(id, ctx) => openDialog(id, ctx)}
              onRefreshAfterPayment={handleRefreshAll}
            />
          )}

          {(activeTab === 'subscription' ||
            activeTab === 'invoices' ||
            (activeTab === 'boost' && !isBrand)) && (
            <MembershipStatusInvoicesSection
              mode={activeTab}
              entitlements={entitlements}
              activeSubscription={activeSub}
              payments={subscriptions?.payments ?? []}
              plans={plans}
              isBrand={isBrand}
              displayName={displayName}
              onGoToPlans={() => navigateTab('plans')}
              onOpenDialog={(id, ctx) => openDialog(id, ctx)}
              onPreviewGate={(payload) => setPreviewGate(payload)}
            />
          )}

          {!isBrand &&
            (activeTab === 'wallet' || activeTab === 'accounts' || activeTab === 'withdraw') && (
              <CreatorPayoutsSection
                mode={activeTab}
                summary={walletSummary}
                accounts={payoutAccounts}
                history={payoutHistory}
                sampleQuote={sampleQuote}
                accessToken={accessToken}
                onRefreshPayouts={refreshPayouts}
                onToast={showToast}
              />
            )}

          {activeTab === 'plans' || activeTab === 'wallet' ? (
            <EscrowQuoteCalculator
              initialRupees="10000"
              defaultPerspective={isBrand ? 'BRAND' : 'CREATOR'}
              accessToken={accessToken}
              initialQuote={sampleQuote}
            />
          ) : null}
        </>
      )}

      <MembershipDialogs
        activeDialog={activeDialog}
        planName={activeSub?.planName || 'Selected Plan'}
        periodEndLabel={
          activeSub ? new Date(activeSub.currentPeriodEnd).toLocaleDateString('en-IN') : undefined
        }
        paymentId={dialogCtx.paymentId}
        invoiceNumber={dialogCtx.invoiceNumber}
        errorDetail={dialogCtx.errorDetail}
        pollTimedOut={dialogCtx.pollTimedOut}
        targetInvoice={dialogCtx.targetInvoice}
        availableCoupons={coupons}
        boostDays={dialogCtx.boostDays}
        boostPriceRupees={dialogCtx.boostPriceRupees}
        submitting={dialogSubmitting}
        onClose={() => setActiveDialog(null)}
        onApplyCoupon={(code) => {
          navigateTab('checkout');
          showToast(`Promo code ${code} copied — enter ${code} on the Checkout summary card.`);
        }}
        onRefreshStatus={async () => {
          const [latestBundle] = await Promise.all([refreshBilling(), refreshEntitlements()]);
          await refreshPayouts().catch(() => {});
          if (latestBundle?.active) {
            setActiveDialog('DLG-82');
          }
        }}
        onViewSubscription={() => navigateTab('subscription')}
        onViewInvoices={() => navigateTab('invoices')}
        onConfirmCancelSubscription={async (immediate, reason) => {
          if (!activeSub || !accessToken) return;
          setDialogSubmitting(true);
          try {
            await monetizationService.cancelSubscription(
              activeSub.id,
              { immediate, reason },
              accessToken,
            );
            await Promise.all([refreshBilling(), refreshEntitlements()]);
            setActiveDialog(null);
            showToast(
              immediate
                ? 'Subscription cancelled immediately.'
                : 'Subscription scheduled to cancel at period end.',
            );
          } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : 'Unable to cancel subscription.');
          } finally {
            setDialogSubmitting(false);
          }
        }}
        onConfirmDowngrade={() => {
          navigateTab('plans');
        }}
        onConfirmRefundRequest={async (reason, note) => {
          const inv = dialogCtx.targetInvoice;
          if (!inv || !accessToken) return;
          setDialogSubmitting(true);
          try {
            await monetizationService.submitBillingRefundRequest(
              {
                invoiceNumber: inv.invoiceNumber || inv.id,
                paymentId: inv.id,
                amountLabel: formatInrFromPaise(inv.netPaidPaise),
                reason,
                note,
              },
              accessToken,
            );
            setActiveDialog(null);
            showToast('Refund inquiry submitted to Finance support.');
          } catch (err: unknown) {
            showToast(err instanceof Error ? err.message : 'Unable to submit refund request.');
          } finally {
            setDialogSubmitting(false);
          }
        }}
        onConfirmBoost={() => {
          setActiveDialog(null);
          showToast(
            'Profile Boost add-on checkout activates automatically once Admin publishes Boost SKUs.',
          );
        }}
      />

      <EntitlementGateModal
        previewPayload={previewGate}
        onClosePreview={() => setPreviewGate(null)}
      />

      {toastMsg ? (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 rounded-full bg-[#161311] text-white px-4 py-2.5 text-[12.5px] font-bold shadow-[0_12px_30px_rgba(22,19,17,0.22)]"
        >
          {toastMsg}
        </div>
      ) : null}
    </div>
  );
}
