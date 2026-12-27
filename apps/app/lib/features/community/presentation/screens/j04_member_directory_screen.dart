import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../discovery/presentation/dialogs/dlg_56_say_hi_dialog.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../widgets/community_feed_cards.dart';

/// J04: Managed Community Member Directory (SCR-041)
/// Consumes GET /api/v1/communities/:idOrSlug/members and
/// POST /api/v1/communities/:idOrSlug/memberships/:userId/decision.
class J04MemberDirectoryScreen extends ConsumerStatefulWidget {
  final String city;
  final ManagedCommunity? community;

  const J04MemberDirectoryScreen({
    super.key,
    required this.city,
    this.community,
  });

  @override
  ConsumerState<J04MemberDirectoryScreen> createState() =>
      _J04MemberDirectoryScreenState();
}

class _J04MemberDirectoryScreenState
    extends ConsumerState<J04MemberDirectoryScreen> {
  CommunityMemberRole? _roleFilter;
  CommunityMemberStatus _statusFilter = CommunityMemberStatus.active;

  ManagedCommunity? _resolveCommunity() {
    if (widget.community != null) return widget.community;
    final active = ref.watch(activeCommunityProvider);
    if (active != null &&
        active.city.toLowerCase() == widget.city.toLowerCase()) {
      return active;
    }
    final dir = ref.watch(communitiesDirectoryProvider).valueOrNull;
    if (dir != null) {
      for (final c in dir.items) {
        if (c.city.toLowerCase() == widget.city.toLowerCase()) {
          return c;
        }
      }
    }
    return null;
  }

  Future<void> _decide(
    CommunityMembersQueryKey key,
    CommunityMemberItem member, {
    required String action,
    CommunityMemberRole? role,
    String? reason,
  }) async {
    final res = await ref
        .read(communityMembersProvider(key).notifier)
        .decideMembership(
          targetUserId: member.userId,
          action: action,
          role: role,
          reason: reason,
        );
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          res.ok
              ? 'Updated ${member.user.name} ($action).'
              : (res.error ?? 'Action failed.'),
        ),
        backgroundColor: res.ok ? AppColors.success : AppColors.error,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final community = _resolveCommunity();
    final dirAsync = ref.watch(communitiesDirectoryProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Member Directory',
              style: AppTypography.headingLarge().copyWith(fontSize: 16),
            ),
            Text(
              community != null
                  ? '${community.name} (${community.membersCount} members)'
                  : '${widget.city} Hub',
              style: const TextStyle(
                fontSize: 10.5,
                color: AppColors.textMuted,
              ),
            ),
          ],
        ),
      ),
      body: SafeArea(
        child: community == null
            ? _buildNoManagedCommunityState(dirAsync)
            : _buildCommunityRoster(community),
      ),
    );
  }

  Widget _buildNoManagedCommunityState(
    AsyncValue<PaginatedCommunityState<ManagedCommunity>> dirAsync,
  ) {
    if (dirAsync.isLoading) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.primary),
      );
    }

    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.border),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('👥', style: TextStyle(fontSize: 34)),
              const SizedBox(height: 10),
              Text(
                'No managed community selected for ${widget.city}',
                style: const TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 14.5,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 6),
              const Text(
                'A community ID or slug is required to load an authoritative member roster from /api/v1/communities/:idOrSlug/members.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 11.5,
                  color: AppColors.textSecondary,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 14),
              ElevatedButton(
                onPressed: () =>
                    Navigator.pushNamed(context, '/community/hubs'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                ),
                child: const Text(
                  'Browse Communities',
                  style: TextStyle(fontWeight: FontWeight.w900),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildCommunityRoster(ManagedCommunity community) {
    if (community.requiresMembershipToRead) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('🔒', style: TextStyle(fontSize: 36)),
                const SizedBox(height: 10),
                Text(
                  'Members-Only Roster',
                  style: AppTypography.headingLarge().copyWith(fontSize: 16),
                ),
                const SizedBox(height: 6),
                Text(
                  'Join ${community.name} to view its member directory.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final queryKey = CommunityMembersQueryKey(
      communityIdOrSlug: community.id,
      role: _roleFilter,
      status: community.canModerate
          ? _statusFilter
          : CommunityMemberStatus.active,
    );
    final membersAsync = ref.watch(communityMembersProvider(queryKey));

    return RefreshIndicator(
      color: AppColors.textPrimary,
      backgroundColor: AppColors.primary,
      onRefresh: () =>
          ref.read(communityMembersProvider(queryKey).notifier).fetchMembers(),
      child: Column(
        children: [
          // Moderator status tabs + Role filter bar
          Container(
            width: double.infinity,
            color: AppColors.surface,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (community.canModerate) ...[
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        _buildStatusChip(
                          'Active',
                          CommunityMemberStatus.active,
                        ),
                        const SizedBox(width: 6),
                        _buildStatusChip(
                          'Pending',
                          CommunityMemberStatus.pending,
                        ),
                        const SizedBox(width: 6),
                        _buildStatusChip(
                          'Banned',
                          CommunityMemberStatus.banned,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _buildRoleChip('All Roles', null),
                      const SizedBox(width: 6),
                      _buildRoleChip(
                        'Admins',
                        CommunityMemberRole.communityAdmin,
                      ),
                      const SizedBox(width: 6),
                      _buildRoleChip(
                        'Moderators',
                        CommunityMemberRole.moderator,
                      ),
                      const SizedBox(width: 6),
                      _buildRoleChip('Members', CommunityMemberRole.member),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 1),

          if (community.owner != null || community.admins.isNotEmpty)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.fromLTRB(16, 12, 16, 0),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: const Color(0xFFFFFDF5),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.primary),
              ),
              child: Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (community.owner != null) ...[
                    const CommunityAuthorRoleBadge(
                      badge: CommunityAuthorBadge.owner,
                    ),
                    Text(
                      community.owner!.name,
                      style: const TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ],
                  for (final admin in community.admins) ...[
                    const CommunityAuthorRoleBadge(
                      badge: CommunityAuthorBadge.admin,
                    ),
                    Text(
                      admin.name,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ],
              ),
            ),

          Expanded(
            child: membersAsync.when(
              data: (pageState) {
                if (pageState.items.isEmpty) {
                  return ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(32),
                    children: [
                      Column(
                        children: [
                          const Text('👥', style: TextStyle(fontSize: 34)),
                          const SizedBox(height: 8),
                          Text(
                            _statusFilter == CommunityMemberStatus.pending
                                ? 'No pending join requests'
                                : 'No members match the selected filters',
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 13.5,
                            ),
                          ),
                        ],
                      ),
                    ],
                  );
                }

                return ListView.builder(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(16),
                  itemCount:
                      pageState.items.length + (pageState.hasMore ? 1 : 0),
                  itemBuilder: (context, index) {
                    if (index == pageState.items.length) {
                      return Center(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          child: pageState.isLoadingMore
                              ? const CircularProgressIndicator(
                                  color: AppColors.primary,
                                )
                              : OutlinedButton(
                                  onPressed: () => ref
                                      .read(
                                        communityMembersProvider(
                                          queryKey,
                                        ).notifier,
                                      )
                                      .loadMore(),
                                  child: const Text('Load More Members'),
                                ),
                        ),
                      );
                    }
                    return _buildMemberRow(
                      context,
                      community,
                      queryKey,
                      pageState.items[index],
                    );
                  },
                );
              },
              loading: () => const Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              ),
              error: (e, _) => Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text('⚠️', style: TextStyle(fontSize: 28)),
                      const SizedBox(height: 8),
                      Text(
                        communityFriendlyError(
                          e,
                          fallback: 'Could not load community members.',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 10),
                      OutlinedButton.icon(
                        onPressed: () => ref
                            .read(communityMembersProvider(queryKey).notifier)
                            .fetchMembers(),
                        icon: const Icon(Icons.refresh_rounded, size: 16),
                        label: const Text('Retry'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatusChip(String label, CommunityMemberStatus status) {
    final selected = _statusFilter == status;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => setState(() => _statusFilter = status),
      selectedColor: AppColors.primary,
      backgroundColor: AppColors.backgroundPrimary,
      labelStyle: TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w800,
        color: AppColors.textPrimary,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(999),
        side: BorderSide(
          color: selected ? AppColors.textPrimary : AppColors.border,
        ),
      ),
      showCheckmark: false,
    );
  }

  Widget _buildRoleChip(String label, CommunityMemberRole? role) {
    final selected = _roleFilter == role;
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => setState(() => _roleFilter = role),
      selectedColor: AppColors.textPrimary,
      backgroundColor: AppColors.backgroundPrimary,
      labelStyle: TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        color: selected ? Colors.white : AppColors.textPrimary,
      ),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(999),
        side: BorderSide(
          color: selected ? AppColors.textPrimary : AppColors.border,
        ),
      ),
      showCheckmark: false,
    );
  }

  Widget _buildMemberRow(
    BuildContext context,
    ManagedCommunity community,
    CommunityMembersQueryKey key,
    CommunityMemberItem member,
  ) {
    final currentUserId = ref.watch(currentCommunityUserIdProvider);
    final isSelf = currentUserId != null && currentUserId == member.userId;
    final isBrand = (member.user.role ?? '').trim().toUpperCase() == 'BRAND';
    final isOwner = community.owner?.id == member.userId;
    final isAdminOrOwner = community.isUserOwnerOrAdmin(
      member.userId,
      memberRole: member.role,
      userRole: member.user.role,
    );
    final CommunityAuthorBadge? rowBadge = isOwner
        ? CommunityAuthorBadge.owner
        : isAdminOrOwner
        ? CommunityAuthorBadge.admin
        : member.role == CommunityMemberRole.moderator
        ? CommunityAuthorBadge.moderator
        : null;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: const Color(0xFFEBE5D9), width: 1),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.04),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CreatorAvatarImage(
                imageUrl: member.user.avatarUrl,
                name: member.user.name,
                size: 46,
                borderRadius: isBrand ? 14 : 23,
                backgroundColor: isBrand
                    ? const Color(0xFF14110F)
                    : const Color(0xFFEAE3D4),
                foregroundColor: isBrand
                    ? AppColors.primary
                    : AppColors.textPrimary,
                borderColor: isBrand
                    ? Colors.transparent
                    : AppColors.textPrimary,
                borderWidth: isBrand ? 0 : 1,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            member.user.name,
                            style: const TextStyle(
                              fontWeight: FontWeight.w900,
                              fontSize: 13,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        if (member.user.isVerified) ...[
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.verified_rounded,
                            size: 13,
                            color: AppColors.success,
                          ),
                        ],
                        if (rowBadge != null) ...[
                          const SizedBox(width: 6),
                          CommunityAuthorRoleBadge(badge: rowBadge),
                        ],
                      ],
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${member.user.role ?? 'Creator'} · ${member.role.displayLabel}',
                      style: const TextStyle(
                        fontSize: 10.5,
                        color: AppColors.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              IconButton(
                icon: const Icon(
                  Icons.person_outline,
                  size: 20,
                  color: AppColors.textPrimary,
                ),
                tooltip: 'View Profile',
                onPressed: () {
                  Navigator.pushNamed(
                    context,
                    '/profile/detail',
                    arguments: {'id': member.userId, 'role': member.user.role},
                  );
                },
              ),
              if (!isSelf && member.status == CommunityMemberStatus.active)
                if (isAdminOrOwner)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 7,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundPrimary,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(
                          Icons.lock_outline_rounded,
                          size: 12,
                          color: AppColors.textMuted,
                        ),
                        SizedBox(width: 4),
                        Text(
                          'Admin • DMs disabled',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  )
                else
                  ElevatedButton(
                    onPressed: () {
                      Dlg56SayHiDialog.show(
                        context,
                        recipientId: member.userId,
                        recipientName: member.user.name,
                        avatarUrl: member.user.avatarUrl,
                        role: member.user.role,
                        city: community.city,
                      );
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 8,
                      ),
                      shape: const StadiumBorder(),
                      elevation: 0,
                      minimumSize: const Size(0, 34),
                    ),
                    child: const Text(
                      '👋 Say Hi',
                      style: TextStyle(fontWeight: FontWeight.w900, fontSize: 11),
                    ),
                  ),
            ],
          ),
          if (member.requestNote != null && member.requestNote!.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              'Note: ${member.requestNote}',
              style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
            ),
          ],
          if (community.canModerate && !isSelf) ...[
            const SizedBox(height: 8),
            Row(
              children: [
                if (member.status == CommunityMemberStatus.pending) ...[
                  ElevatedButton(
                    onPressed: () => _decide(key, member, action: 'APPROVE'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.success,
                      foregroundColor: Colors.white,
                      minimumSize: const Size(0, 28),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                    ),
                    child: const Text(
                      'Approve',
                      style: TextStyle(fontSize: 11),
                    ),
                  ),
                  const SizedBox(width: 8),
                  OutlinedButton(
                    onPressed: () => _decide(
                      key,
                      member,
                      action: 'REJECT',
                      reason: 'Membership request declined by moderator',
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.error,
                      minimumSize: const Size(0, 28),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                    ),
                    child: const Text('Reject', style: TextStyle(fontSize: 11)),
                  ),
                ] else if (member.status == CommunityMemberStatus.banned) ...[
                  OutlinedButton(
                    onPressed: () => _decide(
                      key,
                      member,
                      action: 'UNBAN',
                      reason: 'Ban lifted by moderator',
                    ),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(0, 28),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                    ),
                    child: const Text('Unban', style: TextStyle(fontSize: 11)),
                  ),
                ] else if (member.status == CommunityMemberStatus.active) ...[
                  if (community.viewerRole ==
                      CommunityMemberRole.communityAdmin)
                    TextButton(
                      onPressed: () => _decide(
                        key,
                        member,
                        action: 'SET_ROLE',
                        role: member.role == CommunityMemberRole.moderator
                            ? CommunityMemberRole.member
                            : CommunityMemberRole.moderator,
                        reason: 'Community role updated',
                      ),
                      child: Text(
                        member.role == CommunityMemberRole.moderator
                            ? 'Demote to Member'
                            : 'Make Moderator',
                        style: const TextStyle(fontSize: 11),
                      ),
                    ),
                  TextButton(
                    onPressed: () => _decide(
                      key,
                      member,
                      action: 'BAN',
                      reason: 'Removed by community moderator',
                    ),
                    child: const Text(
                      'Ban',
                      style: TextStyle(fontSize: 11, color: AppColors.error),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ],
      ),
    );
  }
}
