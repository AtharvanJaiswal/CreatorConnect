'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Search, RefreshCw, Eye } from 'lucide-react';
import { AdminCard } from '../../../components/admin/ui/AdminCard';
import { AdminTable, Column } from '../../../components/admin/ui/AdminTable';
import { AdminBadge } from '../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../components/admin/ui/AdminButton';
import { AdminInput, AdminSelect } from '../../../components/admin/ui/AdminInput';
import { AdminModal } from '../../../components/admin/ui/AdminModal';
import { PermissionGate } from '../../../components/admin/ui/PermissionGate';
import { AdminErrorBanner } from '../../../components/admin/ui/AdminErrorBanner';
import { apiClient } from '../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../lib/admin-error';
import type { AdminReportListItem, AdminReportListResponse } from '@creatorconnect/contracts';

interface AdminReportDetail extends AdminReportListItem {
  reporter?: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
  };
  targetDetails?: Record<string, any> | null;
}

function extractOffendingUserId(
  report: AdminReportListItem,
  detail?: AdminReportDetail | null,
): string | undefined {
  if (report.targetType === 'USER') {
    return report.targetId;
  }
  const td = detail?.targetDetails;
  if (!td || typeof td !== 'object') {
    return undefined;
  }
  if (report.targetType === 'MESSAGE') {
    return typeof td.sender?.id === 'string' ? td.sender.id : undefined;
  }
  if (report.targetType === 'ASSIGNMENT') {
    return typeof td.brand?.userId === 'string' ? td.brand.userId : undefined;
  }
  if (report.targetType === 'COMMUNITY_POST' || report.targetType === 'COMMUNITY_COMMENT') {
    return typeof td.authorId === 'string' ? td.authorId : undefined;
  }
  if (report.targetType === 'COMMUNITY_EVENT') {
    return typeof td.organizerId === 'string' ? td.organizerId : undefined;
  }
  if (report.targetType === 'CREATOR_COLLABORATION_REQUEST') {
    return typeof td.authorUserId === 'string' ? td.authorUserId : undefined;
  }
  return undefined;
}

function formatPersonName(person?: {
  email?: string;
  firstName?: string | null;
  lastName?: string | null;
}): string {
  if (!person) return 'Unknown user';
  const fullName = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
  if (fullName && person.email) return `${fullName} (${person.email})`;
  return fullName || person.email || 'Unknown user';
}

