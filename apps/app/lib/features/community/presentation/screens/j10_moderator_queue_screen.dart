import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_a7_moderator_action_dialog.dart';

/// J10: Moderator Queue & Governance Tools (SCR-047)
/// Connects community moderators to real pending membership approvals
/// and platform moderators/admins to manual post moderation + pinning.
class J10ModeratorQueueScreen extends ConsumerStatefulWidget {
  final ManagedCommunity? community;

  const J10ModeratorQueueScreen({super.key, this.community});

  @override
  ConsumerState<J10ModeratorQueueScreen> createState() =>
      _J10ModeratorQueueScreenState();
}

class _J10ModeratorQueueScreenState
    extends ConsumerState<J10ModeratorQueueScreen> {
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
        const SnackBar(
          content: Text('Please enter a valid Post ID to moderate'),
        ),
      );
      return;
    }

    DlgA7ModeratorActionDialog.show(context, postId: postId);
  }

  Future<void> _decidePending(
    CommunityMembersQueryKey key,
    CommunityMemberItem member,
    String action,
  ) async {
    final res = await ref
        .read(communityMembersProvider(key).notifier)
        .decideMembership(
          targetUserId: member.userId,
          action: action,
          reason: action == 'REJECT'
              ? 'Membership request declined by community moderator'
              : null,
        );
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          res.ok
              ? 'Membership ${action == 'APPROVE' ? 'approved' : 'rejected'} for ${member.user.name}.'
              : (res.error ?? 'Could not process decision.'),
        ),
        backgroundColor: res.ok ? AppColors.success : AppColors.error,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final community = widget.community ?? ref.watch(activeCommunityProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text.rich(
              TextSpan(
                style: AppTypography.headingMedium().copyWith(
                  fontSize: 18,
                  fontWeight: FontWeight.w900,
                  color: AppColors.textPrimary,
                ),
                children: [
                  const TextSpan(text: 'Moderator '),
                  TextSpan(
                    text: 'queue',
                    style: AppTypography.editorialWord(
                      fontSize: 21,
                      color: AppColors.accentGold,
                    ),
                  ),
                ],
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            Text(
              community != null
                  ? '${community.name} · Governance'
                  : 'RBAC: HUB_CURATOR · SUPER_ADMIN',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
            ),
          ],
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Center(
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 9,
                  vertical: 4,
                ),
                decoration: BoxDecoration(
                  color: AppColors.textPrimary,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: const Text(
                  'ADMIN ONLY',
                  style: TextStyle(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                    letterSpacing: 0.4,
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(
        top: false,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            // 3-Tile Summary Grid (honest counts from backend only; '—' where no queue API)
            _ModeratorSummaryStatsRow(community: community),
            const SizedBox(height: 12),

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
                      'Restricted Governance Surface: Actions executed here alter community membership or post visibility and are logged server-side.',
                      style: TextStyle(
                        fontSize: 11,
                        color: Color(0xFF334155),
                        height: 1.3,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),

            // Pending Membership Requests (Live when community + moderator role present)
            if (community != null && community.canModerate) ...[
              _buildPendingMembershipQueue(community),
              const SizedBox(height: 16),
            ],

            // Truthful Contract Gap Banner for Platform Post Report Queue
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
                      Expanded(
                        child: Text(
                          'Moderator Queue API Gap',
                          style: TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 13,
                            color: Color(0xFF7A5900),
                          ),
                        ),
                      ),
                    ],
                  ),
                  SizedBox(height: 6),
                  Text(
                    'The backend does not expose an automated community post-report queue endpoint (GET /admin/community/queue). Admin moderation of a known post ID via PATCH /api/v1/admin/community/posts/:id/moderate is active.',
                    style: TextStyle(
                      fontSize: 11.5,
                      color: Color(0xFF5D4300),
                      height: 1.4,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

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
                    'Enter a Post UUID to execute HIDE, UNHIDE, or DELETE actions (requires platform moderation permissions).',
                    style: TextStyle(fontSize: 11, color: AppColors.textMuted),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _postIdController,
                    decoration: InputDecoration(
                      labelText: 'POST ID / UUID',
                      labelStyle: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 10,
                        color: AppColors.textMuted,
                      ),
                      hintText: 'e.g. c1234567-89ab-cdef-0123-456789abcdef',
                      hintStyle: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textMuted,
                      ),
                      floatingLabelBehavior: FloatingLabelBehavior.always,
                      filled: true,
                      fillColor: AppColors.backgroundSecondary,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                        borderSide: const BorderSide(color: AppColors.border),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                        borderSide: const BorderSide(color: AppColors.border),
                      ),
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 12,
                      ),
                    ),
                    style: const TextStyle(
                      fontSize: 13,
                      fontFamily: 'monospace',
                    ),
                  ),
                  const SizedBox(height: 12),
                  ElevatedButton.icon(
                    onPressed: _openManualModeration,
                    icon: const Icon(Icons.gavel_rounded, size: 16),
                    label: const Text(
                      'Launch DLG-A7 Moderation Dialog',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 12,
                      ),
                    ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.textPrimary,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 10,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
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

  Widget _buildPendingMembershipQueue(ManagedCommunity community) {
    final key = CommunityMembersQueryKey(
      communityIdOrSlug: community.id,
      status: CommunityMemberStatus.pending,
    );
    final pendingAsync = ref.watch(communityMembersProvider(key));

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Text(
                  'Pending Membership Requests',
                  style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
                ),
              ),
              IconButton(
                icon: const Icon(Icons.refresh_rounded, size: 18),
                onPressed: () => ref
                    .read(communityMembersProvider(key).notifier)
                    .fetchMembers(),
              ),
            ],
          ),
          pendingAsync.when(
            data: (state) {
              if (state.items.isEmpty) {
                return const Padding(
                  padding: EdgeInsets.symmetric(vertical: 8),
                  child: Text(
                    'No pending join requests right now.',
                    style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                  ),
                );
              }
              return Column(
                children: state.items.map((member) {
                  return Container(
                    margin: const EdgeInsets.only(top: 8),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundPrimary,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          member.user.name,
                          style: const TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 12.5,
                          ),
                        ),
                        if (member.requestNote != null &&
                            member.requestNote!.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(
                            member.requestNote!,
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            ElevatedButton(
                              onPressed: () =>
                                  _decidePending(key, member, 'APPROVE'),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.success,
                                foregroundColor: Colors.white,
                                minimumSize: const Size(0, 28),
                              ),
                              child: const Text(
                                'Approve',
                                style: TextStyle(fontSize: 11),
                              ),
                            ),
                            const SizedBox(width: 8),
                            OutlinedButton(
                              onPressed: () =>
                                  _decidePending(key, member, 'REJECT'),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.error,
                                minimumSize: const Size(0, 28),
                              ),
                              child: const Text(
                                'Reject',
                                style: TextStyle(fontSize: 11),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  );
                }).toList(),
              );
            },
            loading: () => const Padding(
              padding: EdgeInsets.all(12),
              child: Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
            ),
            error: (e, _) => Text(
              communityFriendlyError(
                e,
                fallback: 'Could not load pending requests.',
              ),
              style: const TextStyle(fontSize: 11.5, color: AppColors.error),
            ),
          ),
        ],
      ),
    );
  }
}

