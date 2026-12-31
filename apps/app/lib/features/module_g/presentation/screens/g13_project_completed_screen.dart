import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/feature_flags.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../reviews/domain/entities/review_entities.dart';
import '../../../reviews/presentation/controllers/reviews_controllers.dart';
import '../../../reviews/presentation/screens/k01_write_review_screen.dart';
import '../../../reviews/presentation/screens/k03_review_detail_screen.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g05_create_brief_screen.dart';

/// G13: Project Completed Celebration, Actual Payment Summary & Review Submission.
class G13ProjectCompletedScreen extends ConsumerWidget {
  final String projectId;
  final ModuleGProjectEntity? initialProject;

  const G13ProjectCompletedScreen({
    super.key,
    required this.projectId,
    this.initialProject,
  });

  PeerReviewEntity _toPeerReview(
    ProjectReviewEntity r,
    ModuleGProjectEntity project,
  ) {
    return PeerReviewEntity(
      id: r.id,
      projectId: r.projectId,
      projectTitle: project.title,
      reviewerId: r.reviewerId,
      revieweeId: r.revieweeId,
      rating: r.rating,
      communicationRating: r.communicationRating,
      qualityRating: r.qualityRating,
      adherenceRating: r.adherenceRating,
      feedback: r.feedback,
      status: ReviewStatus.fromApi(r.status),
      editCount: r.editCount,
      createdAt: r.createdAt,
      updatedAt: r.createdAt,
      reviewerName: r.reviewerId == project.clientId ? 'Brand' : 'Creator',
      revieweeName: r.revieweeId == project.clientId ? 'Brand' : 'Creator',
    );
  }

