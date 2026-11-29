import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// DLG-95: Safety & Content Report Dialog (Truthful Gap State)
class Dlg95SafetyReportDialog extends StatelessWidget {
  final String postId;

  const Dlg95SafetyReportDialog({super.key, required this.postId});

  static Future<void> show(BuildContext context, {required String postId}) {
    return showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Dlg95SafetyReportDialog(postId: postId),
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
          const Row(
            children: [
              Text('🚨 ', style: TextStyle(fontSize: 16)),
              Text('Report Content', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
            ],
          ),
          const SizedBox(height: 10),
          // Truthful Gap Notice Box
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFFFFF9E6),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
            ),
            padding: const EdgeInsets.all(12),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Community Post Report Endpoint Pending',
                  style: TextStyle(fontWeight: FontWeight.w900, fontSize: 11.5, color: Color(0xFF6B4E00)),
                ),
                SizedBox(height: 4),
                Text(
                  'The current backend contract does not accept reports with target_type: "community_post". In accordance with repository safety standards, mock submissions are disabled.',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF6B4E00), height: 1.4),
                ),
                SizedBox(height: 8),
                Text(
                  'To flag urgent spam, harassment, or violations, please reach out directly to trust@creatorconnect.in with the post ID:',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF6B4E00), height: 1.4),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: AppColors.backgroundPrimary,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: AppColors.border),
            ),
            child: SelectableText(
              'Post ID: $postId',
              style: const TextStyle(fontFamily: 'monospace', fontSize: 10.5, color: AppColors.textPrimary),
            ),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: () => Navigator.pop(context),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.textPrimary,
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                padding: const EdgeInsets.symmetric(vertical: 12),
              ),
              child: const Text('Close', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
            ),
          ),
        ],
      ),
    );
  }
}
