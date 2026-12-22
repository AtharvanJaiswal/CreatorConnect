import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/creator_match.dart';
import '../../domain/entities/search_requirements.dart';

class MatchCreatorCard extends StatelessWidget {
  final CreatorMatch match;
  final bool isShortlisted;
  final bool isCompareSelected;
  final bool isWhyExpanded;
  final VoidCallback onViewProfile;
  final VoidCallback onToggleShortlist;
  final VoidCallback onAddToList;
  final VoidCallback onToggleCompare;
  final VoidCallback onToggleWhy;
  final VoidCallback onMessage;

  const MatchCreatorCard({
    super.key,
    required this.match,
    required this.isShortlisted,
    required this.isCompareSelected,
    required this.isWhyExpanded,
    required this.onViewProfile,
    required this.onToggleShortlist,
    required this.onAddToList,
    required this.onToggleCompare,
    required this.onToggleWhy,
    required this.onMessage,
  });

  String _initials(String name) {
    final parts = name.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty || parts.first.isEmpty) return 'CR';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final reducedMotion = MediaQuery.disableAnimationsOf(context);
    final animDuration =
        reducedMotion ? Duration.zero : const Duration(milliseconds: 200);

    final ytMetric = match.metricFor(SocialPlatformTarget.youtube);
    final igMetric = match.metricFor(SocialPlatformTarget.instagram);
    final podMetric = match.metricFor(SocialPlatformTarget.podcast);
    final displayedMetrics = [
      if (ytMetric != null) ytMetric,
      if (igMetric != null) igMetric,
      if (podMetric != null) podMetric,
    ];

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(
          color: isCompareSelected ? AppColors.textPrimary : AppColors.border,
          width: isCompareSelected ? 1.8 : 1.0,
        ),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.045),
            blurRadius: 14,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(15),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Top Identity Row
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                InkWell(
                  onTap: onViewProfile,
                  borderRadius: BorderRadius.circular(999),
                  child: Container(
                    width: 56,
                    height: 56,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: AppColors.tintLavender,
                      border: Border.all(color: AppColors.border),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: match.avatarUrl.isNotEmpty
                        ? SafeImage(
                            url: match.avatarUrl,
                            width: 56,
                            height: 56,
                            fit: BoxFit.cover,
                            errorWidget: Center(
                              child: Text(
                                _initials(match.name),
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 16,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                          )
                        : Center(
                            child: Text(
                              _initials(match.name),
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 16,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ),
                  ),
                ),
                const SizedBox(width: 11),
                Expanded(
                  child: InkWell(
                    onTap: onViewProfile,
                    borderRadius: BorderRadius.circular(8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                match.name,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: AppTypography.headingMedium().copyWith(
                                  fontSize: 15.5,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                            if (match.isVerified) ...[
                              const SizedBox(width: 5),
                              Container(
                                width: 16,
                                height: 16,
                                decoration: const BoxDecoration(
                                  color: AppColors.success,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.check,
                                  size: 11,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          [
                            if (match.handle.isNotEmpty)
                              match.handle.startsWith('@')
                                  ? match.handle
                                  : '@${match.handle}',
                            if (match.category.isNotEmpty) match.category,
                          ].join(' · '),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: AppTypography.caption().copyWith(
                            color: AppColors.textSecondary,
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        if (match.city.isNotEmpty || match.hasValidRating) ...[
                          const SizedBox(height: 3),
                          Text.rich(
                            TextSpan(
                              children: [
                                if (match.city.isNotEmpty) ...[
                                  const WidgetSpan(
                                    alignment: PlaceholderAlignment.middle,
                                    child: Icon(
                                      Icons.location_on_outlined,
                                      size: 13,
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                  TextSpan(
                                    text: ' ${match.city}',
                                    style: AppTypography.caption().copyWith(
                                      color: AppColors.textSecondary,
                                      fontSize: 11.5,
                                    ),
                                  ),
                                ],
                                if (match.hasValidRating) ...[
                                  if (match.city.isNotEmpty)
                                    const TextSpan(
                                      text: ' · ',
                                      style: TextStyle(
                                        color: AppColors.textMuted,
                                        fontSize: 11.5,
                                      ),
                                    ),
                                  const WidgetSpan(
                                    alignment: PlaceholderAlignment.middle,
                                    child: Icon(
                                      Icons.star_rounded,
                                      size: 13.5,
                                      color: AppColors.accentGold,
                                    ),
                                  ),
                                  TextSpan(
                                    text:
                                        ' ${match.rating!.toStringAsFixed(1)} (${match.reviewCount})',
                                    style: AppTypography.caption().copyWith(
                                      color: AppColors.textPrimary,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 11.5,
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 4),
                // Bookmark & Compare controls
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      onPressed: onToggleShortlist,
                      onLongPress: onAddToList,
                      tooltip: isShortlisted
                          ? 'Remove from shortlist (long press for lists)'
                          : 'Shortlist creator (long press for lists)',
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(
                        minWidth: 38,
                        minHeight: 38,
                      ),
                      style: IconButton.styleFrom(
                        tapTargetSize: MaterialTapTargetSize.padded,
                        backgroundColor: isShortlisted
                            ? AppColors.tintSun
                            : AppColors.backgroundSecondary,
                        side: BorderSide(
                          color: isShortlisted
                              ? AppColors.primaryDark
                              : AppColors.border,
                        ),
                      ),
                      icon: Icon(
                        isShortlisted
                            ? Icons.bookmark_rounded
                            : Icons.bookmark_border_rounded,
                        size: 18,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(width: 4),
                    IconButton(
                      onPressed: onToggleCompare,
                      tooltip: isCompareSelected
                          ? 'Remove from comparison'
                          : 'Select for comparison',
                      padding: EdgeInsets.zero,
                      constraints: const BoxConstraints(
                        minWidth: 38,
                        minHeight: 38,
                      ),
                      style: IconButton.styleFrom(
                        tapTargetSize: MaterialTapTargetSize.padded,
                        backgroundColor: isCompareSelected
                            ? AppColors.textPrimary
                            : AppColors.backgroundSecondary,
                        side: BorderSide(
                          color: isCompareSelected
                              ? AppColors.textPrimary
                              : AppColors.border,
                        ),
                      ),
                      icon: Icon(
                        isCompareSelected ? Icons.check_rounded : Icons.add_rounded,
                        size: 18,
                        color: isCompareSelected
                            ? Colors.white
                            : AppColors.textPrimary,
                      ),
                    ),
                  ],
                ),
              ],
            ),

            const SizedBox(height: 10),

            // Match Tier & Suitability Score
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Flexible(
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: match.isConfirmedMatch
                          ? AppColors.tintLavender
                          : AppColors.warningBg,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color: match.isConfirmedMatch
                            ? AppColors.secondary
                            : AppColors.warning,
                      ),
                    ),
                    child: Text(
                      '✦ ${match.matchTier}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: match.isConfirmedMatch
                            ? const Color(0xFF4A377D)
                            : AppColors.warning,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  '${match.suitabilityScore.round()}% fit',
                  style: AppTypography.monoLabel(
                    fontSize: 11.5,
                    color: AppColors.textPrimary,
                  ),
                ),
              ],
            ),

            // Linked Platform Audience Metrics (Honest: show Unavailable cleanly instead of fake numbers)
            if (displayedMetrics.isNotEmpty) ...[
              const SizedBox(height: 9),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: displayedMetrics.map((m) {
                  return Container(
                    constraints: const BoxConstraints(minWidth: 120),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundPrimary,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 2,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              m.platform.displayName,
                              style: const TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.textSecondary,
                              ),
                            ),
                            Text(
                              m.isVerified
                                  ? 'Verified'
                                  : (m.isKnown ? 'Self-reported' : 'Linked'),
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: m.isVerified
                                    ? AppColors.success
                                    : AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          m.isKnown
                              ? (m.platform == SocialPlatformTarget.youtube
                                  ? '${m.formattedCount} subscribers'
                                  : '${m.formattedCount} followers')
                              : 'Count unavailable',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                            color: m.isKnown
                                ? AppColors.textPrimary
                                : AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  );
                }).toList(),
              ),
            ] else ...[
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                decoration: BoxDecoration(
                  color: AppColors.backgroundPrimary,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.border),
                ),
                child: Text(
                  match.detailEnriched
                      ? 'Social handles not linked on public profile yet'
                      : 'Loading audience verification details...',
                  style: AppTypography.caption().copyWith(
                    color: AppColors.textSecondary,
                    fontSize: 11.5,
                  ),
                ),
              ),
            ],

            const SizedBox(height: 9),

            // Price row (honest Quote required when missing)
            Row(
              children: [
                Flexible(
                  child: Text(
                    match.priceInfo.displayLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                if (match.isAvailable) ...[
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 7,
                      vertical: 2,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.tintMint,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: const Text(
                      'Available',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        color: AppColors.success,
                      ),
                    ),
                  ),
                ],
              ],
            ),

            if (match.positiveChips.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: match.positiveChips
                    .map(
                      (tag) => Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 4,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.backgroundSecondary,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          tag,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ],

            const SizedBox(height: 8),

            // Expandable "Why this match?" section (200ms smooth transition)
            InkWell(
              onTap: onToggleWhy,
              borderRadius: BorderRadius.circular(10),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Why this match?',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                    AnimatedRotation(
                      turns: isWhyExpanded ? 0.5 : 0.0,
                      duration: animDuration,
                      child: const Icon(
                        Icons.keyboard_arrow_down_rounded,
                        size: 20,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ),

            AnimatedSize(
              duration: animDuration,
              curve: Curves.easeOutCubic,
              child: isWhyExpanded
                  ? Container(
                      width: double.infinity,
                      margin: const EdgeInsets.only(bottom: 8),
                      padding: const EdgeInsets.all(11),
                      decoration: BoxDecoration(
                        color: AppColors.tintWarm,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          ...match.reasons.map(
                            (r) => Padding(
                              padding: const EdgeInsets.only(bottom: 4),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    '✓ ',
                                    style: TextStyle(
                                      color: AppColors.success,
                                      fontWeight: FontWeight.w900,
                                      fontSize: 12,
                                    ),
                                  ),
                                  Expanded(
                                    child: Text(
                                      r.label,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          ...match.tradeoffs.map(
                            (t) => Padding(
                              padding: const EdgeInsets.only(top: 2),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    '⚠ ',
                                    style: TextStyle(
                                      color: AppColors.warning,
                                      fontSize: 12,
                                    ),
                                  ),
                                  Expanded(
                                    child: Text(
                                      t.label,
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    )
                  : const SizedBox.shrink(),
            ),

            const SizedBox(height: 6),

            // Bottom Action Buttons (Responsive so narrow 320px phones never overflow)
            LayoutBuilder(
              builder: (context, constraints) {
                final tight = constraints.maxWidth < 305;
                if (tight) {
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: ElevatedButton(
                              onPressed: onViewProfile,
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 0,
                                minimumSize: const Size(0, 44),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text(
                                'View Profile',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12.5,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: OutlinedButton(
                              onPressed: onToggleShortlist,
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.textPrimary,
                                side: const BorderSide(color: AppColors.border),
                                minimumSize: const Size(0, 44),
                                shape: const StadiumBorder(),
                              ),
                              child: Text(
                                isShortlisted ? 'Saved ✓' : 'Shortlist',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12.5,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      ElevatedButton(
                        onPressed: onMessage,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.textPrimary,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          minimumSize: const Size(0, 44),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Message',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 12.5,
                          ),
                        ),
                      ),
                    ],
                  );
                }

                return Row(
                  children: [
                    Expanded(
                      flex: 5,
                      child: ElevatedButton(
                        onPressed: onViewProfile,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          minimumSize: const Size(0, 44),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'View Profile',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      flex: 4,
                      child: OutlinedButton(
                        onPressed: onToggleShortlist,
                        onLongPress: onAddToList,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: AppColors.textPrimary,
                          side: const BorderSide(color: AppColors.border),
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          minimumSize: const Size(0, 44),
                          shape: const StadiumBorder(),
                        ),
                        child: Text(
                          isShortlisted ? 'Saved ✓' : 'Shortlist',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      flex: 4,
                      child: ElevatedButton(
                        onPressed: onMessage,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.textPrimary,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          minimumSize: const Size(0, 44),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Message',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ),
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}
