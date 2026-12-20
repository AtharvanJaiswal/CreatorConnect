import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../applications_invites/domain/entities/invitation_entities.dart';
import '../../../applications_invites/presentation/controllers/applications_invites_controllers.dart';
import '../../../applications_invites/presentation/screens/h05_invites_inbox_screen.dart';
import '../../../applications_invites/presentation/screens/h06_invite_detail_screen.dart';
import '../../../module_g/domain/entities/assignment_permissions.dart';
import '../../../module_g/domain/entities/module_g_entities.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../module_g/presentation/dialogs/module_g_dialogs.dart';
import '../../../module_g/presentation/screens/g02_assignment_search_screen.dart';
import '../../../module_g/presentation/screens/g03_assignment_detail_screen.dart';
import '../../../module_g/presentation/screens/g03b_apply_pitch_screen.dart';
import '../../../module_g/presentation/screens/g04b_my_applications_screen.dart';
import '../../../module_g/presentation/screens/g05_create_brief_screen.dart';
import '../../../module_g/presentation/screens/g07_manage_assignment_screen.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../domain/entities/discovery_entities.dart';
import '../bottom_sheets/d07_filter_bottom_sheet.dart';
import '../bottom_sheets/d08_sort_bottom_sheet.dart';
import '../bottom_sheets/d15_profile_quick_view_sheet.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';
import '../widgets/profile_discovery_card.dart';
import 'd10_brand_public_profile_screen.dart';
import 'j12_radar_view.dart';
import 'j13_connection_requests_screen.dart';

enum DiscoverMode { collabs, radar }

class D05DiscoverHomeScreen extends ConsumerStatefulWidget {
  final ValueChanged<String>? onOpenProfile;
  final VoidCallback? onOpenSearch;
  final DiscoverMode initialMode;

  const D05DiscoverHomeScreen({
    super.key,
    this.onOpenProfile,
    this.onOpenSearch,
    this.initialMode = DiscoverMode.collabs,
  });

  @override
  ConsumerState<D05DiscoverHomeScreen> createState() =>
      _D05DiscoverHomeScreenState();
}

class _D05DiscoverHomeScreenState extends ConsumerState<D05DiscoverHomeScreen> {
  late DiscoverMode _mode;
  bool _showWorkMode = false;
  int _workSubTab = 0; // 0 = All, 1 = Paid Briefs, 2 = Creator Collabs, 3 = Direct
  late final TextEditingController _searchController;
  late final TextEditingController _workSearchController;
  final Map<int, GlobalKey> _categoryChipKeys = {};

  static const List<({String label, String? category})> _categoryTabs = [
    (label: 'All Categories', category: null),
    (label: 'Fashion', category: 'Fashion'),
    (label: 'Beauty', category: 'Beauty'),
    (label: 'Tech', category: 'Tech'),
    (label: 'Film & Edit', category: 'Film'),
    (label: 'Lifestyle', category: 'Lifestyle'),
  ];

  @override
  void initState() {
    super.initState();
    _mode = widget.initialMode;
    _searchController = TextEditingController(
      text: ref.read(discoverSearchQueryProvider),
    );
    _workSearchController = TextEditingController();
  }

  @override
  void dispose() {
    _searchController.dispose();
    _workSearchController.dispose();
    super.dispose();
  }

  void _handleOpenProfile(String id, [String? role]) {
    if (widget.onOpenProfile != null) {
      widget.onOpenProfile!(id);
    } else {
      Navigator.pushNamed(
        context,
        '/profile/detail',
        arguments: {'id': id, if (role != null) 'role': role},
      );
    }
  }

  void _handleOpenSearch() {
    if (widget.onOpenSearch != null) {
      widget.onOpenSearch!();
    } else {
      Navigator.pushNamed(context, '/search');
    }
  }

