import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../controllers/creator_collab_controllers.dart';
import 'collab_detail_screen.dart';

class MyCollabInterestsScreen extends ConsumerStatefulWidget {
  const MyCollabInterestsScreen({super.key});

  @override
  ConsumerState<MyCollabInterestsScreen> createState() =>
      _MyCollabInterestsScreenState();
}

class _MyCollabInterestsScreenState
    extends ConsumerState<MyCollabInterestsScreen> {
  final Set<String> _busyIds = {};

  Future<void> _confirmWithdraw(CollabInterestEntity item) async {
    if (_busyIds.contains(item.id)) return;
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: ModuleGColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Withdraw Interest?',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        content: Text(
          'Your response for "${item.roleTitle}" will be marked withdrawn and cannot be resubmitted unless reopened.',
          style: const TextStyle(
            fontSize: 13,
            color: ModuleGColors.textSecondary,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.error,
              foregroundColor: Colors.white,
            ),
            child: const Text('Withdraw'),
          ),
        ],
      ),
    );
    if (confirm != true || !mounted) return;

    setState(() => _busyIds.add(item.id));
    try {
      await ref
          .read(myCollabInterestsProvider.notifier)
          .withdrawInterest(item.id);
      if (!mounted) return;
      ref.invalidate(collabDetailProvider(item.requestId));
      await ref.read(myCollabInterestsProvider.notifier).load();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Collaboration interest withdrawn.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString()), backgroundColor: AppColors.error),
      );
    } finally {
      if (mounted) setState(() => _busyIds.remove(item.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(myCollabInterestsProvider);
    final notifier = ref.read(myCollabInterestsProvider.notifier);

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'My',
              italicAccent: 'Interests',
              subtitle: 'Non-paid creator collaboration pitches',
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
                  for (final entry in const <(CollabInterestStatus?, String)>[
                    (null, 'All'),
                    (CollabInterestStatus.submitted, 'Submitted'),
                    (CollabInterestStatus.shortlisted, 'Shortlisted'),
                    (CollabInterestStatus.selected, 'Selected'),
                    (CollabInterestStatus.declined, 'Declined'),
                    (CollabInterestStatus.withdrawn, 'Withdrawn'),
                  ]) ...[
                    ModuleGChip(
                      label: entry.$2,
                      selected: state.statusFilter == entry.$1,
                      onTap: () => notifier.setStatusFilter(entry.$1),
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
                child: state.isLoading && state.items.isEmpty
                    ? const Padding(
                        padding: EdgeInsets.all(16),
                        child: ModuleGLoadingSkeleton(count: 3),
                      )
                    : state.errorMessage != null && state.items.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          ModuleGErrorState(
                            message: state.errorMessage!,
                            onRetry: () => notifier.load(),
                          ),
                        ],
                      )
                    : state.items.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(16),
                        children: const [
                          ModuleGEmptyState(
                            icon: Icons.handshake_outlined,
                            title: 'No collaboration interests yet',
                            subtitle:
                                'Open a Creator Collaboration post in Collab Hub to pitch a role and collaborate.',
                          ),
                        ],
                      )
                    : NotificationListener<ScrollNotification>(
                        onNotification: (notification) {
                          if (notification is ScrollUpdateNotification ||
                              notification is OverscrollNotification) {
                            final metrics = notification.metrics;
                            if (metrics.maxScrollExtent > 0 &&
                                metrics.pixels >=
                                    metrics.maxScrollExtent * 0.80) {
                              notifier.loadMore();
                            }
                          }
                          return false;
                        },
                        child: ListView.builder(
                        padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
                        itemCount:
                            state.items.length + (state.hasMore ? 1 : 0),
                        itemBuilder: (context, index) {
                          if (index >= state.items.length) {
                            return Padding(
                              padding: const EdgeInsets.only(top: 6),
                              child: Center(
                                child: ModuleGPillButton(
                                  label: state.isLoadingMore
                                      ? 'Loading...'
                                      : 'Load More',
                                  style: ModuleGButtonStyle.outline,
                                  compact: true,
                                  onPressed: state.isLoadingMore
                                      ? null
                                      : () => notifier.loadMore(),
                                ),
                              ),
                            );
                          }
                          final item = state.items[index];
                          final summary = item.requestSummary;
                          final isBusy = _busyIds.contains(item.id);
                          return ModuleGCard(
                            padding: const EdgeInsets.all(14),
                            onTap: () => Navigator.push(
                              context,
                              MaterialPageRoute<void>(
                                builder: (_) => CollabDetailScreen(
                                  requestId: item.requestId,
                                ),
                              ),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(
                                      child: Text(
                                        'Role: ${item.roleTitle}',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w800,
                                          color: ModuleGColors.textSecondary,
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    ModuleGTag(
                                      label: item.status.label,
                                      tone: switch (item.status) {
                                        CollabInterestStatus.selected =>
                                          ModuleGTagTone.mint,
                                        CollabInterestStatus.shortlisted =>
                                          ModuleGTagTone.yellow,
                                        CollabInterestStatus.declined =>
                                          ModuleGTagTone.red,
                                        _ => ModuleGTagTone.gray,
                                      },
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  summary?.title ?? 'Creative Collaboration',
                                  style: ModuleGTypography.cardTitle(),
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  'Submitted ${ModuleGDates.formatShortDate(item.createdAt)}'
                                  '${summary != null ? ' · ${summary.workMode.label}' : ''}',
                                  style: ModuleGTypography.metadata(),
                                ),
                                if ((item.authorDecisionNote ?? '')
                                    .isNotEmpty) ...[
                                  const SizedBox(height: 8),
                                  Container(
                                    width: double.infinity,
                                    padding: const EdgeInsets.all(10),
                                    decoration: BoxDecoration(
                                      color: ModuleGColors.bgPrimary,
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(
                                        color: ModuleGColors.border,
                                      ),
                                    ),
                                    child: Text(
                                      'Author note: ${item.authorDecisionNote}',
                                      style: const TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: ModuleGColors.ink,
                                      ),
                                    ),
                                  ),
                                ],
                                const SizedBox(height: 12),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    ModuleGPillButton(
                                      label: 'Open Request',
                                      style: ModuleGButtonStyle.outline,
                                      compact: true,
                                      onPressed: () => Navigator.push(
                                        context,
                                        MaterialPageRoute<void>(
                                          builder: (_) => CollabDetailScreen(
                                            requestId: item.requestId,
                                          ),
                                        ),
                                      ),
                                    ),
                                    if (item.conversationId != null &&
                                        item.conversationId!.isNotEmpty)
                                      ModuleGPillButton(
                                        label: 'Open Chat',
                                        style: ModuleGButtonStyle.primary,
                                        compact: true,
                                        onPressed: () => Navigator.pushNamed(
                                          context,
                                          '/chat',
                                          arguments: item.conversationId,
                                        ),
                                      ),
                                    if (item.status.canWithdraw)
                                      ModuleGPillButton(
                                        label: 'Withdraw',
                                        style: ModuleGButtonStyle.danger,
                                        compact: true,
                                        isLoading: isBusy,
                                        onPressed: isBusy
                                            ? null
                                            : () => _confirmWithdraw(item),
                                      ),
                                  ],
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
