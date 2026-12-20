import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_95_safety_report_dialog.dart';

/// J09: Community Rules & About (SCR-046)
class J09HubRulesScreen extends ConsumerWidget {
  final String city;
  final ManagedCommunity? community;

  const J09HubRulesScreen({super.key, required this.city, this.community});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final activeCommunity = community ?? ref.watch(activeCommunityProvider);
    final rulesText = activeCommunity?.rules?.trim();

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Community Rules & About',
              style: AppTypography.headingLarge().copyWith(fontSize: 16),
            ),
            Text(
              activeCommunity != null
                  ? '${activeCommunity.name} · Governance'
                  : '$city Hub Governance',
              style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
            ),
          ],
        ),
        actions: [
          if (activeCommunity != null)
            IconButton(
              icon: const Icon(Icons.flag_outlined, color: AppColors.error),
              tooltip: 'Report Community',
              onPressed: () {
                Dlg95SafetyReportDialog.show(
                  context,
                  targetType: 'COMMUNITY',
                  targetId: activeCommunity.id,
                  targetLabel: activeCommunity.name,
                );
              },
            ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // Header Card
            Container(
              decoration: BoxDecoration(
                color: const Color(0xFFFFFDF5),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.primary, width: 1.5),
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
                    child: Text(
                      activeCommunity?.isPrivate == true ? '🔒' : '🏙️',
                      style: const TextStyle(fontSize: 22),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          activeCommunity?.name ?? '$city Creative Hub',
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 16,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          activeCommunity?.description ??
                              'A regional community for creators, editors, directors, and brands.',
                          style: const TextStyle(
                            fontSize: 11.5,
                            color: AppColors.textSecondary,
                            height: 1.35,
                          ),
                        ),
                        if (activeCommunity != null) ...[
                          const SizedBox(height: 6),
                          Text(
                            '${activeCommunity.membersCount} members · ${activeCommunity.postsCount} posts · '
                            '${activeCommunity.visibility.toApiString()} · ${activeCommunity.joinPolicy.toApiString()}',
                            style: const TextStyle(
                              fontSize: 10.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            if (rulesText != null && rulesText.isNotEmpty) ...[
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Community Charter & Rules',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 14,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      rulesText,
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: AppColors.textSecondary,
                        height: 1.45,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
            ],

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
                      'Guidelines acknowledgement is verified locally before opening the composer; no separate rules_accepted_at field is stored on user profiles.',
                      style: TextStyle(
                        fontSize: 10.5,
                        color: Color(0xFF6B4E00),
                        height: 1.4,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
