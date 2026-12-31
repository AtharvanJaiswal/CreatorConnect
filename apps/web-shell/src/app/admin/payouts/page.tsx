'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Landmark,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  User,
  XCircle,
} from 'lucide-react';
import { escapeCsvCell } from '@creatorconnect/utils';
import type {
  AdminPayoutSummaryResponse,
  PayoutAccountResponse,
  PayoutRequestResponse,
  PayoutStatus,
} from '@creatorconnect/contracts';
import {
  adminMonetizationService,
  type AdminPayoutAccountDetailResponse,
} from '../../../lib/admin-monetization-service';
import { AdminCard, AdminCardHeader } from '../../../components/admin/ui/AdminCard';
import { AdminTable, type Column } from '../../../components/admin/ui/AdminTable';
import { AdminBadge, type AdminBadgeVariant } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminModal } from '../../../components/admin/ui/AdminModal';
import { AdminInput, AdminSelect } from '../../../components/admin/ui/AdminInput';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { apiClient, ApiError } from '../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import { useAuth } from '../../../providers/auth-provider';
import { formatInrFromPaise } from '../../../lib/monetization/money-math';

type PayoutTab = 'queue' | 'kyc' | 'history';

const QUEUE_STATUSES = new Set<PayoutStatus>([
  'PENDING_REVIEW',
  'APPROVED_STAGE_1',
  'APPROVED_STAGE_2',
  'QUEUED',
  'PROCESSING',
  'FAILED',
]);

const HISTORY_STATUSES = new Set<PayoutStatus>(['PROCESSED', 'REVERSED', 'CANCELLED']);

function getStatusVariant(status: string): AdminBadgeVariant {
  switch (status) {
    case 'PROCESSED':
    case 'VERIFIED':
      return 'success';
    case 'APPROVED_STAGE_1':
    case 'APPROVED_STAGE_2':
    case 'QUEUED':
    case 'PROCESSING':
      return 'info';
    case 'PENDING_REVIEW':
    case 'PENDING':
      return 'warning';
    case 'FAILED':
    case 'REVERSED':
    case 'REJECTED':
    case 'CANCELLED':
      return 'danger';
    default:
      return 'neutral';
  }
}

