'use client';

import React, { useMemo, useState } from 'react';
import type {
  PaymentQuoteResponse,
  PayoutAccountResponse,
  PayoutAccountType,
  PayoutRequestResponse,
  PayoutWalletSummaryResponse,
} from '@creatorconnect/contracts';
import { formatInrFromPaise, rupeesInputToPaise } from '../../lib/monetization/money-math';
import {
  calculatePayoutNetBreakdown,
  DEFAULT_DUAL_APPROVAL_THRESHOLD_PAISE,
  formatTransferModeBadge,
  isValidBankAccountNumber,
  isValidIfscCode,
  isValidPanNumber,
  isValidUpiVpa,
  resolveTransferModeForAccount,
} from '../../lib/monetization/payout-rules';
import { monetizationService } from '../../lib/monetization/monetization-service';
import { MoneyInput } from './MoneyInput';
import { PayoutAccountCard } from './PayoutAccountCard';
import { StatusPill } from './StatusPill';

export interface CreatorPayoutsProps {
  mode: 'wallet' | 'accounts' | 'withdraw';
  summary: PayoutWalletSummaryResponse | null;
  accounts: PayoutAccountResponse[];
  history: PayoutRequestResponse[];
  sampleQuote: PaymentQuoteResponse | null;
  accessToken: string | null;
  onRefreshPayouts: () => Promise<void>;
  onToast: (message: string) => void;
}

