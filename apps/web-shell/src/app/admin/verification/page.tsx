'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Building2, ExternalLink, RefreshCw, Search, ShieldCheck, Video } from 'lucide-react';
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
import { useAuth } from '../../../providers/auth-provider';
import { hasAnyAdminPermission, type AdminUserLike } from '../../../lib/admin-permissions';
import type {
  AdminCreatorListItem,
  AdminCreatorListResponse,
  AdminClientListItem,
  AdminClientListResponse,
  AdminVerificationQueueItem,
  AdminVerificationQueueResponse,
} from '@creatorconnect/contracts';

type VerificationTab = 'submissions' | 'creators' | 'clients';

export default function AdminVerificationPage() {
  const { user } = useAuth();
  const canReadUsers = hasAnyAdminPermission(user as AdminUserLike | null | undefined, [
    'users.read',
  ]);

  const [activeTab, setActiveTab] = useState<VerificationTab>('submissions');
  const [submissions, setSubmissions] = useState<AdminVerificationQueueItem[]>([]);
  const [submissionCounts, setSubmissionCounts] = useState<
    AdminVerificationQueueResponse['counts'] | null
  >(null);
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState<string>('PENDING_REVIEW');
  const [submissionPlatformFilter, setSubmissionPlatformFilter] = useState<string>('ALL');

  const [creators, setCreators] = useState<AdminCreatorListItem[]>([]);
  const [clients, setClients] = useState<AdminClientListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'VERIFIED' | 'UNVERIFIED'>('ALL');

  // Badge Verify Modal (Creators & Clients)
  const [selectedEntity, setSelectedEntity] = useState<
    AdminCreatorListItem | AdminClientListItem | null
  >(null);
  const [verifyAction, setVerifyAction] = useState<boolean>(true);
  const [verifyReason, setVerifyReason] = useState('');

  // L2 Social Verification Decision Modal
  const [selectedSubmission, setSelectedSubmission] = useState<AdminVerificationQueueItem | null>(
    null,
  );
  const [submissionDecision, setSubmissionDecision] = useState<'APPROVE' | 'REJECT'>('APPROVE');
  const [submissionReason, setSubmissionReason] = useState('');
  const [cooldownHours, setCooldownHours] = useState('24');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!canReadUsers) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setFetchError(null);
    try {
      if (activeTab === 'submissions') {
        const params: Record<string, string | number> = { limit: 50 };
        if (search.trim()) params.search = search.trim();
        if (submissionStatusFilter !== 'ALL') params.status = submissionStatusFilter;
        if (submissionPlatformFilter !== 'ALL') params.platform = submissionPlatformFilter;

        const data = await apiClient.get<AdminVerificationQueueResponse>(
          '/api/v1/admin/verifications',
          { params },
        );
        setSubmissions(data?.items || []);
        setSubmissionCounts(data?.counts ?? null);
      } else {
        const params: Record<string, string | boolean> = {};
        if (search.trim()) params.search = search.trim();
        if (statusFilter === 'VERIFIED') params.isVerified = true;
        if (statusFilter === 'UNVERIFIED') params.isVerified = false;

        if (activeTab === 'creators') {
          const data = await apiClient.get<AdminCreatorListResponse>('/api/v1/admin/creators', {
            params,
          });
          setCreators(data?.items || []);
        } else {
          const data = await apiClient.get<AdminClientListResponse>('/api/v1/admin/clients', {
            params,
          });
          setClients(data?.items || []);
        }
      }
    } catch (err) {
      setSubmissions([]);
      setCreators([]);
      setClients([]);
      setFetchError(
        parseAdminApiError(err, 'Failed to load verification queue records from backend API.'),
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    canReadUsers,
    activeTab,
    search,
    statusFilter,
    submissionStatusFilter,
    submissionPlatformFilter,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleOpenVerifyModal = (
    item: AdminCreatorListItem | AdminClientListItem,
    isVerify: boolean,
  ) => {
    setSelectedEntity(item);
    setVerifyAction(isVerify);
    setVerifyReason('');
    setErrorMessage(null);
  };

  const handleOpenSubmissionModal = (
    item: AdminVerificationQueueItem,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    setSelectedSubmission(item);
    setSubmissionDecision(decision);
    setSubmissionReason('');
    setCooldownHours('24');
    setErrorMessage(null);
  };

  const handleExecuteVerification = async () => {
    if (!selectedEntity) return;
    if (!verifyReason.trim()) {
      setErrorMessage('A mandatory justification must be provided for audit compliance.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (activeTab === 'creators') {
        await apiClient.post(`/api/v1/admin/creators/${selectedEntity.id}/verify`, {
          isVerified: verifyAction,
          reason: verifyReason.trim(),
        });
      } else {
        await apiClient.post(`/api/v1/admin/clients/${selectedEntity.id}/verify`, {
          isVerified: verifyAction,
          reason: verifyReason.trim(),
        });
      }

      setSelectedEntity(null);
      await fetchData();
    } catch (err: unknown) {
      setErrorMessage(parseAdminApiError(err, 'Verification update failed.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteSubmissionDecision = async () => {
    if (!selectedSubmission) return;
    const trimmedReason = submissionReason.trim();
    if (submissionDecision === 'REJECT' && trimmedReason.length < 3) {
      setErrorMessage('A clear rejection reason is required for creator feedback and audit logs.');
      return;
    }

    const parsedCooldown = Number.parseInt(cooldownHours, 10);
    if (
      submissionDecision === 'REJECT' &&
      (Number.isNaN(parsedCooldown) || parsedCooldown < 0 || parsedCooldown > 720)
    ) {
      setErrorMessage('Cooldown hours must be between 0 and 720.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await apiClient.post(`/api/v1/admin/verifications/${selectedSubmission.id}/decision`, {
        decision: submissionDecision,
        ...(trimmedReason ? { reason: trimmedReason } : {}),
        ...(submissionDecision === 'REJECT' ? { cooldownHours: parsedCooldown } : {}),
      });
      setSelectedSubmission(null);
      await fetchData();
    } catch (err: unknown) {
      setErrorMessage(parseAdminApiError(err, 'Unable to submit verification decision.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const submissionColumns: Column<AdminVerificationQueueItem>[] = [
    {
      key: 'user',
      header: 'Creator & Account',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-bold text-[#14110F]">
            {row.userFullName || row.userHandle || row.userEmail}
          </span>
          <span className="text-xs text-[#6F675E]">
            {row.userEmail}
            {row.userHandle ? ` · @${row.userHandle}` : ''}
          </span>
        </div>
      ),
    },
    {
      key: 'platform',
      header: 'Platform & Method',
      render: (row) => (
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <AdminBadge variant="info" size="sm">
              {row.platform}
            </AdminBadge>
            <AdminBadge variant="neutral" size="sm">
              {row.method}
            </AdminBadge>
          </div>
          <span className="text-xs font-mono-code text-[#14110F]">@{row.submittedHandle}</span>
          {row.followersSnapshot !== null && (
            <span className="text-[11px] text-[#6F675E]">
              {row.followersSnapshot.toLocaleString()} followers
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'evidence',
      header: 'Verification Evidence',
      render: (row) => (
        <div className="flex flex-col gap-1 max-w-xs text-xs">
          {row.challengeCode && (
            <span className="font-mono-code text-[#14110F]">
              Code: <strong>{row.challengeCode}</strong>{' '}
              {row.challengeMatched ? '(Matched ✓)' : '(Not matched)'}
            </span>
          )}
          {row.bioSnippetSnapshot && (
            <span className="text-[#6F675E] truncate" title={row.bioSnippetSnapshot}>
              Bio: {row.bioSnippetSnapshot}
            </span>
          )}
          <div className="flex flex-wrap gap-2">
            {row.profileUrl && (
              <a
                href={row.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#1B7339] font-semibold hover:underline"
              >
                <span>Profile</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {(row.proofMediaPresignedUrl || row.proofUrl) && (
              <a
                href={row.proofMediaPresignedUrl || row.proofUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#7A5B00] font-semibold hover:underline"
              >
                <span>Proof Document</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Queue Status & SLA',
      render: (row) => (
        <div className="flex flex-col gap-1">
          <AdminBadge
            variant={
              row.status === 'VERIFIED'
                ? 'success'
                : row.status === 'REJECTED'
                  ? 'danger'
                  : 'warning'
            }
            size="sm"
            dot
          >
            {row.status}
          </AdminBadge>
          <span className="text-[11px] text-[#6F675E]">
            SLA: {Math.round(row.slaHoursElapsed)}h elapsed · Try #{row.attemptsCount}
          </span>
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Decision',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => {
        const actionable = row.status === 'PENDING_REVIEW' || row.status === 'CODE_ISSUED';
        return (
          <div className="flex items-center justify-end gap-2">
            <PermissionGate permission="users.update">
              {actionable ? (
                <>
                  <AdminButton
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenSubmissionModal(row, 'REJECT')}
                    className="text-xs text-[#D8483C] border-[#F6C4C0]"
                  >
                    Reject
                  </AdminButton>
                  <AdminButton
                    variant="primary"
                    size="sm"
                    onClick={() => handleOpenSubmissionModal(row, 'APPROVE')}
                    className="text-xs"
                  >
                    Approve L2
                  </AdminButton>
                </>
              ) : (
                <span className="text-[11px] text-[#6F675E]">
                  {row.reviewedByEmail ? `By ${row.reviewedByEmail}` : 'Reviewed'}
                </span>
              )}
            </PermissionGate>
          </div>
        );
      },
    },
  ];

  const creatorColumns: Column<AdminCreatorListItem>[] = [
    {
      key: 'name',
      header: 'Creator Profile',
      render: (row) => {
        const name = [row.firstName, row.lastName].filter(Boolean).join(' ') || row.email;
        return (
          <div className="flex flex-col">
            <span className="font-bold text-[#14110F]">{name}</span>
            <span className="text-xs text-[#6F675E]">
              {row.email} · {row.visibility} · {row.portfolioCount} portfolio items
            </span>
          </div>
        );
      },
    },
    {
      key: 'rating',
      header: 'Reputation',
      render: (row) => (
        <span className="text-xs font-bold text-[#C98A16]">
          ★ {Number(row.averageRating ?? 0).toFixed(2)} ({row.completedProjects} briefs)
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Badge Status',
      render: (row) => (
        <AdminBadge variant={row.isVerified ? 'success' : 'warning'} size="sm" dot>
          {row.isVerified ? 'VERIFIED' : 'PENDING'}
        </AdminBadge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Submitted',
      render: (row) => (
        <span className="text-xs text-[#6F675E]">
          {new Date(row.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Verification Decision',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <PermissionGate permission="users.update">
            {row.isVerified ? (
              <AdminButton
                variant="outline"
                size="sm"
                onClick={() => handleOpenVerifyModal(row, false)}
                className="text-xs text-[#D8483C] border-[#F6C4C0]"
              >
                Revoke Badge
              </AdminButton>
            ) : (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => handleOpenVerifyModal(row, true)}
                className="text-xs"
              >
                Approve Badge
              </AdminButton>
            )}
          </PermissionGate>
        </div>
      ),
    },
  ];

  const clientColumns: Column<AdminClientListItem>[] = [
    {
      key: 'name',
      header: 'Brand Organization',
      render: (row) => (
        <div className="flex flex-col">
          <span className="font-bold text-[#14110F]">{row.companyName}</span>
          <span className="text-xs text-[#6F675E]">
            {row.industry || 'General'} · {row.email}
          </span>
        </div>
      ),
    },
    {
      key: 'projects',
      header: 'Completed Briefs',
      render: (row) => (
        <span className="text-xs font-bold text-[#14110F]">{row.totalProjects} briefs funded</span>
      ),
    },
    {
      key: 'status',
      header: 'Badge Status',
      render: (row) => (
        <AdminBadge variant={row.isVerified ? 'success' : 'warning'} size="sm" dot>
          {row.isVerified ? 'VERIFIED' : 'PENDING'}
        </AdminBadge>
      ),
    },
    {
      key: 'createdAt',
      header: 'Joined',
      render: (row) => (
        <span className="text-xs text-[#6F675E]">
          {new Date(row.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Verification Decision',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <PermissionGate permission="users.update">
            {row.isVerified ? (
              <AdminButton
                variant="outline"
                size="sm"
                onClick={() => handleOpenVerifyModal(row, false)}
                className="text-xs text-[#D8483C] border-[#F6C4C0]"
              >
                Revoke Badge
              </AdminButton>
            ) : (
              <AdminButton
                variant="primary"
                size="sm"
                onClick={() => handleOpenVerifyModal(row, true)}
                className="text-xs"
              >
                Approve Badge
              </AdminButton>
            )}
          </PermissionGate>
        </div>
      ),
    },
  ];

  return (
    <PermissionGate permission="users.read" showLockedPlaceholder lockedRole="alert">
      <div className="space-y-6 font-sans-body">
        {/* Title */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#14110F] tracking-tight">
              Trust & Verification Queue
            </h1>
            <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
              Adjudicate L2 social verification submissions (YouTube/Instagram OAuth & bio proof)
              and creator/brand verification badges.
            </p>
          </div>

          <AdminButton
            variant="outline"
            size="sm"
            onClick={fetchData}
            loading={isLoading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            Refresh
          </AdminButton>
        </div>

        {/* Tabs */}
        {fetchError && <AdminErrorBanner error={fetchError} onRetry={fetchData} />}
        <div className="flex flex-wrap border-b border-[#E7E0D5] gap-6">
          <button
            onClick={() => setActiveTab('submissions')}
            className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors ${
              activeTab === 'submissions'
                ? 'border-[#FFD64A] text-[#14110F]'
                : 'border-transparent text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>L2 Social Submissions</span>
            {submissionCounts && (
              <AdminBadge variant="warning" size="sm">
                {submissionCounts.pendingReview}
              </AdminBadge>
            )}
          </button>

          <button
            onClick={() => setActiveTab('creators')}
            className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors ${
              activeTab === 'creators'
                ? 'border-[#FFD64A] text-[#14110F]'
                : 'border-transparent text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Creators & Production Talent</span>
          </button>

          <button
            onClick={() => setActiveTab('clients')}
            className={`pb-3 text-sm font-bold flex items-center gap-2 border-b-2 transition-colors ${
              activeTab === 'clients'
                ? 'border-[#FFD64A] text-[#14110F]'
                : 'border-transparent text-[#6F675E] hover:text-[#14110F]'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Brand Clients & Agencies</span>
          </button>
        </div>

        {/* Filter Bar */}
        <AdminCard padding="sm">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className={activeTab === 'submissions' ? 'sm:col-span-6' : 'sm:col-span-8'}>
              <AdminInput
                placeholder={
                  activeTab === 'submissions'
                    ? 'Search by creator email, handle, or social username...'
                    : activeTab === 'creators'
                      ? 'Search creator by name or specialty...'
                      : 'Search brand or company name...'
                }
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search className="w-4 h-4" />}
              />
            </div>

            {activeTab === 'submissions' ? (
              <>
                <div className="sm:col-span-3">
                  <AdminSelect
                    value={submissionStatusFilter}
                    onChange={(e) => setSubmissionStatusFilter(e.target.value)}
                    options={[
                      { value: 'PENDING_REVIEW', label: 'Pending Review' },
                      { value: 'CODE_ISSUED', label: 'Code Issued' },
                      { value: 'VERIFIED', label: 'Verified' },
                      { value: 'REJECTED', label: 'Rejected' },
                      { value: 'ALL', label: 'All Submissions' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-3">
                  <AdminSelect
                    value={submissionPlatformFilter}
                    onChange={(e) => setSubmissionPlatformFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Platforms' },
                      { value: 'YOUTUBE', label: 'YouTube' },
                      { value: 'INSTAGRAM', label: 'Instagram' },
                    ]}
                  />
                </div>
              </>
            ) : (
              <div className="sm:col-span-4">
                <AdminSelect
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'ALL' | 'VERIFIED' | 'UNVERIFIED')
                  }
                  options={[
                    { value: 'ALL', label: 'All Badges' },
                    { value: 'UNVERIFIED', label: 'Pending Verification' },
                    { value: 'VERIFIED', label: 'Verified Accounts' },
                  ]}
                />
              </div>
            )}
          </div>
        </AdminCard>

        {/* Data Table */}
        {activeTab === 'submissions' ? (
          <AdminTable columns={submissionColumns} data={submissions} isLoading={isLoading} />
        ) : activeTab === 'creators' ? (
          <AdminTable columns={creatorColumns} data={creators} isLoading={isLoading} />
        ) : (
          <AdminTable columns={clientColumns} data={clients} isLoading={isLoading} />
        )}

        {/* L2 Social Submission Decision Modal */}
        <AdminModal
          isOpen={Boolean(selectedSubmission)}
          onClose={() => setSelectedSubmission(null)}
          title={
            submissionDecision === 'APPROVE'
              ? 'Approve L2 Social Verification'
              : 'Reject Social Verification'
          }
          subtitle={
            selectedSubmission
              ? `${selectedSubmission.platform} @${selectedSubmission.submittedHandle} (${selectedSubmission.userEmail})`
              : ''
          }
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setSelectedSubmission(null)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant={submissionDecision === 'APPROVE' ? 'primary' : 'danger'}
                size="sm"
                loading={isSubmitting}
                onClick={handleExecuteSubmissionDecision}
              >
                Confirm {submissionDecision === 'APPROVE' ? 'Approval' : 'Rejection'}
              </AdminButton>
            </>
          }
        >
          <div className="space-y-4">
            {errorMessage && (
              <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
                {errorMessage}
              </div>
            )}

            <p className="text-xs sm:text-sm text-[#6F675E] leading-relaxed">
              {submissionDecision === 'APPROVE'
                ? 'Approving marks this social channel as verified, awards the L2 Verified badge on the creator profile, and records an immutable audit log.'
                : 'Rejecting notifies the creator with the reason below and starts a retry cooldown window.'}
            </p>

            <div>
              <label className="text-xs font-bold text-[#14110F] block mb-1.5">
                Decision Reason / Reviewer Notes{' '}
                {submissionDecision === 'REJECT' && <span className="text-[#D8483C]">*</span>}
              </label>
              <textarea
                className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                rows={3}
                value={submissionReason}
                onChange={(e) => setSubmissionReason(e.target.value)}
                placeholder={
                  submissionDecision === 'APPROVE'
                    ? 'Optional approval note (e.g. Bio challenge matched on public profile)...'
                    : 'Explain why proof failed (e.g. Challenge code missing from bio or screenshot unreadable)...'
                }
              />
            </div>

            {submissionDecision === 'REJECT' && (
              <AdminInput
                label="Retry Cooldown (Hours, 0–720)"
                type="number"
                min={0}
                max={720}
                value={cooldownHours}
                onChange={(e) => setCooldownHours(e.target.value)}
              />
            )}
          </div>
        </AdminModal>

        {/* Creator / Brand Badge Decision Modal */}
        <AdminModal
          isOpen={Boolean(selectedEntity)}
          onClose={() => setSelectedEntity(null)}
          title={verifyAction ? 'Approve Verified Badge' : 'Revoke Verified Badge'}
          subtitle={`Target: ${
            selectedEntity
              ? ('firstName' in selectedEntity
                  ? [selectedEntity.firstName, selectedEntity.lastName].filter(Boolean).join(' ')
                  : selectedEntity.companyName) ||
                selectedEntity.email ||
                selectedEntity.id
              : 'Profile'
          }`}
          footer={
            <>
              <AdminButton variant="outline" size="sm" onClick={() => setSelectedEntity(null)}>
                Cancel
              </AdminButton>
              <AdminButton
                variant={verifyAction ? 'primary' : 'danger'}
                size="sm"
                loading={isSubmitting}
                onClick={handleExecuteVerification}
              >
                Confirm Decision
              </AdminButton>
            </>
          }
        >
          <div className="space-y-4">
            {errorMessage && (
              <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
                {errorMessage}
              </div>
            )}

            <p className="text-xs sm:text-sm text-[#6F675E] leading-relaxed">
              {verifyAction
                ? 'Approving verification awards the blue authenticity badge on the mobile app, granting boosted discovery and milestone guarantees.'
                : 'Revoking verification removes the badge and demotes profile priority in search results.'}
            </p>

            <div>
              <label className="text-xs font-bold text-[#14110F] block mb-1.5">
                Verification Rationale & Evidence Note <span className="text-[#D8483C]">*</span>
              </label>
              <textarea
                className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
                rows={3}
                value={verifyReason}
                onChange={(e) => setVerifyReason(e.target.value)}
                placeholder="e.g. Showreel verified against Vimeo link, tax ID confirmed, or trademark match..."
                required
              />
            </div>
          </div>
        </AdminModal>
      </div>
    </PermissionGate>
  );
}