  void _selectCategoryChip(int index, String? category) {
    final currentRole = ref.read(filterStateProvider).role;
    ref
        .read(filterStateProvider.notifier)
        .setRoleAndSingleCategory(currentRole, category);
    final ctx = _categoryChipKeys[index]?.currentContext;
    if (ctx != null) {
      final reduceMotion = MediaQuery.disableAnimationsOf(context);
      Scrollable.ensureVisible(
        ctx,
        duration: reduceMotion
            ? Duration.zero
            : const Duration(milliseconds: 180),
        curve: Curves.easeOutCubic,
        alignment: 0.45,
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final filterState = ref.watch(filterStateProvider);
    final feedAsync = ref.watch(discoveryFeedProvider);
    final totalCount = ref.watch(discoveryTotalCountProvider);
    final requestedIds = ref.watch(requestedConnectionIdsProvider);
    final blockedIds = ref.watch(blockedUserIdsProvider);
    final dashboardState = ref.watch(homeDashboardProvider);
    final isBrandViewer = dashboardState.role.toUpperCase() == 'BRAND';
    final activeCity =
        filterState.city ??
        (dashboardState.city.trim().isNotEmpty
            ? dashboardState.city.trim()
            : 'Noida');
    final hPad = MediaQuery.sizeOf(context).width <= 340 ? 16.0 : 20.0;

    final roleTabs = isBrandViewer
        ? const [
            (label: 'Creators', role: DiscoveryRole.creator),
            (label: 'Production Pros', role: DiscoveryRole.professional),
          ]
        : const [
            (label: 'All', role: DiscoveryRole.all),
            (label: 'Creators', role: DiscoveryRole.creator),
            (label: 'Brands', role: DiscoveryRole.brand),
            (label: 'Pros', role: DiscoveryRole.professional),
          ];

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        bottom: widget.initialMode == DiscoverMode.radar,
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            if (_showWorkMode && _mode != DiscoverMode.radar) {
              await ref.read(assignmentDiscoveryProvider.notifier).refresh();
              await ref.read(invitationsProvider.notifier).loadAll();
            } else {
              await ref.read(discoveryFeedProvider.notifier).fetchFeed();
            }
          },
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // 1. Editorial Header matching HTML D05
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 8),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      if (_mode == DiscoverMode.radar &&
                          widget.initialMode != DiscoverMode.radar)
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: IconButton(
                            onPressed: () =>
                                setState(() => _mode = DiscoverMode.collabs),
                            icon: const Icon(
                              Icons.arrow_back_rounded,
                              color: AppColors.textPrimary,
                            ),
                            tooltip: 'Back to Directory',
                          ),
                        ),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text.rich(
                              TextSpan(
                                style: AppTypography.headingLarge().copyWith(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                  color: AppColors.textPrimary,
                                ),
                                children: _mode == DiscoverMode.radar
                                    ? [
                                        const TextSpan(text: 'Nearby '),
                                        TextSpan(
                                          text: 'radar',
                                          style: AppTypography.editorialWord(
                                            fontSize: 24,
                                            color: AppColors.gold,
                                          ),
                                        ),
                                      ]
                                    : (_showWorkMode
                                        ? [
                                            const TextSpan(text: 'Discover '),
                                            TextSpan(
                                              text: 'Work',
                                              style: AppTypography.editorialWord(
                                                fontSize: 24,
                                                color: AppColors.gold,
                                              ),
                                            ),
                                          ]
                                        : [
                                            const TextSpan(text: 'Discover '),
                                            TextSpan(
                                              text: isBrandViewer
                                                  ? 'talent'
                                                  : 'people',
                                              style: AppTypography.editorialWord(
                                                fontSize: 24,
                                                color: AppColors.gold,
                                              ),
                                            ),
                                          ]),
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 2),
                            Text(
                              _mode == DiscoverMode.radar
                                  ? '$activeCity city-mode radar'
                                  : (_showWorkMode
                                      ? 'Paid Briefs · Direct Invites'
                                      : (isBrandViewer
                                          ? 'Verified Creators & Production Pros'
                                          : 'Search creators, brands & categories')),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11,
                                color: AppColors.textMuted,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      if (_showWorkMode && _mode != DiscoverMode.radar) ...[
                        if (ref
                                .watch(moduleGRoleContextProvider)
                                .valueOrNull
                                ?.canApplyToAssignments ??
                            !isBrandViewer) ...[
                          _HeaderActionButton(
                            icon: Icons.assignment_outlined,
                            tooltip: 'My Applications',
                            onTap: () {
                              Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) =>
                                      const G04BMyApplicationsScreen(),
                                ),
                              );
                            },
                          ),
                          const SizedBox(width: 6),
                        ],
                        _HeaderActionButton(
                          icon: Icons.tune_rounded,
                          tooltip: 'Filter Briefs',
                          hasBadge: ref
                                  .watch(assignmentDiscoveryProvider)
                                  .filter
                                  .activeFilterCount >
                              0,
                          onTap: () async {
                            final current = ref
                                .read(assignmentDiscoveryProvider)
                                .filter;
                            final categories = ref
                                    .read(taxonomyCategoriesProvider)
                                    .valueOrNull ??
                                const <TaxonomyCategory>[];
                            final next =
                                await ModuleGDialogs.showAssignmentFilters(
                              context,
                              currentFilter: current,
                              categories: categories,
                            );
                            if (next != null) {
                              ref
                                  .read(assignmentDiscoveryProvider.notifier)
                                  .applyFilter(next);
                            }
                          },
                        ),
                      ] else ...[
                        _HeaderActionButton(
                          icon: Icons.tune_rounded,
                          tooltip: 'Filter',
                          hasBadge: filterState.activeFilterCount > 0,
                          onTap: () => D07FilterBottomSheet.show(context),
                        ),
                        if (!isBrandViewer) ...[
                          const SizedBox(width: 6),
                          _HeaderActionButton(
                            icon: Icons.swap_vert_rounded,
                            tooltip: 'Sort',
                            onTap: () async {
                              final selected = await D08SortBottomSheet.show(
                                context,
                                filterState.sortOption,
                              );
                              if (selected != null && mounted) {
                                ref
                                    .read(filterStateProvider.notifier)
                                    .setSortOption(selected);
                              }
                            },
                          ),
                        ],
                      ],
                    ],
                  ),
                ),
              ),

              // 2. Directory Mode vs Work Mode vs Radar Mode
              if (_mode != DiscoverMode.radar)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 8),
                    child: ModuleGSegmentedTabs(
                      labels: const ['People & Brands', 'Work'],
                      selectedIndex: _showWorkMode ? 1 : 0,
                      margin: EdgeInsets.zero,
                      onChanged: (idx) {
                        setState(() => _showWorkMode = idx == 1);
                        if (idx == 1) {
                          ref.read(invitationsProvider.notifier).loadAll();
                        }
                      },
                    ),
                  ),
                ),

              if (_mode == DiscoverMode.radar)
                SliverToBoxAdapter(
                  child: feedAsync.when(
                    loading: () => const Padding(
                      padding: EdgeInsets.all(20),
                      child: Center(
                        child: CircularProgressIndicator(
                          color: AppColors.primary,
                        ),
                      ),
                    ),
                    error: (err, _) => Padding(
                      padding: const EdgeInsets.all(20),
                      child: _ErrorCard(
                        onRetry: () => ref
                            .read(discoveryFeedProvider.notifier)
                            .fetchFeed(),
                      ),
                    ),
                    data: (creators) => J12RadarView(
                      creators: creators,
                      city: activeCity,
                      onOpenProfile: (id) => _handleOpenProfile(id),
                      onSayHi: (c) {
                        Navigator.push(
                          context,
                          MaterialPageRoute(
                            builder: (_) => const J13ConnectionRequestsScreen(),
                          ),
                        );
                      },
                      onSwitchToCollabs: () =>
                          setState(() => _mode = DiscoverMode.collabs),
                    ),
                  ),
                )
              else if (_showWorkMode) ...[
                ..._buildWorkModeSlivers(context, hPad, isBrandViewer),
              ] else ...[
                // Search Bar Pill (opens D14 on tap OR filters live)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 2, hPad, 10),
                    child: Container(
                      height: 44,
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.border, width: 1.5),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.search_rounded,
                            size: 18,
                            color: AppColors.textMuted,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _searchController,
                              readOnly: widget.onOpenSearch != null,
                              onTap: widget.onOpenSearch != null
                                  ? _handleOpenSearch
                                  : null,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textPrimary,
                              ),
                                decoration: InputDecoration(
                                  hintText: isBrandViewer
                                      ? 'Search creators, skills, city…'
                                      : 'Search users, brands, category, city…',
                                  hintStyle: const TextStyle(
                                    fontSize: 12.5,
                                    color: AppColors.textMuted,
                                    fontWeight: FontWeight.w500,
                                  ),
                                  border: InputBorder.none,
                                  isDense: true,
                                  contentPadding: EdgeInsets.zero,
                                ),
                              onChanged: (val) {
                                ref
                                        .read(discoverSearchQueryProvider.notifier)
                                        .state =
                                    val;
                                ref
                                    .read(discoveryFeedProvider.notifier)
                                    .searchWithDebounce(val);
                              },
                              onSubmitted: (val) {
                                ref
                                        .read(discoverSearchQueryProvider.notifier)
                                        .state =
                                    val;
                                ref
                                    .read(discoveryFeedProvider.notifier)
                                    .searchWithDebounce(val);
                              },
                            ),
                          ),
                          if (_searchController.text.isNotEmpty)
                            IconButton(
                              onPressed: () {
                                _searchController.clear();
                                ref
                                        .read(discoverSearchQueryProvider.notifier)
                                        .state =
                                    '';
                                ref
                                    .read(discoveryFeedProvider.notifier)
                                    .searchWithDebounce('');
                                setState(() {});
                              },
                              icon: const Icon(
                                Icons.close_rounded,
                                size: 17,
                                color: AppColors.textSecondary,
                              ),
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(
                                minWidth: 32,
                                minHeight: 32,
                              ),
                            )
                          else
                            IconButton(
                              onPressed: () =>
                                  Navigator.pushNamed(context, '/requests'),
                              icon: const Icon(
                                Icons.mail_outline_rounded,
                                size: 18,
                                color: AppColors.textSecondary,
                              ),
                              tooltip: 'Requests',
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(
                                minWidth: 32,
                                minHeight: 32,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),

                // Role Segmented Switcher (All | Creators | Brands | Pros)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 10),
                    child: Container(
                      height: 38,
                      padding: const EdgeInsets.all(3),
                      decoration: BoxDecoration(
                        color: AppColors.backgroundSecondary,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Row(
                        children: roleTabs.map((tab) {
                          final selected = filterState.role == tab.role;
                          return Expanded(
                            child: GestureDetector(
                              onTap: () {
                                ref
                                    .read(filterStateProvider.notifier)
                                    .setRole(tab.role);
                              },
                              child: Container(
                                decoration: BoxDecoration(
                                  color: selected
                                      ? AppColors.textPrimary
                                      : Colors.transparent,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                alignment: Alignment.center,
                                child: Text(
                                  tab.label,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w800,
                                    color: selected
                                        ? Colors.white
                                        : AppColors.textSecondary,
                                  ),
                                ),
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ),
                  ),
                ),

                // Category Chips (Universal) or Follower Tier Chips (Brand View)
                if (isBrandViewer)
                  SliverToBoxAdapter(
                    child: SizedBox(
                      height: 38,
                      child: ListView(
                        scrollDirection: Axis.horizontal,
                        padding: EdgeInsets.symmetric(horizontal: hPad),
                        children: [
                          _TierChip(
                            label: 'All Tiers',
                            selected:
                                filterState.minFollowers <= 0 &&
                                filterState.maxFollowers >= 2000000,
                            onTap: () => ref
                                .read(filterStateProvider.notifier)
                                .setFollowerRange(0, 2000000),
                          ),
                          const SizedBox(width: 8),
                          _TierChip(
                            label: 'Nano <10K',
                            selected:
                                filterState.minFollowers <= 0 &&
                                filterState.maxFollowers == 10000,
                            onTap: () => ref
                                .read(filterStateProvider.notifier)
                                .setFollowerRange(0, 10000),
                          ),
                          const SizedBox(width: 8),
                          _TierChip(
                            label: 'Micro 10–100K',
                            selected:
                                filterState.minFollowers == 10000 &&
                                filterState.maxFollowers == 100000,
                            onTap: () => ref
                                .read(filterStateProvider.notifier)
                                .setFollowerRange(10000, 100000),
                          ),
                          const SizedBox(width: 8),
                          _TierChip(
                            label: 'Macro 100K+',
                            selected:
                                filterState.minFollowers == 100000 &&
                                filterState.maxFollowers >= 2000000,
                            onTap: () => ref
                                .read(filterStateProvider.notifier)
                                .setFollowerRange(100000, 2000000),
                          ),
                        ],
                      ),
                    ),
                  )
                else
                  SliverToBoxAdapter(
                    child: SizedBox(
                      height: 38,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        padding: EdgeInsets.symmetric(horizontal: hPad),
                        itemCount: _categoryTabs.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 8),
                        itemBuilder: (context, idx) {
                          final item = _categoryTabs[idx];
                          final key = _categoryChipKeys.putIfAbsent(
                            idx,
                            () => GlobalKey(),
                          );
                          final isSelected = item.category == null
                              ? filterState.categories.isEmpty
                              : filterState.categories.contains(item.category);
                          return KeyedSubtree(
                            key: key,
                            child: InkWell(
                              onTap: () =>
                                  _selectCategoryChip(idx, item.category),
                              borderRadius: BorderRadius.circular(999),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 13,
                                  vertical: 7,
                                ),
                                decoration: BoxDecoration(
                                  color: isSelected
                                      ? AppColors.textPrimary
                                      : AppColors.surface,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: isSelected
                                        ? AppColors.textPrimary
                                        : AppColors.border,
                                    width: 1.5,
                                  ),
                                ),
                                child: Text(
                                  item.label,
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w800,
                                    color: isSelected
                                        ? Colors.white
                                        : AppColors.textSecondary,
                                  ),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ),

                // Results Header
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 14, hPad, 8),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            '$totalCount ACCOUNTS MATCHED',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.7,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        const Text(
                          'TAP TO VIEW PROFILE',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 0.5,
                            color: AppColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // Feed Items
                feedAsync.when(
                  loading: () => SliverPadding(
                    padding: EdgeInsets.fromLTRB(hPad, 4, hPad, 24),
                    sliver: SliverList.builder(
                      itemCount: 4,
                      itemBuilder: (_, __) => Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: SkeletonBox(
                          width: double.infinity,
                          height: 92,
                          borderRadius: 20,
                        ),
                      ),
                    ),
                  ),
                  error: (err, _) => SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.all(hPad),
                      child: _ErrorCard(
                        onRetry: () => ref
                            .read(discoveryFeedProvider.notifier)
                            .fetchFeed(),
                      ),
                    ),
                  ),
                  data: (rawProfiles) {
                    final profiles = rawProfiles
                        .where((p) => !blockedIds.contains(p.effectiveUserId))
                        .toList();
                    if (profiles.isEmpty) {
                      return SliverToBoxAdapter(
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 28),
                          child: Container(
                            padding: const EdgeInsets.all(22),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(20),
                              border: Border.all(
                                color: AppColors.border,
                                width: 1.5,
                              ),
                            ),
                            child: Column(
                              children: [
                                const Icon(
                                  Icons.search_off_rounded,
                                  size: 36,
                                  color: AppColors.textMuted,
                                ),
                                const SizedBox(height: 10),
                                const Text(
                                  'No matching users or brands',
                                  style: TextStyle(
                                    fontSize: 14,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                const SizedBox(height: 4),
                                const Text(
                                  'Try another name, city, or clear your filters.',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                                const SizedBox(height: 14),
                                OutlinedButton(
                                  onPressed: () {
                                    _searchController.clear();
                                    ref
                                            .read(
                                              discoverSearchQueryProvider
                                                  .notifier,
                                            )
                                            .state =
                                        '';
                                    ref
                                        .read(filterStateProvider.notifier)
                                        .clearAllFilters();
                                  },
                                  style: OutlinedButton.styleFrom(
                                    foregroundColor: AppColors.textPrimary,
                                    side: const BorderSide(
                                      color: AppColors.textPrimary,
                                    ),
                                    minimumSize: const Size(0, 42),
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                  ),
                                  child: const Text(
                                    'Clear Filters',
                                    style: TextStyle(fontWeight: FontWeight.w800),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }

                    return SliverPadding(
                      padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
                      sliver: SliverList.builder(
                        itemCount: profiles.length,
                        itemBuilder: (context, index) {
                          final profile = profiles[index];
                          final isConnected = requestedIds.contains(profile.id) ||
                              requestedIds.contains(profile.effectiveUserId);
                          if (isBrandViewer) {
                            return _BrandTalentCard(
                              profile: profile,
                              isInvited: isConnected,
                              onTap: () =>
                                  _handleOpenProfile(profile.id, profile.role),
                              onInvite: () => _connectToProfile(profile),
                            );
                          }
                          return ProfileDiscoveryCard(
                            profile: profile,
                            isConnected: isConnected,
                            onTap: () =>
                                _handleOpenProfile(profile.id, profile.role),
                            onLongPress: () {
                              D15ProfileQuickViewSheet.show(
                                context,
                                profile: profile,
                                onViewFullProfile: () =>
                                    _handleOpenProfile(profile.id, profile.role),
                                onConnect: () => _connectToProfile(profile),
                              );
                            },
                            onConnect: () => _connectToProfile(profile),
                          );
                        },
                      ),
                    );
                  },
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _buildWorkModeSlivers(
    BuildContext context,
    double hPad,
    bool isBrandViewer,
  ) {
    final workState = ref.watch(assignmentDiscoveryProvider);
    final invitesState = ref.watch(invitationsProvider);
    final roleContext = ref.watch(moduleGRoleContextProvider).valueOrNull;
    final myApps = ref.watch(moduleGMyApplicationsProvider);

    final receivedInvites = invitesState.received;
    final pendingInvitesCount = receivedInvites
        .where((i) => i.status == InvitationStatus.pending)
        .length;
    final ownedIds = ref.watch(brandOwnedAssignmentIdsProvider).valueOrNull;
    final showCollabsTab = !isBrandViewer;
    final directLabel =
        pendingInvitesCount > 0 ? 'Direct ($pendingInvitesCount)' : 'Direct';
    final subTabs = showCollabsTab
        ? <String>['All', 'Paid Briefs', 'Collabs', directLabel]
        : <String>['All', 'Paid Briefs', directLabel];
    final safeSubTab = _workSubTab.clamp(0, subTabs.length - 1);
    final isCollabsTab = showCollabsTab && safeSubTab == 2;
    final isDirectTab = safeSubTab == subTabs.length - 1;

    return [
      // Search bar + G02 Search & Filters shortcut
      SliverToBoxAdapter(
        child: Padding(
          padding: EdgeInsets.fromLTRB(hPad, 2, hPad, 8),
          child: Row(
            children: [
              Expanded(
                child: Container(
                  height: 44,
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  decoration: BoxDecoration(
                    color: ModuleGColors.surface,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: ModuleGColors.border, width: 1.5),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.search_rounded,
                        size: 18,
                        color: ModuleGColors.textMuted,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: TextField(
                          controller: _workSearchController,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: ModuleGColors.ink,
                          ),
                          decoration: const InputDecoration(
                            hintText: 'Search creators, brands, briefs…',
                            hintStyle: TextStyle(
                              fontSize: 12.5,
                              color: ModuleGColors.textMuted,
                              fontWeight: FontWeight.w500,
                            ),
                            border: InputBorder.none,
                            isDense: true,
                            contentPadding: EdgeInsets.zero,
                          ),
                          onChanged: (val) => ref
                              .read(assignmentDiscoveryProvider.notifier)
                              .searchWithDebounce(val),
                        ),
                      ),
                      if (_workSearchController.text.isNotEmpty)
                        GestureDetector(
                          onTap: () {
                            _workSearchController.clear();
                            ref
                                .read(assignmentDiscoveryProvider.notifier)
                                .searchWithDebounce('');
                            setState(() {});
                          },
                          child: const Icon(
                            Icons.close_rounded,
                            size: 17,
                            color: ModuleGColors.textSecondary,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 8),
              ModuleGPillButton(
                label: 'G02',
                style: ModuleGButtonStyle.outline,
                compact: true,
                onPressed: () {
                  Navigator.push(
                    context,
                    MaterialPageRoute<void>(
                      builder: (_) => const G02AssignmentSearchScreen(),
                    ),
                  );
                },
              ),
            ],
          ),
        ),
      ),

      // G01 Work Sub-tabs
      SliverToBoxAdapter(
        child: Padding(
          padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 10),
          child: ModuleGSegmentedTabs(
            labels: subTabs,
            selectedIndex: safeSubTab,
            margin: EdgeInsets.zero,
            onChanged: (i) => setState(() => _workSubTab = i),
          ),
        ),
      ),

      // Brand Paid Brief CTA (Brands) or Creator Collab preview (Creators)
      if (roleContext?.canCreateBrandAssignment == true || !isBrandViewer)
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 10),
            child: Row(
              children: [
                if (roleContext?.canCreateBrandAssignment == true)
                  Expanded(
                    child: ModuleGPillButton(
                      label: '+ Post Paid Brief',
                      style: ModuleGButtonStyle.primary,
                      compact: true,
                      onPressed: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (_) => const G05CreateBriefScreen(),
                          ),
                        );
                      },
                    ),
                  )
                else
                  Expanded(
                    child: ModuleGPillButton(
                      label: 'Post Collaboration',
                      style: ModuleGButtonStyle.outline,
                      compact: true,
                      onPressed: () => BuildingFeatureSheet.show(
                        context,
                        title: 'Creator Collab',
                        description:
                            'Creator collaboration posting is being built. You\'ll be able to post collaboration ideas here when it is ready.',
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),

      // Tab Content
      if (isCollabsTab)
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(hPad, 6, hPad, 28),
            child: ModuleGCard(
              highlight: true,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: const [
                      ModuleGTag(
                        label: 'Building',
                        tone: ModuleGTagTone.yellow,
                      ),
                      SizedBox(width: 8),
                      Text(
                        'Creator Collab',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w900,
                          color: ModuleGColors.ink,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Creator collaboration posting is being built. You\'ll be able to post and browse peer creator collaboration ideas here when it is ready.',
                    style: ModuleGTypography.body().copyWith(fontSize: 13),
                  ),
                  const SizedBox(height: 12),
                  ModuleGPillButton(
                    label: 'Browse Paid Briefs',
                    style: ModuleGButtonStyle.dark,
                    compact: true,
                    onPressed: () => setState(() => _workSubTab = 1),
                  ),
                ],
              ),
            ),
          ),
        )
      else if (isDirectTab)
        SliverPadding(
          padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
          sliver: SliverList.list(
            children: [
              if (invitesState.isLoading)
                const ModuleGLoadingSkeleton(count: 2)
              else if (receivedInvites.isEmpty)
                ModuleGEmptyState(
                  icon: Icons.mail_outline_rounded,
                  title: 'No direct hiring invitations yet',
                  subtitle:
                      'When brands invite you directly to an active project workspace, invitations will appear here.',
                  actionLabel: 'Open Invitations Inbox',
                  onAction: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => const H05InvitesInboxScreen(),
                      ),
                    );
                  },
                )
              else ...[
                for (final inv in receivedInvites)
                  ModuleGCard(
                    highlight: inv.isPending,
                    onTap: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute<void>(
                          builder: (_) => H06InviteDetailScreen(inviteId: inv.id),
                        ),
                      );
                    },
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                inv.senderName,
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: ModuleGColors.ink,
                                ),
                              ),
                            ),
                            ModuleGTag(
                              label: 'Direct Request',
                              tone: ModuleGTagTone.dark,
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text(inv.projectTitle, style: ModuleGTypography.cardTitle()),
                        if (inv.message.trim().isNotEmpty) ...[
                          const SizedBox(height: 4),
                          Text(
                            inv.message,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: ModuleGTypography.body().copyWith(fontSize: 12.5),
                          ),
                        ],
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Text(
                              inv.budgetOffered > 0
                                  ? '₹${ModuleGMoney.formatWholeIndianGrouping(inv.budgetOffered)}'
                                  : 'Project Invite',
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                            const Spacer(),
                            if (inv.isPending && !inv.isExpired) ...[
                              ModuleGPillButton(
                                label: 'Review',
                                style: ModuleGButtonStyle.primary,
                                compact: true,
                                onPressed: () {
                                  Navigator.push(
                                    context,
                                    MaterialPageRoute<void>(
                                      builder: (_) => H06InviteDetailScreen(
                                        inviteId: inv.id,
                                      ),
                                    ),
                                  );
                                },
                              ),
                            ] else
                              ModuleGTag(
                                label: inv.status.label,
                                tone: ModuleGTagTone.gray,
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                const SizedBox(height: 6),
                ModuleGPillButton(
                  label: 'Open Invitations Inbox',
                  style: ModuleGButtonStyle.outline,
                  fullWidth: true,
                  compact: true,
                  onPressed: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => const H05InvitesInboxScreen(),
                      ),
                    );
                  },
                ),
              ],
            ],
          ),
        )
      else ...[
        if (workState.isLoading && workState.items.isEmpty)
          SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: hPad),
              child: const ModuleGLoadingSkeleton(count: 3),
            ),
          )
        else if (workState.errorMessage != null && workState.items.isEmpty)
          SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: hPad),
              child: ModuleGErrorState(
                message: workState.errorMessage!,
                onRetry: () =>
                    ref.read(assignmentDiscoveryProvider.notifier).refresh(),
              ),
            ),
          )
        else if (workState.sortedItems.isEmpty)
          SliverToBoxAdapter(
            child: Padding(
              padding: EdgeInsets.symmetric(horizontal: hPad),
              child: ModuleGEmptyState(
                icon: Icons.work_off_outlined,
                title: workState.filter.hasAnyFilter
                    ? 'No matching briefs'
                    : 'No published briefs yet',
                subtitle: workState.filter.hasAnyFilter
                    ? 'Try clearing search terms or filters.'
                    : 'Published paid brand briefs will appear here automatically.',
                actionLabel: workState.filter.hasAnyFilter
                    ? 'Clear Filters'
                    : null,
                onAction: workState.filter.hasAnyFilter
                    ? () {
                        _workSearchController.clear();
                        ref
                            .read(assignmentDiscoveryProvider.notifier)
                            .clearFilters();
                      }
                    : null,
              ),
            ),
          )
        else
          SliverPadding(
            padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
            sliver: SliverList.builder(
              itemCount: workState.sortedItems.length +
                  (workState.hasMore ? 1 : 0),
              itemBuilder: (context, index) {
                if (index >= workState.sortedItems.length) {
                  return Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: ModuleGPillButton(
                      label: workState.isLoadingMore
                          ? 'Loading more…'
                          : 'Load More Briefs',
                      style: ModuleGButtonStyle.outline,
                      compact: true,
                      fullWidth: true,
                      onPressed: workState.isLoadingMore
                          ? null
                          : () => ref
                              .read(assignmentDiscoveryProvider.notifier)
                              .loadMore(),
                    ),
                  );
                }
                final rawBrief = workState.sortedItems[index];
                final appliedApp = myApps.items
                    .cast<ModuleGApplicationEntity?>()
                    .firstWhere(
                      (a) =>
                          a?.assignmentId == rawBrief.id &&
                          a?.status != ModuleGApplicationStatus.withdrawn,
                      orElse: () => null,
                    );
                final isApplied = appliedApp != null;
                final brief = rawBrief.copyWith(hasApplied: isApplied);
                final perms = AssignmentPermissions.evaluate(
                  isAuthLoading: false,
                  roleContext: roleContext,
                  assignment: brief,
                  existingApplication: appliedApp,
                  serverOwnedAssignmentIds: ownedIds,
                );

                return AssignmentCard(
                  assignment: brief,
                  ctaLabel: perms.isOwner
                      ? 'Manage'
                      : (isApplied
                          ? 'Applied ✓'
                          : (perms.canApply ? 'Apply' : 'View')),
                  onTapCard: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => G03AssignmentDetailScreen(
                          assignmentId: brief.id,
                          initialAssignment: brief,
                        ),
                      ),
                    );
                  },
                  onTapBrand: brief.brandId.isNotEmpty
                      ? () {
                          Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => D10BrandPublicProfileScreen(
                                brandId: brief.brandId,
                              ),
                            ),
                          );
                        }
                      : null,
                  onTapApply: () {
                    if (perms.isOwner) {
                      Navigator.push(
                        context,
                        MaterialPageRoute<void>(
                          builder: (_) => G07ManageAssignmentScreen(
                            assignmentId: brief.id,
                            initialAssignment: brief,
                          ),
                        ),
                      );
                    } else if (perms.canApply && !isApplied) {
                      Navigator.push(
                        context,
                        MaterialPageRoute<void>(
                          builder: (_) =>
                              G03BApplyPitchScreen(assignment: brief),
                        ),
                      );
                    } else {
                      Navigator.push(
                        context,
                        MaterialPageRoute<void>(
                          builder: (_) => G03AssignmentDetailScreen(
                            assignmentId: brief.id,
                            initialAssignment: brief,
                          ),
                        ),
                      );
                    }
                  },
                );
              },
            ),
          ),
      ],
    ];
  }

  Future<void> _connectToProfile(ProfileCardModel profile) async {
    final res = await ref
        .read(connectionQuotaProvider.notifier)
        .requestConnectionWithResult(profile.effectiveUserId);
    if (!mounted) return;
    if (res.quotaExceeded) {
      PopDialogs.showQuotaPaywall(context);
      return;
    }
    if (!res.success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.errorMessage ?? 'Could not send connection request.',
          ),
          backgroundColor: AppColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }
    final next = Set<String>.from(ref.read(requestedConnectionIdsProvider))
      ..add(profile.id);
    ref.read(requestedConnectionIdsProvider.notifier).state = next;
    D16ConnectSentOverlay.show(
      context,
      handle: profile.handle.isNotEmpty ? profile.handle : profile.name,
      targetName: profile.name,
    );
  }
}

