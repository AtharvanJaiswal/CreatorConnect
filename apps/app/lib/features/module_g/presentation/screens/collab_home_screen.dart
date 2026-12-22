import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../creator_collaboration/domain/entities/creator_collab_entities.dart';
import '../../../creator_collaboration/presentation/controllers/creator_collab_controllers.dart';
import '../../../creator_collaboration/presentation/dialogs/collab_filter_sheet.dart';
import '../../../creator_collaboration/presentation/screens/collab_detail_screen.dart';
import '../../../creator_collaboration/presentation/screens/collab_incoming_interests_screen.dart';
import '../../../creator_collaboration/presentation/screens/create_collab_request_screen.dart';
import '../../../creator_collaboration/presentation/screens/express_interest_sheet.dart';
import '../../../creator_collaboration/presentation/screens/my_collab_interests_screen.dart';
import '../../../creator_collaboration/presentation/screens/my_collab_posts_screen.dart';
import '../../../creator_collaboration/presentation/widgets/creator_collab_card.dart';
import '../../../discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import '../../../discovery/presentation/screens/d10_brand_public_profile_screen.dart';
import '../../domain/entities/assignment_permissions.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g03_assignment_detail_screen.dart';
import 'g03b_apply_pitch_screen.dart';
import 'g04_my_briefs_screen.dart';
import 'g04b_my_applications_screen.dart';
import 'g05_create_brief_screen.dart';
import 'g07_manage_assignment_screen.dart';

sealed class _MergedCollabEntry {
  DateTime get sortTime;
}

class _MergedPaidBriefEntry extends _MergedCollabEntry {
  final AssignmentEntity assignment;
  _MergedPaidBriefEntry(this.assignment);

  @override
  DateTime get sortTime => assignment.createdAt;
}

class _MergedCreatorCollabEntry extends _MergedCollabEntry {
  final CollabRequestEntity request;
  _MergedCreatorCollabEntry(this.request);

  @override
  DateTime get sortTime => request.feedSortTimestamp;
}

/// Dedicated Collab tab screen (Bottom Nav Slot 4).
/// Hosts real published Brand Paid Briefs AND real Peer Creator Collaboration
/// Requests with independent cursors, partial failure handling, and strict
/// role-based creation/management controls.
class CollabHomeScreen extends ConsumerStatefulWidget {
  final int initialTab;

  const CollabHomeScreen({super.key, this.initialTab = 0});

  @override
  ConsumerState<CollabHomeScreen> createState() => _CollabHomeScreenState();
}

class _CollabHomeScreenState extends ConsumerState<CollabHomeScreen> {
  late int _selectedTab; // 0 = All, 1 = Paid Briefs, 2 = Creator Collabs
  late final TextEditingController _searchController;

