import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../../profile/domain/entities/profile_entities.dart';
import '../../domain/entities/discovery_entities.dart';
import '../widgets/offline_banner_widget.dart';

class D03EmptyHomeScreen extends StatelessWidget {
  final VoidCallback onContinueProfileSetup;
  final VoidCallback onExploreDiscovery;
  final int completionPercentage;
  final String roleKey;
  final List<String> selectedCategories;
  final VoidCallback? onPickCategories;
  final bool isCompletionAvailable;
  final bool fetchFailed;
  final VoidCallback? onRetry;
  final bool bannerDismissed;
  final VoidCallback? onDismissBanner;
  final List<ProfileSectionItem> checklistSections;
  final String displayName;
  final String? avatarUrl;
  final List<ProfileCardModel> previewProfiles;
  final ValueChanged<String>? onOpenProfile;

  const D03EmptyHomeScreen({
    super.key,
    required this.onContinueProfileSetup,
    required this.onExploreDiscovery,
    this.completionPercentage = 0,
    this.roleKey = 'EMPTY',
    this.selectedCategories = const [],
    this.onPickCategories,
    this.isCompletionAvailable = true,
    this.fetchFailed = false,
    this.onRetry,
    this.bannerDismissed = false,
    this.onDismissBanner,
    this.checklistSections = const [],
    this.displayName = '',
    this.avatarUrl,
    this.previewProfiles = const [],
    this.onOpenProfile,
  });

