import 'package:flutter/material.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../domain/entities/community_entities.dart';

/// Deterministic pastel avatar background aligned with the Module J HTML tokens.
Color communityAvatarColor(String seed) {
  const palette = <Color>[
    AppColors.primary,
    AppColors.accent,
    AppColors.accentSky,
    AppColors.accentMint,
    AppColors.secondary,
    AppColors.accentPeach,
  ];
  if (seed.isEmpty) return AppColors.primary;
  var hash = 0;
  for (final code in seed.codeUnits) {
    hash = (hash * 31 + code) & 0x7fffffff;
  }
  return palette[hash % palette.length];
}

/// Formats integer amounts in Indian Rupee grouping (e.g. 22000 -> ₹22,000).
String formatInrCurrency(int amount, {String currency = 'INR'}) {
  final sign = amount < 0 ? '-' : '';
  final digits = amount.abs().toString();
  String formatted;
  if (digits.length <= 3) {
    formatted = digits;
  } else {
    final lastThree = digits.substring(digits.length - 3);
    final rest = digits.substring(0, digits.length - 3);
    final buffer = StringBuffer();
    for (var i = 0; i < rest.length; i++) {
      final remaining = rest.length - i;
      buffer.write(rest[i]);
      if (remaining > 1 && remaining.isOdd) {
        buffer.write(',');
      }
    }
    formatted = '$buffer,$lastThree';
  }
  final prefix = currency.toUpperCase() == 'INR' ? '₹' : '$currency ';
  return '$sign$prefix$formatted';
}

String formatCommunityRelativeTime(DateTime dt) {
  final diff = DateTime.now().difference(dt);
  if (diff.inSeconds < 60) return 'Just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes}m ago';
  if (diff.inHours < 24) return '${diff.inHours}h ago';
  if (diff.inDays < 7) return '${diff.inDays}d ago';
  return '${dt.day}/${dt.month}/${dt.year}';
}

/// Smooth single-fire card entrance animation that respects reduced motion.
class CommunityAnimatedCard extends StatelessWidget {
  final int index;
  final Widget child;

  const CommunityAnimatedCard({
    super.key,
    required this.index,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    if (MediaQuery.disableAnimationsOf(context)) {
      return child;
    }
    // Cap stagger delay so items further down the feed never wait awkwardly.
    return StaggeredEntrance(
      index: index.clamp(0, 4),
      duration: const Duration(milliseconds: 280),
      slideOffset: const Offset(0.0, 0.06),
      child: child,
    );
  }
}

/// Circular avatar with dark 1.5dp CreatorConnect border and fallback initials.
class CommunityAvatar extends StatelessWidget {
  final CommunityAuthorSummary author;
  final double size;

  const CommunityAvatar({
    super.key,
    required this.author,
    this.size = 42,
  });

  @override
  Widget build(BuildContext context) {
    final bgColor = communityAvatarColor(
      author.id.isNotEmpty ? author.id : author.name,
    );
    return Container(
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.08),
            blurRadius: 4,
            offset: const Offset(0, 1),
          ),
        ],
      ),
      child: UserAvatar(
        imageUrl: author.avatarUrl,
        name: author.name,
        radius: size / 2,
        backgroundColor: bgColor,
        border: Border.all(color: AppColors.textPrimary, width: 1.5),
        textStyle: TextStyle(
          fontSize: size * 0.34,
          fontWeight: FontWeight.w900,
          color: AppColors.textPrimary,
        ),
      ),
    );
  }
}

/// Small uppercase metadata / category pill used across Module J cards.
class CommunityBadgePill extends StatelessWidget {
  final String label;
  final Color backgroundColor;
  final Color textColor;
  final Color borderColor;
  final IconData? icon;

  const CommunityBadgePill({
    super.key,
    required this.label,
    required this.backgroundColor,
    required this.textColor,
    required this.borderColor,
    this.icon,
  });

