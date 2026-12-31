import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/config/feature_flags.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../reviews/presentation/widgets/public_reviews_section.dart';
import '../../../chat/presentation/bottom_sheets/dlg_send_message_request_sheet.dart';
import '../../../chat/presentation/controllers/chat_controllers.dart';
import '../../../settings/presentation/controllers/settings_controllers.dart';
import '../../domain/entities/discovery_entities.dart';
import '../bottom_sheets/d11_profile_more_options_sheet.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/follow_connect_buttons.dart';
import 'd09_creator_public_profile_screen.dart';

/// D10: Public Profile — Brand View
class D10BrandPublicProfileScreen extends ConsumerStatefulWidget {
  final String brandId;
  final VoidCallback? onBack;

  const D10BrandPublicProfileScreen({
    super.key,
    required this.brandId,
    this.onBack,
  });

  @override
  ConsumerState<D10BrandPublicProfileScreen> createState() =>
      _D10BrandPublicProfileScreenState();
}

class _D10BrandPublicProfileScreenState
    extends ConsumerState<D10BrandPublicProfileScreen> {
  int _selectedTab = 0; // 0 = Briefs, 1 = About, 2 = Reviews
  bool? _localSavedOverride;
  bool _isSavingBookmark = false;

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(publicProfileProvider(widget.brandId));
    final savedIds = ref.watch(savedCreatorIdsProvider);
    final blockedIds = ref.watch(blockedUserIdsProvider);
    ref.watch(blockedUsersProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: profileAsync.when(
        data: (profile) {
          if (profile.role.toUpperCase() != 'BRAND') {
            return D09CreatorPublicProfileScreen(
              profileId: widget.brandId,
              onBack: widget.onBack,
            );
          }
          final targetUserId =
              profile.userId.isNotEmpty ? profile.userId : profile.id;
          final isSaved =
              _localSavedOverride ?? (profile.isSaved || savedIds.contains(targetUserId));
          return _buildBrandProfileBody(
            context,
            profile,
            targetUserId: targetUserId,
            isSaved: isSaved,
            isBlocked: blockedIds.contains(targetUserId),
          );
        },
        loading: () => const Center(
          child: CircularProgressIndicator(color: AppColors.textPrimary),
        ),
        error: (err, _) => SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.business_outlined,
                    size: 44,
                    color: AppColors.textMuted,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Could not load brand profile',
                    style: AppTypography.headingMedium().copyWith(fontSize: 17),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    err.toString(),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 12.5,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      OutlinedButton(
                        onPressed:
                            widget.onBack ?? () => Navigator.pop(context),
                        child: const Text('Back'),
                      ),
                      const SizedBox(width: 10),
                      ElevatedButton(
                        onPressed: () =>
                            ref.invalidate(publicProfileProvider(widget.brandId)),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                        ),
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildBrandProfileBody(
    BuildContext context,
    PublicProfileModel profile, {
    required String targetUserId,
    required bool isSaved,
    required bool isBlocked,
  }) {
    String authUserId = '';
    try {
      authUserId = Supabase.instance.client.auth.currentUser?.id ?? '';
    } catch (_) {}
    final isOwnProfile = widget.brandId == 'self' ||
        widget.brandId == 'me' ||
        isCurrentUserId(targetUserId) ||
        (authUserId.isNotEmpty &&
            (profile.userId == authUserId || profile.id == authUserId));
    final followOverride = ref.watch(followStateProvider)[targetUserId];
    final effectiveIsFollowing =
        followOverride?.isFollowing ?? profile.isFollowing;
    final effectiveFollowersCount =
        followOverride?.followersCount ?? profile.followersCountValue;
    final effectiveFollowingCount =
        followOverride?.followingCount ?? profile.followingCountValue;
    final effectiveFollowersText = effectiveFollowersCount != null
        ? (effectiveFollowersCount >= 1000
            ? ProfileCardModel.formatFollowersCompact(effectiveFollowersCount)
            : '$effectiveFollowersCount')
        : (profile.hasFollowerCount ? profile.followersCount : '0');
    final subtitle = <String>[
      if (profile.category.isNotEmpty) profile.category,
      if (profile.city.isNotEmpty) profile.city,
    ].join(' · ');

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Column(
        children: [
          Expanded(
            child: CustomScrollView(
              slivers: [
                // Dark Obsidian Cover Header matching HTML D10 + Overlapping Logo
                SliverToBoxAdapter(
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(bottom: 36),
                        child: SizedBox(
                          height: 146 + MediaQuery.paddingOf(context).top,
                          width: double.infinity,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                            if (profile.coverUrl.trim().isNotEmpty)
                              SafeImage(
                                url: profile.coverUrl,
                                fit: BoxFit.cover,
                              )
                            else
                              const _DefaultAgencyBrandBanner(),
                            Container(
                              color: Colors.black.withValues(alpha: 0.25),
                            ),
                          ],
                        ),
                      ),
                    ),
                      SafeArea(
                        bottom: false,
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              _DarkCircleButton(
                                icon: Icons.arrow_back_rounded,
                                tooltip: 'Back',
                                onTap: widget.onBack ??
                                    () => Navigator.pop(context),
                              ),
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  _DarkCircleButton(
                                    icon: Icons.share_outlined,
                                    tooltip: 'Share Brand Profile',
                                    onTap: () => PopDialogs.showShareProfileSheet(
                                      context,
                                      name: profile.name,
                                      handle: profile.handle,
                                      profileId: targetUserId,
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  _DarkCircleButton(
                                    icon: Icons.more_horiz_rounded,
                                    tooltip: 'More options',
                                    onTap: () => D11ProfileMoreOptionsSheet.show(
                                      context,
                                      userName: profile.name,
                                      userHandle: profile.handle,
                                      userId: targetUserId,
                                      isOwnProfile: isOwnProfile,
                                      isSaved: isSaved,
                                      isBlocked: isBlocked,
                                      onSavedChanged: (saved) {
                                        setState(() => _localSavedOverride = saved);
                                        final current = ref
                                            .read(savedCreatorIdsProvider);
                                        ref
                                            .read(
                                              savedCreatorIdsProvider.notifier,
                                            )
                                            .state = saved
                                            ? {...current, targetUserId}
                                            : current
                                                .where(
                                                  (id) => id != targetUserId,
                                                )
                                                .toSet();
                                      },
                                      onUserBlocked: () async {
                                        final ok = await ref
                                            .read(moduleDDataSourceProvider)
                                            .blockUser(targetUserId);
                                        if (!context.mounted) return;
                                        if (!ok) {
                                          ScaffoldMessenger.of(context)
                                              .showSnackBar(
                                            const SnackBar(
                                              content: Text(
                                                'Could not block brand right now.',
                                              ),
                                            ),
                                          );
                                          return;
                                        }
                                        ref
                                            .read(
                                              discoveryFeedProvider.notifier,
                                            )
                                            .removeProfile(targetUserId);
                                        final currentBlocked =
                                            ref.read(blockedUserIdsProvider);
                                        ref
                                            .read(
                                              blockedUserIdsProvider.notifier,
                                            )
                                            .state = {
                                          ...currentBlocked,
                                          targetUserId,
                                        };
                                        ref.read(blockSyncRevisionProvider.notifier).state++;
                                        ref.invalidate(recommendationsProvider);
                                        ref.invalidate(blockedUsersProvider);
                                        ref.invalidate(conversationsProvider);
                                        Navigator.pop(context);
                                        ScaffoldMessenger.of(context)
                                            .showSnackBar(
                                          SnackBar(
                                            content: Text(
                                              'Blocked ${profile.name}.',
                                            ),
                                          ),
                                        );
                                      },
                                      onUserUnblocked: () async {
                                        final ok = await ref
                                            .read(moduleDDataSourceProvider)
                                            .unblockUser(targetUserId);
                                        if (!context.mounted) return;
                                        if (!ok) {
                                          ScaffoldMessenger.of(context)
                                              .showSnackBar(
                                            const SnackBar(
                                              content: Text(
                                                'Could not unblock brand right now.',
                                              ),
                                            ),
                                          );
                                          return;
                                        }
                                        final nextBlocked = Set<String>.from(
                                          ref.read(blockedUserIdsProvider),
                                        )..remove(targetUserId);
                                        ref
                                            .read(
                                              blockedUserIdsProvider.notifier,
                                            )
                                            .state = nextBlocked;
                                        ref.read(blockSyncRevisionProvider.notifier).state++;
                                        ref.invalidate(recommendationsProvider);
                                        ref.invalidate(blockedUsersProvider);
                                        ref.invalidate(conversationsProvider);
                                        ref.invalidate(publicProfileProvider(widget.brandId));
                                        ScaffoldMessenger.of(context)
                                            .showSnackBar(
                                          SnackBar(
                                            content: Text(
                                              'Unblocked ${profile.name}.',
                                            ),
                                          ),
                                        );
                                      },
                                      onReportSubmitted: (reason, details) {
                                        return ref
                                            .read(moduleDDataSourceProvider)
                                            .reportUser(
                                              targetUserId,
                                              reason,
                                              details.isEmpty
                                                  ? 'Reported for $reason via brand profile'
                                                  : details,
                                            );
                                      },
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                      if (profile.isVerified)
                        Positioned(
                          right: 16,
                          bottom: 48,
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.primary,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'Brand Verified ✓',
                              style: TextStyle(
                                color: AppColors.textPrimary,
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ),
                      Positioned(
                        left: 16,
                        right: 16,
                        bottom: 0,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(3),
                              decoration: const BoxDecoration(
                                color: AppColors.backgroundPrimary,
                                shape: BoxShape.circle,
                              ),
                              child: CreatorAvatarImage(
                                imageUrl: profile.avatarUrl,
                                name: profile.name,
                                size: 72,
                                borderRadius: 999,
                                backgroundColor: AppColors.textPrimary,
                                foregroundColor: AppColors.primary,
                                borderColor: AppColors.textPrimary,
                                borderWidth: 2.5,
                              ),
                            ),
                            if ((profile.companySize ?? '').isNotEmpty)
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 5,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.successBg,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: AppColors.success.withValues(
                                      alpha: 0.35,
                                    ),
                                  ),
                                ),
                                child: Text(
                                  'Team · ${profile.companySize}',
                                  style: const TextStyle(
                                    color: AppColors.success,
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                // Brand Identity + 3-Stat Bento
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Text(
                                profile.name,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: AppTypography.headingLarge().copyWith(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                            ),
                            if (!isOwnProfile) ...[
                              const SizedBox(width: 8),
                              FollowButton(
                                state: effectiveIsFollowing
                                    ? FollowButtonState.following
                                    : FollowButtonState.follow,
                                isSupported: true,
                                isOwnProfile: isOwnProfile,
                                targetName: profile.name,
                                compact: true,
                                onFollow: () => _handleFollowToggle(
                                  context,
                                  targetUserId: targetUserId,
                                  isFollowing: false,
                                  followersCount: effectiveFollowersCount ?? 0,
                                  followingCount: effectiveFollowingCount,
                                ),
                                onUnfollow: () => _handleFollowToggle(
                                  context,
                                  targetUserId: targetUserId,
                                  isFollowing: true,
                                  followersCount: effectiveFollowersCount ?? 0,
                                  followingCount: effectiveFollowingCount,
                                ),
                              ),
                            ],
                          ],
                        ),
                              if (subtitle.isNotEmpty) ...[
                                const SizedBox(height: 3),
                                Text(
                                  subtitle,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: AppColors.textSecondary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                              const SizedBox(height: 14),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 12,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.surface,
                                  borderRadius: BorderRadius.circular(18),
                                  border: Border.all(
                                    color: AppColors.border,
                                    width: 1.5,
                                  ),
                                ),
                                child: Row(
                                  children: [
                                    _BrandStatBox(
                                      value: effectiveFollowersText,
                                      label: 'FOLLOWERS',
                                      onTap: () => _openFollowListSheet(
                                        context,
                                        targetUserId: targetUserId,
                                        title: 'Followers',
                                        followers: true,
                                      ),
                                    ),
                                    if (effectiveFollowingCount != null) ...[
                                      _BrandStatDivider(),
                                      _BrandStatBox(
                                        value: '$effectiveFollowingCount',
                                        label: 'FOLLOWING',
                                        onTap: () => _openFollowListSheet(
                                          context,
                                          targetUserId: targetUserId,
                                          title: 'Following',
                                          followers: false,
                                        ),
                                      ),
                                    ],
                                    _BrandStatDivider(),
                                    _BrandStatBox(
                                      value: profile.reviewCount > 0
                                          ? '${profile.rating.toStringAsFixed(1)} ★'
                                          : 'New',
                                      label: profile.reviewCount > 0
                                          ? '${profile.reviewCount} REVIEWS'
                                          : 'RATING',
                                    ),
                                    _BrandStatDivider(),
                                    _BrandStatBox(
                                      value: '${profile.activeBriefs.length}',
                                      label: 'OPEN BRIEFS',
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                // Segmented Tabs: Briefs (N) | About | Reviews
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Container(
                      decoration: const BoxDecoration(
                        border: Border(
                          bottom: BorderSide(color: AppColors.divider),
                        ),
                      ),
                      child: Row(
                        children: [
                          _BrandTabButton(
                            label: 'Briefs (${profile.activeBriefs.length})',
                            selected: _selectedTab == 0,
                            onTap: () => setState(() => _selectedTab = 0),
                          ),
                          _BrandTabButton(
                            label: 'About',
                            selected: _selectedTab == 1,
                            onTap: () => setState(() => _selectedTab = 1),
                          ),
                          if (FeatureFlags.enablePeerReviews)
                            _BrandTabButton(
                              label: profile.reviewCount > 0
                                  ? 'Reviews (${profile.reviewCount})'
                                  : 'Reviews',
                              selected: _selectedTab == 2,
                              onTap: () => setState(() => _selectedTab = 2),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),

                // Tab Body
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
                    child: switch (_selectedTab) {
                      0 => _buildBriefsTab(context, profile),
                      1 => _buildAboutTab(profile),
                      _ => FeatureFlags.enablePeerReviews
                          ? PublicReviewsSection(
                              targetUserId: targetUserId,
                              emptyLabel: 'No creator reviews recorded yet.',
                              currentUserId: authUserId,
                            )
                          : _buildBriefsTab(context, profile),
                    },
                  ),
                ),
              ],
            ),
          ),

          // Sticky Bottom Bar
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
              decoration: const BoxDecoration(
                color: AppColors.surface,
                border: Border(top: BorderSide(color: AppColors.border)),
              ),
              child: isOwnProfile
                  ? SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: () =>
                            Navigator.pushNamed(context, '/profile/completion'),
                        icon: const Icon(Icons.edit_outlined, size: 18),
                        label: const Text(
                          'Edit Brand Profile',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(0, 48),
                          shape: const StadiumBorder(),
                        ),
                      ),
                    )
                  : isBlocked
                      ? Row(
                          children: [
                            Expanded(
                              child: Text(
                                'You blocked ${profile.name}. Messaging & saving are disabled.',
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            OutlinedButton(
                              onPressed: () async {
                                final ok = await ref
                                    .read(moduleDDataSourceProvider)
                                    .unblockUser(targetUserId);
                                if (!context.mounted) return;
                                if (!ok) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(
                                      content: Text(
                                        'Could not unblock brand right now.',
                                      ),
                                    ),
                                  );
                                  return;
                                }
                                final nextBlocked = Set<String>.from(
                                  ref.read(blockedUserIdsProvider),
                                )..remove(targetUserId);
                                ref.read(blockedUserIdsProvider.notifier).state =
                                    nextBlocked;
                                ref
                                    .read(blockSyncRevisionProvider.notifier)
                                    .state++;
                                ref.invalidate(blockedUsersProvider);
                                ref.invalidate(conversationsProvider);
                                ref.invalidate(
                                  publicProfileProvider(widget.brandId),
                                );
                              },
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.textPrimary,
                                minimumSize: const Size(0, 44),
                                side: const BorderSide(
                                  color: AppColors.textPrimary,
                                  width: 1.4,
                                ),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text(
                                'Unblock',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ],
                        )
                      : Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () =>
                                _handleMessage(context, profile, targetUserId),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: AppColors.textPrimary,
                              minimumSize: const Size(0, 48),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 12,
                              ),
                              side: const BorderSide(
                                color: AppColors.textPrimary,
                                width: 1.5,
                              ),
                              shape: const StadiumBorder(),
                            ),
                            child: const Text(
                              'Message',
                              maxLines: 1,
                              softWrap: false,
                              style: TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 13.5,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          flex: 2,
                          child: ElevatedButton(
                            onPressed: _isSavingBookmark
                                ? null
                                : () => _toggleSaveBrand(
                                      context,
                                      profile,
                                      targetUserId,
                                      isSaved,
                                    ),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: isSaved
                                  ? AppColors.backgroundSecondary
                                  : AppColors.textPrimary,
                              foregroundColor: isSaved
                                  ? AppColors.textPrimary
                                  : AppColors.primary,
                              elevation: 0,
                              minimumSize: const Size(0, 48),
                              shape: const StadiumBorder(),
                            ),
                            child: Text(
                              isSaved ? 'Saved ✓' : 'Save Brand',
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 13.5,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBriefsTab(BuildContext context, PublicProfileModel profile) {
    if (profile.activeBriefs.isEmpty) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 16),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: AppColors.border),
        ),
        child: const Center(
          child: Text(
            'No open paid briefs right now.',
            style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
          ),
        ),
      );
    }

    return Column(
      children: profile.activeBriefs.map((brief) {
        final applicantLabel = brief.applicantsCount >= 0
            ? '${brief.applicantsCount} Applied'
            : 'Open Brief';
        return Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.border, width: 1.5),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      brief.title,
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 14.5,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                  if (brief.deadline.isNotEmpty) ...[
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.tintWarm,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Text(
                        brief.deadline,
                        style: const TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.gold,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (brief.deliverableType.isNotEmpty)
                    Text(
                      brief.deliverableType,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.tintSand,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Text(
                      applicantLabel,
                      style: const TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    brief.budgetLabel.isNotEmpty ? brief.budgetLabel : 'Open budget',
                    style: const TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 15,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  ElevatedButton(
                    onPressed: brief.id.isEmpty
                        ? null
                        : () => Navigator.pushNamed(
                              context,
                              '/campaigns/brief-detail',
                              arguments: brief.id,
                            ),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      elevation: 0,
                      shape: const StadiumBorder(),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 8,
                      ),
                      minimumSize: const Size(0, 38),
                    ),
                    child: const Text(
                      'View & Apply →',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      }).toList(),
    );
  }

  Widget _buildAboutTab(PublicProfileModel profile) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'About ${profile.name}',
            style: AppTypography.headingMedium().copyWith(fontSize: 15),
          ),
          const SizedBox(height: 8),
          Text(
            profile.bio.isNotEmpty
                ? profile.bio
                : 'No brand description provided yet.',
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 13.5,
              color: AppColors.textSecondary,
              height: 1.5,
            ),
          ),
          if ((profile.websiteUrl ?? '').isNotEmpty) ...[
            const SizedBox(height: 14),
            const Text(
              'Website',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                color: AppColors.textMuted,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              profile.websiteUrl ?? '',
              style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Future<void> _toggleSaveBrand(
    BuildContext context,
    PublicProfileModel profile,
    String targetUserId,
    bool currentlySaved,
  ) async {
    setState(() => _isSavingBookmark = true);
    final ds = ref.read(moduleDDataSourceProvider);
    final nextSaved = !currentlySaved;
    final ok = nextSaved
        ? await ds.saveCreator(targetUserId)
        : await ds.unsaveCreator(targetUserId);
    if (!mounted) return;
    setState(() => _isSavingBookmark = false);
    if (!context.mounted) return;

    if (!ok) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not save brand right now. Please try again.'),
        ),
      );
      return;
    }

    setState(() => _localSavedOverride = nextSaved);
    final current = ref.read(savedCreatorIdsProvider);
    ref.read(savedCreatorIdsProvider.notifier).state = nextSaved
        ? {...current, targetUserId}
        : current.where((id) => id != targetUserId).toSet();

    if (nextSaved) {
      PopDialogs.showProfileSavedDialog(context, handle: profile.handle);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Removed ${profile.name} from shortlist')),
      );
    }
  }

  Future<void> _handleMessage(
    BuildContext context,
    PublicProfileModel profile,
    String targetUserId,
  ) async {
    final authUserId =
        await AuthLocalDataSource().getAuthoritativeBackendUserId() ??
        await AuthLocalDataSource().getCurrentUserId() ??
        Supabase.instance.client.auth.currentUser?.id ??
        '';
    if (authUserId.isNotEmpty && targetUserId == authUserId) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Self-messaging is strictly prohibited.'),
          ),
        );
      }
      return;
    }

    try {
      final chatRepo = ref.read(chatRepositoryProvider);
      final conv = await chatRepo.createOrGetDirectConversation(targetUserId);
      if (context.mounted) {
        Navigator.pushNamed(context, '/chat', arguments: conv.id);
      }
    } catch (e) {
      if (!context.mounted) return;
      final lower = e.toString().toLowerCase();
      if (lower.contains('blocked') || lower.contains('declined')) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString().split('\n').first),
            backgroundColor: AppColors.error,
          ),
        );
        return;
      }
      DlgSendMessageRequestSheet.show(
        context,
        recipientId: targetUserId,
        recipientName: profile.name,
        recipientHandle: profile.handle,
        recipientAvatar: profile.avatarUrl,
        recipientRole: 'BRAND',
        isVerified: profile.isVerified,
      );
    }
  }

  Future<void> _handleFollowToggle(
    BuildContext context, {
    required String targetUserId,
    required bool isFollowing,
    int? followersCount,
    int? followingCount,
  }) async {
    final res = await ref.read(followStateProvider.notifier).toggleFollow(
          targetUserId: targetUserId,
          currentFollowing: isFollowing,
          currentFollowersCount: followersCount,
          currentFollowingCount: followingCount,
        );
    if (!context.mounted) return;
    if (!res.ok && (res.errorMessage?.isNotEmpty ?? false)) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res.errorMessage!),
          backgroundColor: AppColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  void _openFollowListSheet(
    BuildContext context, {
    required String targetUserId,
    required String title,
    required bool followers,
  }) {
    final ds = ref.read(moduleDDataSourceProvider);
    FollowUsersSheet.show(
      context,
      title: title,
      loadPage: (cursor) => followers
          ? ds.getFollowers(targetUserId, cursor: cursor)
          : ds.getFollowing(targetUserId, cursor: cursor),
      onSelectUser: (user) {
        if (user.userId.isEmpty) return;
        Navigator.pushNamed(
          context,
          '/profile/detail',
          arguments: {'id': user.userId, 'role': user.role},
        );
      },
    );
  }
}

