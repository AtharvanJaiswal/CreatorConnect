import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';
import '../widgets/collab_card.dart';
import '../bottom_sheets/d07_filter_bottom_sheet.dart';
import '../bottom_sheets/d08_sort_bottom_sheet.dart';
import '../dialogs/dlg_56_say_hi_dialog.dart';
import '../dialogs/dlg_j01_location_primer.dart';
import '../dialogs/dlg_j02_radar_gap_dialog.dart';
import 'j12_radar_view.dart';
import 'j13_connection_requests_screen.dart';

enum DiscoverMode { collabs, radar }

class RoleFilterItem {
  final String label;
  final DiscoveryRole role;
  final String? categoryKeyword;
  final bool isAll;

  const RoleFilterItem(
    this.label,
    this.role, {
    this.categoryKeyword,
    this.isAll = false,
  });
}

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
  ConsumerState<D05DiscoverHomeScreen> createState() => _D05DiscoverHomeScreenState();
}

class _D05DiscoverHomeScreenState extends ConsumerState<D05DiscoverHomeScreen> {
  late DiscoverMode _mode;
  bool _hasPromptedLocation = false;
  bool _hasShownRadarGap = false;

  @override
  void initState() {
    super.initState();
    _mode = widget.initialMode;
  }

  void _handleOpenProfile(String id) {
    if (widget.onOpenProfile != null) {
      widget.onOpenProfile!(id);
    } else {
      Navigator.pushNamed(context, '/profile/detail', arguments: id);
    }
  }

  void _handleOpenSearch() {
    if (widget.onOpenSearch != null) {
      widget.onOpenSearch!();
    } else {
      Navigator.pushNamed(context, '/search');
    }
  }

  final List<RoleFilterItem> _roleFilterItems = const [
    RoleFilterItem('All', DiscoveryRole.creator, isAll: true),
    RoleFilterItem('📸 Photo', DiscoveryRole.creator, categoryKeyword: 'Photo'),
    RoleFilterItem('✂️ Editor', DiscoveryRole.professional, categoryKeyword: 'Editor'),
    RoleFilterItem('🎬 Director', DiscoveryRole.creator, categoryKeyword: 'Director'),
    RoleFilterItem('🎙 Audio', DiscoveryRole.podcaster, categoryKeyword: 'Audio'),
    RoleFilterItem('🎨 Design', DiscoveryRole.professional, categoryKeyword: 'Design'),
  ];

  Future<void> _switchToRadar() async {
    if (!_hasPromptedLocation) {
      _hasPromptedLocation = true;
      final choice = await DlgJ01LocationPrimerDialog.show(context);
      if (choice == LocationPrimerChoice.notNow) {
        return;
      }
    }

    if (!_hasShownRadarGap) {
      _hasShownRadarGap = true;
      final userCity = ref.read(homeDashboardProvider).city.trim();
      final targetCity = userCity.isNotEmpty ? userCity : 'Noida';
      if (mounted) {
        final continueRadar = await DlgJ02RadarGapDialog.show(context, city: targetCity);
        if (continueRadar != true) {
          return;
        }
      }
    }

    if (mounted) {
      setState(() => _mode = DiscoverMode.radar);
    }
  }

  void _openSayHi(ProfileCardModel creator) {
    Dlg56SayHiDialog.show(
      context,
      recipientId: creator.id,
      recipientName: creator.name,
      avatarUrl: creator.avatarUrl,
      role: creator.role,
      city: creator.city,
    );
  }

