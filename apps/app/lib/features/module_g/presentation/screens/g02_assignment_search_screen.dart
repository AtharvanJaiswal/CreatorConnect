import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g03_assignment_detail_screen.dart';

/// G02: Assignment Search & Filters (integrated with GET /api/v1/discovery/assignments).
class G02AssignmentSearchScreen extends ConsumerStatefulWidget {
  final String initialQuery;

  const G02AssignmentSearchScreen({super.key, this.initialQuery = ''});

  @override
  ConsumerState<G02AssignmentSearchScreen> createState() =>
      _G02AssignmentSearchScreenState();
}

class _G02AssignmentSearchScreenState
    extends ConsumerState<G02AssignmentSearchScreen> {
  late final TextEditingController _searchCtrl;

  @override
  void initState() {
    super.initState();
    _searchCtrl = TextEditingController(text: widget.initialQuery);
    if (widget.initialQuery.trim().isNotEmpty) {
      Future.microtask(() {
        if (!mounted) return;
        ref.read(g02AssignmentSearchProvider.notifier).applyFilter(
              ref
                  .read(g02AssignmentSearchProvider)
                  .filter
                  .copyWith(query: widget.initialQuery.trim()),
            );
      });
    }
  }

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  Future<void> _openFilterSheet() async {
    final current = ref.read(g02AssignmentSearchProvider).filter;
    final cats = await ref.read(taxonomyCategoriesProvider.future).catchError(
          (_) => <TaxonomyCategory>[],
        );
    if (!mounted) return;
    final next = await ModuleGDialogs.showAssignmentFilters(
      context,
      currentFilter: current,
      categories: cats,
    );
    if (next != null && mounted) {
      await ref.read(g02AssignmentSearchProvider.notifier).applyFilter(next);
    }
  }

  Future<void> _openSortSheet() async {
    final currentSort = ref.read(g02AssignmentSearchProvider).filter.sortBy;
    final picked = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => SafeArea(
        top: false,
        child: Container(
          decoration: const BoxDecoration(
            color: ModuleGColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: ModuleGColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Text('Sort Loaded Briefs', style: ModuleGTypography.cardTitle()),
              const SizedBox(height: 4),
              Text(
                'Applies to the currently loaded results.',
                style: ModuleGTypography.metadata(),
              ),
              const SizedBox(height: 12),
              for (final opt in const [
                (key: 'relevance', label: 'Relevance / Newest'),
                (key: 'budgetHigh', label: 'Budget: High to Low'),
                (key: 'deadlineSoon', label: 'Deadline: Soonest First'),
              ])
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(
                    opt.label,
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 14,
                    ),
                  ),
                  trailing: currentSort == opt.key
                      ? const Icon(
                          Icons.check_circle_rounded,
                          color: ModuleGColors.success,
                        )
                      : null,
                  onTap: () => Navigator.pop(ctx, opt.key),
                ),
            ],
          ),
        ),
      ),
    );
    if (picked != null && mounted) {
      ref.read(g02AssignmentSearchProvider.notifier).setSort(picked);
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(g02AssignmentSearchProvider);
    final notifier = ref.read(g02AssignmentSearchProvider.notifier);
    final items = state.sortedItems;
    final filter = state.filter;

    final activeChips = <({String label, VoidCallback onRemove})>[
      if (filter.categoryName != null && filter.categoryName!.isNotEmpty)
        (
          label: filter.categoryName!,
          onRemove: () => notifier.applyFilter(
            filter.copyWith(clearCategory: true),
          ),
        ),
      if (filter.location != null && filter.location!.isNotEmpty)
        (
          label: filter.location!,
          onRemove: () => notifier.applyFilter(
            filter.copyWith(clearLocation: true),
          ),
        ),
      if (filter.isRemote != null)
        (
          label: filter.isRemote! ? 'Remote' : 'On-Site',
          onRemove: () => notifier.applyFilter(
            filter.copyWith(clearRemote: true),
          ),
        ),
      if (filter.budgetMinRupees != null || filter.budgetMaxRupees != null)
        (
          label:
              '₹${filter.budgetMinRupees ?? 0}–${filter.budgetMaxRupees != null ? '₹${filter.budgetMaxRupees}' : 'Any'}',
          onRemove: () => notifier.applyFilter(
            filter.copyWith(clearBudget: true),
          ),
        ),
    ];

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            // Header: Back + Pill Search Input + Sort Button
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
              child: Row(
                children: [
                  ModuleGIconButton(
                    icon: Icons.chevron_left_rounded,
                    tooltip: 'Back',
                    onPressed: () => Navigator.pop(context),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Container(
                      height: 44,
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      decoration: BoxDecoration(
                        color: ModuleGColors.surface,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: ModuleGColors.ink,
                          width: 1.5,
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.search_rounded,
                            size: 18,
                            color: ModuleGColors.ink,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _searchCtrl,
                              autofocus: widget.initialQuery.isEmpty,
                              onChanged: notifier.searchWithDebounce,
                              onSubmitted: (val) => notifier.applyFilter(
                                filter.copyWith(query: val.trim()),
                              ),
                              style: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: ModuleGColors.ink,
                              ),
                              decoration: const InputDecoration(
                                hintText: 'Search briefs, skills, city…',
                                hintStyle: TextStyle(
                                  fontSize: 13,
                                  color: ModuleGColors.textMuted,
                                ),
                                border: InputBorder.none,
                                isDense: true,
                                contentPadding: EdgeInsets.zero,
                              ),
                            ),
                          ),
                          if (_searchCtrl.text.isNotEmpty)
                            GestureDetector(
                              onTap: () {
                                _searchCtrl.clear();
                                notifier.applyFilter(filter.copyWith(query: ''));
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
                  ModuleGIconButton(
                    icon: Icons.swap_vert_rounded,
                    tooltip: 'Sort',
                    onPressed: _openSortSheet,
                  ),
                ],
              ),
            ),

            // Result Count + Reset
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    state.isLoading
                        ? 'Searching briefs…'
                        : '${items.length}${state.hasMore ? '+' : ''} brief${items.length == 1 ? '' : 's'} found',
                    style: ModuleGTypography.metadata().copyWith(
                      color: ModuleGColors.textSecondary,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  if (filter.hasAnyFilter)
                    GestureDetector(
                      onTap: () {
                        _searchCtrl.clear();
                        notifier.clearFilters();
                      },
                      child: const Text(
                        'Reset filters',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: ModuleGColors.ink,
                          decoration: TextDecoration.underline,
                        ),
                      ),
                    ),
                ],
              ),
            ),

            // Active Filter Chip Strip + "+ Filter"
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  for (final chip in activeChips) ...[
                    ModuleGChip(
                      label: chip.label,
                      selected: true,
                      trailingIcon: Icons.close_rounded,
                      onTap: chip.onRemove,
                    ),
                    const SizedBox(width: 6),
                  ],
                  ModuleGChip(
                    label: '+ Filter',
                    onTap: _openFilterSheet,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),

            // Results List
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                backgroundColor: ModuleGColors.primary,
                onRefresh: () => notifier.fetchInitial(),
                child: _buildBody(context, state, items, notifier),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    AssignmentDiscoveryState state,
    List items,
    AssignmentDiscoveryNotifier notifier,
  ) {
    if (state.isLoading && items.isEmpty) {
      return const ModuleGLoadingSkeleton(count: 4);
    }

    if (state.errorMessage != null && items.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ModuleGErrorState(
            message: state.errorMessage!,
            onRetry: () => notifier.fetchInitial(),
          ),
        ],
      );
    }

    if (items.isEmpty) {
      return ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ModuleGEmptyState(
            icon: Icons.search_off_rounded,
            title: 'No briefs matched',
            subtitle:
                'Try removing a filter or broadening your search.',
            actionLabel: 'Clear Filters',
            onAction: () {
              _searchCtrl.clear();
              notifier.clearFilters();
            },
          ),
          const SizedBox(height: 10),
          ModuleGPillButton(
            label: 'Back to Discovery',
            style: ModuleGButtonStyle.outline,
            fullWidth: true,
            onPressed: () => Navigator.pop(context),
          ),
        ],
      );
    }

    return ListView.builder(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
      itemCount: items.length + (state.hasMore ? 1 : 0),
      itemBuilder: (context, index) {
        if (index == items.length) {
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: 8),
            child: ModuleGPillButton(
              label: state.isLoadingMore ? 'Loading…' : 'Load More Briefs',
              style: ModuleGButtonStyle.outline,
              fullWidth: true,
              isLoading: state.isLoadingMore,
              onPressed: state.isLoadingMore ? null : notifier.loadMore,
            ),
          );
        }
        final assignment = items[index];
        return AssignmentCard(
          assignment: assignment,
          onTapCard: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => G03AssignmentDetailScreen(
                assignmentId: assignment.id,
                initialAssignment: assignment,
              ),
            ),
          ),
          onTapBrand: () => Navigator.pushNamed(
            context,
            '/profile/detail',
            arguments: {'id': assignment.brandId, 'role': 'BRAND'},
          ),
          onTapApply: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => G03AssignmentDetailScreen(
                assignmentId: assignment.id,
                initialAssignment: assignment,
              ),
            ),
          ),
        );
      },
    );
  }
}
