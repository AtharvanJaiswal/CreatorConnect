import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/authorized_assignment_guard.dart';
import '../widgets/module_g_widgets.dart';
import 'g05_create_brief_screen.dart';
import 'g07_manage_assignment_screen.dart';
import 'g08_applicants_screen.dart';

/// G04: Brand My Posted Assignments management hub.
class G04MyBriefsScreen extends ConsumerWidget {
  final bool embedded;

  const G04MyBriefsScreen({super.key, this.embedded = false});

  static const List<ModuleGAssignmentStatus> _statusTabs = [
    ModuleGAssignmentStatus.published,
    ModuleGAssignmentStatus.inProgress,
    ModuleGAssignmentStatus.draft,
    ModuleGAssignmentStatus.completed,
    ModuleGAssignmentStatus.closed,
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final roleAsync = ref.watch(moduleGRoleContextProvider);
    final roleContext = roleAsync.valueOrNull;

    if (!embedded) {
      return AuthorizedBrandWorkspaceGuard(
        builder: (_) => _buildAuthorizedBody(context, ref),
      );
    }

    if (roleAsync.isLoading) {
      return const ColoredBox(
        color: ModuleGColors.bgPrimary,
        child: ModuleGLoadingSkeleton(count: 3),
      );
    }
    if (roleContext == null || !roleContext.canCreateBrandAssignment) {
      return const ColoredBox(
        color: ModuleGColors.bgPrimary,
        child: ModuleGEmptyState(
          icon: Icons.lock_outline_rounded,
          title: 'Brand Account Required',
          subtitle:
              'Complete your Brand Profile setup to post and manage Paid Briefs.',
        ),
      );
    }

    return ColoredBox(
      color: ModuleGColors.bgPrimary,
      child: _buildAuthorizedBody(context, ref),
    );
  }

  ModuleGAssignmentStatus _effectiveStatus(
    AssignmentEntity brief,
    Set<String> completedAssignmentIds,
  ) {
    if (completedAssignmentIds.contains(brief.id)) {
      return ModuleGAssignmentStatus.completed;
    }
    return brief.status;
  }

  Widget _buildAuthorizedBody(BuildContext context, WidgetRef ref) {
    final state = ref.watch(brandMyBriefsProvider);
    final clientProjects =
        ref.watch(myProjectsProvider('client')).valueOrNull ?? const [];
    final completedAssignmentIds = clientProjects
        .where((p) => p.status == ModuleGProjectStatus.completed)
        .map((p) => p.assignmentId)
        .toSet();
    final roleContext = ref.watch(moduleGRoleContextProvider).valueOrNull;
    final canCreate = roleContext?.canCreateBrandAssignment ?? false;

    final body = Column(
      children: [
        ModuleGAppBar(
          leadingText: 'Manage Paid',
          italicAccent: 'Briefs',
          subtitle: 'Manage your posted paid briefs & applicants',
          showBack: !embedded && Navigator.canPop(context),
          actions: [
            if (canCreate)
              ModuleGPillButton(
                label: '+ Post Paid Brief',
                style: ModuleGButtonStyle.primary,
                compact: true,
                onPressed: () {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => const G05CreateBriefScreen(),
                    ),
                  );
                },
              ),
          ],
        ),
        SizedBox(
          height: 38,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            itemCount: _statusTabs.length,
            separatorBuilder: (_, __) => const SizedBox(width: 6),
            itemBuilder: (_, idx) {
              final status = _statusTabs[idx];
              final count = state.briefs
                  .where(
                    (b) =>
                        _effectiveStatus(b, completedAssignmentIds) == status,
                  )
                  .length;
              return ModuleGChip(
                label: '${status.label} ($count)',
                selected: state.selectedStatus == status,
                onTap: () =>
                    ref.read(brandMyBriefsProvider.notifier).setStatusTab(status),
              );
            },
          ),
        ),
        const SizedBox(height: 10),
        Expanded(
          child: RefreshIndicator(
            color: ModuleGColors.ink,
            onRefresh: () async {
              ref.invalidate(myProjectsProvider('client'));
              await ref.read(brandMyBriefsProvider.notifier).loadBriefs();
            },
            child: _buildContent(
              context,
              ref,
              state,
              canCreate,
              completedAssignmentIds,
            ),
          ),
        ),
      ],
    );

    if (embedded) {
      return body;
    }

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(child: body),
    );
  }

  Widget _buildContent(
    BuildContext context,
    WidgetRef ref,
    BrandMyBriefsState state,
    bool canCreate,
    Set<String> completedAssignmentIds,
  ) {
    if (state.isLoading && state.briefs.isEmpty) {
      return const ModuleGLoadingSkeleton(count: 3);
    }
    if (state.errorMessage != null && state.briefs.isEmpty) {
      return ModuleGErrorState(
        message: state.errorMessage!,
        onRetry: () => ref.read(brandMyBriefsProvider.notifier).loadBriefs(),
      );
    }

    final filtered = state.briefs
        .where(
          (b) =>
              _effectiveStatus(b, completedAssignmentIds) ==
              state.selectedStatus,
        )
        .toList();
    if (filtered.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          ModuleGEmptyState(
            icon: Icons.work_outline_rounded,
            title: 'No ${state.selectedStatus.label.toLowerCase()} briefs',
            subtitle: state.briefs.isEmpty
                ? 'Post your first paid brand brief to start receiving creator proposals.'
                : 'Try switching status tabs above or post a new brief.',
            actionLabel: canCreate ? '+ Post Paid Brief' : null,
            onAction: canCreate
                ? () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const G05CreateBriefScreen(),
                      ),
                    );
                  }
                : null,
          ),
        ],
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(16, 2, 16, 24),
      itemCount: filtered.length,
      itemBuilder: (context, index) {
        final brief = filtered[index];
        return _BrandBriefCard(
          brief: brief,
          effectiveStatus: _effectiveStatus(brief, completedAssignmentIds),
        );
      },
    );
  }
}

