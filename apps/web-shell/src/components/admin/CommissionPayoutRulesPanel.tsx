'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { History, Save } from 'lucide-react';
import type { CommissionPayerMode, PlatformSettingResponse } from '@creatorconnect/contracts';
import { AdminCard, AdminCardHeader } from './ui/AdminCard';
import { AdminButton } from './ui/AdminButton';
import { AdminInput, AdminSelect } from './ui/AdminInput';
import { PermissionGate } from './ui/PermissionGate';
import { apiClient } from '../../lib/api-client';
import { parseAdminApiError } from '../../lib/admin-error';
import {
  calculateCommissionBreakdown,
  formatInrFromPaise,
} from '../../lib/monetization/money-math';
import { calculatePayoutNetBreakdown } from '../../lib/monetization/payout-rules';

interface RuleValues {
  commissionPercent: string;
  gstPercent: string;
  payerMode: CommissionPayerMode;
  autoReleaseDays: string;
  holdDays: string;
  minWithdrawalRupees: string;
  autoApproveMaxRupees: string;
  dualApprovalThresholdRupees: string;
  tdsPercent: string;
}

const RULE_KEYS = [
  'platform.commission.default_bps',
  'platform.tax.gst_on_commission_bps',
  'platform.commission.payer_mode',
  'payments.auto_release_days',
  'platform.payout.escrow_hold_days',
  'platform.payout.min_amount_paise',
  'payments.auto_approve_max_paise',
  'platform.payout.dual_approval_threshold_paise',
  'platform.tax.tds_on_payout_bps',
] as const;

