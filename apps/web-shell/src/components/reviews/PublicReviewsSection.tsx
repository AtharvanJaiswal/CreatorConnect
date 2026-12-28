'use client';

import React, { useState } from 'react';
import { CheckCircle2, Flag, Star } from 'lucide-react';
import type { ReviewResponse, ReviewReportResponse } from '@creatorconnect/contracts';
import { ReviewReportDialog } from './review-report-dialog';

interface PublicReviewsSectionProps {
  reviews: ReviewResponse[];
  currentUserId?: string | undefined;
  accessToken?: string | null | undefined;
  title?: string;
  emptyMessage?: string;
  reviewerLabel?: string;
}

export function PublicReviewsSection({
  reviews,
  currentUserId,
  accessToken,
  title = 'Verified Reviews',
  emptyMessage = 'No published reviews yet.',
  reviewerLabel = 'Verified Collaborator',
}: PublicReviewsSectionProps) {
  const [reportTarget, setReportTarget] = useState<ReviewResponse | null>(null);
  const [reportedIds, setReportedIds] = useState<Record<string, ReviewReportResponse>>({});
  const [reportNotice, setReportNotice] = useState<string | null>(null);

  return (
    <div className="bg-white border border-[#E7E0D5] rounded-[20px] p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-extrabold text-[#14110F]">{title}</h2>
        {reviews.length > 0 ? (
          <span className="text-[11px] font-bold text-[#6F675E]">
            Showing {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
          </span>
        ) : null}
      </div>

      {reportNotice ? (
        <div
          role="status"
          className="rounded-[12px] border border-[#B6E09B] bg-[#E7F6EE] px-3 py-2 text-[12px] font-semibold text-[#2E9E6B] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{reportNotice}</span>
        </div>
      ) : null}

      {reviews.length === 0 ? (
        <p className="text-[12.5px] text-[#6F675E]">{emptyMessage}</p>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => {
            const isOwnReview = Boolean(currentUserId && review.reviewerId === currentUserId);
            const alreadyReported = Boolean(reportedIds[review.id]);
            const canReport = Boolean(accessToken && !isOwnReview && review.status !== 'REMOVED');

            return (
              <div
                key={review.id}
                className="rounded-[14px] border border-[#EDE6DA] bg-[#FAF6EF]/60 p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-[12.5px] font-extrabold">
                  <span className="text-[#14110F]">{reviewerLabel}</span>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[#C98A16]">
                      <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      <span>{review.rating.toFixed(1)}</span>
                    </span>
                    {canReport ? (
                      <button
                        type="button"
                        disabled={alreadyReported}
                        onClick={() => setReportTarget(review)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${
                          alreadyReported
                            ? 'border-[#B6E09B] bg-[#E7F6EE] text-[#2E9E6B] cursor-default'
                            : 'border-[#E7E0D5] bg-white text-[#6F675E] hover:border-[#D8483C] hover:text-[#D8483C]'
                        }`}
                      >
                        <Flag className="w-3 h-3" aria-hidden="true" />
                        <span>{alreadyReported ? 'Reported' : 'Report'}</span>
                      </button>
                    ) : null}
                  </div>
                </div>

                <p className="text-[12.5px] text-[#6F675E] leading-relaxed">
                  &ldquo;{review.feedback || 'Published verified review.'}&rdquo;
                </p>

                <div className="flex items-center justify-between text-[11px] text-[#8A8075]">
                  <span>{new Date(review.createdAt).toLocaleDateString()}</span>
                  {review.status === 'FLAGGED' ? (
                    <span className="font-bold text-[#C98A16]">Under moderation review</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ReviewReportDialog
        isOpen={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        reviewId={reportTarget?.id || ''}
        reviewerName={reviewerLabel}
        accessToken={accessToken}
        onSuccess={(report) => {
          setReportedIds((prev) => ({ ...prev, [report.reviewId]: report }));
          setReportNotice(
            'Review reported for Trust & Safety review. Our moderation team will inspect it shortly.',
          );
          setReportTarget(null);
        }}
      />
    </div>
  );
}
