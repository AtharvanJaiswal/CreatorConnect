import 'package:flutter/material.dart';
import '../theme/app_colors.dart';

/// Returns a valid [NetworkImage] only if the URL is non-empty and has a valid HTTP/HTTPS scheme.
/// Avoids CanvasKit/Web runtime crashes when empty strings or invalid schemas are supplied.
ImageProvider? safeNetworkImage(String? url) {
  if (url == null || url.trim().isEmpty) return null;
  final clean = url.trim();
  final uri = Uri.tryParse(clean);
  if (uri != null &&
      (uri.scheme == 'http' || uri.scheme == 'https') &&
      uri.host.isNotEmpty) {
    return NetworkImage(clean);
  }
  return null;
}

/// Returns a [DecorationImage] only if [safeNetworkImage] resolves to a valid provider.
DecorationImage? safeDecorationImage(String? url, {BoxFit fit = BoxFit.cover}) {
  final provider = safeNetworkImage(url);
  if (provider == null) return null;
  return DecorationImage(image: provider, fit: fit);
}

/// A safe network image widget that validates URL and handles load errors gracefully without crashing.
class SafeImage extends StatelessWidget {
  final String? url;
  final double? width;
  final double? height;
  final BoxFit fit;
  final Widget? errorWidget;

  const SafeImage({
    super.key,
    required this.url,
    this.width,
    this.height,
    this.fit = BoxFit.cover,
    this.errorWidget,
  });

  @override
  Widget build(BuildContext context) {
    final provider = safeNetworkImage(url);
    if (provider == null) {
      return errorWidget ??
          CreatorDefaultImageTemplate(
            width: width,
            height: height,
          );
    }
    return Image(
      image: provider,
      width: width,
      height: height,
      fit: fit,
      gaplessPlayback: true,
      errorBuilder: (context, error, stackTrace) {
        return errorWidget ??
            CreatorDefaultImageTemplate(
              width: width,
              height: height,
            );
      },
    );
  }
}

/// Reusable warm editorial image placeholder template for Module J / D cards,
/// event covers, opportunity thumbnails, and portfolio strips when no real image URL
/// is supplied by the backend or an image fails to load.
class CreatorDefaultImageTemplate extends StatelessWidget {
  final double? width;
  final double? height;
  final IconData icon;
  final String? label;
  final Color accentColor;
  final BorderRadius? borderRadius;

  const CreatorDefaultImageTemplate({
    super.key,
    this.width,
    this.height,
    this.icon = Icons.image_outlined,
    this.label,
    this.accentColor = AppColors.backgroundSecondary,
    this.borderRadius,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        borderRadius: borderRadius,
        gradient: LinearGradient(
          colors: [
            accentColor.withValues(alpha: 0.55),
            AppColors.backgroundPrimary,
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        border: Border.all(
          color: AppColors.textPrimary.withValues(alpha: 0.08),
          width: 1,
        ),
      ),
      child: Center(
        child: label != null && label!.trim().isNotEmpty
            ? FittedBox(
                fit: BoxFit.scaleDown,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 6,
                    vertical: 4,
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        icon,
                        size: 16,
                        color: AppColors.textSecondary.withValues(alpha: 0.72),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        label!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 9,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary.withValues(alpha: 0.72),
                        ),
                      ),
                    ],
                  ),
                ),
              )
            : Icon(
                icon,
                size: 20,
                color: AppColors.textSecondary.withValues(alpha: 0.55),
              ),
      ),
    );
  }
}

/// Reusable rounded/squircle avatar widget that renders a real backend image via
/// [SafeImage] and falls back cleanly to crisp initials without inventing photos.
class CreatorAvatarImage extends StatelessWidget {
  final String? imageUrl;
  final String name;
  final double size;
  final double borderRadius;
  final Color backgroundColor;
  final Color foregroundColor;
  final Color borderColor;
  final double borderWidth;
  final bool showOnlineDot;
  final bool singleInitial;

  const CreatorAvatarImage({
    super.key,
    required this.imageUrl,
    required this.name,
    this.size = 42,
    this.borderRadius = 14,
    this.backgroundColor = AppColors.primary,
    this.foregroundColor = AppColors.textPrimary,
    this.borderColor = AppColors.textPrimary,
    this.borderWidth = 1.5,
    this.showOnlineDot = false,
    this.singleInitial = false,
  });

  String get _initials {
    final trimmed = name.trim();
    if (trimmed.isEmpty) return '?';
    final parts = trimmed.split(RegExp(r'\s+'));
    if (singleInitial || parts.length == 1) {
      return parts.first[0].toUpperCase();
    }
    return '${parts.first[0]}${parts[1][0]}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final fallback = Container(
      width: size,
      height: size,
      color: backgroundColor,
      alignment: Alignment.center,
      child: Text(
        _initials,
        style: TextStyle(
          fontSize: (size * 0.32).clamp(10.0, 18.0),
          fontWeight: FontWeight.w900,
          color: foregroundColor,
        ),
      ),
    );

    return Stack(
      clipBehavior: Clip.none,
      children: [
        Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(borderRadius),
            border: Border.all(color: borderColor, width: borderWidth),
            color: backgroundColor,
          ),
          clipBehavior: Clip.antiAlias,
          child: SafeImage(
            url: imageUrl,
            width: size,
            height: size,
            fit: BoxFit.cover,
            errorWidget: fallback,
          ),
        ),
        if (showOnlineDot)
          Positioned(
            right: -2,
            bottom: -2,
            child: Container(
              width: 11,
              height: 11,
              decoration: BoxDecoration(
                color: AppColors.success,
                shape: BoxShape.circle,
                border: Border.all(color: AppColors.surface, width: 2),
              ),
            ),
          ),
      ],
    );
  }
}
