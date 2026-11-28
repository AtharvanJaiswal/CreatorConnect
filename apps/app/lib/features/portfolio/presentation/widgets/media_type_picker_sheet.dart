import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// Modal bottom sheet for choosing how to add a portfolio item:
/// 1. Link Public Cloud Folder (Drive, Dropbox, OneDrive) -> F03
/// 2. Upload Media Directly (Reel, Photo, Audio, Doc) -> F04
/// 3. Portfolio Banner Setup -> F09
class MediaTypePickerSheet extends StatelessWidget {
  final VoidCallback onSelectCloudLink;
  final VoidCallback onSelectDirectUpload;
  final VoidCallback onSelectBanner;

  const MediaTypePickerSheet({
    super.key,
    required this.onSelectCloudLink,
    required this.onSelectDirectUpload,
    required this.onSelectBanner,
  });

  static Future<void> show(
    BuildContext context, {
    required VoidCallback onSelectCloudLink,
    required VoidCallback onSelectDirectUpload,
    required VoidCallback onSelectBanner,
  }) {
    return showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => MediaTypePickerSheet(
        onSelectCloudLink: onSelectCloudLink,
        onSelectDirectUpload: onSelectDirectUpload,
        onSelectBanner: onSelectBanner,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.backgroundPrimary,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        border: Border(
          top: BorderSide(color: AppColors.textPrimary, width: 2),
          left: BorderSide(color: AppColors.textPrimary, width: 2),
          right: BorderSide(color: AppColors.textPrimary, width: 2),
        ),
      ),
      padding: EdgeInsets.fromLTRB(
        20,
        12,
        20,
        MediaQuery.of(context).padding.bottom + 20,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Drag handle
          Center(
            child: Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.textMuted.withValues(alpha: 0.5),
                borderRadius: BorderRadius.circular(999),
              ),
            ),
          ),
          const SizedBox(height: 16),

          const Text(
            'Add to Showcase',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Choose how you want to showcase your work to prospective clients and brands.',
            style: TextStyle(
              fontSize: 12,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),

          // Option 1: Cloud Folder Link
          _buildOptionTile(
            context,
            icon: Icons.cloud_outlined,
            iconBg: const Color(0xFFE8F0FE),
            iconColor: const Color(0xFF1A73E8),
            title: 'Link Public Cloud Folder',
            subtitle: 'Google Drive, Dropbox, OneDrive public folders (recommended for heavy archives)',
            onTap: () {
              Navigator.pop(context);
              onSelectCloudLink();
            },
          ),
          const SizedBox(height: 10),

          // Option 2: Direct Upload
          _buildOptionTile(
            context,
            icon: Icons.file_upload_outlined,
            iconBg: AppColors.accentMint.withValues(alpha: 0.35),
            iconColor: const Color(0xFF1B6A42),
            title: 'Upload Media Directly',
            subtitle: 'Reels, videos (MP4/MOV up to 500MB), photos, audio clips, or documents',
            onTap: () {
              Navigator.pop(context);
              onSelectDirectUpload();
            },
          ),
          const SizedBox(height: 10),

          // Option 3: Banner Editor
          _buildOptionTile(
            context,
            icon: Icons.image_outlined,
            iconBg: AppColors.secondary.withValues(alpha: 0.35),
            iconColor: const Color(0xFF5E35B1),
            title: 'Portfolio Banner Setup',
            subtitle: 'Preview or customize your top profile showcase banner (1500 × 500 px)',
            onTap: () {
              Navigator.pop(context);
              onSelectBanner();
            },
          ),
        ],
      ),
    );
  }

  Widget _buildOptionTile(
    BuildContext context, {
    required IconData icon,
    required Color iconBg,
    required Color iconColor,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.border, width: 1.5),
        ),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: iconBg,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.textPrimary, width: 1.2),
              ),
              child: Icon(icon, color: iconColor, size: 22),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      fontSize: 10.5,
                      color: AppColors.textSecondary,
                      height: 1.3,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(
              Icons.chevron_right_rounded,
              color: AppColors.textMuted,
              size: 20,
            ),
          ],
        ),
      ),
    );
  }
}
