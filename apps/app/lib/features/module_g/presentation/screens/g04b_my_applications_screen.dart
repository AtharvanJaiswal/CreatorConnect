import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../applications_invites/presentation/dialogs/dlg_50_withdraw_application_dialog.dart';
import '../../../applications_invites/presentation/screens/h03_application_detail_screen.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g03_assignment_detail_screen.dart';
import 'g10_project_workspace_screen.dart';

/// G04-B: Creator My Applications Tracker (backed by GET /api/v1/applications/mine).
class G04BMyApplicationsScreen extends ConsumerWidget {
  const G04BMyApplicationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(moduleGMyApplicationsProvider);
    final notifier = ref.read(moduleGMyApplicationsProvider.notifier);
    final visible = state.filteredItems;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'My',
              italicAccent: 'Applications',
              subtitle: 'Track your submitted proposals',
              actions: [
                if (state.activeCount > 0)
                  ModuleGTag(
                    label: '${state.activeCount} Active',
                    tone: ModuleGTagTone.yellow,
                  ),
              ],
            ),
            SizedBox(
              height: 42,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  for (final tab in const [
                    (key: 'ALL', label: 'All'),
                    (key: 'SHORTLISTED', label: 'Shortlisted'),
                    (key: 'SELECTED', label: 'Selected'),
                    (key: 'PENDING', label: 'Pending'),
                  ]) ...[
                    ModuleGChip(
                      label: tab.label,
                      selected: state.selectedFilter == tab.key,
                      onTap: () => notifier.setFilter(tab.key),
                    ),
                    const SizedBox(width: 6),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                backgroundColor: ModuleGColors.primary,
                onRefresh: () => notifier.load(),
                child: _buildList(context, ref, state, visible, notifier),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildList(
    BuildContext context,
    WidgetRef ref,
    MyApplicationsState state,
    List<ModuleGApplicationEntity> visible,
    MyApplicationsNotifier notifier,
  ) {
    if (state.isLoading && state.items.isEmpty) {
      return const ModuleGLoadingSkeleton(count: 3);
    }
    if (state.errorMessage != null && state.items.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ModuleGErrorState(
            message: state.errorMessage!,
            onRetry: () => notifier.load(),
          ),
        ],
      );
    }
    if (visible.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const ModuleGEmptyState(
            icon: Icons.assignment_outlined,
            title: 'No applications here yet',
            subtitle:
                'Browse Discovery Work to apply to verified paid brand briefs.',
          ),
        ],
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      itemCount: visible.length,
      itemBuilder: (context, index) {
        final app = visible[index];
        final brandName = (app.assignment?.brand?.companyName ?? '').trim();
        final displayBrand =
            brandName.isNotEmpty ? brandName : 'Brand Partner';
        final title = app.assignment?.title ?? 'Brand Assignment';
        final statusTone = switch (app.status) {
          ModuleGApplicationStatus.accepted => ModuleGTagTone.mint,
          ModuleGApplicationStatus.shortlisted => ModuleGTagTone.yellow,
          ModuleGApplicationStatus.rejected => ModuleGTagTone.red,
          _ => ModuleGTagTone.gray,
        };

        final latestHistory =
            app.history.isNotEmpty ? app.history.first : null;
        final latestUpdateText = latestHistory != null
            ? '${latestHistory.toStatus.label} · ${ModuleGDates.formatDateTime(latestHistory.createdAt)}'
            : 'Submitted ${ModuleGDates.formatShortDate(app.createdAt)}';

        return ModuleGCard(
          padding: const EdgeInsets.all(13),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => H03ApplicationDetailScreen(applicationId: app.id),
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      '$displayBrand · Brand',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: ModuleGTypography.metadata().copyWith(
                        color: ModuleGColors.textSecondary,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  ModuleGTag(label: app.status.label, tone: statusTone),
                ],
              ),
              const SizedBox(height: 6),
              Text(title, style: ModuleGTypography.cardTitle()),
              const SizedBox(height: 4),
              Text(
                'Quoted ${app.proposedRateFormatted}',
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w900,
                  color: ModuleGColors.ink,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                latestUpdateText,
                style: ModuleGTypography.metadata(),
              ),
              if (app.status == ModuleGApplicationStatus.accepted &&
                  app.projectId == null) ...[
                const SizedBox(height: 6),
                const Text(
                  'Accepted — awaiting brand to initialize Project Workspace.',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: ModuleGColors.success,
                  ),
                ),
              ],
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                alignment: WrapAlignment.end,
                children: [
                  if (app.status.canWithdraw)
                    ModuleGPillButton(
                      label: 'Withdraw',
                      compact: true,
                      style: ModuleGButtonStyle.outline,
                      onPressed: () {
                        Dlg50WithdrawApplicationDialog.show(
                          context,
                          brandName: displayBrand,
                          isShortlisted: app.status ==
                              ModuleGApplicationStatus.shortlisted,
                          onConfirmWithdraw: () async {
                            try {
                              await notifier.withdraw(app.id);
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('Application withdrawn.'),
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
                                        operation: 'module_g.withdraw',
                                      ),
                                    ),
                                  ),
                                );
                              }
                            }
                          },
                        );
                      },
                    ),
                  ModuleGPillButton(
                    label: 'View Brief',
                    compact: true,
                    style: app.projectId != null
                        ? ModuleGButtonStyle.outline
                        : ModuleGButtonStyle.primary,
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => G03AssignmentDetailScreen(
                          assignmentId: app.assignmentId,
                          initialAssignment: app.assignment,
                        ),
                      ),
                    ),
                  ),
                  if (app.projectId != null)
                    ModuleGPillButton(
                      label: 'Open Workspace →',
                      compact: true,
                      style: ModuleGButtonStyle.dark,
                      onPressed: () => Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => G10ProjectWorkspaceScreen(
                            projectId: app.projectId!,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        );
      },
    );
  }
}
