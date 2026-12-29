import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../data/datasources/creator_collab_remote_datasource.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../controllers/creator_collab_controllers.dart';
import '../widgets/creator_collab_card.dart';
import 'collab_detail_screen.dart';
import 'collab_incoming_interests_screen.dart';
import 'create_collab_request_screen.dart';

class MyCollabPostsScreen extends ConsumerStatefulWidget {
  const MyCollabPostsScreen({super.key});

  @override
  ConsumerState<MyCollabPostsScreen> createState() =>
      _MyCollabPostsScreenState();
}

class _MyCollabPostsScreenState extends ConsumerState<MyCollabPostsScreen> {
  final Set<String> _busyIds = {};
  String? _conflictBanner;

  Future<void> _runStatusMutation({
    required CollabRequestEntity request,
    required Future<CollabRequestEntity> Function() action,
    required String successText,
  }) async {
    if (_busyIds.contains(request.id)) return;
    setState(() {
      _busyIds.add(request.id);
      _conflictBanner = null;
    });

    try {
      final updated = await action();
      if (!mounted) return;
      ref.read(myCollabRequestsProvider.notifier).replaceItem(updated);
      ref.read(collabDiscoveryProvider.notifier).upsertLocalRequest(updated);
      ref.invalidate(collabDetailProvider(updated.id));
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(successText),
          backgroundColor: AppColors.success,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      final isConflict =
          (e is CollabApiException && e.isVersionConflict) ||
          e.toString().toLowerCase().contains('another device') ||
          e.toString().toLowerCase().contains('conflict') ||
          e.toString().toLowerCase().contains('version');
      if (isConflict) {
        setState(
          () => _conflictBanner =
              'Your post changed on another device. Refreshed latest server state.',
        );
        ref.read(myCollabRequestsProvider.notifier).load();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString()),
            backgroundColor: AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _busyIds.remove(request.id));
    }
  }

  Future<void> _confirmCancel(CollabRequestEntity req) async {
    final reasonCtrl = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: ModuleGColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Cancel Collaboration Post?',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Pending responders will be notified and no further interests will be accepted.',
              style: TextStyle(
                fontSize: 13,
                color: ModuleGColors.textSecondary,
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: reasonCtrl,
              maxLength: 500,
              decoration: const InputDecoration(labelText: 'Optional reason'),
            ),
          ],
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
            child: const Text('Cancel Post'),
          ),
        ],
      ),
    );
    final reason = reasonCtrl.text.trim();
    reasonCtrl.dispose();
    if (confirm != true || !mounted) return;
    final repo = ref.read(creatorCollabRepositoryProvider);
    await _runStatusMutation(
      request: req,
      action: () => repo.cancelRequest(
        req.id,
        version: req.version,
        reason: reason.isEmpty ? null : reason,
      ),
      successText: 'Collaboration cancelled.',
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(myCollabRequestsProvider);
    final notifier = ref.read(myCollabRequestsProvider.notifier);
    final repo = ref.read(creatorCollabRepositoryProvider);

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'My Collab',
              italicAccent: 'Posts',
              subtitle: 'Drafts, active requests & versions',
              actions: [
                ModuleGPillButton(
                  label: '+ New',
                  style: ModuleGButtonStyle.primary,
                  compact: true,
                  onPressed: () async {
                    await Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => const CreateCollabRequestScreen(),
                      ),
                    );
                    if (mounted) notifier.load();
                  },
                ),
              ],
            ),
            SizedBox(
              height: 42,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  for (final entry in const <(CollabRequestStatus?, String)>[
                    (null, 'All'),
                    (CollabRequestStatus.published, 'Open'),
                    (CollabRequestStatus.draft, 'Drafts'),
                    (CollabRequestStatus.paused, 'Paused'),
                    (CollabRequestStatus.filled, 'Filled'),
                    (CollabRequestStatus.closed, 'Closed'),
                    (CollabRequestStatus.cancelled, 'Cancelled'),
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
            if (_conflictBanner != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                child: Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: ModuleGColors.warningBg,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: ModuleGColors.warningBorder),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.sync_problem_rounded,
                        size: 18,
                        color: ModuleGColors.warning,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _conflictBanner!,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: ModuleGColors.warning,
                          ),
                        ),
                      ),
                    ],
                  ),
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
                        children: [
                          ModuleGEmptyState(
                            icon: Icons.groups_outlined,
                            title: 'No collaboration posts yet',
                            subtitle:
                                'Share a creative idea and find collaborators for shoots, videos, or podcasts.',
                            actionLabel: 'Post Collaboration',
                            onAction: () => Navigator.push(
                              context,
                              MaterialPageRoute<void>(
                                builder: (_) =>
                                    const CreateCollabRequestScreen(),
                              ),
                            ),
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
                          final req = state.items[index];
                          final status = req.effectiveStatus;
                          final isBusy = _busyIds.contains(req.id);

                          return Column(
                            children: [
                              CreatorCollabCard(
                                request: req,
                                currentUserId: req.authorUserId,
                                canExpressInterest: false,
                                compact: true,
                                onTapCard: () async {
                                  await Navigator.push(
                                    context,
                                    MaterialPageRoute<void>(
                                      builder: (_) => CollabDetailScreen(
                                        requestId: req.id,
                                        initialRequest: req,
                                      ),
                                    ),
                                  );
                                  if (mounted) notifier.load();
                                },
                                onTapAction: () => Navigator.push(
                                  context,
                                  MaterialPageRoute<void>(
                                    builder: (_) =>
                                        CollabIncomingInterestsScreen(
                                          requestId: req.id,
                                          initialRequest: req,
                                        ),
                                  ),
                                ),
                              ),
                              Padding(
                                padding: const EdgeInsets.only(bottom: 14),
                                child: Row(
                                  children: [
                                    ModuleGTag(
                                      label: 'v${req.version}',
                                      tone: ModuleGTagTone.gray,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: SingleChildScrollView(
                                        scrollDirection: Axis.horizontal,
                                        child: Row(
                                          children: [
                                            if (status.canEdit) ...[
                                              OutlinedButton(
                                                onPressed: isBusy
                                                    ? null
                                                    : () async {
                                                        await Navigator.push(
                                                          context,
                                                          MaterialPageRoute<
                                                            void
                                                          >(
                                                            builder: (_) =>
                                                                CreateCollabRequestScreen(
                                                                  initialRequest:
                                                                      req,
                                                                ),
                                                          ),
                                                        );
                                                        if (mounted) {
                                                          notifier.load();
                                                        }
                                                      },
                                                child: const Text('Edit'),
                                              ),
                                              const SizedBox(width: 6),
                                            ],
                                            if (status.canPublish) ...[
                                              ElevatedButton(
                                                onPressed: isBusy
                                                    ? null
                                                    : () => _runStatusMutation(
                                                        request: req,
                                                        action: () =>
                                                            repo.publishRequest(
                                                              req.id,
                                                              req.version,
                                                              idempotencyKey:
                                                                  ApiClient.generateIdempotencyKey(),
                                                            ),
                                                        successText:
                                                            'Published "${req.title}".',
                                                      ),
                                                style: ElevatedButton.styleFrom(
                                                  backgroundColor:
                                                      AppColors.primary,
                                                  foregroundColor:
                                                      AppColors.textPrimary,
                                                  elevation: 0,
                                                ),
                                                child: const Text('Publish'),
                                              ),
                                              const SizedBox(width: 6),
                                            ],
                                            if (status.canPause) ...[
                                              OutlinedButton(
                                                onPressed: isBusy
                                                    ? null
                                                    : () => _runStatusMutation(
                                                        request: req,
                                                        action: () =>
                                                            repo.pauseRequest(
                                                              req.id,
                                                              req.version,
                                                            ),
                                                        successText:
                                                            'Paused "${req.title}".',
                                                      ),
                                                child: const Text('Pause'),
                                              ),
                                              const SizedBox(width: 6),
                                            ],
                                            if (status.canClose) ...[
                                              OutlinedButton(
                                                onPressed: isBusy
                                                    ? null
                                                    : () => _runStatusMutation(
                                                        request: req,
                                                        action: () =>
                                                            repo.closeRequest(
                                                              req.id,
                                                              req.version,
                                                            ),
                                                        successText:
                                                            'Closed "${req.title}".',
                                                      ),
                                                child: const Text('Close'),
                                              ),
                                              const SizedBox(width: 6),
                                            ],
                                            if (status.canCancel)
                                              TextButton(
                                                onPressed: isBusy
                                                    ? null
                                                    : () => _confirmCancel(req),
                                                style: TextButton.styleFrom(
                                                  foregroundColor:
                                                      AppColors.error,
                                                ),
                                                child: const Text('Cancel'),
                                              ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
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
