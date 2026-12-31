import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import 'safe_image.dart';

/// Shared circular avatar widget rendering real user/brand profile photos via
/// HTTP/HTTPS URLs (`BoxFit.cover`, `gaplessPlayback: true`) and falling back
/// cleanly to uppercase initials (`?` if name is empty) whenever `imageUrl` is
/// missing, malformed (`"null"`, `"undefined"`), or fails to load (e.g. 403).
class UserAvatar extends StatelessWidget {
  final String? imageUrl;
  final String? name;
  final double radius;
  final Color? backgroundColor;
  final TextStyle? textStyle;
  final BoxBorder? border;
  final bool showOnlineDot;
  final bool singleInitial;

  const UserAvatar({
    super.key,
    required this.imageUrl,
    required this.name,
    this.radius = 21,
    this.backgroundColor,
    this.textStyle,
    this.border,
    this.showOnlineDot = false,
    this.singleInitial = false,
  });

  static String initialsFor(String? name, {bool singleInitial = false}) {
    final trimmed = (name ?? '').trim();
    if (trimmed.isEmpty) return '?';
    final parts = trimmed
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '?';
    if (singleInitial || parts.length == 1) {
      return parts.first[0].toUpperCase();
    }
    return '${parts.first[0]}${parts[1][0]}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final diameter = radius * 2;
    final bg = backgroundColor ?? AppColors.tintWarm;
    final initials = initialsFor(name, singleInitial: singleInitial);
    final resolvedStyle =
        textStyle ??
        TextStyle(
          fontSize: (diameter * 0.34).clamp(10.0, 22.0),
          fontWeight: FontWeight.w800,
          color: AppColors.textPrimary,
        );

    final fallback = CircleAvatar(
      radius: radius,
      backgroundColor: bg,
      child: Text(initials, style: resolvedStyle),
    );

    final safeUrl = resolveSafeImageUrl(imageUrl);
    final dpr = MediaQuery.maybeDevicePixelRatioOf(context) ?? 2.0;
    final cachePx = (diameter * dpr).round().clamp(48, 512);

    Widget avatarContent;
    if (safeUrl == null) {
      avatarContent = SizedBox(
        width: diameter,
        height: diameter,
        child: ClipOval(child: fallback),
      );
    } else {
      avatarContent = SizedBox(
        width: diameter,
        height: diameter,
        child: ClipOval(
          child: Image.network(
            safeUrl,
            width: diameter,
            height: diameter,
            cacheWidth: cachePx,
            cacheHeight: cachePx,
            fit: BoxFit.cover,
            gaplessPlayback: true,
            frameBuilder: (context, child, frame, wasSynchronouslyLoaded) {
              if (wasSynchronouslyLoaded || frame != null) {
                return child;
              }
              return fallback;
            },
            errorBuilder: (context, error, stackTrace) => fallback,
          ),
        ),
      );
    }

    if (border != null) {
      avatarContent = Container(
        width: diameter,
        height: diameter,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: border,
          color: bg,
        ),
        child: avatarContent,
      );
    }

    final trimmedName = (name ?? '').trim();
    return Semantics(
      image: true,
      label: trimmedName.isNotEmpty ? '$trimmedName avatar' : 'User avatar',
      child: showOnlineDot
          ? Stack(
              clipBehavior: Clip.none,
              children: [
                avatarContent,
                Positioned(
                  right: 0,
                  bottom: 0,
                  child: Container(
                    width: (diameter * 0.26).clamp(9.0, 14.0),
                    height: (diameter * 0.26).clamp(9.0, 14.0),
                    decoration: BoxDecoration(
                      color: AppColors.success,
                      shape: BoxShape.circle,
                      border: Border.all(color: AppColors.surface, width: 2),
                    ),
                  ),
                ),
              ],
            )
          : avatarContent,
    );
  }
}