  @override
  Widget build(BuildContext context) {
    final safePct = completionPercentage.clamp(0, 100);
    final unavailable = fetchFailed || !isCompletionAvailable;
    final isBrand = roleKey.toUpperCase() == 'BRAND';
    final completedCount = checklistSections.where((s) => s.isDone).length;
    final totalCount = checklistSections.length;
    final width = MediaQuery.sizeOf(context).width;
    final hPad = width <= 340 ? 16.0 : 20.0;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(hPad, 16, hPad, 36),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // 1. Welcome Header (HTML D03)
              Row(
                children: [
                  if (resolveSafeImageUrl(avatarUrl) != null ||
                      displayName.trim().isNotEmpty)
                    UserAvatar(
                      imageUrl: avatarUrl,
                      name: displayName,
                      radius: 21,
                      backgroundColor: AppColors.tintSand,
                      border: Border.all(
                        color: AppColors.textMuted,
                        width: 1.5,
                      ),
                    )
                  else
                    Container(
                      width: 42,
                      height: 42,
                      decoration: BoxDecoration(
                        color: AppColors.tintSand,
                        shape: BoxShape.circle,
                        border: Border.all(
                          color: AppColors.textMuted,
                          width: 1.5,
                        ),
                      ),
                      child: const Icon(
                        Icons.person_add_alt_1_rounded,
                        size: 19,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          displayName.trim().isNotEmpty
                              ? 'Welcome, ${displayName.trim()}'
                              : 'Welcome to CreatorPeep',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppTypography.headingMedium().copyWith(
                            fontSize: 16.5,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          isBrand
                              ? 'Finish company setup to publish briefs and hire creators'
                              : 'Finish setup to go live and receive briefs',
                          style: const TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textMuted,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),

              if (fetchFailed && !bannerDismissed) ...[
                OfflineBannerWidget(
                  message:
                      'Could not load your latest profile status right now.',
                  onRetry: onRetry ?? () {},
                  onDismiss: onDismissBanner,
                ),
                const SizedBox(height: 8),
              ],

              if (unavailable) ...[
                const Text(
                  'Profile sync pending',
                  style: TextStyle(
                    fontSize: 11.5,
                    color: AppColors.textSecondary,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 10),
              ],

              // 2. Highlight Completion Card
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [Color(0xFFFFFDF6), AppColors.surface],
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                  ),
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(
                    color: const Color(0xFFE8CE74),
                    width: 1.5,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.textPrimary.withValues(alpha: 0.04),
                      blurRadius: 10,
                      offset: const Offset(0, 3),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 52,
                          height: 52,
                          decoration: BoxDecoration(
                            color: AppColors.surface,
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: AppColors.textPrimary,
                              width: 3,
                            ),
                          ),
                          alignment: Alignment.center,
                          child: Text(
                            unavailable ? '—' : '$safePct%',
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w900,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                unavailable
                                    ? 'Completion Unavailable'
                                    : 'Your profile is $safePct% complete',
                                style: AppTypography.headingMedium().copyWith(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                totalCount > 0
                                    ? '$completedCount of $totalCount setup steps finished'
                                    : 'Finish required steps to unlock brand briefs and discovery visibility.',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  color: AppColors.textSecondary,
                                  height: 1.35,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    if (!unavailable) ...[
                      const SizedBox(height: 12),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(999),
                        child: LinearProgressIndicator(
                          value: safePct / 100.0,
                          minHeight: 6,
                          backgroundColor: AppColors.backgroundSecondary,
                          color: AppColors.primary,
                        ),
                      ),
                    ],
                    if (checklistSections.isNotEmpty) ...[
                      const SizedBox(height: 14),
                      for (final item in checklistSections)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: Row(
                            children: [
                              Container(
                                width: 16,
                                height: 16,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: item.isDone
                                      ? AppColors.success
                                      : Colors.transparent,
                                  border: Border.all(
                                    color: item.isDone
                                        ? AppColors.success
                                        : AppColors.textPrimary,
                                    width: 1.5,
                                  ),
                                ),
                                child: item.isDone
                                    ? const Icon(
                                        Icons.check_rounded,
                                        size: 11,
                                        color: Colors.white,
                                      )
                                    : null,
                              ),
                              const SizedBox(width: 9),
                              Expanded(
                                child: Text(
                                  item.title,
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: item.isDone
                                        ? FontWeight.w500
                                        : FontWeight.w700,
                                    decoration: item.isDone
                                        ? TextDecoration.lineThrough
                                        : null,
                                    color: item.isDone
                                        ? AppColors.textMuted
                                        : AppColors.textPrimary,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 48,
                      child: ElevatedButton(
                        onPressed: (unavailable && onRetry != null)
                            ? onRetry
                            : onContinueProfileSetup,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        child: Text(
                          (unavailable && onRetry != null)
                              ? 'Retry Loading Profile'
                              : 'Continue Profile Setup →',
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // 3. Selected Categories + Set Preferences Action
              if (!isBrand && (selectedCategories.isNotEmpty || onPickCategories != null))
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.border, width: 1.5),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'YOUR NICHES & INTERESTS',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.8,
                              color: AppColors.textMuted,
                            ),
                          ),
                          if (onPickCategories != null)
                            TextButton(
                              onPressed: onPickCategories,
                              style: TextButton.styleFrom(
                                minimumSize: const Size(0, 36),
                              ),
                              child: const Text(
                                'Set Preferences',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                        ],
                      ),
                      if (selectedCategories.isNotEmpty) ...[
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: selectedCategories.map((c) {
                            return Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.tintWarm,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: AppColors.border),
                              ),
                              child: Text(
                                c,
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                      ],
                    ],
                  ),
                ),
              const SizedBox(height: 14),

              // 4. Honest Value Cards (No invented SLA numbers)
              Row(
                children: [
                  Expanded(
                    child: _ValueInfoCard(
                      title: isBrand ? 'Verified Creators' : 'Verified Briefs',
                      subtitle: isBrand
                          ? 'Browse vetted talent across India'
                          : 'Direct brand campaign applications',
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: _ValueInfoCard(
                      title: isBrand ? 'Escrow Protection' : 'Creator Network',
                      subtitle: isBrand
                          ? 'Milestone-backed campaign payouts'
                          : 'Connect with local studios & brands',
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),

              // 5. Public Discovery Previews (only if real server data is supplied)
              if (previewProfiles.isNotEmpty) ...[
                const Text(
                  'DISCOVER WHILE YOU FINISH SETUP',
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w800,
                    letterSpacing: 0.8,
                    color: AppColors.textMuted,
                  ),
                ),
                const SizedBox(height: 8),
                for (final p in previewProfiles.take(3))
                  InkWell(
                    onTap: () => onOpenProfile?.call(p.id),
                    borderRadius: BorderRadius.circular(22),
                    child: Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppColors.surfacePure,
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(
                          color: const Color(0xFFEBE5D9),
                          width: 1.0,
                        ),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.textPrimary.withValues(alpha: 0.04),
                            blurRadius: 14,
                            offset: const Offset(0, 5),
                          ),
                        ],
                      ),
                      child: Row(
                        children: [
                          CreatorAvatarImage(
                            imageUrl: p.avatarUrl,
                            name: p.name,
                            size: 42,
                            borderRadius: p.role.toUpperCase() == 'BRAND' ? 13 : 999,
                            backgroundColor: p.role.toUpperCase() == 'BRAND'
                                ? AppColors.textPrimary
                                : const Color(0xFFEAE3D4),
                            foregroundColor: p.role.toUpperCase() == 'BRAND'
                                ? AppColors.primary
                                : AppColors.textPrimary,
                            borderColor: p.role.toUpperCase() == 'BRAND'
                                ? AppColors.textPrimary
                                : const Color(0xFF2B2621),
                            borderWidth: p.role.toUpperCase() == 'BRAND' ? 0 : 1.0,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        p.name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w900,
                                        ),
                                      ),
                                    ),
                                    if (p.isVerified) ...[
                                      const SizedBox(width: 4),
                                      const Icon(
                                        Icons.verified_rounded,
                                        size: 13,
                                        color: AppColors.success,
                                      ),
                                    ],
                                  ],
                                ),
                                if (p.niche.isNotEmpty || p.city.isNotEmpty)
                                  Text(
                                    [
                                      if (p.niche.isNotEmpty) p.niche,
                                      if (p.city.isNotEmpty) p.city,
                                    ].join(' · '),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          const Icon(
                            Icons.chevron_right_rounded,
                            color: AppColors.textMuted,
                          ),
                        ],
                      ),
                    ),
                  ),
                const SizedBox(height: 8),
              ],

              // 6. Calm Discovery Card
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: AppColors.border, width: 1.5),
                ),
                child: Column(
                  children: [
                    Text(
                      isBrand
                          ? 'Shortlist top creators as your brand setup completes'
                          : 'Personalized briefs unlock as your setup progresses',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      isBrand
                          ? 'Save your company details so verified creators can discover and apply to your briefs.'
                          : 'Add your niche, bio, and city so verified brands can find and invite you.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 11.5,
                        color: AppColors.textSecondary,
                        height: 1.4,
                      ),
                    ),
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: onExploreDiscovery,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.textPrimary,
                        side: const BorderSide(
                          color: AppColors.textPrimary,
                          width: 1.4,
                        ),
                        minimumSize: const Size(0, 44),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                      child: const Text(
                        'Explore Discover →',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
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

class _ValueInfoCard extends StatelessWidget {
  final String title;
  final String subtitle;

  const _ValueInfoCard({required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            subtitle,
            style: const TextStyle(
              fontSize: 11,
              color: AppColors.textSecondary,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}
