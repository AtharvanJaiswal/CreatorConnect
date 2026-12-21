import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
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

  Future<void> _openReviewSheet(
    BuildContext context,
    WidgetRef ref,
    ModuleGProjectEntity project,
  ) async {
    var rating = 5;
    final feedbackCtrl = TextEditingController();
    var submitting = false;
    String? err;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
          child: SafeArea(
            top: false,
            child: Container(
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
              ),
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 18),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Write a Review',
                    style: ModuleGTypography.cardTitle(),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Published reviews can be edited once within 48 hours after submission.',
                    style: ModuleGTypography.metadata(),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(5, (i) {
                      final star = i + 1;
                      return IconButton(
                        onPressed: () => setModalState(() => rating = star),
                        icon: Icon(
                          star <= rating
                              ? Icons.star_rounded
                              : Icons.star_border_rounded,
                          size: 32,
                          color: ModuleGColors.primaryPress,
                        ),
                      );
                    }),
                  ),
                  TextField(
                    controller: feedbackCtrl,
                    maxLines: 4,
                    maxLength: 2000,
                    decoration: InputDecoration(
                      hintText:
                          'Share honest feedback about deliverables, communication, and professionalism…',
                      errorText: err,
                      filled: true,
                      fillColor: ModuleGColors.bgPrimary,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(13),
                        borderSide: const BorderSide(
                          color: ModuleGColors.border,
                          width: 1.5,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  ModuleGPillButton(
                    label: 'Publish Review',
                    style: ModuleGButtonStyle.primary,
                    fullWidth: true,
                    isLoading: submitting,
                    onPressed: submitting
                        ? null
                        : () async {
                            final text = feedbackCtrl.text.trim();
                            if (text.length < 10) {
                              setModalState(
                                () => err =
                                    'Please write at least 10 characters.',
                              );
                              return;
                            }
                            setModalState(() {
                              submitting = true;
                              err = null;
                            });
                            try {
                              await ref
                                  .read(moduleGRemoteDataSourceProvider)
                                  .createProjectReview(
                                    project.id,
                                    rating: rating,
                                    feedback: text,
                                  );
                              ref.invalidate(projectReviewsProvider(project.id));
                              if (ctx.mounted) Navigator.pop(ctx);
                            } catch (e) {
                              setModalState(() {
                                submitting = false;
                                err = AppErrorHandler.friendlyMessage(
                                  e,
                                  operation: 'module_g.createReview',
                                );
                              });
                            }
                          },
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    feedbackCtrl.dispose();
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
    final hasReviewed = currentUserId != null &&
        reviews.any((r) => r.reviewerId == currentUserId);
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
                        hasReviewed,
                        isClient,
                      ),
                    )
                  : _buildContent(
                      context,
                      ref,
                      project,
                      escrow,
                      reviews,
                      hasReviewed,
                      isClient,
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
    bool hasReviewed,
    bool isClient,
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
              Text('PROJECT SUMMARY', style: ModuleGTypography.sectionLabel()),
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
            ],
          ),
        ),
        ModuleGCard(
          highlight: true,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('REVIEWS', style: ModuleGTypography.sectionLabel()),
              const SizedBox(height: 6),
              Text(
                hasReviewed
                    ? 'You have already submitted your review for this project.'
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
                  onPressed: () => _openReviewSheet(context, ref, project),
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
            (r) => ModuleGCard(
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
