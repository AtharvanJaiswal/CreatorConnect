import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g05_create_brief_screen.dart';
import 'g07_manage_assignment_screen.dart';

/// G06: Preview & Publish Brief using the exact shared AssignmentCard + real rule checks.
class G06PreviewPublishScreen extends ConsumerStatefulWidget {
  final BrandBriefComposerData draft;

  const G06PreviewPublishScreen({super.key, required this.draft});

  @override
  ConsumerState<G06PreviewPublishScreen> createState() =>
      _G06PreviewPublishScreenState();
}

class _G06PreviewPublishScreenState
    extends ConsumerState<G06PreviewPublishScreen> {
  bool _isPublishing = false;
  late final String _attemptIdempotencyKey =
      'asg-${DateTime.now().microsecondsSinceEpoch}-${widget.draft.title.hashCode}';

  Future<void> _handlePublish() async {
    if (_isPublishing) return;
    setState(() => _isPublishing = true);
    final previewAssignment = widget.draft.toPreviewAssignment(
      ref.read(moduleGRoleContextProvider).valueOrNull,
    );
    final confirmed = await ModuleGDialogs.showPublishAssignment(
      context,
      locationLabel: previewAssignment.locationLabel,
    );
    if (!confirmed) {
      if (mounted) setState(() => _isPublishing = false);
      return;
    }
    if (!mounted) return;

    try {
      final minMinor = ModuleGMoney.rupeesToMinorUnits(
        widget.draft.budgetMinRupees,
      );
      final maxMinor = widget.draft.budgetType == ModuleGBudgetType.fixed
          ? minMinor
          : ModuleGMoney.rupeesToMinorUnits(widget.draft.budgetMaxRupees);

      final ds = ref.read(moduleGRemoteDataSourceProvider);
      AssignmentEntity? created;
      try {
        created = await ds.createAssignment(
          title: widget.draft.title,
          description: widget.draft.fullDescriptionForApi,
          categoryId: widget.draft.categoryId,
          budgetType: widget.draft.budgetType,
          budgetMinMinor: minMinor,
          budgetMaxMinor: maxMinor,
          deadline: widget.draft.deadline,
          isRemote: widget.draft.isRemote,
          location: widget.draft.location,
          requirements: widget.draft.requirements,
          idempotencyKey: _attemptIdempotencyKey,
        );
      } on DioException catch (e) {
        // Timeout recovery: check GET /api/v1/assignments/mine before allowing retry to prevent duplicate brief creation.
        final isTimeout = e.type == DioExceptionType.receiveTimeout ||
            e.type == DioExceptionType.connectionTimeout ||
            e.type == DioExceptionType.sendTimeout;
        if (isTimeout) {
          try {
            final mine = await ds.getMyBrandAssignments(hydrateCounts: false);
            final normalizedTitle = widget.draft.title.trim().toLowerCase();
            for (final item in mine) {
              if (item.title.trim().toLowerCase() == normalizedTitle &&
                  item.budgetMinMinor == minMinor &&
                  item.budgetMaxMinor == maxMinor) {
                created = item;
                break;
              }
            }
          } catch (_) {}
        }
        if (created == null) rethrow;
      }

      final userId = ref.read(moduleGRoleContextProvider).valueOrNull?.userId;
      await ref
          .read(moduleGLocalDataSourceProvider)
          .clearLocalBriefDraft(userId: userId);
      ref.invalidate(brandMyBriefsProvider);
      ref.invalidate(brandOwnedAssignmentIdsProvider);
      ref.read(assignmentDiscoveryProvider.notifier).refresh();

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Paid brief published to Discovery.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      if (Navigator.of(context).canPop()) {
        Navigator.of(context).pop<AssignmentEntity>(created);
      } else {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute<void>(
            builder: (_) => G07ManageAssignmentScreen(
              assignmentId: created!.id,
              initialAssignment: created,
            ),
          ),
        );
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _isPublishing = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppErrorHandler.friendlyMessage(
              e,
              operation: 'module_g.publishBrief',
            ),
          ),
          backgroundColor: ModuleGColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final roleContext = ref.watch(moduleGRoleContextProvider).valueOrNull;
    final preview = widget.draft.toPreviewAssignment(roleContext);

    final titleValid = widget.draft.title.trim().isNotEmpty &&
        widget.draft.title.trim().length <= 200;
    final descValid = widget.draft.description.trim().isNotEmpty;
    final budgetValid = widget.draft.budgetMinRupees > 0 &&
        widget.draft.budgetMaxRupees >= widget.draft.budgetMinRupees;
    final deadlineValid = widget.draft.deadline.isAfter(DateTime.now());
    final hasRequirements = widget.draft.requirements.isNotEmpty;
    final brandEligible = roleContext?.canCreateBrandAssignment ?? false;

    final allReady = titleValid &&
        descValid &&
        budgetValid &&
        deadlineValid &&
        brandEligible;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Preview &',
              italicAccent: 'Publish',
              actions: [
                ModuleGTag(
                  label: allReady ? 'Ready' : 'Check Rules',
                  tone: allReady ? ModuleGTagTone.mint : ModuleGTagTone.warn,
                ),
              ],
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                children: [
                  Text(
                    'LIVE CARD PREVIEW',
                    style: ModuleGTypography.sectionLabel(),
                  ),
                  const SizedBox(height: 8),
                  AssignmentCard(
                    assignment: preview,
                    ctaLabel: 'Apply',
                    ctaDisabled: true,
                  ),
                  const SizedBox(height: 10),
                  Text(
                    'PRE-PUBLISH RULE CHECKS',
                    style: ModuleGTypography.sectionLabel(),
                  ),
                  const SizedBox(height: 8),
                  _RuleCheckTile(
                    label: 'Brief title provided (1–200 chars)',
                    passed: titleValid,
                  ),
                  const SizedBox(height: 6),
                  _RuleCheckTile(
                    label: 'Description valid (${widget.draft.description.trim().length} chars)',
                    passed: descValid,
                  ),
                  const SizedBox(height: 6),
                  _RuleCheckTile(
                    label: 'Budget valid (${preview.budgetFormatted})',
                    passed: budgetValid,
                  ),
                  const SizedBox(height: 6),
                  _RuleCheckTile(
                    label:
                        'Future deadline (${ModuleGDates.formatDateTime(widget.draft.deadline)})',
                    passed: deadlineValid,
                  ),
                  const SizedBox(height: 6),
                  _RuleCheckTile(
                    label: hasRequirements
                        ? '${widget.draft.requirements.length} deliverable requirement(s) listed'
                        : 'Optional deliverables recommended',
                    passed: hasRequirements,
                    isAdvisoryOnly: true,
                  ),
                  const SizedBox(height: 6),
                  _RuleCheckTile(
                    label: 'Brand account & Brand Profile verified for publishing',
                    passed: brandEligible,
                  ),
                  if (widget.draft.additionalTermsSummary.isNotEmpty) ...[
                    const SizedBox(height: 14),
                    Text(
                      'APPENDED CAMPAIGN TERMS',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 6),
                    ModuleGCard(
                      padding: const EdgeInsets.all(12),
                      margin: EdgeInsets.zero,
                      child: Text(
                        widget.draft.additionalTermsSummary,
                        style: ModuleGTypography.body().copyWith(fontSize: 12.5),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                border: Border(
                  top: BorderSide(color: ModuleGColors.divider, width: 1.5),
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: ModuleGPillButton(
                      label: 'Edit',
                      style: ModuleGButtonStyle.outline,
                      onPressed: _isPublishing
                          ? null
                          : () => Navigator.maybePop(context),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    flex: 2,
                    child: ModuleGPillButton(
                      label: 'Publish Brief →',
                      style: ModuleGButtonStyle.primary,
                      isLoading: _isPublishing,
                      onPressed: (allReady && !_isPublishing)
                          ? _handlePublish
                          : null,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RuleCheckTile extends StatelessWidget {
  final String label;
  final bool passed;
  final bool isAdvisoryOnly;

  const _RuleCheckTile({
    required this.label,
    required this.passed,
    this.isAdvisoryOnly = false,
  });

  @override
  Widget build(BuildContext context) {
    final color = passed
        ? ModuleGColors.success
        : (isAdvisoryOnly ? ModuleGColors.warning : ModuleGColors.error);
    final bg = passed
        ? ModuleGColors.checkedRowBg
        : (isAdvisoryOnly ? ModuleGColors.warningBg : ModuleGColors.errorBg);
    final border = passed
        ? ModuleGColors.checkedRowBorder
        : (isAdvisoryOnly
            ? ModuleGColors.warningBorder
            : ModuleGColors.dangerBorder);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(13),
        border: Border.all(color: border, width: 1.5),
      ),
      child: Row(
        children: [
          Icon(
            passed
                ? Icons.check_circle_rounded
                : (isAdvisoryOnly
                    ? Icons.info_outline_rounded
                    : Icons.warning_amber_rounded),
            size: 18,
            color: color,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: ModuleGColors.ink,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
