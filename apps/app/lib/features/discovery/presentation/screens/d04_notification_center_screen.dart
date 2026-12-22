import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../applications_invites/presentation/controllers/applications_invites_controllers.dart';
import '../../../applications_invites/presentation/screens/h06_invite_detail_screen.dart';
import '../../../creator_collaboration/presentation/screens/collab_detail_screen.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../module_g/presentation/screens/g15_dispute_status_screen.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';
import 'request_details_screen.dart';

class D04NotificationCenterScreen extends ConsumerWidget {
  const D04NotificationCenterScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(notificationCenterProvider);
    final notifier = ref.read(notificationCenterProvider.notifier);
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
        ],
      ),
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            // Category Chips Row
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

            // Notification Feed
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
                      child: state.filteredItems.isEmpty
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
                              physics: const AlwaysScrollableScrollPhysics(),
                              padding: EdgeInsets.fromLTRB(hPad, 6, hPad, 28),
                              itemCount:
                                  state.filteredItems.length +
                                  (state.hasMore ? 1 : 0),
                              itemBuilder: (context, index) {
                                if (index == state.filteredItems.length) {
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
                                final item = state.filteredItems[index];
                                return _NotificationCard(
                                  item: item,
                                  onTap: () => _handleNotificationTap(
                                    context,
                                    ref,
                                    notifier,
                                    item,
                                  ),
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
    BuildContext context,
    WidgetRef ref,
    NotificationCenterNotifier notifier,
    NotificationItemModel item,
  ) async {
    await notifier.markSingleAsRead(item.id);
    if (!context.mounted) return;

    ref.invalidate(moduleGMyApplicationsProvider);
    ref.invalidate(brandMyBriefsProvider);
    ref.invalidate(myProjectsProvider);
    ref.read(invitationsProvider.notifier).loadAll();

    final url = (item.actionUrl ?? '').trim();
    final data = item.data ?? const <String, dynamic>{};

    final collabRequestId = data['requestId']?.toString().trim() ?? '';
    final kind = data['kind']?.toString().trim() ?? '';
    if (collabRequestId.isNotEmpty &&
        kind.startsWith('creator_collaboration')) {
      Navigator.push(
        context,
        MaterialPageRoute<void>(
          builder: (_) => CollabDetailScreen(requestId: collabRequestId),
        ),
      );
      return;
    }

    final disputeId = data['disputeId']?.toString().trim() ?? '';
    if (disputeId.isNotEmpty || url.startsWith('/disputes/')) {
      final id = disputeId.isNotEmpty ? disputeId : url.split('/').last.trim();
      if (id.isNotEmpty) {
        Navigator.push(
          context,
          MaterialPageRoute<void>(
            builder: (_) => G15DisputeStatusScreen(disputeId: id),
          ),
        );
        return;
      }
    }

    final projectId = data['projectId']?.toString().trim() ?? '';
    if (projectId.isNotEmpty || url.startsWith('/projects/')) {
      final id = projectId.isNotEmpty ? projectId : url.split('/').last.trim();
      if (id.isNotEmpty) {
        ref.invalidate(projectDetailProvider(id));
        Navigator.pushNamed(context, '/projects/workspace', arguments: id);
        return;
      }
    }

    if (url.startsWith('/invitations/')) {
      final id = url.split('/').last.trim();
      if (id.isNotEmpty) {
        Navigator.push(
          context,
          MaterialPageRoute<void>(
            builder: (_) => H06InviteDetailScreen(inviteId: id),
          ),
        );
        return;
      }
    }

    if (url.startsWith('/requests/')) {
      final id = url.split('/').last;
      if (id.isNotEmpty) {
        Navigator.push(
          context,
          MaterialPageRoute(
            builder: (_) => RequestDetailsScreen(requestId: id),
          ),
        );
        return;
      }
    }

    if (url.startsWith('/profile/')) {
      final targetId = url.split('/').last;
      if (targetId.isNotEmpty) {
        Navigator.pushNamed(context, '/profile/detail', arguments: targetId);
        return;
      }
    }

    final briefId =
        (data['assignmentId'] ?? data['briefId'])?.toString().trim() ?? '';
    if (briefId.isNotEmpty || url.startsWith('/assignments/')) {
      final targetBrief =
          briefId.isNotEmpty ? briefId : url.split('/').last.trim();
      if (targetBrief.isNotEmpty) {
        Navigator.pushNamed(
          context,
          '/campaigns/brief-detail',
          arguments: targetBrief,
        );
        return;
      }
    }

    final convId = data['conversationId']?.toString().trim() ?? '';
    if (convId.isNotEmpty) {
      Navigator.pushNamed(context, '/chat', arguments: convId);
      return;
    }

    if (url.startsWith('/conversations') || item.type == 'CONNECTION') {
      Navigator.pushNamed(context, '/conversations');
      return;
    }

    final profileId =
        (data['profileId'] ?? data['senderId'] ?? data['userId'])
            ?.toString()
            .trim() ??
        '';
    if (profileId.isNotEmpty) {
      Navigator.pushNamed(context, '/profile/detail', arguments: profileId);
      return;
    }

    if (url.isEmpty && data.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No detail destination attached to this update.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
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
    Color badgeBg;
    Color badgeBorder;
    Color badgeFg;
    IconData iconData;
    switch (item.type) {
      case 'APPLICATION':
        badgeBg = AppColors.textPrimary;
        badgeBorder = AppColors.textPrimary;
        badgeFg = AppColors.primary;
        iconData = Icons.work_outline_rounded;
        break;
      case 'CONNECTION':
        badgeBg = AppColors.successBg;
        badgeBorder = AppColors.success;
        badgeFg = AppColors.success;
        iconData = Icons.person_add_alt_1_rounded;
        break;
      case 'REVIEW':
        badgeBg = AppColors.warningBg;
        badgeBorder = AppColors.warning;
        badgeFg = AppColors.warning;
        iconData = Icons.star_rounded;
        break;
      default:
        badgeBg = AppColors.tintWarm;
        badgeBorder = AppColors.border;
        badgeFg = AppColors.textPrimary;
        iconData = Icons.notifications_outlined;
        break;
    }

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
                  color: badgeBg,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: badgeBorder, width: 1.2),
                ),
                child: Icon(iconData, size: 18, color: badgeFg),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.title,
                      style: TextStyle(
                        fontWeight:
                            item.isUnread ? FontWeight.w900 : FontWeight.w700,
                        fontSize: 13,
                        color: AppColors.textPrimary,
                      ),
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
                      item.timeAgo,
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
