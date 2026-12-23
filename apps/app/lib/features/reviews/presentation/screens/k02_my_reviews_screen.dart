import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/feature_flags.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/review_entities.dart';
import '../controllers/reviews_controllers.dart';
import '../widgets/review_ui_components.dart';
import 'k01_write_review_screen.dart';
import 'k03_review_detail_screen.dart';

enum MyReviewsTab { pending, received, given }

/// K02: My Reviews & Pending Reviews Screen.
class K02MyReviewsScreen extends ConsumerStatefulWidget {
  final MyReviewsTab initialTab;

  const K02MyReviewsScreen({
    super.key,
    this.initialTab = MyReviewsTab.pending,
  });

  @override
  ConsumerState<K02MyReviewsScreen> createState() => _K02MyReviewsScreenState();
}

class _K02MyReviewsScreenState extends ConsumerState<K02MyReviewsScreen> {
  late MyReviewsTab _activeTab;

  @override
  void initState() {
    super.initState();
    _activeTab = widget.initialTab;
    Future.microtask(() {
      if (mounted) {
        ref.read(myReviewsControllerProvider.notifier).load(force: true);
      }
    });
  }

  Future<void> _openWriteForPending(PendingReviewEntity pending) async {
    final submitted = await Navigator.push<PeerReviewEntity>(
      context,
      MaterialPageRoute(
        builder: (_) => K01WriteReviewScreen(
          projectId: pending.projectId,
          projectTitle: pending.projectTitle,
          counterpartyName: pending.counterpartyName,
          counterpartyRole: pending.counterpartyRole,
          counterpartyAvatarUrl: pending.counterpartyAvatarUrl,
          completedAt: pending.completedAt,
        ),
      ),
    );
    if (submitted != null && mounted) {
      ref.read(myReviewsControllerProvider.notifier).load(force: true);
    }
  }

