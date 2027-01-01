'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type {
  ProjectResponse,
  ReputationSummaryResponse,
  ReviewResponse,
  ReviewStatus,
} from '@creatorconnect/contracts';
import { Award, Clock, Edit3, ExternalLink, Star } from 'lucide-react';
import { useAuth } from '../../providers/auth-provider';
import { apiClient } from '../../lib/api-client';
import {
  canEditReview,
  fetchProjectReviews,
  fetchUserReputation,
  fetchUserReviews,
} from '../../lib/reviews-workflow-service';
import { PendingReviewsCard } from './pending-reviews-card';
import { ReviewSubmissionDialog } from './review-submission-dialog';
import { AuthButton } from '../auth/AuthButton';
import { PageContainer } from '../layout/PageContainer';

export type ReviewHubTabKey = 'received' | 'given' | 'pending';

export const REVIEW_TAB_CONFIG: ReadonlyArray<{
  key: ReviewHubTabKey;
  label: string;
  description: string;
}> = [
  {
    key: 'received',
    label: 'Received Reviews',
    description: 'Verified feedback left on your completed collaborations.',
  },
  {
    key: 'given',
    label: 'Given Reviews',
    description: 'Reviews you wrote for brands and talent (editable within 48 hours).',
  },
  {
    key: 'pending',
    label: 'Pending Reviews',
    description: 'Completed projects ready for your rating and feedback.',
  },
];

export const REVIEW_STATUS_BADGE_MAP: Record<ReviewStatus, string> = {
  PUBLISHED: 'bg-[#E7F6EE] text-[#2E9E6B] border-[#B6E09B]',
  FLAGGED: 'bg-[#FFF5DD] text-[#C98A16] border-[#EED096]',
  HIDDEN: 'bg-[#F2ECE1] text-[#6F675E] border-[#E7E0D5]',
  REMOVED: 'bg-[#FDECEB] text-[#D8483C] border-[#F2BCB8]',
};

export interface ReviewsHubWorkspaceProps {
  initialTab?: ReviewHubTabKey | undefined;
  initialReceived?: ReviewResponse[] | undefined;
  initialGiven?: Array<{ review: ReviewResponse; projectTitle: string }> | undefined;
  initialReputation?: ReputationSummaryResponse | null | undefined;
  disableAutoFetch?: boolean | undefined;
}

