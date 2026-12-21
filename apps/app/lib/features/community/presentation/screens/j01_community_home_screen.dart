import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../discovery/presentation/screens/d04_notification_center_screen.dart';
import '../../../discovery/presentation/screens/module_d_shell_screen.dart';
import '../../data/datasources/community_realtime_service.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_75_guidelines_sheet.dart';
import '../widgets/community_feed_cards.dart';
import 'j02_opportunities_screen.dart';
import 'j03_events_screen.dart';
import 'j04_member_directory_screen.dart';
import 'j05_post_detail_screen.dart';
import 'j06_create_post_screen.dart';
import 'j08_hubs_screen.dart';
import 'j09_rules_screen.dart';
import 'j10_moderator_queue_screen.dart';

/// J01: City & Managed Community Home (SCR-038)
class J01CommunityHomeScreen extends ConsumerStatefulWidget {
  const J01CommunityHomeScreen({super.key});

  @override
  ConsumerState<J01CommunityHomeScreen> createState() =>
      _J01CommunityHomeScreenState();
}

class _J01CommunityHomeScreenState extends ConsumerState<J01CommunityHomeScreen>
    with WidgetsBindingObserver {
  final ScrollController _scrollController = ScrollController();
  final Map<CommunityPostType?, GlobalKey> _filterChipKeys = {
    null: GlobalKey(),
    CommunityPostType.discussion: GlobalKey(),
    CommunityPostType.opportunity: GlobalKey(),
    CommunityPostType.event: GlobalKey(),
    CommunityPostType.question: GlobalKey(),
    CommunityPostType.announcement: GlobalKey(),
  };

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _scrollController.addListener(_onScroll);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && mounted) {
      final userId = ref.read(currentCommunityUserIdProvider);
      if (userId != null && userId.isNotEmpty) {
        ref.read(communityRealtimeServiceProvider).connect();
      }
      ref.read(communitiesDirectoryProvider.notifier).fetchCommunities();
      ref.read(communityFeedProvider.notifier).fetchFeed(force: true);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _scrollController.removeListener(_onScroll);
    _scrollController.dispose();
    super.dispose();
  }

  void _onScroll() {
    if (!_scrollController.hasClients) return;
    final pos = _scrollController.position;
    if (pos.pixels >= pos.maxScrollExtent - 240) {
      ref.read(communityFeedProvider.notifier).loadMore();
    }
  }

  Future<void> _handleRefresh() async {
    await Future.wait([
      ref.read(communitiesDirectoryProvider.notifier).fetchCommunities(),
      ref.read(communityFeedProvider.notifier).fetchFeed(),
    ]);
  }

  void _selectFilter(CommunityPostType? type) {
    ref.read(communityFeedFilterProvider.notifier).state = type;
    final keyContext = _filterChipKeys[type]?.currentContext;
    if (keyContext != null) {
      final reduceMotion = MediaQuery.disableAnimationsOf(context);
      Scrollable.ensureVisible(
        keyContext,
        duration: reduceMotion
            ? Duration.zero
            : const Duration(milliseconds: 220),
        curve: Curves.easeOutCubic,
        alignment: 0.5,
      );
    }
  }

  void _openSearch() {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) => const J08HubsScreen(autofocusSearch: true),
      ),
    );
  }

  void _openNotifications() {
    final shellScope = ModuleDShellScope.maybeOf(context);
    if (shellScope != null) {
      shellScope.openAlertsTab();
      return;
    }
    Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => const D04NotificationCenterScreen()),
    );
  }

  Future<void> _handleMembershipAction(ManagedCommunity community) async {
    final notifier = ref.read(communitiesDirectoryProvider.notifier);

    if (community.isActiveMember || community.isPending) {
      final confirm = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          title: Text(
            community.isPending
                ? 'Withdraw Join Request?'
                : 'Leave ${community.name}?',
            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
          ),
          content: Text(
            community.isPending
                ? 'Your pending membership request will be cancelled.'
                : 'You will stop being an active member and may need to rejoin to post or RSVP inside this community.',
            style: const TextStyle(
              fontSize: 13,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Keep'),
            ),
            ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.error,
                foregroundColor: Colors.white,
              ),
              child: Text(community.isPending ? 'Withdraw' : 'Leave'),
            ),
          ],
        ),
      );
      if (confirm != true || !mounted) return;
      final res = await notifier.leaveCommunity(community.id);
      if (!mounted) return;
      _showFeedback(
        res.ok
            ? (community.isPending
                  ? 'Join request withdrawn.'
                  : 'Left ${community.name}.')
            : (res.error ?? 'Could not leave community.'),
        isError: !res.ok,
      );
      if (res.ok) {
        ref.read(communityFeedProvider.notifier).fetchFeed();
      }
      return;
    }

    String? note;
    if (community.joinPolicy == CommunityJoinPolicy.approvalRequired) {
      note = await _promptJoinNote(community.name);
      if (note == null || !mounted) return;
    }

    final res = await notifier.joinCommunity(community.id, note: note);
    if (!mounted) return;
    if (res.ok) {
      final msg = res.status == CommunityMemberStatus.pending
          ? 'Join request sent to ${community.name} moderators.'
          : 'Joined ${community.name}!';
      _showFeedback(msg, isError: false);
      ref.read(communityFeedProvider.notifier).fetchFeed();
    } else {
      _showFeedback(res.error ?? 'Could not join community.', isError: true);
    }
  }

  Future<String?> _promptJoinNote(String communityName) async {
    final controller = TextEditingController();
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(
          'Request to Join $communityName',
          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'This community requires moderator approval. Add an optional note about your creative work:',
              style: TextStyle(fontSize: 12.5, color: AppColors.textSecondary),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: controller,
              maxLines: 3,
              maxLength: 300,
              decoration: InputDecoration(
                hintText: 'e.g. Fashion filmmaker based in Noida...',
                hintStyle: const TextStyle(
                  fontSize: 12.5,
                  color: AppColors.textMuted,
                ),
                filled: true,
                fillColor: AppColors.backgroundPrimary,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: const BorderSide(color: AppColors.border),
                ),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, controller.text.trim()),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: AppColors.textPrimary,
            ),
            child: const Text(
              'Send Request',
              style: TextStyle(fontWeight: FontWeight.w900),
            ),
          ),
        ],
      ),
    );
    controller.dispose();
    return result;
  }

  void _showCommunitySwitcher() {
    final directoryAsync = ref.read(communitiesDirectoryProvider);
    final followedHubsAsync = ref.read(followedHubsProvider);
    final activeCommunity = ref.read(activeCommunityProvider);
    final String currentCity =
        activeCommunity?.city ?? ref.read(currentHubCityProvider);

    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) {
        final communities =
            directoryAsync.valueOrNull?.items ?? const <ManagedCommunity>[];
        final followedCities =
            followedHubsAsync.valueOrNull ?? const <String>[];

        return SafeArea(
          top: false,
          child: Container(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(context).height * 0.78,
            ),
            decoration: const BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppColors.border,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                const Text(
                  'Switch Hub or Community',
                  style: TextStyle(fontWeight: FontWeight.w900, fontSize: 18),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Choose a hub to load its posts, opportunities, events, and members.',
                  style: TextStyle(
                    fontSize: 12.5,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 14),
                Flexible(
                  child: ListView(
                    shrinkWrap: true,
                    children: [
                      if (communities.isEmpty)
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: AppColors.backgroundPrimary,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Text(
                            directoryAsync.hasError
                                ? 'Could not load managed communities from the server right now.'
                                : 'No managed communities returned yet.',
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        )
                      else ...[
                        const Text(
                          'COMMUNITIES',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.7,
                            color: AppColors.textMuted,
                          ),
                        ),
                        const SizedBox(height: 6),
                        for (final comm in communities)
                          _SwitcherCommunityTile(
                            community: comm,
                            isSelected:
                                activeCommunity?.id == comm.id ||
                                (activeCommunity == null &&
                                    comm.city.toLowerCase() ==
                                        currentCity.toLowerCase()),
                            onTap: () {
                              selectCommunityHub(ref, comm);
                              Navigator.pop(ctx);
                            },
                          ),
                      ],
                      if (followedCities.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        const Text(
                          'FOLLOWED CITY TOPICS',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.7,
                            color: AppColors.textMuted,
                          ),
                        ),
                        const SizedBox(height: 6),
                        for (final city in followedCities)
                          ListTile(
                            contentPadding: const EdgeInsets.symmetric(
                              horizontal: 6,
                            ),
                            leading: Container(
                              width: 38,
                              height: 38,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: AppColors.backgroundPrimary,
                                shape: BoxShape.circle,
                                border: Border.all(color: AppColors.border),
                              ),
                              child: const Text(
                                '🇮🇳',
                                style: TextStyle(fontSize: 16),
                              ),
                            ),
                            title: Text(
                              '$city Hub',
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 14,
                              ),
                            ),
                            subtitle: const Text(
                              'Followed city topic feed',
                              style: TextStyle(
                                fontSize: 12,
                                color: AppColors.textMuted,
                              ),
                            ),
                            trailing:
                                activeCommunity == null &&
                                    city.toLowerCase() ==
                                        currentCity.toLowerCase()
                                ? const Icon(
                                    Icons.check_circle_rounded,
                                    color: AppColors.textPrimary,
                                    size: 20,
                                  )
                                : null,
                            onTap: () {
                              selectCityHub(ref, city);
                              Navigator.pop(ctx);
                            },
                          ),
                      ],
                    ],
                  ),
                ),
                const Divider(height: 20),
                // Clean hub quick actions tucked inside the switcher instead of cluttering the header/feed
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _QuickSheetPill(
                      icon: Icons.hub_outlined,
                      label: 'Manage Hubs',
                      onTap: () {
                        Navigator.pop(ctx);
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => const J08HubsScreen(),
                          ),
                        );
                      },
                    ),
                    _QuickSheetPill(
                      icon: Icons.work_outline_rounded,
                      label: 'Opportunities',
                      onTap: () {
                        Navigator.pop(ctx);
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => J02OpportunitiesScreen(
                              city: currentCity,
                              community: activeCommunity,
                            ),
                          ),
                        );
                      },
                    ),
                    _QuickSheetPill(
                      icon: Icons.celebration_outlined,
                      label: 'Events',
                      onTap: () {
                        Navigator.pop(ctx);
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => J03EventsScreen(
                              city: currentCity,
                              community: activeCommunity,
                            ),
                          ),
                        );
                      },
                    ),
                    _QuickSheetPill(
                      icon: Icons.people_outline_rounded,
                      label: 'Members',
                      onTap: () {
                        Navigator.pop(ctx);
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => J04MemberDirectoryScreen(
                              city: currentCity,
                              community: activeCommunity,
                            ),
                          ),
                        );
                      },
                    ),
                    _QuickSheetPill(
                      icon: Icons.info_outline_rounded,
                      label: 'Hub Rules',
                      onTap: () {
                        Navigator.pop(ctx);
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => J09HubRulesScreen(
                              city: currentCity,
                              community: activeCommunity,
                            ),
                          ),
                        );
                      },
                    ),
                    if (activeCommunity?.canModerate == true)
                      _QuickSheetPill(
                        icon: Icons.shield_outlined,
                        label: 'Mod Tools',
                        onTap: () {
                          Navigator.pop(ctx);
                          Navigator.push(
                            context,
                            MaterialPageRoute(
                              builder: (_) => J10ModeratorQueueScreen(
                                community: activeCommunity,
                              ),
                            ),
                          );
                        },
                      ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  Future<void> _openCreateFlow({CommunityPostType? initialType}) async {
    final activeCommunity = ref.read(activeCommunityProvider);
    final String currentCity =
        activeCommunity?.city ?? ref.read(currentHubCityProvider);

    if (activeCommunity != null && activeCommunity.requiresMembershipToWrite) {
      _showFeedback(
        activeCommunity.isPending
            ? 'Your membership request is pending moderator approval before posting.'
            : 'Join ${activeCommunity.name} to publish posts, comments, or events.',
        isError: true,
      );
      return;
    }

    final agreed = await Dlg75GuidelinesSheet.show(
      context,
      city: currentCity,
      community: activeCommunity,
    );
    if (agreed == true && mounted) {
      final created = await Navigator.push<CommunityPostItem>(
        context,
        MaterialPageRoute(
          builder: (_) => J06CreatePostScreen(
            city: currentCity,
            community: activeCommunity,
            initialType: initialType,
          ),
        ),
      );
      if (created != null && mounted) {
        final filter = ref.read(communityFeedFilterProvider);
        if (filter != null && filter != created.type) {
          ref.read(communityFeedFilterProvider.notifier).state = null;
        }
        ref.read(communityFeedProvider.notifier).addPost(created);
      }
    }
  }

  Future<void> _handleApplaud(String postId) async {
    final res = await ref
        .read(communityFeedProvider.notifier)
        .toggleApplaud(postId);
    if (!res.ok && res.error != null && mounted) {
      _showFeedback(res.error!, isError: true);
    }
  }

  Future<void> _handleSharePost(CommunityPostItem post) async {
    await Clipboard.setData(ClipboardData(text: post.effectiveShareUrl));
    if (mounted) {
      _showFeedback('Post link copied to clipboard.', isError: false);
    }
  }

  void _openAuthorProfile(CommunityAuthorSummary author) {
    if (author.id.isEmpty) return;
    Navigator.pushNamed(
      context,
      '/profile/detail',
      arguments: {'id': author.id, 'role': author.role},
    );
  }

  void _openPostDetail(CommunityPostItem post) {
    Navigator.push(
      context,
      MaterialPageRoute(
        builder: (_) =>
            J05PostDetailScreen(postId: post.id, initialPost: post),
      ),
    );
  }

  void _showFeedback(String message, {required bool isError}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? AppColors.error : AppColors.success,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(communityRealtimeCoordinatorProvider);
    final liveStatus = ref.watch(communityLiveStatusProvider).valueOrNull;
    final activeCommunity = ref.watch(activeCommunityProvider);
    final selectedCity = ref.watch(currentHubCityProvider);
    final currentCity = activeCommunity?.city ?? selectedCity;
    final activeFilter = ref.watch(communityFeedFilterProvider);
    final feedAsync = ref.watch(communityFeedProvider);
    final unreadNotifs = ref.watch(notificationCenterProvider).unreadCount;
    final currentUserId = ref.watch(currentCommunityUserIdProvider);
    final hasShellFab =
        ModuleDShellScope.maybeOf(context)?.hasFloatingPlus == true;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      floatingActionButton: Semantics(
        button: true,
        label: 'New Post',
        child: FloatingActionButton.extended(
          onPressed: _openCreateFlow,
          backgroundColor: AppColors.textPrimary,
          foregroundColor: AppColors.primary,
          elevation: 4,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(999),
            side: const BorderSide(color: AppColors.primary, width: 1.8),
          ),
          icon: const Icon(Icons.edit_rounded, size: 18),
          label: const Text(
            'New Post',
            style: TextStyle(
              fontWeight: FontWeight.w900,
              fontSize: 13,
              color: Colors.white,
            ),
          ),
        ),
      ),
      body: SafeArea(
        bottom: !hasShellFab,
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: _handleRefresh,
          child: CustomScrollView(
            controller: _scrollController,
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // 1. HTML-Aligned Header: Prominent City/Community Hub Pill + Search & Notifications
              SliverToBoxAdapter(
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                  decoration: const BoxDecoration(
                    color: AppColors.backgroundPrimary,
                    border: Border(
                      bottom: BorderSide(color: Color(0xFFEFE9DF), width: 1),
                    ),
                  ),
                  child: Row(
                    children: [
                      Flexible(
                        fit: FlexFit.tight,
                        child: Align(
                          alignment: Alignment.centerLeft,
                          child: _HubHeaderSelectorPill(
                            activeCommunity: activeCommunity,
                            fallbackCity: currentCity,
                            onTap: _showCommunitySwitcher,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      _HeaderCircleAction(
                        icon: Icons.search_rounded,
                        tooltip: 'Search communities & hubs',
                        onPressed: _openSearch,
                      ),
                      const SizedBox(width: 4),
                      _HeaderCircleAction(
                        icon: Icons.notifications_none_rounded,
                        tooltip: 'Notifications',
                        badgeCount: unreadNotifs,
                        onPressed: _openNotifications,
                      ),
                    ],
                  ),
                ),
              ),

              // 2. Compact Membership & Live Status Metadata Strip (only when relevant)
              if (activeCommunity != null ||
                  (liveStatus != null &&
                      liveStatus !=
                          CommunityLiveConnectionStatus.disconnected))
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      alignment: WrapAlignment.spaceBetween,
                      children: [
                        if (activeCommunity != null)
                          _buildMembershipPill(activeCommunity),
                        if (activeCommunity != null)
                          InkWell(
                            onTap: () {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => J04MemberDirectoryScreen(
                                    city: currentCity,
                                    community: activeCommunity,
                                  ),
                                ),
                              );
                            },
                            borderRadius: BorderRadius.circular(999),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.surface,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: AppColors.border),
                              ),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.people_outline_rounded,
                                    size: 13,
                                    color: AppColors.textSecondary,
                                  ),
                                  const SizedBox(width: 4),
                                  Text(
                                    '${activeCommunity.membersCount} members',
                                    style: const TextStyle(
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        if (liveStatus != null &&
                            liveStatus !=
                                CommunityLiveConnectionStatus.disconnected)
                          _buildLiveStatusChip(liveStatus),
                      ],
                    ),
                  ),
                ),

              // 3. Non-blocking refresh error banner (preserves already-loaded posts)
              if (feedAsync.valueOrNull?.refreshError != null)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEF2F2),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFFCA5A5)),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.cloud_off_rounded,
                            size: 16,
                            color: AppColors.error,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              feedAsync.valueOrNull!.refreshError!,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.error,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: _handleRefresh,
                            child: const Text(
                              'Retry',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

              // 4. Horizontally Scrollable Feed Filter Row (8dp gaps, auto-scroll selected into view)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: 10, bottom: 10),
                  child: SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Row(
                      children: [
                        _buildFilterChip(null, 'All Feed'),
                        const SizedBox(width: 8),
                        _buildFilterChip(
                          CommunityPostType.discussion,
                          '💬 Discussions',
                        ),
                        const SizedBox(width: 8),
                        _buildFilterChip(
                          CommunityPostType.opportunity,
                          '💼 Opportunities',
                        ),
                        const SizedBox(width: 8),
                        _buildFilterChip(CommunityPostType.event, '🎉 Events'),
                        const SizedBox(width: 8),
                        _buildFilterChip(
                          CommunityPostType.question,
                          '❓ Questions',
                        ),
                        const SizedBox(width: 8),
                        _buildFilterChip(
                          CommunityPostType.announcement,
                          '📢 Announcements',
                        ),
                      ],
                    ),
                  ),
                ),
              ),

              // Optional compact dedicated-view link ONLY when user selected Opportunities or Events filter
              if (activeFilter == CommunityPostType.opportunity ||
                  activeFilter == CommunityPostType.event)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
                    child: Align(
                      alignment: Alignment.centerRight,
                      child: InkWell(
                        onTap: () {
                          if (activeFilter == CommunityPostType.opportunity) {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => J02OpportunitiesScreen(
                                  city: currentCity,
                                  community: activeCommunity,
                                ),
                              ),
                            );
                          } else {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => J03EventsScreen(
                                  city: currentCity,
                                  community: activeCommunity,
                                ),
                              ),
                            );
                          }
                        },
                        borderRadius: BorderRadius.circular(999),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 6,
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                activeFilter == CommunityPostType.opportunity
                                    ? 'Open City Calls Board'
                                    : 'Open Events & RSVP Calendar',
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                              const SizedBox(width: 4),
                              const Icon(Icons.arrow_forward_rounded, size: 15),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),

              // 5. Private Community Gate OR Lazy Feed List
              if (activeCommunity != null &&
                  activeCommunity.requiresMembershipToRead)
                SliverToBoxAdapter(
                  child: _buildPrivateCommunityGate(activeCommunity),
                )
              else
                feedAsync.when(
                  data: (feedState) {
                    // Keep pinned items first cleanly while preserving backend order.
                    final raw = feedState.items;
                    final pinned = raw.where((p) => p.isPinned).toList();
                    final regular = raw.where((p) => !p.isPinned).toList();
                    final posts = [...pinned, ...regular];

                    if (posts.isEmpty) {
                      return SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: Container(
                            padding: const EdgeInsets.all(24),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(22),
                              border: Border.all(
                                color: AppColors.border,
                                width: 1.4,
                              ),
                            ),
                            child: Column(
                              children: [
                                const Text(
                                  '🏙️',
                                  style: TextStyle(fontSize: 42),
                                ),
                                const SizedBox(height: 12),
                                Text(
                                  'No posts in ${activeCommunity?.name ?? '$currentCity Hub'} yet',
                                  style: AppTypography.headingMedium().copyWith(
                                    fontSize: 17,
                                    fontWeight: FontWeight.w800,
                                  ),
                                  textAlign: TextAlign.center,
                                ),
                                const SizedBox(height: 6),
                                const Text(
                                  'Start a local discussion, ask for studio recommendations, or share a gig opportunity.',
                                  style: TextStyle(
                                    color: AppColors.textSecondary,
                                    fontSize: 13.5,
                                    height: 1.4,
                                  ),
                                  textAlign: TextAlign.center,
                                ),
                                const SizedBox(height: 16),
                                ElevatedButton.icon(
                                  onPressed: () =>
                                      _openCreateFlow(initialType: activeFilter),
                                  icon: const Icon(Icons.add_rounded, size: 18),
                                  label: const Text(
                                    'Create First Post',
                                    style: TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 13.5,
                                    ),
                                  ),
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: AppColors.primary,
                                    foregroundColor: AppColors.textPrimary,
                                    elevation: 0,
                                    minimumSize: const Size(0, 48),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 20,
                                    ),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }

                    final hasFooter =
                        feedState.hasMore ||
                        feedState.isLoadingMore ||
                        feedState.loadMoreError != null;

                    return SliverPadding(
                      padding: const EdgeInsets.fromLTRB(16, 2, 16, 16),
                      sliver: SliverList(
                        delegate: SliverChildBuilderDelegate(
                          (context, index) {
                            if (index == posts.length) {
                              return _buildPaginationFooter(feedState);
                            }
                            final post = posts[index];
                            final isAuthor =
                                currentUserId != null &&
                                currentUserId == post.authorId;

                            return CommunityAnimatedCard(
                              key: ValueKey('card-${post.id}'),
                              index: index,
                              child: CommunityPostFeedCard(
                                post: post,
                                onOpenDetail: () => _openPostDetail(post),
                                onToggleApplaud: () => _handleApplaud(post.id),
                                onShare: () => _handleSharePost(post),
                                onAuthorTap: () =>
                                    _openAuthorProfile(post.author),
                                showCreateBriefAction: isAuthor,
                                onOpenOpportunity: post.linkedAssignmentId != null
                                    ? () {
                                        Navigator.pushNamed(
                                          context,
                                          '/campaigns/brief-detail',
                                          arguments: post.linkedAssignmentId,
                                        );
                                      }
                                    : null,
                                onOpenEvent: post.linkedEvent != null
                                    ? () {
                                        Navigator.pushNamed(
                                          context,
                                          '/community/event',
                                          arguments: CommunityEventItem(
                                            id: post.linkedEvent!.id,
                                            communityId: post.communityId,
                                            organizerId: post.author.id,
                                            organizer: post.author,
                                            title: post.linkedEvent!.title,
                                            description: post.body,
                                            city: post.city,
                                            venue: post.linkedEvent!.venue,
                                            eventDate:
                                                post.linkedEvent!.eventDate ??
                                                DateTime.now(),
                                            rsvpCount:
                                                post.linkedEvent!.rsvpCount,
                                            createdAt: post.createdAt,
                                          ),
                                        );
                                      }
                                    : null,
                              ),
                            );
                          },
                          childCount: posts.length + (hasFooter ? 1 : 0),
                        ),
                      ),
                    );
                  },
                  loading: () => const SliverPadding(
                    padding: EdgeInsets.fromLTRB(16, 4, 16, 24),
                    sliver: SliverToBoxAdapter(
                      child: CommunityFeedSkeleton(itemCount: 3),
                    ),
                  ),
                  error: (e, _) => SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.all(28),
                      child: Container(
                        padding: const EdgeInsets.all(22),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.wifi_off_rounded,
                              size: 36,
                              color: AppColors.textMuted,
                            ),
                            const SizedBox(height: 10),
                            Text(
                              communityFriendlyError(
                                e,
                                fallback: 'Could not load community feed.',
                              ),
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontSize: 13.5,
                                color: AppColors.textSecondary,
                                height: 1.4,
                              ),
                            ),
                            const SizedBox(height: 14),
                            OutlinedButton.icon(
                              onPressed: () => ref
                                  .read(communityFeedProvider.notifier)
                                  .fetchFeed(),
                              icon: const Icon(Icons.refresh_rounded, size: 18),
                              label: const Text('Retry'),
                              style: OutlinedButton.styleFrom(
                                minimumSize: const Size(0, 48),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 20,
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(999),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),

              // Generous bottom space so the Floating Plus bar never obscures the last card.
              const SliverToBoxAdapter(child: SizedBox(height: 96)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFilterChip(CommunityPostType? type, String label) {
    final isSelected = ref.watch(communityFeedFilterProvider) == type;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return Semantics(
      key: _filterChipKeys[type],
      button: true,
      selected: isSelected,
      label: '$label filter',
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(999),
        child: InkWell(
          onTap: () => _selectFilter(type),
          borderRadius: BorderRadius.circular(999),
          child: AnimatedContainer(
            duration: reduceMotion
                ? Duration.zero
                : const Duration(milliseconds: 180),
            curve: Curves.easeOutCubic,
            constraints: const BoxConstraints(minHeight: 40),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: BoxDecoration(
              color: isSelected ? AppColors.textPrimary : AppColors.surface,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(
                color: isSelected ? AppColors.textPrimary : AppColors.border,
                width: 1.4,
              ),
              boxShadow: isSelected
                  ? [
                      BoxShadow(
                        color: AppColors.textPrimary.withValues(alpha: 0.12),
                        blurRadius: 6,
                        offset: const Offset(0, 2),
                      ),
                    ]
                  : null,
            ),
            child: Center(
              child: Text(
                label,
                maxLines: 1,
                style: TextStyle(
                  color: isSelected ? Colors.white : AppColors.textPrimary,
                  fontWeight: FontWeight.w800,
                  fontSize: 12.5,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildMembershipPill(ManagedCommunity community) {
    final isActive = community.isActiveMember;
    final isPending = community.isPending;
    final isBanned = community.isBanned;

    final (bgColor, borderColor, textColor, label, icon) = isBanned
        ? (
            const Color(0xFFFEF2F2),
            AppColors.error,
            AppColors.error,
            'Restricted',
            Icons.block_rounded,
          )
        : isActive
        ? (
            const Color(0xFFE6F4EC),
            const Color(0xFF2E9E6B),
            const Color(0xFF1B5E20),
            'Member ✓',
            Icons.check_circle_rounded,
          )
        : isPending
        ? (
            const Color(0xFFFFF9E6),
            AppColors.primary,
            const Color(0xFF7A5900),
            'Pending',
            Icons.hourglass_top_rounded,
          )
        : (
            AppColors.primary,
            AppColors.textPrimary,
            AppColors.textPrimary,
            community.joinPolicy == CommunityJoinPolicy.approvalRequired
                ? 'Request Join'
                : 'Join Community',
            Icons.add_circle_outline_rounded,
          );

    return InkWell(
      onTap: isBanned ? null : () => _handleMembershipAction(community),
      borderRadius: BorderRadius.circular(999),
      child: AnimatedContainer(
        duration: MediaQuery.disableAnimationsOf(context)
            ? Duration.zero
            : const Duration(milliseconds: 200),
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 5),
        decoration: BoxDecoration(
          color: bgColor,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: borderColor, width: 1.2),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 13.5, color: textColor),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w800,
                color: textColor,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPrivateCommunityGate(ManagedCommunity community) {
    return Container(
      margin: const EdgeInsets.all(16),
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border, width: 1.5),
      ),
      child: Column(
        children: [
          const Text('🔒', style: TextStyle(fontSize: 36)),
          const SizedBox(height: 10),
          Text(
            '${community.name} is Private',
            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 6),
          Text(
            community.isPending
                ? 'Your join request is awaiting approval from a community moderator.'
                : 'Active membership is required to view posts, discussions, and events inside this community.',
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 16),
          if (!community.isBanned)
            ElevatedButton(
              onPressed: () => _handleMembershipAction(community),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                minimumSize: const Size(0, 48),
                padding: const EdgeInsets.symmetric(horizontal: 20),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              child: Text(
                community.isPending
                    ? 'Withdraw Request'
                    : (community.joinPolicy ==
                              CommunityJoinPolicy.approvalRequired
                          ? 'Request to Join'
                          : 'Join Community'),
                style: const TextStyle(fontWeight: FontWeight.w900),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildPaginationFooter(
    PaginatedCommunityState<CommunityPostItem> state,
  ) {
    if (state.isLoadingMore) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 16),
        child: Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        ),
      );
    }
    if (state.loadMoreError != null) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Column(
          children: [
            Text(
              state.loadMoreError!,
              style: const TextStyle(fontSize: 12.5, color: AppColors.error),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: () =>
                  ref.read(communityFeedProvider.notifier).loadMore(),
              style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)),
              child: const Text('Retry loading more'),
            ),
          ],
        ),
      );
    }
    if (state.hasMore) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Center(
          child: OutlinedButton(
            onPressed: () =>
                ref.read(communityFeedProvider.notifier).loadMore(),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(0, 48),
              padding: const EdgeInsets.symmetric(horizontal: 20),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            child: const Text(
              'Load More Posts',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
            ),
          ),
        ),
      );
    }
    return const SizedBox.shrink();
  }

  Widget _buildLiveStatusChip(CommunityLiveConnectionStatus status) {
    final (label, color, icon) = switch (status) {
      CommunityLiveConnectionStatus.connected => (
        'Live',
        AppColors.success,
        Icons.circle,
      ),
      CommunityLiveConnectionStatus.reconnecting ||
      CommunityLiveConnectionStatus.connecting => (
        'Syncing...',
        const Color(0xFFD97706),
        Icons.sync_rounded,
      ),
      CommunityLiveConnectionStatus.serverUnsupported => (
        'Manual refresh',
        AppColors.textMuted,
        Icons.refresh_rounded,
      ),
      CommunityLiveConnectionStatus.disconnected => (
        'Offline',
        AppColors.error,
        Icons.cloud_off_rounded,
      ),
    };

    return Tooltip(
      message: status == CommunityLiveConnectionStatus.serverUnsupported
          ? 'Live community socket broadcast is not enabled on the server yet; pull down to refresh.'
          : 'Community connection status: $label',
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 8, color: color),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.w800,
                color: color,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _HubHeaderSelectorPill extends StatelessWidget {
  final ManagedCommunity? activeCommunity;
  final String fallbackCity;
  final VoidCallback onTap;

  const _HubHeaderSelectorPill({
    required this.activeCommunity,
    required this.fallbackCity,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final title = activeCommunity?.name ?? '$fallbackCity Hub';
    final isIndia =
        (activeCommunity?.country ?? 'IN').trim().toUpperCase() == 'IN';
    final isPrivate = activeCommunity?.isPrivate == true;

    return Semantics(
      button: true,
      label: 'Selected hub $title. Tap to switch hub.',
      child: Material(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(999),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(999),
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: AppColors.border, width: 1.4),
              boxShadow: [
                BoxShadow(
                  color: AppColors.textPrimary.withValues(alpha: 0.04),
                  blurRadius: 6,
                  offset: const Offset(0, 2),
                ),
              ],
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (isPrivate)
                  const Padding(
                    padding: EdgeInsets.only(right: 6),
                    child: Icon(
                      Icons.lock_outline_rounded,
                      size: 16,
                      color: AppColors.textPrimary,
                    ),
                  )
                else if (isIndia)
                  const Padding(
                    padding: EdgeInsets.only(right: 7),
                    child: Text('🇮🇳', style: TextStyle(fontSize: 17)),
                  )
                else
                  const Padding(
                    padding: EdgeInsets.only(right: 6),
                    child: Icon(
                      Icons.location_on_rounded,
                      size: 17,
                      color: AppColors.textPrimary,
                    ),
                  ),
                Flexible(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 14,
                          color: AppColors.textPrimary,
                          height: 1.15,
                        ),
                      ),
                      if (activeCommunity != null)
                        Text(
                          '${activeCommunity!.membersCount} members',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 4),
                const Icon(
                  Icons.keyboard_arrow_down_rounded,
                  size: 19,
                  color: AppColors.textSecondary,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _HeaderCircleAction extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onPressed;
  final int badgeCount;

  const _HeaderCircleAction({
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.badgeCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: badgeCount > 0 ? '$tooltip, $badgeCount unread' : tooltip,
      child: Tooltip(
        message: tooltip,
        child: InkWell(
          onTap: onPressed,
          borderRadius: BorderRadius.circular(999),
          child: SizedBox(
            width: 48,
            height: 48,
            child: Center(
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      shape: BoxShape.circle,
                      border: Border.all(color: AppColors.border, width: 1.2),
                    ),
                    child: Icon(icon, size: 20, color: AppColors.textPrimary),
                  ),
                  if (badgeCount > 0)
                    Positioned(
                      top: -2,
                      right: -2,
                      child: Container(
                        constraints: const BoxConstraints(minWidth: 16),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 1.5,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.error,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: Colors.white, width: 1.2),
                        ),
                        child: Text(
                          badgeCount > 99 ? '99+' : '$badgeCount',
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 8.5,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SwitcherCommunityTile extends StatelessWidget {
  final ManagedCommunity community;
  final bool isSelected;
  final VoidCallback onTap;

  const _SwitcherCommunityTile({
    required this.community,
    required this.isSelected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
      leading: CircleAvatar(
        radius: 20,
        backgroundColor: AppColors.primary.withValues(alpha: 0.25),
        child: Text(
          community.isPrivate
              ? '🔒'
              : (community.communityType == CommunityType.city ? '🇮🇳' : '🎯'),
          style: const TextStyle(fontSize: 16),
        ),
      ),
      title: Text(
        community.name,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14.5),
      ),
      subtitle: Text(
        '${community.city} · ${community.membersCount} members · ${community.viewerMembershipStatus.name.toUpperCase()}',
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
      ),
      trailing: isSelected
          ? const Icon(
              Icons.check_circle_rounded,
              color: AppColors.textPrimary,
              size: 20,
            )
          : null,
      onTap: onTap,
    );
  }
}

class _QuickSheetPill extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;

  const _QuickSheetPill({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ActionChip(
      avatar: Icon(icon, size: 16, color: AppColors.textPrimary),
      label: Text(
        label,
        style: const TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
      ),
      backgroundColor: AppColors.backgroundPrimary,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(999),
        side: const BorderSide(color: AppColors.border),
      ),
      onPressed: onTap,
    );
  }
}
