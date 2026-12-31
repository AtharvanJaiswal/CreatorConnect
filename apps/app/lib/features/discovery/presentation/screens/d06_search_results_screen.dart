import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../domain/entities/discovery_entities.dart';
import '../bottom_sheets/d07_filter_bottom_sheet.dart';
import '../bottom_sheets/d08_sort_bottom_sheet.dart';
import '../bottom_sheets/d15_profile_quick_view_sheet.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';
import '../widgets/profile_discovery_card.dart';

class D06SearchResultsScreen extends ConsumerStatefulWidget {
  final String? initialQuery;
  final ValueChanged<String> onOpenProfile;

  const D06SearchResultsScreen({
    super.key,
    this.initialQuery,
    required this.onOpenProfile,
  });

  @override
  ConsumerState<D06SearchResultsScreen> createState() =>
      _D06SearchResultsScreenState();
}

class _D06SearchResultsScreenState
    extends ConsumerState<D06SearchResultsScreen> {
  late TextEditingController _searchController;
  bool _showAutocomplete = false;

  @override
  void initState() {
    super.initState();
    _searchController = TextEditingController(text: widget.initialQuery ?? '');
    if (widget.initialQuery != null && widget.initialQuery!.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final cleaned = widget.initialQuery!.trim().replaceAll(RegExp(r'\s+'), ' ');
        ref.read(discoverSearchQueryProvider.notifier).state = cleaned;
        ref.read(discoveryFeedProvider.notifier).searchWithDebounce(cleaned);
      });
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _applyQuery(String raw) {
    final normalized = raw.trim().replaceAll(RegExp(r'\s+'), ' ');
    ref.read(discoverSearchQueryProvider.notifier).state = normalized;
    ref.read(discoveryFeedProvider.notifier).searchWithDebounce(normalized);
  }

  @override
  Widget build(BuildContext context) {
    final filterState = ref.watch(filterStateProvider);
    final feedAsync = ref.watch(discoveryFeedProvider);
    final totalCount = ref.watch(discoveryTotalCountProvider);
    final autocompleteList = ref.watch(autocompleteProvider);
    final requestedIds = ref.watch(requestedConnectionIdsProvider);
    final blockedIds = ref.watch(blockedUserIdsProvider);
    final hPad = MediaQuery.sizeOf(context).width <= 340 ? 16.0 : 20.0;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: Column(
          children: [
            // Header: Back + Rounded Search + Filter Icon
            Padding(
              padding: EdgeInsets.fromLTRB(hPad - 8, 12, hPad, 8),
              child: Row(
                children: [
                  IconButton(
                    icon: const Icon(
                      Icons.arrow_back_rounded,
                      color: AppColors.textPrimary,
                    ),
                    onPressed: () => Navigator.pop(context),
                  ),
                  Expanded(
                    child: Container(
                      height: 44,
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: AppColors.textPrimary,
                          width: 1.5,
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.search_rounded,
                            size: 18,
                            color: AppColors.textSecondary,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _searchController,
                              autofocus: widget.initialQuery == null,
                              textInputAction: TextInputAction.search,
                              decoration: const InputDecoration(
                                hintText: 'Search creators, brands, or cities…',
                                hintStyle: TextStyle(
                                  color: AppColors.textMuted,
                                  fontSize: 13,
                                ),
                                border: InputBorder.none,
                                isDense: true,
                                contentPadding: EdgeInsets.zero,
                              ),
                              onChanged: (text) {
                                setState(() {
                                  _showAutocomplete = text.trim().isNotEmpty;
                                });
                                ref
                                    .read(autocompleteProvider.notifier)
                                    .onQueryChanged(text);
                                _applyQuery(text);
                              },
                              onSubmitted: (text) {
                                setState(() => _showAutocomplete = false);
                                _applyQuery(text);
                              },
                            ),
                          ),
                          if (_searchController.text.isNotEmpty)
                            IconButton(
                              onPressed: () {
                                _searchController.clear();
                                setState(() => _showAutocomplete = false);
                                ref.read(autocompleteProvider.notifier).clear();
                                _applyQuery('');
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
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  SizedBox(
                    width: 42,
                    height: 42,
                    child: Material(
                      color: AppColors.surface,
                      shape: CircleBorder(
                        side: BorderSide(
                          color: filterState.activeFilterCount > 0
                              ? AppColors.textPrimary
                              : AppColors.border,
                          width: 1.5,
                        ),
                      ),
                      child: InkWell(
                        onTap: () => D07FilterBottomSheet.show(context),
                        customBorder: const CircleBorder(),
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            const Icon(
                              Icons.tune_rounded,
                              size: 18,
                              color: AppColors.textPrimary,
                            ),
                            if (filterState.activeFilterCount > 0)
                              Positioned(
                                top: 6,
                                right: 6,
                                child: Container(
                                  width: 8,
                                  height: 8,
                                  decoration: const BoxDecoration(
                                    color: AppColors.primary,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Result Count & Sort Row (HTML D06)
            Padding(
              padding: EdgeInsets.fromLTRB(hPad, 2, hPad, 6),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      feedAsync.isLoading
                          ? 'Searching profiles…'
                          : '$totalCount profile${totalCount == 1 ? '' : 's'} found',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  TextButton(
                    onPressed: () async {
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
                    style: TextButton.styleFrom(
                      minimumSize: const Size(0, 34),
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                    ),
                    child: Text(
                      'Sort: ${filterState.sortOption} ↓',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Active Removable Filter Chips
            _buildActiveFilterChips(filterState, hPad),

            // Main Results + Autocomplete Suggestions Overlay
            Expanded(
              child: Stack(
                children: [
                  feedAsync.when(
                    data: (rawProfiles) {
                      final profiles = rawProfiles
                          .where(
                            (p) =>
                                !blockedIds.contains(p.effectiveUserId) &&
                                !isCurrentUserId(p.effectiveUserId) &&
                                !p.isAdminOrStaff,
                          )
                          .toList();
                      if (profiles.isEmpty) {
                        return _buildEmptyResultsState(hPad);
                      }
                      return RefreshIndicator(
                        color: AppColors.textPrimary,
                        backgroundColor: AppColors.primary,
                        onRefresh: () => ref
                            .read(discoveryFeedProvider.notifier)
                            .fetchFeed(),
                        child: ListView.builder(
                          padding: EdgeInsets.fromLTRB(hPad, 6, hPad, 24),
                          itemCount: profiles.length,
                          itemBuilder: (context, idx) {
                            final profile = profiles[idx];
                            return ProfileDiscoveryCard(
                              profile: profile,
                              isConnected: requestedIds.contains(profile.id) ||
                                  requestedIds.contains(profile.effectiveUserId),
                              onTap: () => widget.onOpenProfile(profile.id),
                              onLongPress: () {
                                D15ProfileQuickViewSheet.show(
                                  context,
                                  profile: profile,
                                  onViewFullProfile: () =>
                                      widget.onOpenProfile(profile.id),
                                  onConnect: () => _handleConnect(profile),
                                );
                              },
                              onConnect: () => _handleConnect(profile),
                            );
                          },
                        ),
                      );
                    },
                    loading: () => ListView.separated(
                      padding: EdgeInsets.fromLTRB(hPad, 8, hPad, 24),
                      itemCount: 4,
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (_, __) => const SkeletonBox(
                        width: double.infinity,
                        height: 92,
                        borderRadius: 20,
                      ),
                    ),
                    error: (err, _) => Center(
                      child: Padding(
                        padding: EdgeInsets.all(hPad),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.wifi_off_rounded,
                              size: 40,
                              color: AppColors.textMuted,
                            ),
                            const SizedBox(height: 10),
                            const Text(
                              'Could not load search results right now.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textSecondary,
                              ),
                            ),
                            const SizedBox(height: 12),
                            OutlinedButton(
                              onPressed: () => ref
                                  .read(discoveryFeedProvider.notifier)
                                  .fetchFeed(),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.textPrimary,
                                side: const BorderSide(
                                  color: AppColors.textPrimary,
                                ),
                                minimumSize: const Size(0, 44),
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
                      ),
                    ),
                  ),

                  // Autocomplete Overlay
                  if (_showAutocomplete && autocompleteList.isNotEmpty)
                    Container(
                      margin: EdgeInsets.symmetric(horizontal: hPad),
                      constraints: const BoxConstraints(maxHeight: 340),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.border, width: 1.5),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.textPrimary.withValues(alpha: 0.12),
                            blurRadius: 16,
                            offset: const Offset(0, 6),
                          ),
                        ],
                      ),
                      child: ListView.separated(
                        shrinkWrap: true,
                        itemCount: autocompleteList.length,
                        separatorBuilder: (_, __) =>
                            const Divider(color: AppColors.divider, height: 1),
                        itemBuilder: (context, idx) {
                          final suggestion = autocompleteList[idx];
                          return ListTile(
                            leading:
                                suggestion.category.toLowerCase() == 'profile'
                                ? UserAvatar(
                                    imageUrl: suggestion.avatarUrl,
                                    name: suggestion.text,
                                    radius: 18,
                                    backgroundColor: AppColors.tintWarm,
                                  )
                                : Text(
                                    suggestion.icon ?? '🔍',
                                    style: const TextStyle(fontSize: 16),
                                  ),
                            title: _buildHighlightedText(
                              suggestion.text,
                              _searchController.text.trim(),
                            ),
                            trailing: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 7,
                                vertical: 3,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.backgroundSecondary,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                suggestion.category,
                                style: const TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                            onTap: () {
                              final clean = suggestion.text
                                  .replaceAll(RegExp(r'\s*\(@[^)]+\)$'), '')
                                  .trim();
                              _searchController.text = clean;
                              setState(() => _showAutocomplete = false);
                              _applyQuery(clean);
                            },
                          );
                        },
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

  Widget _buildActiveFilterChips(FilterState filterState, double hPad) {
    final chips = <Widget>[];

    for (final cat in filterState.categories) {
      chips.add(
        _filterChip(
          label: '$cat ×',
          selected: true,
          onTap: () => ref.read(filterStateProvider.notifier).toggleCategory(cat),
        ),
      );
    }

    if (filterState.city != null && filterState.city!.isNotEmpty) {
      chips.add(
        _filterChip(
          label: '${filterState.city} ×',
          selected: true,
          onTap: () => ref.read(filterStateProvider.notifier).setCity(null),
        ),
      );
    }

    if (filterState.verifiedOnly) {
      chips.add(
        _filterChip(
          label: 'Verified ×',
          selected: true,
          onTap: () => ref.read(filterStateProvider.notifier).toggleVerifiedOnly(),
        ),
      );
    }

    if (filterState.isBudgetFiltered) {
      chips.add(
        _filterChip(
          label:
              '₹${filterState.minBudget.toInt()}–₹${filterState.maxBudget.toInt()} ×',
          selected: true,
          onTap: () =>
              ref.read(filterStateProvider.notifier).setBudgetRange(0, 100000),
        ),
      );
    }

    chips.add(
      _filterChip(
        label: '+ Filter',
        selected: false,
        onTap: () => D07FilterBottomSheet.show(context),
      ),
    );

    return SizedBox(
      height: 38,
      child: ListView(
        padding: EdgeInsets.symmetric(horizontal: hPad),
        scrollDirection: Axis.horizontal,
        children: chips,
      ),
    );
  }

  Widget _filterChip({
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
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
              color: selected ? Colors.white : AppColors.textSecondary,
              fontSize: 11,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildHighlightedText(String fullText, String query) {
    if (query.isEmpty ||
        !fullText.toLowerCase().contains(query.toLowerCase())) {
      return Text(
        fullText,
        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
      );
    }
    final matchIndex = fullText.toLowerCase().indexOf(query.toLowerCase());
    final before = fullText.substring(0, matchIndex);
    final matched = fullText.substring(matchIndex, matchIndex + query.length);
    final after = fullText.substring(matchIndex + query.length);

    return RichText(
      text: TextSpan(
        style: const TextStyle(
          fontSize: 13,
          color: AppColors.textSecondary,
          fontFamily: 'Archivo',
        ),
        children: [
          TextSpan(text: before),
          TextSpan(
            text: matched,
            style: const TextStyle(
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
          ),
          TextSpan(text: after),
        ],
      ),
    );
  }

  Widget _buildEmptyResultsState(double hPad) {
    final q = _searchController.text.trim();
    return SingleChildScrollView(
      padding: EdgeInsets.all(hPad + 8),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          const SizedBox(height: 28),
          Container(
            width: 68,
            height: 68,
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: AppColors.border, width: 1.5),
            ),
            child: const Icon(
              Icons.search_off_rounded,
              size: 32,
              color: AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'No matching profiles',
            style: AppTypography.headingLarge().copyWith(fontSize: 18),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 6),
          Text(
            q.isNotEmpty
                ? 'We could not find results for "$q". Try a broader search or remove some filters.'
                : 'Try a broader search or clear active filters to browse profiles.',
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 12.5,
              color: AppColors.textSecondary,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 20),
          SizedBox(
            width: double.infinity,
            height: 48,
            child: ElevatedButton(
              onPressed: () {
                _searchController.clear();
                ref.read(discoverSearchQueryProvider.notifier).state = '';
                ref.read(filterStateProvider.notifier).clearAllFilters();
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              child: const Text(
                'Clear All Filters',
                style: TextStyle(fontWeight: FontWeight.w900),
              ),
            ),
          ),
          const SizedBox(height: 8),
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text(
              'Edit Search',
              style: TextStyle(
                color: AppColors.textSecondary,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _handleConnect(ProfileCardModel profile) async {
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