export function ReviewsHubWorkspace({
  initialTab = 'received',
  initialReceived,
  initialGiven,
  initialReputation,
  disableAutoFetch = false,
}: ReviewsHubWorkspaceProps) {
  const { user, accessToken } = useAuth();
  const [activeTab, setActiveTab] = useState<ReviewHubTabKey>(initialTab);
  const [minRating, setMinRating] = useState<number>(0);

  const [received, setReceived] = useState<ReviewResponse[]>(initialReceived ?? []);
  const [given, setGiven] = useState<Array<{ review: ReviewResponse; projectTitle: string }>>(
    initialGiven ?? [],
  );
  const [reputation, setReputation] = useState<ReputationSummaryResponse | null>(
    initialReputation ?? null,
  );
  const [loading, setLoading] = useState(!disableAutoFetch);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editTarget, setEditTarget] = useState<{
    review: ReviewResponse;
    projectTitle: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    if (disableAutoFetch || !accessToken || !user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [recRes, repRes, completedProjects] = await Promise.all([
        fetchUserReviews(
          user.id,
          { limit: 50, ...(minRating > 0 ? { minRating } : {}) },
          accessToken,
        ).catch(() => ({ items: [] as ReviewResponse[], nextCursor: null })),
        fetchUserReputation(user.id, accessToken).catch(() => null),
        apiClient
          .get<ProjectResponse[]>('/api/v1/projects', {
            token: accessToken,
            params: { status: 'COMPLETED' },
          })
          .catch(() => [] as ProjectResponse[]),
      ]);

      setReceived(recRes.items || []);
      setReputation(repRes);

      const projectsSlice = (completedProjects || []).slice(0, 20);
      const projectReviewsList = await Promise.all(
        projectsSlice.map(async (proj) => {
          const revs = await fetchProjectReviews(proj.id, accessToken).catch(
            () => [] as ReviewResponse[],
          );
          return revs
            .filter((r) => r.reviewerId === user.id)
            .map((review) => ({ review, projectTitle: proj.title }));
        }),
      );
      setGiven(projectReviewsList.flat());
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load reviews.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, disableAutoFetch, minRating, user?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredReceived = useMemo(() => {
    if (minRating <= 0) return received;
    return received.filter((r) => r.rating >= minRating);
  }, [minRating, received]);

  return (
    <PageContainer className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFD64A] border border-[#14110F] text-[10.5px] font-black text-[#14110F] mb-1.5">
            REPUTATION &amp; REVIEWS
          </span>
          <h1 className="text-[28px] sm:text-[32px] font-black tracking-[-0.03em] text-[#14110F] leading-tight">
            Verified Reviews Hub
          </h1>
          <p className="text-[13.5px] text-[#6F675E] mt-1">
            Inspect ratings you received, edit recent reviews within 48 hours, and rate completed
            projects.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {reputation ? (
            <div className="rounded-[16px] bg-white border border-[#E7E0D5] px-4 py-2.5 flex items-center gap-3">
              <Award className="w-5 h-5 text-[#C98A16]" aria-hidden="true" />
              <div className="text-[12px]">
                <div className="font-black text-[#14110F] tabular-nums">
                  {reputation.totalReviews > 0 && reputation.averageRating !== null
                    ? `${reputation.averageRating.toFixed(1)} ★ Average`
                    : 'No published reviews yet'}
                </div>
                <div className="text-[#6F675E]">
                  {reputation.totalReviews} reviews · {reputation.completedProjectCount ?? 0}{' '}
                  completed
                </div>
              </div>
            </div>
          ) : null}

          <Link href="/projects">
            <AuthButton variant="outline" size="sm">
              View All Projects →
            </AuthButton>
          </Link>
        </div>
      </div>

      {/* Tab Bar */}
      <div
        role="tablist"
        aria-label="Reviews sections"
        className="flex flex-wrap items-center gap-2 border-b border-[#E7E0D5] pb-2"
      >
        {REVIEW_TAB_CONFIG.map((tabCfg) => {
          const isActive = activeTab === tabCfg.key;
          return (
            <button
              key={tabCfg.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tabCfg.key)}
              className={`px-4 py-2 rounded-full text-[12.5px] font-extrabold border transition-colors ${
                isActive
                  ? 'bg-[#14110F] border-[#14110F] text-white'
                  : 'bg-white border-[#E7E0D5] text-[#6F675E] hover:text-[#14110F]'
              }`}
            >
              {tabCfg.label}
              {tabCfg.key === 'received' ? ` (${filteredReceived.length})` : ''}
              {tabCfg.key === 'given' ? ` (${given.length})` : ''}
            </button>
          );
        })}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-[14px] border border-[#F2BCB8] bg-[#FDECEB] px-4 py-3 text-[12.5px] font-bold text-[#D8483C]"
        >
          {errorMsg}
        </div>
      ) : null}

      {activeTab === 'received' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] text-[#6F675E]">{REVIEW_TAB_CONFIG[0]?.description}</p>
            <select
              aria-label="Filter received reviews by minimum rating"
              value={minRating}
              onChange={(e) => setMinRating(Number(e.target.value))}
              className="h-9 px-3 rounded-full border border-[#E7E0D5] bg-white text-[12px] font-bold text-[#14110F]"
            >
              <option value={0}>All Ratings</option>
              <option value={5}>5 Stars Only</option>
              <option value={4}>4 Stars &amp; Above</option>
              <option value={3}>3 Stars &amp; Above</option>
            </select>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true">
              <div className="h-36 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
              <div className="h-36 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
            </div>
          ) : filteredReceived.length === 0 ? (
            <div className="rounded-[22px] border border-[#E7E0D5] bg-white p-8 text-center space-y-2">
              <Star className="w-7 h-7 text-[#C98A16] mx-auto" aria-hidden="true" />
              <h2 className="text-[16px] font-black text-[#14110F]">No received reviews found</h2>
              <p className="text-[12.5px] text-[#6F675E]">
                Complete escrow-backed projects to collect verified ratings from collaborators.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredReceived.map((review) => (
                <article
                  key={review.id}
                  className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF5DD] text-[#14110F] text-[12px] font-black">
                        <Star className="w-3.5 h-3.5 text-[#FFD64A] fill-[#FFD64A]" />
                        {review.rating}.0
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-extrabold ${REVIEW_STATUS_BADGE_MAP[review.status]}`}
                      >
                        {review.status}
                      </span>
                    </div>

                    <p className="text-[13px] text-[#3F3933] leading-relaxed line-clamp-3">
                      {review.feedback}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#F0EAE0] flex items-center justify-between gap-2 text-[11.5px] text-[#6F675E]">
                    <span>{new Date(review.createdAt).toLocaleDateString('en-IN')}</span>
                    <Link
                      href={`/reviews/${encodeURIComponent(review.id)}`}
                      className="inline-flex items-center gap-1 font-extrabold text-[#14110F] hover:underline"
                    >
                      <span>View Breakdown</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {activeTab === 'given' ? (
        <section className="space-y-4">
          <p className="text-[12.5px] text-[#6F675E]">{REVIEW_TAB_CONFIG[1]?.description}</p>

          {loading ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-28 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
              <div className="h-28 rounded-[20px] bg-white border border-[#E7E0D5] animate-pulse" />
            </div>
          ) : given.length === 0 ? (
            <div className="rounded-[22px] border border-[#E7E0D5] bg-white p-8 text-center space-y-2">
              <h2 className="text-[16px] font-black text-[#14110F]">No reviews authored yet</h2>
              <p className="text-[12.5px] text-[#6F675E]">
                Switch to Pending Reviews to rate any recently completed project.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {given.map(({ review, projectTitle }) => {
                const editEligibility = user?.id
                  ? canEditReview(review, user.id)
                  : { canEdit: false, reason: 'Sign in required.' };
                return (
                  <article
                    key={review.id}
                    className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[20px] p-5 flex flex-wrap items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF5DD] text-[#14110F] text-[12px] font-black">
                          <Star className="w-3.5 h-3.5 text-[#FFD64A] fill-[#FFD64A]" />
                          {review.rating}.0
                        </span>
                        <span className="text-[13px] font-black text-[#14110F] truncate">
                          {projectTitle}
                        </span>
                        {review.editCount > 0 ? (
                          <span className="text-[11px] font-semibold text-[#6F675E]">(Edited)</span>
                        ) : null}
                      </div>
                      <p className="text-[13px] text-[#6F675E]">{review.feedback}</p>
                      <div className="text-[11px] text-[#A39A8F] flex items-center gap-2">
                        <span>{new Date(review.createdAt).toLocaleDateString('en-IN')}</span>
                        {!editEligibility.canEdit ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>48h edit window closed</span>
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {editEligibility.canEdit ? (
                        <AuthButton
                          variant="primary"
                          size="sm"
                          onClick={() => setEditTarget({ review, projectTitle })}
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit Review</span>
                        </AuthButton>
                      ) : null}
                      <Link href={`/reviews/${encodeURIComponent(review.id)}`}>
                        <AuthButton variant="outline" size="sm">
                          Details
                        </AuthButton>
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {activeTab === 'pending' ? (
        <section className="space-y-4">
          <p className="text-[12.5px] text-[#6F675E]">{REVIEW_TAB_CONFIG[2]?.description}</p>
          <PendingReviewsCard accessToken={accessToken} onReviewSubmitted={() => void loadAll()} />
        </section>
      ) : null}

      {editTarget ? (
        <ReviewSubmissionDialog
          isOpen
          onClose={() => setEditTarget(null)}
          projectId={editTarget.review.projectId}
          projectTitle={editTarget.projectTitle}
          recipientName="Counterparty"
          existingReview={editTarget.review}
          accessToken={accessToken}
          onSuccess={(updated) => {
            setGiven((prev) =>
              prev.map((entry) =>
                entry.review.id === updated.id ? { ...entry, review: updated } : entry,
              ),
            );
            setEditTarget(null);
          }}
        />
      ) : null}
    </PageContainer>
  );
}
