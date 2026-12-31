import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../notifications/application/notification_router.dart';
import '../../../notifications/domain/entities/notification_entities.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';

class D04NotificationCenterScreen extends ConsumerStatefulWidget {
  const D04NotificationCenterScreen({super.key});

  @override
  ConsumerState<D04NotificationCenterScreen> createState() =>
      _D04NotificationCenterScreenState();
}

class _D04NotificationCenterScreenState
    extends ConsumerState<D04NotificationCenterScreen> {
  final ScrollController _scrollController = ScrollController();

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_onScroll);
  }

  @override
  void dispose() {
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final pos = _scrollController.position;
    if (pos.pixels >= pos.maxScrollExtent - 240) {
      ref.read(notificationCenterProvider.notifier).loadMoreNotifications();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(notificationCenterProvider);
    final notifier = ref.read(notificationCenterProvider.notifier);
    final visibleItems = state.filteredItems
        .where((it) => it.rawType.toUpperCase() != 'CHAT_MESSAGE')
        .toList();
    final canPop = Navigator.canPop(context);
    final hPad = MediaQuery.sizeOf(context).width <= 340 ? 16.0 : 20.0;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.backgroundPrimary,
        elevation: 0,
        automaticallyImplyLeading: false,
        leading: canPop
            ? IconButton(
                icon: const Icon(
                  Icons.arrow_back_rounded,
                  color: AppColors.textPrimary,
                ),
                onPressed: () => Navigator.pop(context),
              )
            : null,
        title: Text(
          'Notifications',
          style: AppTypography.headingLarge().copyWith(fontSize: 20),
        ),
        actions: [
          if (state.unreadCount > 0)
            TextButton(
              onPressed: () async {
                final ok = await notifier.markAllAsRead();
                if (!ok && context.mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'Could not mark all notifications as read right now.',
                      ),
                      backgroundColor: AppColors.error,
                      behavior: SnackBarBehavior.floating,
                    ),
                  );
                }
              },
              child: const Text(
                'Mark all read',
                style: TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 12,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
          IconButton(
            tooltip: 'Notification settings',
            icon: const Icon(
              Icons.tune_rounded,
              size: 20,
              color: AppColors.textPrimary,
            ),
            onPressed: () =>
                Navigator.pushNamed(context, '/settings/notifications'),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            SizedBox(
              height: 44,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: EdgeInsets.symmetric(horizontal: hPad),
                children: [
                  _TabChip(
                    label: state.unreadCount > 0
                        ? 'All (${state.unreadCount})'
                        : 'All',
                    selected: state.selectedTab == NotificationTab.all,
                    onTap: () => notifier.setTab(NotificationTab.all),
                  ),
                  const SizedBox(width: 8),
                  _TabChip(
                    label: 'Applications',
                    selected: state.selectedTab == NotificationTab.applications,
                    onTap: () => notifier.setTab(NotificationTab.applications),
                  ),
                  const SizedBox(width: 8),
                  _TabChip(
                    label: 'System',
                    selected: state.selectedTab == NotificationTab.system,
                    onTap: () => notifier.setTab(NotificationTab.system),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: state.isLoading && state.items.isEmpty
                  ? ListView.separated(
                      padding: EdgeInsets.fromLTRB(hPad, 8, hPad, 24),
                      itemCount: 4,
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (_, __) => const SkeletonBox(
                        width: double.infinity,
                        height: 84,
                        borderRadius: 20,
                      ),
                    )
                  : state.errorMessage != null && state.items.isEmpty
                  ? _ErrorStateView(
                      message: state.errorMessage!,
                      onRetry: () => notifier.loadNotifications(),
                    )
                  : RefreshIndicator(
                      color: AppColors.textPrimary,
                      backgroundColor: AppColors.primary,
                      onRefresh: () => notifier.loadNotifications(),
                      child: visibleItems.isEmpty
                          ? ListView(
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: EdgeInsets.fromLTRB(hPad, 60, hPad, 24),
                              children: const [
                                Icon(
                                  Icons.notifications_none_rounded,
                                  size: 46,
                                  color: AppColors.textMuted,
                                ),
                                SizedBox(height: 12),
                                Text(
                                  'All caught up!',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                                SizedBox(height: 4),
                                Text(
                                  'Updates on applications, messages, and verification appear here.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 12.5,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ],
                            )
                          : ListView.builder(
                              controller: _scrollController,
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: EdgeInsets.fromLTRB(hPad, 6, hPad, 28),
                              itemCount:
                                  visibleItems.length +
                                  (state.hasMore ? 1 : 0),
                              itemBuilder: (context, index) {
                                if (index == visibleItems.length) {
                                  return Padding(
                                    padding: const EdgeInsets.only(top: 6),
                                    child: Center(
                                      child: state.isLoadingMore
                                          ? const CircularProgressIndicator(
                                              color: AppColors.primary,
                                            )
                                          : OutlinedButton(
                                              onPressed: () =>
                                                  notifier.loadMoreNotifications(),
                                              style: OutlinedButton.styleFrom(
                                                foregroundColor:
                                                    AppColors.textPrimary,
                                                minimumSize: const Size(0, 44),
                                                shape: RoundedRectangleBorder(
                                                  borderRadius:
                                                      BorderRadius.circular(999),
                                                ),
                                              ),
                                              child: const Text(
                                                'Load older notifications',
                                                style: TextStyle(
                                                  fontWeight: FontWeight.w800,
                                                ),
                                              ),
                                            ),
                                    ),
                                  );
                                }
                                final item = visibleItems[index];
                                return _NotificationCard(
                                  item: item,
                                  onTap: () =>
                                      _handleNotificationTap(notifier, item),
                                );
                              },
                            ),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _handleNotificationTap(
    NotificationCenterNotifier notifier,
    NotificationItemModel item,
  ) async {
    await notifier.markSingleAsRead(item.id);
    if (!mounted) return;

    final payload = NotificationPushPayload(
      id: item.id,
      type: item.rawType,
      title: item.title,
      body: item.body,
      entityType: item.entityType,
      entityId: item.entityId,
      deepLink: item.effectiveDeepLink,
      groupKey: item.groupKey,
      actorCount: item.actorCount,
      latestActorId: item.latestActorId,
      data: item.data ?? const <String, dynamic>{},
    );

    final resolved = NotificationRouter.resolveTarget(payload);
    if (resolved.routeName == '/notifications' &&
        (item.effectiveDeepLink ?? '').isEmpty &&
        (item.data ?? const {}).isEmpty &&
        (item.entityId ?? '').isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No detail destination attached to this update.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    NotificationRouter.navigate(Navigator.of(context), payload, ref: ref);
  }
}

class _TabChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _TabChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: AnimatedContainer(
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        decoration: BoxDecoration(
          color: selected ? AppColors.textPrimary : AppColors.surface,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected ? AppColors.textPrimary : AppColors.border,
            width: 1.5,
          ),
        ),
        child: Center(
          child: Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w800,
              color: selected ? Colors.white : AppColors.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}

class _NotificationCard extends StatelessWidget {
  final NotificationItemModel item;
  final VoidCallback onTap;

  const _NotificationCard({required this.item, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final cfg = resolveNotificationTypeConfig(item.rawType);
    final timeLabel = item.createdAt != null
        ? NotificationItemModel.formatRelativeTime(item.createdAt!)
        : item.timeAgo;

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            gradient: item.isUnread
                ? const LinearGradient(
                    colors: [Color(0xFFFFFDF6), AppColors.surface],
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                  )
                : null,
            color: item.isUnread
                ? null
                : AppColors.surface.withValues(alpha: 0.78),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: item.isUnread
                  ? const Color(0xFFE8CE74)
                  : AppColors.border,
              width: 1.5,
            ),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: cfg.badgeBgColor,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: cfg.accentColor, width: 1.2),
                ),
                child: Icon(cfg.icon, size: 18, color: cfg.accentColor),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            item.title,
                            style: TextStyle(
                              fontWeight: item.isUnread
                                  ? FontWeight.w900
                                  : FontWeight.w700,
                              fontSize: 13,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                        if (item.actorCount > 1) ...[
                          const SizedBox(width: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.tintWarm,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: AppColors.border),
                            ),
                            child: Text(
                              '${item.actorCount} people',
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (item.body.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        item.body,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                          height: 1.35,
                        ),
                      ),
                    ],
                    const SizedBox(height: 5),
                    Text(
                      timeLabel,
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
              if (item.isUnread) ...[
                const SizedBox(width: 8),
                Container(
                  width: 8,
                  height: 8,
                  margin: const EdgeInsets.only(top: 5),
                  decoration: BoxDecoration(
                    color: AppColors.primary,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.textPrimary, width: 1.2),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _ErrorStateView extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const _ErrorStateView({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(
              Icons.wifi_off_rounded,
              size: 42,
              color: AppColors.textMuted,
            ),
            const SizedBox(height: 12),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w700,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 14),
            OutlinedButton(
              onPressed: onRetry,
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.textPrimary,
                side: const BorderSide(color: AppColors.textPrimary, width: 1.4),
                minimumSize: const Size(0, 44),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              child: const Text(
                'Retry',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
