import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../controllers/portfolio_controllers.dart';
import '../widgets/portfolio_card_widget.dart';
import 'f06_portfolio_item_detail_screen.dart';

/// F08: Public Portfolio — Visitor View (SCR-024) matching Module F UI specification.
/// Displays public portfolio items for a creator, retrieved via GET /api/v1/profiles/public/creator/:id.
class F08PublicPortfolioShowcaseScreen extends ConsumerStatefulWidget {
  final String creatorIdOrUserId;
  final String creatorName;
  final String? creatorAvatarUrl;
  final String? creatorRole;
  final bool isVerified;

  const F08PublicPortfolioShowcaseScreen({
    super.key,
    required this.creatorIdOrUserId,
    required this.creatorName,
    this.creatorAvatarUrl,
    this.creatorRole,
    this.isVerified = false,
  });

  @override
  ConsumerState<F08PublicPortfolioShowcaseScreen> createState() =>
      _F08PublicPortfolioShowcaseScreenState();
}

class _F08PublicPortfolioShowcaseScreenState
    extends ConsumerState<F08PublicPortfolioShowcaseScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref
          .read(publicPortfolioProvider(widget.creatorIdOrUserId).notifier)
          .loadPublicShowcase();
    });
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(publicPortfolioProvider(widget.creatorIdOrUserId));
    final notifier =
        ref.read(publicPortfolioProvider(widget.creatorIdOrUserId).notifier);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.backgroundPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded, color: AppColors.textPrimary),
          onPressed: () => Navigator.of(context).pop(),
        ),
        title: const Text(
          'Portfolio',
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w900,
            color: AppColors.textPrimary,
          ),
        ),
        centerTitle: true,
        actions: [
          IconButton(
            icon: const Icon(Icons.share_outlined, color: AppColors.textPrimary),
            onPressed: () {
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Portfolio link copied to clipboard!'),
                  backgroundColor: AppColors.textPrimary,
                ),
              );
            },
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            // Creator Mini Header
            _buildCreatorMiniHeader(),

            // Filter Chips
            if (state.items.isNotEmpty) _buildFilterChips(state, notifier),

            // Content Grid / Empty / Loading
            Expanded(
              child: _buildContent(context, state, notifier),
            ),

            // Bottom CTA: Hire Creator
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: AppColors.border, width: 1)),
              ),
              child: SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton(
                  onPressed: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        content: Text('Initiating collaboration proposal for ${widget.creatorName}!'),
                        backgroundColor: AppColors.success,
                      ),
                    );
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primary,
                    foregroundColor: AppColors.textPrimary,
                    elevation: 0,
                    side: const BorderSide(color: AppColors.textPrimary, width: 2),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: Text(
                    'Hire ${widget.creatorName} for Work',
                    style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w900),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCreatorMiniHeader() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(bottom: BorderSide(color: AppColors.border, width: 1)),
      ),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: AppColors.primary,
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.textPrimary, width: 1.8),
            ),
            clipBehavior: Clip.antiAlias,
            child: widget.creatorAvatarUrl != null
                ? SafeImage(
                    url: widget.creatorAvatarUrl,
                    fit: BoxFit.cover,
                    errorWidget: _buildInitials(),
                  )
                : _buildInitials(),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        widget.creatorName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w900,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                    if (widget.isVerified) ...[
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: AppColors.accentMint.withValues(alpha: 0.3),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: const Text(
                          '✓ Verified',
                          style: TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF1B6A42),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  widget.creatorRole ?? 'Creator & Production Professional',
                  style: const TextStyle(
                    fontSize: 10.5,
                    color: AppColors.textMuted,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildInitials() {
    final initial = widget.creatorName.isNotEmpty ? widget.creatorName[0].toUpperCase() : 'C';
    return Center(
      child: Text(
        initial,
        style: const TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w900,
          color: AppColors.textPrimary,
        ),
      ),
    );
  }

  Widget _buildFilterChips(PublicPortfolioState state, PublicPortfolioNotifier notifier) {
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
              label: '🎞 Video (${state.reelsCount})',
              isSelected: state.activeFilter == 'REELS',
              onTap: () => notifier.setFilter('REELS'),
            ),
          ],
          if (state.imagesCount > 0) ...[
            const SizedBox(width: 6),
            _buildChip(
              label: '📸 Photo (${state.imagesCount})',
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

  Widget _buildContent(
    BuildContext context,
    PublicPortfolioState state,
    PublicPortfolioNotifier notifier,
  ) {
    if (state.isLoading && state.items.isEmpty) {
      return const Center(child: CircularProgressIndicator(color: AppColors.textPrimary));
    }

    if (state.errorMessage != null && state.items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline_rounded, size: 40, color: AppColors.error),
              const SizedBox(height: 12),
              Text(
                state.errorMessage!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12.5, color: AppColors.textSecondary),
              ),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: () => notifier.loadPublicShowcase(),
                child: const Text('Try Again'),
              ),
            ],
          ),
        ),
      );
    }

    if (state.items.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  color: AppColors.backgroundSecondary,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: const Icon(Icons.folder_open_rounded, size: 30, color: AppColors.textSecondary),
              ),
              const SizedBox(height: 16),
              const Text(
                'No public work yet',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w900,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'This creator has not published any public portfolio projects yet.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                  height: 1.4,
                ),
              ),
            ],
          ),
        ),
      );
    }

    final items = state.filteredItems;

    return RefreshIndicator(
      color: AppColors.textPrimary,
      onRefresh: () => notifier.loadPublicShowcase(),
      child: GridView.builder(
        padding: const EdgeInsets.fromLTRB(14, 8, 14, 20),
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          crossAxisSpacing: 10,
          mainAxisSpacing: 10,
          childAspectRatio: 0.85,
        ),
        itemCount: items.length,
        itemBuilder: (context, index) {
          final item = items[index];
          return PortfolioCardWidget(
            item: item,
            isHero: false,
            onTap: () {
              Navigator.of(context).push(
                MaterialPageRoute(
                  builder: (_) => F06PortfolioItemDetailScreen(
                    itemId: item.id,
                    initialItem: item,
                    isOwner: false,
                  ),
                ),
              );
            },
          );
        },
      ),
    );
  }
}
