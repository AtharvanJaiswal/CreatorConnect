import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// DLG-70: Content Hidden Notice Dialog
/// Informs post authors when content has been hidden by moderation under SOW §23,
/// showing the policy reason and providing an appeal action.
class Dlg70ContentHiddenDialog extends StatelessWidget {
  final String postTitle;
  final String reason;
  final VoidCallback onAppeal;

  const Dlg70ContentHiddenDialog({
    super.key,
    required this.postTitle,
    this.reason = 'Flagged under SOW §23 for review of community standards.',
    required this.onAppeal,
  });

  static Future<void> show(
    BuildContext context, {
    required String postTitle,
    String? reason,
    required VoidCallback onAppeal,
  }) {
    return showDialog(
      context: context,
      builder: (ctx) => Dlg70ContentHiddenDialog(
        postTitle: postTitle,
        reason:
            reason ??
            'Flagged under SOW §23 for review of community standards.',
        onAppeal: onAppeal,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      backgroundColor: AppColors.surface,
      title: const Row(
        children: [
          Icon(
            Icons.visibility_off_rounded,
            color: AppColors.warning,
            size: 22,
          ),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'Post Hidden by Moderator',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 15),
            ),
          ),
        ],
      ),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Your post "$postTitle" is currently not visible in the city community feed.',
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textPrimary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFFFFF9E6),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFFFFE082)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Reason given:',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 10.5,
                    color: Color(0xFF7A5900),
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  reason,
                  style: const TextStyle(
                    fontSize: 11,
                    color: Color(0xFF7A5900),
                    height: 1.35,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 10),
          const Text(
            'If you believe this action was made in error, you may file an appeal with the trust and safety team.',
            style: TextStyle(
              fontSize: 11,
              color: AppColors.textMuted,
              height: 1.35,
            ),
          ),
        ],
      ),
      actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      actions: [
        OutlinedButton(
          onPressed: () => Navigator.pop(context),
          style: OutlinedButton.styleFrom(
            side: const BorderSide(color: AppColors.border),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          child: const Text(
            'Close',
            style: TextStyle(
              color: AppColors.textSecondary,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        ElevatedButton(
          onPressed: () {
            Navigator.pop(context);
            onAppeal();
          },
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: AppColors.textPrimary,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          child: const Text(
            'Submit Appeal',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
        ),
      ],
    );
  }
}
