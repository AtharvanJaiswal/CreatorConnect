import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// DLG-74: Brand Promotion Quota Dialog
/// Informs brands when they hit their regional hub weekly promotional quota (SOW §3).
class Dlg74BrandPromoQuotaDialog extends StatelessWidget {
  final String city;
  final int maxWeeklyAllowed;

  const Dlg74BrandPromoQuotaDialog({
    super.key,
    required this.city,
    this.maxWeeklyAllowed = 2,
  });

  static Future<void> show(
    BuildContext context, {
    required String city,
    int maxWeeklyAllowed = 2,
  }) {
    return showDialog(
      context: context,
      builder: (ctx) => Dlg74BrandPromoQuotaDialog(
        city: city,
        maxWeeklyAllowed: maxWeeklyAllowed,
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
          Icon(Icons.campaign_outlined, color: AppColors.warning, size: 24),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'Weekly Promo Limit Reached',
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
            'To protect the quality of creative discussion in $city Hub, brand promotional calls are limited to $maxWeeklyAllowed per calendar week (SOW §3 policy).',
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textPrimary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: const Color(0xFFFFF9E6),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFFFFE082)),
            ),
            child: const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Recommended options:',
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 10.5,
                    color: Color(0xFF7A5900),
                  ),
                ),
                SizedBox(height: 3),
                Text(
                  '• Post a standard creative discussion or question',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF7A5900)),
                ),
                Text(
                  '• Post as a formal Assignment in the Assignments module',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF7A5900)),
                ),
                Text(
                  '• Quota resets every Monday at 00:00 IST',
                  style: TextStyle(fontSize: 10.5, color: Color(0xFF7A5900)),
                ),
              ],
            ),
          ),
        ],
      ),
      actionsPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      actions: [
        ElevatedButton(
          onPressed: () => Navigator.pop(context),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.textPrimary,
            foregroundColor: Colors.white,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(999),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
          ),
          child: const Text(
            'Understood',
            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
          ),
        ),
      ],
    );
  }
}