class _HeaderActionButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final bool hasBadge;
  final VoidCallback onTap;

  const _HeaderActionButton({
    required this.icon,
    required this.tooltip,
    this.hasBadge = false,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 42,
      height: 42,
      child: Material(
        color: AppColors.surface,
        shape: const CircleBorder(
          side: BorderSide(color: AppColors.border, width: 1.5),
        ),
        child: InkWell(
          onTap: onTap,
          customBorder: const CircleBorder(),
          child: Tooltip(
            message: tooltip,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Icon(icon, size: 18, color: AppColors.textPrimary),
                if (hasBadge)
                  Positioned(
                    top: 7,
                    right: 7,
                    child: Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: AppColors.primary,
                        shape: BoxShape.circle,
                        border: Border.all(color: AppColors.textPrimary, width: 1),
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
}

class _ErrorCard extends StatelessWidget {
  final VoidCallback onRetry;

  const _ErrorCard({required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border, width: 1.5),
      ),
      child: Column(
        children: [
          const Icon(Icons.wifi_off_rounded, size: 32, color: AppColors.textMuted),
          const SizedBox(height: 8),
          const Text(
            'Could not load discovery results right now.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: onRetry,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.textPrimary,
              side: const BorderSide(color: AppColors.textPrimary),
              minimumSize: const Size(0, 40),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            child: const Text(
              'Retry',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }
}

class _TierChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _TierChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7),
        decoration: BoxDecoration(
          color: selected ? AppColors.textPrimary : AppColors.surface,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected ? AppColors.textPrimary : AppColors.border,
            width: 1.5,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w800,
            color: selected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }
}

class _BrandTalentCard extends StatelessWidget {
  final ProfileCardModel profile;
  final bool isInvited;
  final VoidCallback onTap;
  final VoidCallback onInvite;

  const _BrandTalentCard({
    required this.profile,
    required this.isInvited,
    required this.onTap,
    required this.onInvite,
  });

  @override
  Widget build(BuildContext context) {
    final isSelf = isCurrentUserId(profile.effectiveUserId);
    final meta = <String>[
      if (profile.niche.isNotEmpty) profile.niche,
      if (profile.city.isNotEmpty) profile.city,
    ].join(' · ');
    final reachMeta = <String>[
      if (profile.followersFormatted.isNotEmpty)
        '${profile.followersFormatted} reach',
      if (profile.rating > 0) '${profile.rating.toStringAsFixed(1)} ★',
    ].join(' · ');
    final thumbs = profile.portfolioThumbnails.take(3).toList();

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: AppColors.surfacePure,
        borderRadius: BorderRadius.circular(24),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(24),
          child: Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(24),
              border: Border.all(color: const Color(0xFFEBE5D9), width: 1.0),
              boxShadow: [
                BoxShadow(
                  color: AppColors.textPrimary.withValues(alpha: 0.045),
                  blurRadius: 16,
                  offset: const Offset(0, 6),
                ),
              ],
            ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  CreatorAvatarImage(
                    imageUrl: profile.avatarUrl,
                    name: profile.name.isNotEmpty ? profile.name : 'Creator',
                    size: 44,
                    borderRadius: 999,
                    backgroundColor: const Color(0xFFEAE3D4),
                    foregroundColor: AppColors.textPrimary,
                    borderColor: const Color(0xFF2B2621),
                    borderWidth: 1.0,
                    showOnlineDot: profile.isAvailable,
                  ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Flexible(
                            child: Text(
                              profile.name.isNotEmpty
                                  ? profile.name
                                  : 'CreatorConnect Talent',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: AppTypography.headingMedium().copyWith(
                                fontSize: 14,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                          ),
                          if (profile.isVerified) ...[
                            const SizedBox(width: 4),
                            const Icon(
                              Icons.verified_rounded,
                              size: 14,
                              color: AppColors.success,
                            ),
                          ],
                        ],
                      ),
                      if (meta.isNotEmpty)
                        Text(
                          meta,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textSecondary,
                          ),
                        ),
                    ],
                  ),
                ),
                if (profile.startingRate > 0) ...[
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 9,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF6D6),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: const Color(0xFFF0CE59)),
                    ),
                    child: Text(
                      '₹${profile.startingRate}',
                      style: const TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF785400),
                      ),
                    ),
                  ),
                ],
              ],
            ),
            if (reachMeta.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(
                reachMeta,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textMuted,
                ),
              ),
            ],
            const SizedBox(height: 10),
            Row(
              children: List.generate(3, (i) {
                final url = i < thumbs.length ? thumbs[i] : '';
                return Expanded(
                  child: Container(
                    height: 52,
                    margin: EdgeInsets.only(right: i < 2 ? 6 : 0),
                    decoration: BoxDecoration(
                      color: AppColors.tintWarm,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: const Color(0xFFD3CABE),
                        width: 1.2,
                      ),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: url.isNotEmpty
                        ? SafeImage(url: url, fit: BoxFit.cover)
                        : const Icon(
                            Icons.photo_library_outlined,
                            size: 16,
                            color: AppColors.textMuted,
                          ),
                  ),
                );
              }),
            ),
            if (!isSelf) ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: onTap,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.textPrimary,
                        side: const BorderSide(
                          color: AppColors.textPrimary,
                          width: 1.1,
                        ),
                        minimumSize: const Size(0, 38),
                        shape: const StadiumBorder(),
                      ),
                      child: const Text(
                        'View Profile',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: ElevatedButton(
                      onPressed: isInvited ? null : onInvite,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: isInvited
                            ? const Color(0xFFF3EFE6)
                            : AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        elevation: 0,
                        minimumSize: const Size(0, 38),
                        shape: const StadiumBorder(),
                      ),
                      child: Text(
                        isInvited ? 'Invited ✓' : 'Invite',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ],
          ),
        ),
      ),
    ),
    );
  }
}
