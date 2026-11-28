import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/portfolio_entities.dart';
import '../controllers/portfolio_controllers.dart';
import '../dialogs/dlg_f06_link_launch_failure_dialog.dart';
import 'f07_edit_project_screen.dart';

/// F06: Portfolio Item Detail / Drive Viewer (SCR-027) matching Module F UI specification.
class F06PortfolioItemDetailScreen extends ConsumerStatefulWidget {
  final String itemId;
  final PortfolioItem? initialItem;
  final bool isOwner;

  const F06PortfolioItemDetailScreen({
    super.key,
    required this.itemId,
    this.initialItem,
    this.isOwner = true,
  });

  @override
  ConsumerState<F06PortfolioItemDetailScreen> createState() => _F06PortfolioItemDetailScreenState();
}

class _F06PortfolioItemDetailScreenState extends ConsumerState<F06PortfolioItemDetailScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(portfolioDetailProvider(widget.itemId).notifier).loadDetail();
    });
  }

  Future<void> _launchExternalUrl(String url) async {
    try {
      final uri = Uri.tryParse(url.trim());
      if (uri != null && await canLaunchUrl(uri)) {
        final success = await launchUrl(uri, mode: LaunchMode.externalApplication);
        if (!success && mounted) {
          _showLaunchFailure(url);
        }
      } else if (mounted) {
        _showLaunchFailure(url);
      }
    } catch (_) {
      if (mounted) {
        _showLaunchFailure(url);
      }
    }
  }

  void _showLaunchFailure(String url) {
    showDialog(
      context: context,
      builder: (_) => DlgF06LinkLaunchFailureDialog(url: url),
    );
  }

  @override
  Widget build(BuildContext context) {
    final detailState = ref.watch(portfolioDetailProvider(widget.itemId));
    final item = detailState.item ?? widget.initialItem;

    if (item == null) {
      return Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        appBar: AppBar(
          backgroundColor: AppColors.backgroundPrimary,
          elevation: 0,
        ),
        body: Center(
          child: detailState.isLoading
              ? const CircularProgressIndicator(color: AppColors.textPrimary)
              : Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(Icons.error_outline_rounded, size: 44, color: AppColors.error),
                    const SizedBox(height: 12),
                    Text(
                      detailState.errorMessage ?? 'Project not found or private',
                      style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                    ),
                    const SizedBox(height: 16),
                    ElevatedButton(
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Text('Back'),
                    ),
                  ],
                ),
        ),
      );
    }

    final thumbUrl = item.primaryThumbnailUrl;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        top: false,
        child: Column(
          children: [
            Expanded(
              child: CustomScrollView(
                slivers: [
                  // Hero Header with Back and Action icons
                  SliverAppBar(
                    expandedHeight: 220,
                    pinned: true,
                    backgroundColor: const Color(0xFF14110F),
                    elevation: 0,
                    leading: Container(
                      margin: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.5),
                        shape: BoxShape.circle,
                      ),
                      child: IconButton(
                        icon: const Icon(Icons.arrow_back_rounded, color: Colors.white, size: 20),
                        onPressed: () => Navigator.of(context).pop(),
                      ),
                    ),
                    actions: [
                      if (widget.isOwner)
                        Container(
                          margin: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: Colors.black.withValues(alpha: 0.5),
                            shape: BoxShape.circle,
                          ),
                          child: IconButton(
                            icon: const Icon(Icons.edit_rounded, color: Colors.white, size: 18),
                            onPressed: () async {
                              await Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => F07EditProjectScreen(
                                    itemId: item.id,
                                    initialItem: item,
                                  ),
                                ),
                              );
                              ref.read(portfolioDetailProvider(widget.itemId).notifier).loadDetail();
                              ref.read(ownerPortfolioProvider.notifier).loadPortfolio(forceRefresh: true);
                            },
                          ),
                        ),
                    ],
                    flexibleSpace: FlexibleSpaceBar(
                      background: Stack(
                        fit: StackFit.expand,
                        children: [
                          if (thumbUrl != null)
                            SafeImage(
                              url: thumbUrl,
                              fit: BoxFit.cover,
                              errorWidget: _buildHeroPlaceholder(item),
                            )
                          else
                            _buildHeroPlaceholder(item),

                          // Badges overlay at bottom of hero
                          Positioned(
                            bottom: 12,
                            left: 14,
                            right: 14,
                            child: Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                  decoration: BoxDecoration(
                                    color: _badgeColor(item),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    item.mediaBadgeLabel,
                                    style: const TextStyle(
                                      fontSize: 10.5,
                                      fontWeight: FontWeight.w800,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                                const Spacer(),
                                if (item.media.isNotEmpty)
                                  Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                                    decoration: BoxDecoration(
                                      color: Colors.black.withValues(alpha: 0.65),
                                      borderRadius: BorderRadius.circular(999),
                                    ),
                                    child: Text(
                                      '${item.media.length} media item${item.media.length > 1 ? 's' : ''}',
                                      style: const TextStyle(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w700,
                                        color: Colors.white,
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // Content Body
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // Visibility & Pinned Pills
                          Row(
                            children: [
                              _buildVisibilityPill(item.visibility),
                              if (item.displayOrder == 0) ...[
                                const SizedBox(width: 6),
                                Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                  decoration: BoxDecoration(
                                    color: AppColors.primary,
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(color: AppColors.textPrimary, width: 1.2),
                                  ),
                                  child: const Text(
                                    '★ Pinned',
                                    style: TextStyle(
                                      fontSize: 9.5,
                                      fontWeight: FontWeight.w900,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                ),
                              ],
                            ],
                          ),
                          const SizedBox(height: 10),

                          // Project Title
                          Text(
                            item.title,
                            style: const TextStyle(
                              fontSize: 18,
                              fontWeight: FontWeight.w900,
                              color: AppColors.textPrimary,
                              height: 1.3,
                            ),
                          ),
                          const SizedBox(height: 10),

                          // Description
                          if (item.description != null && item.description!.isNotEmpty) ...[
                            Text(
                              item.description!,
                              style: const TextStyle(
                                fontSize: 13,
                                color: AppColors.textSecondary,
                                height: 1.5,
                              ),
                            ),
                            const SizedBox(height: 16),
                          ],

                          // Tags
                          if (item.tags.isNotEmpty) ...[
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: item.tags.map((tag) {
                                return Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                  decoration: BoxDecoration(
                                    color: AppColors.backgroundSecondary,
                                    borderRadius: BorderRadius.circular(999),
                                    border: Border.all(color: AppColors.border, width: 1),
                                  ),
                                  child: Text(
                                    '#$tag',
                                    style: const TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                );
                              }).toList(),
                            ),
                            const SizedBox(height: 18),
                          ],

                          // External Link Button (Google Drive / Dropbox / Web)
                          if (item.isExternalLink) ...[
                            SizedBox(
                              width: double.infinity,
                              height: 48,
                              child: OutlinedButton.icon(
                                onPressed: () => _launchExternalUrl(item.externalUrl!),
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: AppColors.textPrimary,
                                  backgroundColor: Colors.white,
                                  side: const BorderSide(color: AppColors.textPrimary, width: 1.8),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                ),
                                icon: const Icon(Icons.open_in_browser_rounded, size: 18),
                                label: Text(
                                  item.isGoogleDrive ? 'Open Folder in Google Drive' : 'Open Link in Browser',
                                  style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800),
                                ),
                              ),
                            ),
                            const SizedBox(height: 16),
                          ],

                          // Attached Media Assets List
                          if (item.media.isNotEmpty) ...[
                            const Text(
                              'Media Assets',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            const SizedBox(height: 10),
                            ListView.separated(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              itemCount: item.media.length,
                              separatorBuilder: (_, __) => const SizedBox(height: 8),
                              itemBuilder: (context, idx) {
                                final pm = item.media[idx];
                                final asset = pm.mediaAsset;
                                final name = asset?.originalName ?? 'Asset #${idx + 1}';
                                final typeStr = asset?.mediaType.value ?? 'FILE';
                                final sizeStr = asset != null
                                    ? '${(asset.byteSize / (1024 * 1024)).toStringAsFixed(1)} MB'
                                    : '';

                                return Container(
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(12),
                                    border: Border.all(color: AppColors.border, width: 1.2),
                                  ),
                                  child: Row(
                                    children: [
                                      Container(
                                        width: 36,
                                        height: 36,
                                        decoration: BoxDecoration(
                                          color: AppColors.backgroundSecondary,
                                          borderRadius: BorderRadius.circular(8),
                                        ),
                                        child: const Icon(
                                          Icons.attachment_rounded,
                                          color: AppColors.textPrimary,
                                          size: 18,
                                        ),
                                      ),
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              name,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.w700,
                                                color: AppColors.textPrimary,
                                              ),
                                            ),
                                            Text(
                                              '$typeStr ${sizeStr.isNotEmpty ? '· $sizeStr' : ''}',
                                              style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Bottom CTAs
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: AppColors.border, width: 1)),
              ),
              child: widget.isOwner
                  ? SizedBox(
                      width: double.infinity,
                      height: 48,
                      child: ElevatedButton.icon(
                        onPressed: () async {
                          await Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => F07EditProjectScreen(
                                itemId: item.id,
                                initialItem: item,
                              ),
                            ),
                          );
                          ref.read(portfolioDetailProvider(widget.itemId).notifier).loadDetail();
                          ref.read(ownerPortfolioProvider.notifier).loadPortfolio(forceRefresh: true);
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
                        icon: const Icon(Icons.edit_rounded, size: 18),
                        label: const Text(
                          'Edit Project',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900),
                        ),
                      ),
                    )
                  : Row(
                      children: [
                        Expanded(
                          child: SizedBox(
                            height: 46,
                            child: OutlinedButton(
                              onPressed: () {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('Starting message request…'),
                                    backgroundColor: AppColors.textPrimary,
                                  ),
                                );
                              },
                              style: OutlinedButton.styleFrom(
                                side: const BorderSide(color: AppColors.textPrimary, width: 1.8),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              ),
                              child: const Text(
                                'Message Creator',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: SizedBox(
                            height: 46,
                            child: ElevatedButton(
                              onPressed: () {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('Assignment and hiring proposal initiated!'),
                                    backgroundColor: AppColors.success,
                                  ),
                                );
                              },
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 0,
                                side: const BorderSide(color: AppColors.textPrimary, width: 2),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              ),
                              child: const Text(
                                'Hire for Work',
                                style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w900),
                              ),
                            ),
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

  Widget _buildHeroPlaceholder(PortfolioItem item) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF14110F), Color(0xFF2C2C2C)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Center(
        child: Icon(
          item.isExternalLink ? Icons.cloud_outlined : Icons.folder_open_rounded,
          size: 56,
          color: Colors.white24,
        ),
      ),
    );
  }

  Widget _buildVisibilityPill(ItemVisibility visibility) {
    Color bg;
    Color fg;
    String label = visibility.value;

    switch (visibility) {
      case ItemVisibility.public:
        bg = AppColors.accentMint.withValues(alpha: 0.4);
        fg = const Color(0xFF1B6A42);
        label = 'Public';
        break;
      case ItemVisibility.unlisted:
        bg = const Color(0xFFEFE9DC);
        fg = AppColors.textSecondary;
        label = 'Unlisted';
        break;
      case ItemVisibility.private:
        bg = const Color(0xFFFDE8E6);
        fg = AppColors.error;
        label = 'Private';
        break;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: fg.withValues(alpha: 0.3), width: 1),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w800,
          color: fg,
        ),
      ),
    );
  }

  Color _badgeColor(PortfolioItem item) {
    if (item.isGoogleDrive) return const Color(0xFF4285F4);
    if (item.isDropbox) return const Color(0xFF0061FF);
    if (item.isOneDrive) return const Color(0xFF0078D4);
    if (item.isExternalLink) return const Color(0xFF2C3E50);

    final asset = item.primaryMediaAsset;
    if (asset != null) {
      switch (asset.mediaType) {
        case MediaType.video:
          return const Color(0xFFE65100);
        case MediaType.image:
          return const Color(0xFF2E7D32);
        case MediaType.audio:
          return const Color(0xFF6A1B9A);
        case MediaType.document:
          return const Color(0xFF00838F);
      }
    }
    return const Color(0xFF14110F);
  }
}
