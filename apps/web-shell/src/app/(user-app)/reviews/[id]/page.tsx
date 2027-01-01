'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { ProjectResponse, ReviewResponse } from '@creatorconnect/contracts';
import { ArrowLeft, Briefcase, Clock, Edit3, Star } from 'lucide-react';
import { useAuth } from '../../../../providers/auth-provider';
import { canEditReview, fetchReviewById } from '../../../../lib/reviews-workflow-service';
import { fetchProjectDetails } from '../../../../lib/milestone-workflow-service';
import { REVIEW_STATUS_BADGE_MAP } from '../../../../components/reviews/ReviewsHubWorkspace';
import { ReviewSubmissionDialog } from '../../../../components/reviews/review-submission-dialog';
import { ModuleStateView } from '../../../../components/applications-invites/ModuleStateView';
import { PageContainer } from '../../../../components/layout/PageContainer';
import { AuthButton } from '../../../../components/auth/AuthButton';

function SubRatingPill({ label, value }: { label: string; value: number | null | undefined }) {
  return (
    <div className="rounded-[14px] border border-[#E7E0D5] bg-[#FAF6EF] p-3.5">
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]">
        {label}
      </div>
      <div className="text-[18px] font-black text-[#14110F] mt-1 tabular-nums">
        {value ? `${value}.0 ★` : 'Not rated'}
      </div>
    </div>
  );
}

export default function ReviewDetailPage() {
  const params = useParams<{ id: string }>();
  const reviewId = params?.id ? decodeURIComponent(params.id) : '';
  const { user, accessToken } = useAuth();

  const [review, setReview] = useState<ReviewResponse | null>(null);
  const [project, setProject] = useState<ProjectResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const loadReview = useCallback(async () => {
    if (!accessToken || !reviewId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const rev = await fetchReviewById(reviewId, accessToken);
      setReview(rev);
      const proj = await fetchProjectDetails(rev.projectId, accessToken).catch(() => null);
      setProject(proj);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load review details.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, reviewId]);

  useEffect(() => {
    void loadReview();
  }, [loadReview]);

  const editCheck =
    review && user?.id
      ? canEditReview(review, user.id)
      : { canEdit: false, reason: 'Only the review author can edit within 48 hours.' };

  return (
    <PageContainer variant="narrow" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/reviews"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-extrabold text-[#14110F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Reviews Hub</span>
        </Link>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E7E0D5] text-[10.5px] font-mono font-bold text-[#6F675E]">
          K03 · REVIEW DETAIL
        </span>
      </div>

      <ModuleStateView
        loading={loading}
        error={errorMsg}
        isEmpty={!loading && !errorMsg && !review}
        emptyTitle="Review not found"
        emptyDescription="This review may have been removed or you may not have access."
        skeletonVariant="detail"
        onRetry={() => void loadReview()}
      >
        {review ? (
          <article className="bg-white border-[1.5px] border-[#E7E0D5] rounded-[24px] p-5 sm:p-7 space-y-5 shadow-[0_6px_24px_rgba(20,17,15,0.04)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FFD64A] border border-[#14110F] text-[14px] font-black text-[#14110F]">
                    <Star className="w-4 h-4 fill-[#14110F]" aria-hidden="true" />
                    {review.rating}.0 / 5
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${REVIEW_STATUS_BADGE_MAP[review.status]}`}
                  >
                    {review.status}
                  </span>
                </div>
                <p className="text-[12px] text-[#6F675E]">
                  Submitted {new Date(review.createdAt).toLocaleString('en-IN')}
                  {review.editedAt
                    ? ` · Edited ${new Date(review.editedAt).toLocaleDateString('en-IN')}`
                    : ''}
                </p>
              </div>

              {editCheck.canEdit ? (
                <AuthButton variant="primary" size="sm" onClick={() => setEditOpen(true)}>
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit Review (48h window)</span>
                </AuthButton>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF6EF] border border-[#E7E0D5] text-[11px] font-bold text-[#6F675E]">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{editCheck.reason || 'Locked'}</span>
                </span>
              )}
            </div>

            {/* Sub-ratings */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <SubRatingPill label="Communication" value={review.communicationRating} />
              <SubRatingPill label="Delivery Quality" value={review.qualityRating} />
              <SubRatingPill label="Brief Adherence" value={review.adherenceRating} />
            </div>

            {/* Feedback Text */}
            <div className="rounded-[18px] border border-[#E7E0D5] bg-[#FAF6EF] p-4 sm:p-5 space-y-1.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#6F675E]">
                Written Feedback
              </div>
              <p className="text-[14px] text-[#14110F] leading-relaxed whitespace-pre-line">
                {review.feedback}
              </p>
            </div>

            {/* Linked Project Card */}
            <div className="rounded-[16px] border border-[#E7E0D5] bg-[#FFFDF7] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-[10px] bg-[#14110F] text-white grid place-items-center shrink-0">
                  <Briefcase className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#6F675E]">
                    Linked Completed Project
                  </div>
                  <div className="text-[14px] font-black text-[#14110F] truncate">
                    {project?.title || `Project ${review.projectId.slice(0, 8)}`}
                  </div>
                </div>
              </div>

              <Link href={`/projects/${encodeURIComponent(review.projectId)}`}>
                <AuthButton variant="outline" size="sm">
                  Open Project Workspace →
                </AuthButton>
              </Link>
            </div>
          </article>
        ) : null}
      </ModuleStateView>

      {review ? (
        <ReviewSubmissionDialog
          isOpen={editOpen}
          onClose={() => setEditOpen(false)}
          projectId={review.projectId}
          projectTitle={project?.title || 'Project'}
          recipientName="Counterparty"
          existingReview={review}
          accessToken={accessToken}
          onSuccess={(updated) => {
            setReview(updated);
            setEditOpen(false);
          }}
        />
      ) : null}
    </PageContainer>
  );
}
