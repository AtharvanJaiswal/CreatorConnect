import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Module L exact design tokens matching the approved Warm Cream UI spec.
abstract final class ModuleLColors {
  static const Color canvas = Color(0xFFFAF7F2);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color secondaryBg = Color(0xFFF2EDE4);
  static const Color primary = Color(0xFFFFD64A);
  static const Color primaryPressed = Color(0xFFF4C832);
  static const Color ink = Color(0xFF161311);
  static const Color inkSoft = Color(0xFF2E2925);
  static const Color border = Color(0xFFE8E1D6);
  static const Color borderStrong = Color(0xFFD8CFC2);
  static const Color divider = Color(0xFFEFEAE1);

  static const Color textPrimary = Color(0xFF161311);
  static const Color textSecondary = Color(0xFF6B635A);
  static const Color textMuted = Color(0xFF9A9187);

  static const Color success = Color(0xFF1F8A59);
  static const Color successBg = Color(0xFFEAF6F0);
  static const Color warning = Color(0xFFA86F0A);
  static const Color warningBg = Color(0xFFFCF4E3);
  static const Color error = Color(0xFFC94236);
  static const Color errorBg = Color(0xFFFCECEB);
  static const Color info = Color(0xFF1D4ED8);
  static const Color infoBg = Color(0xFFEEF4FE);
  static const Color lavenderBg = Color(0xFFF5F2FD);
  static const Color lavenderInk = Color(0xFF4B3985);
}

enum ModuleLPillTone { success, warning, error, info, muted, gold }

class ModuleLStatusPill extends StatelessWidget {
  final String label;
  final ModuleLPillTone tone;

  const ModuleLStatusPill({
    super.key,
    required this.label,
    this.tone = ModuleLPillTone.muted,
  });

  @override
  Widget build(BuildContext context) {
    Color bg;
    Color fg;
    switch (tone) {
      case ModuleLPillTone.success:
        bg = ModuleLColors.successBg;
        fg = ModuleLColors.success;
      case ModuleLPillTone.warning:
        bg = ModuleLColors.warningBg;
        fg = ModuleLColors.warning;
      case ModuleLPillTone.error:
        bg = ModuleLColors.errorBg;
        fg = ModuleLColors.error;
      case ModuleLPillTone.info:
        bg = ModuleLColors.infoBg;
        fg = ModuleLColors.info;
      case ModuleLPillTone.gold:
        bg = ModuleLColors.primary;
        fg = ModuleLColors.ink;
      case ModuleLPillTone.muted:
        bg = ModuleLColors.secondaryBg;
        fg = ModuleLColors.textSecondary;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w800,
          color: fg,
          letterSpacing: 0.1,
        ),
      ),
    );
  }
}

class ModuleLCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? color;
  final Color? borderColor;
  final double borderWidth;
  final VoidCallback? onTap;

  const ModuleLCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.color,
    this.borderColor,
    this.borderWidth = 1.0,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final content = Container(
      padding: padding,
      decoration: BoxDecoration(
        color: color ?? ModuleLColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: borderColor ?? ModuleLColors.border,
          width: borderWidth,
        ),
      ),
      child: child,
    );
    if (onTap == null) return content;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: content,
      ),
    );
  }
}

class ModuleLPrimaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final bool isLoading;
  final IconData? icon;

  const ModuleLPrimaryButton({
    super.key,
    required this.label,
    this.onPressed,
    this.isLoading = false,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: 48,
      child: ElevatedButton(
        onPressed: isLoading ? null : onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: ModuleLColors.primary,
          foregroundColor: ModuleLColors.ink,
          disabledBackgroundColor: ModuleLColors.secondaryBg,
          disabledForegroundColor: ModuleLColors.textMuted,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(999),
            side: BorderSide(
              color: onPressed == null || isLoading
                  ? ModuleLColors.border
                  : ModuleLColors.ink,
              width: 1,
            ),
          ),
        ),
        child: isLoading
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(
                  strokeWidth: 2.2,
                  color: ModuleLColors.ink,
                ),
              )
            : Row(
                mainAxisAlignment: MainAxisAlignment.center,
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (icon != null) ...[
                    Icon(icon, size: 17, color: ModuleLColors.ink),
                    const SizedBox(width: 7),
                  ],
                  Flexible(
                    child: Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: GoogleFonts.archivo(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class ModuleLSecondaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final bool isDanger;
  final IconData? icon;

  const ModuleLSecondaryButton({
    super.key,
    required this.label,
    this.onPressed,
    this.isDanger = false,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    final fg = isDanger ? ModuleLColors.error : ModuleLColors.ink;
    final bg = isDanger ? ModuleLColors.errorBg : ModuleLColors.surface;
    final border = isDanger
        ? ModuleLColors.error.withValues(alpha: 0.35)
        : ModuleLColors.borderStrong;
    return SizedBox(
      width: double.infinity,
      height: 46,
      child: OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          backgroundColor: bg,
          foregroundColor: fg,
          side: BorderSide(color: border),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(999),
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[
              Icon(icon, size: 16, color: fg),
              const SizedBox(width: 6),
            ],
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: GoogleFonts.archivo(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: fg,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class ModuleLOfflineBanner extends StatelessWidget {
  final String message;

  const ModuleLOfflineBanner({
    super.key,
    this.message = 'Offline — showing saved data. Checkout & payouts paused.',
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: ModuleLColors.warningBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: ModuleLColors.warning.withValues(alpha: 0.35),
        ),
      ),
      child: Row(
        children: [
          const Icon(
            Icons.wifi_off_rounded,
            size: 16,
            color: ModuleLColors.warning,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(
                fontSize: 11.8,
                fontWeight: FontWeight.w700,
                color: ModuleLColors.warning,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class ModuleLSkeletonList extends StatelessWidget {
  final int count;

  const ModuleLSkeletonList({super.key, this.count = 3});

  @override
  Widget build(BuildContext context) {
    return ListView.separated(
      padding: const EdgeInsets.all(16),
      itemCount: count,
      separatorBuilder: (_, _) => const SizedBox(height: 12),
      itemBuilder: (_, index) => Container(
        height: index == 0 ? 120 : 88,
        decoration: BoxDecoration(
          color: ModuleLColors.secondaryBg,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: ModuleLColors.border),
        ),
      ),
    );
  }
}

class ModuleLErrorState extends StatelessWidget {
  final String title;
  final String message;
  final VoidCallback onRetry;

  const ModuleLErrorState({
    super.key,
    required this.title,
    required this.message,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: ModuleLCard(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircleAvatar(
                radius: 24,
                backgroundColor: ModuleLColors.errorBg,
                child: Icon(
                  Icons.cloud_off_rounded,
                  color: ModuleLColors.error,
                ),
              ),
              const SizedBox(height: 12),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ModuleLColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                message,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12.8,
                  color: ModuleLColors.textSecondary,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 16),
              ModuleLPrimaryButton(
                label: 'Retry',
                icon: Icons.refresh_rounded,
                onPressed: onRetry,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ModuleLEmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  const ModuleLEmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: ModuleLCard(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CircleAvatar(
                radius: 24,
                backgroundColor: ModuleLColors.secondaryBg,
                child: Icon(icon, color: ModuleLColors.textPrimary),
              ),
              const SizedBox(height: 12),
              Text(
                title,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: ModuleLColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 12.8,
                  color: ModuleLColors.textSecondary,
                  height: 1.45,
                ),
              ),
              if (actionLabel != null && onAction != null) ...[
                const SizedBox(height: 16),
                ModuleLPrimaryButton(label: actionLabel!, onPressed: onAction),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

String humanizeFeatureKey(String key) {
  const labels = <String, String>{
    'creator.daily_pitch_limit': 'Daily pitches / proposals',
    'creator.portfolio_max_items': 'Portfolio showcase items',
    'creator.portfolio_max_mb_per_file': 'Portfolio max file size (MB)',
    'creator.collab_active_posts_limit': 'Active creator collab posts',
    'creator.profile_badge': 'Profile tier badge',
    'creator.search_boost_tier': 'Discovery search boost',
    'creator.can_see_profile_viewers': 'See profile viewers',
    'creator.can_apply_featured_briefs': 'Apply to featured briefs',
    'creator.commission_discount_bps': 'Escrow fee discount (bps)',
    'creator.direct_dm_quota_daily': 'Direct messages / day',
    'creator.analytics_tier': 'Creator analytics tier',
    'creator.priority_payout': 'Priority payout queue',
    'brand.active_briefs_limit': 'Active briefs',
    'brand.daily_invite_limit': 'Daily creator invites',
    'brand.shortlists_limit': 'Creator shortlists',
    'brand.can_export_applicants': 'Export applicant data',
    'brand.can_ai_matchmake': 'AI matchmaking access',
    'brand.can_bulk_invite': 'Bulk creator invites',
    'brand.direct_dm_quota_daily': 'Direct messages / day',
    'brand.team_seats_limit': 'Team seats',
    'brand.priority_support': 'Priority brand support',
    'brand.commission_discount_bps': 'Escrow fee discount (bps)',
    'brand.analytics_tier': 'Brand analytics tier',
    'brand.verified_badge_priority': 'Verified priority placement',
    'community.max_joined_hubs': 'Communities (max 2: PAN India + 1 city)',
    'chat.max_attachments_per_message': 'Max chat attachments per message',
  };
  if (labels.containsKey(key)) return labels[key]!;
  return key
      .replaceAll('.', ' · ')
      .replaceAll('_', ' ')
      .split(' ')
      .map(
        (w) => w.isEmpty ? '' : '${w[0].toUpperCase()}${w.substring(1)}',
      )
      .join(' ');
}
