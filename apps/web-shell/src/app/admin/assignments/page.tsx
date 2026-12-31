'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, Copy, RefreshCw, Search } from 'lucide-react';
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
import {
  formatAssignmentReferenceCode,
  formatInrMinor,
  type AdminProjectListRow,
} from '../../../lib/admin-assignments-service';

interface AdminProjectsListEnvelope {
  items: AdminProjectListRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export default function AdminAssignmentsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<AdminProjectListRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);

  // Moderation Action State
  const [selectedProject, setSelectedProject] = useState<AdminProjectListRow | null>(null);
  const [modAction, setModAction] = useState<
    'SUSPEND' | 'RESTRICT' | 'FLAG_UNDER_REVIEW' | 'RESTORE'
  >('FLAG_UNDER_REVIEW');
  const [modReason, setModReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);

  const fetchProjects = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const q = search.trim();
      const looksLikeRefOrIdOrEmail =
        q.toUpperCase().startsWith('ASG-') ||
        q.startsWith('#ASG-') ||
        q.includes('@') ||
        /^[0-9a-f-]{8,}$/i.test(q);
      const params: Record<string, string | number> = {
        page: looksLikeRefOrIdOrEmail ? 1 : page,
        limit: looksLikeRefOrIdOrEmail ? 100 : limit,
      };
      if (q && !looksLikeRefOrIdOrEmail) params.search = q;
      if (statusFilter !== 'ALL') params.status = statusFilter;

      const data = await apiClient.get<AdminProjectsListEnvelope>('/api/v1/admin/projects', {
        params,
      });
      if (data?.items) {
        setProjects(data.items);
        setTotal(data.total ?? data.items.length);
      } else {
        setProjects([]);
        setTotal(0);
      }
    } catch (err) {
      setProjects([]);
      setTotal(0);
      setFetchError(parseAdminApiError(err, 'Failed to retrieve marketplace projects from API.'));
    } finally {
      setIsLoading(false);
    }
  }, [page, limit, search, statusFilter]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  const handleCopyRef = useCallback(async (row: AdminProjectListRow) => {
    const code = formatAssignmentReferenceCode(
      row.assignmentId || row.id,
      row.createdAt,
      row.assignmentCode,
    );
    try {
      await navigator.clipboard.writeText(code);
      setCopiedRowId(row.id);
      window.setTimeout(() => {
        setCopiedRowId((prev) => (prev === row.id ? null : prev));
      }, 1800);
    } catch {
      // Ignore clipboard error silently
    }
  }, []);

  const visibleProjects = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^#/, '');
    if (!q) return projects;
    return projects.filter((row) => {
      const refCode = formatAssignmentReferenceCode(
        row.assignmentId || row.id,
        row.createdAt,
        row.assignmentCode,
      ).toLowerCase();
      return (
        refCode.includes(q) ||
        row.id.toLowerCase().includes(q) ||
        (row.assignmentId || '').toLowerCase().includes(q) ||
        (row.assignmentCode || '').toLowerCase().includes(q) ||
        row.title.toLowerCase().includes(q) ||
        (row.clientEmail || '').toLowerCase().includes(q) ||
        (row.talentEmail || '').toLowerCase().includes(q)
      );
    });
  }, [projects, search]);

  const handleOpenModeration = (p: AdminProjectListRow) => {
    setSelectedProject(p);
    setModAction('FLAG_UNDER_REVIEW');
    setModReason('');
    setErrorMsg(null);
  };

  const handleExecuteModeration = async () => {
    if (!selectedProject || isSubmitting) return;
    if (!modReason.trim()) {
      setErrorMsg('A detailed reason is required for project moderation actions.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await apiClient.post(`/api/v1/admin/projects/${selectedProject.id}/moderate`, {
        action: modAction,
        reason: modReason.trim(),
      });
      setSelectedProject(null);
      await fetchProjects();
    } catch (err) {
      setErrorMsg(parseAdminApiError(err, 'Moderation action failed.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: Column<AdminProjectListRow>[] = [
    {
      key: 'title',
      header: 'Brief Title & Reference ID',
      render: (row) => {
        const refCode = formatAssignmentReferenceCode(
          row.assignmentId || row.id,
          row.createdAt,
          row.assignmentCode,
        );
        const isCopied = copiedRowId === row.id;
        return (
          <div className="flex flex-col max-w-md gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void handleCopyRef(row);
                }}
                title="Copy reference code"
                className="inline-flex items-center gap-1 rounded-md border border-[#E7E0D5] bg-[#FAF6EF] hover:bg-[#FFD64A] px-1.5 py-0.5 font-mono-code text-[10px] font-bold text-[#14110F] transition-colors"
              >
                <span>#{refCode}</span>
                {isCopied ? (
                  <Check className="w-2.5 h-2.5 text-[#2E9E6B]" />
                ) : (
                  <Copy className="w-2.5 h-2.5 text-[#6F675E]" />
                )}
              </button>
              <Link
                href={`/admin/assignments/${row.id}`}
                onClick={(e) => e.stopPropagation()}
                className="font-bold text-[#14110F] hover:underline line-clamp-1"
              >
                {row.title}
              </Link>
            </div>
            <span className="text-xs text-[#6F675E] font-mono-code truncate">
              {row.clientEmail || row.clientId} · {row.talentEmail || row.talentId}
            </span>
          </div>
        );
      },
    },
    {
      key: 'budget',
      header: 'Contract Value',
      render: (row) => (
        <span className="font-bold text-[#14110F] font-mono-code tabular-nums">
          {formatInrMinor(row.totalAmountMinor)}
        </span>
      ),
    },
    {
      key: 'dispute',
      header: 'Deliverables & Applicants',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-[#6F675E] tabular-nums">
            {row.deliverablesCount} milestones
          </span>
          {typeof row.applicationsCount === 'number' && (
            <AdminBadge variant={row.applicationsCount > 0 ? 'info' : 'neutral'} size="sm">
              {row.applicationsCount > 0 ? `${row.applicationsCount} applied` : 'Direct hire'}
            </AdminBadge>
          )}
          {row.hasDispute && (
            <AdminBadge variant="danger" size="sm" dot>
              DISPUTED
            </AdminBadge>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Project Lifecycle',
      render: (row) => (
        <AdminBadge
          variant={
            row.status === 'COMPLETED'
              ? 'success'
              : row.status === 'IN_PROGRESS' || row.status === 'SUBMITTED'
                ? 'info'
                : row.status === 'DISPUTED' ||
                    row.status === 'SUSPENDED' ||
                    row.status === 'CANCELLED'
                  ? 'danger'
                  : 'neutral'
          }
          size="sm"
        >
          {row.status}
        </AdminBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Operations',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
          <Link
            href={`/admin/assignments/${row.id}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[#E7E0D5] bg-white hover:bg-[#FAF6EF] text-xs font-bold text-[#14110F] transition-colors"
          >
            <span>View Details</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#6F675E]" />
          </Link>
          <PermissionGate permission="projects.moderate">
            <AdminButton
              variant="outline"
              size="sm"
              onClick={(e) => {
                e.stopPropagation();
                handleOpenModeration(row);
              }}
              className="text-xs"
            >
              Moderate
            </AdminButton>
          </PermissionGate>
        </div>
      ),
    },
  ];

  return (
    <PermissionGate permission="projects.read" showLockedPlaceholder lockedRole="alert">
      <div className="space-y-6 font-sans-body">
        {/* Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
              Assignments &amp; Projects Governance
            </h1>
            <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
              Inspect brief scope, creator applications, selected talent, milestone escrows, and
              disputes. Click any row for full governance details.
            </p>
          </div>

          <AdminButton
            variant="outline"
            size="sm"
            onClick={() => void fetchProjects()}
            loading={isLoading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </AdminButton>
        </div>

        {/* Filter Bar */}
        {fetchError && <AdminErrorBanner error={fetchError} onRetry={() => void fetchProjects()} />}
        <AdminCard padding="sm">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-8">
              <AdminInput
                placeholder="Search by ASG code, project title, UUID, brand or creator email..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                icon={<Search className="w-4 h-4" />}
              />
            </div>

            <div className="sm:col-span-4">
              <AdminSelect
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                options={[
                  { value: 'ALL', label: 'All Project Statuses' },
                  { value: 'PUBLISHED', label: 'Open Briefs (PUBLISHED)' },
                  { value: 'IN_PROGRESS', label: 'In Progress (IN_PROGRESS)' },
                  { value: 'SUBMITTED', label: 'Work Submitted (SUBMITTED)' },
                  { value: 'COMPLETED', label: 'Completed & Released (COMPLETED)' },
                  { value: 'DISPUTED', label: 'Disputed (DISPUTED)' },
                  { value: 'SUSPENDED', label: 'Suspended (SUSPENDED)' },
                  { value: 'CANCELLED', label: 'Cancelled (CANCELLED)' },
                ]}
              />
            </div>
          </div>
        </AdminCard>

        {/* Table */}
        <AdminTable
          columns={columns}
          data={visibleProjects}
          isLoading={isLoading}
          onRowClick={(row) => router.push(`/admin/assignments/${row.id}`)}
          pagination={{
            currentPage: page,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            onPageChange: (p) => setPage(p),
          }}
        />

        {/* Moderation Modal */}
        <AdminModal
          isOpen={Boolean(selectedProject)}
          onClose={() => setSelectedProject(null)}
          title="Project Moderation Action"
          subtitle={`Target: ${selectedProject?.title}`}
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setSelectedProject(null)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant="danger"
                size="sm"
                loading={isSubmitting}
                onClick={handleExecuteModeration}
              >
                Enforce Action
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
                Select Enforcement Action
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
                placeholder="e.g. Terms violation, prohibited commercial content, copyright dispute..."
                required
              />
            </div>
          </div>
        </AdminModal>
      </div>
    </PermissionGate>
  );
}