  factory CommunityBadgePill.forPostType(CommunityPostType type) {
    switch (type) {
      case CommunityPostType.announcement:
        return const CommunityBadgePill(
          label: 'Announcement',
          backgroundColor: Color(0xFFFFF5CC),
          textColor: Color(0xFF7A5900),
          borderColor: Color(0xFFFFD64A),
          icon: Icons.campaign_rounded,
        );
      case CommunityPostType.opportunity:
        return const CommunityBadgePill(
          label: 'Opportunity',
          backgroundColor: Color(0xFFE6F4EC),
          textColor: Color(0xFF1B5E20),
          borderColor: Color(0xFF9CD4B5),
          icon: Icons.work_outline_rounded,
        );
      case CommunityPostType.event:
        return const CommunityBadgePill(
          label: 'Event',
          backgroundColor: Color(0xFFEAF4FF),
          textColor: Color(0xFF1E65B8),
          borderColor: Color(0xFFA6CCF7),
          icon: Icons.celebration_outlined,
        );
      case CommunityPostType.question:
        return const CommunityBadgePill(
          label: 'Question',
          backgroundColor: Color(0xFFF3ECFF),
          textColor: Color(0xFF4A2B8C),
          borderColor: Color(0xFFD8C7FF),
          icon: Icons.help_outline_rounded,
        );
      case CommunityPostType.discussion:
        return const CommunityBadgePill(
          label: 'Discussion',
          backgroundColor: Color(0xFFFFF9E6),
          textColor: Color(0xFF8C6A0A),
          borderColor: Color(0xFFFFE486),
          icon: Icons.chat_bubble_outline_rounded,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: borderColor, width: 1),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: textColor),
            const SizedBox(width: 4),
          ],
          Flexible(
            child: Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                color: textColor,
                letterSpacing: 0.1,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// WhatsApp-style authoritative badge rendered exclusively from backend-supplied `authorBadge`.
class CommunityAuthorRoleBadge extends StatelessWidget {
  final CommunityAuthorBadge badge;

  const CommunityAuthorRoleBadge({super.key, required this.badge});

  @override
  Widget build(BuildContext context) {
    final Color bg;
    final Color fg;
    final Color border;
    switch (badge) {
      case CommunityAuthorBadge.owner:
        bg = AppColors.primary;
        fg = AppColors.textPrimary;
        border = AppColors.textPrimary;
        break;
      case CommunityAuthorBadge.admin:
        bg = AppColors.textPrimary;
        fg = AppColors.primary;
        border = AppColors.textPrimary;
        break;
      case CommunityAuthorBadge.moderator:
        bg = const Color(0xFFE6F4EC);
        fg = const Color(0xFF1B5E20);
        border = const Color(0xFF9CD4B5);
        break;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border, width: 1),
      ),
      child: Text(
        badge.displayLabel,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w900,
          color: fg,
          letterSpacing: 0.2,
        ),
      ),
    );
  }
}

/// Primary feed card dispatcher with distinct visual treatments for
/// Announcements, Discussions/Questions, Opportunities, and Events.
class CommunityPostFeedCard extends StatelessWidget {
  final CommunityPostItem post;
  final VoidCallback onOpenDetail;
  final VoidCallback onToggleApplaud;
  final VoidCallback onShare;
  final VoidCallback? onAuthorTap;
  final VoidCallback? onOpenOpportunity;
  final VoidCallback? onCreateBrief;
  final VoidCallback? onOpenEvent;
  final bool showCreateBriefAction;

  const CommunityPostFeedCard({
    super.key,
    required this.post,
    required this.onOpenDetail,
    required this.onToggleApplaud,
    required this.onShare,
    this.onAuthorTap,
    this.onOpenOpportunity,
    this.onCreateBrief,
    this.onOpenEvent,
    this.showCreateBriefAction = false,
  });

  @override
  Widget build(BuildContext context) {
    if (post.type == CommunityPostType.announcement || post.isPinned) {
      return _AnnouncementPostCard(
        post: post,
        onOpenDetail: onOpenDetail,
        onToggleApplaud: onToggleApplaud,
        onShare: onShare,
        onAuthorTap: onAuthorTap,
        onOpenEvent: onOpenEvent,
      );
    }

    if (post.type == CommunityPostType.opportunity) {
      return _OpportunityPostCard(
        post: post,
        onOpenDetail: onOpenDetail,
        onToggleApplaud: onToggleApplaud,
        onShare: onShare,
        onAuthorTap: onAuthorTap,
        onOpenOpportunity: onOpenOpportunity,
        onCreateBrief: onCreateBrief,
        showCreateBriefAction: showCreateBriefAction,
      );
    }

    if (post.type == CommunityPostType.event) {
      return _EventPostCard(
        post: post,
        onOpenDetail: onOpenDetail,
        onToggleApplaud: onToggleApplaud,
        onShare: onShare,
        onAuthorTap: onAuthorTap,
        onOpenEvent: onOpenEvent,
      );
    }

    return _DiscussionQuestionPostCard(
      post: post,
      onOpenDetail: onOpenDetail,
      onToggleApplaud: onToggleApplaud,
      onShare: onShare,
      onAuthorTap: onAuthorTap,
    );
  }
}

class _CardShell extends StatelessWidget {
  final Widget child;
  final VoidCallback onTap;
  final Color backgroundColor;
  final Color? tintColor;
  final Color? accentStripeColor;
  final Color borderColor;
  final double borderWidth;

  const _CardShell({
    required this.child,
    required this.onTap,
    this.backgroundColor = AppColors.surface,
    this.tintColor,
    this.accentStripeColor,
    this.borderColor = AppColors.border,
    this.borderWidth = 1.4,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: tintColor == null ? backgroundColor : null,
        gradient: tintColor == null
            ? null
            : LinearGradient(
                colors: [tintColor!, backgroundColor],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                stops: const [0.0, 0.72],
              ),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: borderColor, width: borderWidth),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.05),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(20),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(20),
          child: Container(
            decoration: accentStripeColor == null
                ? null
                : BoxDecoration(
                    border: Border(
                      left: BorderSide(color: accentStripeColor!, width: 4),
                    ),
                  ),
            padding: const EdgeInsets.all(16),
            child: child,
          ),
        ),
      ),
    );
  }
}

class _PostAuthorHeader extends StatelessWidget {
  final CommunityPostItem post;
  final VoidCallback? onAuthorTap;
  final Widget trailingBadge;

  const _PostAuthorHeader({
    required this.post,
    required this.trailingBadge,
    this.onAuthorTap,
  });

