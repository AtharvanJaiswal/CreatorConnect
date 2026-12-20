import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/community_entities.dart';

/// DLG-75: Community Guidelines Onboarding Sheet
class Dlg75GuidelinesSheet extends StatelessWidget {
  final String city;
  final ManagedCommunity? community;

  const Dlg75GuidelinesSheet({super.key, required this.city, this.community});

  static Future<bool?> show(
    BuildContext context, {
    required String city,
    ManagedCommunity? community,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => Dlg75GuidelinesSheet(city: city, community: community),
    );
  }

  @override
  Widget build(BuildContext context) {
    final titleText = community != null
        ? 'Welcome to ${community!.name}!'
        : 'Welcome to $city Hub!';
    final backendRules = community?.rules?.trim();

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppColors.disabled,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        titleText,
                        style: const TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 17,
                        ),
                      ),
                    ),
                    const Text('🇮🇳', style: TextStyle(fontSize: 19)),
                  ],
                ),
                const SizedBox(height: 4),
                const Text(
                  'Agree to community standards before posting:',
                  style: TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 14),
                if (backendRules != null && backendRules.isNotEmpty) ...[
                  _buildRuleItem('Community Rules', backendRules),
                ],
                _buildRuleItem(
                  '1. Fair Pay',
                  'Opportunity posts linking assignments must be transparent and never solicit off-platform circumvention.',
                ),
                _buildRuleItem(
                  '2. Zero Spam',
                  'Automated bot pitches, mass DM solicitations, and deceptive schemes result in removal.',
                ),
                _buildRuleItem(
                  '3. Respectful Craft',
                  'CreatorConnect is an inclusive, professional environment across all tiers.',
                ),
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  decoration: BoxDecoration(
                    color: AppColors.warningBg,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: const Color(0xFFEED096),
                      width: 1.2,
                    ),
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 9,
                  ),
                  child: const Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('ℹ️ ', style: TextStyle(fontSize: 13)),
                      Expanded(
                        child: Text(
                          'Guidelines confirmation is checked locally before opening the composer; no separate rules_accepted_at field is stored on the backend.',
                          style: TextStyle(
                            fontSize: 10.5,
                            color: Color(0xFF6E5118),
                            height: 1.38,
                          ),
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
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                      minimumSize: const Size(0, 48),
                    ),
                    child: const Text(
                      'I Agree & Continue',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 13.5,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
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
          Text(
            title,
            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 11.5),
          ),
          const SizedBox(height: 2),
          Text(
            description,
            style: const TextStyle(
              fontSize: 10.5,
              color: AppColors.textSecondary,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}