function ReportTargetPreview({ detail }: { detail: AdminReportDetail }) {
  const td = detail.targetDetails;
  if (!td) {
    return (
      <div className="rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3 text-xs text-[#6F675E]">
        Target content record could not be loaded (it may have already been removed).
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 space-y-2 text-xs text-[#14110F]">
      <div className="font-extrabold uppercase tracking-wider text-[11px] text-[#6F675E]">
        Target Content Preview ({detail.targetType})
      </div>

      {detail.targetType === 'MESSAGE' && (
        <div className="space-y-1.5">
          <div>
            <span className="font-bold text-[#6F675E]">Sender: </span>
            <span className="font-semibold">{formatPersonName(td.sender)}</span>
            {td.sender?.id ? (
              <span className="ml-1.5 font-mono-code text-[11px] text-[#6F675E]">
                [{td.sender.id}]
              </span>
            ) : null}
          </div>
          <div className="rounded-lg border border-[#E7E0D5] bg-white p-2.5 text-sm text-[#14110F] whitespace-pre-wrap">
            {td.content || '(Empty message text)'}
          </div>
          <div className="text-[11px] text-[#6F675E] flex flex-wrap gap-3">
            <span>Conversation: {td.conversationId || detail.conversationId || 'N/A'}</span>
            <span>Attachments: {td.attachmentsCount ?? 0}</span>
            {td.deletedAt ? (
              <span className="text-[#D8483C]">Deleted at {td.deletedAt}</span>
            ) : null}
          </div>
        </div>
      )}

      {detail.targetType === 'USER' && (
        <div className="space-y-1">
          <div>
            <span className="font-bold text-[#6F675E]">User: </span>
            <span className="font-semibold">{formatPersonName(td)}</span>
          </div>
          <div>
            <span className="font-bold text-[#6F675E]">Account Status: </span>
            <span className="font-mono-code font-bold">{td.status}</span>
          </div>
        </div>
      )}

      {detail.targetType === 'ASSIGNMENT' && (
        <div className="space-y-1">
          <div className="font-bold text-sm">{td.title}</div>
          <div className="text-[#6F675E]">
            Brand:{' '}
            <span className="font-semibold text-[#14110F]">
              {td.brand?.companyName || td.brandId}
            </span>
            {' · '}Status: <span className="font-mono-code font-bold">{td.status}</span>
          </div>
          {td.brand?.userId ? (
            <div className="font-mono-code text-[11px] text-[#6F675E]">
              Owner User ID: {td.brand.userId}
            </div>
          ) : null}
        </div>
      )}

      {detail.targetType === 'COMMUNITY_POST' && (
        <div className="space-y-1">
          <div className="font-bold text-sm">{td.title}</div>
          <div className="text-[#6F675E]">
            Type: {td.type} · City: {td.city} · Status:{' '}
            <span className="font-mono-code font-bold">{td.status}</span>
          </div>
          <div className="font-mono-code text-[11px] text-[#6F675E]">Author ID: {td.authorId}</div>
        </div>
      )}

      {detail.targetType === 'COMMUNITY_COMMENT' && (
        <div className="space-y-1.5">
          <div className="rounded-lg border border-[#E7E0D5] bg-white p-2.5 text-sm whitespace-pre-wrap">
            {td.content}
          </div>
          <div className="font-mono-code text-[11px] text-[#6F675E]">
            Author ID: {td.authorId} · Status: {td.status}
          </div>
        </div>
      )}

      {detail.targetType === 'COMMUNITY_EVENT' && (
        <div className="space-y-1">
          <div className="font-bold text-sm">{td.title}</div>
          <div className="text-[#6F675E]">
            City: {td.city} · Status: <span className="font-mono-code font-bold">{td.status}</span>
          </div>
          <div className="font-mono-code text-[11px] text-[#6F675E]">
            Organizer ID: {td.organizerId}
          </div>
        </div>
      )}

      {detail.targetType === 'COMMUNITY' && (
        <div className="space-y-1">
          <div className="font-bold text-sm">
            {td.name} ({td.slug})
          </div>
          <div className="text-[#6F675E]">
            City: {td.city} · Visibility: {td.visibility} · Status:{' '}
            <span className="font-mono-code font-bold">{td.status}</span>
          </div>
        </div>
      )}

      {detail.targetType === 'CREATOR_COLLABORATION_REQUEST' && (
        <div className="space-y-1">
          <div className="font-bold text-sm">{td.title}</div>
          <div className="text-[#6F675E]">
            Work Mode: {td.workMode} · Status:{' '}
            <span className="font-mono-code font-bold">{td.status}</span>
            {td.isHiddenByMod ? ' · Hidden by Mod' : ''}
          </div>
          <div className="font-mono-code text-[11px] text-[#6F675E]">
            Author User ID: {td.authorUserId}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminModerationPage() {
  const [reports, setReports] = useState<AdminReportListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');

  // View Details Drawer / Modal State
  const [detailReport, setDetailReport] = useState<AdminReportListItem | null>(null);
  const [detailData, setDetailData] = useState<AdminReportDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Adjudication Modal State
  const [selectedReport, setSelectedReport] = useState<AdminReportListItem | null>(null);
  const [adjudicationDetail, setAdjudicationDetail] = useState<AdminReportDetail | null>(null);
  const [adjudicationAction, setAdjudicationAction] = useState<'resolve' | 'dismiss'>('resolve');
  const [penaltyAction, setPenaltyAction] = useState<string>('CONTENT_REMOVED');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const params: Record<string, any> = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;

      const data = await apiClient.get<AdminReportListResponse>('/api/v1/admin/reports', {
        params,
      });
      setReports(data?.items || []);
    } catch (err) {
      setReports([]);
      setFetchError(parseAdminApiError(err, 'Failed to retrieve moderation reports from backend.'));
    } finally {
      setIsLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const loadReportDetail = useCallback(
    async (reportId: string): Promise<AdminReportDetail | null> => {
      return apiClient.get<AdminReportDetail>(`/api/v1/admin/reports/${reportId}`);
    },
    [],
  );

  const handleOpenDetails = async (report: AdminReportListItem) => {
    setDetailReport(report);
    setDetailData(null);
    setDetailError(null);
    setDetailLoading(true);
    try {
      const data = await loadReportDetail(report.id);
      setDetailData(data);
    } catch (err: unknown) {
      setDetailError(parseAdminApiError(err, 'Failed to load full report details.').detail);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenAdjudication = (
    report: AdminReportListItem,
    action: 'resolve' | 'dismiss',
    preloadedDetail?: AdminReportDetail | null,
  ) => {
    setSelectedReport(report);
    setAdjudicationAction(action);
    setPenaltyAction('CONTENT_REMOVED');
    setNotes('');
    setError(null);
    if (preloadedDetail && preloadedDetail.id === report.id) {
      setAdjudicationDetail(preloadedDetail);
    } else {
      setAdjudicationDetail(null);
      void loadReportDetail(report.id)
        .then((detail) => {
          setAdjudicationDetail(detail);
        })
        .catch(() => {
          // Non-blocking: backend also auto-resolves targetUserId when omitted
        });
    }
  };

  const handleExecuteAdjudication = async () => {
    if (!selectedReport) return;
    const trimmed = notes.trim();
    if (trimmed.length < 5) {
      setError('A mandatory adjudication explanation (at least 5 characters) is required.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      if (adjudicationAction === 'resolve') {
        const targetUserId = extractOffendingUserId(selectedReport, adjudicationDetail);
        await apiClient.post(`/api/v1/admin/reports/${selectedReport.id}/resolve`, {
          action: penaltyAction,
          notes: trimmed,
          ...(targetUserId ? { targetUserId } : {}),
        });
      } else {
        await apiClient.post(`/api/v1/admin/reports/${selectedReport.id}/dismiss`, {
          reason: trimmed,
        });
      }

      setSelectedReport(null);
      setAdjudicationDetail(null);
      await fetchReports();
    } catch (err: unknown) {
      setError(parseAdminApiError(err, 'Adjudication failed.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredReports = search.trim()
    ? reports.filter((r) => {
        const q = search.trim().toLowerCase();
        return (
          r.category.toLowerCase().includes(q) ||
          r.details.toLowerCase().includes(q) ||
          r.targetId.toLowerCase().includes(q) ||
          r.reporterEmail.toLowerCase().includes(q)
        );
      })
    : reports;

  const columns: Column<AdminReportListItem>[] = [
    {
      key: 'reason',
      header: 'Report Rationale & Target',
      render: (row) => (
        <div className="flex flex-col max-w-md">
          <span className="font-bold text-[#14110F]">
            [{row.category}] {row.details}
          </span>
          <span className="text-xs text-[#6F675E]">
            Target: <strong className="text-[#14110F]">{row.targetType}</strong> ({row.targetId}) ·
            By {row.reporterEmail}
          </span>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Triage Status',
      render: (row) => (
        <AdminBadge
          variant={
            row.status === 'PENDING'
              ? 'danger'
              : row.status === 'INVESTIGATING'
                ? 'warning'
                : row.status === 'RESOLVED'
                  ? 'success'
                  : 'neutral'
          }
          size="sm"
          dot
        >
          {row.status}
        </AdminBadge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Reported',
      render: (row) => (
        <span className="text-xs text-[#6F675E]">{new Date(row.createdAt).toLocaleString()}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Adjudication Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <AdminButton
            variant="outline"
            size="sm"
            onClick={() => void handleOpenDetails(row)}
            icon={<Eye className="w-3.5 h-3.5" />}
            className="text-xs"
          >
            View Details
          </AdminButton>
          {(row.status === 'PENDING' || row.status === 'INVESTIGATING') && (
            <PermissionGate permission="reports.resolve">
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => handleOpenAdjudication(row, 'resolve')}
                className="text-xs"
              >
                Resolve
              </AdminButton>
              <AdminButton
                variant="outline"
                size="sm"
                onClick={() => handleOpenAdjudication(row, 'dismiss')}
                className="text-xs"
              >
                Dismiss
              </AdminButton>
            </PermissionGate>
          )}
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
            Trust & Moderation Reports Queue
          </h1>
          <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
            Centralized triage of user grievances, copyright flags, off-platform solicitations, and
            community safety violations.
          </p>
        </div>

        <AdminButton
          variant="outline"
          size="sm"
          onClick={fetchReports}
          loading={isLoading}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh
        </AdminButton>
      </div>

      {/* Filters */}
      {fetchError && <AdminErrorBanner error={fetchError} onRetry={fetchReports} />}
      <AdminCard padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-8">
            <AdminInput
              placeholder="Search reports by keyword, target UUID, or reporter..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search className="w-4 h-4" />}
            />
          </div>

          <div className="sm:col-span-4">
            <AdminSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Report Statuses' },
                { value: 'PENDING', label: 'Pending Triage Only' },
                { value: 'INVESTIGATING', label: 'Investigating Only' },
                { value: 'RESOLVED', label: 'Resolved Reports' },
                { value: 'DISMISSED', label: 'Dismissed Reports' },
              ]}
            />
          </div>
        </div>
      </AdminCard>

      {/* Table */}
      <AdminTable columns={columns} data={filteredReports} isLoading={isLoading} />

      {/* View Details Modal */}
      <AdminModal
        isOpen={Boolean(detailReport)}
        onClose={() => {
          setDetailReport(null);
          setDetailData(null);
          setDetailError(null);
        }}
        title="Report Inspection & Target Preview"
        subtitle={
          detailReport
            ? `${detailReport.category} · ${detailReport.targetType} (${detailReport.targetId})`
            : undefined
        }
        footer={
          <>
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => {
                setDetailReport(null);
                setDetailData(null);
                setDetailError(null);
              }}
            >
              Close
            </AdminButton>
            {detailReport &&
              (detailReport.status === 'PENDING' || detailReport.status === 'INVESTIGATING') && (
                <PermissionGate permission="reports.resolve">
                  <AdminButton
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const r = detailReport;
                      const d = detailData;
                      setDetailReport(null);
                      handleOpenAdjudication(r, 'dismiss', d);
                    }}
                  >
                    Dismiss
                  </AdminButton>
                  <AdminButton
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const r = detailReport;
                      const d = detailData;
                      setDetailReport(null);
                      handleOpenAdjudication(r, 'resolve', d);
                    }}
                  >
                    Resolve &amp; Sanction
                  </AdminButton>
                </PermissionGate>
              )}
          </>
        }
      >
        <div className="space-y-4">
          {detailLoading && (
            <div className="p-4 rounded-xl bg-[#FAF6EF] text-xs font-semibold text-[#6F675E] animate-pulse">
              Loading report evidence and target record preview...
            </div>
          )}

          {detailError && (
            <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
              {detailError}
            </div>
          )}

          {detailReport && (
            <div className="rounded-xl border border-[#E7E0D5] bg-white p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#14110F]">
                  Reported by{' '}
                  {detailData?.reporter
                    ? formatPersonName(detailData.reporter)
                    : detailReport.reporterEmail}
                </span>
                <AdminBadge
                  variant={
                    detailReport.status === 'PENDING'
                      ? 'danger'
                      : detailReport.status === 'INVESTIGATING'
                        ? 'warning'
                        : detailReport.status === 'RESOLVED'
                          ? 'success'
                          : 'neutral'
                  }
                  size="sm"
                >
                  {detailReport.status}
                </AdminBadge>
              </div>
              <p className="text-sm text-[#14110F] whitespace-pre-wrap">{detailReport.details}</p>
              <div className="text-[11px] text-[#6F675E] font-mono-code">
                Submitted: {new Date(detailReport.createdAt).toLocaleString()}
                {detailReport.conversationId
                  ? ` · Conversation: ${detailReport.conversationId}`
                  : ''}
              </div>
            </div>
          )}

          {detailData ? <ReportTargetPreview detail={detailData} /> : null}
        </div>
      </AdminModal>

      {/* Adjudication Modal */}
      <AdminModal
        isOpen={Boolean(selectedReport)}
        onClose={() => {
          setSelectedReport(null);
          setAdjudicationDetail(null);
        }}
        title={
          adjudicationAction === 'resolve'
            ? 'Resolve Report & Enforce Penalty'
            : 'Dismiss Abuse Report'
        }
        subtitle={`Report Target: ${selectedReport?.targetType} (${selectedReport?.targetId})`}
        footer={
          <>
            <AdminButton
              variant="outline"
              size="sm"
              onClick={() => {
                setSelectedReport(null);
                setAdjudicationDetail(null);
              }}
            >
              Cancel
            </AdminButton>
            <AdminButton
              variant={adjudicationAction === 'resolve' ? 'primary' : 'secondary'}
              size="sm"
              loading={isSubmitting}
              onClick={handleExecuteAdjudication}
            >
              Confirm Adjudication
            </AdminButton>
          </>
        }
      >
        <div className="space-y-4">
          {adjudicationDetail ? <ReportTargetPreview detail={adjudicationDetail} /> : null}

          {error && (
            <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
              {error}
            </div>
          )}

          {adjudicationAction === 'resolve' && (
            <div>
              <label className="text-xs font-bold text-[#14110F] block mb-1.5">
                Enforcement Penalty
              </label>
              <select
                className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                value={penaltyAction}
                onChange={(e) => setPenaltyAction(e.target.value)}
              >
                <option value="CONTENT_REMOVED">Remove Reported Content / Brief</option>
                <option value="WARN">Issue Official Warning to User</option>
                <option value="SUSPEND">Suspend Violator Account</option>
                <option value="BAN">Permanent Platform Ban</option>
                <option value="NO_ACTION">Resolve with No Penalty</option>
              </select>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-[#14110F] block mb-1.5">
              {adjudicationAction === 'resolve' ? 'Resolution Notes' : 'Dismissal Reason'}{' '}
              <span className="text-[#D8483C]">*</span>
            </label>
            <textarea
              className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Provide explicit rationale for this administrative action..."
              required
            />
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
