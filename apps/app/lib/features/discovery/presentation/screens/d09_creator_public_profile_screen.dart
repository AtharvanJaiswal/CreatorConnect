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
import '../../../portfolio/presentation/screens/f06_portfolio_item_detail_screen.dart';
import '../../../portfolio/presentation/screens/f08_public_portfolio_showcase_screen.dart';
import '../../domain/entities/discovery_entities.dart';
import '../bottom_sheets/d11_profile_more_options_sheet.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';
import '../widgets/follow_connect_buttons.dart';
import 'd10_brand_public_profile_screen.dart';

/// D09: Public Profile — Creator / Pro Peer View
class D09CreatorPublicProfileScreen extends ConsumerStatefulWidget {
  final String profileId;
  final VoidCallback? onBack;
  final String? matchSummaryBadge;
  final List<String> matchSummaryReasons;

  const D09CreatorPublicProfileScreen({
    super.key,
    required this.profileId,
    this.onBack,
    this.matchSummaryBadge,
    this.matchSummaryReasons = const [],
  });

  @override
  ConsumerState<D09CreatorPublicProfileScreen> createState() =>
      _D09CreatorPublicProfileScreenState();
}

class _D09CreatorPublicProfileScreenState
    extends ConsumerState<D09CreatorPublicProfileScreen> {
  int _selectedTab = 0; // 0 = Overview, 1 = Portfolio, 2 = Reviews
  bool? _localSavedOverride;

  @override
  Widget build(BuildContext context) {
    final profileAsync = ref.watch(publicProfileProvider(widget.profileId));
    final remainingQuota = ref.watch(connectionQuotaProvider);
    final requestedIds = ref.watch(requestedConnectionIdsProvider);
    final savedIds = ref.watch(savedCreatorIdsProvider);
    final blockedIds = ref.watch(blockedUserIdsProvider);
    // Warm authoritative block list so Unblock/Block state stays in sync with Settings & Chat.
    ref.watch(blockedUsersProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: profileAsync.when(
        data: (profile) {
          if (profile.role.toUpperCase() == 'BRAND') {
            return D10BrandPublicProfileScreen(
              brandId: widget.profileId,
              onBack: widget.onBack,
            );
          }
          final targetUserId =
              profile.userId.isNotEmpty ? profile.userId : profile.id;
          final isSaved =
              _localSavedOverride ?? (profile.isSaved || savedIds.contains(targetUserId));
          final isRequested = profile.isConnectionRequested ||
              requestedIds.contains(targetUserId);
          return _buildProfileBody(
            context,
            profile,
            remainingQuota,
            isSaved: isSaved,
            isRequested: isRequested,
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
                    Icons.person_off_outlined,
                    size: 44,
                    color: AppColors.textMuted,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    'Could not load profile',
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
                  const SizedBox(height: 16),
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
                        onPressed: () => ref.invalidate(
                          publicProfileProvider(widget.profileId),
                        ),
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

  Widget _buildProfileBody(
    BuildContext context,
    PublicProfileModel profile,
    int remainingQuota, {
    required bool isSaved,
    required bool isRequested,
    required bool isBlocked,
  }) {
    final targetUserId = profile.userId.isNotEmpty ? profile.userId : profile.id;
    String authUserId = '';
    try {
      authUserId = Supabase.instance.client.auth.currentUser?.id ?? '';
    } catch (_) {}
    final isOwnProfile = widget.profileId == 'self' ||
        widget.profileId == 'me' ||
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

    final hasCover = profile.coverUrl.trim().isNotEmpty;
    final subtitle = <String>[
      if (profile.category.isNotEmpty) profile.category,
      if (profile.handle.isNotEmpty) profile.handle,
    ].join(' · ');

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: hasCover ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: Column(
        children: [
          Expanded(
            child: CustomScrollView(
              slivers: [
                // Top Cover / Editorial Header Banner + Safe Overlay Controls + Overlapping Avatar
                SliverToBoxAdapter(
                  child: Stack(
                    clipBehavior: Clip.none,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(bottom: 36),
                        child: SizedBox(
                          height: 148 + MediaQuery.paddingOf(context).top,
                          width: double.infinity,
                          child: hasCover
                              ? Stack(
                                  fit: StackFit.expand,
                                  children: [
                                    SafeImage(
                                      url: profile.coverUrl,
                                      fit: BoxFit.cover,
                                    ),
                                    Container(
                                      color: Colors.black.withValues(alpha: 0.22),
                                    ),
                                  ],
                                )
                              : Container(
                                  decoration: const BoxDecoration(
                                    gradient: LinearGradient(
                                      colors: [
                                        Color(0xFFEFE8DA),
                                        Color(0xFFE5DCCB),
                                      ],
                                      begin: Alignment.topLeft,
                                      end: Alignment.bottomRight,
                                    ),
                                    border: Border(
                                      bottom: BorderSide(color: AppColors.border),
                                    ),
                                  ),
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
                              _CircleHeaderButton(
                                icon: Icons.arrow_back_rounded,
                                tooltip: 'Back',
                                onTap: widget.onBack ??
                                    () => Navigator.pop(context),
                              ),
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  _CircleHeaderButton(
                                    icon: Icons.share_outlined,
                                    tooltip: 'Share Profile',
                                    onTap: () => PopDialogs.showShareProfileSheet(
                                      context,
                                      name: profile.name,
                                      handle: profile.handle,
                                      profileId: targetUserId,
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  _CircleHeaderButton(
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
                                                'Could not block user right now. Please try again.',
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
                                                'Could not unblock user right now. Please try again.',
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
                                        ref.invalidate(publicProfileProvider(widget.profileId));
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
                                                  ? 'Reported for $reason via profile options'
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
                              color: AppColors.textPrimary,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'Verified Creator ✓',
                              style: TextStyle(
                                color: AppColors.primary,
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
                              ),
                            ),
                            if (profile.isAvailable)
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
                                child: const Text(
                                  'Open to Collab',
                                  style: TextStyle(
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

                // Identity + Follow State + 4-stat Bento Grid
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
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: AppColors.textSecondary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                              if (profile.city.isNotEmpty) ...[
                                const SizedBox(height: 4),
                                Row(
                                  children: [
                                    const Icon(
                                      Icons.location_on_outlined,
                                      size: 14,
                                      color: AppColors.textMuted,
                                    ),
                                    const SizedBox(width: 4),
                                    Flexible(
                                      child: Text(
                                        profile.city,
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: AppColors.textMuted,
                                          fontWeight: FontWeight.w600,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                              const SizedBox(height: 14),
                              if (widget.matchSummaryReasons.isNotEmpty ||
                                  (widget.matchSummaryBadge != null &&
                                      widget.matchSummaryBadge!.isNotEmpty)) ...[
                                Container(
                                  width: double.infinity,
                                  margin: const EdgeInsets.only(bottom: 14),
                                  padding: const EdgeInsets.all(13),
                                  decoration: BoxDecoration(
                                    gradient: const LinearGradient(
                                      colors: [
                                        Color(0xFFFFFDF5),
                                        Color(0xFFF2ECFD),
                                      ],
                                    ),
                                    borderRadius: BorderRadius.circular(18),
                                    border: Border.all(
                                      color: AppColors.secondary,
                                    ),
                                  ),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        mainAxisAlignment:
                                            MainAxisAlignment.spaceBetween,
                                        children: [
                                          const Text(
                                            '✦ MATCH SUMMARY',
                                            style: TextStyle(
                                              fontSize: 10.5,
                                              fontWeight: FontWeight.w800,
                                              color: Color(0xFF4A377D),
                                            ),
                                          ),
                                          if (widget.matchSummaryBadge != null)
                                            Container(
                                              padding:
                                                  const EdgeInsets.symmetric(
                                                horizontal: 8,
                                                vertical: 3,
                                              ),
                                              decoration: BoxDecoration(
                                                color: AppColors.primary,
                                                borderRadius:
                                                    BorderRadius.circular(999),
                                              ),
                                              child: Text(
                                                widget.matchSummaryBadge!,
                                                style: const TextStyle(
                                                  fontSize: 10.5,
                                                  fontWeight: FontWeight.w800,
                                                  color: AppColors.textPrimary,
                                                ),
                                              ),
                                            ),
                                        ],
                                      ),
                                      const SizedBox(height: 6),
                                      ...widget.matchSummaryReasons
                                          .take(4)
                                          .map(
                                            (r) => Padding(
                                              padding: const EdgeInsets.only(
                                                bottom: 3,
                                              ),
                                              child: Text(
                                                r.startsWith('Note:')
                                                    ? '⚠ $r'
                                                    : '✓ $r',
                                                style: TextStyle(
                                                  fontSize: 12,
                                                  color: r.startsWith('Note:')
                                                      ? AppColors.textSecondary
                                                      : AppColors.textPrimary,
                                                ),
                                              ),
                                            ),
                                          ),
                                    ],
                                  ),
                                ),
                              ],
                              // 4-Stat Bento Row (responsive across 320-430dp)
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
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
                                    _BentoMetric(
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
                                      _BentoDivider(),
                                      _BentoMetric(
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
                                    _BentoDivider(),
                                    _BentoMetric(
                                      value: profile.reviewCount > 0
                                          ? '${profile.rating.toStringAsFixed(1)} ★'
                                          : 'New',
                                      label: profile.reviewCount > 0
                                          ? '${profile.reviewCount} REV'
                                          : 'RATING',
                                    ),
                                    _BentoDivider(),
                                    _BentoMetric(
                                      value: '${profile.collabsCompleted}',
                                      label: 'COLLABS',
                                    ),
                                    _BentoDivider(),
                                    _BentoMetric(
                                      value: profile.rateDisplay.isNotEmpty
                                          ? profile.rateDisplay
                                          : '—',
                                      label: 'RATE',
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),

                // Segmented Tabs: Overview | Portfolio | Reviews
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
                          _ProfileTabButton(
                            label: 'Overview',
                            selected: _selectedTab == 0,
                            onTap: () => setState(() => _selectedTab = 0),
                          ),
                          _ProfileTabButton(
                            label: profile.portfolioItems.isNotEmpty
                                ? 'Portfolio (${profile.portfolioItems.length})'
                                : 'Portfolio',
                            selected: _selectedTab == 1,
                            onTap: () => setState(() => _selectedTab = 1),
                          ),
                          if (FeatureFlags.enablePeerReviews)
                            _ProfileTabButton(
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

                // Tab Body Content
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 28),
                    child: switch (_selectedTab) {
                      0 => _buildOverviewTab(context, profile, targetUserId),
                      1 => _buildPortfolioTab(context, profile, targetUserId),
                      _ => FeatureFlags.enablePeerReviews
                          ? PublicReviewsSection(
                              targetUserId: targetUserId,
                              emptyLabel: 'No reviews yet for this collaborator.',
                              currentUserId: authUserId,
                            )
                          : _buildOverviewTab(context, profile, targetUserId),
                    },
                  ),
                ),
              ],
            ),
          ),

          // Sticky Bottom Action Bar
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
                          'Edit Profile',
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
                                'You blocked ${profile.name}. Messaging & requests are disabled.',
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
                                        'Could not unblock user right now.',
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
                                  publicProfileProvider(widget.profileId),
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
                            onPressed: isRequested
                                ? null
                                : () => _handleConnect(
                                      context,
                                      profile,
                                      targetUserId,
                                      remainingQuota,
                                    ),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: isRequested
                                  ? AppColors.backgroundSecondary
                                  : AppColors.primary,
                              foregroundColor: AppColors.textPrimary,
                              elevation: 0,
                              minimumSize: const Size(0, 48),
                              shape: const StadiumBorder(),
                            ),
                            child: Text(
                              isRequested ? 'Requested ✓' : 'Connect',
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

  Widget _buildOverviewTab(
    BuildContext context,
    PublicProfileModel profile,
    String targetUserId,
  ) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (profile.bio.isNotEmpty) ...[
          Text(
            'About',
            style: AppTypography.headingMedium().copyWith(fontSize: 15),
          ),
          const SizedBox(height: 6),
          Text(
            profile.bio,
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 13.5,
              color: AppColors.textSecondary,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 18),
        ],
        if (profile.skills.isNotEmpty) ...[
          Text(
            'Niches & Skills',
            style: AppTypography.headingMedium().copyWith(fontSize: 15),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: profile.skills.map((skill) {
              return Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(
                  color: AppColors.tintWarm,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: AppColors.border),
                ),
                child: Text(
                  skill,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: 18),
        ],
        if (profile.socialLinks.isNotEmpty) ...[
          Text(
            'Connected Channels',
            style: AppTypography.headingMedium().copyWith(fontSize: 15),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: profile.socialLinks.map((link) {
              final platform =
                  (link['platform'] ?? link['provider'] ?? 'Social').toString();
              final handle = (link['handle'] ?? link['username'] ?? '').toString();
              final label =
                  handle.isNotEmpty ? '$platform · $handle' : platform;
              return Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.verified_outlined,
                      size: 14,
                      color: AppColors.success,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      label,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              );
            }).toList(),
          ),
          const SizedBox(height: 18),
        ],
        if (profile.bio.isEmpty &&
            profile.skills.isEmpty &&
            profile.socialLinks.isEmpty)
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            child: const Text(
              'No overview bio or skills have been added yet.',
              style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
            ),
          ),
        if (profile.portfolioItems.isNotEmpty) ...[
          const SizedBox(height: 6),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Featured Portfolio',
                style: AppTypography.headingMedium().copyWith(fontSize: 15),
              ),
              TextButton(
                onPressed: () => setState(() => _selectedTab = 1),
                child: Text(
                  'See all (${profile.portfolioItems.length}) →',
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 12,
                  ),
                ),
              ),
            ],
          ),
          _portfolioStrip(context, profile, targetUserId),
        ],
      ],
    );
  }

  Widget _buildPortfolioTab(
    BuildContext context,
    PublicProfileModel profile,
    String targetUserId,
  ) {
    if (profile.portfolioItems.isEmpty) {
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
            'No public showcase items published yet.',
            style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
          ),
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              'Showcase (${profile.portfolioItems.length})',
              style: AppTypography.headingMedium().copyWith(fontSize: 15),
            ),
            TextButton(
              onPressed: () {
                Navigator.push(
                  context,
                  MaterialPageRoute(
                    builder: (_) => F08PublicPortfolioShowcaseScreen(
                      creatorIdOrUserId: targetUserId,
                      creatorName: profile.name,
                      creatorAvatarUrl: profile.avatarUrl,
                      creatorRole: profile.role,
                      isVerified: profile.isVerified,
                    ),
                  ),
                );
              },
              child: const Text(
                'Open Full Gallery →',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        _portfolioStrip(context, profile, targetUserId, expandGrid: true),
      ],
    );
  }

  Widget _portfolioStrip(
    BuildContext context,
    PublicProfileModel profile,
    String targetUserId, {
    bool expandGrid = false,
  }) {
    final items =
        expandGrid ? profile.portfolioItems : profile.portfolioItems.take(4).toList();

    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 10,
        mainAxisSpacing: 10,
        childAspectRatio: 1.05,
      ),
      itemCount: items.length,
      itemBuilder: (context, idx) {
        final item = items[idx];
        final itemId = item['id']?.toString() ?? '';
        final itemTitle = item['title']?.toString() ?? 'Portfolio work';
        final clientTag = item['clientAttribution']?.toString() ?? '';
        var mediaUrl = item['mediaUrl']?.toString() ?? '';
        var mediaType = (item['mediaType'] ?? item['type'] ?? '').toString().toUpperCase();

        if (item['media'] is List && (item['media'] as List).isNotEmpty) {
          final firstMedia = (item['media'] as List).first;
          if (firstMedia is Map) {
            final asset = firstMedia['mediaAsset'] is Map
                ? firstMedia['mediaAsset'] as Map
                : firstMedia;
            if (mediaUrl.isEmpty) {
              mediaUrl = asset['thumbnailUrl']?.toString() ??
                  asset['previewUrl']?.toString() ??
                  asset['url']?.toString() ??
                  '';
            }
            if (mediaType.isEmpty) {
              mediaType = (asset['type'] ?? asset['mimeType'] ?? '')
                  .toString()
                  .toUpperCase();
            }
          }
        }
        final isVideo = mediaType.contains('VIDEO');

        return InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: itemId.isEmpty
              ? null
              : () {
                  Navigator.push(
                    context,
                    MaterialPageRoute(
                      builder: (_) => F06PortfolioItemDetailScreen(
                        itemId: itemId,
                        isOwner: isCurrentUserId(targetUserId),
                      ),
                    ),
                  );
                },
          child: Container(
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: AppColors.border),
            ),
            clipBehavior: Clip.antiAlias,
            child: Stack(
              fit: StackFit.expand,
              children: [
                SafeImage(
                  url: mediaUrl,
                  fit: BoxFit.cover,
                  errorWidget: Container(
                    color: AppColors.tintSand,
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(
                          Icons.folder_open_rounded,
                          color: AppColors.textMuted,
                          size: 28,
                        ),
                        const SizedBox(height: 6),
                        Text(
                          itemTitle,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (isVideo)
                  Center(
                    child: Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.55),
                        shape: BoxShape.circle,
                      ),
                      child: const Icon(
                        Icons.play_arrow_rounded,
                        color: Colors.white,
                        size: 24,
                      ),
                    ),
                  ),
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 0,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.bottomCenter,
                        end: Alignment.topCenter,
                        colors: [
                          Colors.black.withValues(alpha: 0.72),
                          Colors.transparent,
                        ],
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(
                          itemTitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        if (clientTag.isNotEmpty)
                          Text(
                            clientTag,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: Colors.white70,
                              fontSize: 10,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Future<void> _handleMessage(
    BuildContext context,
    PublicProfileModel profile,
    String targetUserId,
  ) async {
    final currentUserId =
        await AuthLocalDataSource().getAuthoritativeBackendUserId() ??
        await AuthLocalDataSource().getCurrentUserId() ??
        Supabase.instance.client.auth.currentUser?.id ??
        '';

    if (currentUserId.isNotEmpty && targetUserId == currentUserId) {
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
        recipientRole: profile.role,
        isVerified: profile.isVerified,
      );
    }
  }

  Future<void> _handleConnect(
    BuildContext context,
    PublicProfileModel profile,
    String targetUserId,
    int remainingQuota,
  ) async {
    if (remainingQuota <= 0) {
      PopDialogs.showQuotaPaywall(context);
      return;
    }

    final result = await ref
        .read(connectionQuotaProvider.notifier)
        .requestConnectionWithResult(targetUserId);
    if (!context.mounted) return;
    if (result.quotaExceeded) {
      PopDialogs.showQuotaPaywall(context);
      return;
    }
    if (result.success) {
      D16ConnectSentOverlay.show(
        context,
        handle: profile.handle,
        targetName: profile.name,
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            result.errorMessage ?? 'Could not send connection request.',
          ),
        ),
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

class _CircleHeaderButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  const _CircleHeaderButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface.withValues(alpha: 0.9),
      shape: const CircleBorder(
        side: BorderSide(color: AppColors.border),
      ),
      child: IconButton(
        onPressed: onTap,
        tooltip: tooltip,
        constraints: const BoxConstraints(minWidth: 40, minHeight: 40),
        icon: Icon(icon, size: 19, color: AppColors.textPrimary),
      ),
    );
  }
}

class _BentoMetric extends StatelessWidget {
  final String value;
  final String label;
  final VoidCallback? onTap;

  const _BentoMetric({required this.value, required this.label, this.onTap});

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
            fontSize: 13.5,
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

class _BentoDivider extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(width: 1, height: 24, color: AppColors.border);
  }
}

class _ProfileTabButton extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _ProfileTabButton({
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