  Future<void> _openEditForGiven(PeerReviewEntity review) async {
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
      ref.read(myReviewsControllerProvider.notifier).load(force: true);
    }
  }

  Future<void> _openDetail(PeerReviewEntity review, String currentUserId) async {
    await Navigator.push<void>(
      context,
      MaterialPageRoute(
        builder: (_) => K03ReviewDetailScreen(
          reviewId: review.id,
          initialReview: review,
          currentUserId: currentUserId,
        ),
      ),
    );
    if (mounted) {
      ref.read(myReviewsControllerProvider.notifier).load(force: true);
    }
  }

  Future<void> _reportReview(PeerReviewEntity review) async {
    final reported = await Dlg95ReportReviewSheet.show(
      context,
      ref,
      review: review,
      targetUserIdToBlock: review.reviewerId,
    );
    if (reported == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Review reported to Trust & Safety.')),
      );
      ref.read(myReviewsControllerProvider.notifier).load(force: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!FeatureFlags.enablePeerReviews) {
      return Scaffold(
        backgroundColor: ReviewPalette.bg,
        appBar: AppBar(title: const Text('My Reviews')),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text('Peer reviews are currently disabled.'),
          ),
        ),
      );
    }

    final state = ref.watch(myReviewsControllerProvider);
    final notifier = ref.read(myReviewsControllerProvider.notifier);

    return Scaffold(
      backgroundColor: ReviewPalette.bg,
      body: SafeArea(
        child: Column(
          children: [
            // App Bar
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
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.baseline,
                      textBaseline: TextBaseline.alphabetic,
                      children: [
                        Text(
                          'My ',
                          style: AppTypography.headingMedium().copyWith(
                            fontSize: 20,
                          ),
                        ),
                        Text(
                          'Reviews',
                          style: AppTypography.editorialWord(
                            fontSize: 25,
                            color: AppColors.accentGold,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => notifier.load(force: true),
                    icon: const Icon(
                      Icons.refresh_rounded,
                      color: ReviewPalette.ink,
                    ),
                  ),
                ],
              ),
            ),

            Expanded(
              child: RefreshIndicator(
                color: ReviewPalette.ink,
                onRefresh: () => notifier.load(force: true),
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
                  children: [
                    if (state.isOffline && state.hasAnyData)
                      ReviewsOfflineBanner(
                        onRetry: () => notifier.load(force: true),
                      ),

                    // Rating Hero Card
                    _ReputationHeroCard(reputation: state.reputation),
                    const SizedBox(height: 12),

                    // 3-tab Switcher: Pending | Received | Given
                    Container(
                      padding: const EdgeInsets.all(4),
                      decoration: BoxDecoration(
                        color: ReviewPalette.bgSecondary,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: ReviewPalette.border),
                      ),
                      child: Row(
                        children: [
                          _TabPill(
                            label: 'Pending (${state.pending.length})',
                            selected: _activeTab == MyReviewsTab.pending,
                            onTap: () =>
                                setState(() => _activeTab = MyReviewsTab.pending),
                          ),
                          _TabPill(
                            label: 'Received (${state.received.length})',
                            selected: _activeTab == MyReviewsTab.received,
                            onTap: () =>
                                setState(() => _activeTab = MyReviewsTab.received),
                          ),
                          _TabPill(
                            label: 'Given (${state.given.length})',
                            selected: _activeTab == MyReviewsTab.given,
                            onTap: () =>
                                setState(() => _activeTab = MyReviewsTab.given),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 14),

                    if (state.isLoading && !state.hasAnyData)
                      const ReviewsLoadingSkeleton(cardCount: 3)
                    else if (state.errorMessage != null && !state.hasAnyData)
                      ReviewsErrorState(
                        message: state.errorMessage!,
                        onRetry: () => notifier.load(force: true),
                      )
                    else ...[
                      if (state.errorMessage != null && state.hasAnyData && !state.isOffline)
                        ReviewsOfflineBanner(
                          message: state.errorMessage!,
                          onRetry: () => notifier.load(force: true),
                        ),
                      if (_activeTab == MyReviewsTab.pending)
                        _buildPendingList(state.pending)
                      else if (_activeTab == MyReviewsTab.received)
                        _buildReceivedList(state.received, state.currentUserId)
                      else
                        _buildGivenList(state.given, state.currentUserId),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPendingList(List<PendingReviewEntity> items) {
    if (items.isEmpty) {
      return ReviewsEmptyState(
        title: 'No pending reviews',
        subtitle:
            'When you complete a project, it appears here so you can rate and review your collaborator.',
        actionLabel: 'Browse assignments →',
        onAction: () => Navigator.pushNamed(context, '/campaigns'),
      );
    }

    return Column(
      children: items.map((p) {
        return Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: ReviewPalette.surface,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: ReviewPalette.border),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  ReviewAvatar(
                    url: p.counterpartyAvatarUrl,
                    name: p.counterpartyName,
                    size: 40,
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          p.counterpartyName,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: ReviewPalette.ink,
                          ),
                        ),
                        Text(
                          '${p.projectTitle} · ${p.counterpartyRole}',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: ReviewPalette.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  ReviewStatusPill(
                    label: p.completedAt != null
                        ? formatReviewDate(p.completedAt!)
                        : 'Ready',
                    bgColor: ReviewPalette.warningBg,
                    fgColor: ReviewPalette.warning,
                  ),
                ],
              ),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                height: 42,
                child: ElevatedButton(
                  onPressed: () => _openWriteForPending(p),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: ReviewPalette.primary,
                    foregroundColor: ReviewPalette.ink,
                    elevation: 0,
                    shape: const StadiumBorder(),
                  ),
                  child: const Text(
                    'Write review →',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                  ),
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  Widget _buildReceivedList(
    List<PeerReviewEntity> items,
    String currentUserId,
  ) {
    if (items.isEmpty) {
      return ReviewsEmptyState(
        title: 'No received reviews yet',
        subtitle:
            'Complete a collaboration to start receiving verified peer reviews on your profile.',
        actionLabel: 'Browse assignments →',
        onAction: () => Navigator.pushNamed(context, '/campaigns'),
      );
    }

    return Column(
      children: items.map((r) {
        final authorName = r.reviewerName ?? 'Verified Collaborator';
        return InkWell(
          onTap: () => _openDetail(r, currentUserId),
          borderRadius: BorderRadius.circular(20),
          child: Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: ReviewPalette.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: ReviewPalette.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    ReviewAvatar(
                      url: r.reviewerAvatarUrl,
                      name: authorName,
                      size: 38,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            authorName,
                            style: const TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w800,
                              color: ReviewPalette.ink,
                            ),
                          ),
                          Text(
                            r.projectTitle != null
                                ? '${r.projectTitle} · ${formatReviewDate(r.createdAt)}'
                                : formatReviewDate(r.createdAt),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: ReviewPalette.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    ReviewStatusPill.forReviewStatus(r.status),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    StarRatingRow(rating: r.rating),
                    const SizedBox(width: 6),
                    Text(
                      '${r.rating}.0',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: ReviewPalette.ink,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  r.feedback,
                  style: const TextStyle(
                    fontSize: 13,
                    color: ReviewPalette.inkSoft,
                    height: 1.48,
                  ),
                ),
                const Divider(height: 20, color: ReviewPalette.divider),
                Row(
                  children: [
                    TextButton(
                      onPressed: () => _reportReview(r),
                      style: TextButton.styleFrom(
                        padding: EdgeInsets.zero,
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      child: const Text(
                        'Report',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: ReviewPalette.error,
                        ),
                      ),
                    ),
                    const Spacer(),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: ReviewPalette.bgSecondary,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Text(
                        'View detail →',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: ReviewPalette.ink,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      }).toList(),
    );
  }

  Widget _buildGivenList(
    List<PeerReviewEntity> items,
    String currentUserId,
  ) {
    if (items.isEmpty) {
      return ReviewsEmptyState(
        title: 'No reviews written yet',
        subtitle:
            'Reviews you submit for completed projects appear here, and remain editable for 48 hours.',
        actionLabel: 'Check pending reviews',
        onAction: () => setState(() => _activeTab = MyReviewsTab.pending),
      );
    }

    return Column(
      children: items.map((r) {
        final targetName = r.revieweeName ?? 'Collaborator';
        final canEdit = r.isEditableBy(currentUserId);
        return InkWell(
          onTap: () => _openDetail(r, currentUserId),
          borderRadius: BorderRadius.circular(20),
          child: Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: ReviewPalette.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: ReviewPalette.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    ReviewAvatar(
                      url: r.revieweeAvatarUrl,
                      name: targetName,
                      size: 38,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            targetName,
                            style: const TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w800,
                              color: ReviewPalette.ink,
                            ),
                          ),
                          Text(
                            r.projectTitle != null
                                ? '${r.projectTitle} · ${formatReviewDate(r.createdAt)}'
                                : formatReviewDate(r.createdAt),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: ReviewPalette.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                    ReviewStatusPill(
                      label: canEdit ? r.remainingEditLabel() : 'Edit window closed',
                      bgColor: canEdit
                          ? ReviewPalette.warningBg
                          : ReviewPalette.bgSecondary,
                      fgColor: canEdit
                          ? ReviewPalette.warning
                          : ReviewPalette.textMuted,
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    StarRatingRow(rating: r.rating),
                    const SizedBox(width: 6),
                    Text(
                      '${r.rating}.0',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: ReviewPalette.ink,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  r.feedback,
                  style: const TextStyle(
                    fontSize: 13,
                    color: ReviewPalette.inkSoft,
                    height: 1.48,
                  ),
                ),
                const Divider(height: 20, color: ReviewPalette.divider),
                Row(
                  children: [
                    if (canEdit)
                      TextButton.icon(
                        onPressed: () => _openEditForGiven(r),
                        icon: const Icon(
                          Icons.edit_outlined,
                          size: 15,
                          color: ReviewPalette.ink,
                        ),
                        label: const Text(
                          'Edit review',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: ReviewPalette.ink,
                          ),
                        ),
                      )
                    else
                      const Text(
                        'Edit window closed',
                        style: TextStyle(
                          fontSize: 11.5,
                          color: ReviewPalette.textMuted,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    const Spacer(),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: ReviewPalette.bgSecondary,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Text(
                        'View detail →',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: ReviewPalette.ink,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      }).toList(),
    );
  }
}

class _ReputationHeroCard extends StatelessWidget {
  final ReputationSummaryEntity? reputation;

  const _ReputationHeroCard({this.reputation});

  @override
  Widget build(BuildContext context) {
    final total = reputation?.totalReviews ?? 0;
    final avg = reputation?.averageRating;
    final bayesian = reputation?.bayesianScore;
    final completedProjects = reputation?.completedProjectCount ?? 0;

    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: ReviewPalette.ink,
        borderRadius: BorderRadius.circular(24),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  avg != null ? avg.toStringAsFixed(1) : 'New',
                  style: const TextStyle(
                    fontSize: 34,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -1.0,
                    fontFeatures: [FontFeature.tabularFigures()],
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 4),
                StarRatingRow(
                  rating: avg != null ? avg.round().clamp(1, 5) : 0,
                  size: 15,
                ),
                const SizedBox(height: 6),
                Text(
                  total > 0
                      ? '$total verified ${total == 1 ? 'review' : 'reviews'} · $completedProjects completed'
                      : 'No verified reviews yet',
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: Color(0xFFC8BFB5),
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: ReviewPalette.primary.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(
                    color: ReviewPalette.primary.withValues(alpha: 0.35),
                  ),
                ),
                child: Text(
                  bayesian != null
                      ? 'Trust score ${bayesian.toStringAsFixed(2)}'
                      : 'Unrated',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: ReviewPalette.primary,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'Weighted Bayesian\nreputation score',
                textAlign: TextAlign.right,
                style: TextStyle(
                  fontSize: 10.5,
                  color: Color(0xFFC8BFB5),
                  height: 1.35,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _TabPill extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _TabPill({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            color: selected ? ReviewPalette.surface : Colors.transparent,
            borderRadius: BorderRadius.circular(999),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w800,
              color: selected
                  ? ReviewPalette.ink
                  : ReviewPalette.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}