  @override
  Widget build(BuildContext context) {
    final roleLabel = (post.author.role ?? 'Creator').trim();
    final metaParts = <String>[
      if (roleLabel.isNotEmpty) roleLabel,
      formatCommunityRelativeTime(post.createdAt),
      if (post.editedAt != null) 'Edited',
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final maxBadgeWidth = (constraints.maxWidth * 0.38).clamp(88.0, 150.0);
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Semantics(
                button: onAuthorTap != null,
                label: 'View ${post.author.name} profile',
                child: InkWell(
                  onTap: onAuthorTap,
                  borderRadius: BorderRadius.circular(12),
                  child: Row(
                    children: [
                      CommunityAvatar(author: post.author, size: 42),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    post.author.name,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontWeight: FontWeight.w800,
                                      fontSize: 14,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                ),
                                if (post.author.isVerified) ...[
                                  const SizedBox(width: 4),
                                  const Icon(
                                    Icons.verified_rounded,
                                    size: 15,
                                    color: AppColors.success,
                                  ),
                                ],
                                if (post.authorBadge != null) ...[
                                  const SizedBox(width: 6),
                                  CommunityAuthorRoleBadge(
                                    badge: post.authorBadge!,
                                  ),
                                ],
                              ],
                            ),
                            const SizedBox(height: 2),
                            Text(
                              metaParts.join(' · '),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.textSecondary,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            ConstrainedBox(
              constraints: BoxConstraints(maxWidth: maxBadgeWidth),
              child: trailingBadge,
            ),
          ],
        );
      },
    );
  }
}

class _PostActionFooter extends StatelessWidget {
  final CommunityPostItem post;
  final VoidCallback onToggleApplaud;
  final VoidCallback onOpenDetail;
  final VoidCallback onShare;
  final Color dividerColor;

