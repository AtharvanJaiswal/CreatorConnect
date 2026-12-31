import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';

/// Shared Notification Bell Badge widget reading live `unreadCount`, hiding
/// badge when `0` and formatting counts `> 99` as `99+`.
class NotificationBellBadge extends ConsumerWidget {
  final VoidCallback onTap;
  final int? overrideCount;
  final double size;

  const NotificationBellBadge({
    super.key,
    required this.onTap,
    this.overrideCount,
    this.size = 42,
  });

  static String formatBadgeCount(int count) {
    if (count <= 0) return '';
    return count > 99 ? '99+' : '$count';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unread =
        overrideCount ?? ref.watch(notificationCenterProvider).unreadCount;
    final label = formatBadgeCount(unread);

    return Semantics(
      button: true,
      label: unread > 0
          ? 'Notifications, $unread unread'
          : 'Notifications',
      child: Tooltip(
        message: 'Notifications',
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            onTap: onTap,
            borderRadius: BorderRadius.circular(999),
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Container(
                  width: size,
                  height: size,
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.border, width: 1.5),
                  ),
                  child: const Icon(
                    Icons.notifications_none_rounded,
                    size: 20,
                    color: AppColors.textPrimary,
                  ),
                ),
                if (unread > 0)
                  Positioned(
                    top: -3,
                    right: -4,
                    child: Container(
                      constraints: const BoxConstraints(
                        minWidth: 18,
                        minHeight: 18,
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 5,
                        vertical: 1.5,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.error,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: AppColors.surface,
                          width: 1.5,
                        ),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        label,
                        style: const TextStyle(
                          fontSize: 9.5,
                          fontWeight: FontWeight.w900,
                          color: Colors.white,
                          height: 1.0,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
