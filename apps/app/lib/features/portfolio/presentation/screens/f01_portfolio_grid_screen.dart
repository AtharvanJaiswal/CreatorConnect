import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../controllers/portfolio_controllers.dart';
import '../dialogs/dlg_f03_quota_paywall_sheet.dart';
import '../widgets/media_type_picker_sheet.dart';
import '../widgets/portfolio_card_widget.dart';
import 'f02_portfolio_empty_screen.dart';
import 'f03_add_cloud_link_screen.dart';
import 'f04_direct_media_upload_screen.dart';
import 'f06_portfolio_item_detail_screen.dart';
import 'f09_portfolio_banner_screen.dart';

/// F01: My Portfolio / Owner View (SCR-024) matching Module F UI specification.
class F01PortfolioGridScreen extends ConsumerStatefulWidget {
  const F01PortfolioGridScreen({super.key});

  @override
  ConsumerState<F01PortfolioGridScreen> createState() => _F01PortfolioGridScreenState();
}

class _F01PortfolioGridScreenState extends ConsumerState<F01PortfolioGridScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(ownerPortfolioProvider.notifier).loadPortfolio();
    });
  }

  void _openAddSheet(BuildContext context) {
    MediaTypePickerSheet.show(
      context,
      onSelectCloudLink: () {
        Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const F03AddCloudLinkScreen()),
        );
      },
      onSelectDirectUpload: () {
        Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const F04DirectMediaUploadScreen()),
        );
      },
      onSelectBanner: () {
        Navigator.of(context).push(
          MaterialPageRoute(builder: (_) => const F09PortfolioBannerScreen()),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(ownerPortfolioProvider);
    final notifier = ref.read(ownerPortfolioProvider.notifier);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.backgroundPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        title: const Text(
          'My Portfolio',
          style: TextStyle(
            fontSize: 18,
            fontWeight: FontWeight.w900,
            color: AppColors.textPrimary,
          ),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh_rounded, color: AppColors.textPrimary),
            tooltip: 'Refresh',
            onPressed: () => notifier.loadPortfolio(forceRefresh: true),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 14),
            child: InkWell(
              onTap: () => _openAddSheet(context),
              borderRadius: BorderRadius.circular(999),
              child: Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.textPrimary, width: 1.8),
                ),
                child: const Icon(
                  Icons.add_rounded,
                  color: AppColors.textPrimary,
                  size: 20,
                ),
              ),
            ),
          ),
        ],
      ),
      body: _buildBody(context, state, notifier),
    );
  }

  Widget _buildBody(
    BuildContext context,
    OwnerPortfolioState state,
    OwnerPortfolioNotifier notifier,
  ) {
    if (state.isLoading && state.items.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.textPrimary),
      );
    }

    if (state.errorMessage != null && state.items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline_rounded, size: 44, color: AppColors.error),
              const SizedBox(height: 12),
              Text(
                state.errorMessage!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => notifier.loadPortfolio(forceRefresh: true),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.textPrimary,
                  foregroundColor: Colors.white,
                ),
                child: const Text('Try Again'),
              ),
            ],
          ),
        ),
      );
    }

    if (state.items.isEmpty) {
      return F02PortfolioEmptyScreen(
        onLinkCloudFolder: () {
          Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => const F03AddCloudLinkScreen()),
          );
        },
        onUploadMedia: () {
          Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => const F04DirectMediaUploadScreen()),
          );
        },
      );
    }

    final filtered = state.filteredItems;
    final isAll = state.activeFilter.toUpperCase() == 'ALL';
    final hero = isAll ? state.heroItem : null;
    final gridItems = isAll ? state.gridItems : filtered;

    return RefreshIndicator(
      color: AppColors.textPrimary,
      onRefresh: () => notifier.loadPortfolio(forceRefresh: true),
      child: CustomScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          // 1. Quota Bar
          SliverToBoxAdapter(
            child: _buildQuotaBar(context, state.items.length),
          ),

          // 2. Filter Chips
          SliverToBoxAdapter(
            child: _buildFilterChips(state, notifier),
          ),

          // 3. Pinned Hero Card (if ALL filter and hero exists)
          if (hero != null) ...[
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(14, 8, 14, 12),
                child: PortfolioCardWidget(
                  item: hero,
                  isHero: true,
                  onTap: () {
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => F06PortfolioItemDetailScreen(
                          itemId: hero.id,
                          initialItem: hero,
                          isOwner: true,
                        ),
                      ),
                    );
                  },
                ),
              ),
            ),
          ],

          // 4. 2-Column Grid
          if (gridItems.isNotEmpty) ...[
            SliverPadding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              sliver: SliverGrid(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                  childAspectRatio: 0.85,
                ),
                delegate: SliverChildBuilderDelegate(
                  (context, index) {
                    final item = gridItems[index];
                    return PortfolioCardWidget(
                      item: item,
                      isHero: false,
                      onTap: () {
                        Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => F06PortfolioItemDetailScreen(
                              itemId: item.id,
                              initialItem: item,
                              isOwner: true,
                            ),
                          ),
                        );
                      },
                    );
                  },
                  childCount: gridItems.length,
                ),
              ),
            ),
          ] else if (hero == null) ...[
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.all(32),
                child: Center(
                  child: Text(
                    'No items match this filter.',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              ),
            ),
          ],

          const SliverToBoxAdapter(
            child: SizedBox(height: 32),
          ),
        ],
      ),
    );
  }

  Widget _buildQuotaBar(BuildContext context, int count) {
    const int limit = 10;
    final double pct = (count / limit).clamp(0.0, 1.0);
    final bool isWarn = pct >= 0.7;

    return InkWell(
      onTap: () {
        showModalBottomSheet(
          context: context,
          backgroundColor: Colors.transparent,
          builder: (_) => DlgF03QuotaPaywallSheet(currentItemCount: count),
        );
      },
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
        color: AppColors.backgroundPrimary,
        child: Column(
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Portfolio items',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textMuted,
                  ),
                ),
                Text(
                  '$count / $limit free',
                  style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            Container(
              height: 5,
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Align(
                alignment: Alignment.centerLeft,
                child: FractionallySizedBox(
                  widthFactor: pct,
                  child: Container(
                    decoration: BoxDecoration(
                      color: isWarn ? AppColors.warning : AppColors.success,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilterChips(OwnerPortfolioState state, OwnerPortfolioNotifier notifier) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
      child: Row(
        children: [
          _buildChip(
            label: 'All (${state.allCount})',
            isSelected: state.activeFilter == 'ALL',
            onTap: () => notifier.setFilter('ALL'),
          ),
          if (state.driveCount > 0) ...[
            const SizedBox(width: 6),
            _buildChip(
              label: '📁 Drive (${state.driveCount})',
              isSelected: state.activeFilter == 'DRIVE',
              onTap: () => notifier.setFilter('DRIVE'),
            ),
          ],
          if (state.reelsCount > 0) ...[
            const SizedBox(width: 6),
            _buildChip(
              label: '🎞 Reels (${state.reelsCount})',
              isSelected: state.activeFilter == 'REELS',
              onTap: () => notifier.setFilter('REELS'),
            ),
          ],
          if (state.imagesCount > 0) ...[
            const SizedBox(width: 6),
            _buildChip(
              label: '📸 Images (${state.imagesCount})',
              isSelected: state.activeFilter == 'IMAGES',
              onTap: () => notifier.setFilter('IMAGES'),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildChip({
    required String label,
    required bool isSelected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.textPrimary : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: isSelected ? AppColors.textPrimary : AppColors.border,
            width: 1.2,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
            color: isSelected ? Colors.white : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }
}
