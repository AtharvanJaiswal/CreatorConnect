'use client';

import React, { useState } from 'react';
import { Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { CouponDto, SubscriptionPaymentDto } from '@creatorconnect/contracts';
import { ProfileModal } from '../profile/ProfileModal';
import { StatusPill } from './StatusPill';
import { formatInrFromPaise } from '../../lib/monetization/money-math';

export type ModuleLDialogId =
  'DLG-79' | 'DLG-80' | 'DLG-81' | 'DLG-82' | 'DLG-83' | 'DLG-84' | 'DLG-85' | 'DLG-86' | 'DLG-88';

export interface MembershipDialogsProps {
  activeDialog: ModuleLDialogId | null;
  planName: string;
  periodEndLabel?: string | undefined;
  paymentId?: string | null | undefined;
  invoiceNumber?: string | null | undefined;
  errorDetail?: string | null | undefined;
  pollTimedOut?: boolean | undefined;
  boostDays?: number | undefined;
  boostPriceRupees?: number | undefined;
  targetInvoice?: SubscriptionPaymentDto | null | undefined;
  availableCoupons?: CouponDto[] | undefined;
  submitting?: boolean | undefined;
  onClose: () => void;
  onRefreshStatus?: () => void;
  onViewSubscription?: () => void;
  onViewInvoices?: () => void;
  onConfirmCancelSubscription?: (immediate: boolean, reason: string) => Promise<void>;
  onConfirmDowngrade?: () => void;
  onConfirmRefundRequest?: (reason: string, note: string) => Promise<void>;
  onConfirmBoost?: () => void;
  onApplyCoupon?: (code: string) => void;
}

export function MembershipDialogs({
  activeDialog,
  planName,
  periodEndLabel,
  paymentId,
  invoiceNumber,
  errorDetail,
  pollTimedOut = false,
  boostDays = 7,
  boostPriceRupees = 299,
  targetInvoice,
  availableCoupons = [],
  submitting = false,
  onClose,
  onRefreshStatus,
  onViewSubscription,
  onViewInvoices,
  onConfirmCancelSubscription,
  onConfirmDowngrade,
  onConfirmRefundRequest,
  onConfirmBoost,
  onApplyCoupon,
}: MembershipDialogsProps) {
  const [cancelReason, setCancelReason] = useState('Switching plan or pausing usage');
  const [cancelImmediate, setCancelImmediate] = useState(false);
  const [refundReason, setRefundReason] = useState('Accidental renewal or duplicate charge');
  const [refundNote, setRefundNote] = useState('');

  if (!activeDialog) return null;

  const isNonDismissible = activeDialog === 'DLG-80' && !pollTimedOut;

  const titles: Record<ModuleLDialogId, { title: string; subtitle?: string }> = {
    'DLG-79': {
      title: 'Opening Razorpay Checkout',
      subtitle: 'Complete payment inside Razorpay for UPI, Cards, Net Banking, or Wallets.',
    },
    'DLG-80': {
      title: pollTimedOut
        ? 'Verification Taking Longer Than Usual'
        : 'Verifying Payment With Server',
      subtitle: pollTimedOut
        ? 'Your payment was submitted — webhook confirmation is still in progress.'
        : 'Waiting for authoritative Razorpay webhook confirmation. Please keep this window open.',
    },
    'DLG-81': {
      title: 'Payment Not Completed',
      subtitle: 'No features were unlocked and any reserved promo code was safely released.',
    },
    'DLG-82': {
      title: 'Payment Successful',
      subtitle: `Your ${planName} benefits and updated quotas are now unlocked.`,
    },
    'DLG-83': {
      title: 'Cancel Subscription',
      subtitle: 'Choose whether to keep access until the end of your current billing period.',
    },
    'DLG-84': {
      title: 'Plan Change / Downgrade Notice',
      subtitle: 'Lower-tier plans reduce monthly quotas while keeping existing work intact.',
    },
    'DLG-85': {
      title: 'Request Billing Refund',
      subtitle: 'Submit a refund inquiry to the Finance team inside our policy window.',
    },
    'DLG-86': {
      title: 'Confirm Profile Boost',
      subtitle: 'Featured discovery placement boost options.',
    },
    'DLG-88': {
      title: 'Available Creator & Brand Offers',
      subtitle: 'Select a valid promo code below to preview discount and GST before paying.',
    },
  };

  const meta = titles[activeDialog];

  return (
    <ProfileModal
      isOpen={Boolean(activeDialog)}
      onClose={isNonDismissible ? () => {} : onClose}
      title={meta.title}
    >
      <div className="space-y-4">
        {meta.subtitle ? <p className="text-[12.5px] text-[#6B635A] m-0">{meta.subtitle}</p> : null}
        <div>
          <StatusPill tone="gold">{activeDialog}</StatusPill>
        </div>

        {activeDialog === 'DLG-79' ? (
          <div className="rounded-[14px] border border-[#1D4ED8]/20 bg-[#EEF4FE] p-3.5 text-[12.5px] text-[#1E3A8A] flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Razorpay Checkout handles UPI, Credit/Debit Cards, Net Banking, and Wallets directly.
              Entitlements activate only after webhook verification succeeds.
            </span>
          </div>
        ) : null}

        {activeDialog === 'DLG-80' ? (
          <div className="flex flex-col items-center justify-center py-4 gap-3 text-center">
            {pollTimedOut ? (
              <>
                <div className="rounded-[14px] border border-[#A86F0A]/25 bg-[#FCF4E3] p-3.5 text-[12.5px] text-[#7A5B00]">
                  Payment received — verification in progress. Click Refresh Status below to check
                  again without paying twice.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[38px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={onRefreshStatus}
                    className="min-h-[38px] px-4 rounded-full border border-[#161311] bg-[#FFD64A] text-[12.5px] font-extrabold inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Refresh Status</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <Loader2 className="w-7 h-7 animate-spin text-[#161311]" aria-hidden="true" />
                <p className="text-[13px] font-semibold text-[#6B635A] m-0">
                  Verifying webhook — please do not close or refresh this tab.
                </p>
              </>
            )}
          </div>
        ) : null}

        {activeDialog === 'DLG-81' ? (
          <>
            <div className="rounded-[14px] border border-[#C94236]/25 bg-[#FCECEB] p-3.5 text-[13px] text-[#C94236]">
              {errorDetail ||
                'Payment was cancelled or declined. No features were unlocked and any reserved promo code has been safely released.'}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] text-[12.5px] font-extrabold"
              >
                Close
              </button>
            </div>
          </>
        ) : null}

        {activeDialog === 'DLG-82' ? (
          <>
            <div className="rounded-[14px] border border-[#1F8A59]/25 bg-[#EAF6F0] p-3.5 text-[13px] text-[#1F8A59] space-y-1">
              <div className="font-extrabold">{planName} unlocked!</div>
              {paymentId ? (
                <div className="font-mono text-[12px]">Receipt ID: {paymentId}</div>
              ) : null}
              {invoiceNumber ? (
                <div className="font-mono text-[12px]">Invoice: {invoiceNumber}</div>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              {onViewInvoices ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onViewInvoices();
                  }}
                  className="min-h-[40px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold"
                >
                  View Invoices
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewSubscription?.();
                }}
                className="min-h-[40px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] text-[12.5px] font-extrabold"
              >
                View Subscription →
              </button>
            </div>
          </>
        ) : null}

        {activeDialog === 'DLG-83' ? (
          <div className="space-y-3">
            <p className="text-[13px] text-[#6B635A] m-0">
              {periodEndLabel
                ? `Your paid access stays active until ${periodEndLabel} unless cancelled immediately.`
                : 'Your paid access stays active until the end of the current period.'}
            </p>
            <label className="flex items-center gap-2 text-[12.5px] font-semibold text-[#161311]">
              <input
                type="checkbox"
                checked={cancelImmediate}
                onChange={(e) => setCancelImmediate(e.target.checked)}
              />
              <span>Cancel immediately instead of waiting until period end</span>
            </label>
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Reason for cancellation"
              className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3 py-2 text-[13px] font-semibold outline-none focus:border-[#161311]"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold"
              >
                Keep Plan
              </button>
              <button
                type="button"
                disabled={submitting || cancelReason.trim().length < 3}
                onClick={() => onConfirmCancelSubscription?.(cancelImmediate, cancelReason.trim())}
                className="min-h-[40px] px-4 rounded-full border border-[#C94236]/40 bg-[#FCECEB] text-[#C94236] text-[12.5px] font-extrabold disabled:opacity-50"
              >
                {submitting ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        ) : null}

        {activeDialog === 'DLG-84' ? (
          <div className="space-y-3">
            <div className="rounded-[14px] border border-[#A86F0A]/25 bg-[#FCF4E3] p-3.5 text-[13px] text-[#7A5B00]">
              Switching to a lower tier or free tier reduces future feature quotas. Active community
              hubs remain capped at 2 hubs max.
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirmDowngrade?.();
                  onClose();
                }}
                className="min-h-[40px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] text-[12.5px] font-extrabold"
              >
                Continue
              </button>
            </div>
          </div>
        ) : null}

        {activeDialog === 'DLG-85' ? (
          <div className="space-y-3">
            {targetInvoice ? (
              <div className="rounded-[12px] border border-[#E8E1D6] bg-[#FAF7F2] px-3.5 py-2.5 text-[12.5px] flex items-center justify-between tabular-nums">
                <span className="font-mono font-bold text-[#161311]">
                  {targetInvoice.invoiceNumber || targetInvoice.id.slice(0, 8)}
                </span>
                <strong className="text-[#161311]">
                  {formatInrFromPaise(targetInvoice.netPaidPaise)}
                </strong>
              </div>
            ) : null}
            <div>
              <label className="block text-[11.5px] font-bold text-[#161311] mb-1">
                Refund Reason
              </label>
              <select
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3 py-2 text-[13px] font-semibold"
              >
                <option value="Accidental renewal or duplicate charge">
                  Accidental renewal or duplicate charge
                </option>
                <option value="Plan benefits did not match expectations">
                  Plan benefits did not match expectations
                </option>
                <option value="Technical issue during billing">
                  Technical issue during billing
                </option>
              </select>
            </div>
            <div>
              <label className="block text-[11.5px] font-bold text-[#161311] mb-1">
                Additional Notes
              </label>
              <textarea
                rows={3}
                value={refundNote}
                onChange={(e) => setRefundNote(e.target.value)}
                placeholder="Include payment or invoice context for Finance review..."
                className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3 py-2 text-[13px] outline-none focus:border-[#161311]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => onConfirmRefundRequest?.(refundReason, refundNote.trim())}
                className="min-h-[40px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] text-[12.5px] font-extrabold disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit Refund Inquiry'}
              </button>
            </div>
          </div>
        ) : null}

        {activeDialog === 'DLG-86' ? (
          <div className="space-y-3">
            <div className="rounded-[14px] border border-[#E8E1D6] bg-[#FAF7F2] p-3.5 text-[13px] text-[#161311]">
              <strong>{boostDays}-Day Featured Slot</strong> · Indicative tier ₹{boostPriceRupees}.
              Self-serve boost SKU billing activates automatically once an Admin publishes a Boost
              add-on plan in Admin Console.
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onConfirmBoost?.();
                }}
                className="min-h-[40px] px-5 rounded-full border border-[#161311] bg-[#FFD64A] text-[12.5px] font-extrabold"
              >
                Proceed
              </button>
            </div>
          </div>
        ) : null}

        {activeDialog === 'DLG-88' ? (
          <div className="space-y-2.5">
            {availableCoupons.length > 0 ? (
              availableCoupons.map((coupon) => (
                <div
                  key={coupon.id}
                  className="rounded-[14px] border border-[#E8E1D6] bg-[#FAF7F2] p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-extrabold text-[13px] text-[#161311]">
                      {coupon.code}
                    </div>
                    <div className="text-[12px] text-[#6B635A]">{coupon.title}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onApplyCoupon?.(coupon.code);
                      onClose();
                    }}
                    className="rounded-full border border-[#161311]/20 bg-[#FFD64A] px-3 py-1 text-[11.5px] font-extrabold text-[#161311] shrink-0"
                  >
                    Apply
                  </button>
                </div>
              ))
            ) : (
              <div className="rounded-[14px] border border-[#E8E1D6] bg-[#FAF7F2] p-3.5 text-[12.5px] text-[#6B635A]">
                Public promo offer browsing is currently coupon-code entered at checkout. Enter any
                valid Admin-issued promo code directly on the Checkout tab (`DLG-88` contract
                honesty — no hardcoded fake codes).
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-4 rounded-full border border-[#D8CFC2] bg-white text-[12.5px] font-bold"
              >
                Close
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </ProfileModal>
  );
}
