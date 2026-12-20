import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

/// DLG-J02: Radar — GPS Gap Notice
class DlgJ02RadarGapDialog extends StatelessWidget {
  final String city;

  const DlgJ02RadarGapDialog({
    super.key,
    required this.city,
  });

  static Future<bool?> show(BuildContext context, {required String city}) {
    return showDialog<bool>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => DlgJ02RadarGapDialog(city: city),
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
                  color: AppColors.accentSky,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.textPrimary, width: 1.5),
                ),
                alignment: Alignment.center,
                child: const Text('🛰️', style: TextStyle(fontSize: 25)),
              ),
              const SizedBox(height: 14),
              Text(
                'Radar — City Mode',
                style: AppTypography.headingLarge().copyWith(fontSize: 18),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(
                'Exact distance radar requires a backend distanceKm field (not yet available). Showing creators in the $city area instead — ring positions are illustrative only.',
                style: const TextStyle(
                  fontSize: 12.5,
                  color: AppColors.textSecondary,
                  height: 1.48,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: () => Navigator.pop(context, true),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.textPrimary,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    minimumSize: const Size(0, 48),
                  ),
                  child: const Text(
                    'Continue with City Radar',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5),
                  ),
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: () => Navigator.pop(context, false),
                  style: OutlinedButton.styleFrom(
                    backgroundColor: AppColors.backgroundSecondary,
                    side: const BorderSide(color: AppColors.border, width: 1.2),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                    minimumSize: const Size(0, 46),
                  ),
                  child: const Text(
                    'Switch to Collabs List',
                    style: TextStyle(
                      color: AppColors.textPrimary,
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
