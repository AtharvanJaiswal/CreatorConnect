import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../discovery/presentation/screens/module_d_shell_screen.dart';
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
  bool _panIndiaDialogDismissed = false;
  bool _panIndiaDialogOpen = false;
  String? _promptedPanIndiaId;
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

  void _maybeShowPanIndiaJoinDialog(ManagedCommunity? panIndia) {
    if (!mounted ||
        panIndia == null ||
        _panIndiaDialogDismissed ||
        _panIndiaDialogOpen ||
        _promptedPanIndiaId == panIndia.id) {
      return;
    }
    final status = panIndia.viewerMembershipStatus;
    final canPrompt =
        status == CommunityMemberStatus.none ||
        status == CommunityMemberStatus.left ||
        status == CommunityMemberStatus.rejected;
    if (!canPrompt) return;

    _promptedPanIndiaId = panIndia.id;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || _panIndiaDialogDismissed || _panIndiaDialogOpen) return;
      _showCenteredPanIndiaJoinDialog(panIndia);
    });
  }

  Future<void> _showCenteredPanIndiaJoinDialog(
    ManagedCommunity community,
  ) async {
    _panIndiaDialogOpen = true;
    final noteController = TextEditingController();
    final requiresApproval =
        community.joinPolicy == CommunityJoinPolicy.approvalRequired;
    final leaderName =
        community.owner?.name ??
        (community.admins.isNotEmpty ? community.admins.first.name : null);
    bool isSubmitting = false;
    String? inlineError;

    try {
      await showDialog<void>(
        context: context,
        barrierDismissible: true,
        builder: (dialogCtx) => StatefulBuilder(
          builder: (ctx, setDialogState) => AlertDialog(
            backgroundColor: AppColors.surface,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(24),
              side: const BorderSide(color: AppColors.textPrimary, width: 1.5),
            ),
            title: Row(
              children: [
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: AppColors.primary,
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: AppColors.textPrimary,
                      width: 1.5,
                    ),
                  ),
                  child: const Icon(
                    Icons.public_rounded,
                    color: AppColors.textPrimary,
                    size: 20,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Join ${community.name} Community',
                    style: const TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 16.5,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
              ],
            ),
            content: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    community.description,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.textSecondary,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundPrimary,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${community.membersCount} members · ${requiresApproval ? 'Approval Required' : 'Open Community'}',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        if (leaderName != null && leaderName.isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            'Admin / Owner: $leaderName',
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
                  if (requiresApproval) ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: noteController,
                      maxLines: 2,
                      maxLength: 300,
                      decoration: InputDecoration(
                        hintText: 'Optional intro note for admin approval...',
                        hintStyle: const TextStyle(
                          fontSize: 12,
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
                  if (inlineError != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      inlineError!,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.error,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            actions: [
              TextButton(
                onPressed: isSubmitting
                    ? null
                    : () {
                        _panIndiaDialogDismissed = true;
                        Navigator.pop(dialogCtx);
                      },
                child: const Text('Maybe later'),
              ),
              ElevatedButton(
                onPressed: isSubmitting
                    ? null
                    : () async {
                        setDialogState(() {
                          isSubmitting = true;
                          inlineError = null;
                        });
                        final note = noteController.text.trim();
                        final res = await ref
                            .read(communitiesDirectoryProvider.notifier)
                            .joinCommunity(
                              community.id,
                              note: (requiresApproval && note.isNotEmpty)
                                  ? note
                                  : null,
                            );
                        if (!mounted) return;
                        if (res.ok) {
                          _panIndiaDialogDismissed = true;
                          if (dialogCtx.mounted) Navigator.pop(dialogCtx);
                          selectCommunityHub(ref, community);
                          ref.read(communityFeedProvider.notifier).fetchFeed();
                          _showFeedback(
                            res.status == CommunityMemberStatus.pending
                                ? 'Request Pending Approval for ${community.name}.'
                                : 'Joined ${community.name}!',
                            isError: false,
                          );
                        } else {
                          setDialogState(() {
                            isSubmitting = false;
                            inlineError =
                                res.error ?? 'Could not join ${community.name}.';
                          });
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                child: Text(
                  isSubmitting
                      ? 'Joining...'
                      : (requiresApproval
                            ? 'Request Join'
                            : 'Join PAN India'),
                  style: const TextStyle(fontWeight: FontWeight.w900),
                ),
              ),
            ],
          ),
        ),
      );
    } finally {
      _panIndiaDialogDismissed = true;
      _panIndiaDialogOpen = false;
      noteController.dispose();
    }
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
    final activeCommunity = ref.watch(activeCommunityProvider);
    final communitiesDir = ref.watch(communitiesDirectoryProvider).valueOrNull;
    final panIndiaCommunity = communitiesDir?.items
        .cast<ManagedCommunity?>()
        .firstWhere(
          (c) =>
              c != null &&
              c.status == CommunityStatus.active &&
              (c.isNational || c.slug == 'pan-india'),
          orElse: () => null,
        );
    _maybeShowPanIndiaJoinDialog(panIndiaCommunity);

    final selectedCity = ref.watch(currentHubCityProvider);
    final currentCity = activeCommunity?.city ?? selectedCity;
    final activeFilter = ref.watch(communityFeedFilterProvider);
    final feedAsync = ref.watch(communityFeedProvider);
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
              // 1. Header: Hub Selector + Community Members Pill (left of Search) + Search Icon
              SliverToBoxAdapter(
                child: Container(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                  decoration: const BoxDecoration(
                    color: AppColors.backgroundPrimary,
                    border: Border(
                      bottom: BorderSide(color: Color(0xFFEFE9DF), width: 1),
                    ),
                  ),
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      final compact = constraints.maxWidth < 340;
                      return Row(
                        children: [
                          Expanded(
                            child: Align(
                              alignment: Alignment.centerLeft,
                              child: _HubHeaderSelectorPill(
                                activeCommunity: activeCommunity,
                                fallbackCity: currentCity,
                                onTap: _showCommunitySwitcher,
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          _HeaderMembersButton(
                            membersCount: activeCommunity?.membersCount,
                            compact: compact,
                            onPressed: () {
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
                          const SizedBox(width: 4),
                          _HeaderCircleAction(
                            icon: Icons.search_rounded,
                            tooltip: 'Search communities & hubs',
                            onPressed: _openSearch,
                          ),
                        ],
                      );
                    },
                  ),
                ),
              ),

              if (activeCommunity != null &&
                  (activeCommunity.owner != null ||
                      activeCommunity.admins.isNotEmpty))
                SliverToBoxAdapter(
                  child: Container(
                    margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFFDF5),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        if (activeCommunity.owner != null) ...[
                          const CommunityAuthorRoleBadge(
                            badge: CommunityAuthorBadge.owner,
                          ),
                          Text(
                            activeCommunity.owner!.name,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ],
                        for (final admin in activeCommunity.admins) ...[
                          const CommunityAuthorRoleBadge(
                            badge: CommunityAuthorBadge.admin,
                          ),
                          Text(
                            admin.name,
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),

              if (activeCommunity != null && activeCommunity.isPending)
                SliverToBoxAdapter(
                  child: Container(
                    margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF5CC),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.primary),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.hourglass_top_rounded,
                          size: 16,
                          color: Color(0xFF7A5900),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Request Pending Approval — An administrator is reviewing your join request for ${activeCommunity.name}.',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: Color(0xFF7A5900),
                            ),
                          ),
                        ),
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
}

class _HeaderMembersButton extends StatelessWidget {
  final int? membersCount;
  final bool compact;
  final VoidCallback onPressed;

  const _HeaderMembersButton({
    required this.membersCount,
    required this.compact,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    final label = membersCount != null
        ? (compact ? '$membersCount' : '$membersCount members')
        : (compact ? '' : 'Members');
    final clampedScale = MediaQuery.textScalerOf(context).scale(1.0).clamp(1.0, 1.2);

    return Semantics(
      button: true,
      label: membersCount != null
          ? 'Community members ($membersCount)'
          : 'Community members',
      child: Tooltip(
        message: 'All community members',
        child: Material(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(999),
          child: InkWell(
            onTap: onPressed,
            borderRadius: BorderRadius.circular(999),
            child: Container(
              constraints: BoxConstraints(
                minHeight: 40,
                minWidth: 40,
                maxWidth: compact ? 76 : 112,
              ),
              padding: EdgeInsets.symmetric(
                horizontal: compact ? 10 : 11,
                vertical: 8,
              ),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(999),
                border: Border.all(color: AppColors.border, width: 1.2),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.people_outline_rounded,
                    size: 17,
                    color: AppColors.textPrimary,
                  ),
                  if (label.isNotEmpty) ...[
                    const SizedBox(width: 5),
                    Flexible(
                      child: MediaQuery(
                        data: MediaQuery.of(context).copyWith(
                          textScaler: TextScaler.linear(clampedScale),
                        ),
                        child: Text(
                          label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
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

  const _HeaderCircleAction({
    required this.icon,
    required this.tooltip,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: tooltip,
      child: Tooltip(
        message: tooltip,
        child: InkWell(
          onTap: onPressed,
          borderRadius: BorderRadius.circular(999),
          child: SizedBox(
            width: 48,
            height: 48,
            child: Center(
              child: Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.border, width: 1.2),
                ),
                child: Icon(icon, size: 20, color: AppColors.textPrimary),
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
