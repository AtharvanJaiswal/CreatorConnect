import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../domain/entities/dashboard_category_config.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';

class ProfileDiscoveryCard extends StatelessWidget {
  final ProfileCardModel profile;
  final VoidCallback onTap;
  final VoidCallback? onLongPress;
  final VoidCallback onConnect;
  final bool isConnected;
  final bool isSubmitting;

  const ProfileDiscoveryCard({
    super.key,
    required this.profile,
    required this.onTap,
    this.onLongPress,
    required this.onConnect,
    this.isConnected = false,
    this.isSubmitting = false,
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

    final roleCategoryLine = <String>[
      roleBadge,
      if (categoryLabel.isNotEmpty && categoryLabel != roleBadge) categoryLabel,
    ].join(' · ');

    final cityRatingParts = <String>[
      if (profile.city.isNotEmpty) profile.city,
      if (profile.reviewCount > 0 && profile.rating > 0)
        '★ ${profile.rating.toStringAsFixed(1)} (${profile.reviewCount})'
      else if (profile.followersFormatted.isNotEmpty)
        '${profile.followersFormatted} reach'
      else
        'New',
      if (profile.startingRate > 0) '₹${profile.startingRate}',
    ];

    Widget buildActionButton({bool expandWidth = false}) {
      if (isSelf) {
        return OutlinedButton(
          onPressed: onTap,
          style: OutlinedButton.styleFrom(
            backgroundColor: AppColors.surfacePure,
            foregroundColor: AppColors.textPrimary,
            side: const BorderSide(color: Color(0xFFE0D9CC), width: 1.0),
            minimumSize: Size(expandWidth ? double.infinity : 0, 48),
            padding: const EdgeInsets.symmetric(horizontal: 16),
            tapTargetSize: MaterialTapTargetSize.padded,
            shape: const StadiumBorder(),
          ),
          child: const Text(
            'You',
            style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
          ),
        );
      }

      if (isBrand && !isConnected) {
        return OutlinedButton(
          onPressed: isSubmitting ? null : onConnect,
          style: OutlinedButton.styleFrom(
            backgroundColor: AppColors.surfacePure,
            foregroundColor: AppColors.textPrimary,
            side: const BorderSide(
              color: AppColors.textPrimary,
              width: 1.15,
            ),
            minimumSize: Size(expandWidth ? double.infinity : 0, 48),
            padding: const EdgeInsets.symmetric(horizontal: 16),
            tapTargetSize: MaterialTapTargetSize.padded,
            shape: const StadiumBorder(),
          ),
          child: Text(
            isSubmitting ? 'Sending…' : 'Connect',
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w800,
            ),
          ),
        );
      }

      return ElevatedButton(
        onPressed: (isConnected || isSubmitting) ? null : onConnect,
        style: ElevatedButton.styleFrom(
          backgroundColor:
              isConnected ? const Color(0xFFF3EFE6) : AppColors.primary,
          foregroundColor: AppColors.textPrimary,
          disabledBackgroundColor: const Color(0xFFF3EFE6),
          disabledForegroundColor: AppColors.textSecondary,
          elevation: 0,
          minimumSize: Size(expandWidth ? double.infinity : 0, 48),
          padding: const EdgeInsets.symmetric(horizontal: 16),
          tapTargetSize: MaterialTapTargetSize.padded,
          shape: const StadiumBorder(),
        ),
        child: Text(
          isConnected
              ? 'Request sent'
              : (isSubmitting ? 'Sending…' : 'Connect'),
          style: const TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w800,
          ),
        ),
      );
    }

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Material(
        color: AppColors.surfacePure,
        borderRadius: BorderRadius.circular(20),
        child: InkWell(
          onTap: onTap,
          onLongPress: onLongPress,
          borderRadius: BorderRadius.circular(20),
          child: Container(
            padding: const EdgeInsets.all(15),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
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
            child: LayoutBuilder(
              builder: (context, constraints) {
                final narrowLayout = constraints.maxWidth < 260;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.center,
                      children: [
                        UserAvatar(
                          imageUrl: profile.avatarUrl,
                          name:
                              profile.name.isNotEmpty ? profile.name : roleBadge,
                          radius: 25,
                          backgroundColor: isBrand
                              ? AppColors.textPrimary
                              : const Color(0xFFEAE3D4),
                          textStyle: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w900,
                            color: isBrand
                                ? AppColors.primary
                                : AppColors.textPrimary,
                          ),
                          border: Border.all(
                            color: isBrand
                                ? AppColors.textPrimary
                                : const Color(0xFF2B2621),
                            width: isBrand ? 0 : 1.0,
                          ),
                          showOnlineDot: profile.isAvailable,
                          singleInitial: isBrand,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Row(
                                children: [
                                  Flexible(
                                    child: Text(
                                      profile.name.isNotEmpty
                                          ? profile.name
                                          : 'CreatorPeep User',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTypography.headingMedium()
                                          .copyWith(
                                        fontSize: 15.5,
                                        fontWeight: FontWeight.w800,
                                      ),
                                    ),
                                  ),
                                  if (profile.isVerified) ...[
                                    const SizedBox(width: 4),
                                    const Icon(
                                      Icons.verified_rounded,
                                      size: 15,
                                      color: AppColors.success,
                                    ),
                                  ],
                                ],
                              ),
                              const SizedBox(height: 2),
                              Text(
                                roleCategoryLine,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.textSecondary,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                cityRatingParts.join(' · '),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textMuted,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (!narrowLayout) ...[
                          const SizedBox(width: 10),
                          buildActionButton(),
                        ],
                      ],
                    ),
                    if (narrowLayout) ...[
                      const SizedBox(height: 10),
                      buildActionButton(expandWidth: true),
                    ],
                    if (profile.matchReasons.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFFFBE6),
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: AppColors.primary.withValues(alpha: 0.45),
                          ),
                        ),
                        child: Text(
                          profile.matchReasons.first.label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: Color(0xFF7A5600),
                          ),
                        ),
                      ),
                    ],
                    if (profile.deliverableTags.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: profile.deliverableTags.take(3).map((tag) {
                          return Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 9,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.tintWarm,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: AppColors.border),
                            ),
                            child: Text(
                              tag,
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ],
                  ],
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}
