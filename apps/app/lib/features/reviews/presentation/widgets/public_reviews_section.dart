import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/feature_flags.dart';
import '../controllers/reviews_controllers.dart';
import '../screens/k03_review_detail_screen.dart';
import 'review_ui_components.dart';

/// Shared enhanced public profile Reviews tab for both D09 (Creator/Pro/Podcaster) and D10 (Brand).
class PublicReviewsSection extends ConsumerWidget {
  final String targetUserId;
  final String emptyLabel;
  final String? currentUserId;

  const PublicReviewsSection({
    super.key,
    required this.targetUserId,
    required this.emptyLabel,
    this.currentUserId,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!FeatureFlags.enablePeerReviews) {
      return const SizedBox.shrink();
    }

    final state = ref.watch(userPublicReviewsControllerProvider(targetUserId));
    final notifier =
        ref.read(userPublicReviewsControllerProvider(targetUserId).notifier);

    if (state.isLoading && state.items.isEmpty && state.reputation == null) {
      return const ReviewsLoadingSkeleton(cardCount: 2);
    }

    if (state.errorMessage != null &&
        state.items.isEmpty &&
        state.reputation == null) {
      return ReviewsErrorState(
        message: state.errorMessage!,
        onRetry: notifier.load,
      );
    }

    final rep = state.reputation;
    final hasAnyReviews = state.items.isNotEmpty || (rep?.totalReviews ?? 0) > 0;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (state.isOffline) ReviewsOfflineBanner(onRetry: notifier.load),

        if (rep != null && rep.hasReviews) ...[
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: ReviewPalette.surface,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: ReviewPalette.border),
            ),
            child: Row(
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      children: [
                        Text(
                          rep.averageRating!.toStringAsFixed(1),
                          style: const TextStyle(
                            fontSize: 26,
                            fontWeight: FontWeight.w800,
                            fontFeatures: [FontFeature.tabularFigures()],
                            color: ReviewPalette.ink,
                          ),
                        ),
                        const SizedBox(width: 6),
                        StarRatingRow(
                          rating: rep.averageRating!.round().clamp(1, 5),
                        ),
                      ],
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${rep.totalReviews} verified ${rep.totalReviews == 1 ? 'review' : 'reviews'}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: ReviewPalette.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
                const Spacer(),
                if (rep.bayesianScore != null)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: ReviewPalette.bgSecondary,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      'Score ${rep.bayesianScore!.toStringAsFixed(2)}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w800,
                        fontFeatures: [FontFeature.tabularFigures()],
                        color: ReviewPalette.ink,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ],

        if (!hasAnyReviews || state.items.isEmpty)
          ReviewsEmptyState(
            title: 'No reviews yet',
            subtitle: emptyLabel,
          )
        else ...[
          ...state.items.map((review) {
            final reviewerName = review.reviewerName ?? 'Verified Collaborator';
            final isSelfAuthor =
                currentUserId != null &&
                currentUserId!.isNotEmpty &&
                currentUserId == review.reviewerId;

            return InkWell(
              onTap: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => K03ReviewDetailScreen(
                      reviewId: review.id,
                      initialReview: review,
                      currentUserId: currentUserId,
                    ),
                  ),
                );
              },
              borderRadius: BorderRadius.circular(18),
              child: Container(
                width: double.infinity,
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: ReviewPalette.surface,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: ReviewPalette.border, width: 1.2),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        ReviewAvatar(
                          url: review.reviewerAvatarUrl,
                          name: reviewerName,
                          size: 36,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                reviewerName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13.5,
                                  color: ReviewPalette.ink,
                                ),
                              ),
                              Text(
                                formatReviewDate(review.createdAt),
                                style: const TextStyle(
                                  fontSize: 11,
                                  color: ReviewPalette.textMuted,
                                ),
                              ),
                            ],
                          ),
                        ),
                        StarRatingRow(rating: review.rating),
                      ],
                    ),
                    if (review.feedback.trim().isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text(
                        review.feedback,
                        style: const TextStyle(
                          fontSize: 13,
                          color: ReviewPalette.inkSoft,
                          height: 1.48,
                        ),
                      ),
                    ],
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        if (!isSelfAuthor)
                          TextButton(
                            onPressed: () async {
                              final reported = await Dlg95ReportReviewSheet.show(
                                context,
                                ref,
                                review: review,
                                targetUserIdToBlock: review.reviewerId,
                              );
                              if (reported == true && context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text(
                                      'Report submitted to moderators.',
                                    ),
                                  ),
                                );
                                notifier.load();
                              }
                            },
                            style: TextButton.styleFrom(
                              padding: EdgeInsets.zero,
                              minimumSize: Size.zero,
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                            ),
                            child: const Text(
                              'Report review',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w700,
                                color: ReviewPalette.error,
                              ),
                            ),
                          ),
                        const Spacer(),
                        const Text(
                          'View detail →',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: ReviewPalette.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          }),
          if (state.hasMore)
            Center(
              child: OutlinedButton(
                onPressed: state.isLoadingMore ? null : notifier.loadMore,
                style: OutlinedButton.styleFrom(
                  foregroundColor: ReviewPalette.ink,
                  side: const BorderSide(color: ReviewPalette.border),
                  shape: const StadiumBorder(),
                ),
                child: state.isLoadingMore
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: ReviewPalette.ink,
                        ),
                      )
                    : const Text(
                        'Load more reviews',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 12.5,
                        ),
                      ),
              ),
            ),
        ],
      ],
    );
  }
}
