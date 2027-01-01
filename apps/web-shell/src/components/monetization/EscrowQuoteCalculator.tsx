'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { CommissionPayerMode, PaymentQuoteResponse } from '@creatorconnect/contracts';
import { Calculator } from 'lucide-react';
import {
  calculateCommissionBreakdown,
  formatInrFromPaise,
  rupeesInputToPaise,
} from '../../lib/monetization/money-math';
import { COMMISSION_MODE_LABELS, escrowService } from '../../lib/monetization/escrow-service';

export interface EscrowQuoteCalculatorProps {
  initialRupees?: string | number | undefined;
  defaultMode?: CommissionPayerMode | undefined;
  defaultPerspective?: 'BRAND' | 'CREATOR' | undefined;
  accessToken?: string | null | undefined;
  initialQuote?: PaymentQuoteResponse | null | undefined;
  title?: string | undefined;
  compact?: boolean | undefined;
}

const PAYER_MODES: CommissionPayerMode[] = ['CREATOR_DEDUCTED', 'BRAND_ADDED', 'SPLIT'];

export function EscrowQuoteCalculator({
  initialRupees = '10000',
  defaultMode,
  defaultPerspective = 'BRAND',
  accessToken,
  initialQuote = null,
  title = 'Interactive Escrow, Commission & GST Calculator',
  compact = false,
}: EscrowQuoteCalculatorProps) {
  const [rupeesInput, setRupeesInput] = useState<string>(String(initialRupees));
  const [payerMode, setPayerMode] = useState<CommissionPayerMode>(
    defaultMode || initialQuote?.commissionPayerMode || 'CREATOR_DEDUCTED',
  );
  const [perspective, setPerspective] = useState<'BRAND' | 'CREATOR'>(defaultPerspective);
  const [serverQuote, setServerQuote] = useState<PaymentQuoteResponse | null>(initialQuote);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const amountPaise = useMemo(() => rupeesInputToPaise(rupeesInput), [rupeesInput]);

  useEffect(() => {
    if (!accessToken || amountPaise < 100) return;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setQuoteLoading(true);
      escrowService
        .getQuote(amountPaise, accessToken, undefined, controller.signal)
        .then((res) => {
          setServerQuote(res);
          if (!defaultMode && res.commissionPayerMode) {
            setPayerMode(res.commissionPayerMode);
          }
        })
        .catch(() => {
          // Keep fallback/previous commission rates when offline or aborted
        })
        .finally(() => {
          setQuoteLoading(false);
        });
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [accessToken, amountPaise, defaultMode]);

  const commissionBps = serverQuote?.commissionBps ?? 1000;
  const gstOnCommissionBps = serverQuote?.gstOnCommissionBps ?? 1800;

  const breakdown = useMemo(
    () =>
      calculateCommissionBreakdown({
        projectAmountPaise: amountPaise,
        commissionBps,
        gstOnCommissionBps,
        payerMode,
      }),
    [amountPaise, commissionBps, gstOnCommissionBps, payerMode],
  );

  const modeMeta = COMMISSION_MODE_LABELS[payerMode];

  return (
    <section
      aria-label="Escrow commission and GST calculator"
      className={`bg-white border-[1.5px] border-[#E8E1D6] rounded-[22px] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      } shadow-[0_4px_16px_rgba(20,17,15,0.035)] space-y-4 min-w-0`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-[12px] bg-[#FFD64A] border border-[#14110F] grid place-items-center shrink-0">
            <Calculator className="w-4 h-4 text-[#14110F]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15.5px] font-black text-[#14110F] leading-snug">{title}</h3>
            <p className="text-[12px] text-[#6F675E] mt-0.5">
              Exact integer-paise calculation · {(commissionBps / 100).toFixed(2)}% platform fee +{' '}
              {(gstOnCommissionBps / 100).toFixed(0)}% GST on fee
            </p>
          </div>
        </div>

        <div
          role="group"
          aria-label="Calculator perspective"
          className="inline-flex rounded-full border border-[#E8E1D6] bg-[#FAF6EF] p-0.5 shrink-0"
        >
          {(['BRAND', 'CREATOR'] as const).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => setPerspective(view)}
              className={`px-3 py-1 rounded-full text-[11px] font-extrabold transition-colors ${
                perspective === view
                  ? 'bg-[#14110F] text-white'
                  : 'text-[#6F675E] hover:text-[#14110F]'
              }`}
            >
              {view === 'BRAND' ? 'Brand View' : 'Creator View'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-end">
        <div>
          <label
            htmlFor="escrow-calc-amount"
            className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5"
          >
            Base Project Amount (INR)
          </label>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[13.5px] font-black text-[#6F675E]">
              ₹
            </span>
            <input
              id="escrow-calc-amount"
              type="number"
              min={1}
              step="0.01"
              value={rupeesInput}
              onChange={(e) => setRupeesInput(e.target.value)}
              className="w-full h-10 pl-8 pr-3 rounded-[12px] border-[1.5px] border-[#14110F] bg-[#FAF6EF] text-[14px] font-bold text-[#14110F] tabular-nums"
            />
          </div>
        </div>

        <div>
          <span className="block text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E] mb-1.5">
            Fee Allocation Mode
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Commission payer mode">
            {PAYER_MODES.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={payerMode === mode}
                onClick={() => setPayerMode(mode)}
                className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold border transition-colors ${
                  payerMode === mode
                    ? 'bg-[#FFD64A] border-[#14110F] text-[#14110F]'
                    : 'bg-[#FAF6EF] border-[#E8E1D6] text-[#6F675E] hover:text-[#14110F]'
                }`}
              >
                {COMMISSION_MODE_LABELS[mode].shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-[16px] border border-[#E8E1D6] bg-[#FAF7F2] p-4 space-y-2.5 text-[12.5px] tabular-nums">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E8E1D6]">
          <span className="font-bold text-[#14110F]">{modeMeta.title}</span>
          {quoteLoading ? (
            <span className="text-[11px] font-semibold text-[#6F675E]">Syncing live quote…</span>
          ) : null}
        </div>
        <p className="text-[11.5px] text-[#6F675E]">{modeMeta.description}</p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div>
            <div className="text-[11px] text-[#6F675E]">Platform Fee</div>
            <strong className="text-[14px] text-[#14110F]" data-testid="calc-platform-fee">
              {formatInrFromPaise(breakdown.platformFeePaise)}
            </strong>
          </div>
          <div>
            <div className="text-[11px] text-[#6F675E]">GST on Fee</div>
            <strong className="text-[14px] text-[#14110F]" data-testid="calc-gst-fee">
              {formatInrFromPaise(breakdown.gstOnFeePaise)}
            </strong>
          </div>
          <div>
            <div className="text-[11px] text-[#6F675E]">Brand Total Payable</div>
            <strong className="text-[14px] text-[#14110F]" data-testid="calc-brand-total">
              {formatInrFromPaise(breakdown.brandTotalPayablePaise)}
            </strong>
          </div>
          <div>
            <div className="text-[11px] text-[#6F675E]">Creator Net Receivable</div>
            <strong className="text-[14px] text-[#1F8A59]" data-testid="calc-creator-net">
              {formatInrFromPaise(breakdown.creatorNetReceivablePaise)}
            </strong>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E8E1D6] flex flex-wrap items-center justify-between gap-2 text-[12px]">
          {perspective === 'BRAND' ? (
            <>
              <span className="text-[#6F675E]">
                Brand fee share:{' '}
                <strong className="text-[#14110F]">
                  {formatInrFromPaise(breakdown.brandFeePaise + breakdown.brandGstPaise)}
                </strong>
              </span>
              <span className="font-black text-[#14110F]">
                Escrow Checkout Total: {formatInrFromPaise(breakdown.brandTotalPayablePaise)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[#6F675E]">
                Creator deduction:{' '}
                <strong className="text-[#14110F]">
                  {formatInrFromPaise(breakdown.creatorFeePaise + breakdown.creatorGstPaise)}
                </strong>
              </span>
              <span className="font-black text-[#1F8A59]">
                Net Wallet Credit: {formatInrFromPaise(breakdown.creatorNetReceivablePaise)}
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