export function CreatorPayoutsSection({
  mode,
  summary,
  accounts,
  history,
  sampleQuote,
  accessToken,
  onRefreshPayouts,
  onToast,
}: CreatorPayoutsProps) {
  // L09 Add Payout Account Form
  const [acctType, setAcctType] = useState<PayoutAccountType>('BANK_ACCOUNT');
  const [holderName, setHolderName] = useState('');
  const [acctNumber, setAcctNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [vpa, setVpa] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [acctError, setAcctError] = useState<string | null>(null);
  const [acctSaving, setAcctSaving] = useState(false);
  const [deletingAccountId, setDeletingAccountId] = useState<string | null>(null);

  // L10 Withdrawal Request Form
  const verifiedAccounts = useMemo(
    () => accounts.filter((a) => a.verificationStatus === 'VERIFIED' && a.isActive),
    [accounts],
  );
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const activeWithdrawAccount = useMemo(
    () =>
      verifiedAccounts.find((a) => a.id === selectedAccountId) ??
      verifiedAccounts.find((a) => a.isPrimary) ??
      verifiedAccounts[0] ??
      null,
    [verifiedAccounts, selectedAccountId],
  );

  const [withdrawRupees, setWithdrawRupees] = useState('1000');
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;
    setAcctError(null);

    if (holderName.trim().length < 2) {
      setAcctError('Enter the legal account holder name matching your KYC.');
      return;
    }

    if (acctType === 'BANK_ACCOUNT') {
      if (!isValidBankAccountNumber(acctNumber)) {
        setAcctError('Bank account number must be 6–32 digits.');
        return;
      }
      if (!isValidIfscCode(ifscCode)) {
        setAcctError('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
        return;
      }
    } else if (!isValidUpiVpa(vpa)) {
      setAcctError('Enter a valid UPI VPA (e.g. name@okaxis).');
      return;
    }

    if (panNumber.trim() && !isValidPanNumber(panNumber)) {
      setAcctError('PAN format must be 5 letters, 4 digits, 1 letter (e.g. ABCDE1234F).');
      return;
    }

    setAcctSaving(true);
    try {
      await monetizationService.createPayoutAccount(
        {
          accountType: acctType,
          accountHolderName: holderName.trim(),
          ...(acctType === 'BANK_ACCOUNT'
            ? {
                accountNumber: acctNumber.trim(),
                ifscCode: ifscCode.trim().toUpperCase(),
                ...(bankName.trim() ? { bankName: bankName.trim() } : {}),
              }
            : { vpa: vpa.trim() }),
          ...(panNumber.trim() ? { panNumber: panNumber.trim().toUpperCase() } : {}),
          setAsPrimary: accounts.length === 0,
        },
        accessToken,
      );
      setHolderName('');
      setAcctNumber('');
      setIfscCode('');
      setBankName('');
      setVpa('');
      setPanNumber('');
      await onRefreshPayouts();
      onToast('Payout account encrypted & submitted for KYC verification.');
    } catch (err: unknown) {
      setAcctError(err instanceof Error ? err.message : 'Unable to save payout account.');
    } finally {
      setAcctSaving(false);
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    if (!accessToken) return;
    setDeletingAccountId(accountId);
    try {
      await monetizationService.deletePayoutAccount(accountId, accessToken);
      await onRefreshPayouts();
      onToast('Payout account removed.');
    } catch (err: unknown) {
      onToast(err instanceof Error ? err.message : 'Cannot remove account right now.');
    } finally {
      setDeletingAccountId(null);
    }
  };

  const grossPaise = rupeesInputToPaise(withdrawRupees);
  const transferResolution = activeWithdrawAccount
    ? resolveTransferModeForAccount(grossPaise, activeWithdrawAccount.accountType)
    : { mode: 'IMPS' as const, error: null };

  const payoutBreakdown = calculatePayoutNetBreakdown({
    grossAmountPaise: grossPaise,
    tdsBps: 0,
    flatFeePaise: 0,
    dualApprovalThresholdPaise: DEFAULT_DUAL_APPROVAL_THRESHOLD_PAISE,
  });

  const handleRequestWithdrawal = async () => {
    if (!accessToken || !activeWithdrawAccount) return;
    setWithdrawError(null);

    const minPaise = summary?.minPayoutPaise ?? 10_000;
    const withdrawablePaise = summary?.withdrawablePaise ?? 0;

    if (grossPaise < minPaise) {
      setWithdrawError(`Minimum withdrawal amount is ${formatInrFromPaise(minPaise)}.`);
      return;
    }
    if (grossPaise > withdrawablePaise) {
      setWithdrawError(
        `Amount exceeds your withdrawable balance (${formatInrFromPaise(withdrawablePaise)}).`,
      );
      return;
    }
    if (transferResolution.error) {
      setWithdrawError(transferResolution.error);
      return;
    }

    setWithdrawing(true);
    try {
      await monetizationService.requestPayout(
        {
          payoutAccountId: activeWithdrawAccount.id,
          mode: transferResolution.mode,
          amountPaise: grossPaise,
        },
        accessToken,
      );
      await onRefreshPayouts();
      onToast('Withdrawal request queued for Finance approval.');
    } catch (err: unknown) {
      setWithdrawError(err instanceof Error ? err.message : 'Unable to create payout request.');
    } finally {
      setWithdrawing(false);
    }
  };

  if (mode === 'wallet') {
    return (
      <section aria-label="Earnings and Wallet" className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
          <div className="rounded-[20px] bg-[#161311] text-white p-5">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#BDB4A9]">
              Withdrawable
            </div>
            <div className="text-[26px] font-extrabold text-[#FFD64A] mt-1">
              {formatInrFromPaise(summary?.withdrawablePaise ?? 0)}
            </div>
            <div className="text-[11.5px] text-[#D6CEC4] mt-1">Ready for withdrawal</div>
          </div>

          <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8E857B]">
              On Escrow Hold
            </div>
            <div className="text-[26px] font-extrabold text-[#161311] mt-1">
              {formatInrFromPaise(summary?.inCoolingPeriodPaise ?? 0)}
            </div>
            <div className="text-[11.5px] text-[#A86F0A] mt-1">
              {summary?.escrowHoldDays ?? 0}-day cooling hold
            </div>
          </div>

          <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8E857B]">
              Processing
            </div>
            <div className="text-[26px] font-extrabold text-[#161311] mt-1">
              {formatInrFromPaise(summary?.pendingOrProcessingPayoutsPaise ?? 0)}
            </div>
            <div className="text-[11.5px] text-[#1D4ED8] mt-1">In review or dispatch</div>
          </div>

          <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5">
            <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8E857B]">
              Total Paid Out
            </div>
            <div className="text-[26px] font-extrabold text-[#161311] mt-1">
              {formatInrFromPaise(summary?.settledPayoutsPaise ?? 0)}
            </div>
            <div className="text-[11.5px] text-[#1F8A59] mt-1">Settled to verified accounts</div>
          </div>
        </div>

        {sampleQuote ? (
          <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-5 space-y-2 tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-extrabold text-[#161311] m-0">
                Active Platform Fee &amp; GST Structure (Sample ₹1,000 Project)
              </h3>
              <StatusPill tone="info">{sampleQuote.commissionPayerMode}</StatusPill>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[12.5px] pt-1">
              <div>
                <div className="text-[#8E857B]">
                  Commission ({(sampleQuote.commissionBps / 100).toFixed(2)}%)
                </div>
                <strong className="text-[#161311]">
                  {formatInrFromPaise(sampleQuote.platformFeePaise)}
                </strong>
              </div>
              <div>
                <div className="text-[#8E857B]">
                  GST on Fee ({(sampleQuote.gstOnCommissionBps / 100).toFixed(0)}%)
                </div>
                <strong className="text-[#161311]">
                  {formatInrFromPaise(sampleQuote.gstOnFeePaise)}
                </strong>
              </div>
              <div>
                <div className="text-[#8E857B]">Brand Pays</div>
                <strong className="text-[#161311]">
                  {formatInrFromPaise(sampleQuote.brandTotalPayablePaise)}
                </strong>
              </div>
              <div>
                <div className="text-[#8E857B]">Creator Net</div>
                <strong className="text-[#1F8A59]">
                  {formatInrFromPaise(sampleQuote.creatorNetReceivablePaise)}
                </strong>
              </div>
            </div>
          </div>
        ) : null}

        <div className="overflow-x-auto rounded-[18px] border border-[#E8E1D6] bg-white">
          <table className="w-full text-left text-[12.8px] min-w-[680px]">
            <thead>
              <tr className="bg-[#F2EDE4] text-[#6B635A] text-[10.5px] font-extrabold uppercase tracking-[0.08em] border-b border-[#E8E1D6]">
                <th className="py-3 px-4">Requested</th>
                <th className="py-3 px-4">Mode</th>
                <th className="py-3 px-4">Gross</th>
                <th className="py-3 px-4">Fee / TDS</th>
                <th className="py-3 px-4">Net Payable</th>
                <th className="py-3 px-4">UTR / Ref</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEAE1] tabular-nums">
              {history.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-[#6B635A]">
                    No withdrawal requests submitted yet.
                  </td>
                </tr>
              ) : (
                history.map((item) => {
                  const tone =
                    item.status === 'PROCESSED'
                      ? 'ok'
                      : item.status === 'FAILED' ||
                          item.status === 'REVERSED' ||
                          item.status === 'CANCELLED'
                        ? 'err'
                        : item.status === 'PROCESSING' || item.status === 'QUEUED'
                          ? 'info'
                          : 'warn';
                  return (
                    <tr key={item.id}>
                      <td className="py-3 px-4 text-[#6B635A]">
                        {new Date(item.requestedAt).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-3 px-4 font-bold text-[#161311]">{item.mode}</td>
                      <td className="py-3 px-4">{formatInrFromPaise(item.grossAmountPaise)}</td>
                      <td className="py-3 px-4 text-[#6B635A]">
                        {formatInrFromPaise(item.payoutFeePaise + item.tdsPaise)}
                      </td>
                      <td className="py-3 px-4 font-extrabold text-[#161311]">
                        {formatInrFromPaise(item.netAmountPaise)}
                      </td>
                      <td className="py-3 px-4 font-mono text-[12px]">
                        {item.utr || item.razorpayPayoutId || '—'}
                      </td>
                      <td className="py-3 px-4">
                        <StatusPill tone={tone}>{item.status}</StatusPill>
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

  if (mode === 'accounts') {
    return (
      <section
        aria-label="Payout Accounts"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        <div className="lg:col-span-7 space-y-3">
          {accounts.length === 0 ? (
            <div className="rounded-[20px] border border-[#E8E1D6] bg-white p-6 text-[13px] text-[#6B635A]">
              No payout accounts added yet. Add a Bank Account or UPI ID to withdraw cleared
              earnings.
            </div>
          ) : (
            accounts.map((acc) => (
              <PayoutAccountCard
                key={acc.id}
                account={acc}
                onDelete={handleDeleteAccount}
                deleting={deletingAccountId === acc.id}
              />
            ))
          )}
        </div>

        <form
          onSubmit={handleSaveAccount}
          className="lg:col-span-5 rounded-[20px] border border-[#E8E1D6] bg-white p-5 sm:p-6 space-y-3"
        >
          <h3 className="text-[16px] font-extrabold text-[#161311] m-0">Add Bank / UPI Account</h3>

          <div className="inline-flex rounded-full bg-[#F2EDE4] border border-[#E8E1D6] p-1">
            <button
              type="button"
              onClick={() => setAcctType('BANK_ACCOUNT')}
              className={`px-3.5 py-1 rounded-full text-[12px] font-bold ${
                acctType === 'BANK_ACCOUNT' ? 'bg-white text-[#161311] shadow-xs' : 'text-[#6B635A]'
              }`}
            >
              Bank Account
            </button>
            <button
              type="button"
              onClick={() => setAcctType('UPI')}
              className={`px-3.5 py-1 rounded-full text-[12px] font-bold ${
                acctType === 'UPI' ? 'bg-white text-[#161311] shadow-xs' : 'text-[#6B635A]'
              }`}
            >
              UPI ID
            </button>
          </div>

          <input
            type="text"
            value={holderName}
            onChange={(e) => setHolderName(e.target.value)}
            placeholder="Legal Holder Name (matches KYC)"
            className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-[#161311]"
          />

          {acctType === 'BANK_ACCOUNT' ? (
            <>
              <input
                type="text"
                inputMode="numeric"
                value={acctNumber}
                onChange={(e) => setAcctNumber(e.target.value)}
                placeholder="Account Number (6–32 digits)"
                className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3.5 py-2.5 text-[13px] font-mono outline-none focus:border-[#161311]"
              />
              <input
                type="text"
                value={ifscCode}
                onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                placeholder="IFSC Code (e.g. HDFC0001234)"
                className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3.5 py-2.5 text-[13px] font-mono uppercase outline-none focus:border-[#161311]"
              />
              <input
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="Bank Name (optional, e.g. HDFC Bank)"
                className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3.5 py-2.5 text-[13px] font-semibold outline-none focus:border-[#161311]"
              />
            </>
          ) : (
            <input
              type="text"
              value={vpa}
              onChange={(e) => setVpa(e.target.value)}
              placeholder="UPI VPA (e.g. aarav@okaxis)"
              className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3.5 py-2.5 text-[13px] font-mono outline-none focus:border-[#161311]"
            />
          )}

          <input
            type="text"
            value={panNumber}
            onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
            placeholder="PAN (optional, e.g. ABCDE1234F)"
            className="w-full rounded-[12px] border border-[#D8CFC2] bg-[#FAF7F2] px-3.5 py-2.5 text-[13px] font-mono uppercase outline-none focus:border-[#161311]"
          />

          {acctError ? (
            <div className="rounded-[12px] border border-[#C94236]/25 bg-[#FCECEB] px-3 py-2 text-[12px] font-semibold text-[#C94236]">
              {acctError}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={acctSaving}
            className="w-full min-h-[44px] rounded-full border border-[#161311] bg-[#FFD64A] hover:bg-[#F4C832] disabled:opacity-50 text-[13px] font-extrabold text-[#161311] shadow-[0_2px_0_#161311]"
          >
            {acctSaving ? 'Encrypting & Saving...' : 'Verify & Save Account'}
          </button>
        </form>
      </section>
    );
  }

  // L10 Withdraw Funds
  const minPaise = summary?.minPayoutPaise ?? 10_000;
  const maxWithdrawablePaise = summary?.withdrawablePaise ?? 0;

  return (
    <section
      aria-label="Withdraw Funds"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
    >
      <div className="lg:col-span-7 rounded-[20px] border border-[#E8E1D6] bg-white p-5 sm:p-6 space-y-4">
        <div className="space-y-2">
          <div className="text-[13px] font-extrabold text-[#161311]">Destination Account</div>
          {verifiedAccounts.length === 0 ? (
            <div className="rounded-[14px] border border-[#A86F0A]/25 bg-[#FCF4E3] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#7A5B00]">
              You need a KYC-verified Bank Account or UPI ID before requesting a withdrawal.
            </div>
          ) : (
            <div className="space-y-2">
              {verifiedAccounts.map((acc) => (
                <PayoutAccountCard
                  key={acc.id}
                  account={acc}
                  selected={activeWithdrawAccount?.id === acc.id}
                  onSelect={(picked) => setSelectedAccountId(picked.id)}
                />
              ))}
            </div>
          )}
        </div>

        <MoneyInput
          id="withdraw-rupees-input"
          label="Withdrawal Amount"
          valueRupees={withdrawRupees}
          minPaise={minPaise}
          maxPaise={maxWithdrawablePaise}
          quickPresetPaise={2_800_000}
          onChangeRupees={setWithdrawRupees}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-[#6B635A]">
          <span>Auto transfer mode</span>
          <StatusPill tone="info">{formatTransferModeBadge(transferResolution.mode)}</StatusPill>
        </div>

        {payoutBreakdown.requiresDualApproval ? (
          <div className="rounded-[14px] border border-[#A86F0A]/25 bg-[#FCF4E3] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#7A5B00]">
            Amounts at or above {formatInrFromPaise(DEFAULT_DUAL_APPROVAL_THRESHOLD_PAISE)} show
            2-step Finance dual-approval governance review before dispatch.
          </div>
        ) : null}

        {transferResolution.error || withdrawError ? (
          <div className="rounded-[14px] border border-[#C94236]/25 bg-[#FCECEB] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#C94236]">
            {withdrawError || transferResolution.error}
          </div>
        ) : null}
      </div>

      <div className="lg:col-span-5 rounded-[20px] border border-[#E8E1D6] bg-white p-5 sm:p-6 space-y-3 tabular-nums">
        <h3 className="text-[16px] font-extrabold text-[#161311] m-0">Payout Summary</h3>

        <div className="space-y-2 text-[13px] text-[#6B635A]">
          <div className="flex justify-between">
            <span>Withdrawable balance</span>
            <strong className="text-[#161311]">{formatInrFromPaise(maxWithdrawablePaise)}</strong>
          </div>
          <div className="flex justify-between">
            <span>Withdrawal amount</span>
            <strong className="text-[#161311]">
              {formatInrFromPaise(payoutBreakdown.grossAmountPaise)}
            </strong>
          </div>
          <div className="flex justify-between">
            <span>TDS withholding</span>
            <span>-{formatInrFromPaise(payoutBreakdown.tdsPaise)}</span>
          </div>
          <div className="flex justify-between">
            <span>Transfer fee</span>
            <span className="text-[#1F8A59] font-bold">
              {formatInrFromPaise(payoutBreakdown.flatFeePaise)}
            </span>
          </div>
          <div className="border-t border-[#EFEAE1] pt-3 flex justify-between text-[16px] font-extrabold text-[#161311]">
            <span>Net you receive</span>
            <span>{formatInrFromPaise(payoutBreakdown.netPayablePaise)}</span>
          </div>
        </div>

        <button
          type="button"
          disabled={
            withdrawing ||
            !activeWithdrawAccount ||
            grossPaise < minPaise ||
            grossPaise > maxWithdrawablePaise ||
            Boolean(transferResolution.error)
          }
          onClick={handleRequestWithdrawal}
          className="w-full min-h-[46px] mt-2 rounded-full border border-[#161311] bg-[#FFD64A] hover:bg-[#F4C832] disabled:opacity-50 disabled:cursor-not-allowed text-[13px] font-extrabold text-[#161311] shadow-[0_2px_0_#161311]"
        >
          {withdrawing
            ? 'Submitting...'
            : payoutBreakdown.requiresDualApproval
              ? `Submit for 2-Step Approval · ${formatInrFromPaise(payoutBreakdown.netPayablePaise)}`
              : `Request Withdrawal · ${formatInrFromPaise(payoutBreakdown.netPayablePaise)}`}
        </button>
      </div>
    </section>
  );
}
