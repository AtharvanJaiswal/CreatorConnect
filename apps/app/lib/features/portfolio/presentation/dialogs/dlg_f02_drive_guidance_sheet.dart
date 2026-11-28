import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

class DlgF02DriveGuidanceSheet extends StatelessWidget {
  final String url;
  final VoidCallback onSaveAnyway;
  final VoidCallback onChangeUrl;

  const DlgF02DriveGuidanceSheet({
    super.key,
    required this.url,
    required this.onSaveAnyway,
    required this.onChangeUrl,
  });

  static Future<void> show(
    BuildContext context, {
    required String url,
    required VoidCallback onSaveAnyway,
    required VoidCallback onChangeUrl,
  }) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => DlgF02DriveGuidanceSheet(
        url: url,
        onSaveAnyway: onSaveAnyway,
        onChangeUrl: onChangeUrl,
      ),
    );
  }

  Future<void> _openLink() async {
    final uri = Uri.tryParse(url.trim());
    if (uri != null) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(32)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          // Drag Handle
          Container(
            width: 38,
            height: 4,
            decoration: BoxDecoration(
              color: AppColors.disabled,
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          const SizedBox(height: 18),

          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: AppColors.warning.withOpacity(0.12),
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.warning.withOpacity(0.3), width: 1.5),
                ),
                child: const Center(
                  child: Icon(Icons.warning_amber_rounded, color: AppColors.warning, size: 24),
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Check folder access',
                      style: AppTypography.headingMedium().copyWith(fontSize: 16, fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'CreatorConnect cannot verify permissions for external cloud storage links. Please ensure sharing is set to "Anyone with the link can view" in Google Drive / Dropbox so collaborators and brands can view your work.',
                      style: TextStyle(fontSize: 11.5, color: AppColors.textSecondary, height: 1.45),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 22),

          // Primary: Open Link
          SizedBox(
            width: double.infinity,
            height: 42,
            child: ElevatedButton.icon(
              onPressed: () {
                Navigator.of(context).pop();
                _openLink();
              },
              icon: const Icon(Icons.open_in_new_rounded, size: 16),
              label: const Text('Open Link to Check', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                elevation: 0,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
              ),
            ),
          ),
          const SizedBox(height: 8),

          // Secondary: Change URL
          SizedBox(
            width: double.infinity,
            height: 40,
            child: OutlinedButton(
              onPressed: () {
                Navigator.of(context).pop();
                onChangeUrl();
              },
              style: OutlinedButton.styleFrom(
                side: const BorderSide(color: AppColors.textPrimary, width: 1.5),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
              ),
              child: const Text('Change URL', style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.w800, fontSize: 12.5)),
            ),
          ),
          const SizedBox(height: 8),

          // Tertiary: Save Anyway
          SizedBox(
            width: double.infinity,
            height: 36,
            child: TextButton(
              onPressed: () {
                Navigator.of(context).pop();
                onSaveAnyway();
              },
              child: const Text('Save Anyway', style: TextStyle(color: AppColors.textMuted, fontWeight: FontWeight.w700, fontSize: 12)),
            ),
          ),
        ],
      ),
    );
  }
}