  @override
  Widget build(BuildContext context) {
    final filterState = ref.watch(filterStateProvider);
    final feedAsync = ref.watch(discoveryFeedProvider);
    final userCity = ref.watch(homeDashboardProvider).city.trim();
    final activeCity = filterState.city ?? (userCity.isNotEmpty ? userCity : 'Noida');

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            await ref.read(discoveryFeedProvider.notifier).fetchFeed();
          },
          child: CustomScrollView(
            slivers: [
              // Search Bar Header with Filter Funnel & Requests Trigger
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                  child: Row(
                    children: [
                      // Search Bar Trigger
                      Expanded(
                        child: GestureDetector(
                          onTap: _handleOpenSearch,
                          child: Container(
                            height: 44,
                            padding: const EdgeInsets.symmetric(horizontal: 14),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: AppColors.border,
                                width: 1.5,
                              ),
                            ),
                            child: const Row(
                              children: [
                                Icon(Icons.search_rounded, color: AppColors.textMuted, size: 20),
                                SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    'Photographers, editors, creators…',
                                    style: TextStyle(color: AppColors.textMuted, fontSize: 12),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),

                      // Filter Button
                      Stack(
                        clipBehavior: Clip.none,
                        children: [
                          Container(
                            height: 44,
                            width: 44,
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(
                                color: AppColors.border,
                                width: 1.5,
                              ),
                            ),
                            child: IconButton(
                              icon: const Icon(Icons.tune_rounded, color: AppColors.textPrimary, size: 20),
                              padding: EdgeInsets.zero,
                              onPressed: () => D07FilterBottomSheet.show(context),
                            ),
                          ),
                          if (filterState.activeFilterCount > 0)
                            Positioned(
                              top: -2,
                              right: -2,
                              child: Container(
                                padding: const EdgeInsets.all(5),
                                decoration: const BoxDecoration(
                                  color: AppColors.primary,
                                  shape: BoxShape.circle,
                                ),
                                child: Text(
                                  '${filterState.activeFilterCount}',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w900,
                                    fontSize: 9,
                                  ),
                                ),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(width: 8),

                      // J13 Connection Requests Button
                      Container(
                        height: 44,
                        width: 44,
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppColors.border, width: 1.5),
                        ),
                        child: IconButton(
                          icon: const Icon(Icons.mail_outline_rounded, color: AppColors.textPrimary, size: 20),
                          padding: EdgeInsets.zero,
                          tooltip: 'Requests',
                          onPressed: () {
                            Navigator.push(
                              context,
                              MaterialPageRoute(
                                builder: (_) => const J13ConnectionRequestsScreen(),
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // Mode Switcher: Collabs vs. Radar
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
                  child: Container(
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.border, width: 1.2),
                    ),
                    padding: const EdgeInsets.all(3),
                    child: Row(
                      children: [
                        // Collabs Tab
                        Expanded(
                          child: GestureDetector(
                            onTap: () => setState(() => _mode = DiscoverMode.collabs),
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 180),
                              decoration: BoxDecoration(
                                color: _mode == DiscoverMode.collabs
                                    ? AppColors.textPrimary
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              alignment: Alignment.center,
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    Icons.group_rounded,
                                    size: 15,
                                    color: _mode == DiscoverMode.collabs
                                        ? Colors.white
                                        : AppColors.textMuted,
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    'Collabs',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                      color: _mode == DiscoverMode.collabs
                                          ? Colors.white
                                          : AppColors.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),

                        // Radar Tab
                        Expanded(
                          child: GestureDetector(
                            onTap: _switchToRadar,
                            child: AnimatedContainer(
                              duration: const Duration(milliseconds: 180),
                              decoration: BoxDecoration(
                                color: _mode == DiscoverMode.radar
                                    ? AppColors.textPrimary
                                    : Colors.transparent,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              alignment: Alignment.center,
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Icon(
                                    Icons.radar_rounded,
                                    size: 15,
                                    color: _mode == DiscoverMode.radar
                                        ? Colors.white
                                        : AppColors.textMuted,
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    'Radar',
                                    style: TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w800,
                                      color: _mode == DiscoverMode.radar
                                          ? Colors.white
                                          : AppColors.textMuted,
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
                ),
              ),

              // Mode-specific content
              if (_mode == DiscoverMode.radar) ...[
                // J12 Radar View
                feedAsync.when(
                  data: (profiles) {
                    final cityFiltered = filterState.city != null && filterState.city!.isNotEmpty
                        ? profiles.where((p) => p.city.toLowerCase() == filterState.city!.toLowerCase()).toList()
                        : profiles;
                    return SliverToBoxAdapter(
                      child: J12RadarView(
                        creators: cityFiltered.take(6).toList(),
                        city: activeCity,
                        onOpenProfile: _handleOpenProfile,
                        onSayHi: _openSayHi,
                        onSwitchToCollabs: () => setState(() => _mode = DiscoverMode.collabs),
                      ),
                    );
                  },
                  loading: () => const SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.all(60),
                      child: Center(child: CircularProgressIndicator(color: AppColors.primary)),
                    ),
                  ),
                  error: (e, _) => SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.all(40),
                      child: Center(child: Text('Error loading radar creators: $e')),
                    ),
                  ),
                ),
              ] else ...[
                // J11 Collabs View

                // Role Filter Chips (All, 📸 Photo, ✂️ Editor, 🎬 Director, 🎙 Audio, 🎨 Design)
                SliverToBoxAdapter(
                  child: SizedBox(
                    height: 38,
                    child: ListView.builder(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      scrollDirection: Axis.horizontal,
                      itemCount: _roleFilterItems.length,
                      itemBuilder: (context, idx) {
                        final item = _roleFilterItems[idx];
                        final isSelected = item.isAll
                            ? filterState.categories.isEmpty
                            : (filterState.role == item.role &&
                                (item.categoryKeyword == null ||
                                    filterState.categories.contains(item.categoryKeyword)));

                        return Padding(
                          padding: const EdgeInsets.only(right: 6),
                          child: ChoiceChip(
                            label: Text(item.label),
                            selected: isSelected,
                            onSelected: (_) {
                              if (item.isAll) {
                                ref.read(filterStateProvider.notifier).reset();
                              } else {
                                ref.read(filterStateProvider.notifier).setRole(item.role);
                                if (item.categoryKeyword != null) {
                                  ref.read(filterStateProvider.notifier).toggleCategory(item.categoryKeyword!);
                                }
                              }
                            },
                            selectedColor: AppColors.textPrimary,
                            backgroundColor: AppColors.surface,
                            labelStyle: TextStyle(
                              color: isSelected
                                  ? Colors.white
                                  : AppColors.textPrimary,
                              fontWeight: FontWeight.w700,
                              fontSize: 12,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(999),
                              side: BorderSide(
                                color: isSelected ? AppColors.textPrimary : AppColors.border,
                                width: 1.2,
                              ),
                            ),
                            showCheckmark: false,
                          ),
                        );
                      },
                    ),
                  ),
                ),

                // Feed Section Header with Sort
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('Open Collaborators', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
                        InkWell(
                          onTap: () async {
                            final selected = await D08SortBottomSheet.show(context, filterState.sortOption);
                            if (selected != null) {
                              ref.read(filterStateProvider.notifier).setSortOption(selected);
                            }
                          },
                          child: Row(
                            children: [
                              const Icon(Icons.sort_rounded, size: 15, color: AppColors.textSecondary),
                              const SizedBox(width: 4),
                              Text(
                                filterState.sortOption == 'relevance' ? 'Relevance' : 'Sorted',
                                style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: AppColors.textSecondary),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // Collab Feed List
                feedAsync.when(
                  data: (profiles) {
                    if (profiles.isEmpty) {
                      return SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.all(40),
                          child: Center(
                            child: Column(
                              children: [
                                const Icon(Icons.group_off_rounded, size: 44, color: AppColors.textMuted),
                                const SizedBox(height: 12),
                                const Text('No collaborators match your filters', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                                const SizedBox(height: 8),
                                ElevatedButton(
                                  onPressed: () => ref.read(filterStateProvider.notifier).reset(),
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: AppColors.textPrimary,
                                    foregroundColor: Colors.white,
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                                  ),
                                  child: const Text('Reset Filters'),
                                ),
                              ],
                            ),
                          ),
                        ),
                      );
                    }

                    return SliverPadding(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      sliver: SliverList(
                        delegate: SliverChildBuilderDelegate(
                          (context, idx) {
                            final profile = profiles[idx];
                            return CollabCard(
                              profile: profile,
                              onViewProfile: () => _handleOpenProfile(profile.id),
                              onSayHi: () => _openSayHi(profile),
                            );
                          },
                          childCount: profiles.length,
                        ),
                      ),
                    );
                  },
                  loading: () => const SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.all(50),
                      child: Center(child: CircularProgressIndicator(color: AppColors.primary)),
                    ),
                  ),
                  error: (err, _) => SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.all(40),
                      child: Center(child: Text('Error loading collaborators: $err')),
                    ),
                  ),
                ),
              ],

              const SliverToBoxAdapter(child: SizedBox(height: 88)),
            ],
          ),
        ),
      ),
    );
  }
}
