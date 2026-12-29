'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { AdminCard } from '../../../components/admin/ui/AdminCard';
import { AdminTable, Column } from '../../../components/admin/ui/AdminTable';
import { AdminBadge } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminModal } from '../../../components/admin/ui/AdminModal';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { CommissionPayoutRulesPanel } from '../../../components/admin/CommissionPayoutRulesPanel';
import { apiClient } from '../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import {
  adminMonetizationService,
  formatBpsAsPercent,
  formatInrFromPaise,
  type PaymentQuoteResponse,
} from '../../../lib/admin-monetization-service';
import type {
  PlatformSettingResponse,
  PlatformSettingAuditResponse,
} from '@creatorconnect/contracts';

const QUOTE_PREVIEW_AMOUNT_PAISE = 2_000_000; // ₹20,000 benchmark

export default function AdminConfigPage() {
  const [settings, setSettings] = useState<PlatformSettingResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);

  // Edit Modal State
  const [editingSetting, setEditingSetting] = useState<PlatformSettingResponse | null>(null);
  const [editValueStr, setEditValueStr] = useState('');
  const [editReason, setEditReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // History State
  const [historyKey, setHistoryKey] = useState<string | null>(null);
  const [historyList, setHistoryList] = useState<PlatformSettingAuditResponse[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Live Backend Quote State
  const [liveQuote, setLiveQuote] = useState<PaymentQuoteResponse | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);

  const fetchLiveQuote = useCallback(async (customBps?: number) => {
    setQuoteLoading(true);
    try {
      const q = await adminMonetizationService.getPaymentQuote(
        QUOTE_PREVIEW_AMOUNT_PAISE,
        customBps,
      );
      setLiveQuote(q);
    } catch {
      // Leave previous quote intact if quote endpoint fails
    } finally {
      setQuoteLoading(false);
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const data = await apiClient.get<PlatformSettingResponse[]>('/api/v1/admin/settings');
      const rows = Array.isArray(data) ? data : [];
      setSettings(rows);
    } catch (err) {
      setSettings([]);
      setFetchError(
        parseAdminApiError(err, 'Failed to retrieve platform configuration parameters.'),
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    void fetchLiveQuote();
  }, [fetchLiveQuote, fetchSettings]);

  const handleOpenEdit = (setting: PlatformSettingResponse) => {
    setEditingSetting(setting);
    setEditValueStr(JSON.stringify(setting.value));
    setEditReason('');
    setErrorMsg(null);
  };

  const handleOpenHistory = async (key: string) => {
    setHistoryKey(key);
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const data = await apiClient.get<PlatformSettingAuditResponse[]>(
        `/api/v1/admin/settings/${key}/history`,
      );
      setHistoryList(Array.isArray(data) ? data : []);
    } catch (err) {
      setHistoryList([]);
      setHistoryError(parseAdminApiError(err, 'Failed to load setting version history.').detail);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleSaveSetting = async () => {
    if (!editingSetting) return;
    if (editReason.trim().length < 3) {
      setErrorMsg('Mandatory audit justification (at least 3 characters) is required.');
      return;
    }

    let parsedVal: any;
    try {
      parsedVal = JSON.parse(editValueStr);
    } catch {
      setErrorMsg('Value must be valid JSON (e.g. number, boolean, string, or object).');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await apiClient.post(`/api/v1/admin/settings/${editingSetting.key}`, {
        value: parsedVal,
        reason: editReason.trim(),
      });

      setEditingSetting(null);
      await fetchSettings();
    } catch (err: unknown) {
      setErrorMsg(parseAdminApiError(err, 'Failed to update setting.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRollback = async (key: string, targetVersion: number) => {
    setHistoryError(null);
    try {
      await apiClient.post(`/api/v1/admin/settings/${key}/rollback`, {
        targetVersion,
        reason: `Rolled back to version ${targetVersion} via Admin Console`,
      });
      setHistoryKey(null);
      await fetchSettings();
    } catch (err: unknown) {
      setHistoryError(parseAdminApiError(err, 'Rollback failed.').detail);
    }
  };

  const columns: Column<PlatformSettingResponse>[] = [
    {
      key: 'key',
      header: 'Parameter Key & Purpose',
      render: (row) => (
        <div className="flex flex-col max-w-md">
          <span className="font-bold text-[#14110F] font-mono-code text-xs">{row.key}</span>
          <span className="text-xs text-[#6F675E] mt-0.5">
            {row.description || 'Dynamic operational configuration'}
          </span>
        </div>
      ),
    },
    {
      key: 'value',
      header: 'Active Value',
      render: (row) => (
        <span className="font-mono-code font-bold text-xs bg-[#FAF6EF] border border-[#E7E0D5] px-2.5 py-1 rounded-lg text-[#14110F]">
          {JSON.stringify(row.value)}
        </span>
      ),
    },
    {
      key: 'version',
      header: 'Version',
      render: (row) => (
        <AdminBadge variant="neutral" size="sm">
          v{row.version}
        </AdminBadge>
      ),
    },
    {
      key: 'updatedAt',
      header: 'Last Modified',
      render: (row) => (
        <span className="text-xs text-[#6F675E]">
          {new Date(row.updatedAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Governance',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <button
            onClick={() => handleOpenHistory(row.key)}
            className="p-1.5 rounded-lg text-[#6F675E] hover:text-[#14110F] hover:bg-[#F2ECE1] transition-colors"
            title="Inspect version history & rollbacks"
          >
            <History className="w-4 h-4" />
          </button>
          <PermissionGate permission="settings.manage">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => handleOpenEdit(row)}
              className="text-xs"
            >
              Update Value
            </AdminButton>
          </PermissionGate>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 font-sans-body">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
            Platform Configuration & Feature Switches
          </h1>
          <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
            Dynamic operational switches, fee take-rates, and escrow timing parameters with
            immutable versioning.
          </p>
        </div>

        <AdminButton
          variant="outline"
          size="sm"
          onClick={fetchSettings}
          loading={isLoading}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh
        </AdminButton>
      </div>

      {/* Commission & Payout Rules */}
      {!isLoading && settings.length > 0 && (
        <CommissionPayoutRulesPanel
          settings={settings}
          onSaved={async () => {
            await Promise.all([fetchSettings(), fetchLiveQuote()]);
          }}
          onInspectHistory={handleOpenHistory}
        />
      )}

      {/* Table */}
      {fetchError && <AdminErrorBanner error={fetchError} onRetry={fetchSettings} />}

      {/* Live ₹20,000 Quote Preview Card */}
      <AdminCard className="p-5 bg-[#FDFBF7]">
        <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#EFE9DF]">
          <div>
            <h2 className="text-sm font-extrabold text-[#14110F]">
              Live ₹20,000 Escrow Quote Preview
            </h2>
            <p className="text-[11px] text-[#6F675E]">
              Calculated directly via <code className="font-mono-code">/api/v1/payments/quote</code>
            </p>
          </div>
          <AdminButton
            variant="ghost"
            size="sm"
            loading={quoteLoading}
            onClick={() => void fetchLiveQuote()}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Sync
          </AdminButton>
        </div>

        {liveQuote ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white border border-[#E7E0D5]">
              <span className="text-[#6F675E] block">Base Milestone</span>
              <span className="text-sm font-extrabold text-[#14110F] tabular-nums">
                {formatInrFromPaise(liveQuote.projectAmountPaise)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white border border-[#E7E0D5]">
              <span className="text-[#6F675E] block">
                Fee ({formatBpsAsPercent(liveQuote.commissionBps)} · {liveQuote.commissionPayerMode}
                )
              </span>
              <span className="text-sm font-extrabold text-[#14110F] tabular-nums">
                {formatInrFromPaise(liveQuote.platformFeePaise)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white border border-[#E7E0D5]">
              <span className="text-[#6F675E] block">
                GST ({formatBpsAsPercent(liveQuote.gstOnCommissionBps)})
              </span>
              <span className="text-sm font-extrabold text-[#14110F] tabular-nums">
                {formatInrFromPaise(liveQuote.gstOnFeePaise)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white border border-[#E7E0D5]">
              <span className="text-[#6F675E] block">Brand Total Payable</span>
              <span className="text-sm font-extrabold text-[#14110F] tabular-nums">
                {formatInrFromPaise(liveQuote.brandTotalPayablePaise)}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-white border border-[#BEE4D0]">
              <span className="text-[#2E9E6B] font-bold block">Creator Net Receivable</span>
              <span className="text-sm font-extrabold text-[#2E9E6B] tabular-nums">
                {formatInrFromPaise(liveQuote.creatorNetReceivablePaise)}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#6F675E] py-3">
            {quoteLoading ? 'Calculating quote from backend...' : 'Live quote unavailable.'}
          </p>
        )}
      </AdminCard>

      <AdminTable columns={columns} data={settings} isLoading={isLoading} />

      {/* Update Modal */}
      <AdminModal
        isOpen={Boolean(editingSetting)}
        onClose={() => setEditingSetting(null)}
        title="Update Platform Setting"
        subtitle={`Key: ${editingSetting?.key} (Current: v${editingSetting?.version})`}
        footer={
          <>
            <AdminButton variant="outline" size="sm" onClick={() => setEditingSetting(null)}>
              Cancel
            </AdminButton>
            <AdminButton
              variant="primary"
              size="sm"
              loading={isSubmitting}
              onClick={handleSaveSetting}
            >
              Save New Version
            </AdminButton>
          </>
        }
      >
        <div className="space-y-4">
          {errorMsg && (
            <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-[#14110F] block mb-1.5">
              JSON Parameter Value <span className="text-[#D8483C]">*</span>
            </label>
            <textarea
              className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm font-mono-code focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
              rows={3}
              value={editValueStr}
              onChange={(e) => setEditValueStr(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="text-xs font-bold text-[#14110F] block mb-1.5">
              Change Justification <span className="text-[#D8483C]">*</span>
            </label>
            <textarea
              className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
              rows={2}
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="e.g. Approved fee schedule update following quarterly board review..."
              required
            />
          </div>
        </div>
      </AdminModal>

      {/* History Modal */}
      <AdminModal
        isOpen={Boolean(historyKey)}
        onClose={() => setHistoryKey(null)}
        title="Setting Version History"
        subtitle={`Key: ${historyKey}`}
        footer={
          <AdminButton variant="outline" size="sm" onClick={() => setHistoryKey(null)}>
            Close
          </AdminButton>
        }
      >
        <div className="space-y-3">
          {historyError && (
            <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
              {historyError}
            </div>
          )}
          {isLoadingHistory ? (
            <div className="py-8 text-center text-xs text-[#6F675E]">Loading audit log...</div>
          ) : historyList.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6F675E]">
              No previous versions recorded. Current version is initial baseline.
            </div>
          ) : (
            historyList.map((h, idx) => (
              <div
                key={h.id || idx}
                className="p-3.5 rounded-xl bg-[#FAF6EF] border border-[#E7E0D5] flex items-center justify-between text-xs"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#14110F]">v{h.version}</span>
                    <span className="text-[#6F675E]">Changed: {JSON.stringify(h.newValue)}</span>
                  </div>
                  <p className="text-[11px] text-[#A39A8F] mt-0.5">
                    {h.reason || 'No reason provided'}
                  </p>
                </div>
                <PermissionGate permission="settings.manage">
                  <button
                    onClick={() => handleRollback(historyKey!, h.version)}
                    className="btn-pill btn-pill-outline text-xs px-3 py-1 font-bold"
                  >
                    Rollback
                  </button>
                </PermissionGate>
              </div>
            ))
          )}
        </div>
      </AdminModal>
    </div>
  );
}