class _BrandBriefCard extends ConsumerWidget {
  final AssignmentEntity brief;
  final ModuleGAssignmentStatus effectiveStatus;

  const _BrandBriefCard({
    required this.brief,
    required this.effectiveStatus,
  });

  ModuleGTagTone _statusTone(ModuleGAssignmentStatus status) {
    return switch (status) {
      ModuleGAssignmentStatus.published => ModuleGTagTone.mint,
      ModuleGAssignmentStatus.inProgress => ModuleGTagTone.yellow,
      ModuleGAssignmentStatus.draft => ModuleGTagTone.gray,
      ModuleGAssignmentStatus.completed => ModuleGTagTone.dark,
      ModuleGAssignmentStatus.closed => ModuleGTagTone.red,
    };
  }

  Future<void> _publishExistingDraft(
    BuildContext context,
    WidgetRef ref,
  ) async {
    final confirm = await ModuleGDialogs.showPublishAssignment(
      context,
      locationLabel: brief.locationLabel,
    );
    if (!confirm || !context.mounted) return;
    try {
      await ref
          .read(moduleGRemoteDataSourceProvider)
          .publishAssignment(brief.id, version: brief.version);
      ref.invalidate(brandMyBriefsProvider);
      ref.read(assignmentDiscoveryProvider.notifier).refresh();
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Draft brief published!'),
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(e, operation: 'module_g.publishDraft'),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final badge = ModuleGDates.deadlineBadge(brief.deadline);
    final applicantsCountText = brief.applicantsCount != null
        ? '${brief.applicantsCount} applicant(s)'
        : 'Applicants';

    return ModuleGCard(
      onTap: () {
        Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => G07ManageAssignmentScreen(
              assignmentId: brief.id,
              initialAssignment: brief,
            ),
          ),
        );
      },
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ModuleGTag(
                label: effectiveStatus.label.toUpperCase(),
                tone: _statusTone(effectiveStatus),
              ),
              const SizedBox(width: 6),
              ModuleGTag(
                label: brief.budgetType.label,
                tone: ModuleGTagTone.yellow,
              ),
              const Spacer(),
              Text(
                brief.budgetFormatted,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w900,
                  color: ModuleGColors.ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          CopyableReferenceChip(referenceCode: brief.referenceCode),
          const SizedBox(height: 8),
          Text(
            brief.title,
            style: ModuleGTypography.cardTitle(),
          ),
          const SizedBox(height: 4),
          Text(
            '${badge.label} · ${brief.locationLabel}',
            style: ModuleGTypography.metadata(),
          ),
          if (brief.requirements.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text(
              brief.deliverablesSummary,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: ModuleGTypography.body().copyWith(fontSize: 12.5),
            ),
          ],
          const SizedBox(height: 12),
          const Divider(height: 1, color: ModuleGColors.divider),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: ModuleGPillButton(
                  label: 'Manage',
                  style: ModuleGButtonStyle.outline,
                  compact: true,
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => G07ManageAssignmentScreen(
                          assignmentId: brief.id,
                          initialAssignment: brief,
                        ),
                      ),
                    );
                  },
                ),
              ),
              const SizedBox(width: 8),
              if (brief.status == ModuleGAssignmentStatus.draft)
                Expanded(
                  child: ModuleGPillButton(
                    label: 'Publish',
                    style: ModuleGButtonStyle.primary,
                    compact: true,
                    onPressed: () => _publishExistingDraft(context, ref),
                  ),
                )
              else
                Expanded(
                  child: ModuleGPillButton(
                    label: applicantsCountText,
                    style: ModuleGButtonStyle.dark,
                    compact: true,
                    onPressed: () {
                      Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => G08ApplicantsScreen(
                            assignmentId: brief.id,
                            assignment: brief,
                          ),
                        ),
                      );
                    },
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
