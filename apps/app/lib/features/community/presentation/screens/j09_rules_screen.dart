import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../dialogs/dlg_95_safety_report_dialog.dart';

/// J09: Hub Rules & About (SCR-046)
/// Outlines regional hub community guidelines, governance, compensation standards,
/// and moderation reporting with honest contract notes.
class J09HubRulesScreen extends StatelessWidget {
  final String city;

  const J09HubRulesScreen({super.key, required this.city});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Hub Rules & About', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
            Text('🇮🇳 $city Hub Governance (SCR-046)', style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
          ],
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Hub Header Card
            Container(
              decoration: BoxDecoration(
                color: const Color(0xFFFFFDF5),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.primary, width: 1.5),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.03),
                    blurRadius: 8,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: AppColors.primary.withValues(alpha: 0.2),
                      shape: BoxShape.circle,
                    ),
                    alignment: Alignment.center,
                    child: const Text('🇮🇳', style: TextStyle(fontSize: 24)),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('$city Creative Hub', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                        const SizedBox(height: 2),
                        const Text(
                          'A verified local collective for creators, editors, directors, and brands.',
                          style: TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.35),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Truthful Persistence Note
            Container(
              decoration: BoxDecoration(
                color: const Color(0xFFFFF9E6),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
              ),
              padding: const EdgeInsets.all(12),
              child: const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('ℹ️ ', style: TextStyle(fontSize: 14)),
                  Expanded(
                    child: Text(
                      'Guidelines acceptance is maintained for this device session. Server-side rules persistence will be activated when the user profile schema adds a rules_accepted_at timestamp.',
                      style: TextStyle(fontSize: 10.5, color: Color(0xFF6B4E00), height: 1.4),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            const Text(
              'Community Standards (SOW §3 & §23)',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: AppColors.textPrimary),
            ),
            const SizedBox(height: 10),

            _buildRuleCard(
              number: '1',
              title: 'Fair Pay & Transparent Compensation',
              description:
                  'All opportunity posts and collaboration calls must specify clear ₹ compensation, deliverables, and escrow protection. Unpaid speculative work or test assignments without payment are strictly prohibited.',
            ),
            const SizedBox(height: 10),

            _buildRuleCard(
              number: '2',
              title: 'No Spam, Bots, or Solicitation Floods',
              description:
                  'Automated pitch scripts, mass unsolicited DMs, repetitive links, and commercial off-topic solicitations lead to immediate post removal and hub posting restrictions.',
            ),
            const SizedBox(height: 10),

            _buildRuleCard(
              number: '3',
              title: 'Professional Collaboration & Respect',
              description:
                  'CreatorConnect is an inclusive space. Constructive portfolio feedback, craft discussions, and civil communication are expected. Harassment or discriminatory behavior results in immediate account review.',
            ),
            const SizedBox(height: 10),

            _buildRuleCard(
              number: '4',
              title: 'SOW §23 Governance & Moderation',
              description:
                  'Posts hidden by city moderators can be reviewed under the appeals policy. Repeat violations follow an escalated enforcement ladder: warning → hide content → temporary suspension.',
            ),
            const SizedBox(height: 18),

            // Support & Contact Card
            Container(
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.border),
              ),
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Hub Governance & Contact', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
                  const SizedBox(height: 4),
                  const Text(
                    'Curated by the CreatorConnect Trust & Community Team. For urgent safety escalation or questions:',
                    style: TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.35),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      OutlinedButton.icon(
                        icon: const Icon(Icons.flag_outlined, size: 14, color: AppColors.error),
                        label: const Text('Report an Issue', style: TextStyle(fontSize: 11, color: AppColors.error, fontWeight: FontWeight.w700)),
                        style: OutlinedButton.styleFrom(
                          side: const BorderSide(color: AppColors.error),
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                        ),
                        onPressed: () => Dlg95SafetyReportDialog.show(context, postId: 'hub-rules-$city'),
                      ),
                      const Spacer(),
                      ElevatedButton(
                        onPressed: () => Navigator.pop(context),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.textPrimary,
                          foregroundColor: Colors.white,
                          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                        ),
                        child: const Text('Understood', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 11)),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildRuleCard({
    required String number,
    required String title,
    required String description,
  }) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.border),
      ),
      padding: const EdgeInsets.all(13),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 26,
            height: 26,
            decoration: BoxDecoration(
              color: AppColors.primary,
              shape: BoxShape.circle,
            ),
            alignment: Alignment.center,
            child: Text(
              number,
              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: AppColors.textPrimary),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
                const SizedBox(height: 3),
                Text(
                  description,
                  style: const TextStyle(fontSize: 11, color: AppColors.textSecondary, height: 1.4),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
