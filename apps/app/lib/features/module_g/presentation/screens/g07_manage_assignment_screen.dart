import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/authorized_assignment_guard.dart';
import '../widgets/module_g_widgets.dart';
import 'create_project_sheet.dart';
import 'g05_edit_brief_screen.dart';
import 'g08_applicants_screen.dart';
import 'g10_project_workspace_screen.dart';

/// G07: Brand Manage Brief (Funnel Metrics, Edit, Close, Cancel, Applicants & Workspace).
class G07ManageAssignmentScreen extends ConsumerWidget {
  final String assignmentId;
  final AssignmentEntity? initialAssignment;

  const G07ManageAssignmentScreen({
    super.key,
    required this.assignmentId,
    this.initialAssignment,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AuthorizedAssignmentGuard(
      assignmentId: assignmentId,
      initialAssignment: initialAssignment,
      builder: (verifiedAssignment, _) => _AuthorizedManageView(
        assignmentId: assignmentId,
        assignment: verifiedAssignment,
      ),
    );
  }
}

class _AuthorizedManageView extends ConsumerWidget {
  final String assignmentId;
  final AssignmentEntity assignment;

  const _AuthorizedManageView({
    required this.assignmentId,
    required this.assignment,
  });

  Future<void> _closeBrief(
    BuildContext context,
    WidgetRef ref,
    AssignmentEntity assignment,
    int? applicantsCount,
  ) async {
    final confirm = await ModuleGDialogs.showCloseBrief(
      context,
      applicantsCount: applicantsCount,
    );
    if (!confirm || !context.mounted) return;
    try {
      await ref
          .read(moduleGRemoteDataSourceProvider)
          .closeAssignment(assignment.id, version: assignment.version);
      ref.invalidate(assignmentDetailProvider(assignment.id));
      ref.invalidate(brandMyBriefsProvider);
      ref.read(assignmentDiscoveryProvider.notifier).refresh();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Brief closed to new applicants.')),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.closeBrief',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    }
  }

