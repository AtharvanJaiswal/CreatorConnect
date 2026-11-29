import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

class DlgF06LinkLaunchFailureDialog extends StatelessWidget {
  final String url;

  const DlgF06LinkLaunchFailureDialog({super.key, required this.url});

  static Future<void> show(BuildContext context, {required String url}) {
    return showDialog(
      context: context,
      builder: (_) => DlgF06LinkLaunchFailureDialog(url: url),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: AppColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 22, 22, 18),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: AppColors.error.withOpacity(0.12),
                shape: BoxShape.circle,
                border: Border.all(color: AppColors.error.withOpacity(0.25), width: 1.5),
              ),
              child: const Center(
                child: Icon(Icons.link_off_rounded, color: AppColors.error, size: 24),
              ),
            ),
            const SizedBox(height: 12),

            Text(
              'Could not open link',
              style: AppTypography.headingMedium().copyWith(fontSize: 17, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),

            const Text(
              'The system browser was unable to launch this external link. You can copy the URL to your clipboard and open it directly.',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12, color: AppColors.textSecondary, height: 1.45),
            ),
            const SizedBox(height: 18),

            SizedBox(
              width: double.infinity,
              height: 40,
              child: ElevatedButton.icon(
                onPressed: () {
                  Clipboard.setData(ClipboardData(text: url));
                  Navigator.of(context).pop();
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Link copied to clipboard')),
                  );
                },
                icon: const Icon(Icons.copy_rounded, size: 16),
                label: const Text('Copy Link', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                  elevation: 0,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                ),
              ),
            ),
            const SizedBox(height: 8),

            SizedBox(
              width: double.infinity,
              height: 36,
              child: TextButton(
                onPressed: () => Navigator.of(context).pop(),
                child: const Text('Dismiss', style: TextStyle(color: AppColors.textSecondary, fontWeight: FontWeight.w700, fontSize: 12.5)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
