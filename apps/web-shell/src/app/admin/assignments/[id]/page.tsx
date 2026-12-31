'use client';

import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  FileCheck2,
  History,
  Info,
  RefreshCw,
  Scale,
  ShieldAlert,
  UserCheck,
  Users,
} from 'lucide-react';
import { AdminCard } from '../../../../components/admin/ui/AdminCard';
import { AdminBadge } from '../../../../components/admin/ui/AdminBadge';
import { AdminButton } from '../../../../components/admin/ui/AdminButton';
import { AdminModal } from '../../../../components/admin/ui/AdminModal';
import { AdminErrorBanner } from '../../../../components/admin/ui/AdminErrorBanner';
import { PermissionGate } from '../../../../components/admin/ui/PermissionGate';
import { apiClient, ApiError } from '../../../../lib/api-client';
import { parseAdminApiError, type AdminErrorState } from '../../../../lib/admin-error';
import { useAuth } from '../../../../providers/auth-provider';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../../lib/admin-permissions';
import {
  computeProjectStageProgress,
  fetchProjectDetailWorkspace,
  formatAssignmentReferenceCode,
  formatDateShort,
  formatDateTimeShort,
  formatInrMinor,
  getParticipantDisplayName,
  type AdminProjectDetailData,
} from '../../../../lib/admin-assignments-service';

type ProjectDetailTabKey =
  'overview' | 'applicants' | 'milestones' | 'payments' | 'disputes' | 'audit';

type ApplicantFilterKey = 'ALL' | 'SELECTED' | 'SHORTLISTED' | 'APPLIED' | 'REJECTED';

function getStatusBadgeVariant(status: string) {
  const s = (status || '').toUpperCase();
  if (s === 'COMPLETED' || s === 'APPROVED' || s === 'SUCCEEDED' || s === 'ACCEPTED') {
    return 'success' as const;
  }
  if (s === 'IN_PROGRESS' || s === 'SUBMITTED' || s === 'SHORTLISTED' || s === 'PROCESSING') {
    return 'info' as const;
  }
  if (
    s === 'DISPUTED' ||
    s === 'SUSPENDED' ||
    s === 'CANCELLED' ||
    s === 'REJECTED' ||
    s === 'FAILED'
  ) {
    return 'danger' as const;
  }
  return 'neutral' as const;
}

