import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// DLG-75: Community Guidelines Onboarding Sheet
class Dlg75GuidelinesSheet extends StatelessWidget {
  final String city;

  const Dlg75GuidelinesSheet({
    super.key,
    required this.city,
  });

  static Future<bool?> show(BuildContext context, {required String city}) {
    return showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => Dlg75GuidelinesSheet(city: city),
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
          Row(
            children: [
              Text(
                'Welcome to $city Hub! ',
                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
              ),
              const Text('🇮🇳', style: TextStyle(fontSize: 18)),
            ],
          ),
          const SizedBox(height: 4),
          const Text(
            'Review our community standards before posting:',
            style: TextStyle(color: AppColors.textMuted, fontSize: 11.5),
          ),
          const SizedBox(height: 14),
          _buildRuleItem('1. Fair Pay', 'All opportunity and gig posts must specify transparent ₹ compensation and escrow terms.'),
          _buildRuleItem('2. No Spam', 'Automated bot pitches, mass DM solicitations, and deceptive schemes result in immediate removal.'),
          _buildRuleItem('3. Be Respectful', 'CreatorConnect is an inclusive, professional environment for creatives across all tiers.'),
          const SizedBox(height: 10),
          // Gap box
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: const Color(0xFFFFF9E6),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            child: const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('⚠️ ', style: TextStyle(fontSize: 12)),
                Expanded(
                  child: Text(
                    'Rules acceptance: No server endpoint confirmed to persist acknowledgement. Agreement gated client-side only until a rules_accepted_at field is added to the user profile.',
                    style: TextStyle(fontSize: 10, color: Color(0xFF6B4E00), height: 1.35),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: () => Navigator.pop(context, true),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                elevation: 0,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                padding: const EdgeInsets.symmetric(vertical: 12),
              ),
              child: const Text('I Agree & Continue', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildRuleItem(String title, String description) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: AppColors.backgroundPrimary,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: AppColors.border, width: 1),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 11.5)),
          const SizedBox(height: 2),
          Text(description, style: const TextStyle(fontSize: 10.5, color: AppColors.textSecondary, height: 1.35)),
        ],
      ),
    );
  }
}
