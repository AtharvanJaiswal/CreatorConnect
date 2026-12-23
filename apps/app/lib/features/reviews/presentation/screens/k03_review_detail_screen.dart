import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/feature_flags.dart';
import '../../../../core/theme/app_typography.dart';
import '../../data/datasources/reviews_remote_datasource.dart';
import '../../domain/entities/review_entities.dart';
import '../controllers/reviews_controllers.dart';
import '../widgets/review_ui_components.dart';
import 'k01_write_review_screen.dart';

/// K03: Review Detail & Actions Screen (Edit inside 48h window + DLG-95 Report).
class K03ReviewDetailScreen extends ConsumerStatefulWidget {
  final String reviewId;
  final PeerReviewEntity? initialReview;
  final String? currentUserId;

  const K03ReviewDetailScreen({
    super.key,
    required this.reviewId,
    this.initialReview,
    this.currentUserId,
  });

  @override
  ConsumerState<K03ReviewDetailScreen> createState() =>
      _K03ReviewDetailScreenState();
}

class _K03ReviewDetailScreenState extends ConsumerState<K03ReviewDetailScreen> {
  PeerReviewEntity? _review;
  bool _loading = false;
  bool _isOffline = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _review = widget.initialReview;
    _fetchLatest();
  }

  Future<void> _fetchLatest() async {
    setState(() {
      _loading = _review == null;
      _error = null;
    });
    try {
      final fetched = await ref
          .read(reviewsRepositoryProvider)
          .getReview(widget.reviewId);
      if (!mounted) return;
      setState(() {
        _review = fetched;
        _loading = false;
        _isOffline = false;
      });
    } on ReviewsApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _isOffline = e.isOfflineOrTimeout;
        if (_review == null) _error = e.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        if (_review == null) _error = "Couldn't load review details.";
      });
    }
  }

  Future<void> _openEdit(PeerReviewEntity review) async {
    final updated = await Navigator.push<PeerReviewEntity>(
      context,
      MaterialPageRoute(
        builder: (_) => K01WriteReviewScreen(
          projectId: review.projectId,
          projectTitle: review.projectTitle ?? 'Completed Project',
          counterpartyName: review.revieweeName ?? 'Collaborator',
          counterpartyAvatarUrl: review.revieweeAvatarUrl,
          existingReview: review,
        ),
      ),
    );
    if (updated != null && mounted) {
      setState(() => _review = updated);
    }
  }

  Future<void> _openReport(PeerReviewEntity review) async {
    final submitted = await Dlg95ReportReviewSheet.show(
      context,
      ref,
      review: review,
      targetUserIdToBlock: review.reviewerId,
    );
    if (submitted == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Report submitted to Trust & Safety moderators.'),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!FeatureFlags.enablePeerReviews) {
      return Scaffold(
        backgroundColor: ReviewPalette.bg,
        appBar: AppBar(title: const Text('Review detail')),
        body: const Center(
          child: Text('Peer reviews are currently disabled.'),
        ),
      );
    }

    final review = _review;
    final myState = ref.watch(myReviewsControllerProvider);
    final effectiveUserId = (widget.currentUserId?.isNotEmpty == true)
        ? widget.currentUserId!
        : myState.currentUserId;
    final isAuthor =
        review != null && effectiveUserId.isNotEmpty && review.reviewerId == effectiveUserId;
    final canEdit = review != null && review.isEditableBy(effectiveUserId);

    return Scaffold(
      backgroundColor: ReviewPalette.bg,
      body: SafeArea(
        child: Column(
          children: [
            // App bar
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
              child: Row(
                children: [
                  InkWell(
                    onTap: () => Navigator.pop(context),
                    borderRadius: BorderRadius.circular(999),
                    child: Container(
                      width: 38,
                      height: 38,
                      decoration: BoxDecoration(
                        color: ReviewPalette.surface,
                        shape: BoxShape.circle,
                        border: Border.all(color: ReviewPalette.border),
                      ),
                      child: const Icon(
                        Icons.arrow_back_ios_new_rounded,
                        size: 16,
                        color: ReviewPalette.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Review detail',
                          style: AppTypography.headingMedium().copyWith(
                            fontSize: 17,
                          ),
                        ),
                        const Text(
                          'Verified collaboration review',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: ReviewPalette.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (review != null && !isAuthor)
                    TextButton(
                      onPressed: () => _openReport(review),
                      child: const Text(
                        'Report',
                        style: TextStyle(
                          color: ReviewPalette.error,
                          fontWeight: FontWeight.w800,
                          fontSize: 13,
                        ),
                      ),
                    ),
                ],
              ),
            ),

            Expanded(
              child: _loading && review == null
                  ? const Padding(
                      padding: EdgeInsets.all(16),
                      child: ReviewsLoadingSkeleton(cardCount: 2),
                    )
                  : _error != null && review == null
                      ? Padding(
                          padding: const EdgeInsets.all(16),
                          child: ReviewsErrorState(
                            message: _error!,
                            onRetry: _fetchLatest,
                          ),
                        )
                      : review == null
                          ? const SizedBox.shrink()
                          : ListView(
                              padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                              children: [
                                if (_isOffline)
                                  ReviewsOfflineBanner(onRetry: _fetchLatest),
                                Container(
                                  padding: const EdgeInsets.all(18),
                                  decoration: BoxDecoration(
                                    color: ReviewPalette.surface,
                                    borderRadius: BorderRadius.circular(22),
                                    border: Border.all(color: ReviewPalette.border),
                                  ),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          ReviewAvatar(
                                            url: isAuthor
                                                ? review.revieweeAvatarUrl
                                                : review.reviewerAvatarUrl,
                                            name: isAuthor
                                                ? (review.revieweeName ?? 'Collaborator')
                                                : (review.reviewerName ?? 'Reviewer'),
                                            size: 44,
                                          ),
                                          const SizedBox(width: 12),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  isAuthor
                                                      ? 'For ${review.revieweeName ?? 'Collaborator'}'
                                                      : (review.reviewerName ??
                                                            'Verified Collaborator'),
                                                  style: const TextStyle(
                                                    fontSize: 15,
                                                    fontWeight: FontWeight.w800,
                                                    color: ReviewPalette.ink,
                                                  ),
                                                ),
                                                Text(
                                                  formatReviewDate(review.createdAt),
                                                  style: const TextStyle(
                                                    fontSize: 11.5,
                                                    color: ReviewPalette.textMuted,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          ReviewStatusPill.forReviewStatus(
                                            review.status,
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 14),
                                      Row(
                                        children: [
                                          StarRatingRow(
                                            rating: review.rating,
                                            size: 19,
                                          ),
                                          const SizedBox(width: 8),
                                          Text(
                                            '${review.rating}.0',
                                            style: const TextStyle(
                                              fontSize: 14,
                                              fontWeight: FontWeight.w800,
                                              fontFeatures: [
                                                FontFeature.tabularFigures(),
                                              ],
                                              color: ReviewPalette.ink,
                                            ),
                                          ),
                                          if (review.editCount > 0) ...[
                                            const SizedBox(width: 8),
                                            const Text(
                                              '· Edited',
                                              style: TextStyle(
                                                fontSize: 11.5,
                                                color: ReviewPalette.textMuted,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ],
                                        ],
                                      ),
                                      const SizedBox(height: 12),
                                      Text(
                                        review.feedback,
                                        style: const TextStyle(
                                          fontSize: 14,
                                          height: 1.58,
                                          color: ReviewPalette.inkSoft,
                                        ),
                                      ),
                                      if (review.communicationRating != null ||
                                          review.qualityRating != null ||
                                          review.adherenceRating != null) ...[
                                        const SizedBox(height: 14),
                                        Wrap(
                                          spacing: 8,
                                          runSpacing: 8,
                                          children: [
                                            if (review.communicationRating != null)
                                              _MetricChip(
                                                label: 'Communication',
                                                score: review.communicationRating!,
                                              ),
                                            if (review.qualityRating != null)
                                              _MetricChip(
                                                label: 'Quality',
                                                score: review.qualityRating!,
                                              ),
                                            if (review.adherenceRating != null)
                                              _MetricChip(
                                                label: 'Schedule',
                                                score: review.adherenceRating!,
                                              ),
                                          ],
                                        ),
                                      ],
                                    ],
                                  ),
                                ),

                                const SizedBox(height: 12),

                                // Linked project reference
                                Container(
                                  padding: const EdgeInsets.all(14),
                                  decoration: BoxDecoration(
                                    color: ReviewPalette.bgSecondary,
                                    borderRadius: BorderRadius.circular(18),
                                    border: Border.all(color: ReviewPalette.border),
                                  ),
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      const Text(
                                        'LINKED PROJECT',
                                        style: TextStyle(
                                          fontSize: 10.5,
                                          fontWeight: FontWeight.w800,
                                          letterSpacing: 0.7,
                                          color: ReviewPalette.textMuted,
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        review.projectTitle ??
                                            'Completed Project (${review.projectId.substring(0, review.projectId.length >= 8 ? 8 : review.projectId.length)})',
                                        style: const TextStyle(
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w800,
                                          color: ReviewPalette.ink,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),

                                const SizedBox(height: 12),

                                if (isAuthor) ...[
                                  Container(
                                    padding: const EdgeInsets.all(14),
                                    decoration: BoxDecoration(
                                      color: ReviewPalette.surface,
                                      borderRadius: BorderRadius.circular(18),
                                      border: Border.all(
                                        color: ReviewPalette.border,
                                      ),
                                    ),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Text(
                                            canEdit
                                                ? review.remainingEditLabel()
                                                : 'Edit window closed (48h after submission)',
                                            style: TextStyle(
                                              fontSize: 12.5,
                                              fontWeight: FontWeight.w700,
                                              color: canEdit
                                                  ? ReviewPalette.warning
                                                  : ReviewPalette.textMuted,
                                            ),
                                          ),
                                        ),
                                        if (canEdit)
                                          ElevatedButton(
                                            onPressed: () => _openEdit(review),
                                            style: ElevatedButton.styleFrom(
                                              backgroundColor: ReviewPalette.primary,
                                              foregroundColor: ReviewPalette.ink,
                                              elevation: 0,
                                              shape: const StadiumBorder(),
                                            ),
                                            child: const Text(
                                              'Edit review',
                                              style: TextStyle(
                                                fontWeight: FontWeight.w800,
                                                fontSize: 12.5,
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                ] else ...[
                                  Container(
                                    padding: const EdgeInsets.all(14),
                                    decoration: BoxDecoration(
                                      color: ReviewPalette.lavenderSoft,
                                      borderRadius: BorderRadius.circular(18),
                                      border: Border.all(
                                        color: ReviewPalette.lavenderInk
                                            .withValues(alpha: 0.16),
                                      ),
                                    ),
                                    child: const Row(
                                      children: [
                                        Icon(
                                          Icons.info_outline_rounded,
                                          size: 18,
                                          color: ReviewPalette.lavenderInk,
                                        ),
                                        SizedBox(width: 10),
                                        Expanded(
                                          child: Text(
                                            'Public replies to reviews are not supported yet. Use Report if a review violates guidelines.',
                                            style: TextStyle(
                                              fontSize: 12,
                                              color: ReviewPalette.lavenderInk,
                                              height: 1.4,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ],
                            ),
            ),
          ],
        ),
      ),
    );
  }
}

class _MetricChip extends StatelessWidget {
  final String label;
  final int score;

  const _MetricChip({required this.label, required this.score});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: ReviewPalette.bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: ReviewPalette.border),
      ),
      child: Text(
        '$label · $score/5',
        style: const TextStyle(
          fontSize: 11.5,
          fontWeight: FontWeight.w700,
          color: ReviewPalette.ink,
        ),
      ),
    );
  }
}