export default function AdminAssignmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = use(params);
  const { user } = useAuth();
  const adminUser = user as AdminUserLike | null | undefined;
  const canReadProjects = hasAnyAdminPermission(adminUser, ['projects.read']);
  const canReadPayments = hasAnyAdminPermission(adminUser, ['payments.read']);
  const canReadUsers = hasAnyAdminPermission(adminUser, ['users.read']);
  const canReadAudit = hasAnyAdminPermission(adminUser, ['audit.read']);

  const [detail, setDetail] = useState<AdminProjectDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isNotFound, setIsNotFound] = useState(false);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);

  const [activeTab, setActiveTab] = useState<ProjectDetailTabKey>('overview');
  const [applicantFilter, setApplicantFilter] = useState<ApplicantFilterKey>('ALL');
  const [copiedId, setCopiedId] = useState(false);

  // Moderation Modal
  const [modModalOpen, setModModalOpen] = useState(false);
  const [modAction, setModAction] = useState<
    'SUSPEND' | 'RESTRICT' | 'FLAG_UNDER_REVIEW' | 'RESTORE'
  >('FLAG_UNDER_REVIEW');
  const [modReason, setModReason] = useState('');
  const [modBusy, setModBusy] = useState(false);
  const [modError, setModError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!canReadProjects) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setIsNotFound(false);
    setFetchError(null);
    try {
      const data = await fetchProjectDetailWorkspace(projectId, {
        canReadPayments,
        canReadUsers,
        canReadAudit,
      });
      setDetail(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setIsNotFound(true);
        setDetail(null);
      } else {
        setFetchError(parseAdminApiError(err, 'Failed to load assignment and project workspace.'));
      }
    } finally {
      setIsLoading(false);
    }
  }, [canReadAudit, canReadPayments, canReadProjects, canReadUsers, projectId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const assignmentRefCode = useMemo(
    () =>
      detail
        ? formatAssignmentReferenceCode(
            detail.assignmentId || detail.assignment?.id || detail.id,
            detail.assignment?.createdAt || detail.createdAt,
            detail.assignmentCode || detail.assignment?.assignmentCode,
          )
        : '',
    [detail],
  );

  const handleCopyId = async () => {
    if (!detail) return;
    try {
      await navigator.clipboard.writeText(assignmentRefCode || detail.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      showToast('Copy failed — copy ID manually from header.');
    }
  };

  const handleExecuteModeration = async () => {
    if (!detail || modBusy) return;
    if (modReason.trim().length < 5) {
      setModError('Please enter a detailed moderation reason (at least 5 characters).');
      return;
    }
    setModBusy(true);
    setModError(null);
    try {
      await apiClient.post(`/api/v1/admin/projects/${detail.id}/moderate`, {
        action: modAction,
        reason: modReason.trim(),
      });
      setModModalOpen(false);
      setModReason('');
      showToast(`Project moderation "${modAction}" applied.`);
      await loadWorkspace();
    } catch (err) {
      setModError(parseAdminApiError(err, 'Project moderation failed.').detail);
    } finally {
      setModBusy(false);
    }
  };

  const stageProgress = useMemo(
    () => (detail ? computeProjectStageProgress(detail) : null),
    [detail],
  );

  const filteredApplicants = useMemo(() => {
    if (!detail) return [];
    return detail.applications.filter((app) => {
      const s = (app.status || '').toUpperCase();
      switch (applicantFilter) {
        case 'SELECTED':
          return app.isSelected || s === 'ACCEPTED' || s === 'SELECTED';
        case 'SHORTLISTED':
          return s === 'SHORTLISTED';
        case 'APPLIED':
          return s === 'APPLIED' || s === 'SUBMITTED' || s === 'UNDER_REVIEW';
        case 'REJECTED':
          return s === 'REJECTED' || s === 'WITHDRAWN';
        default:
          return true;
      }
    });
  }, [applicantFilter, detail]);

  const totalSubmissionsCount = useMemo(
    () => (detail ? detail.deliverables.reduce((acc, d) => acc + d.submissionsCount, 0) : 0),
    [detail],
  );

  const completedDeliverablesCount = useMemo(
    () =>
      detail ? detail.deliverables.filter((d) => d.status.toUpperCase() === 'APPROVED').length : 0,
    [detail],
  );

  const selectedApplicant = useMemo(() => {
    if (!detail) return null;
    return (
      detail.applications.find(
        (a) => a.isSelected || a.applicantUserId === detail.talent?.id || a.status === 'ACCEPTED',
      ) ?? null
    );
  }, [detail]);

  return (
    <PermissionGate permission="projects.read" showLockedPlaceholder lockedRole="alert">
      <div className="space-y-6 font-sans-body">
        {/* Live Toast */}
        <div aria-live="polite" aria-atomic="true" className="fixed top-20 right-6 z-50">
          {toastMsg && (
            <div
              role="status"
              className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#14110F] text-white text-xs font-bold shadow-[0_12px_36px_rgba(20,17,15,0.2)]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#FFD64A] shrink-0" />
              <span>{toastMsg}</span>
            </div>
          )}
        </div>

        {/* Loading Skeleton */}
        {isLoading && !detail && (
          <div className="space-y-5 animate-pulse">
            <div className="h-24 rounded-2xl bg-white border border-[#E7E0D5]" />
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-24 rounded-2xl bg-white border border-[#E7E0D5]" />
              ))}
            </div>
            <div className="h-64 rounded-2xl bg-white border border-[#E7E0D5]" />
          </div>
        )}

        {/* 404 Not Found State */}
        {!isLoading && isNotFound && (
          <AdminCard className="p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FBE9E7] text-[#D8483C] flex items-center justify-center mx-auto">
              <Briefcase className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-[#14110F]">
                Assignment or Project Not Found
              </h1>
              <p className="text-xs text-[#6F675E] mt-1 font-mono-code">ID: {projectId}</p>
            </div>
            <Link
              href="/admin/assignments"
              className="inline-flex items-center gap-2 rounded-full bg-[#FFD64A] hover:bg-[#F0C52F] px-4 py-2 text-xs font-bold text-[#14110F]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Assignments
            </Link>
          </AdminCard>
        )}

        {/* API Error State */}
        {!isLoading && !isNotFound && fetchError && (
          <div className="space-y-4">
            <Link
              href="/admin/assignments"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E0D5] bg-white px-4 py-2 text-xs font-bold text-[#14110F] hover:bg-[#FAF6EF]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Assignments
            </Link>
            <AdminErrorBanner error={fetchError} onRetry={() => void loadWorkspace()} />
          </div>
        )}

        {/* Main Workspace */}
        {detail && (
          <>
            {/* A. Top Breadcrumb, Title & Actions */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6F675E]">
                  <Link href="/admin/dashboard" className="hover:text-[#14110F]">
                    Admin
                  </Link>
                  <span>/</span>
                  <Link href="/admin/assignments" className="hover:text-[#14110F]">
                    Assignments
                  </Link>
                  <span>/</span>
                  <span className="font-mono-code text-[#14110F] truncate max-w-[260px]">
                    {detail.title || detail.id.slice(0, 8)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <Link
                    href="/admin/assignments"
                    className="inline-flex items-center gap-1 rounded-full border border-[#E7E0D5] bg-white hover:bg-[#FAF6EF] px-3 py-1.5 text-xs font-bold text-[#14110F] transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </Link>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#14110F] tracking-tight">
                    {detail.title}
                  </h1>
                  <button
                    type="button"
                    onClick={() => void handleCopyId()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] hover:bg-[#FFD64A] px-2.5 py-1 font-mono-code text-xs font-bold text-[#14110F] transition-colors"
                    title="Copy reference code"
                  >
                    <span>#{assignmentRefCode}</span>
                    {copiedId ? (
                      <Check className="w-3 h-3 text-[#2E9E6B]" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#6F675E]" />
                    )}
                  </button>
                  <AdminBadge variant={getStatusBadgeVariant(detail.status)} size="sm" dot>
                    {detail.status}
                  </AdminBadge>
                  {detail.disputes.length > 0 && (
                    <AdminBadge variant="danger" size="sm" dot>
                      DISPUTED ({detail.disputes.length})
                    </AdminBadge>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <AdminButton
                  variant="outline"
                  size="sm"
                  onClick={() => void loadWorkspace()}
                  loading={isLoading}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                >
                  Refresh
                </AdminButton>
                <PermissionGate permission="projects.moderate">
                  <AdminButton
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setModAction('FLAG_UNDER_REVIEW');
                      setModReason('');
                      setModError(null);
                      setModModalOpen(true);
                    }}
                    icon={<ShieldAlert className="w-3.5 h-3.5" />}
                  >
                    Moderate Project
                  </AdminButton>
                </PermissionGate>
              </div>
            </div>

            {/* B. Project Stage Stepper */}
            {stageProgress && (
              <AdminCard className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                    Assignment &amp; Project Lifecycle Stage
                  </span>
                  {stageProgress.hasWarning && stageProgress.warningLabel && (
                    <AdminBadge variant="danger" size="sm" dot>
                      {stageProgress.warningLabel}
                    </AdminBadge>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {stageProgress.steps.map((step, idx) => {
                    const styles =
                      step.state === 'completed'
                        ? 'bg-[#E6F4EC] border-[#BEE4D0] text-[#1D7A52]'
                        : step.state === 'active'
                          ? 'bg-[#FFF8D6] border-[#FFD64A] text-[#14110F] ring-1 ring-[#FFD64A]'
                          : step.state === 'warning'
                            ? 'bg-[#FBE9E7] border-[#F6C4C0] text-[#D8483C]'
                            : 'bg-[#FAF6EF] border-[#E7E0D5] text-[#A39A8F]';

                    return (
                      <div
                        key={step.key}
                        className={`rounded-xl border px-3 py-2.5 text-xs flex items-center gap-2 ${styles}`}
                      >
                        <span className="w-5 h-5 rounded-full bg-white/80 border border-current/20 flex items-center justify-center text-[10px] font-extrabold shrink-0">
                          {step.state === 'completed' ? '✓' : idx + 1}
                        </span>
                        <span className="font-bold leading-tight">{step.label}</span>
                      </div>
                    );
                  })}
                </div>
              </AdminCard>
            )}

            {/* C. Top KPI Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <AdminCard className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                  Contract Value
                </span>
                <p className="text-2xl font-extrabold text-[#14110F] mt-1 font-mono-code tabular-nums">
                  {formatInrMinor(detail.totalAmountMinor)}
                </p>
                <p className="text-xs text-[#6F675E] mt-0.5 tabular-nums">
                  Escrowed: {formatInrMinor(detail.financialSummary.escrowedMinor)}
                </p>
              </AdminCard>

              <AdminCard className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                  Applicants
                </span>
                <p className="text-2xl font-extrabold text-[#14110F] mt-1 tabular-nums">
                  {detail.applicationsAvailable ? detail.applicationSummary.totalApplicants : '—'}
                </p>
                <p className="text-xs text-[#6F675E] mt-0.5 tabular-nums">
                  {detail.applicationsAvailable
                    ? `${detail.applicationSummary.shortlistedCount} shortlisted · ${
                        detail.talent ? '1 selected' : 'Selection pending'
                      }`
                    : detail.talent
                      ? 'Selected creator assigned'
                      : 'Applicant feed unavailable'}
                </p>
              </AdminCard>

              <AdminCard className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                  Milestones
                </span>
                <p className="text-2xl font-extrabold text-[#14110F] mt-1 tabular-nums">
                  {completedDeliverablesCount} / {detail.deliverables.length}
                </p>
                <p className="text-xs text-[#6F675E] mt-0.5 tabular-nums">
                  {totalSubmissionsCount} submission{totalSubmissionsCount === 1 ? '' : 's'}
                </p>
              </AdminCard>

              <AdminCard className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                  Escrow &amp; Dispute
                </span>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <AdminBadge
                    variant={detail.disputes.length > 0 ? 'danger' : 'success'}
                    size="sm"
                    dot
                  >
                    {detail.disputes.length > 0 ? `Disputed (${detail.disputes.length})` : 'Clean'}
                  </AdminBadge>
                  <AdminBadge variant="neutral" size="sm">
                    {detail.payments[0]?.status || 'NO_PAYMENT'}
                  </AdminBadge>
                </div>
                <p className="text-xs text-[#6F675E] mt-1 tabular-nums">
                  Refunded: {formatInrMinor(detail.financialSummary.refundedMinor)}
                </p>
              </AdminCard>
            </div>

            {/* D. Two Participant Profile Cards (Side-by-Side) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Brand / Client Card */}
              <AdminCard className="p-5 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#FFF8D6] border border-[#FCE192] flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-[#7A5B00]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#6F675E]">
                          Brand / Client
                        </span>
                        {detail.client.isVerified && (
                          <AdminBadge variant="success" size="sm" dot>
                            Verified
                          </AdminBadge>
                        )}
                      </div>
                      <h2 className="text-base font-extrabold text-[#14110F] truncate">
                        {detail.client.companyName || getParticipantDisplayName(detail.client)}
                      </h2>
                      <p className="text-xs text-[#6F675E] truncate">{detail.client.email}</p>
                    </div>
                  </div>
                  <Link
                    href={`/admin/users/${detail.client.id}`}
                    className="shrink-0 inline-flex items-center gap-1 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] hover:bg-[#FFD64A] px-3 py-1.5 text-xs font-bold text-[#14110F] transition-colors"
                  >
                    Open Brand Profile
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <div className="flex flex-wrap gap-3 pt-2 border-t border-[#EFE9DF] text-xs text-[#6F675E]">
                  <span>Industry: {detail.client.industry || '—'}</span>
                  <span>·</span>
                  <span>Location: {detail.client.city || '—'}</span>
                </div>
              </AdminCard>

              {/* Selected Creator Card */}
              <AdminCard className="p-5 flex flex-col justify-between gap-3">
                {detail.talent ? (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-[#E6F4EC] border border-[#BEE4D0] flex items-center justify-center shrink-0">
                          <UserCheck className="w-5 h-5 text-[#2E9E6B]" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[#6F675E]">
                              Selected Creator
                            </span>
                            <AdminBadge variant="success" size="sm">
                              SELECTED
                            </AdminBadge>
                            {detail.talent.isVerified && (
                              <AdminBadge variant="info" size="sm" dot>
                                Verified
                              </AdminBadge>
                            )}
                          </div>
                          <h2 className="text-base font-extrabold text-[#14110F] truncate">
                            {getParticipantDisplayName(detail.talent)}
                          </h2>
                          <p className="text-xs text-[#6F675E] truncate">{detail.talent.email}</p>
                        </div>
                      </div>
                      <Link
                        href={`/admin/users/${detail.talent.id}`}
                        className="shrink-0 inline-flex items-center gap-1 rounded-full border border-[#E7E0D5] bg-[#FAF6EF] hover:bg-[#FFD64A] px-3 py-1.5 text-xs font-bold text-[#14110F] transition-colors"
                      >
                        Open Creator Profile
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2 border-t border-[#EFE9DF] text-xs text-[#6F675E]">
                      <span>Handle: {detail.talent.handle || '—'}</span>
                      <span>·</span>
                      <span>
                        Quote:{' '}
                        <strong className="text-[#14110F] tabular-nums">
                          {selectedApplicant?.proposedAmountMinor
                            ? formatInrMinor(selectedApplicant.proposedAmountMinor)
                            : formatInrMinor(detail.totalAmountMinor)}
                        </strong>
                      </span>
                      {selectedApplicant && (
                        <>
                          <span>·</span>
                          <span>Applied: {formatDateShort(selectedApplicant.appliedAt)}</span>
                        </>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="py-4 text-center text-xs text-[#6F675E]">
                    No creator selected yet.
                  </div>
                )}
              </AdminCard>
            </div>

            {/* E. Sub-Tabs Navigation */}
            <div
              className="flex flex-wrap gap-1.5 rounded-2xl border border-[#E7E0D5] bg-white p-1.5 w-fit max-w-full"
              role="tablist"
              aria-label="Assignment detail sections"
            >
              {[
                { key: 'overview' as const, label: 'Overview & Scope', icon: Briefcase },
                {
                  key: 'applicants' as const,
                  label: 'Applicants & Selection',
                  icon: Users,
                  count: detail.applicationSummary.totalApplicants,
                },
                {
                  key: 'milestones' as const,
                  label: 'Milestones & Deliverables',
                  icon: FileCheck2,
                  count: detail.deliverables.length,
                },
                {
                  key: 'payments' as const,
                  label: 'Payments & Escrow',
                  icon: CreditCard,
                  count: detail.payments.length,
                },
                {
                  key: 'disputes' as const,
                  label: 'Disputes & Cancellations',
                  icon: Scale,
                  count: detail.disputes.length + detail.cancellations.length,
                },
                {
                  key: 'audit' as const,
                  label: 'Audit Trail',
                  icon: History,
                  count: detail.auditLogs.length,
                },
              ].map((tab) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => setActiveTab(tab.key)}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                      isSelected
                        ? 'bg-[#FFD64A] text-[#14110F]'
                        : 'text-[#6F675E] hover:bg-[#FAF6EF] hover:text-[#14110F]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                          isSelected ? 'bg-[#14110F] text-[#FFD64A]' : 'bg-[#FAF6EF] text-[#6F675E]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: OVERVIEW & SCOPE */}
            {activeTab === 'overview' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <AdminCard className="lg:col-span-8 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFE9DF]">
                    <h2 className="text-sm font-extrabold text-[#14110F]">
                      Brief Scope &amp; Deliverable Summary
                    </h2>
                    <AdminBadge variant="neutral" size="sm">
                      {detail.source === 'DIRECT_HIRE' ? 'Direct Hire' : 'Assignment Brief'}
                    </AdminBadge>
                  </div>
                  <p className="text-sm text-[#14110F] leading-relaxed whitespace-pre-line">
                    {detail.description ||
                      detail.assignment?.description ||
                      'No additional project description provided.'}
                  </p>
                </AdminCard>

                <AdminCard className="lg:col-span-4 p-5 space-y-3 text-xs">
                  <h2 className="text-sm font-extrabold text-[#14110F] pb-2 border-b border-[#EFE9DF]">
                    Metadata &amp; Schedule
                  </h2>
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F675E]">Project ID</span>
                      <button
                        type="button"
                        onClick={() => void handleCopyId()}
                        className="inline-flex items-center gap-1 font-mono-code font-bold text-[#14110F] hover:text-[#2B73C2]"
                      >
                        <span>{detail.id.slice(0, 12)}…</span>
                        <Copy className="w-3 h-3" />
                        {copiedId && <span className="text-[#2E9E6B]">Copied</span>}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F675E]">Category</span>
                      <span className="font-semibold text-[#14110F]">
                        {detail.assignment?.category || '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F675E]">Location</span>
                      <span className="font-semibold text-[#14110F]">
                        {detail.assignment?.city || (detail.assignment?.isRemote ? 'Remote' : '—')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F675E]">Budget Range</span>
                      <span className="font-mono-code font-bold text-[#14110F] tabular-nums">
                        {detail.assignment?.budgetMinMinor && detail.assignment?.budgetMaxMinor
                          ? `${formatInrMinor(detail.assignment.budgetMinMinor)} – ${formatInrMinor(detail.assignment.budgetMaxMinor)}`
                          : formatInrMinor(detail.totalAmountMinor)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F675E]">Brief Deadline</span>
                      <span className="font-semibold text-[#14110F]">
                        {formatDateShort(detail.assignment?.deadline)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F675E]">Created</span>
                      <span className="font-mono-code text-[#14110F]">
                        {formatDateTimeShort(detail.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#6F675E]">Last Updated</span>
                      <span className="font-mono-code text-[#14110F]">
                        {formatDateTimeShort(detail.updatedAt)}
                      </span>
                    </div>
                  </div>
                </AdminCard>
              </div>
            )}

            {/* TAB 2: APPLICANTS & SELECTION */}
            {activeTab === 'applicants' && (
              <div className="space-y-4">
                {!detail.applicationsAvailable && (
                  <div className="rounded-2xl border border-[#BDD8F8] bg-[#EBF3FD] px-4 py-3 text-xs text-[#1B4E8A] flex items-start gap-2.5">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong className="block">
                        Full Applicant &amp; Brief Feed Requires Backend Enrichment
                      </strong>
                      <span>
                        <code className="font-mono-code">
                          GET /api/v1/admin/projects/{detail.id}
                        </code>{' '}
                        currently returns project, deliverables, disputes, and payments without
                        joining <code className="font-mono-code">assignment.applications</code> or{' '}
                        <code className="font-mono-code">project.invitations</code>. Once added on
                        the API, all applicants, pitches, quotes, and invites appear here
                        automatically.
                      </span>
                    </div>
                  </div>
                )}

                <AdminCard padding="none" className="overflow-hidden">
                  <div className="p-4 border-b border-[#E7E0D5] flex flex-wrap items-center justify-between gap-3 bg-[#FDFBF7]">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { key: 'ALL', label: 'All' },
                          { key: 'SELECTED', label: 'Selected' },
                          { key: 'SHORTLISTED', label: 'Shortlisted' },
                          { key: 'APPLIED', label: 'Applied' },
                          { key: 'REJECTED', label: 'Rejected' },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => setApplicantFilter(f.key)}
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                            applicantFilter === f.key
                              ? 'bg-[#14110F] border-[#14110F] text-white'
                              : 'bg-white border-[#E7E0D5] text-[#6F675E]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs text-[#6F675E] tabular-nums">
                      Showing {filteredApplicants.length} of {detail.applications.length}
                    </span>
                  </div>

                  {filteredApplicants.length === 0 ? (
                    <div className="p-10 text-center text-xs text-[#6F675E]">
                      {detail.applications.length === 0
                        ? detail.applicationsAvailable
                          ? 'Direct-hire project with 0 brief applicants.'
                          : 'No inline applicant records returned by API yet.'
                        : 'No applicants match the selected status filter.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[820px] text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase tracking-wider text-[11px]">
                            <th className="py-3 px-4 font-bold">Creator</th>
                            <th className="py-3 px-4 font-bold">Pitch / Cover Note</th>
                            <th className="py-3 px-4 font-bold">Proposed Quote</th>
                            <th className="py-3 px-4 font-bold">Status</th>
                            <th className="py-3 px-4 font-bold">Applied</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFE9DF]">
                          {filteredApplicants.map((app) => (
                            <tr
                              key={app.applicationId}
                              className={
                                app.isSelected
                                  ? 'bg-[#E6F4EC]/40 hover:bg-[#E6F4EC]/60'
                                  : 'hover:bg-[#FDFBF7]'
                              }
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <Link
                                    href={`/admin/users/${app.applicantUserId}`}
                                    className="font-bold text-[#14110F] hover:text-[#2B73C2] hover:underline"
                                  >
                                    {app.name}
                                  </Link>
                                  {app.isVerified && (
                                    <AdminBadge variant="info" size="sm">
                                      Verified
                                    </AdminBadge>
                                  )}
                                  {app.isSelected && (
                                    <AdminBadge variant="success" size="sm">
                                      Selected
                                    </AdminBadge>
                                  )}
                                </div>
                                <div className="text-[11px] text-[#6F675E]">
                                  {app.email}
                                  {app.city ? ` · ${app.city}` : ''}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-[#14110F] max-w-md">
                                <p className="line-clamp-2">{app.coverNote || '—'}</p>
                              </td>
                              <td className="py-3 px-4 font-mono-code font-bold text-[#14110F] tabular-nums">
                                {app.proposedAmountMinor
                                  ? formatInrMinor(app.proposedAmountMinor)
                                  : '—'}
                              </td>
                              <td className="py-3 px-4">
                                <AdminBadge variant={getStatusBadgeVariant(app.status)} size="sm">
                                  {app.status}
                                </AdminBadge>
                              </td>
                              <td className="py-3 px-4 text-[#6F675E] whitespace-nowrap">
                                {formatDateShort(app.appliedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </AdminCard>

                {detail.invites.length > 0 && (
                  <AdminCard className="p-5 space-y-3">
                    <h3 className="text-sm font-extrabold text-[#14110F]">
                      Brand Invites Sent ({detail.invites.length})
                    </h3>
                    <div className="divide-y divide-[#EFE9DF] text-xs">
                      {detail.invites.map((inv) => (
                        <div
                          key={inv.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div>
                            <span className="font-bold text-[#14110F]">{inv.name}</span>
                            {inv.email && <span className="text-[#6F675E] ml-2">{inv.email}</span>}
                          </div>
                          <div className="flex items-center gap-2">
                            <AdminBadge variant={getStatusBadgeVariant(inv.status)} size="sm">
                              {inv.status}
                            </AdminBadge>
                            <span className="text-[#6F675E]">{formatDateShort(inv.sentAt)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </AdminCard>
                )}
              </div>
            )}

            {/* TAB 3: MILESTONES & DELIVERABLES */}
            {activeTab === 'milestones' && (
              <div className="space-y-4">
                {detail.deliverables.length === 0 ? (
                  <AdminCard className="p-10 text-center text-xs text-[#6F675E]">
                    No milestones or deliverables created for this project yet.
                  </AdminCard>
                ) : (
                  detail.deliverables.map((deliv, idx) => {
                    const submissions = deliv.submissions?.length
                      ? deliv.submissions
                      : deliv.latestSubmission
                        ? [deliv.latestSubmission]
                        : [];

                    return (
                      <AdminCard key={deliv.id} className="p-5 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-mono-code font-bold text-[#6F675E]">
                                Milestone #{idx + 1}
                              </span>
                              <AdminBadge variant={getStatusBadgeVariant(deliv.status)} size="sm">
                                {deliv.status}
                              </AdminBadge>
                            </div>
                            <h3 className="text-base font-extrabold text-[#14110F] mt-1">
                              {deliv.title}
                            </h3>
                          </div>

                          <div className="text-left sm:text-right">
                            <div className="text-base font-extrabold font-mono-code text-[#14110F] tabular-nums">
                              {formatInrMinor(deliv.amountMinor)}
                            </div>
                            <div className="text-[11px] text-[#6F675E]">
                              Due: {formatDateShort(deliv.dueDate)} · {deliv.submissionsCount}{' '}
                              submission{deliv.submissionsCount === 1 ? '' : 's'}
                            </div>
                          </div>
                        </div>

                        {deliv.description && (
                          <p className="text-xs text-[#6F675E]">{deliv.description}</p>
                        )}

                        {submissions.length > 0 && (
                          <div className="pt-3 border-t border-[#EFE9DF] space-y-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[#6F675E]">
                              Submission History
                            </span>
                            {submissions.map((sub) => (
                              <div
                                key={sub.id}
                                className="rounded-xl bg-[#FAF6EF] border border-[#E7E0D5] p-3 text-xs space-y-1"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-bold text-[#14110F]">
                                    {sub.version ? `Submission v${sub.version}` : 'Submission'}
                                  </span>
                                  <div className="flex items-center gap-2">
                                    {sub.reviewStatus && (
                                      <AdminBadge
                                        variant={getStatusBadgeVariant(sub.reviewStatus)}
                                        size="sm"
                                      >
                                        {sub.reviewStatus}
                                      </AdminBadge>
                                    )}
                                    <span className="text-[#6F675E]">
                                      {formatDateTimeShort(sub.submittedAt || sub.createdAt)}
                                    </span>
                                  </div>
                                </div>
                                {sub.submissionNotes && (
                                  <p className="text-[#14110F]">{sub.submissionNotes}</p>
                                )}
                                {sub.reviewNotes && (
                                  <p className="text-[#6F675E] italic">
                                    Review notes: {sub.reviewNotes}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </AdminCard>
                    );
                  })
                )}
              </div>
            )}

            {/* TAB 4: PAYMENTS & ESCROW */}
            {activeTab === 'payments' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <AdminCard className="p-4">
                    <span className="text-[10px] font-bold uppercase text-[#6F675E]">
                      Gross Contract
                    </span>
                    <p className="text-lg font-extrabold text-[#14110F] mt-1 font-mono-code tabular-nums">
                      {formatInrMinor(detail.financialSummary.contractValueMinor)}
                    </p>
                  </AdminCard>
                  <AdminCard className="p-4">
                    <span className="text-[10px] font-bold uppercase text-[#6F675E]">Escrowed</span>
                    <p className="text-lg font-extrabold text-[#14110F] mt-1 font-mono-code tabular-nums">
                      {formatInrMinor(detail.financialSummary.escrowedMinor)}
                    </p>
                  </AdminCard>
                  <AdminCard className="p-4">
                    <span className="text-[10px] font-bold uppercase text-[#6F675E]">
                      Platform Fee Snapshot
                    </span>
                    <p className="text-lg font-extrabold text-[#14110F] mt-1 font-mono-code tabular-nums">
                      {detail.financialSummary.platformFeeMinor !== null
                        ? formatInrMinor(detail.financialSummary.platformFeeMinor)
                        : '—'}
                    </p>
                  </AdminCard>
                  <AdminCard className="p-4">
                    <span className="text-[10px] font-bold uppercase text-[#6F675E]">
                      Released Work
                    </span>
                    <p className="text-lg font-extrabold text-[#2E9E6B] mt-1 font-mono-code tabular-nums">
                      {formatInrMinor(detail.financialSummary.releasedMinor)}
                    </p>
                  </AdminCard>
                  <AdminCard className="p-4">
                    <span className="text-[10px] font-bold uppercase text-[#6F675E]">Refunded</span>
                    <p className="text-lg font-extrabold text-[#D8483C] mt-1 font-mono-code tabular-nums">
                      {formatInrMinor(detail.financialSummary.refundedMinor)}
                    </p>
                  </AdminCard>
                </div>

                <AdminCard padding="none" className="overflow-hidden">
                  <div className="p-4 border-b border-[#E7E0D5] flex items-center justify-between bg-[#FDFBF7]">
                    <h2 className="text-sm font-extrabold text-[#14110F]">
                      Escrow Payment Intents
                    </h2>
                    <Link
                      href="/admin/payments"
                      className="text-xs font-bold text-[#2B73C2] hover:underline"
                    >
                      Open Payments Ledger ↗
                    </Link>
                  </div>

                  {detail.payments.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#6F675E]">
                      No escrow payment intents created for this project yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[780px] text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase text-[11px]">
                            <th className="py-3 px-4 font-bold">Intent ID</th>
                            <th className="py-3 px-4 font-bold">Amount</th>
                            <th className="py-3 px-4 font-bold">Provider / Gateway ID</th>
                            <th className="py-3 px-4 font-bold">Status</th>
                            <th className="py-3 px-4 font-bold">Refunds</th>
                            <th className="py-3 px-4 font-bold">Created</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFE9DF]">
                          {detail.payments.map((pi) => (
                            <tr key={pi.id} className="hover:bg-[#FDFBF7]">
                              <td className="py-3 px-4 font-mono-code text-[#14110F]">
                                {pi.id.slice(0, 12)}…
                              </td>
                              <td className="py-3 px-4 font-mono-code font-bold text-[#14110F] tabular-nums">
                                {formatInrMinor(pi.amountMinor)}
                                {pi.platformFeeMinor && (
                                  <span className="block text-[10px] font-normal text-[#6F675E]">
                                    Fee: {formatInrMinor(pi.platformFeeMinor)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono-code text-[#6F675E]">
                                <div>{pi.provider}</div>
                                <div className="text-[10px]">
                                  {pi.providerPaymentId || pi.providerOrderId || '—'}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <AdminBadge variant={getStatusBadgeVariant(pi.status)} size="sm">
                                  {pi.status}
                                </AdminBadge>
                              </td>
                              <td className="py-3 px-4 tabular-nums">{pi.refundsCount}</td>
                              <td className="py-3 px-4 text-[#6F675E]">
                                {formatDateShort(pi.createdAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </AdminCard>

                {detail.refunds.length > 0 && (
                  <AdminCard className="p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-extrabold text-[#14110F]">
                        Refund Requests ({detail.refunds.length})
                      </h3>
                      <Link
                        href="/admin/refunds"
                        className="text-xs font-bold text-[#2B73C2] hover:underline"
                      >
                        Manage Dual-Approval Refunds ↗
                      </Link>
                    </div>
                    <div className="divide-y divide-[#EFE9DF] text-xs">
                      {detail.refunds.map((ref) => (
                        <div
                          key={ref.id}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-mono-code font-bold text-[#14110F] tabular-nums">
                              {formatInrMinor(ref.amountMinor)}
                            </span>
                            <span className="text-[#6F675E] ml-2">Reason: {ref.reason}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <AdminBadge variant={getStatusBadgeVariant(ref.status)} size="sm">
                              {ref.status}
                            </AdminBadge>
                            {ref.approvalStatus && (
                              <AdminBadge variant="warning" size="sm">
                                Approval: {ref.approvalStatus}
                              </AdminBadge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </AdminCard>
                )}
              </div>
            )}

            {/* TAB 5: DISPUTES & CANCELLATIONS */}
            {activeTab === 'disputes' && (
              <div className="space-y-4">
                <AdminCard className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-extrabold text-[#14110F]">
                      Disputes &amp; Evidence ({detail.disputes.length})
                    </h2>
                    <Link
                      href="/admin/disputes"
                      className="text-xs font-bold text-[#2B73C2] hover:underline"
                    >
                      Open Disputes Queue ↗
                    </Link>
                  </div>

                  {detail.disputes.length === 0 ? (
                    <p className="text-xs text-[#6F675E] py-4">
                      No disputes raised on this project.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {detail.disputes.map((d) => (
                        <div
                          key={d.id}
                          className="rounded-xl border border-[#F6C4C0] bg-[#FBE9E7]/40 p-4 text-xs space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono-code font-bold text-[#14110F]">
                              Dispute {d.id.slice(0, 10)}…
                            </span>
                            <AdminBadge variant={getStatusBadgeVariant(d.status)} size="sm" dot>
                              {d.status}
                            </AdminBadge>
                          </div>
                          {d.reason && <p className="font-semibold text-[#14110F]">{d.reason}</p>}
                          {d.description && <p className="text-[#6F675E]">{d.description}</p>}
                          {d.evidence && d.evidence.length > 0 && (
                            <div className="pt-2 border-t border-[#F6C4C0]/60 space-y-1">
                              <span className="font-bold text-[#14110F]">
                                Evidence ({d.evidence.length})
                              </span>
                              {d.evidence.map((ev) => (
                                <div key={ev.id} className="text-[#6F675E]">
                                  • {ev.notes || ev.description || ev.fileUrl || ev.id}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </AdminCard>

                <AdminCard className="p-5 space-y-3">
                  <h2 className="text-sm font-extrabold text-[#14110F]">
                    Cancellations ({detail.cancellations.length})
                  </h2>
                  {detail.cancellations.length === 0 ? (
                    <p className="text-xs text-[#6F675E] py-4">No cancellation requests.</p>
                  ) : (
                    <div className="divide-y divide-[#EFE9DF] text-xs">
                      {detail.cancellations.map((c) => (
                        <div key={c.id} className="py-2.5 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-bold text-[#14110F]">
                              {c.reason || 'Cancellation requested'}
                            </span>
                            <span className="block text-[#6F675E]">
                              {formatDateTimeShort(c.createdAt)}
                            </span>
                          </div>
                          <AdminBadge variant={getStatusBadgeVariant(c.status)} size="sm">
                            {c.status}
                          </AdminBadge>
                        </div>
                      ))}
                    </div>
                  )}
                </AdminCard>
              </div>
            )}

            {/* TAB 6: AUDIT TRAIL */}
            {activeTab === 'audit' && (
              <AdminCard padding="none" className="overflow-hidden">
                <div className="p-4 border-b border-[#E7E0D5] bg-[#FDFBF7] flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-[#14110F]">
                    Project Moderation &amp; Lifecycle Audit Trail
                  </h2>
                  <Link
                    href={`/admin/audit`}
                    className="text-xs font-bold text-[#2B73C2] hover:underline"
                  >
                    Global Audit Log ↗
                  </Link>
                </div>

                {detail.auditLogs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#6F675E]">
                    No audit entries recorded for this project yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[740px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#FAF6EF] border-b border-[#E7E0D5] text-[#6F675E] uppercase text-[11px]">
                          <th className="py-3 px-4 font-bold">Action</th>
                          <th className="py-3 px-4 font-bold">Actor</th>
                          <th className="py-3 px-4 font-bold">Reason &amp; Metadata</th>
                          <th className="py-3 px-4 font-bold">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE9DF]">
                        {detail.auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-[#FDFBF7]">
                            <td className="py-3 px-4">
                              <AdminBadge variant="brand" size="sm">
                                {log.action}
                              </AdminBadge>
                            </td>
                            <td className="py-3 px-4 font-mono-code text-[#14110F]">
                              {log.actorName || log.actorEmail || log.actorUserId || 'System'}
                            </td>
                            <td className="py-3 px-4 text-[#6F675E]">
                              <div>{log.reason || '—'}</div>
                              {log.metadata && (
                                <span className="font-mono-code text-[10px] text-[#A39A8F]">
                                  {JSON.stringify(log.metadata)}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-mono-code text-[#6F675E] whitespace-nowrap">
                              {formatDateTimeShort(log.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </AdminCard>
            )}
          </>
        )}

        {/* Moderation Modal */}
        <AdminModal
          isOpen={modModalOpen}
          onClose={() => setModModalOpen(false)}
          title="Moderate Project"
          subtitle={detail ? `Target: ${detail.title}` : ''}
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setModModalOpen(false)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant="danger"
                size="sm"
                loading={modBusy}
                onClick={handleExecuteModeration}
              >
                Enforce Action
              </AdminButton>
            </>
          }
        >
          <div className="space-y-4">
            {modError && (
              <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
                {modError}
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-[#14110F] block mb-1.5">
                Enforcement Action
              </label>
              <select
                className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                value={modAction}
                onChange={(e) => setModAction(e.target.value as typeof modAction)}
              >
                <option value="FLAG_UNDER_REVIEW">Flag Under Review (Notify Participants)</option>
                <option value="RESTRICT">Restrict (Freeze New Bids &amp; Deliverables)</option>
                <option value="SUSPEND">Suspend (Immediate Lock &amp; Escrow Freeze)</option>
                <option value="RESTORE">Restore (Lift All Restrictions)</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-[#14110F] block mb-1.5">
                Enforcement Reason &amp; Justification <span className="text-[#D8483C]">*</span>
              </label>
              <textarea
                className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                rows={3}
                value={modReason}
                onChange={(e) => setModReason(e.target.value)}
                placeholder="e.g. Terms violation, copyright dispute, quality hold..."
                required
              />
            </div>
          </div>
        </AdminModal>
      </div>
    </PermissionGate>
  );
}