  const _PostActionFooter({
    required this.post,
    required this.onToggleApplaud,
    required this.onOpenDetail,
    required this.onShare,
    this.dividerColor = const Color(0xFFEFE9DF),
  });

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Divider(height: 1, thickness: 1, color: dividerColor),
        const SizedBox(height: 4),
        SizedBox(
          width: double.infinity,
          child: Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 4,
            runSpacing: 2,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  // Like / Applaud button (independent 48dp touch area)
                  Semantics(
                    button: true,
                    label: post.hasApplauded
                        ? 'Unlike post, ${post.applaudsCount} likes'
                        : 'Like post, ${post.applaudsCount} likes',
                    child: InkWell(
                      onTap: onToggleApplaud,
                      borderRadius: BorderRadius.circular(999),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(
                          minWidth: 48,
                          minHeight: 48,
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 6),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              if (reduceMotion)
                                Icon(
                                  post.hasApplauded
                                      ? Icons.favorite_rounded
                                      : Icons.favorite_border_rounded,
                                  size: 18,
                                  color: post.hasApplauded
                                      ? AppColors.error
                                      : AppColors.textSecondary,
                                )
                              else
                                SpringScaleBounce(
                                  trigger: post.hasApplauded,
                                  duration: const Duration(milliseconds: 360),
                                  child: Icon(
                                    post.hasApplauded
                                        ? Icons.favorite_rounded
                                        : Icons.favorite_border_rounded,
                                    size: 18,
                                    color: post.hasApplauded
                                        ? AppColors.error
                                        : AppColors.textSecondary,
                                  ),
                                ),
                              const SizedBox(width: 5),
                              Text(
                                '${post.applaudsCount}',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: post.hasApplauded
                                      ? AppColors.error
                                      : AppColors.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  // Comments button (independent 48dp touch area)
                  Semantics(
                    button: true,
                    label: '${post.commentsCount} comments',
                    child: InkWell(
                      onTap: onOpenDetail,
                      borderRadius: BorderRadius.circular(999),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(
                          minWidth: 48,
                          minHeight: 48,
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 6),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.mode_comment_outlined,
                                size: 17,
                                color: AppColors.textSecondary,
                              ),
                              const SizedBox(width: 5),
                              Text(
                                '${post.commentsCount}',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              // Share button (independent 48dp touch area)
              Semantics(
                button: true,
                label: 'Share post link',
                child: InkWell(
                  onTap: onShare,
                  borderRadius: BorderRadius.circular(999),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(
                      minWidth: 48,
                      minHeight: 48,
                    ),
                    child: const Padding(
                      padding: EdgeInsets.symmetric(horizontal: 6),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.ios_share_rounded,
                            size: 16,
                            color: AppColors.textSecondary,
                          ),
                          SizedBox(width: 4),
                          Text(
                            'Share',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _AnnouncementPostCard extends StatelessWidget {
  final CommunityPostItem post;
  final VoidCallback onOpenDetail;
  final VoidCallback onToggleApplaud;
  final VoidCallback onShare;
  final VoidCallback? onAuthorTap;
  final VoidCallback? onOpenEvent;

  const _AnnouncementPostCard({
    required this.post,
    required this.onOpenDetail,
    required this.onToggleApplaud,
    required this.onShare,
    this.onAuthorTap,
    this.onOpenEvent,
  });

  @override
  Widget build(BuildContext context) {
    return _CardShell(
      onTap: onOpenDetail,
      backgroundColor: AppColors.surface,
      tintColor: AppColors.tintSun,
      accentStripeColor: AppColors.primary,
      borderColor: AppColors.primary,
      borderWidth: 1.6,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (post.linkedEvent != null) ...[
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: SizedBox(
                height: 82,
                width: double.infinity,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    const CreatorDefaultImageTemplate(
                      height: 82,
                      accentColor: AppColors.primary,
                      icon: Icons.campaign_rounded,
                    ),
                    Positioned(
                      top: 8,
                      left: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.textPrimary.withValues(alpha: 0.85),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          '${post.linkedEvent!.rsvpCount} going',
                          style: const TextStyle(
                            fontSize: 9.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primary,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 10),
          ],
          Row(
            children: [
              if (post.isPinned) ...[
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 3,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.primary,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.push_pin_rounded,
                        size: 12,
                        color: AppColors.textPrimary,
                      ),
                      SizedBox(width: 4),
                      Text(
                        'PINNED',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w900,
                          color: AppColors.textPrimary,
                          letterSpacing: 0.4,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
              ],
              const Flexible(
                child: Text(
                  'OFFICIAL ANNOUNCEMENT',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w900,
                    color: Color(0xFF8A6700),
                    letterSpacing: 0.5,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Text(
                formatCommunityRelativeTime(post.createdAt),
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            post.title,
            style: AppTypography.headingMedium().copyWith(
              fontSize: 17,
              fontWeight: FontWeight.w800,
              height: 1.28,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            post.body,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 14,
              height: 1.48,
              color: AppColors.textSecondary,
            ),
          ),
          if (post.resolvedMedia.isNotEmpty) ...[
            const SizedBox(height: 10),
            CommunityPostMediaGallery(media: post.resolvedMedia),
          ],
          const SizedBox(height: 10),
          InkWell(
            onTap: onAuthorTap,
            borderRadius: BorderRadius.circular(10),
            child: Row(
              children: [
                CommunityAvatar(author: post.author, size: 28),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    post.author.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                if (post.author.isVerified) ...[
                  const SizedBox(width: 4),
                  const Icon(
                    Icons.verified_rounded,
                    size: 14,
                    color: AppColors.success,
                  ),
                ],
                const SizedBox(width: 6),
                Text(
                  '· ${post.city}',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textMuted,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          if (post.linkedEvent != null) ...[
            const SizedBox(height: 10),
            _LinkedEventInlineBanner(
              linkedEvent: post.linkedEvent!,
              onTap: onOpenEvent ?? onOpenDetail,
            ),
          ],
          const SizedBox(height: 10),
          _PostActionFooter(
            post: post,
            dividerColor: AppColors.primary.withValues(alpha: 0.35),
            onToggleApplaud: onToggleApplaud,
            onOpenDetail: onOpenDetail,
            onShare: onShare,
          ),
        ],
      ),
    );
  }
}

class _DiscussionQuestionPostCard extends StatelessWidget {
  final CommunityPostItem post;
  final VoidCallback onOpenDetail;
  final VoidCallback onToggleApplaud;
  final VoidCallback onShare;
  final VoidCallback? onAuthorTap;

  const _DiscussionQuestionPostCard({
    required this.post,
    required this.onOpenDetail,
    required this.onToggleApplaud,
    required this.onShare,
    this.onAuthorTap,
  });

  @override
  Widget build(BuildContext context) {
    final isQuestion = post.type == CommunityPostType.question;
    return _CardShell(
      onTap: onOpenDetail,
      tintColor: isQuestion ? AppColors.tintLavender : AppColors.tintBlush,
      accentStripeColor: isQuestion ? AppColors.secondary : AppColors.accent,
      borderColor: isQuestion
          ? const Color(0xFFD7C7FA)
          : const Color(0xFFF4C4D2),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _PostAuthorHeader(
            post: post,
            onAuthorTap: onAuthorTap,
            trailingBadge: CommunityBadgePill.forPostType(post.type),
          ),
          const SizedBox(height: 12),
          Text(
            post.title,
            style: AppTypography.headingMedium().copyWith(
              fontSize: 16.5,
              fontWeight: FontWeight.w800,
              height: 1.3,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            post.body,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 14,
              height: 1.48,
              color: AppColors.textSecondary,
            ),
          ),
          if (post.resolvedMedia.isNotEmpty) ...[
            const SizedBox(height: 10),
            CommunityPostMediaGallery(media: post.resolvedMedia),
          ],
          if (post.tags.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: post.tags.take(4).map((tag) {
                final clean = tag.startsWith('#') ? tag : '#$tag';
                return Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.backgroundSecondary,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Text(
                    clean,
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppColors.textSecondary,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                );
              }).toList(),
            ),
          ],
          const SizedBox(height: 12),
          _PostActionFooter(
            post: post,
            onToggleApplaud: onToggleApplaud,
            onOpenDetail: onOpenDetail,
            onShare: onShare,
          ),
        ],
      ),
    );
  }
}

class _OpportunityPostCard extends StatelessWidget {
  final CommunityPostItem post;
  final VoidCallback onOpenDetail;
  final VoidCallback onToggleApplaud;
  final VoidCallback onShare;
  final VoidCallback? onAuthorTap;
  final VoidCallback? onOpenOpportunity;
  final VoidCallback? onCreateBrief;
  final bool showCreateBriefAction;

  const _OpportunityPostCard({
    required this.post,
    required this.onOpenDetail,
    required this.onToggleApplaud,
    required this.onShare,
    this.onAuthorTap,
    this.onOpenOpportunity,
    this.onCreateBrief,
    this.showCreateBriefAction = false,
  });

  @override
  Widget build(BuildContext context) {
    final linked = post.linkedAssignment;
    String? budgetText;
    if (linked != null) {
      if (linked.budgetMin > 0 && linked.budgetMin != linked.budgetMax) {
        budgetText =
            '${formatInrCurrency(linked.budgetMin, currency: linked.currency)} – ${formatInrCurrency(linked.budgetMax, currency: linked.currency)}';
      } else {
        budgetText = formatInrCurrency(
          linked.budgetMax > 0 ? linked.budgetMax : linked.budgetMin,
          currency: linked.currency,
        );
      }
    }

    return _CardShell(
      onTap: onOpenDetail,
      tintColor: AppColors.tintMint,
      accentStripeColor: AppColors.accentMint,
      borderColor: const Color(0xFFC5E5B0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _PostAuthorHeader(
            post: post,
            onAuthorTap: onAuthorTap,
            trailingBadge: CommunityBadgePill.forPostType(
              CommunityPostType.opportunity,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            post.title,
            style: AppTypography.headingMedium().copyWith(
              fontSize: 16.5,
              fontWeight: FontWeight.w800,
              height: 1.3,
            ),
          ),
          if (linked != null) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (budgetText != null)
                  CommunityBadgePill(
                    label: budgetText,
                    backgroundColor: const Color(0xFFE6F4EC),
                    textColor: const Color(0xFF1B5E20),
                    borderColor: const Color(0xFF9CD4B5),
                  ),
                CommunityBadgePill(
                  label: linked.title,
                  backgroundColor: AppColors.backgroundSecondary,
                  textColor: AppColors.textPrimary,
                  borderColor: AppColors.border,
                  icon: Icons.assignment_outlined,
                ),
              ],
            ),
          ],
          const SizedBox(height: 8),
          Text(
            post.body,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 14,
              height: 1.48,
              color: AppColors.textSecondary,
            ),
          ),
          if (post.resolvedMedia.isNotEmpty) ...[
            const SizedBox(height: 10),
            CommunityPostMediaGallery(media: post.resolvedMedia),
          ],
          if (post.tags.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: post.tags.take(3).map((tag) {
                final clean = tag.startsWith('#') ? tag : '#$tag';
                return Text(
                  clean,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textMuted,
                    fontWeight: FontWeight.w600,
                  ),
                );
              }).toList(),
            ),
          ],
          if ((linked != null && onOpenOpportunity != null) ||
              (linked == null && showCreateBriefAction && onCreateBrief != null)) ...[
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (linked != null && onOpenOpportunity != null)
                  ElevatedButton(
                    onPressed: onOpenOpportunity,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.textPrimary,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      minimumSize: const Size(0, 48),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    child: const Text(
                      'View Opportunity',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 13,
                      ),
                    ),
                  ),
                if (linked == null &&
                    showCreateBriefAction &&
                    onCreateBrief != null)
                  OutlinedButton(
                    onPressed: onCreateBrief,
                    style: OutlinedButton.styleFrom(
                      side: const BorderSide(color: AppColors.textPrimary),
                      foregroundColor: AppColors.textPrimary,
                      minimumSize: const Size(0, 48),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    child: const Text(
                      'Link Assignment Brief',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 13,
                      ),
                    ),
                  ),
              ],
            ),
          ],
          const SizedBox(height: 8),
          _PostActionFooter(
            post: post,
            onToggleApplaud: onToggleApplaud,
            onOpenDetail: onOpenDetail,
            onShare: onShare,
          ),
        ],
      ),
    );
  }
}

class _EventPostCard extends StatelessWidget {
  final CommunityPostItem post;
  final VoidCallback onOpenDetail;
  final VoidCallback onToggleApplaud;
  final VoidCallback onShare;
  final VoidCallback? onAuthorTap;
  final VoidCallback? onOpenEvent;

  const _EventPostCard({
    required this.post,
    required this.onOpenDetail,
    required this.onToggleApplaud,
    required this.onShare,
    this.onAuthorTap,
    this.onOpenEvent,
  });

  @override
  Widget build(BuildContext context) {
    return _CardShell(
      onTap: onOpenDetail,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _PostAuthorHeader(
            post: post,
            onAuthorTap: onAuthorTap,
            trailingBadge: CommunityBadgePill.forPostType(
              CommunityPostType.event,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            post.title,
            style: AppTypography.headingMedium().copyWith(
              fontSize: 16.5,
              fontWeight: FontWeight.w800,
              height: 1.3,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            post.body,
            maxLines: 3,
            overflow: TextOverflow.ellipsis,
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 14,
              height: 1.48,
              color: AppColors.textSecondary,
            ),
          ),
          if (post.resolvedMedia.isNotEmpty) ...[
            const SizedBox(height: 10),
            CommunityPostMediaGallery(media: post.resolvedMedia),
          ],
          if (post.linkedEvent != null) ...[
            const SizedBox(height: 12),
            _LinkedEventInlineBanner(
              linkedEvent: post.linkedEvent!,
              onTap: onOpenEvent ?? onOpenDetail,
            ),
          ],
          const SizedBox(height: 12),
          _PostActionFooter(
            post: post,
            onToggleApplaud: onToggleApplaud,
            onOpenDetail: onOpenDetail,
            onShare: onShare,
          ),
        ],
      ),
    );
  }
}

class _LinkedEventInlineBanner extends StatelessWidget {
  final CommunityLinkedEvent linkedEvent;
  final VoidCallback onTap;

  const _LinkedEventInlineBanner({
    required this.linkedEvent,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final local = linkedEvent.eventDate?.toLocal();
    final dateStr = local != null
        ? '${_monthAbbr(local.month)} ${local.day} · ${local.hour}:${local.minute.toString().padLeft(2, '0')}'
        : null;

    return Material(
      color: const Color(0xFFEAF4FF),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xFFA6CCF7)),
          ),
          child: Row(
            children: [
              const Icon(
                Icons.event_available_rounded,
                size: 20,
                color: Color(0xFF1E65B8),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      linkedEvent.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 13.5,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      [
                        if (dateStr != null) dateStr,
                        linkedEvent.venue,
                        '${linkedEvent.rsvpCount} attending',
                      ].join(' · '),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 12,
                        color: Color(0xFF1E40AF),
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 6),
              const Icon(
                Icons.chevron_right_rounded,
                color: Color(0xFF1E65B8),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Event card component used in J03 Events & Meetups matching the HTML spec:
/// Yellow calendar date block, venue & time, host attribution, capacity/cancelled
/// states, and real RSVP button.
class CommunityEventCard extends StatelessWidget {
  final CommunityEventItem event;
  final VoidCallback onOpenDetail;
  final VoidCallback? onRsvpTap;
  final VoidCallback? onOrganizerTap;

  const CommunityEventCard({
    super.key,
    required this.event,
    required this.onOpenDetail,
    this.onRsvpTap,
    this.onOrganizerTap,
  });

  @override
  Widget build(BuildContext context) {
    final local = event.eventDate.toLocal();
    final isPast =
        event.isCompleted ||
        (local.isBefore(DateTime.now()) && !event.isCancelled);
    final canAct = event.canRsvp && !isPast;

    final String statusLabel;
    if (event.isCancelled) {
      statusLabel = 'Cancelled';
    } else if (isPast) {
      statusLabel = 'Ended';
    } else if (event.isRsvpd) {
      statusLabel = 'Going ✓';
    } else if (event.isFull) {
      statusLabel = 'Full';
    } else {
      statusLabel = 'RSVP Now';
    }

    return _CardShell(
      onTap: onOpenDetail,
      backgroundColor: AppColors.surface,
      tintColor: event.isOfficial ? AppColors.tintSun : AppColors.tintLavender,
      accentStripeColor: event.isOfficial
          ? AppColors.primary
          : AppColors.secondary,
      borderColor: event.isOfficial
          ? AppColors.primary
          : const Color(0xFFD7C7FA),
      borderWidth: event.isOfficial ? 1.6 : 1.4,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: SizedBox(
              height: 76,
              width: double.infinity,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  CreatorDefaultImageTemplate(
                    height: 76,
                    accentColor: event.isCancelled
                        ? AppColors.error
                        : (event.isOfficial
                              ? AppColors.primary
                              : AppColors.secondary),
                    icon: Icons.event_available_rounded,
                  ),
                  Positioned(
                    top: 8,
                    left: 8,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: AppColors.textPrimary.withValues(alpha: 0.86),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        '${_monthAbbr(local.month).toUpperCase()} ${local.day} · ${local.hour}:${local.minute.toString().padLeft(2, '0')}',
                        style: const TextStyle(
                          fontSize: 9.5,
                          fontWeight: FontWeight.w900,
                          color: AppColors.primary,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Calendar Date Block
              Container(
                width: 52,
                padding: const EdgeInsets.symmetric(vertical: 8),
                decoration: BoxDecoration(
                  color: event.isCancelled
                      ? const Color(0xFFFBE9E7)
                      : AppColors.primary,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: event.isCancelled
                        ? AppColors.error
                        : AppColors.textPrimary,
                    width: 1.3,
                  ),
                ),
                child: Column(
                  children: [
                    Text(
                      _monthAbbr(local.month).toUpperCase(),
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w900,
                        letterSpacing: 0.5,
                        color: event.isCancelled
                            ? AppColors.error
                            : AppColors.textPrimary,
                      ),
                    ),
                    Text(
                      '${local.day}',
                      style: TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w900,
                        height: 1.1,
                        color: event.isCancelled
                            ? AppColors.error
                            : AppColors.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        if (event.isOfficial)
                          const CommunityBadgePill(
                            label: 'OFFICIAL MEETUP',
                            backgroundColor: AppColors.primary,
                            textColor: AppColors.textPrimary,
                            borderColor: AppColors.textPrimary,
                          ),
                        if (event.isCancelled)
                          const CommunityBadgePill(
                            label: 'CANCELLED',
                            backgroundColor: Color(0xFFFBE9E7),
                            textColor: AppColors.error,
                            borderColor: AppColors.error,
                          )
                        else if (isPast)
                          const CommunityBadgePill(
                            label: 'PAST EVENT',
                            backgroundColor: AppColors.backgroundSecondary,
                            textColor: AppColors.textMuted,
                            borderColor: AppColors.border,
                          ),
                        Text(
                          '${local.hour}:${local.minute.toString().padLeft(2, '0')} (${event.timezone})',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Text(
                      event.title,
                      style: AppTypography.headingMedium().copyWith(
                        fontSize: 16.5,
                        fontWeight: FontWeight.w800,
                        height: 1.25,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on_outlined,
                          size: 14,
                          color: AppColors.textSecondary,
                        ),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            '${event.venue}, ${event.city}',
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            event.description,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 14,
              height: 1.45,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 10),
          InkWell(
            onTap: onOrganizerTap,
            borderRadius: BorderRadius.circular(10),
            child: Row(
              children: [
                CommunityAvatar(author: event.organizer, size: 26),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    'Hosted by ${event.organizer.name}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Divider(
            height: 1,
            color: event.isOfficial
                ? AppColors.primary.withValues(alpha: 0.35)
                : const Color(0xFFEFE9DF),
          ),
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${event.rsvpCount} Attending',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    if (event.capacity != null)
                      Text(
                        event.isFull
                            ? 'At capacity (${event.capacity})'
                            : '${(event.capacity! - event.rsvpCount).clamp(0, event.capacity!)} of ${event.capacity} spots left',
                        style: TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: event.isFull
                              ? AppColors.error
                              : AppColors.textMuted,
                        ),
                      ),
                  ],
                ),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton(
                      onPressed: onOpenDetail,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.textPrimary,
                        side: const BorderSide(
                          color: AppColors.border,
                          width: 1.4,
                        ),
                        minimumSize: const Size(0, 48),
                        padding: const EdgeInsets.symmetric(horizontal: 14),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                      child: const Text(
                        'Details',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                    ElevatedButton(
                      onPressed: canAct ? onRsvpTap : null,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: event.isRsvpd
                            ? AppColors.primary
                            : AppColors.textPrimary,
                        foregroundColor: event.isRsvpd
                            ? AppColors.textPrimary
                            : Colors.white,
                        disabledBackgroundColor: AppColors.backgroundSecondary,
                        disabledForegroundColor: AppColors.textMuted,
                        elevation: 0,
                        minimumSize: const Size(0, 48),
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                      child: Text(
                        statusLabel,
                        style: const TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 12.5,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Gentle skeleton loader placeholders while feed/events/opportunities load.
class CommunityFeedSkeleton extends StatefulWidget {
  final int itemCount;

  const CommunityFeedSkeleton({super.key, this.itemCount = 3});

  @override
  State<CommunityFeedSkeleton> createState() => _CommunityFeedSkeletonState();
}

class _CommunityFeedSkeletonState extends State<CommunityFeedSkeleton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _controller.stop();
      _controller.value = 0.5;
    } else if (!_controller.isAnimating) {
      _controller.repeat(reverse: true);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final alpha = 0.45 + (_controller.value * 0.35);
        return Column(
          children: List.generate(widget.itemCount, (index) {
            return Container(
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border, width: 1.4),
              ),
              child: Opacity(
                opacity: alpha,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 42,
                          height: 42,
                          decoration: const BoxDecoration(
                            color: AppColors.backgroundSecondary,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              _SkeletonBox(width: 130, height: 13),
                              const SizedBox(height: 6),
                              _SkeletonBox(width: 90, height: 10),
                            ],
                          ),
                        ),
                        _SkeletonBox(width: 78, height: 22, radius: 999),
                      ],
                    ),
                    const SizedBox(height: 14),
                    _SkeletonBox(width: double.infinity, height: 16),
                    const SizedBox(height: 8),
                    _SkeletonBox(width: double.infinity, height: 12),
                    const SizedBox(height: 6),
                    _SkeletonBox(width: 210, height: 12),
                  ],
                ),
              ),
            );
          }),
        );
      },
    );
  }
}

class _SkeletonBox extends StatelessWidget {
  final double width;
  final double height;
  final double radius;

  const _SkeletonBox({
    required this.width,
    required this.height,
    this.radius = 8,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: AppColors.backgroundSecondary,
        borderRadius: BorderRadius.circular(radius),
      ),
    );
  }
}

String _monthAbbr(int month) {
  const months = [
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
  ];
  return months[(month - 1).clamp(0, 11)];
}

/// Renders single or multi-image community post attachments with shimmer loading,
/// graceful fallback on expired/403 URLs, carousel counter badge, and tap-to-zoom lightbox.
class CommunityPostMediaGallery extends StatefulWidget {
  final List<CommunityPostMedia> media;
  final bool isDetail;

  const CommunityPostMediaGallery({
    super.key,
    required this.media,
    this.isDetail = false,
  });

  @override
  State<CommunityPostMediaGallery> createState() =>
      _CommunityPostMediaGalleryState();
}

class _CommunityPostMediaGalleryState extends State<CommunityPostMediaGallery> {
  int _activeIndex = 0;

  @override
  Widget build(BuildContext context) {
    final validMedia = widget.media
        .where((m) => resolveSafeImageUrl(m.displayUrl) != null)
        .toList();
    if (validMedia.isEmpty) return const SizedBox.shrink();

    final radius = BorderRadius.circular(14);
    final loadingPlaceholder = Container(
      color: AppColors.backgroundSecondary,
      alignment: Alignment.center,
      child: const SizedBox(
        width: 24,
        height: 24,
        child: CircularProgressIndicator(
          strokeWidth: 2,
          color: AppColors.primary,
        ),
      ),
    );
    final unavailableFallback = Container(
      color: AppColors.backgroundSecondary,
      alignment: Alignment.center,
      child: const Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            Icons.image_not_supported_outlined,
            size: 28,
            color: AppColors.textMuted,
          ),
          SizedBox(height: 4),
          Text(
            'Image preview unavailable',
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );

    Widget buildTile(CommunityPostMedia item, int index) {
      final url = resolveSafeImageUrl(item.displayUrl)!;
      return GestureDetector(
        onTap: () => showCommunityImageLightbox(
          context,
          validMedia,
          initialIndex: index,
        ),
        child: ClipRRect(
          borderRadius: radius,
          child: Container(
            color: AppColors.backgroundSecondary,
            child: Image.network(
              url,
              fit: BoxFit.cover,
              width: double.infinity,
              gaplessPlayback: true,
              frameBuilder: (context, child, frame, wasSync) {
                if (wasSync || frame != null) return child;
                return loadingPlaceholder;
              },
              errorBuilder: (_, __, ___) => unavailableFallback,
            ),
          ),
        ),
      );
    }

    if (validMedia.length == 1) {
      return AspectRatio(
        aspectRatio: widget.isDetail ? 4 / 3 : 16 / 9,
        child: Stack(
          fit: StackFit.expand,
          children: [
            buildTile(validMedia.first, 0),
            if (widget.isDetail)
              Positioned(
                right: 10,
                bottom: 10,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.65),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.zoom_out_map_rounded,
                        size: 13,
                        color: Colors.white,
                      ),
                      SizedBox(width: 4),
                      Text(
                        'Tap to zoom',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      );
    }

    return AspectRatio(
      aspectRatio: widget.isDetail ? 4 / 3 : 16 / 9,
      child: Stack(
        fit: StackFit.expand,
        children: [
          PageView.builder(
            itemCount: validMedia.length,
            onPageChanged: (idx) => setState(() => _activeIndex = idx),
            itemBuilder: (_, idx) => buildTile(validMedia[idx], idx),
          ),
          Positioned(
            top: 10,
            right: 10,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.72),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                '${_activeIndex + 1}/${validMedia.length}',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: Colors.white,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

void showCommunityImageLightbox(
  BuildContext context,
  List<CommunityPostMedia> media, {
  int initialIndex = 0,
}) {
  final valid = media
      .where((m) => resolveSafeImageUrl(m.displayUrl) != null)
      .toList();
  if (valid.isEmpty) return;

  showDialog<void>(
    context: context,
    barrierColor: Colors.black.withValues(alpha: 0.92),
    builder: (ctx) => _CommunityImageLightboxDialog(
      media: valid,
      initialIndex: initialIndex.clamp(0, valid.length - 1),
    ),
  );
}

class _CommunityImageLightboxDialog extends StatefulWidget {
  final List<CommunityPostMedia> media;
  final int initialIndex;

  const _CommunityImageLightboxDialog({
    required this.media,
    required this.initialIndex,
  });

  @override
  State<_CommunityImageLightboxDialog> createState() =>
      _CommunityImageLightboxDialogState();
}

class _CommunityImageLightboxDialogState
    extends State<_CommunityImageLightboxDialog> {
  late final PageController _pageCtrl;
  late int _currentIndex;

  @override
  void initState() {
    super.initState();
    _currentIndex = widget.initialIndex;
    _pageCtrl = PageController(initialPage: _currentIndex);
  }

  @override
  void dispose() {
    _pageCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog.fullscreen(
      backgroundColor: Colors.black,
      child: SafeArea(
        child: Stack(
          fit: StackFit.expand,
          children: [
            PageView.builder(
              controller: _pageCtrl,
              itemCount: widget.media.length,
              onPageChanged: (i) => setState(() => _currentIndex = i),
              itemBuilder: (_, idx) {
                final url = resolveSafeImageUrl(widget.media[idx].displayUrl)!;
                return InteractiveViewer(
                  minScale: 1.0,
                  maxScale: 4.0,
                  child: Center(
                    child: Image.network(
                      url,
                      fit: BoxFit.contain,
                      gaplessPlayback: true,
                      errorBuilder: (_, __, ___) => const Icon(
                        Icons.broken_image_outlined,
                        color: Colors.white54,
                        size: 52,
                      ),
                    ),
                  ),
                );
              },
            ),
            Positioned(
              top: 12,
              left: 14,
              right: 14,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  if (widget.media.length > 1)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 5,
                      ),
                      decoration: BoxDecoration(
                        color: Colors.black54,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        '${_currentIndex + 1} / ${widget.media.length}',
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                          fontSize: 12.5,
                        ),
                      ),
                    )
                  else
                    const SizedBox.shrink(),
                  IconButton(
                    onPressed: () => Navigator.of(context).pop(),
                    style: IconButton.styleFrom(
                      backgroundColor: Colors.black54,
                    ),
                    icon: const Icon(Icons.close_rounded, color: Colors.white),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