class _DarkCircleButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  const _DarkCircleButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white.withValues(alpha: 0.14),
      shape: CircleBorder(
        side: BorderSide(color: Colors.white.withValues(alpha: 0.22)),
      ),
      child: IconButton(
        onPressed: onTap,
        tooltip: tooltip,
        constraints: const BoxConstraints(minWidth: 40, minHeight: 40),
        icon: Icon(icon, size: 19, color: Colors.white),
      ),
    );
  }
}

class _BrandStatBox extends StatelessWidget {
  final String value;
  final String label;
  final VoidCallback? onTap;

  const _BrandStatBox({required this.value, required this.label, this.onTap});

  @override
  Widget build(BuildContext context) {
    final content = Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          value,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontWeight: FontWeight.w900,
            fontSize: 14,
            color: AppColors.textPrimary,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 9,
            fontWeight: FontWeight.w800,
            color: AppColors.textMuted,
          ),
        ),
      ],
    );
    return Expanded(
      child: onTap == null
          ? content
          : InkWell(
              onTap: onTap,
              borderRadius: BorderRadius.circular(10),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: content,
              ),
            ),
    );
  }
}

class _BrandStatDivider extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(width: 1, height: 24, color: AppColors.border);
  }
}

class _BrandTabButton extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _BrandTabButton({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(
            border: Border(
              bottom: BorderSide(
                color: selected ? AppColors.textPrimary : Colors.transparent,
                width: 2.5,
              ),
            ),
          ),
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 13,
              fontWeight: selected ? FontWeight.w900 : FontWeight.w700,
              color: selected ? AppColors.textPrimary : AppColors.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}

/// Architectural warm-charcoal, muted gold, and cream fallback company cover
/// banner used strictly when a brand has not uploaded a custom coverUrl.
class _DefaultAgencyBrandBanner extends StatelessWidget {
  const _DefaultAgencyBrandBanner();

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [
            Color(0xFF14110F),
            Color(0xFF211C17),
            Color(0xFF2B2319),
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: CustomPaint(
        painter: _AgencyBannerPainter(),
      ),
    );
  }
}

