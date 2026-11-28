import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../dialogs/dlg_a7_moderator_action_dialog.dart';

/// J10: Moderator Queue & Tools (SCR-047)
/// Admin and Curator surface with truthful gap notice for automated queue API.
class J10ModeratorQueueScreen extends ConsumerStatefulWidget {
  const J10ModeratorQueueScreen({super.key});

  @override
  ConsumerState<J10ModeratorQueueScreen> createState() => _J10ModeratorQueueScreenState();
}

class _J10ModeratorQueueScreenState extends ConsumerState<J10ModeratorQueueScreen> {
  final TextEditingController _postIdController = TextEditingController();

  @override
  void dispose() {
    _postIdController.dispose();
    super.dispose();
  }

  void _openManualModeration() {
    final postId = _postIdController.text.trim();
    if (postId.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Please enter a valid Post ID to moderate')),
      );
      return;
    }

    DlgA7ModeratorActionDialog.show(context, postId: postId);
  }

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
            Text('Moderator Tools', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
            const Text('RBAC: HUB_CURATOR · SUPER_ADMIN (SCR-047)', style: TextStyle(fontSize: 10, color: AppColors.textMuted)),
          ],
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // RBAC Notice
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: const Color(0xFFF1F5F9),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFCBD5E1)),
              ),
              child: const Row(
                children: [
                  Text('🔒 ', style: TextStyle(fontSize: 15)),
                  Expanded(
                    child: Text(
                      'Restricted Governance Surface: Actions executed here directly alter community visibility and are logged in the audit trail.',
                      style: TextStyle(fontSize: 11, color: Color(0xFF334155), height: 1.3),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Truthful Contract Gap Banner: Queue API not yet available
            Container(
              decoration: BoxDecoration(
                color: const Color(0xFFFFF9E6),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: const Color(0xFFFFE082), width: 1.2),
              ),
              padding: const EdgeInsets.all(14),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Text('⚠️ ', style: TextStyle(fontSize: 15)),
                      Text(
                        'Moderator Queue API Gap',
                        style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: Color(0xFF7A5900)),
                      ),
                    ],
                  ),
                  SizedBox(height: 6),
                  Text(
                    'The backend does not expose an automated queue endpoint (GET /admin/community/queue). As specified in SOW §23, automated queue processing will be enabled in v2.4.\n\nDirect post moderation via PATCH /api/v1/admin/community/posts/:id/moderate is active.',
                    style: TextStyle(fontSize: 11.5, color: Color(0xFF5D4300), height: 1.4),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Manual Post Moderation Section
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
                    'Manual Post Moderation',
                    style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Enter a Post UUID to execute HIDE, UNHIDE, or DELETE actions with an audit reason.',
                    style: TextStyle(fontSize: 11, color: AppColors.textMuted),
                  ),
                  const SizedBox(height: 14),

                  TextField(
                    controller: _postIdController,
                    decoration: InputDecoration(
                      labelText: 'POST ID / UUID',
                      labelStyle: const TextStyle(fontWeight: FontWeight.w900, fontSize: 10, color: AppColors.textMuted),
                      hintText: 'e.g. c1234567-89ab-cdef-0123-456789abcdef',
                      hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                      floatingLabelBehavior: FloatingLabelBehavior.always,
                      filled: true,
                      fillColor: AppColors.backgroundSecondary,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.border)),
                      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.border)),
                      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                    ),
                    style: const TextStyle(fontSize: 13, fontFamily: 'monospace'),
                  ),
                  const SizedBox(height: 12),

                  ElevatedButton.icon(
                    onPressed: _openManualModeration,
                    icon: const Icon(Icons.gavel_rounded, size: 16),
                    label: const Text('Launch DLG-A7 Moderation Dialog', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12)),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.textPrimary,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),

            // Community Guidelines & Standards §23 Quick Reference
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.border),
              ),
              child: const Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Community Standards §23 Reference', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13.5)),
                  SizedBox(height: 10),
                  _StandardRuleItem(
                    emoji: '🚫',
                    title: 'Commercial Spam & Off-Topic Bots',
                    desc: 'Hide immediate affiliate marketing, crypto schemes, or multi-level promotions.',
                  ),
                  SizedBox(height: 8),
                  _StandardRuleItem(
                    emoji: '🎭',
                    title: 'Impersonation & Fake Profiles',
                    desc: 'Delete posts claiming false agency representation or unverified celebrity collabs.',
                  ),
                  SizedBox(height: 8),
                  _StandardRuleItem(
                    emoji: '⚠️',
                    title: 'Harassment & Defamation',
                    desc: 'Zero tolerance for abusive language targeting creators, clients, or regional hubs.',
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

class _StandardRuleItem extends StatelessWidget {
  final String emoji;
  final String title;
  final String desc;

  const _StandardRuleItem({required this.emoji, required this.title, required this.desc});

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(emoji, style: const TextStyle(fontSize: 14)),
        const SizedBox(width: 8),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 11.5)),
              Text(desc, style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted, height: 1.3)),
            ],
          ),
        ),
      ],
    );
  }
}
