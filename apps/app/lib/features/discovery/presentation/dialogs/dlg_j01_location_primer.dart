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
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(28),
        side: const BorderSide(color: AppColors.border, width: 1.5),
      ),
      insetPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.center,
            children: [
              Container(
                width: 54,
                height: 54,
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.textPrimary, width: 1.5),
                ),
                alignment: Alignment.center,
                child: const Text('📍', style: TextStyle(fontSize: 25)),
              ),
              const SizedBox(height: 14),
              Text(
                'Enable Location for Radar?',
                style: AppTypography.headingLarge().copyWith(fontSize: 18),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              const Text(
                'Radar shows nearby creators in your city. We use approximate foreground location only — exact coordinates are never shown to others.',
                style: TextStyle(
                  fontSize: 12.5,
                  color: AppColors.textSecondary,
                  height: 1.45,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 14),
              Container(
                decoration: BoxDecoration(
                  color: AppColors.backgroundPrimary,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppColors.border, width: 1),
                ),
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 10,
                ),
                child: const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _BulletPoint(
                      text: 'Foreground only — zero background tracking',
                    ),
                    SizedBox(height: 4),
                    _BulletPoint(
                      text: 'Approximate city-level visibility only',
                    ),
                    SizedBox(height: 4),
                    _BulletPoint(text: 'Change anytime in Privacy settings'),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.pop(
                    context,
                    LocationPrimerChoice.allowWhileUsingApp,
                  ),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: AppColors.textPrimary,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    minimumSize: const Size(0, 48),
                  ),
                  child: const Text(
                    'Allow While Using App',
                    style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: () =>
                      Navigator.pop(context, LocationPrimerChoice.useCityOnly),
                  style: OutlinedButton.styleFrom(
                    side: const BorderSide(
                      color: AppColors.textPrimary,
                      width: 1.4,
                    ),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    minimumSize: const Size(0, 48),
                  ),
                  child: const Text(
                    'Use City Only',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 13.5,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 4),
              TextButton(
                onPressed: () =>
                    Navigator.pop(context, LocationPrimerChoice.notNow),
                style: TextButton.styleFrom(
                  minimumSize: const Size(48, 44),
                ),
                child: const Text(
                  'Not Now',
                  style: TextStyle(color: AppColors.textMuted, fontSize: 12.5),
                ),
              ),
            ],
          ),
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