  Future<void> _cancelBrief(
    BuildContext context,
    WidgetRef ref,
    AssignmentEntity assignment,
    int? applicantsCount,
  ) async {
    final confirm = await ModuleGDialogs.showCancelAssignment(
      context,
      applicantsCount: applicantsCount,
    );
    if (!confirm || !context.mounted) return;
    try {
      await ref
          .read(moduleGRemoteDataSourceProvider)
          .deleteAssignment(assignment.id);
      ref.invalidate(brandMyBriefsProvider);
      ref.read(assignmentDiscoveryProvider.notifier).refresh();
      if (context.mounted) {
        Navigator.pop(context);
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.cancelBrief',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncAssignment = ref.watch(assignmentDetailProvider(assignmentId));
    final applicantsState = ref.watch(assignmentApplicantsProvider(assignmentId));
    final projectsAsync = ref.watch(myProjectsProvider('client'));

    final resolvedAssignment = asyncAssignment.valueOrNull ?? assignment;
    final projects = projectsAsync.valueOrNull ?? const <ModuleGProjectEntity>[];

    ModuleGProjectEntity? linkedProject;
    for (final p in projects) {
      if (p.assignmentId == assignmentId) {
        linkedProject = p;
        break;
      }
    }

    ModuleGApplicationEntity? acceptedApp;
    for (final a in applicantsState.applicants) {
      if (a.status == ModuleGApplicationStatus.accepted) {
        acceptedApp = a;
        break;
      }
    }

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            const ModuleGAppBar(
              leadingText: 'Manage',
              italicAccent: 'Brief',
            ),
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                onRefresh: () async {
                  ref.invalidate(assignmentDetailProvider(assignmentId));
                  await ref
                      .read(assignmentApplicantsProvider(assignmentId).notifier)
                      .load();
                  ref.invalidate(myProjectsProvider);
                },
                child: _buildContent(
                  context,
                  ref,
                  resolvedAssignment,
                  applicantsState,
                  linkedProject,
                  acceptedApp,
                ),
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
    AssignmentEntity assignment,
    AssignmentApplicantsState applicantsState,
    ModuleGProjectEntity? linkedProject,
    ModuleGApplicationEntity? acceptedApp,
  ) {
    final badge = ModuleGDates.deadlineBadge(assignment.deadline);
    final totalCount = applicantsState.isLoading
        ? assignment.applicantsCount
        : applicantsState.totalCount;

    final effectiveStatus =
        linkedProject?.status == ModuleGProjectStatus.completed
            ? ModuleGAssignmentStatus.completed
            : assignment.status;
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      children: [
        ModuleGDarkHeroCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: ModuleGColors.primary,
                      borderRadius: BorderRadius.circular(7),
                    ),
                    child: Text(
                      effectiveStatus.label.toUpperCase(),
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w900,
                        color: ModuleGColors.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  CopyableReferenceChip(
                    referenceCode: assignment.referenceCode,
                    onDark: true,
                  ),
                  const Spacer(),
                  Text(
                    badge.label,
                    style: const TextStyle(
                      fontSize: 12,
                      color: Color(0xCCFAF6EF),
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                assignment.title,
                style: const TextStyle(
                  fontSize: 17.5,
                  fontWeight: FontWeight.w900,
                  color: ModuleGColors.bgPrimary,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                '${assignment.budgetFormatted} · ${assignment.locationLabel}',
                style: const TextStyle(
                  fontSize: 12.5,
                  color: ModuleGColors.primary,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  _MetricTile(
                    label: 'Applied',
                    value: applicantsState.isLoading ? '—' : '${applicantsState.totalCount}',
                  ),
                  const SizedBox(width: 8),
                  _MetricTile(
                    label: 'Shortlist',
                    value: applicantsState.isLoading ? '—' : '${applicantsState.shortlistedCount}',
                  ),
                  const SizedBox(width: 8),
                  _MetricTile(
                    label: 'Selected',
                    value: applicantsState.isLoading ? '—' : '${applicantsState.acceptedCount}',
                  ),
                  const SizedBox(width: 8),
                  _MetricTile(
                    label: 'Rejected',
                    value: applicantsState.isLoading ? '—' : '${applicantsState.rejectedCount}',
                  ),
                ],
              ),
            ],
          ),
        ),

        if (linkedProject != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: ModuleGPillButton(
              label: 'Open Project Workspace →',
              style: ModuleGButtonStyle.primary,
              fullWidth: true,
              onPressed: () {
                Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) => G10ProjectWorkspaceScreen(
                      projectId: linkedProject.id,
                      initialProject: linkedProject,
                    ),
                  ),
                );
              },
            ),
          )
        else if (acceptedApp != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: ModuleGCard(
              highlight: true,
              margin: EdgeInsets.zero,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const ModuleGTag(
                    label: 'NEXT STEP: INITIALIZE PROJECT',
                    tone: ModuleGTagTone.yellow,
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Candidate accepted. Create the shared Project Workspace so milestones and deliverables can begin.',
                    style: TextStyle(fontSize: 12.5, height: 1.4),
                  ),
                  const SizedBox(height: 10),
                  ModuleGPillButton(
                    label: 'Initialize Project Workspace →',
                    style: ModuleGButtonStyle.primary,
                    fullWidth: true,
                    onPressed: () async {
                      final project = await CreateProjectSheet.show(
                        context,
                        assignment: assignment,
                        application: acceptedApp,
                      );
                      if (project != null && context.mounted) {
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => G10ProjectWorkspaceScreen(
                              projectId: project.id,
                              initialProject: project,
                            ),
                          ),
                        );
                      }
                    },
                  ),
                ],
              ),
            ),
          )
        else if (assignment.status == ModuleGAssignmentStatus.inProgress)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: ModuleGCard(
              highlight: true,
              margin: EdgeInsets.zero,
              child: Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Brief is IN_PROGRESS. Pull to refresh if the accepted applicant or Project Workspace has not synced yet.',
                      style: TextStyle(fontSize: 12.5),
                    ),
                  ),
                  const SizedBox(width: 8),
                  ModuleGPillButton(
                    label: 'Sync',
                    compact: true,
                    style: ModuleGButtonStyle.outline,
                    onPressed: () {
                      ref.invalidate(myProjectsProvider);
                      ref
                          .read(
                            assignmentApplicantsProvider(assignmentId).notifier,
                          )
                          .load();
                    },
                  ),
                ],
              ),
            ),
          ),

        ModuleGPillButton(
          label: totalCount != null
              ? 'Review $totalCount Applicant(s) →'
              : 'Review Applicants →',
          style: linkedProject != null
              ? ModuleGButtonStyle.dark
              : ModuleGButtonStyle.primary,
          fullWidth: true,
          onPressed: () {
            Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => G08ApplicantsScreen(
                  assignmentId: assignment.id,
                  assignment: assignment,
                ),
              ),
            );
          },
        ),
        const SizedBox(height: 10),

        Row(
          children: [
            Expanded(
              child: ModuleGPillButton(
                label: 'Edit Brief',
                style: ModuleGButtonStyle.outline,
                compact: true,
                onPressed: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => G05EditBriefScreen(assignment: assignment),
                    ),
                  );
                  ref.invalidate(assignmentDetailProvider(assignment.id));
                },
              ),
            ),
            if (assignment.status == ModuleGAssignmentStatus.published) ...[
              const SizedBox(width: 8),
              Expanded(
                child: ModuleGPillButton(
                  label: 'Close Brief',
                  style: ModuleGButtonStyle.outline,
                  compact: true,
                  onPressed: () =>
                      _closeBrief(context, ref, assignment, totalCount),
                ),
              ),
            ],
          ],
        ),
        const SizedBox(height: 14),

        Text('BRIEF LIFECYCLE', style: ModuleGTypography.sectionLabel()),
        const SizedBox(height: 6),
        ModuleGCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _ActivityRow(
                label: 'Created',
                time: ModuleGDates.formatDateTime(assignment.createdAt),
              ),
              const Divider(height: 14, color: ModuleGColors.divider),
              _ActivityRow(
                label: 'Last Updated (v${assignment.version})',
                time: ModuleGDates.formatDateTime(assignment.updatedAt),
              ),
              const Divider(height: 14, color: ModuleGColors.divider),
              _ActivityRow(
                label: 'Deadline',
                time: ModuleGDates.formatDateTime(assignment.deadline),
              ),
            ],
          ),
        ),

        const SizedBox(height: 8),
        ModuleGPillButton(
          label: 'Cancel Assignment',
          style: ModuleGButtonStyle.danger,
          fullWidth: true,
          onPressed: () => _cancelBrief(context, ref, assignment, totalCount),
        ),
      ],
    );
  }
}

class _MetricTile extends StatelessWidget {
  final String label;
  final String value;

  const _MetricTile({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 6),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Column(
          children: [
            Text(
              value,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w900,
                color: ModuleGColors.bgPrimary,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w700,
                color: Color(0x99FAF6EF),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ActivityRow extends StatelessWidget {
  final String label;
  final String time;

  const _ActivityRow({required this.label, required this.time});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: ModuleGColors.ink,
            ),
          ),
        ),
        Text(time, style: ModuleGTypography.metadata()),
      ],
    );
  }
}
