import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// DLG-71: Hub Follow Limit Reached (5/5) Action Sheet
class Dlg71HubLimitDialog extends StatelessWidget {
  final List<String> followedHubs;
  final ValueChanged<String> onUnfollow;

  const Dlg71HubLimitDialog({
    super.key,
    required this.followedHubs,
    required this.onUnfollow,
  });

  static Future<void> show(
    BuildContext context, {
    required List<String> followedHubs,
    required ValueChanged<String> onUnfollow,
  }) {
    return showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Dlg71HubLimitDialog(
        followedHubs: followedHubs,
        onUnfollow: onUnfollow,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            'Hub Follow Limit (5/5)',
            style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
          ),
          const SizedBox(height: 4),
          const Text(
            'You are following 5 city hubs (maximum allowed per SOW §3). Unfollow one to join another regional hub.',
            style: TextStyle(color: AppColors.textSecondary, fontSize: 11.5, height: 1.4),
          ),
          const SizedBox(height: 14),
          for (final hub in followedHubs) ...[
            Container(
              margin: const EdgeInsets.only(bottom: 8),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: AppColors.backgroundPrimary,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.border, width: 1),
              ),
              child: Row(
                children: [
                  const Text('🇮🇳 ', style: TextStyle(fontSize: 16)),
                  Expanded(
                    child: Text(
                      '$hub Hub',
                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                    ),
                  ),
                  OutlinedButton(
                    onPressed: () {
                      onUnfollow(hub);
                      Navigator.pop(context);
                    },
                    style: OutlinedButton.styleFrom(
                      side: const BorderSide(color: AppColors.border, width: 1.2),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    ),
                    child: const Text('Unfollow', style: TextStyle(fontSize: 11, color: AppColors.textPrimary)),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