class _ModeratorSummaryStatsRow extends ConsumerWidget {
  final ManagedCommunity? community;

  const _ModeratorSummaryStatsRow({required this.community});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    String pendingCount = '—';
    if (community != null && community!.canModerate) {
      final key = CommunityMembersQueryKey(
        communityIdOrSlug: community!.id,
        status: CommunityMemberStatus.pending,
      );
      final pendingAsync = ref.watch(communityMembersProvider(key));
      final items = pendingAsync.valueOrNull?.items;
      if (items != null) {
        pendingCount = '${items.length}';
      }
    }

    return Row(
      children: [
        Expanded(
          child: _StatTile(
            value: '—',
            label: 'Flagged',
            bgColor: AppColors.errorBg,
            borderColor: AppColors.error.withValues(alpha: 0.28),
            textColor: AppColors.error,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatTile(
            value: pendingCount,
            label: 'Pending',
            bgColor: AppColors.warningBg,
            borderColor: AppColors.warning.withValues(alpha: 0.3),
            textColor: AppColors.warning,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _StatTile(
            value: community != null ? '${community!.postsCount}' : '—',
            label: 'Posts',
            bgColor: AppColors.successBg,
            borderColor: AppColors.success.withValues(alpha: 0.28),
            textColor: AppColors.success,
          ),
        ),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  final String value;
  final String label;
  final Color bgColor;
  final Color borderColor;
  final Color textColor;

  const _StatTile({
    required this.value,
    required this.label,
    required this.bgColor,
    required this.borderColor,
    required this.textColor,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 6),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: borderColor, width: 1.4),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w900,
              color: textColor,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w800,
              color: textColor,
            ),
          ),
        ],
      ),
    );
  }
}