function readSettingNumber(map: Map<string, unknown>, key: string, fallback: number): number {
  const val = map.get(key);
  if (val === undefined || val === null) return fallback;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export interface CommissionPayoutRulesPanelProps {
  settings: PlatformSettingResponse[];
  onSaved: () => Promise<void>;
  onInspectHistory: (key: string) => void;
}

export function CommissionPayoutRulesPanel({
  settings,
  onSaved,
  onInspectHistory,
}: CommissionPayoutRulesPanelProps) {
  const settingMap = useMemo(() => new Map(settings.map((s) => [s.key, s.value])), [settings]);

  const initialValues = useMemo<RuleValues>(() => {
    const commBps = readSettingNumber(settingMap, 'platform.commission.default_bps', 1000);
    const gstBps = readSettingNumber(settingMap, 'platform.tax.gst_on_commission_bps', 1800);
    const payerRaw = String(settingMap.get('platform.commission.payer_mode') || 'CREATOR_DEDUCTED');
    const payerMode: CommissionPayerMode =
      payerRaw === 'BRAND_ADDED' || payerRaw === 'SPLIT' ? payerRaw : 'CREATOR_DEDUCTED';
    const autoRelease = readSettingNumber(settingMap, 'payments.auto_release_days', 7);
    const holdDays = readSettingNumber(settingMap, 'platform.payout.escrow_hold_days', 0);
    const minPaise = readSettingNumber(settingMap, 'platform.payout.min_amount_paise', 10000);
    const autoApproveMaxPaise = readSettingNumber(settingMap, 'payments.auto_approve_max_paise', 0);
    const dualPaise = readSettingNumber(
      settingMap,
      'platform.payout.dual_approval_threshold_paise',
      0,
    );
    const tdsBps = readSettingNumber(settingMap, 'platform.tax.tds_on_payout_bps', 0);

    return {
      commissionPercent: (commBps / 100).toString(),
      gstPercent: (gstBps / 100).toString(),
      payerMode,
      autoReleaseDays: String(autoRelease),
      holdDays: String(holdDays),
      minWithdrawalRupees: (minPaise / 100).toString(),
      autoApproveMaxRupees: (autoApproveMaxPaise / 100).toString(),
      dualApprovalThresholdRupees: (dualPaise / 100).toString(),
      tdsPercent: (tdsBps / 100).toString(),
    };
  }, [settingMap]);

  const [form, setForm] = useState<RuleValues>(initialValues);
  const [reason, setReason] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  useEffect(() => {
    setForm(initialValues);
  }, [initialValues]);

  const commissionBps = Math.max(0, Math.round((Number(form.commissionPercent) || 0) * 100));
  const gstBps = Math.max(0, Math.round((Number(form.gstPercent) || 0) * 100));
  const tdsBps = Math.max(0, Math.round((Number(form.tdsPercent) || 0) * 100));
  const dualThresholdPaise = Math.max(
    0,
    Math.round((Number(form.dualApprovalThresholdRupees) || 0) * 100),
  );

  const preview10k = calculateCommissionBreakdown({
    projectAmountPaise: 1_000_000,
    commissionBps,
    gstOnCommissionBps: gstBps,
    payerMode: form.payerMode,
  });
  const payout10k = calculatePayoutNetBreakdown({
    grossAmountPaise: preview10k.creatorNetReceivablePaise,
    tdsBps,
    dualApprovalThresholdPaise: dualThresholdPaise,
  });

  const preview20k = calculateCommissionBreakdown({
    projectAmountPaise: 2_000_000,
    commissionBps,
    gstOnCommissionBps: gstBps,
    payerMode: form.payerMode,
  });
  const payout20k = calculatePayoutNetBreakdown({
    grossAmountPaise: preview20k.creatorNetReceivablePaise,
    tdsBps,
    dualApprovalThresholdPaise: dualThresholdPaise,
  });

  const handleSaveRules = async () => {
    setSaveError(null);
    setSaveSuccess(null);

    if (reason.trim().length < 3) {
      setSaveError('Mandatory audit justification (at least 3 characters) is required.');
      return;
    }

    const desiredEntries: Array<[string, number | string]> = [
      ['platform.commission.default_bps', commissionBps],
      ['platform.tax.gst_on_commission_bps', gstBps],
      ['platform.commission.payer_mode', form.payerMode],
      ['payments.auto_release_days', Math.max(0, Math.trunc(Number(form.autoReleaseDays) || 0))],
      ['platform.payout.escrow_hold_days', Math.max(0, Math.trunc(Number(form.holdDays) || 0))],
      [
        'platform.payout.min_amount_paise',
        Math.max(100, Math.round((Number(form.minWithdrawalRupees) || 0) * 100)),
      ],
      [
        'payments.auto_approve_max_paise',
        Math.max(0, Math.round((Number(form.autoApproveMaxRupees) || 0) * 100)),
      ],
      ['platform.payout.dual_approval_threshold_paise', dualThresholdPaise],
      ['platform.tax.tds_on_payout_bps', tdsBps],
    ];

    const changed = desiredEntries.filter(([key, nextVal]) => {
      if (!settingMap.has(key)) return false;
      return settingMap.get(key) !== nextVal;
    });

    if (changed.length === 0) {
      setSaveError('No rule values changed compared to live configuration.');
      return;
    }

    setIsSaving(true);
    try {
      for (const [key, val] of changed) {
        await apiClient.patch(`/api/v1/admin/config/${encodeURIComponent(key)}`, {
          value: val,
          reason: reason.trim(),
        });
      }
      setReason('');
      setSaveSuccess(`Updated ${changed.length} rule(s) with PlatformSettingAudit history.`);
      await onSaved();
    } catch (err) {
      setSaveError(parseAdminApiError(err, 'Failed to save commission & payout rules.').detail);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminCard padding="md">
      <AdminCardHeader
        title="Commission & Payout Rules"
        subtitle="Update dynamic fee take-rates, escrow release windows, TDS withholding, and dual-approval limits with full audit versioning."
        action={
          <PermissionGate permission="settings.manage">
            <AdminButton
              variant="primary"
              size="sm"
              loading={isSaving}
              icon={<Save className="w-3.5 h-3.5" />}
              onClick={handleSaveRules}
            >
              Save Rule Changes
            </AdminButton>
          </PermissionGate>
        }
      />

      {saveError && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FBE9E7] border border-[#F6C4C0] px-3.5 py-2.5 text-xs font-bold text-[#D8483C]"
        >
          {saveError}
        </div>
      )}
      {saveSuccess && (
        <div
          role="status"
          className="mb-4 rounded-xl bg-[#E6F4EC] border border-[#BEE4D0] px-3.5 py-2.5 text-xs font-bold text-[#2E9E6B]"
        >
          {saveSuccess}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          <RuleField
            label="Commission (%)"
            settingKey="platform.commission.default_bps"
            value={form.commissionPercent}
            onChange={(v) => setForm((p) => ({ ...p, commissionPercent: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('platform.commission.default_bps')}
          />
          <RuleField
            label="GST on Commission (%)"
            settingKey="platform.tax.gst_on_commission_bps"
            value={form.gstPercent}
            onChange={(v) => setForm((p) => ({ ...p, gstPercent: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('platform.tax.gst_on_commission_bps')}
          />
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-[#14110F]">Payer Mode</label>
              {settingMap.has('platform.commission.payer_mode') && (
                <button
                  type="button"
                  onClick={() => onInspectHistory('platform.commission.payer_mode')}
                  className="text-[#6F675E] hover:text-[#14110F]"
                  title="Inspect audit history"
                >
                  <History className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <AdminSelect
              value={form.payerMode}
              onChange={(e) =>
                setForm((p) => ({ ...p, payerMode: e.target.value as CommissionPayerMode }))
              }
              options={[
                { label: 'Creator Deducted', value: 'CREATOR_DEDUCTED' },
                { label: 'Brand Added', value: 'BRAND_ADDED' },
                { label: 'Split 50 / 50', value: 'SPLIT' },
              ]}
            />
          </div>

          <RuleField
            label="Auto-Release Days"
            settingKey="payments.auto_release_days"
            value={form.autoReleaseDays}
            onChange={(v) => setForm((p) => ({ ...p, autoReleaseDays: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('payments.auto_release_days')}
          />
          <RuleField
            label="Payout Hold Days"
            settingKey="platform.payout.escrow_hold_days"
            value={form.holdDays}
            onChange={(v) => setForm((p) => ({ ...p, holdDays: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('platform.payout.escrow_hold_days')}
          />
          <RuleField
            label="Min Withdrawal (₹)"
            settingKey="platform.payout.min_amount_paise"
            value={form.minWithdrawalRupees}
            onChange={(v) => setForm((p) => ({ ...p, minWithdrawalRupees: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('platform.payout.min_amount_paise')}
          />

          <RuleField
            label="Auto-Approve Max (₹)"
            settingKey="payments.auto_approve_max_paise"
            value={form.autoApproveMaxRupees}
            onChange={(v) => setForm((p) => ({ ...p, autoApproveMaxRupees: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('payments.auto_approve_max_paise')}
          />
          <RuleField
            label="Dual-Approval Above (₹)"
            settingKey="platform.payout.dual_approval_threshold_paise"
            value={form.dualApprovalThresholdRupees}
            onChange={(v) => setForm((p) => ({ ...p, dualApprovalThresholdRupees: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('platform.payout.dual_approval_threshold_paise')}
          />
          <RuleField
            label="Payout TDS (%)"
            settingKey="platform.tax.tds_on_payout_bps"
            value={form.tdsPercent}
            onChange={(v) => setForm((p) => ({ ...p, tdsPercent: v }))}
            onInspectHistory={onInspectHistory}
            hasKey={settingMap.has('platform.tax.tds_on_payout_bps')}
          />

          <div className="sm:col-span-2 md:col-span-3">
            <AdminInput
              label="Mandatory Audit Justification *"
              placeholder="e.g. Updated creator commission & TDS schedule per finance sign-off"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        </div>

        {/* Live ₹10,000 / ₹20,000 Preview Calculator */}
        <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#14110F]">
              Live Quote Preview
            </h4>
            <span className="text-[10px] font-mono-code text-[#6F675E]">{form.payerMode}</span>
          </div>

          {[
            { label: '₹10,000 Deal', comm: preview10k, pay: payout10k },
            { label: '₹20,000 Deal', comm: preview20k, pay: payout20k },
          ].map(({ label, comm, pay }) => (
            <div
              key={label}
              className="rounded-xl bg-white border border-[#E7E0D5] p-3 text-xs space-y-1 tabular-nums"
            >
              <div className="font-extrabold text-[#14110F]">{label}</div>
              <div className="flex justify-between text-[#6F675E]">
                <span>Brand Pays</span>
                <span className="font-mono-code font-bold text-[#14110F]">
                  {formatInrFromPaise(comm.brandTotalPayablePaise)}
                </span>
              </div>
              <div className="flex justify-between text-[#6F675E]">
                <span>Commission + GST</span>
                <span className="font-mono-code">
                  {formatInrFromPaise(comm.platformFeePaise + comm.gstOnFeePaise)}
                </span>
              </div>
              <div className="flex justify-between text-[#6F675E]">
                <span>TDS Withheld</span>
                <span className="font-mono-code">{formatInrFromPaise(pay.tdsPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-[#EFE9DF] pt-1 font-bold text-[#2E9E6B]">
                <span>Creator Net</span>
                <span className="font-mono-code">{formatInrFromPaise(pay.netPayablePaise)}</span>
              </div>
            </div>
          ))}

          <p className="text-[10px] text-[#6F675E]">
            Managing {RULE_KEYS.filter((k) => settingMap.has(k)).length} of {RULE_KEYS.length}{' '}
            seeded monetization keys.
          </p>
        </div>
      </div>
    </AdminCard>
  );
}

function RuleField({
  label,
  settingKey,
  value,
  onChange,
  onInspectHistory,
  hasKey,
}: {
  label: string;
  settingKey: string;
  value: string;
  onChange: (next: string) => void;
  onInspectHistory: (key: string) => void;
  hasKey: boolean;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-bold text-[#14110F]">{label}</label>
        {hasKey && (
          <button
            type="button"
            onClick={() => onInspectHistory(settingKey)}
            className="text-[#6F675E] hover:text-[#14110F]"
            title={`View ${settingKey} audit history`}
          >
            <History className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <AdminInput
        type="number"
        min="0"
        step="any"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