  @override
  void initState() {
    super.initState();
    _selectedTab = widget.initialTab.clamp(0, 2);
    _searchController = TextEditingController(
      text: ref.read(assignmentDiscoveryProvider).filter.query,
    );
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchChanged(String val) {
    setState(() {});
    ref.read(assignmentDiscoveryProvider.notifier).searchWithDebounce(val);
    ref.read(collabDiscoveryProvider.notifier).searchWithDebounce(val);
  }

  Future<void> _openFilterSheet() async {
    final categories =
        ref.read(taxonomyCategoriesProvider).valueOrNull ??
        const <TaxonomyCategory>[];
    final skills =
        ref.read(taxonomySkillsProvider).valueOrNull ??
        const <TaxonomySkill>[];

    if (_selectedTab == 2) {
      final current = ref.read(collabDiscoveryProvider).filter;
      final next = await CollabFilterSheet.show(
        context,
        currentFilter: current,
        categories: categories,
        skills: skills,
      );
      if (next != null) {
        ref.read(collabDiscoveryProvider.notifier).applyFilter(next);
      }
      return;
    }

    final current = ref.read(assignmentDiscoveryProvider).filter;
    final next = await ModuleGDialogs.showAssignmentFilters(
      context,
      currentFilter: current,
      categories: categories,
    );
    if (next != null) {
      ref.read(assignmentDiscoveryProvider.notifier).applyFilter(next);
    }
  }

  Future<void> _openCollabActivityMenu({
    required bool canCreateCollab,
    required bool canApply,
    required bool canCreatePaidBrief,
  }) async {
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: ModuleGColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: ModuleGColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: 6),
                child: Text(
                  'My Collab Activity',
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.w900),
                ),
              ),
              const SizedBox(height: 8),
              if (canCreatePaidBrief)
                ListTile(
                  leading: const Icon(Icons.folder_copy_outlined),
                  title: const Text(
                    'My Paid Briefs',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                  subtitle: const Text('Brand briefs & applicant management'),
                  onTap: () {
                    Navigator.pop(ctx);
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => const G04MyBriefsScreen(),
                      ),
                    );
                  },
                ),
              if (canApply)
                ListTile(
                  leading: const Icon(Icons.assignment_turned_in_outlined),
                  title: const Text(
                    'My Paid Brief Applications',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                  subtitle: const Text('Proposals sent to brand assignments'),
                  onTap: () {
                    Navigator.pop(ctx);
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => const G04BMyApplicationsScreen(),
                      ),
                    );
                  },
                ),
              if (canCreateCollab) ...[
                ListTile(
                  leading: const Icon(Icons.campaign_outlined),
                  title: const Text(
                    'My Collaboration Posts',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                  subtitle: const Text(
                    'Drafts, active posts & incoming peer interests',
                  ),
                  onTap: () {
                    Navigator.pop(ctx);
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => const MyCollabPostsScreen(),
                      ),
                    );
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.handshake_outlined),
                  title: const Text(
                    'My Collaboration Interests',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                  subtitle: const Text('Non-paid peer collabs you pitched'),
                  onTap: () {
                    Navigator.pop(ctx);
                    Navigator.push(
                      context,
                      MaterialPageRoute<void>(
                        builder: (_) => const MyCollabInterestsScreen(),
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

  @override
  Widget build(BuildContext context) {
    final workState = ref.watch(assignmentDiscoveryProvider);
    final collabState = ref.watch(collabDiscoveryProvider);
    final roleContextAsync = ref.watch(moduleGRoleContextProvider);
    final roleContext = roleContextAsync.valueOrNull;
    final ownedIdsAsync = ref.watch(brandOwnedAssignmentIdsProvider);
    final myAppsState = ref.watch(moduleGMyApplicationsProvider);
    final myAppsByAssignment = <String, ModuleGApplicationEntity>{
      for (final app in myAppsState.items)
        if (app.status != ModuleGApplicationStatus.withdrawn)
          app.assignmentId: app,
    };

    final canCreatePaidBrief = roleContext?.canCreateBrandAssignment == true;
    final canApply = roleContext?.canApplyToAssignments ?? !canCreatePaidBrief;
    final canCreateCollab = roleContext == null
        ? true
        : CollabRolePolicy.hasEligibleRole(
            roleContext.roles,
            roleContext.activeRole,
          );
    final isBrandOnly =
        (roleContext?.hasBrandRole == true) && !canApply && !canCreateCollab;
    final activeFiltersCount = _selectedTab == 2
        ? collabState.filter.activeFilterCount
        : workState.filter.activeFilterCount;
    final hPad = MediaQuery.sizeOf(context).width <= 340 ? 16.0 : 20.0;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            await Future.wait([
              ref.read(assignmentDiscoveryProvider.notifier).refresh(),
              ref.read(collabDiscoveryProvider.notifier).refresh(),
              ref.read(moduleGMyApplicationsProvider.notifier).load(),
            ]);
          },
          child: NotificationListener<ScrollNotification>(
            onNotification: (notification) {
              if (notification is ScrollUpdateNotification ||
                  notification is OverscrollNotification) {
                final metrics = notification.metrics;
                if (metrics.maxScrollExtent > 0 &&
                    metrics.pixels >= metrics.maxScrollExtent * 0.80) {
                  if (_selectedTab != 1) {
                    ref.read(collabDiscoveryProvider.notifier).loadMore();
                  }
                }
              }
              return false;
            },
            child: CustomScrollView(
              physics: const AlwaysScrollableScrollPhysics(),
              slivers: [
              // 1. Header
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 8),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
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
                                children: [
                                  const TextSpan(text: 'Collab '),
                                  TextSpan(
                                    text: 'hub',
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
                            const Text(
                              'Find paid opportunities and creative collaborations.',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                fontSize: 11,
                                color: AppColors.textMuted,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      _CollabHeaderButton(
                        icon: Icons.folder_copy_outlined,
                        tooltip: 'My Activity',
                        onTap: () => _openCollabActivityMenu(
                          canCreateCollab: canCreateCollab,
                          canApply: canApply,
                          canCreatePaidBrief: canCreatePaidBrief,
                        ),
                      ),
                      const SizedBox(width: 6),
                      _CollabHeaderButton(
                        icon: Icons.tune_rounded,
                        tooltip: _selectedTab == 2
                            ? 'Filter Collabs'
                            : 'Filter Briefs',
                        badgeCount: activeFiltersCount,
                        onTap: _openFilterSheet,
                      ),
                    ],
                  ),
                ),
              ),

              // 2. Search Bar + My Applications Action (non-overflowing across 320-430dp)
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(hPad, 2, hPad, 10),
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      final showMyAppsButton = canApply && !isBrandOnly;
                      final appsLabel = myAppsByAssignment.isEmpty
                          ? 'My Applications'
                          : 'My Applications (${myAppsByAssignment.length})';
                      return Row(
                        children: [
                          Expanded(
                            child: Container(
                              height: 44,
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.surface,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: AppColors.border,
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
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w600,
                                        color: AppColors.textPrimary,
                                      ),
                                      decoration: const InputDecoration(
                                        hintText:
                                            'Search paid briefs, collabs, city…',
                                        hintStyle: TextStyle(
                                          fontSize: 12.5,
                                          color: AppColors.textMuted,
                                          fontWeight: FontWeight.w500,
                                        ),
                                        border: InputBorder.none,
                                        isDense: true,
                                        contentPadding: EdgeInsets.zero,
                                      ),
                                      onChanged: _onSearchChanged,
                                      onSubmitted: _onSearchChanged,
                                    ),
                                  ),
                                  if (_searchController.text.isNotEmpty)
                                    IconButton(
                                      onPressed: () {
                                        _searchController.clear();
                                        _onSearchChanged('');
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
                          if (showMyAppsButton) ...[
                            const SizedBox(width: 8),
                            ConstrainedBox(
                              constraints: BoxConstraints(
                                maxWidth: constraints.maxWidth * 0.44,
                              ),
                              child: ModuleGPillButton(
                                label: appsLabel,
                                style: ModuleGButtonStyle.dark,
                                compact: true,
                                onPressed: () async {
                                  await Navigator.push(
                                    context,
                                    MaterialPageRoute<void>(
                                      builder: (_) =>
                                          const G04BMyApplicationsScreen(),
                                    ),
                                  );
                                  if (mounted) {
                                    ref
                                        .read(
                                          moduleGMyApplicationsProvider
                                              .notifier,
                                        )
                                        .load();
                                  }
                                },
                              ),
                            ),
                          ],
                        ],
                      );
                    },
                  ),
                ),
              ),

              // 3. Feed Tabs: All | Paid Briefs | Creator Collabs
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 10),
                  child: ModuleGSegmentedTabs(
                    labels: const ['All', 'Paid Briefs', 'Creator Collabs'],
                    selectedIndex: _selectedTab,
                    margin: EdgeInsets.zero,
                    onChanged: (idx) => setState(() => _selectedTab = idx),
                  ),
                ),
              ),

              // 4. Role-Aware Creation Bar
              if (canCreatePaidBrief || canCreateCollab)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 12),
                    child: LayoutBuilder(
                      builder: (context, constraints) {
                        final showBoth = canCreatePaidBrief && canCreateCollab;
                        final useColumn =
                            showBoth && constraints.maxWidth < 340;
                        final brandAction = _CollabCreationCard(
                          icon: Icons.work_outline_rounded,
                          title: 'Create Paid Brief',
                          subtitle: 'Post a paid opportunity for creators.',
                          primary: !showBoth || canCreatePaidBrief,
                          onTap: () async {
                            await Navigator.push(
                              context,
                              MaterialPageRoute<void>(
                                builder: (_) => const G05CreateBriefScreen(),
                              ),
                            );
                            if (mounted) {
                              ref
                                  .read(assignmentDiscoveryProvider.notifier)
                                  .refresh();
                            }
                          },
                        );
                        final creatorAction = _CollabCreationCard(
                          icon: Icons.handshake_outlined,
                          title: 'Post Collaboration',
                          subtitle:
                              'Share a creative idea and find collaborators.',
                          primary: !showBoth,
                          onTap: () async {
                            await Navigator.push(
                              context,
                              MaterialPageRoute<void>(
                                builder: (_) =>
                                    const CreateCollabRequestScreen(),
                              ),
                            );
                            if (mounted) {
                              ref
                                  .read(collabDiscoveryProvider.notifier)
                                  .refresh();
                            }
                          },
                        );

                        if (!showBoth) {
                          return canCreatePaidBrief
                              ? brandAction
                              : creatorAction;
                        }
                        if (useColumn) {
                          return Column(
                            children: [
                              brandAction,
                              const SizedBox(height: 8),
                              creatorAction,
                            ],
                          );
                        }
                        return IntrinsicHeight(
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Expanded(child: brandAction),
                              const SizedBox(width: 8),
                              Expanded(child: creatorAction),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                ),

              // 5. Feed Slivers by Tab
              ...switch (_selectedTab) {
                1 => _buildPaidBriefsSlivers(
                  hPad: hPad,
                  workState: workState,
                  roleContextAsync: roleContextAsync,
                  ownedIdsAsync: ownedIdsAsync,
                  myAppsByAssignment: myAppsByAssignment,
                ),
                2 => _buildCreatorCollabsSlivers(
                  hPad: hPad,
                  collabState: collabState,
                  currentUserId: roleContext?.userId,
                  canExpressInterest: canCreateCollab && !isBrandOnly,
                ),
                _ => _buildMergedAllSlivers(
                  hPad: hPad,
                  workState: workState,
                  collabState: collabState,
                  roleContextAsync: roleContextAsync,
                  ownedIdsAsync: ownedIdsAsync,
                  myAppsByAssignment: myAppsByAssignment,
                  canExpressInterest: canCreateCollab && !isBrandOnly,
                ),
              },
            ],
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _buildMergedAllSlivers({
    required double hPad,
    required AssignmentDiscoveryState workState,
    required CollabDiscoveryState collabState,
    required AsyncValue<UserRoleContext> roleContextAsync,
    required AsyncValue<Set<String>> ownedIdsAsync,
    required Map<String, ModuleGApplicationEntity> myAppsByAssignment,
    required bool canExpressInterest,
  }) {
    final roleContext = roleContextAsync.valueOrNull;
    final ownedIds = ownedIdsAsync.valueOrNull;
    final entries = <_MergedCollabEntry>[
      for (final b in workState.sortedItems) _MergedPaidBriefEntry(b),
      for (final c in collabState.items) _MergedCreatorCollabEntry(c),
    ]..sort((a, b) => b.sortTime.compareTo(a.sortTime));

    final slivers = <Widget>[];

    if (workState.errorMessage != null) {
      slivers.add(
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 10),
            child: _SectionRetryBanner(
              message: 'Paid Briefs: ${workState.errorMessage!}',
              onRetry: () =>
                  ref.read(assignmentDiscoveryProvider.notifier).refresh(),
            ),
          ),
        ),
      );
    }

    if (collabState.errorMessage != null) {
      slivers.add(
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 10),
            child: _SectionRetryBanner(
              message: 'Creator Collabs: ${collabState.errorMessage!}',
              onRetry: () =>
                  ref.read(collabDiscoveryProvider.notifier).refresh(),
            ),
          ),
        ),
      );
    }

    if ((workState.isLoading || collabState.isLoading) && entries.isEmpty) {
      slivers.add(
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: const ModuleGLoadingSkeleton(count: 3),
          ),
        ),
      );
      return slivers;
    }

    if (entries.isEmpty) {
      slivers.add(
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: const ModuleGEmptyState(
              icon: Icons.handshake_outlined,
              title: 'No opportunities matched right now',
              subtitle:
                  'Try adjusting your search or check back for new Brand Paid Briefs and Creator Collaborations.',
            ),
          ),
        ),
      );
      return slivers;
    }

    slivers.add(
      SliverPadding(
        padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 16),
        sliver: SliverList.builder(
          itemCount: entries.length,
          itemBuilder: (context, index) {
            final item = entries[index];
            return switch (item) {
              _MergedPaidBriefEntry(:final assignment) => _buildPaidBriefCard(
                raw: assignment,
                roleContextAsync: roleContextAsync,
                ownedIdsAsync: ownedIdsAsync,
                roleContext: roleContext,
                ownedIds: ownedIds,
                myAppsByAssignment: myAppsByAssignment,
              ),
              _MergedCreatorCollabEntry(:final request) => _buildCreatorCollabCard(
                req: request,
                currentUserId: roleContext?.userId,
                canExpressInterest: canExpressInterest,
              ),
            };
          },
        ),
      ),
    );

    if (workState.hasMore || collabState.hasMore) {
      slivers.add(
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
            child: Wrap(
              alignment: WrapAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                if (workState.hasMore)
                  ModuleGPillButton(
                    label: workState.isLoadingMore
                        ? 'Loading briefs…'
                        : 'Load More Briefs',
                    style: ModuleGButtonStyle.outline,
                    compact: true,
                    onPressed: workState.isLoadingMore
                        ? null
                        : () => ref
                            .read(assignmentDiscoveryProvider.notifier)
                            .loadMore(),
                  ),
                if (collabState.hasMore)
                  ModuleGPillButton(
                    label: collabState.isLoadingMore
                        ? 'Loading collabs…'
                        : 'Load More Collabs',
                    style: ModuleGButtonStyle.outline,
                    compact: true,
                    onPressed: collabState.isLoadingMore
                        ? null
                        : () => ref
                            .read(collabDiscoveryProvider.notifier)
                            .loadMore(),
                  ),
              ],
            ),
          ),
        ),
      );
    }

    return slivers;
  }

  List<Widget> _buildPaidBriefsSlivers({
    required double hPad,
    required AssignmentDiscoveryState workState,
    required AsyncValue<UserRoleContext> roleContextAsync,
    required AsyncValue<Set<String>> ownedIdsAsync,
    required Map<String, ModuleGApplicationEntity> myAppsByAssignment,
  }) {
    final roleContext = roleContextAsync.valueOrNull;
    final ownedIds = ownedIdsAsync.valueOrNull;

    if (workState.isLoading && workState.items.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: const ModuleGLoadingSkeleton(count: 3),
          ),
        ),
      ];
    }
    if (workState.errorMessage != null && workState.items.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: ModuleGErrorState(
              message: workState.errorMessage!,
              onRetry: () =>
                  ref.read(assignmentDiscoveryProvider.notifier).refresh(),
            ),
          ),
        ),
      ];
    }
    if (workState.sortedItems.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: ModuleGEmptyState(
              icon: Icons.handshake_outlined,
              title: workState.filter.hasAnyFilter
                  ? 'No matching paid briefs found'
                  : 'No published paid briefs right now',
              subtitle: workState.filter.hasAnyFilter
                  ? 'Try clearing search terms or filters.'
                  : 'New verified brand assignments will appear here once published.',
              actionLabel: workState.filter.hasAnyFilter
                  ? 'Clear Filters'
                  : null,
              onAction: workState.filter.hasAnyFilter
                  ? () {
                      _searchController.clear();
                      ref
                          .read(assignmentDiscoveryProvider.notifier)
                          .clearFilters();
                    }
                  : null,
            ),
          ),
        ),
      ];
    }

    return [
      SliverPadding(
        padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
        sliver: SliverList.builder(
          itemCount:
              workState.sortedItems.length + (workState.hasMore ? 1 : 0),
          itemBuilder: (context, index) {
            if (index >= workState.sortedItems.length) {
              return Padding(
                padding: const EdgeInsets.only(top: 4, bottom: 12),
                child: Center(
                  child: workState.isLoadingMore
                      ? const CircularProgressIndicator(color: ModuleGColors.ink)
                      : ModuleGPillButton(
                          label: 'Load More Briefs',
                          style: ModuleGButtonStyle.outline,
                          compact: true,
                          onPressed: () => ref
                              .read(assignmentDiscoveryProvider.notifier)
                              .loadMore(),
                        ),
                ),
              );
            }
            return _buildPaidBriefCard(
              raw: workState.sortedItems[index],
              roleContextAsync: roleContextAsync,
              ownedIdsAsync: ownedIdsAsync,
              roleContext: roleContext,
              ownedIds: ownedIds,
              myAppsByAssignment: myAppsByAssignment,
            );
          },
        ),
      ),
    ];
  }

  List<Widget> _buildCreatorCollabsSlivers({
    required double hPad,
    required CollabDiscoveryState collabState,
    required String? currentUserId,
    required bool canExpressInterest,
  }) {
    if (collabState.isLoading && collabState.items.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: const ModuleGLoadingSkeleton(count: 3),
          ),
        ),
      ];
    }
    if (collabState.errorMessage != null && collabState.items.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: ModuleGErrorState(
              message: collabState.errorMessage!,
              onRetry: () =>
                  ref.read(collabDiscoveryProvider.notifier).refresh(),
            ),
          ),
        ),
      ];
    }
    if (collabState.items.isEmpty) {
      return [
        SliverToBoxAdapter(
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: hPad),
            child: ModuleGEmptyState(
              icon: Icons.groups_outlined,
              title: collabState.filter.hasAnyFilter
                  ? 'No matching collaborations'
                  : 'No published creative collaborations yet',
              subtitle: collabState.filter.hasAnyFilter
                  ? 'Try clearing search terms or filters.'
                  : 'Be the first creator to post a non-paid creative shoot, film, or podcast collaboration!',
              actionLabel: collabState.filter.hasAnyFilter
                  ? 'Clear Filters'
                  : null,
              onAction: collabState.filter.hasAnyFilter
                  ? () {
                      _searchController.clear();
                      ref.read(collabDiscoveryProvider.notifier).clearFilters();
                    }
                  : null,
            ),
          ),
        ),
      ];
    }

    return [
      SliverPadding(
        padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
        sliver: SliverList.builder(
          itemCount: collabState.items.length + (collabState.hasMore ? 1 : 0),
          itemBuilder: (context, index) {
            if (index >= collabState.items.length) {
              return Padding(
                padding: const EdgeInsets.only(top: 4, bottom: 12),
                child: Center(
                  child: collabState.isLoadingMore
                      ? const CircularProgressIndicator(color: ModuleGColors.ink)
                      : ModuleGPillButton(
                          label: 'Load More Collabs',
                          style: ModuleGButtonStyle.outline,
                          compact: true,
                          onPressed: () => ref
                              .read(collabDiscoveryProvider.notifier)
                              .loadMore(),
                        ),
                ),
              );
            }
            return _buildCreatorCollabCard(
              req: collabState.items[index],
              currentUserId: currentUserId,
              canExpressInterest: canExpressInterest,
            );
          },
        ),
      ),
    ];
  }

  Widget _buildPaidBriefCard({
    required AssignmentEntity raw,
    required AsyncValue<UserRoleContext> roleContextAsync,
    required AsyncValue<Set<String>> ownedIdsAsync,
    required UserRoleContext? roleContext,
    required Set<String>? ownedIds,
    required Map<String, ModuleGApplicationEntity> myAppsByAssignment,
  }) {
    final myApp = myAppsByAssignment[raw.id];
    final hasApplied = myApp != null;
    final brief = raw.copyWith(hasApplied: hasApplied);
    final perms = AssignmentPermissions.evaluate(
      isAuthLoading:
          roleContextAsync.isLoading ||
          (roleContext?.hasBrandRole == true && ownedIdsAsync.isLoading),
      roleContext: roleContext,
      assignment: brief,
      serverOwnedAssignmentIds: ownedIds,
    );

    final String ctaLabel;
    final bool ctaDisabled;
    if (perms.canManageBrief) {
      ctaLabel = 'Manage';
      ctaDisabled = false;
    } else if (myApp != null) {
      ctaLabel = switch (myApp.status) {
        ModuleGApplicationStatus.shortlisted => 'Shortlisted',
        ModuleGApplicationStatus.accepted => 'Accepted ✓',
        ModuleGApplicationStatus.rejected => 'Closed',
        ModuleGApplicationStatus.underReview => 'Under Review',
        ModuleGApplicationStatus.submitted => 'Applied',
        ModuleGApplicationStatus.withdrawn => 'Apply',
      };
      ctaDisabled = false;
    } else if (!brief.isOpenForApplications) {
      ctaLabel = 'Closed';
      ctaDisabled = true;
    } else if (perms.canApply) {
      ctaLabel = 'Apply';
      ctaDisabled = false;
    } else {
      ctaLabel = 'View Details';
      ctaDisabled = false;
    }

    return AssignmentCard(
      assignment: brief,
      ctaLabel: ctaLabel,
      ctaDisabled: ctaDisabled,
      onTapCard: () async {
        await Navigator.push(
          context,
          MaterialPageRoute<void>(
            builder: (_) => G03AssignmentDetailScreen(
              assignmentId: brief.id,
              initialAssignment: brief,
            ),
          ),
        );
        if (mounted) {
          ref.read(moduleGMyApplicationsProvider.notifier).load();
        }
      },
      onTapBrand: brief.brandId.isNotEmpty
          ? () => Navigator.push(
              context,
              MaterialPageRoute<void>(
                builder: (_) =>
                    D10BrandPublicProfileScreen(brandId: brief.brandId),
              ),
            )
          : null,
      onTapApply: () async {
        if (perms.canManageBrief) {
          await Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => G07ManageAssignmentScreen(
                assignmentId: brief.id,
                initialAssignment: brief,
              ),
            ),
          );
        } else if (perms.canApply &&
            !hasApplied &&
            brief.isOpenForApplications) {
          await Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => G03BApplyPitchScreen(assignment: brief),
            ),
          );
        } else {
          await Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => G03AssignmentDetailScreen(
                assignmentId: brief.id,
                initialAssignment: brief,
              ),
            ),
          );
        }
        if (mounted) {
          ref.read(moduleGMyApplicationsProvider.notifier).load();
        }
      },
    );
  }

  Widget _buildCreatorCollabCard({
    required CollabRequestEntity req,
    required String? currentUserId,
    required bool canExpressInterest,
  }) {
    final isAuthor = req.isOwnedByUser(currentUserId);
    final hasResponded = req.viewerState?.hasResponded == true;

    return CreatorCollabCard(
      request: req,
      currentUserId: currentUserId,
      canExpressInterest: canExpressInterest,
      onTapCard: () async {
        await Navigator.push(
          context,
          MaterialPageRoute<void>(
            builder: (_) =>
                CollabDetailScreen(requestId: req.id, initialRequest: req),
          ),
        );
        if (mounted) {
          ref.read(collabDiscoveryProvider.notifier).refresh();
        }
      },
      onTapAuthor: () => Navigator.push(
        context,
        MaterialPageRoute<void>(
          builder: (_) => D09CreatorPublicProfileScreen(
            profileId: req.authorUserId,
          ),
        ),
      ),
      onTapAction: () async {
        if (isAuthor) {
          await Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => CollabIncomingInterestsScreen(
                requestId: req.id,
                initialRequest: req,
              ),
            ),
          );
        } else if (!hasResponded &&
            canExpressInterest &&
            req.effectiveStatus == CollabRequestStatus.published &&
            req.totalOpenSlots > 0) {
          final submitted = await ExpressInterestSheet.show(
            context,
            request: req,
          );
          if (submitted != null && mounted) {
            ref.read(collabDiscoveryProvider.notifier).refresh();
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Submitted! The author will review your pitch.'),
                backgroundColor: AppColors.success,
                behavior: SnackBarBehavior.floating,
              ),
            );
          }
        } else {
          await Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) =>
                  CollabDetailScreen(requestId: req.id, initialRequest: req),
            ),
          );
        }
      },
    );
  }
}

