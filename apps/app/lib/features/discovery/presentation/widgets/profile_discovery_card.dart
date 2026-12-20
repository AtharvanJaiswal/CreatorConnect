import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/dashboard_category_config.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';

class ProfileDiscoveryCard extends StatelessWidget {
  final ProfileCardModel profile;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;
  final VoidCallback onConnect;
  final bool isConnected;

  const ProfileDiscoveryCard({
    super.key,
    required this.profile,
    required this.onTap,
    this.onLongPress,
    required this.onConnect,
    this.isConnected = false,
  });

  @override
  Widget build(BuildContext context) {
    final isBrand = profile.role.toUpperCase() == 'BRAND';
    final isSelf = isCurrentUserId(profile.effectiveUserId);
    final roleBadge = DiscoveryRoleExtension.fromString(profile.role).displayName;
    final categoryLabel = profile.niche.isNotEmpty
        ? (DashboardCategoryCatalog.metaFor(profile.niche)?.name ??
            DashboardCategoryCatalog.formatCategoryName(profile.niche))
        : '';

    final subtitleParts = <String>[
      if (profile.handle.isNotEmpty) profile.handle,
      if (profile.city.isNotEmpty) profile.city,
    ];

    final metricParts = <String>[
      if (categoryLabel.isNotEmpty) categoryLabel,
      if (profile.followersFormatted.isNotEmpty)
        '${profile.followersFormatted} reach',
      if (profile.startingRate > 0) '₹${profile.startingRate}',
    ];

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: AppColors.surfacePure,
        borderRadius: BorderRadius.circular(24),
        child: InkWell(
          onTap: onTap,
          onLongPress: onLongPress,
          borderRadius: BorderRadius.circular(24),
          child: Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(24),
              border: Border.all(
                color: const Color(0xFFEBE5D9),
                width: 1.0,
              ),
              boxShadow: [
                BoxShadow(
                  color: AppColors.textPrimary.withValues(alpha: 0.045),
                  blurRadius: 16,
                  offset: const Offset(0, 6),
                ),
              ],
            ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  CreatorAvatarImage(
                    imageUrl: profile.avatarUrl,
                    name: profile.name.isNotEmpty ? profile.name : roleBadge,
                    size: 46,
                    borderRadius: isBrand ? 14 : 999,
                    backgroundColor:
                        isBrand ? AppColors.textPrimary : const Color(0xFFEAE3D4),
                    foregroundColor:
                        isBrand ? AppColors.primary : AppColors.textPrimary,
                    borderColor:
                        isBrand ? AppColors.textPrimary : const Color(0xFF2B2621),
                    borderWidth: isBrand ? 0 : 1.0,
                    showOnlineDot: profile.isAvailable,
                    singleInitial: isBrand,
                  ),
                const SizedBox(width: 11),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 5,
                        runSpacing: 3,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            profile.name.isNotEmpty
                                ? profile.name
                                : 'CreatorConnect User',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTypography.headingMedium().copyWith(
                              fontSize: 14,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                          if (profile.isVerified)
                            const Icon(
                              Icons.verified_rounded,
                              size: 14,
                              color: AppColors.success,
                            ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 7,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: isBrand
                                  ? AppColors.textPrimary
                                  : AppColors.backgroundSecondary,
                              borderRadius: BorderRadius.circular(999),
                              border: isBrand
                                  ? null
                                  : Border.all(color: AppColors.border),
                            ),
                            child: Text(
                              roleBadge,
                              style: TextStyle(
                                fontSize: 9,
                                fontWeight: FontWeight.w800,
                                color: isBrand
                                    ? Colors.white
                                    : AppColors.textSecondary,
                              ),
                            ),
                          ),
                        ],
                      ),
                      if (subtitleParts.isNotEmpty) ...[
                        const SizedBox(height: 2),
                        Text(
                          subtitleParts.join(' · '),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textMuted,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                      const SizedBox(height: 3),
                      Wrap(
                        spacing: 6,
                        runSpacing: 2,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          if (profile.reviewCount > 0 && profile.rating > 0)
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(
                                  Icons.star_rounded,
                                  size: 13,
                                  color: AppColors.gold,
                                ),
                                const SizedBox(width: 2),
                                Text(
                                  '${profile.rating.toStringAsFixed(1)} (${profile.reviewCount})',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ],
                            )
                          else
                            const Text(
                              'New',
                              style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textMuted,
                              ),
                            ),
                          if (metricParts.isNotEmpty)
                            Text(
                              metricParts.join(' · '),
                              style: const TextStyle(
                                fontSize: 11,
                                color: AppColors.textSecondary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                if (isSelf)
                  OutlinedButton(
                    onPressed: onTap,
                    style: OutlinedButton.styleFrom(
                      backgroundColor: AppColors.surfacePure,
                      foregroundColor: AppColors.textPrimary,
                      side: const BorderSide(color: Color(0xFFE0D9CC), width: 1.0),
                      minimumSize: const Size(0, 38),
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      shape: const StadiumBorder(),
                    ),
                    child: const Text(
                      'You',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                    ),
                  )
                else if (isBrand && !isConnected)
                  OutlinedButton(
                    onPressed: onConnect,
                    style: OutlinedButton.styleFrom(
                      backgroundColor: AppColors.surfacePure,
                      foregroundColor: AppColors.textPrimary,
                      side: const BorderSide(
                        color: AppColors.textPrimary,
                        width: 1.1,
                      ),
                      minimumSize: const Size(0, 38),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      shape: const StadiumBorder(),
                    ),
                    child: const Text(
                      'Connect',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  )
                else
                  ElevatedButton(
                    onPressed: isConnected ? null : onConnect,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      disabledBackgroundColor: const Color(0xFFF3EFE6),
                      disabledForegroundColor: AppColors.textSecondary,
                      elevation: 0,
                      minimumSize: const Size(0, 38),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      shape: const StadiumBorder(),
                    ),
                    child: Text(
                      isConnected ? 'Requested ✓' : 'Connect',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
              ],
            ),
            if (profile.deliverableTags.isNotEmpty || onLongPress != null) ...[
              const SizedBox(height: 9),
              Row(
                children: [
                  Expanded(
                    child: Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: profile.deliverableTags.take(3).map((tag) {
                        return Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.backgroundSecondary,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Text(
                            tag,
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                  if (onLongPress != null)
                    TextButton(
                      onPressed: onLongPress,
                      style: TextButton.styleFrom(
                        minimumSize: const Size(0, 32),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                      ),
                      child: const Text(
                        'Quick View',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ],
          ),
        ),
      ),
    ),
    );
  }
}
