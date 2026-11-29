import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/portfolio_entities.dart';

/// Reusable Portfolio Card Widget supporting both Hero (full-width pinned)
/// and Grid (2-column compact) layouts matching Module F UI specification.
class PortfolioCardWidget extends StatelessWidget {
  final PortfolioItem item;
  final bool isHero;
  final VoidCallback? onTap;

  const PortfolioCardWidget({
    super.key,
    required this.item,
    this.isHero = false,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    if (isHero) {
      return _buildHeroCard(context);
    }
    return _buildGridCard(context);
  }

  /// Full-width pinned hero layout
  Widget _buildHeroCard(BuildContext context) {
    final thumbUrl = item.primaryThumbnailUrl;

    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppColors.textPrimary, width: 2),
          boxShadow: const [
            BoxShadow(
              color: Color(0x14000000),
              offset: Offset(0, 4),
              blurRadius: 10,
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Hero Thumbnail
            Container(
              height: 170,
              decoration: BoxDecoration(
                gradient: thumbUrl == null
                    ? const LinearGradient(
                        colors: [Color(0xFF14110F), Color(0xFF333333)],
                        begin: Alignment.topLeft,
                        end: Alignment.bottomRight,
                      )
                    : null,
              ),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (thumbUrl != null)
                    SafeImage(
                      url: thumbUrl,
                      fit: BoxFit.cover,
                      errorWidget: _buildHeroPlaceholder(),
                    )
                  else
                    _buildHeroPlaceholder(),

                  // Top Left: Pinned badge
                  Positioned(
                    top: 10,
                    left: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: AppColors.primary,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.textPrimary, width: 1.5),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            '★ Pinned',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w900,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),

                  // Bottom Left: Cloud / Media Badge
                  Positioned(
                    bottom: 10,
                    left: 10,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: _badgeColor(item),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: Colors.white24, width: 1),
                      ),
                      child: Text(
                        item.mediaBadgeLabel,
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),

                  // Center Play Icon if video
                  if (item.primaryMediaAsset?.isVideo == true)
                    Center(
                      child: Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.5),
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(
                          Icons.play_arrow_rounded,
                          color: Colors.white,
                          size: 30,
                        ),
                      ),
                    ),
                ],
              ),
            ),

            // Hero Body
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      // Subtitle / Provider Tag
                      Text(
                        item.isExternalLink ? item.cloudProviderName : (item.primaryMediaAsset?.mediaType.value ?? 'Project'),
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      // Visibility Pill
                      _buildVisibilityPill(item.visibility),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    item.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w900,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  if (item.description != null && item.description!.isNotEmpty) ...[
                    const SizedBox(height: 3),
                    Text(
                      item.description!,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.textSecondary,
                        height: 1.3,
                      ),
                    ),
                  ],
                  const SizedBox(height: 6),
                  Text(
                    item.subtitleSummary,
                    style: const TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textMuted,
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

  /// 2-Column Grid Card Layout
  Widget _buildGridCard(BuildContext context) {
    final thumbUrl = item.primaryThumbnailUrl;

    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: AppColors.border, width: 1.5),
          boxShadow: const [
            BoxShadow(
              color: Color(0x0A000000),
              offset: Offset(0, 2),
              blurRadius: 6,
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Thumbnail
            Container(
              height: 110,
              decoration: BoxDecoration(
                color: _placeholderColor(item),
              ),
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (thumbUrl != null)
                    SafeImage(
                      url: thumbUrl,
                      fit: BoxFit.cover,
                      errorWidget: _buildGridPlaceholder(),
                    )
                  else
                    _buildGridPlaceholder(),

                  // Top Left Badge
                  Positioned(
                    top: 6,
                    left: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                      decoration: BoxDecoration(
                        color: _badgeColor(item),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        item.mediaBadgeLabel,
                        style: const TextStyle(
                          fontSize: 9,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ),

                  // Bottom Right Visibility if not public
                  if (item.visibility != ItemVisibility.public)
                    Positioned(
                      bottom: 6,
                      right: 6,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.65),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          item.visibility.value.toLowerCase(),
                          style: const TextStyle(
                            fontSize: 8.5,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),

            // Card Info
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    item.subtitleSummary,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 10,
                      color: AppColors.textMuted,
                      fontWeight: FontWeight.w600,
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

  Widget _buildHeroPlaceholder() {
    return Center(
      child: Icon(
        item.isExternalLink ? Icons.cloud_outlined : Icons.folder_open_rounded,
        size: 44,
        color: Colors.white38,
      ),
    );
  }

  Widget _buildGridPlaceholder() {
    return Center(
      child: Icon(
        item.isExternalLink
            ? Icons.link_rounded
            : (item.primaryMediaAsset?.isVideo == true
                ? Icons.movie_outlined
                : Icons.image_outlined),
        size: 32,
        color: AppColors.textSecondary.withValues(alpha: 0.4),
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
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: fg.withValues(alpha: 0.2), width: 1),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 9.5,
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

  Color _placeholderColor(PortfolioItem item) {
    if (item.isGoogleDrive) return const Color(0xFFE8F0FE);
    if (item.isDropbox) return const Color(0xFFE6F0FF);
    if (item.isOneDrive) return const Color(0xFFEBF3FC);

    final asset = item.primaryMediaAsset;
    if (asset != null) {
      switch (asset.mediaType) {
        case MediaType.video:
          return const Color(0xFFFFECE0);
        case MediaType.image:
          return const Color(0xFFE8F5E9);
        case MediaType.audio:
          return const Color(0xFFF3E5F5);
        case MediaType.document:
          return const Color(0xFFE0F7FA);
      }
    }
    return AppColors.backgroundSecondary;
  }
}