class _SectionRetryBanner extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const _SectionRetryBanner({required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: ModuleGColors.errorBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: ModuleGColors.dangerBorder),
      ),
      child: Row(
        children: [
          const Icon(Icons.error_outline_rounded,
              size: 18, color: ModuleGColors.error),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: ModuleGColors.error,
              ),
            ),
          ),
          TextButton(
            onPressed: onRetry,
            child: const Text(
              'Retry',
              style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12),
            ),
          ),
        ],
      ),
    );
  }
}

class _CollabHeaderButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final int badgeCount;
  final VoidCallback onTap;

  const _CollabHeaderButton({
    required this.icon,
    required this.tooltip,
    this.badgeCount = 0,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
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
                Icon(icon, size: 19, color: AppColors.textPrimary),
                if (badgeCount > 0)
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
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _CollabCreationCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final bool primary;
  final VoidCallback onTap;

  const _CollabCreationCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.primary,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: primary ? ModuleGColors.primary : ModuleGColors.surface,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          constraints: const BoxConstraints(minHeight: 54),
          padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: primary ? ModuleGColors.ink : ModuleGColors.border,
              width: 1.4,
            ),
          ),
          child: Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: primary
                      ? ModuleGColors.ink
                      : ModuleGColors.tintYellow,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(
                  icon,
                  size: 18,
                  color: primary ? ModuleGColors.primary : ModuleGColors.ink,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w900,
                        color: ModuleGColors.ink,
                      ),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      subtitle,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: ModuleGColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 4),
              const Icon(
                Icons.arrow_forward_rounded,
                size: 17,
                color: ModuleGColors.ink,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
