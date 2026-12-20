import 'package:flutter/material.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/discovery_entities.dart';

/// J11: Redesigned Collaborator Card for Collabs Mode.
/// Uses approved pastel left-stripe accents, squircle SafeImage avatar, real 3-slot
/// portfolio micro-strip falling back cleanly to CreatorDefaultImageTemplate,
/// and 44–48dp accessible actions without fabricating missing backend states.
class CollabCard extends StatelessWidget {
  final ProfileCardModel profile;
  final VoidCallback onViewProfile;
  final VoidCallback onSayHi;

  const CollabCard({
    super.key,
    required this.profile,
    required this.onViewProfile,
    required this.onSayHi,
  });

  ({Color tint, Color stripe, Color border}) _paletteForRole(String role) {
    switch (role.toUpperCase()) {
      case 'PROFESSIONAL':
        return (
          tint: AppColors.tintSky,
          stripe: AppColors.accentSky,
          border: const Color(0xFFC2DCF9),
        );
      case 'PODCASTER':
        return (
          tint: AppColors.tintLavender,
          stripe: AppColors.secondary,
          border: const Color(0xFFD7C7FA),
        );
      case 'BRAND':
        return (
          tint: AppColors.tintMint,
          stripe: AppColors.accentMint,
          border: const Color(0xFFC5E5B0),
        );
      default:
        return (
          tint: AppColors.tintBlush,
          stripe: AppColors.accent,
          border: const Color(0xFFF4C4D2),
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    final palette = _paletteForRole(profile.role);

    return BouncingScaleTap(
      onTap: onViewProfile,
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: const Color(0xFFEBE5D9), width: 1),
          boxShadow: [
            BoxShadow(
              color: AppColors.textPrimary.withValues(alpha: 0.04),
              blurRadius: 16,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Header: Smooth Avatar, Name, Verification, Open badge
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CreatorAvatarImage(
                    imageUrl: profile.avatarUrl,
                    name: profile.name,
                    size: 46,
                    borderRadius:
                        profile.role.trim().toUpperCase() == 'BRAND' ? 14 : 23,
                    backgroundColor:
                        profile.role.trim().toUpperCase() == 'BRAND'
                        ? const Color(0xFF14110F)
                        : const Color(0xFFEAE3D4),
                    foregroundColor:
                        profile.role.trim().toUpperCase() == 'BRAND'
                        ? AppColors.primary
                        : AppColors.textPrimary,
                    borderColor: profile.role.trim().toUpperCase() == 'BRAND'
                        ? Colors.transparent
                        : AppColors.textPrimary,
                    borderWidth:
                        profile.role.trim().toUpperCase() == 'BRAND' ? 0 : 1,
                    showOnlineDot: profile.availableForCollab,
                    singleInitial: true,
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              profile.name,
                              style: AppTypography.headingMedium().copyWith(
                                fontSize: 16,
                                fontWeight: FontWeight.w800,
                                height: 1.2,
                              ),
                            ),
                            if (profile.isVerified)
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 7,
                                  vertical: 2.5,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.tintSun,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: AppColors.primary,
                                    width: 1,
                                  ),
                                ),
                                child: const Text(
                                  '✓ PRO',
                                  style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.w800,
                                    color: Color(0xFF7D5A00),
                                  ),
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(height: 3),
                        Text(
                          profile.city.trim().isNotEmpty
                              ? '${profile.niche} · ${profile.city}'
                              : profile.niche,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (profile.availableForCollab) ...[
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.successBg,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: AppColors.success.withValues(alpha: 0.3),
                          width: 1,
                        ),
                      ),
                      child: const Text(
                        'Open to Collab',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: AppColors.success,
                        ),
                      ),
                    ),
                  ],
                ],
              ),

              // Bio Snippet
              if (profile.bio.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(
                  profile.bio,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: AppTypography.bodyMedium().copyWith(
                    fontSize: 13.5,
                    color: AppColors.textSecondary,
                    height: 1.45,
                  ),
                ),
              ],

              // 3-Slot Portfolio Thumbnail Strip (real backend images or default placeholder)
              const SizedBox(height: 10),
              _PortfolioMicroStrip(
                thumbnails: profile.portfolioThumbnails,
                accentColor: palette.stripe,
                categoryLabel: profile.niche,
              ),

              // Deliverable / Hashtag tags
              if (profile.deliverableTags.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: profile.deliverableTags.take(4).map((tag) {
                    final display = tag.startsWith('#') ? tag : '#$tag';
                    return Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.backgroundSecondary,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AppColors.border, width: 1),
                      ),
                      child: Text(
                        display,
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.textSecondary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ],

              const SizedBox(height: 12),

              // Action Buttons: Profile + Say Hi (min height 44dp, wrap-safe on 320dp)
              SizedBox(
                width: double.infinity,
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  alignment: WrapAlignment.spaceBetween,
                  children: [
                    ConstrainedBox(
                      constraints: const BoxConstraints(minWidth: 112),
                      child: OutlinedButton(
                        onPressed: onViewProfile,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.textPrimary,
                          backgroundColor: AppColors.surface,
                          side: const BorderSide(
                            color: AppColors.textPrimary,
                            width: 1.15,
                          ),
                          minimumSize: const Size(0, 42),
                          padding: const EdgeInsets.symmetric(horizontal: 16),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'View Profile',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 12.5,
                          ),
                        ),
                      ),
                    ),
                    ConstrainedBox(
                      constraints: const BoxConstraints(minWidth: 120),
                      child: ElevatedButton(
                        onPressed: onSayHi,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(0, 42),
                          padding: const EdgeInsets.symmetric(horizontal: 18),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          '👋 Say Hi',
                          style: TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 12.5,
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
      ),
    );
  }
}

class _PortfolioMicroStrip extends StatelessWidget {
  final List<String> thumbnails;
  final Color accentColor;
  final String categoryLabel;

  const _PortfolioMicroStrip({
    required this.thumbnails,
    required this.accentColor,
    required this.categoryLabel,
  });

  @override
  Widget build(BuildContext context) {
    final slotAccents = <Color>[
      accentColor,
      AppColors.primary,
      AppColors.accentSky,
    ];
    final slotIcons = <IconData>[
      Icons.photo_library_outlined,
      Icons.auto_awesome_mosaic_outlined,
      Icons.movie_creation_outlined,
    ];

    return Row(
      children: [
        for (int i = 0; i < 3; i++) ...[
          if (i > 0) const SizedBox(width: 6),
          Expanded(
            child: ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: SizedBox(
                height: 48,
                child: i < thumbnails.length && thumbnails[i].trim().isNotEmpty
                    ? SafeImage(
                        url: thumbnails[i],
                        fit: BoxFit.cover,
                        errorWidget: CreatorDefaultImageTemplate(
                          height: 48,
                          accentColor: slotAccents[i],
                          icon: slotIcons[i],
                        ),
                      )
                    : CreatorDefaultImageTemplate(
                        height: 48,
                        accentColor: slotAccents[i],
                        icon: slotIcons[i],
                        label: i == 0 && thumbnails.isEmpty
                            ? 'Portfolio'
                            : null,
                      ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}
