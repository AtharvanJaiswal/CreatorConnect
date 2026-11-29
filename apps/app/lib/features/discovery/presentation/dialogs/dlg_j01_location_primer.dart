import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

enum LocationPrimerChoice {
  allowWhileUsingApp,
  useCityOnly,
  notNow,
}

/// DLG-J01: Location Permission Primer
class DlgJ01LocationPrimerDialog extends StatelessWidget {
  const DlgJ01LocationPrimerDialog({super.key});

  static Future<LocationPrimerChoice?> show(BuildContext context) {
    return showDialog<LocationPrimerChoice>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => const DlgJ01LocationPrimerDialog(),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: AppColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      child: Padding(
        padding: const EdgeInsets.all(22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Container(
              width: 56,
              height: 56,
              decoration: const BoxDecoration(
                color: Color(0xFFFFF9E6),
                shape: BoxShape.circle,
              ),
              alignment: Alignment.center,
              child: const Text('📍', style: TextStyle(fontSize: 28)),
            ),
            const SizedBox(height: 14),
            Text(
              'Enable Location for Radar?',
              style: AppTypography.headingLarge().copyWith(fontSize: 17),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            const Text(
              'Radar shows nearby creators in your city. We use approximate location only — your exact coordinates are never shared with other users.',
              style: TextStyle(fontSize: 12, color: AppColors.textSecondary, height: 1.45),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 14),
            Container(
              decoration: BoxDecoration(
                color: AppColors.backgroundPrimary,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AppColors.border, width: 1),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  _BulletPoint(text: 'Foreground only — no background tracking'),
                  SizedBox(height: 4),
                  _BulletPoint(text: 'Approximate precision preferred'),
                  SizedBox(height: 4),
                  _BulletPoint(text: 'Only city-level shown to other users'),
                ],
              ),
            ),
            const SizedBox(height: 18),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                onPressed: () => Navigator.pop(context, LocationPrimerChoice.allowWhileUsingApp),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                  elevation: 0,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  padding: const EdgeInsets.symmetric(vertical: 12),
                ),
                child: const Text('Allow While Using App', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13)),
              ),
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: OutlinedButton(
                onPressed: () => Navigator.pop(context, LocationPrimerChoice.useCityOnly),
                style: OutlinedButton.styleFrom(
                  side: const BorderSide(color: AppColors.border, width: 1.5),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                  padding: const EdgeInsets.symmetric(vertical: 11),
                ),
                child: const Text('Use City Only (No GPS)', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13, color: AppColors.textPrimary)),
              ),
            ),
            const SizedBox(height: 4),
            TextButton(
              onPressed: () => Navigator.pop(context, LocationPrimerChoice.notNow),
              child: const Text('Not Now', style: TextStyle(color: AppColors.textMuted, fontSize: 12)),
            ),
          ],
        ),
      ),
    );
  }
}

class _BulletPoint extends StatelessWidget {
  final String text;
  const _BulletPoint({required this.text});

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text('• ', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: AppColors.textMuted)),
        Expanded(
          child: Text(
            text,
            style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.3),
          ),
        ),
      ],
    );
  }
}