class _AgencyBannerPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final goldGlow = Paint()
      ..shader = RadialGradient(
        colors: [
          const Color(0xFFFFD64A).withValues(alpha: 0.22),
          const Color(0xFFD4AF37).withValues(alpha: 0.06),
          Colors.transparent,
        ],
      ).createShader(
        Rect.fromCircle(
          center: Offset(size.width * 0.84, size.height * 0.28),
          radius: size.width * 0.45,
        ),
      );
    canvas.drawRect(Offset.zero & size, goldGlow);

    final creamGlow = Paint()
      ..shader = RadialGradient(
        colors: [
          const Color(0xFFFAF6EF).withValues(alpha: 0.12),
          Colors.transparent,
        ],
      ).createShader(
        Rect.fromCircle(
          center: Offset(size.width * 0.20, size.height * 0.85),
          radius: size.width * 0.40,
        ),
      );
    canvas.drawRect(Offset.zero & size, creamGlow);

    final archPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.2
      ..color = const Color(0xFFFFD64A).withValues(alpha: 0.18);

    canvas.drawCircle(
      Offset(size.width * 0.84, size.height * 0.30),
      size.height * 0.48,
      archPaint,
    );
    canvas.drawCircle(
      Offset(size.width * 0.84, size.height * 0.30),
      size.height * 0.72,
      archPaint,
    );

    final diagPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.0
      ..color = const Color(0xFFFAF6EF).withValues(alpha: 0.08);
    canvas.drawLine(
      Offset(size.width * 0.35, 0),
      Offset(size.width * 0.62, size.height),
      diagPaint,
    );
    canvas.drawLine(
      Offset(size.width * 0.48, 0),
      Offset(size.width * 0.75, size.height),
      diagPaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
