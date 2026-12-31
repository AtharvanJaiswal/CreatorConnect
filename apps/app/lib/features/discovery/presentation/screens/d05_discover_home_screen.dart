import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../../creator_collaboration/presentation/controllers/creator_collab_controllers.dart';
import '../../../creator_collaboration/presentation/screens/collab_detail_screen.dart';
import '../../../creator_collaboration/presentation/widgets/creator_collab_card.dart';
import '../../domain/entities/discovery_entities.dart';
import '../bottom_sheets/d07_filter_bottom_sheet.dart';
import '../bottom_sheets/d08_sort_bottom_sheet.dart';
import '../bottom_sheets/d15_profile_quick_view_sheet.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';
import '../widgets/profile_discovery_card.dart';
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
  late final TextEditingController _searchController;
  final Map<String, ProfileCardModel> _knownProfiles = {};
  List<ProfileCardModel>? _lastServerProfiles;
  String _serverResolvedQuery = '';

  @override
  void initState() {
    super.initState();
    _mode = widget.initialMode;
    _searchController = TextEditingController(
      text: ref.read(discoverSearchQueryProvider),
    );
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchQueryChanged(String val, {bool immediate = false}) {
    setState(() {});
    ref.read(discoverSearchQueryProvider.notifier).state = val;
    ref.read(autocompleteProvider.notifier).onQueryChanged(val);
    ref.read(discoveryFeedProvider.notifier).searchWithDebounce(val);
    ref.read(collabDiscoveryProvider.notifier).searchWithDebounce(val);
    if (immediate) {
      ref.read(discoveryFeedProvider.notifier).fetchFeed();
      ref.read(collabDiscoveryProvider.notifier).refresh();
    }
  }

  bool _matchesProfileQuery(ProfileCardModel profile, String normalizedQuery) {
    if (normalizedQuery.isEmpty) return true;
    final terms = normalizedQuery
        .split(RegExp(r'\s+'))
        .where((t) => t.isNotEmpty)
        .toList();
    if (terms.isEmpty) return true;
    final haystack = [
      profile.name,
      profile.handle,
      profile.role,
      profile.niche,
      profile.city,
      profile.bio,
      ...profile.deliverableTags,
    ].join(' ').toLowerCase();
    return terms.every(haystack.contains);
  }

  bool _matchesActiveFilters(ProfileCardModel profile, FilterState filter) {
    if (filter.role != DiscoveryRole.all &&
        profile.role.toUpperCase() != filter.role.keyName) {
      return false;
    }
    if (filter.categories.isNotEmpty) {
      final nicheLower = profile.niche.toLowerCase();
      final matchesCat = filter.categories.any(
        (c) => nicheLower.contains(c.toLowerCase()),
      );
      if (!matchesCat) return false;
    }
    if (filter.city != null && filter.city!.trim().isNotEmpty) {
      if (!profile.city.toLowerCase().contains(
        filter.city!.trim().toLowerCase(),
      )) {
        return false;
      }
    }
    if (filter.verifiedOnly && !profile.isVerified) {
      return false;
    }
    return true;
  }

  List<ProfileCardModel> _resolveVisibleProfiles({
    required AsyncValue<List<ProfileCardModel>> feedAsync,
    required FilterState filterState,
    required Set<String> blockedIds,
    required String rawQuery,
  }) {
    final normalizedQuery = rawQuery.trim().toLowerCase();
    final serverData = feedAsync.valueOrNull;

    if (serverData != null && _serverResolvedQuery == normalizedQuery) {
      return serverData
          .where(
            (p) =>
                !blockedIds.contains(p.effectiveUserId) &&
                !isCurrentUserId(p.effectiveUserId) &&
                !p.isAdminOrStaff,
          )
          .toList();
    }

    final candidateSource = _knownProfiles.isNotEmpty
        ? _knownProfiles.values
        : (_lastServerProfiles ?? const <ProfileCardModel>[]);

    return candidateSource
        .where(
          (p) =>
              !blockedIds.contains(p.effectiveUserId) &&
              !isCurrentUserId(p.effectiveUserId) &&
              !p.isAdminOrStaff &&
              _matchesActiveFilters(p, filterState) &&
              _matchesProfileQuery(p, normalizedQuery),
        )
        .toList();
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

  @override
  Widget build(BuildContext context) {
    ref.listen<AsyncValue<List<ProfileCardModel>>>(discoveryFeedProvider, (
      _,
      next,
    ) {
      next.whenData((items) {
        if (!mounted) return;
        for (final item in items) {
          _knownProfiles[item.id] = item;
        }
        _lastServerProfiles = items;
        _serverResolvedQuery = ref
            .read(discoverSearchQueryProvider)
            .trim()
            .toLowerCase();
      });
    });

    final filterState = ref.watch(filterStateProvider);
    final feedAsync = ref.watch(discoveryFeedProvider);
    final initialServerItems = feedAsync.valueOrNull;
    if (initialServerItems != null) {
      for (final item in initialServerItems) {
        _knownProfiles[item.id] = item;
      }
      _lastServerProfiles ??= initialServerItems;
    }

    final totalCount = ref.watch(discoveryTotalCountProvider);
    final requestedIds = ref.watch(requestedConnectionIdsProvider);
    final blockedIds = ref.watch(blockedUserIdsProvider);
    final suggestions = ref.watch(autocompleteProvider);
    final collabState = ref.watch(collabDiscoveryProvider);
    final matchingCollabs = collabState.items.take(2).toList();
    final dashboardState = ref.watch(homeDashboardProvider);
    final isBrandViewer = dashboardState.role.toUpperCase() == 'BRAND';
    final activeCity =
        filterState.city ??
        (dashboardState.city.trim().isNotEmpty
            ? dashboardState.city.trim()
            : '');
    final hPad = MediaQuery.sizeOf(context).width <= 340 ? 16.0 : 20.0;
    final rawQuery = _searchController.text;
    final normalizedQuery = rawQuery.trim().toLowerCase();
    final isSearchingOrLoading =
        feedAsync.isLoading ||
        (normalizedQuery.isNotEmpty &&
            _serverResolvedQuery != normalizedQuery &&
            _lastServerProfiles != null);
    final visibleProfiles = _resolveVisibleProfiles(
      feedAsync: feedAsync,
      filterState: filterState,
      blockedIds: blockedIds,
      rawQuery: rawQuery,
    );
    final hasAnyLoadedProfiles =
        _knownProfiles.isNotEmpty || _lastServerProfiles != null;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        bottom: widget.initialMode == DiscoverMode.radar,
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            await ref.read(discoveryFeedProvider.notifier).fetchFeed();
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
                                      ],
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 2),
                            Text(
                              _mode == DiscoverMode.radar
                                  ? (activeCity.isNotEmpty
                                        ? '$activeCity city-mode radar'
                                        : 'City-mode radar')
                                  : (isBrandViewer
                                      ? 'Verified Creators & Production Pros'
                                      : 'Search creators, brands & categories'),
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
                      _HeaderActionButton(
                        icon: Icons.tune_rounded,
                        tooltip: 'Filter',
                        hasBadge: filterState.activeFilterCount > 0,
                        badgeCount: filterState.activeFilterCount,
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
              else ...[
                // Live Search Bar Pill (filters available results as the user types)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 2, hPad, 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Container(
                          height: 44,
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: normalizedQuery.isNotEmpty
                                  ? AppColors.textPrimary
                                  : AppColors.border,
                              width: 1.5,
                            ),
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
                                  textInputAction: TextInputAction.search,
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
                                  onChanged: _onSearchQueryChanged,
                                  onSubmitted: (val) => _onSearchQueryChanged(
                                    val,
                                    immediate: true,
                                  ),
                                ),
                              ),
                              if (_searchController.text.isNotEmpty)
                                IconButton(
                                  tooltip: 'Clear search',
                                  onPressed: () {
                                    _searchController.clear();
                                    ref
                                        .read(autocompleteProvider.notifier)
                                        .clear();
                                    _onSearchQueryChanged(
                                      '',
                                      immediate: true,
                                    );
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
                        if (isSearchingOrLoading && hasAnyLoadedProfiles)
                          const Padding(
                            padding: EdgeInsets.fromLTRB(16, 4, 16, 0),
                            child: ClipRRect(
                              borderRadius: BorderRadius.all(
                                Radius.circular(999),
                              ),
                              child: LinearProgressIndicator(
                                minHeight: 2.5,
                                color: AppColors.primary,
                                backgroundColor: AppColors.border,
                              ),
                            ),
                          ),
                        if (normalizedQuery.isNotEmpty && suggestions.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 8),
                            child: SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              child: Row(
                                children: [
                                  for (final item in suggestions.take(6))
                                    Padding(
                                      padding: const EdgeInsets.only(right: 6),
                                      child: ActionChip(
                                        avatar:
                                            item.category.toLowerCase() ==
                                                'profile'
                                            ? UserAvatar(
                                                imageUrl: item.avatarUrl,
                                                name: item.text,
                                                radius: 10,
                                                backgroundColor:
                                                    AppColors.tintWarm,
                                              )
                                            : Icon(
                                                item.category.toLowerCase() ==
                                                        'location'
                                                    ? Icons.location_on_outlined
                                                    : Icons.north_west_rounded,
                                                size: 14,
                                                color: AppColors.textSecondary,
                                              ),
                                        label: Text(
                                          item.text,
                                          style: const TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.textPrimary,
                                          ),
                                        ),
                                        backgroundColor: AppColors.surface,
                                        side: const BorderSide(
                                          color: AppColors.border,
                                        ),
                                        shape: const StadiumBorder(),
                                        onPressed: () {
                                          _searchController.text = item.text;
                                          _searchController.selection =
                                              TextSelection.collapsed(
                                                offset: item.text.length,
                                              );
                                          _onSearchQueryChanged(
                                            item.text,
                                            immediate: true,
                                          );
                                        },
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),

                // Applied Filters Summary Strip (shown only when filters are active in D07)
                if (filterState.activeFilterCount > 0)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 8),
                      child: Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          if (filterState.role != DiscoveryRole.all)
                            _AppliedFilterPill(
                              label: filterState.role.displayName,
                            ),
                          for (final cat in filterState.categories)
                            _AppliedFilterPill(label: cat),
                          if (filterState.city != null &&
                              filterState.city!.isNotEmpty)
                            _AppliedFilterPill(label: filterState.city!),
                          if (filterState.verifiedOnly)
                            const _AppliedFilterPill(label: 'Verified'),
                          if (filterState.isBudgetFiltered)
                            _AppliedFilterPill(
                              label:
                                  '₹${filterState.minBudget.toInt()}–₹${filterState.maxBudget.toInt()}',
                            ),
                          ActionChip(
                            label: const Text(
                              'Reset',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            backgroundColor: AppColors.tintWarm,
                            side: const BorderSide(color: AppColors.border),
                            shape: const StadiumBorder(),
                            onPressed: () => ref
                                .read(filterStateProvider.notifier)
                                .clearAllFilters(),
                          ),
                        ],
                      ),
                    ),
                  ),

                // Results Header
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 10, hPad, 8),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            normalizedQuery.isNotEmpty
                                ? '${visibleProfiles.length} MATCHING ${visibleProfiles.length == 1 ? 'ACCOUNT' : 'ACCOUNTS'}'
                                : '$totalCount ACCOUNTS MATCHED',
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

                // Live Feed Items (stays responsive while user types)
                if (!hasAnyLoadedProfiles && feedAsync.isLoading)
                  SliverPadding(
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
                  )
                else if (!hasAnyLoadedProfiles && feedAsync.hasError)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.all(hPad),
                      child: _ErrorCard(
                        onRetry: () => ref
                            .read(discoveryFeedProvider.notifier)
                            .fetchFeed(),
                      ),
                    ),
                  )
                else if (visibleProfiles.isEmpty && isSearchingOrLoading)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 28),
                      child: Container(
                        padding: const EdgeInsets.all(20),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(
                            color: AppColors.border,
                            width: 1.5,
                          ),
                        ),
                        child: Row(
                          children: [
                            const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.primary,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                'Searching available results for "${rawQuery.trim()}"…',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  )
                else if (visibleProfiles.isEmpty)
                  SliverToBoxAdapter(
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
                                    .read(autocompleteProvider.notifier)
                                    .clear();
                                _onSearchQueryChanged('', immediate: true);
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
                  )
                else
                  SliverPadding(
                    padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
                    sliver: SliverList.builder(
                      itemCount: visibleProfiles.length,
                      itemBuilder: (context, index) {
                        final profile = visibleProfiles[index];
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
                  ),
                if (matchingCollabs.isNotEmpty) ...[
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(hPad, 4, hPad, 8),
                      child: const Text(
                        'MATCHING CREATIVE COLLABORATIONS',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.7,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ),
                  ),
                  SliverPadding(
                    padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
                    sliver: SliverList.builder(
                      itemCount: matchingCollabs.length,
                      itemBuilder: (context, index) {
                        final req = matchingCollabs[index];
                        return CreatorCollabCard(
                          request: req,
                          compact: true,
                          canExpressInterest: !isBrandViewer,
                          onTapCard: () => Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => CollabDetailScreen(
                                requestId: req.id,
                                initialRequest: req,
                              ),
                            ),
                          ),
                          onTapAuthor: () =>
                              _handleOpenProfile(req.authorUserId, 'CREATOR'),
                        );
                      },
                    ),
                  ),
                ],
              ],
            ],
          ),
        ),
      ),
    );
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
      ..add(profile.effectiveUserId);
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
  final int badgeCount;
  final VoidCallback onTap;

  const _HeaderActionButton({
    required this.icon,
    required this.tooltip,
    this.hasBadge = false,
    this.badgeCount = 0,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final showCount = badgeCount > 0;
    return SizedBox(
      width: 44,
      height: 44,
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
              clipBehavior: Clip.none,
              alignment: Alignment.center,
              children: [
                Icon(icon, size: 18, color: AppColors.textPrimary),
                if (showCount)
                  Positioned(
                    top: 3,
                    right: 3,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 4.5,
                        vertical: 1.5,
                      ),
                      constraints: const BoxConstraints(minWidth: 16),
                      decoration: BoxDecoration(
                        color: AppColors.primary,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: AppColors.textPrimary,
                          width: 1,
                        ),
                      ),
                      child: Text(
                        '$badgeCount',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 9,
                          fontWeight: FontWeight.w900,
                          color: AppColors.textPrimary,
                          height: 1.0,
                        ),
                      ),
                    ),
                  )
                else if (hasBadge)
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

class _AppliedFilterPill extends StatelessWidget {
  final String label;

  const _AppliedFilterPill({required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: AppColors.textPrimary,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w800,
          color: Colors.white,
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

// Removed unused _TierChip widget (moved role & tier filters into D07FilterBottomSheet).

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
                  UserAvatar(
                    imageUrl: profile.avatarUrl,
                    name: profile.name.isNotEmpty ? profile.name : 'Creator',
                    radius: 22,
                    backgroundColor: const Color(0xFFEAE3D4),
                    textStyle: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w900,
                      color: AppColors.textPrimary,
                    ),
                    border: Border.all(
                      color: const Color(0xFF2B2621),
                      width: 1.0,
                    ),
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
                                  : 'CreatorPeep Talent',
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
