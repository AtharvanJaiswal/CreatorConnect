import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';

/// Shared profile banner header displaying real [bannerUrl] with `BoxFit.cover`,
/// warm studio gradient fallback when empty or expired (`403`), upload progress,
/// and a circular `+` overlay icon on the bottom-right corner for profile owners.
class ProfileBannerHeader extends StatelessWidget {
  final String? bannerUrl;
  final double height;
  final BorderRadius borderRadius;
  final bool isEditable;
  final bool isUploading;
  final double? uploadProgress;
  final VoidCallback? onTapAdd;

  const ProfileBannerHeader({
    super.key,
    required this.bannerUrl,
    this.height = 112,
    this.borderRadius = const BorderRadius.all(Radius.circular(16)),
    this.isEditable = true,
    this.isUploading = false,
    this.uploadProgress,
    this.onTapAdd,
  });

  @override
  Widget build(BuildContext context) {
    final safeUrl = resolveSafeImageUrl(bannerUrl);
    final hasBanner = safeUrl != null;

    final fallback = Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF2B241F), Color(0xFF1F1A17), Color(0xFF3A2F22)],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
      ),
      child: Center(
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.panorama_outlined,
              size: 18,
              color: AppColors.primary.withValues(alpha: 0.72),
            ),
            const SizedBox(width: 6),
            Text(
              isEditable ? 'Add profile banner' : 'Creator Studio',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: Colors.white.withValues(alpha: 0.72),
              ),
            ),
          ],
        ),
      ),
    );

    return ClipRRect(
      borderRadius: borderRadius,
      child: SizedBox(
        height: height,
        width: double.infinity,
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (hasBanner)
              SafeImage(
                url: safeUrl,
                fit: BoxFit.cover,
                placeholderWidget: fallback,
                errorWidget: fallback,
              )
            else
              fallback,

            // Subtle dark bottom scrim for contrast behind '+' button
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [
                      Colors.transparent,
                      Colors.black.withValues(alpha: 0.28),
                    ],
                    begin: Alignment.topCenter,
                    end: Alignment.bottomRight,
                  ),
                ),
              ),
            ),

            if (isUploading && uploadProgress != null)
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                child: LinearProgressIndicator(
                  value: uploadProgress!.clamp(0.0, 1.0),
                  minHeight: 3,
                  color: AppColors.primary,
                  backgroundColor: Colors.black38,
                ),
              ),

            if (isEditable && onTapAdd != null)
              Positioned(
                right: 10,
                bottom: 10,
                child: Semantics(
                  button: true,
                  label: hasBanner ? 'Update profile banner' : 'Add profile banner',
                  child: Material(
                    color: Colors.transparent,
                    child: InkWell(
                      onTap: isUploading ? null : onTapAdd,
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        width: 34,
                        height: 34,
                        decoration: BoxDecoration(
                          color: AppColors.primary,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: const Color(0xFF14110F),
                            width: 2,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.28),
                              blurRadius: 6,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: isUploading
                            ? const Padding(
                                padding: EdgeInsets.all(7),
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: AppColors.textPrimary,
                                ),
                              )
                            : const Icon(
                                Icons.add_rounded,
                                size: 20,
                                color: AppColors.textPrimary,
                              ),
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
}
