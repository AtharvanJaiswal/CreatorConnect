'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Star, Search, RefreshCw, Flag } from 'lucide-react';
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
import type { AdminReviewListItem, AdminReviewListResponse } from '@creatorconnect/contracts';

interface QueueReviewReport {
  id: string;
  reason: string;
  details: string;
  status: string;
  createdAt: string;
  reporter?: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
}

interface ModerationQueueItem {
  id: string;
  reports?: QueueReviewReport[];
}

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState<AdminReviewListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<AdminErrorState | null>(null);
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reportsByReviewId, setReportsByReviewId] = useState<Record<string, QueueReviewReport[]>>(
    {},
  );
  const [loadingReportsDetail, setLoadingReportsDetail] = useState(false);

  // Moderate Review Modal
  const [selectedReview, setSelectedReview] = useState<AdminReviewListItem | null>(null);
  const [modAction, setModAction] = useState<'FLAG' | 'HIDE' | 'REMOVE' | 'RESTORE'>('HIDE');
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReviews = useCallback(async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const params: Record<string, any> = {};
      if (ratingFilter !== 'ALL') {
        params.minRating = parseInt(ratingFilter, 10);
        params.maxRating = parseInt(ratingFilter, 10);
      }
      if (statusFilter !== 'ALL' && statusFilter !== 'REPORTED_ONLY') {
        params.status = statusFilter;
      } else if (statusFilter === 'REPORTED_ONLY') {
        params.limit = 100;
      }

      const [data, queueRes] = await Promise.all([
        apiClient.get<AdminReviewListResponse>('/api/v1/admin/reviews', { params }),
        apiClient
          .get<{ items: ModerationQueueItem[] }>('/api/v1/reviews/moderation-queue', {
            params: { limit: 50 },
          })
          .catch(() => ({ items: [] as ModerationQueueItem[] })),
      ]);

      const reportMap: Record<string, QueueReviewReport[]> = {};
      for (const item of queueRes?.items || []) {
        if (Array.isArray(item.reports) && item.reports.length > 0) {
          reportMap[item.id] = item.reports;
        }
      }

      setReportsByReviewId(reportMap);
      setReviews(data?.items || []);
    } catch (err) {
      setReviews([]);
      setFetchError(parseAdminApiError(err, 'Failed to fetch platform reviews from backend API.'));
    } finally {
      setIsLoading(false);
    }
  }, [ratingFilter, statusFilter]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const handleOpenModeration = (review: AdminReviewListItem) => {
    setSelectedReview(review);
    setModAction(review.status === 'HIDDEN' ? 'RESTORE' : 'HIDE');
    setReason('');
    setError(null);

    if (review.reportsCount > 0 && !reportsByReviewId[review.id]) {
      setLoadingReportsDetail(true);
      apiClient
        .get<{ items: ModerationQueueItem[] }>('/api/v1/reviews/moderation-queue', {
          params: { status: review.status, limit: 50 },
        })
        .then((queueRes) => {
          const match = (queueRes?.items || []).find((item) => item.id === review.id);
          if (match?.reports && match.reports.length > 0) {
            setReportsByReviewId((prev) => ({ ...prev, [review.id]: match.reports! }));
          }
        })
        .catch(() => {
          // Queue endpoint requires ADMIN role; reportsCount badge still displays count
        })
        .finally(() => {
          setLoadingReportsDetail(false);
        });
    }
  };

  const handleExecuteModeration = async () => {
    if (!selectedReview) return;
    if (reason.trim().length < 5) {
      setError('Please provide at least 5 characters of audit justification.');
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      await apiClient.post(`/api/v1/admin/reviews/${selectedReview.id}/moderate`, {
        action: modAction,
        reason: reason.trim(),
      });
      setSelectedReview(null);
      await fetchReviews();
    } catch (err: unknown) {
      setError(parseAdminApiError(err, 'Review moderation failed.').detail);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (statusFilter === 'REPORTED_ONLY' && r.reportsCount === 0 && r.status !== 'FLAGGED') {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          r.feedback.toLowerCase().includes(q) ||
          r.projectId.toLowerCase().includes(q) ||
          (r.projectTitle || '').toLowerCase().includes(q) ||
          r.reviewerEmail.toLowerCase().includes(q) ||
          r.revieweeEmail.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [reviews, statusFilter, search]);

  const columns: Column<AdminReviewListItem>[] = [
    {
      key: 'rating',
      header: 'Score',
      render: (row) => (
        <span className="font-extrabold text-sm text-[#C98A16] font-mono-code flex items-center gap-1">
          <Star className="w-4 h-4 fill-current" />
          <span>{row.rating}.0</span>
        </span>
      ),
    },
    {
      key: 'comment',
      header: 'Public Review Feedback',
      render: (row) => (
        <div className="flex flex-col max-w-lg">
          <span className="text-sm text-[#14110F] font-medium">&ldquo;{row.feedback}&rdquo;</span>
          <span className="text-xs text-[#6F675E] font-mono-code mt-0.5">
            {row.reviewerEmail} → {row.revieweeEmail} · Project: {row.projectId}
          </span>
        </div>
      ),
    },
    {
      key: 'reportsCount',
      header: 'Reports',
      render: (row) => (
        <AdminBadge variant={row.reportsCount > 0 ? 'danger' : 'neutral'} size="sm">
          <span className="inline-flex items-center gap-1">
            <Flag className="w-3 h-3" aria-hidden="true" />
            <span>
              {row.reportsCount} {row.reportsCount === 1 ? 'Report' : 'Reports'}
            </span>
          </span>
        </AdminBadge>
      ),
    },
    {
      key: 'status',
      header: 'Moderation State',
      render: (row) => (
        <AdminBadge
          variant={
            row.status === 'PUBLISHED' || row.status === 'VISIBLE'
              ? 'success'
              : row.status === 'HIDDEN' || row.status === 'REMOVED'
                ? 'danger'
                : 'warning'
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
      header: 'Submitted',
      render: (row) => (
        <span className="text-xs text-[#6F675E]">
          {new Date(row.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      render: (row) => (
        <div className="flex items-center justify-end gap-2">
          <PermissionGate permission="reviews.moderate">
            <AdminButton
              variant={row.reportsCount > 0 || row.status === 'FLAGGED' ? 'primary' : 'outline'}
              size="sm"
              onClick={() => handleOpenModeration(row)}
              className="text-xs"
            >
              {row.reportsCount > 0 ? `Review (${row.reportsCount})` : 'Moderate'}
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
            Verified Reviews Moderation
          </h1>
          <p className="text-xs sm:text-sm text-[#6F675E] mt-1">
            Supervise post-contract rating submissions, defamation adjudications, and public comment
            visibility.
          </p>
        </div>

        <AdminButton
          variant="outline"
          size="sm"
          onClick={fetchReviews}
          loading={isLoading}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Refresh
        </AdminButton>
      </div>

      {/* Filter Bar */}
      {fetchError && <AdminErrorBanner error={fetchError} onRetry={fetchReviews} />}
      <AdminCard padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
          <div className="sm:col-span-6">
            <AdminInput
              placeholder="Search reviews by comment, project title/UUID, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search className="w-4 h-4" />}
            />
          </div>

          <div className="sm:col-span-3">
            <AdminSelect
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Review States' },
                { value: 'REPORTED_ONLY', label: 'Reported / Flagged Only' },
                { value: 'FLAGGED', label: 'Flagged Status Only' },
                { value: 'HIDDEN', label: 'Hidden Reviews' },
                { value: 'PUBLISHED', label: 'Published Reviews' },
                { value: 'REMOVED', label: 'Removed Reviews' },
              ]}
            />
          </div>

          <div className="sm:col-span-3">
            <AdminSelect
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Star Ratings' },
                { value: '5', label: '5 Stars Only' },
                { value: '4', label: '4 Stars Only' },
                { value: '3', label: '3 Stars Only' },
                { value: '2', label: '2 Stars Only' },
                { value: '1', label: '1 Star Only (High Alert)' },
              ]}
            />
          </div>
        </div>
      </AdminCard>

      {/* Table */}
      <AdminTable columns={columns} data={filteredReviews} isLoading={isLoading} />

      {/* Moderation Modal */}
      <AdminModal
        isOpen={Boolean(selectedReview)}
        onClose={() => setSelectedReview(null)}
        title="Moderate Platform Review"
        subtitle={`Review ID: ${selectedReview?.id}`}
        footer={
          <>
            <AdminButton variant="outline" size="sm" onClick={() => setSelectedReview(null)}>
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
          {selectedReview && (
            <div className="rounded-xl border border-[#E7E0D5] bg-[#FAF6EF] p-3.5 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#14110F]">
                  {selectedReview.reviewerEmail} → {selectedReview.revieweeEmail}
                </span>
                <span className="font-extrabold text-[#C98A16] font-mono-code">
                  {selectedReview.rating}.0 ★ · {selectedReview.status}
                </span>
              </div>
              <p className="text-sm text-[#14110F]">&ldquo;{selectedReview.feedback}&rdquo;</p>
              <div className="text-[11px] text-[#6F675E] font-mono-code">
                {selectedReview.projectTitle ? `${selectedReview.projectTitle} · ` : ''}
                Project: {selectedReview.projectId} · Reports: {selectedReview.reportsCount}
              </div>

              {loadingReportsDetail ? (
                <div className="pt-2 text-[11px] text-[#6F675E] animate-pulse">
                  Loading submitted report details...
                </div>
              ) : null}

              {reportsByReviewId[selectedReview.id]?.length ? (
                <div className="pt-2 border-t border-[#E7E0D5] space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#D8483C]">
                    Submitted Report Reasons ({reportsByReviewId[selectedReview.id]!.length})
                  </div>
                  {reportsByReviewId[selectedReview.id]!.map((rep) => (
                    <div
                      key={rep.id}
                      className="rounded-lg border border-[#F3C3BF] bg-white p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold text-[#14110F]">
                        <span>[{rep.reason}]</span>
                        <span className="text-[11px] text-[#6F675E]">
                          {rep.reporter?.email || 'User'} · {rep.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#6F675E] whitespace-pre-wrap">{rep.details}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {error && (
            <div className="p-3 bg-[#FBE9E7] text-[#D8483C] text-xs font-bold rounded-xl">
              {error}
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-[#14110F] block mb-1.5">Action to Apply</label>
            <select
              className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
              value={modAction}
              onChange={(e) => setModAction(e.target.value as any)}
            >
              <option value="HIDE">Hide Review (Demote from Public Reputation Score)</option>
              <option value="FLAG">Flag for Author Clarification</option>
              <option value="REMOVE">Remove Permanently (Defamation / Breach)</option>
              <option value="RESTORE">Restore to Public Visibility</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-[#14110F] block mb-1.5">
              Moderation Rationale <span className="text-[#D8483C]">*</span>
            </label>
            <textarea
              className="w-full rounded-xl bg-white border border-[#E7E0D5] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#FFD64A]"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Vulgarity, proven retaliatory false review, or user settlement..."
              required
            />
          </div>
        </div>
      </AdminModal>
    </div>
  );
}