  Future<void> _openK01Review(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project, {
    required bool isClient,
    ProjectReviewEntity? existingReview,
  }) async {
    final counterpartyName = isClient ? 'Creator' : 'Brand';
    final saved = await Navigator.of(context).push<PeerReviewEntity>(
      MaterialPageRoute(
        builder: (_) => K01WriteReviewScreen(
          projectId: project.id,
          projectTitle: project.title,
          counterpartyName: counterpartyName,
          counterpartyRole: isClient ? 'CREATOR' : 'CLIENT',
          completedAt: project.completedAt ?? project.updatedAt,
          existingReview: existingReview != null
              ? _toPeerReview(existingReview, project)
              : null,
        ),
      ),
    );
    if (saved != null) {
      ref.invalidate(projectReviewsProvider(project.id));
      ref.invalidate(myReviewsControllerProvider);
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final projectAsync = ref.watch(projectDetailProvider(projectId));
    final escrowAsync = ref.watch(projectEscrowProvider(projectId));
    final reviewsAsync = ref.watch(projectReviewsProvider(projectId));
    final roleContext = ref.watch(moduleGRoleContextProvider).valueOrNull;

    final project = projectAsync.valueOrNull ?? initialProject;
    final escrow = escrowAsync.valueOrNull;
    final reviews = reviewsAsync.valueOrNull ?? const <ProjectReviewEntity>[];
    final currentUserId = roleContext?.userId;
    ProjectReviewEntity? ownReview;
    if (currentUserId != null) {
      for (final r in reviews) {
        if (r.reviewerId == currentUserId) {
          ownReview = r;
          break;
        }
      }
    }
    final hasReviewed = ownReview != null;
    final isClient =
        currentUserId != null && project != null && project.clientId == currentUserId;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            const ModuleGAppBar(
              leadingText: 'Project',
              italicAccent: 'Completed',
            ),
            Expanded(
              child: project == null
                  ? projectAsync.when(
                      loading: () => const ModuleGLoadingSkeleton(count: 2),
                      error: (_, __) => ModuleGErrorState(
                        message: 'Couldn\'t load completed project.',
                        onRetry: () =>
                            ref.invalidate(projectDetailProvider(projectId)),
                      ),
                      data: (p) => _buildContent(
                        context,
                        ref,
                        p,
                        escrow,
                        reviews,
                        ownReview,
                        hasReviewed,
                        isClient,
                        currentUserId,
                      ),
                    )
                  : _buildContent(
                      context,
                      ref,
                      project,
                      escrow,
                      reviews,
                      ownReview,
                      hasReviewed,
                      isClient,
                      currentUserId,
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildContent(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project,
    EscrowBalanceEntity? escrow,
    List<ProjectReviewEntity> reviews,
    ProjectReviewEntity? ownReview,
    bool hasReviewed,
    bool isClient,
    String? currentUserId,
  ) {
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 6, 16, 24),
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: ModuleGColors.successBg,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(
              color: ModuleGColors.checkedRowBorder,
              width: 1.5,
            ),
          ),
          child: Column(
            children: [
              Container(
                width: 56,
                height: 56,
                decoration: const BoxDecoration(
                  color: ModuleGColors.success,
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.check_rounded,
                  size: 32,
                  color: Colors.white,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'Project Completed',
                style: ModuleGTypography.appTitle().copyWith(fontSize: 21),
              ),
              const SizedBox(height: 4),
              Text(
                project.title,
                textAlign: TextAlign.center,
                style: ModuleGTypography.body(),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        ModuleGCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'PROJECT SUMMARY',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                  ),
                  CopyableReferenceChip(
                    referenceCode: project.assignmentReferenceCode,
                  ),
                ],
              ),
              const SizedBox(height: 10),
              _SummaryRow(
                label: 'Agreed Fee',
                value: project.totalAmountFormatted,
              ),
              const Divider(height: 16, color: ModuleGColors.divider),
              _SummaryRow(
                label: 'Completed On',
                value: project.completedAt != null
                    ? ModuleGDates.formatShortDate(project.completedAt!)
                    : ModuleGDates.formatShortDate(project.updatedAt),
              ),
              const Divider(height: 16, color: ModuleGColors.divider),
              _SummaryRow(
                label: 'Escrow Balance',
                value: escrow != null
                    ? escrow.balanceFormatted
                    : 'Checking escrow…',
              ),
              if (isClient &&
                  escrow != null &&
                  escrow.balanceMinor > 0 &&
                  project.status != ModuleGProjectStatus.cancelled &&
                  project.status != ModuleGProjectStatus.disputed) ...[
                const SizedBox(height: 12),
                ModuleGPillButton(
                  label: 'Release Escrow (${escrow.balanceFormatted}) →',
                  style: ModuleGButtonStyle.primary,
                  fullWidth: true,
                  onPressed: () async {
                    try {
                      final res = await ref
                          .read(moduleGRemoteDataSourceProvider)
                          .releaseProjectEscrow(project.id);
                      await ref
                          .read(moduleGLocalDataSourceProvider)
                          .saveSimulatedPaymentReceipt(
                        project.id,
                        {
                          'id':
                              'rel-${project.id}-${DateTime.now().millisecondsSinceEpoch}',
                          'kind': 'ESCROW_RELEASED',
                          'status': 'TEST_PAYMENT_SUCCEEDED',
                          'amount': res.releasedAmountMinor,
                          'currency': res.currency,
                          'isSimulated': true,
                          'recordedAt': DateTime.now().toUtc().toIso8601String(),
                        },
                        userId: currentUserId,
                      );
                      ref.invalidate(projectEscrowProvider(project.id));
                      ref.invalidate(
                        projectSimulatedReceiptsProvider(project.id),
                      );
                      ref.invalidate(projectDetailProvider(project.id));
                      ref.invalidate(myProjectsProvider);
                      ref.invalidate(
                        assignmentDetailProvider(project.assignmentId),
                      );
                      ref.invalidate(brandMyBriefsProvider);
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(
                              'Escrow released (${ModuleGMoney.formatMinorUnits(res.releasedAmountMinor, currency: res.currency)}).',
                            ),
                          ),
                        );
                      }
                    } catch (e) {
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(
                              AppErrorHandler.friendlyMessage(
                                e,
                                operation: 'module_g.releaseEscrow',
                              ),
                            ),
                            backgroundColor: ModuleGColors.error,
                          ),
                        );
                      }
                    }
                  },
                ),
              ],
            ],
          ),
        ),
        if (FeatureFlags.enablePeerReviews) ...[
          ModuleGCard(
            highlight: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('REVIEWS', style: ModuleGTypography.sectionLabel()),
                const SizedBox(height: 6),
                Text(
                  hasReviewed
                      ? (ownReview != null && ownReview.canEditWithin48Hours
                            ? 'Your review is published. You can still edit it within 48 hours of submitting.'
                            : 'You have already submitted your review for this project.')
                      : 'Reviews become visible once published on the recipient\'s public profile.',
                  style: ModuleGTypography.body().copyWith(fontSize: 13),
                ),
                if (!hasReviewed &&
                    project.status == ModuleGProjectStatus.completed) ...[
                  const SizedBox(height: 12),
                  ModuleGPillButton(
                    label: 'Write a Review →',
                    style: ModuleGButtonStyle.primary,
                    fullWidth: true,
                    onPressed: () => _openK01Review(
                      context,
                      ref,
                      project,
                      isClient: isClient,
                    ),
                  ),
                ] else if (hasReviewed &&
                    ownReview != null &&
                    ownReview.canEditWithin48Hours) ...[
                  const SizedBox(height: 12),
                  ModuleGPillButton(
                    label: 'Edit My Review',
                    style: ModuleGButtonStyle.outline,
                    fullWidth: true,
                    onPressed: () => _openK01Review(
                      context,
                      ref,
                      project,
                      isClient: isClient,
                      existingReview: ownReview,
                    ),
                  ),
                ],
              ],
            ),
          ),
          if (reviews.isNotEmpty) ...[
            Text(
              'PROJECT REVIEWS (${reviews.length})',
              style: ModuleGTypography.sectionLabel(),
            ),
            const SizedBox(height: 6),
            ...reviews.map(
              (r) => InkWell(
                onTap: () {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => K03ReviewDetailScreen(
                        reviewId: r.id,
                        initialReview: _toPeerReview(r, project),
                        currentUserId: currentUserId,
                      ),
                    ),
                  );
                },
                borderRadius: BorderRadius.circular(18),
                child: ModuleGCard(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            '★ ${r.rating}.0',
                            style: const TextStyle(
                              fontWeight: FontWeight.w900,
                              color: ModuleGColors.yellowText,
                            ),
                          ),
                          const Spacer(),
                          Text(
                            ModuleGDates.formatShortDate(r.createdAt),
                            style: ModuleGTypography.metadata(),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        r.feedback,
                        style: ModuleGTypography.body().copyWith(fontSize: 13),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ],
        const SizedBox(height: 8),
        if (isClient)
          ModuleGPillButton(
            label: 'Hire Again (Post New Brief)',
            style: ModuleGButtonStyle.dark,
            fullWidth: true,
            onPressed: () {
              Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => const G05CreateBriefScreen(),
                ),
              );
            },
          )
        else
          ModuleGPillButton(
            label: 'Back to Workspace',
            style: ModuleGButtonStyle.outline,
            fullWidth: true,
            onPressed: () => Navigator.maybePop(context),
          ),
      ],
    );
  }
}

class _SummaryRow extends StatelessWidget {
  final String label;
  final String value;

  const _SummaryRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(label, style: ModuleGTypography.metadata()),
        ),
        Text(
          value,
          style: const TextStyle(
            fontSize: 13.5,
            fontWeight: FontWeight.w900,
            color: ModuleGColors.ink,
          ),
        ),
      ],
    );
  }
}
