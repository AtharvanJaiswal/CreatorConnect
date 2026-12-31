import 'package:flutter/material.dart';
import '../config/env_config.dart';
import '../theme/app_colors.dart';
import 'user_avatar.dart';

/// Resolves valid HTTP/HTTPS image URLs (supporting backend-relative paths like `/uploads/...`)
/// while rejecting empty, `file://`, `blob:`, or invalid URLs cleanly.
String? resolveSafeImageUrl(String? url) {
  if (url == null) return null;
  final clean = url.trim();
  if (clean.isEmpty) return null;
  final lower = clean.toLowerCase();
  if (lower == 'null' || lower == 'undefined') return null;
  if (clean.startsWith('/')) {
    final baseUri = Uri.tryParse(EnvironmentConfig.current.apiBaseUrl);
    if (baseUri != null &&
        (baseUri.scheme == 'http' || baseUri.scheme == 'https') &&
        baseUri.host.isNotEmpty) {
      return '${baseUri.origin}$clean';
    }
    return null;
  }
  final uri = Uri.tryParse(clean);
  if (uri != null &&
      (uri.scheme == 'http' || uri.scheme == 'https') &&
      uri.host.isNotEmpty) {
    return clean;
  }
  return null;
}

/// Returns a valid [NetworkImage] only if [resolveSafeImageUrl] resolves to a valid HTTP/HTTPS URL.
/// Avoids CanvasKit/Web runtime crashes when empty strings or invalid schemas are supplied.
ImageProvider? safeNetworkImage(String? url) {
  final resolved = resolveSafeImageUrl(url);
  if (resolved == null) return null;
  return NetworkImage(resolved);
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
  final int? cacheWidth;
  final int? cacheHeight;
  final BoxFit fit;
  final Widget? errorWidget;
  final Widget? placeholderWidget;

  const SafeImage({
    super.key,
    required this.url,
    this.width,
    this.height,
    this.cacheWidth,
    this.cacheHeight,
    this.fit = BoxFit.cover,
    this.errorWidget,
    this.placeholderWidget,
  });

  @override
  Widget build(BuildContext context) {
    final baseProvider = safeNetworkImage(url);
    final fallback = errorWidget ??
        CreatorDefaultImageTemplate(
          width: width,
          height: height,
        );
    if (baseProvider == null) {
      return fallback;
    }
    final provider = (cacheWidth != null || cacheHeight != null)
        ? ResizeImage.resizeIfNeeded(cacheWidth, cacheHeight, baseProvider)
        : baseProvider;
    return Image(
      image: provider,
      width: width,
      height: height,
      fit: fit,
      gaplessPlayback: true,
      frameBuilder: (context, child, frame, wasSynchronouslyLoaded) {
        if (wasSynchronouslyLoaded || frame != null) {
          return child;
        }
        return placeholderWidget ?? fallback;
      },
      errorBuilder: (context, error, stackTrace) {
        return fallback;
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

/// Reusable circular avatar widget (CircleImageView-style ClipOval + BoxFit.cover)
/// that renders a real backend image via [SafeImage] with decode-size optimization
/// and falls back cleanly to crisp initials without inventing photos.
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
  final bool circular;

  const CreatorAvatarImage({
    super.key,
    required this.imageUrl,
    required this.name,
    this.size = 42,
    this.borderRadius = 999,
    this.backgroundColor = AppColors.primary,
    this.foregroundColor = AppColors.textPrimary,
    this.borderColor = AppColors.textPrimary,
    this.borderWidth = 1.5,
    this.showOnlineDot = false,
    this.singleInitial = false,
    this.circular = true,
  });

  @override
  Widget build(BuildContext context) {
    if (circular) {
      return UserAvatar(
        imageUrl: imageUrl,
        name: name,
        radius: size / 2,
        backgroundColor: backgroundColor,
        singleInitial: singleInitial,
        showOnlineDot: showOnlineDot,
        textStyle: TextStyle(
          fontSize: (size * 0.32).clamp(10.0, 18.0),
          fontWeight: FontWeight.w900,
          color: foregroundColor,
        ),
        border: borderWidth > 0
            ? Border.all(color: borderColor, width: borderWidth)
            : null,
      );
    }

    final dpr = MediaQuery.maybeDevicePixelRatioOf(context) ?? 2.0;
    final decodeSize = (size * dpr).round().clamp(48, 512);
    final innerSize = (size - borderWidth * 2).clamp(16.0, size);
    final hasName = name.trim().isNotEmpty;
    final fallback = Container(
      width: innerSize,
      height: innerSize,
      color: backgroundColor,
      alignment: Alignment.center,
      child: hasName
          ? Text(
              UserAvatar.initialsFor(name, singleInitial: singleInitial),
              style: TextStyle(
                fontSize: (size * 0.32).clamp(10.0, 18.0),
                fontWeight: FontWeight.w900,
                color: foregroundColor,
              ),
            )
          : Icon(
              Icons.person_rounded,
              size: (size * 0.5).clamp(14.0, 30.0),
              color: foregroundColor,
            ),
    );

    final safeImg = SafeImage(
      url: imageUrl,
      width: innerSize,
      height: innerSize,
      cacheWidth: decodeSize,
      cacheHeight: decodeSize,
      fit: BoxFit.cover,
      placeholderWidget: fallback,
      errorWidget: fallback,
    );

    final semanticLabel = name.trim().isNotEmpty
        ? '${name.trim()} avatar'
        : 'User avatar';

    return Semantics(
      image: true,
      label: semanticLabel,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              shape: BoxShape.rectangle,
              borderRadius: BorderRadius.circular(borderRadius),
              border: borderWidth > 0
                  ? Border.all(color: borderColor, width: borderWidth)
                  : null,
              color: backgroundColor,
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(
                (borderRadius - borderWidth).clamp(0.0, borderRadius),
              ),
              child: safeImg,
            ),
          ),
          if (showOnlineDot)
            Positioned(
              right: 0,
              bottom: 0,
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
      ),
    );
  }
}