export default function AdminPayoutsPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<PayoutTab>('queue');

  const [summary, setSummary] = useState<AdminPayoutSummaryResponse | null>(null);
  const [requests, setRequests] = useState<PayoutRequestResponse[]>([]);
  const [accounts, setAccounts] = useState<PayoutAccountResponse[]>([]);
  const [kycStatusFilter, setKycStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [rejectModalTarget, setRejectModalTarget] = useState<{
    kind: 'payout' | 'account';
    id: string;
    label: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [selectedAccount, setSelectedAccount] = useState<PayoutAccountResponse | null>(null);
  const [selectedAccountDetail, setSelectedAccountDetail] =
    useState<AdminPayoutAccountDetailResponse | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<AdminErrorState | null>(null);
  const [detailEndpointUnavailable, setDetailEndpointUnavailable] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const detailRequestSeqRef = useRef(0);

  const closeAccountDetails = useCallback(() => {
    detailRequestSeqRef.current += 1;
    setSelectedAccount(null);
    setSelectedAccountDetail(null);
    setIsLoadingDetail(false);
    setDetailError(null);
    setDetailEndpointUnavailable(false);
    setCopiedField(null);
  }, []);

  const openAccountDetails = useCallback(async (account: PayoutAccountResponse) => {
    const reqSeq = ++detailRequestSeqRef.current;
    setSelectedAccount(account);
    setSelectedAccountDetail(null);
    setDetailError(null);
    setDetailEndpointUnavailable(false);
    setCopiedField(null);
    setIsLoadingDetail(true);

    try {
      const detail = await adminMonetizationService.getPayoutAccountDetails(account.id);
      if (detailRequestSeqRef.current !== reqSeq) return;
      setSelectedAccountDetail(detail);
    } catch (err) {
      if (detailRequestSeqRef.current !== reqSeq) return;
      if (err instanceof ApiError && (err.status === 404 || err.status === 405)) {
        // Backend /accounts/:id/details endpoint is not yet registered; fall back cleanly to list fields.
        setDetailEndpointUnavailable(true);
      } else {
        setDetailError(
          parseAdminApiError(err, 'Unable to load extended bank/UPI details for this account.'),
        );
      }
    } finally {
      if (detailRequestSeqRef.current === reqSeq) {
        setIsLoadingDetail(false);
      }
    }
  }, []);

  const handleCopyField = useCallback(
    async (fieldKey: string, value: string | null | undefined) => {
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        setCopiedField(fieldKey);
        window.setTimeout(() => {
          setCopiedField((prev) => (prev === fieldKey ? null : prev));
        }, 1800);
      } catch {
        setActionError('Clipboard write failed in this browser session.');
      }
    },
    [],
  );

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const [summaryRes, reqRes, accRes] = await Promise.all([
        apiClient.get<AdminPayoutSummaryResponse>('/api/v1/admin/payouts/summary'),
        apiClient.get<PayoutRequestResponse[]>('/api/v1/admin/payouts'),
        apiClient.get<PayoutAccountResponse[]>(
          kycStatusFilter === 'ALL'
            ? '/api/v1/admin/payouts/accounts'
            : `/api/v1/admin/payouts/accounts?status=${encodeURIComponent(kycStatusFilter)}`,
        ),
      ]);
      setSummary(summaryRes);
      setRequests(Array.isArray(reqRes) ? reqRes : []);
      setAccounts(Array.isArray(accRes) ? accRes : []);
    } catch (err) {
      setFetchError(parseAdminApiError(err, 'Failed to load payout queue and KYC accounts.'));
    } finally {
      setIsLoading(false);
    }
  }, [kycStatusFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const queueRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests
      .filter((r) => QUEUE_STATUSES.has(r.status))
      .filter((r) => {
        if (!q) return true;
        return (
          r.id.toLowerCase().includes(q) ||
          (r.creatorEmail || '').toLowerCase().includes(q) ||
          (r.creatorName || '').toLowerCase().includes(q) ||
          (r.razorpayPayoutId || '').toLowerCase().includes(q)
        );
      });
  }, [requests, search]);

  const historyRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests
      .filter((r) => HISTORY_STATUSES.has(r.status))
      .filter((r) => {
        if (!q) return true;
        return (
          r.id.toLowerCase().includes(q) ||
          (r.creatorEmail || '').toLowerCase().includes(q) ||
          (r.creatorName || '').toLowerCase().includes(q) ||
          (r.utr || '').toLowerCase().includes(q)
        );
      });
  }, [requests, search]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.id.toLowerCase().includes(q) ||
        a.userId.toLowerCase().includes(q) ||
        a.accountHolderName.toLowerCase().includes(q) ||
        (a.creatorEmail || '').toLowerCase().includes(q) ||
        (a.creatorName || '').toLowerCase().includes(q) ||
        (a.maskedAccountNumber || '').toLowerCase().includes(q) ||
        (a.ifscCode || '').toLowerCase().includes(q) ||
        (a.maskedVpa || '').toLowerCase().includes(q) ||
        (a.razorpayContactId || '').toLowerCase().includes(q) ||
        (a.razorpayFundAccountId || '').toLowerCase().includes(q),
    );
  }, [accounts, search]);

  const runPayoutAction = async (
    id: string,
    endpoint: string,
    successMessage: string,
    body?: Record<string, unknown>,
  ) => {
    setBusyId(id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiClient.post(endpoint, body);
      setActionSuccess(successMessage);
      await loadAll();
    } catch (err) {
      setActionError(parseAdminApiError(err, 'Payout action failed.').detail);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectModalTarget) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      setActionError('Please enter a rejection reason of at least 3 characters.');
      return;
    }

    const target = rejectModalTarget;
    setRejectModalTarget(null);
    setRejectReason('');

    if (target.kind === 'payout') {
      await runPayoutAction(
        target.id,
        `/api/v1/admin/payouts/${target.id}/reject`,
        'Payout request rejected and cancelled.',
        { reason },
      );
    } else {
      await runPayoutAction(
        target.id,
        `/api/v1/admin/payouts/accounts/${target.id}/verify`,
        'Payout KYC account rejected.',
        { decision: 'REJECTED', rejectionReason: reason },
      );
    }
  };

  const handleExportHistoryCsv = () => {
    const headers = [
      'Payout ID',
      'Creator Name',
      'Creator Email',
      'Mode',
      'Gross INR',
      'Fee INR',
      'TDS INR',
      'Net INR',
      'Status',
      'UTR',
      'Razorpay Payout ID',
      'Requested At',
      'Processed At',
    ];
    const lines = [
      headers.map((h) => escapeCsvCell(h)).join(','),
      ...historyRows.map((row) =>
        [
          row.id,
          row.creatorName || '',
          row.creatorEmail || row.userId,
          row.mode,
          (row.grossAmountPaise / 100).toFixed(2),
          (row.payoutFeePaise / 100).toFixed(2),
          (row.tdsPaise / 100).toFixed(2),
          (row.netAmountPaise / 100).toFixed(2),
          row.status,
          row.utr || '',
          row.razorpayPayoutId || '',
          row.requestedAt,
          row.processedAt || '',
        ]
          .map((cell) => escapeCsvCell(String(cell)))
          .join(','),
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `creatorconnect-payout-history-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const payoutColumns = (isHistory: boolean): Column<PayoutRequestResponse>[] => [
    {
      key: 'creator',
      header: 'Creator & Request',
      render: (row) => (
        <div className="flex flex-col min-w-[180px]">
          <span className="font-bold text-[#14110F] text-xs">
            {row.creatorName || row.creatorEmail || row.userId}
          </span>
          {row.creatorEmail && (
            <span className="text-[11px] text-[#6F675E]">{row.creatorEmail}</span>
          )}
          <span className="font-mono-code text-[10px] text-[#A39A8F] mt-0.5">{row.id}</span>
        </div>
      ),
    },
    {
      key: 'amounts',
      header: 'Amounts & Mode',
      render: (row) => (
        <div className="flex flex-col font-mono-code">
          <span className="font-bold text-[#14110F] text-xs tabular-nums">
            Net {formatInrFromPaise(row.netAmountPaise)} · {row.mode}
          </span>
          <span className="text-[10px] text-[#6F675E] tabular-nums">
            Gross {formatInrFromPaise(row.grossAmountPaise)} · Fee{' '}
            {formatInrFromPaise(row.payoutFeePaise)} · TDS {formatInrFromPaise(row.tdsPaise)}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status & Audit',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <AdminBadge variant={getStatusVariant(row.status)} size="sm" dot>
            {row.status}
          </AdminBadge>
          {row.utr && (
            <span className="font-mono-code text-[10px] text-[#2E9E6B] font-semibold">
              UTR: {row.utr}
            </span>
          )}
          {row.failureReason && (
            <span className="text-[10px] text-[#D8483C] max-w-[220px] truncate">
              {row.failureReason}
            </span>
          )}
          {row.rejectionReason && (
            <span className="text-[10px] text-[#D8483C] max-w-[220px] truncate">
              Rejected: {row.rejectionReason}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'timestamp',
      header: isHistory ? 'Settled / Updated' : 'Requested',
      render: (row) => (
        <span className="text-xs text-[#6F675E] whitespace-nowrap">
          {new Date(row.processedAt || row.requestedAt).toLocaleString()}
        </span>
      ),
    },
    ...(isHistory
      ? []
      : [
          {
            key: 'actions',
            header: 'Dual Control Actions',
            headerClassName: 'text-right',
            className: 'text-right',
            render: (row: PayoutRequestResponse) => {
              const isSelfApprover = Boolean(
                row.approver1AdminId && user?.id && row.approver1AdminId === user.id,
              );
              const isBusy = busyId === row.id;

              return (
                <PermissionGate permission="payouts.approve">
                  <div className="flex items-center justify-end flex-wrap gap-1.5">
                    {row.status === 'PENDING_REVIEW' && (
                      <AdminButton
                        size="sm"
                        variant="outline"
                        loading={isBusy}
                        onClick={() =>
                          runPayoutAction(
                            row.id,
                            `/api/v1/admin/payouts/${row.id}/approve-stage-1`,
                            'Stage 1 approval recorded. Awaiting second Finance Admin signoff.',
                          )
                        }
                      >
                        Approve Stage 1
                      </AdminButton>
                    )}

                    {(row.status === 'PENDING_REVIEW' || row.status === 'APPROVED_STAGE_1') && (
                      <span
                        title={
                          isSelfApprover
                            ? 'Dual control: Stage 2 must be approved by a different Finance or Super Admin than Stage 1.'
                            : 'Approve Stage 2 and dispatch payout to RazorpayX'
                        }
                      >
                        <AdminButton
                          size="sm"
                          variant="primary"
                          disabled={isSelfApprover}
                          loading={isBusy}
                          onClick={() =>
                            runPayoutAction(
                              row.id,
                              `/api/v1/admin/payouts/${row.id}/approve-stage-2`,
                              'Payout Stage 2 approved and dispatched.',
                            )
                          }
                        >
                          {isSelfApprover ? '2nd Admin Required' : 'Approve & Dispatch'}
                        </AdminButton>
                      </span>
                    )}

                    {(row.status === 'PENDING_REVIEW' || row.status === 'APPROVED_STAGE_1') && (
                      <AdminButton
                        size="sm"
                        variant="danger"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectReason('');
                          setRejectModalTarget({
                            kind: 'payout',
                            id: row.id,
                            label: `${row.creatorEmail || row.userId} (${formatInrFromPaise(row.grossAmountPaise)})`,
                          });
                        }}
                      >
                        Reject
                      </AdminButton>
                    )}

                    {(row.status === 'QUEUED' || row.status === 'PROCESSING') && (
                      <AdminButton
                        size="sm"
                        variant="dark"
                        loading={isBusy}
                        onClick={() =>
                          runPayoutAction(
                            row.id,
                            `/api/v1/admin/payouts/${row.id}/reconcile`,
                            'Reconciliation poll completed.',
                          )
                        }
                      >
                        Reconcile
                      </AdminButton>
                    )}

                    {row.status === 'FAILED' && (
                      <AdminButton
                        size="sm"
                        variant="outline"
                        loading={isBusy}
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                        onClick={() =>
                          runPayoutAction(
                            row.id,
                            `/api/v1/admin/payouts/${row.id}/retry`,
                            'Failed payout reset to Pending Review queue.',
                          )
                        }
                      >
                        Retry
                      </AdminButton>
                    )}
                  </div>
                </PermissionGate>
              );
            },
          },
        ]),
  ];

  const kycColumns: Column<PayoutAccountResponse>[] = [
    {
      key: 'holder',
      header: 'Holder & Creator',
      render: (row) => (
        <div className="flex flex-col group">
          <span className="font-bold text-[#14110F] text-xs group-hover:underline underline-offset-2">
            {row.accountHolderName}
          </span>
          {row.creatorEmail && (
            <span className="text-[11px] text-[#6F675E]">{row.creatorEmail}</span>
          )}
          <span className="font-mono-code text-[10px] text-[#A39A8F] group-hover:text-[#14110F] transition-colors">
            {row.accountType} · Click row to inspect KYC
          </span>
        </div>
      ),
    },
    {
      key: 'masked',
      header: 'Account / UPI Destination',
      render: (row) => (
        <div className="flex flex-col font-mono-code text-xs group">
          {row.accountType === 'BANK_ACCOUNT' ? (
            <>
              <span className="font-bold text-[#14110F] group-hover:underline underline-offset-2">
                {row.maskedAccountNumber || 'Not provided'}
              </span>
              <span className="text-[10px] text-[#6F675E]">
                IFSC: {row.ifscCode || 'Not provided'}
                {row.maskedPanNumber ? ` · PAN: ${row.maskedPanNumber}` : ''}
              </span>
            </>
          ) : (
            <>
              <span className="font-bold text-[#14110F] group-hover:underline underline-offset-2">
                {row.maskedVpa || 'Not provided'}
              </span>
              {row.maskedPanNumber && (
                <span className="text-[10px] text-[#6F675E]">PAN: {row.maskedPanNumber}</span>
              )}
            </>
          )}
        </div>
      ),
    },
    {
      key: 'razorpay',
      header: 'RazorpayX Linking',
      render: (row) => (
        <div className="flex flex-col font-mono-code text-[10px] text-[#6F675E]">
          <span>Contact: {row.razorpayContactId || 'Pending'}</span>
          <span>Fund Acc: {row.razorpayFundAccountId || 'Pending'}</span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'KYC Status',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <AdminBadge variant={getStatusVariant(row.verificationStatus)} size="sm" dot>
            {row.verificationStatus}
          </AdminBadge>
          {row.rejectionReason && (
            <span className="text-[10px] text-[#D8483C] max-w-[200px] truncate">
              {row.rejectionReason}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Verification',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <PermissionGate permission="payouts.verify">
          <div
            className="flex items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            {row.verificationStatus !== 'VERIFIED' && (
              <AdminButton
                size="sm"
                variant="primary"
                loading={busyId === row.id}
                icon={<ShieldCheck className="w-3.5 h-3.5" />}
                onClick={(e) => {
                  e.stopPropagation();
                  void runPayoutAction(
                    row.id,
                    `/api/v1/admin/payouts/accounts/${row.id}/verify`,
                    'Payout account verified and linked to RazorpayX.',
                    { decision: 'VERIFIED' },
                  );
                }}
              >
                Verify KYC
              </AdminButton>
            )}
            {row.verificationStatus !== 'REJECTED' && (
              <AdminButton
                size="sm"
                variant="danger"
                disabled={busyId === row.id}
                icon={<XCircle className="w-3.5 h-3.5" />}
                onClick={(e) => {
                  e.stopPropagation();
                  setRejectReason('');
                  setRejectModalTarget({
                    kind: 'account',
                    id: row.id,
                    label: `${row.accountHolderName} (${row.maskedAccountNumber || row.maskedVpa || row.id})`,
                  });
                }}
              >
                Reject
              </AdminButton>
            )}
          </div>
        </PermissionGate>
      ),
    },
  ];

  return (
    <PermissionGate
      permissions={['payouts.read', 'payouts.verify', 'payouts.approve']}
      showLockedPlaceholder
      lockedRole="alert"
    >
      <div className="space-y-6 font-sans-body">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
              Creator Payouts & KYC Desk
            </h1>
            <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
              Dual-approval withdrawal controls, encrypted Bank/UPI KYC verification, and RazorpayX
              settlements.
            </p>
          </div>

          <AdminButton
            variant="outline"
            size="sm"
            onClick={loadAll}
            loading={isLoading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh Queue
          </AdminButton>
        </div>

        {summary?.lowBalanceWarning && (
          <div
            role="alert"
            className="rounded-2xl border border-[#F5DFB3] bg-[#FBF1DC] p-4 flex items-start gap-3 text-xs text-[#7A5B00]"
          >
            <ShieldAlert className="w-5 h-5 shrink-0 text-[#C98A16]" />
            <div>
              <p className="font-extrabold">RazorpayX Business Balance Below Pending Approvals</p>
              <p className="mt-0.5">
                Available RazorpayX balance (
                {summary.razorpayBalancePaise !== null
                  ? formatInrFromPaise(summary.razorpayBalancePaise)
                  : 'Unknown'}
                ) is below approved/queued withdrawals (
                {formatInrFromPaise(summary.pendingApprovedTotalPaise)}). Top up the RazorpayX nodal
                account before dispatching Stage 2 payouts.
              </p>
            </div>
          </div>
        )}

        {/* Top KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <AdminCard padding="sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
              Pending Review
            </p>
            <p className="text-2xl font-extrabold text-[#14110F] mt-1 tabular-nums">
              {summary ? formatInrFromPaise(summary.pendingReviewPaise) : '₹0.00'}
            </p>
            <p className="text-xs text-[#6F675E] mt-0.5">
              {summary?.pendingReviewCount ?? 0} requests
            </p>
          </AdminCard>

          <AdminCard padding="sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
              Stage 1 / In-Flight
            </p>
            <p className="text-2xl font-extrabold text-[#14110F] mt-1 tabular-nums">
              {summary
                ? formatInrFromPaise(summary.awaitingStage2Paise + summary.inFlightPaise)
                : '₹0.00'}
            </p>
            <p className="text-xs text-[#6F675E] mt-0.5">
              {(summary?.awaitingStage2Count ?? 0) + (summary?.inFlightCount ?? 0)} active
            </p>
          </AdminCard>

          <AdminCard padding="sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
              Processed Settlements
            </p>
            <p className="text-2xl font-extrabold text-[#2E9E6B] mt-1 tabular-nums">
              {summary ? formatInrFromPaise(summary.processedPaise) : '₹0.00'}
            </p>
            <p className="text-xs text-[#6F675E] mt-0.5">
              {summary?.processedCount ?? 0} paid · {summary?.failedOrReversedCount ?? 0} failed/rev
            </p>
          </AdminCard>

          <AdminCard padding="sm">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
              RazorpayX Business Balance
            </p>
            <p className="text-2xl font-extrabold text-[#14110F] mt-1 tabular-nums">
              {summary?.razorpayBalancePaise !== null && summary?.razorpayBalancePaise !== undefined
                ? formatInrFromPaise(summary.razorpayBalancePaise)
                : summary?.isMockGateway
                  ? 'Sandbox Mock'
                  : 'Not Connected'}
            </p>
            <p className="text-xs text-[#6F675E] mt-0.5 font-mono-code">
              {summary?.accountNumberMasked
                ? `Acct: ${summary.accountNumberMasked}`
                : 'Configure RAZORPAYX_ACCOUNT_NUMBER'}
            </p>
          </AdminCard>
        </div>

        {fetchError && <AdminErrorBanner error={fetchError} onRetry={loadAll} />}
        {actionError && (
          <div
            role="alert"
            className="rounded-xl border border-[#F6C4C0] bg-[#FBE9E7] px-4 py-3 text-xs font-bold text-[#D8483C] flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}
        {actionSuccess && (
          <div
            role="status"
            className="rounded-xl border border-[#BEE4D0] bg-[#E6F4EC] px-4 py-3 text-xs font-bold text-[#2E9E6B] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
        )}

        {/* Tabs + Filters */}
        <AdminCard padding="md">
          <AdminCardHeader
            title={
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('queue')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    activeTab === 'queue'
                      ? 'bg-[#14110F] text-white'
                      : 'bg-[#FAF6EF] text-[#6F675E] hover:text-[#14110F]'
                  }`}
                >
                  Payout Queue ({queueRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('kyc')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    activeTab === 'kyc'
                      ? 'bg-[#14110F] text-white'
                      : 'bg-[#FAF6EF] text-[#6F675E] hover:text-[#14110F]'
                  }`}
                >
                  Bank & UPI KYC Accounts ({filteredAccounts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                    activeTab === 'history'
                      ? 'bg-[#14110F] text-white'
                      : 'bg-[#FAF6EF] text-[#6F675E] hover:text-[#14110F]'
                  }`}
                >
                  Processed History ({historyRows.length})
                </button>
              </div>
            }
            action={
              activeTab === 'history' ? (
                <AdminButton
                  size="sm"
                  variant="outline"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={handleExportHistoryCsv}
                  disabled={historyRows.length === 0}
                >
                  Export CSV
                </AdminButton>
              ) : undefined
            }
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
            <AdminInput
              placeholder="Search creator email, name, UTR, or ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {activeTab === 'kyc' && (
              <AdminSelect
                value={kycStatusFilter}
                onChange={(e) => setKycStatusFilter(e.target.value)}
                options={[
                  { label: 'All KYC Statuses', value: 'ALL' },
                  { label: 'Pending Review', value: 'PENDING' },
                  { label: 'Verified', value: 'VERIFIED' },
                  { label: 'Rejected', value: 'REJECTED' },
                ]}
              />
            )}
          </div>

          {activeTab === 'queue' && (
            <AdminTable columns={payoutColumns(false)} data={queueRows} isLoading={isLoading} />
          )}
          {activeTab === 'kyc' && (
            <AdminTable
              columns={kycColumns}
              data={filteredAccounts}
              isLoading={isLoading}
              onRowClick={(account) => {
                void openAccountDetails(account);
              }}
            />
          )}
          {activeTab === 'history' && (
            <AdminTable columns={payoutColumns(true)} data={historyRows} isLoading={isLoading} />
          )}
        </AdminCard>

        <AdminModal
          isOpen={Boolean(selectedAccount)}
          onClose={closeAccountDetails}
          maxWidth="xl"
          title="Payout Account & KYC Details"
          subtitle={
            selectedAccount
              ? `${selectedAccount.accountHolderName} · ${selectedAccount.accountType}`
              : undefined
          }
          footer={
            selectedAccount ? (
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <AdminButton variant="outline" size="sm" onClick={closeAccountDetails}>
                  Close
                </AdminButton>
                <PermissionGate permission="payouts.verify">
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedAccount.verificationStatus === 'PENDING' && (
                      <>
                        <AdminButton
                          size="sm"
                          variant="danger"
                          disabled={busyId === selectedAccount.id}
                          icon={<XCircle className="w-3.5 h-3.5" />}
                          onClick={() => {
                            const targetAccount = selectedAccount;
                            closeAccountDetails();
                            setRejectReason('');
                            setRejectModalTarget({
                              kind: 'account',
                              id: targetAccount.id,
                              label: `${targetAccount.accountHolderName} (${targetAccount.maskedAccountNumber || targetAccount.maskedVpa || targetAccount.id})`,
                            });
                          }}
                        >
                          Reject
                        </AdminButton>
                        <AdminButton
                          size="sm"
                          variant="primary"
                          loading={busyId === selectedAccount.id}
                          icon={<ShieldCheck className="w-3.5 h-3.5" />}
                          onClick={async () => {
                            const accountId = selectedAccount.id;
                            await runPayoutAction(
                              accountId,
                              `/api/v1/admin/payouts/accounts/${accountId}/verify`,
                              'Payout account verified and linked to RazorpayX.',
                              { decision: 'VERIFIED' },
                            );
                            closeAccountDetails();
                          }}
                        >
                          Verify KYC & Link RazorpayX
                        </AdminButton>
                      </>
                    )}

                    {selectedAccount.verificationStatus === 'VERIFIED' && (
                      <AdminButton
                        size="sm"
                        variant="danger"
                        disabled={busyId === selectedAccount.id}
                        icon={<XCircle className="w-3.5 h-3.5" />}
                        onClick={() => {
                          const targetAccount = selectedAccount;
                          closeAccountDetails();
                          setRejectReason('');
                          setRejectModalTarget({
                            kind: 'account',
                            id: targetAccount.id,
                            label: `${targetAccount.accountHolderName} (${targetAccount.maskedAccountNumber || targetAccount.maskedVpa || targetAccount.id})`,
                          });
                        }}
                      >
                        Reject / Revoke
                      </AdminButton>
                    )}

                    {selectedAccount.verificationStatus === 'REJECTED' && (
                      <AdminButton
                        size="sm"
                        variant="primary"
                        loading={busyId === selectedAccount.id}
                        icon={<ShieldCheck className="w-3.5 h-3.5" />}
                        onClick={async () => {
                          const accountId = selectedAccount.id;
                          await runPayoutAction(
                            accountId,
                            `/api/v1/admin/payouts/accounts/${accountId}/verify`,
                            'Payout account re-verified and linked to RazorpayX.',
                            { decision: 'VERIFIED' },
                          );
                          closeAccountDetails();
                        }}
                      >
                        Re-Verify KYC
                      </AdminButton>
                    )}
                  </div>
                </PermissionGate>
              </div>
            ) : undefined
          }
        >
          {selectedAccount &&
            (() => {
              const activeRecord = selectedAccountDetail || selectedAccount;
              const creatorId = selectedAccountDetail?.creatorUserId || selectedAccount.userId;
              const rawAccountNumber =
                selectedAccountDetail?.accountNumber ?? selectedAccount.maskedAccountNumber;
              const rawIfsc = selectedAccountDetail?.ifscCode ?? selectedAccount.ifscCode;
              const rawVpa = selectedAccountDetail?.vpa ?? selectedAccount.maskedVpa;
              const rawPan = selectedAccountDetail?.panNumber ?? selectedAccount.maskedPanNumber;

              const renderCopyValue = (
                fieldKey: string,
                rawValue: string | null | undefined,
                displayValue: string,
                mono = true,
              ) => (
                <div className="flex items-center justify-between gap-2 bg-white border border-[#E7E0D5] rounded-xl px-3 py-2">
                  <span
                    className={`text-xs font-bold text-[#14110F] break-all ${
                      mono ? 'font-mono-code tabular-nums' : ''
                    }`}
                  >
                    {displayValue}
                  </span>
                  {rawValue ? (
                    <button
                      type="button"
                      onClick={() => void handleCopyField(fieldKey, rawValue)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-[#6F675E] hover:text-[#14110F] hover:bg-[#FAF6EF] shrink-0 transition-colors"
                      title="Copy value"
                    >
                      {copiedField === fieldKey ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#2E9E6B]" />
                          <span className="text-[#2E9E6B]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              );

              return (
                <div className="space-y-5">
                  {detailError && (
                    <AdminErrorBanner
                      error={detailError}
                      onRetry={() => {
                        void openAccountDetails(selectedAccount);
                      }}
                    />
                  )}

                  {detailEndpointUnavailable && (
                    <div className="rounded-2xl border border-[#EBD09B] bg-[#FBF1DC] px-4 py-3 text-xs text-[#7A5B00]">
                      <p className="font-bold">Showing Exact Backend Payout Account Values</p>
                      <p className="mt-0.5">
                        This backend environment returns pre-masked values on{' '}
                        <code className="font-mono-code">GET /api/v1/admin/payouts/accounts</code>{' '}
                        (no unmasked <code className="font-mono-code">/details</code> endpoint
                        registered): <code className="font-mono-code">maskedAccountNumber</code>,{' '}
                        <code className="font-mono-code">ifscCode</code>,{' '}
                        <code className="font-mono-code">maskedVpa</code>,{' '}
                        <code className="font-mono-code">maskedPanNumber</code>.
                      </p>
                    </div>
                  )}

                  {isLoadingDetail && (
                    <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF6EF] px-4 py-3 text-xs font-semibold text-[#6F675E] flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#14110F]" />
                      <span>Loading full account details...</span>
                    </div>
                  )}

                  {/* Creator Profile Section */}
                  <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <User className="w-4 h-4 text-[#6F675E]" />
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6F675E]">
                          Creator Profile
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <AdminBadge variant={activeRecord.isPrimary ? 'info' : 'neutral'} size="sm">
                          {activeRecord.isPrimary ? 'Primary Account' : 'Secondary Account'}
                        </AdminBadge>
                        <AdminBadge
                          variant={activeRecord.isActive ? 'success' : 'danger'}
                          size="sm"
                        >
                          {activeRecord.isActive ? 'Active' : 'Inactive'}
                        </AdminBadge>
                        <AdminBadge
                          variant={getStatusVariant(activeRecord.verificationStatus)}
                          size="sm"
                          dot
                        >
                          {activeRecord.verificationStatus}
                        </AdminBadge>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">
                          Creator Name
                        </p>
                        {renderCopyValue(
                          'creatorName',
                          activeRecord.creatorName || activeRecord.accountHolderName,
                          activeRecord.creatorName || activeRecord.accountHolderName,
                          false,
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">
                          Creator Email
                        </p>
                        {renderCopyValue(
                          'creatorEmail',
                          activeRecord.creatorEmail,
                          activeRecord.creatorEmail || 'Not available',
                          false,
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-[11px] font-semibold text-[#6F675E]">Creator User ID</p>
                        <Link
                          href={`/admin/users/${creatorId}`}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#14110F] hover:underline"
                        >
                          <span>Open User Profile</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                      {renderCopyValue('creatorUserId', creatorId, creatorId)}
                    </div>
                  </div>

                  {/* Bank / UPI Destination Section */}
                  <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {activeRecord.accountType === 'BANK_ACCOUNT' ? (
                          <Landmark className="w-4 h-4 text-[#6F675E]" />
                        ) : (
                          <Smartphone className="w-4 h-4 text-[#6F675E]" />
                        )}
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6F675E]">
                          Bank / UPI Destination ({activeRecord.accountType})
                        </h3>
                      </div>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold text-[#6F675E] mb-1">
                        Legal Account Holder Name (KYC Match)
                      </p>
                      {renderCopyValue(
                        'holderName',
                        activeRecord.accountHolderName,
                        activeRecord.accountHolderName,
                        false,
                      )}
                    </div>

                    {activeRecord.accountType === 'BANK_ACCOUNT' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="sm:col-span-2">
                          <p className="text-[11px] font-semibold text-[#6F675E] mb-1">
                            Bank Account Number
                          </p>
                          {renderCopyValue(
                            'accountNumber',
                            rawAccountNumber,
                            rawAccountNumber || 'Not provided',
                          )}
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-[#6F675E] mb-1">IFSC Code</p>
                          {renderCopyValue('ifscCode', rawIfsc, rawIfsc || 'Not provided')}
                        </div>
                        <div>
                          <p className="text-[11px] font-semibold text-[#6F675E] mb-1">Bank Name</p>
                          {renderCopyValue(
                            'bankName',
                            activeRecord.bankName,
                            activeRecord.bankName || 'Not provided',
                            false,
                          )}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">
                          UPI ID / VPA
                        </p>
                        {renderCopyValue('vpa', rawVpa, rawVpa || 'Not provided')}
                      </div>
                    )}

                    <div>
                      <p className="text-[11px] font-semibold text-[#6F675E] mb-1">PAN Number</p>
                      {renderCopyValue('panNumber', rawPan, rawPan || 'Not provided')}
                    </div>
                  </div>

                  {/* RazorpayX & Audit Metadata */}
                  <div className="rounded-2xl border border-[#E7E0D5] bg-[#FAF6EF] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#6F675E]" />
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#6F675E]">
                        RazorpayX & Audit Metadata
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">
                          RazorpayX Contact ID
                        </p>
                        {renderCopyValue(
                          'razorpayContactId',
                          activeRecord.razorpayContactId,
                          activeRecord.razorpayContactId || 'Not linked yet',
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">
                          RazorpayX Fund Account ID
                        </p>
                        {renderCopyValue(
                          'razorpayFundAccountId',
                          activeRecord.razorpayFundAccountId,
                          activeRecord.razorpayFundAccountId || 'Not linked yet',
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">Created At</p>
                        {renderCopyValue(
                          'createdAt',
                          null,
                          new Date(activeRecord.createdAt).toLocaleString(),
                          false,
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">Updated At</p>
                        {renderCopyValue(
                          'updatedAt',
                          null,
                          new Date(activeRecord.updatedAt).toLocaleString(),
                          false,
                        )}
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold text-[#6F675E] mb-1">Verified At</p>
                        {renderCopyValue(
                          'verifiedAt',
                          null,
                          selectedAccountDetail?.verifiedAt
                            ? new Date(selectedAccountDetail.verifiedAt).toLocaleString()
                            : 'Not provided by list endpoint',
                          false,
                        )}
                      </div>
                    </div>

                    {activeRecord.rejectionReason && (
                      <div className="rounded-xl border border-[#F6C4C0] bg-[#FBE9E7] px-3 py-2 text-xs text-[#D8483C]">
                        <span className="font-bold">Rejection Reason: </span>
                        {activeRecord.rejectionReason}
                      </div>
                    )}

                    <p className="text-[11px] text-[#6F675E] flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#6F675E]" />
                      <span>
                        Sensitive view is logged in the audit trail for security compliance.
                      </span>
                    </p>
                  </div>
                </div>
              );
            })()}
        </AdminModal>

        <AdminModal
          isOpen={Boolean(rejectModalTarget)}
          onClose={() => setRejectModalTarget(null)}
          title={
            rejectModalTarget?.kind === 'account'
              ? 'Reject Payout KYC Account'
              : 'Reject Payout Request'
          }
          subtitle={rejectModalTarget?.label}
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setRejectModalTarget(null)}>
                Cancel
              </AdminButton>
              <AdminButton variant="danger" size="sm" onClick={handleConfirmReject}>
                Confirm Rejection
              </AdminButton>
            </>
          }
        >
          <div className="space-y-3">
            <label className="text-xs font-bold text-[#14110F] block">
              Mandatory Rejection Reason <span className="text-[#D8483C]">*</span>
            </label>
            <textarea
              className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Account holder name does not match KYC PAN details..."
            />
          </div>
        </AdminModal>
      </div>
    </PermissionGate>
  );
}
