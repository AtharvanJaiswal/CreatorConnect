import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/discovery_entities.dart';

/// D15: Profile Quick-View Sheet (triggered on long press without losing scroll)
class D15ProfileQuickViewSheet extends StatelessWidget {
  final ProfileCardModel profile;
  final VoidCallback onViewFullProfile;
  final VoidCallback onConnect;
  final bool isRequested;
  final bool isOwnProfile;

  const D15ProfileQuickViewSheet({
    super.key,
    required this.profile,
    required this.onViewFullProfile,
    required this.onConnect,
    this.isRequested = false,
    this.isOwnProfile = false,
  });

  static void show(
    BuildContext context, {
    required ProfileCardModel profile,
    required VoidCallback onViewFullProfile,
    required VoidCallback onConnect,
    bool isRequested = false,
    bool isOwnProfile = false,
  }) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => D15ProfileQuickViewSheet(
        profile: profile,
        onViewFullProfile: onViewFullProfile,
        onConnect: onConnect,
        isRequested: isRequested,
        isOwnProfile: isOwnProfile,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final subtitleParts = <String>[
      if (profile.handle.isNotEmpty) profile.handle,
      if (profile.city.isNotEmpty) profile.city,
    ];

    return SafeArea(
      top: false,
      child: Container(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.85,
        ),
        decoration: const BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 10),
              Center(
                child: Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 20, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Stack(
                          clipBehavior: Clip.none,
                          children: [
                            CreatorAvatarImage(
                              imageUrl: profile.avatarUrl,
                              name: profile.name,
                              size: 52,
                            ),
                            if (profile.isOnline)
                              Positioned(
                                right: -1,
                                bottom: -1,
                                child: Container(
                                  width: 13,
                                  height: 13,
                                  decoration: BoxDecoration(
                                    color: AppColors.success,
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: AppColors.surface,
                                      width: 2,
                                    ),
                                  ),
                                ),
                              ),
                          ],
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
                                      profile.name,
                                      style: AppTypography.headingMedium()
                                          .copyWith(
                                        fontSize: 16.5,
                                        fontWeight: FontWeight.w900,
                                      ),
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                                  if (profile.isVerified) ...[
                                    const SizedBox(width: 5),
                                    Container(
                                      width: 16,
                                      height: 16,
                                      decoration: const BoxDecoration(
                                        color: AppColors.textPrimary,
                                        shape: BoxShape.circle,
                                      ),
                                      child: const Icon(
                                        Icons.check_rounded,
                                        size: 11,
                                        color: AppColors.primary,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                              if (subtitleParts.isNotEmpty) ...[
                                const SizedBox(height: 2),
                                Text(
                                  subtitleParts.join(' · '),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textMuted,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    // 3-stat bento strip (real fields only)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 11,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.tintWarm,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: _QuickStat(
                              value: profile.followersFormatted.isNotEmpty
                                  ? profile.followersFormatted
                                  : '—',
                              label: 'FOLLOWERS',
                            ),
                          ),
                          Expanded(
                            child: _QuickStat(
                              value: profile.reviewCount > 0
                                  ? '${profile.rating.toStringAsFixed(1)} ★'
                                  : 'New',
                              label: 'RATING',
                            ),
                          ),
                          Expanded(
                            child: _QuickStat(
                              value: profile.rate.isNotEmpty
                                  ? profile.rate
                                  : '—',
                              label: 'RATE',
                            ),
                          ),
                        ],
                      ),
                    ),
                    if (profile.bio.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Text(
                        profile.bio,
                        style: AppTypography.bodyMedium().copyWith(
                          fontSize: 12.5,
                          color: AppColors.textSecondary,
                          height: 1.45,
                        ),
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                    if (profile.portfolioThumbnails.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      const Text(
                        'Recent Portfolio',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      SizedBox(
                        height: 84,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: profile.portfolioThumbnails.take(3).length,
                          separatorBuilder: (_, __) => const SizedBox(width: 8),
                          itemBuilder: (context, idx) {
                            return ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: SafeImage(
                                url: profile.portfolioThumbnails[idx],
                                width: 92,
                                height: 84,
                                fit: BoxFit.cover,
                                errorWidget: Container(
                                  width: 92,
                                  height: 84,
                                  color: AppColors.backgroundSecondary,
                                  child: const Icon(
                                    Icons.image_outlined,
                                    color: AppColors.textMuted,
                                    size: 24,
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 18),
                decoration: const BoxDecoration(
                  border: Border(top: BorderSide(color: AppColors.divider)),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: () {
                          Navigator.pop(context);
                          onViewFullProfile();
                        },
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.textPrimary,
                          minimumSize: const Size(0, 44),
                          side: const BorderSide(
                            color: AppColors.textPrimary,
                            width: 1.5,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        child: const Text(
                          'Full Profile',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                    if (!isOwnProfile) ...[
                      const SizedBox(width: 10),
                      Expanded(
                        child: ElevatedButton(
                          onPressed: isRequested
                              ? null
                              : () {
                                  Navigator.pop(context);
                                  onConnect();
                                },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: isRequested
                                ? AppColors.backgroundSecondary
                                : AppColors.primary,
                            foregroundColor: AppColors.textPrimary,
                            elevation: 0,
                            minimumSize: const Size(0, 44),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(999),
                            ),
                          ),
                          child: Text(
                            isRequested ? 'Requested ✓' : 'Connect',
                            style:
                                const TextStyle(fontWeight: FontWeight.w800),
                          ),
                        ),
                      ),
                    ],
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

class _QuickStat extends StatelessWidget {
  final String value;
  final String label;

  const _QuickStat({required this.value, required this.label});

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          value,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w900,
            color: AppColors.textPrimary,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 9,
            fontWeight: FontWeight.w800,
            color: AppColors.textMuted,
          ),
        ),
      ],
    );
  }
}
