import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/module_g_entities.dart';
import '../theme/module_g_theme.dart';

/// Shared circular 44x44 accessible touch target around a 34x34 white bordered circle.
class ModuleGIconButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onPressed;
  final int badgeCount;

  const ModuleGIconButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.badgeCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: InkResponse(
        onTap: onPressed,
        radius: 22,
        child: SizedBox(
          width: 44,
          height: 44,
          child: Center(
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(
                    color: ModuleGColors.surface,
                    shape: BoxShape.circle,
                    border: Border.all(color: ModuleGColors.border, width: 1.5),
                  ),
                  child: Icon(icon, size: 17, color: ModuleGColors.ink),
                ),
                if (badgeCount > 0)
                  Positioned(
                    top: -3,
                    right: -4,
                    child: Container(
                      constraints: const BoxConstraints(minWidth: 16),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 4,
                        vertical: 1.5,
                      ),
                      decoration: BoxDecoration(
                        color: ModuleGColors.error,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: ModuleGColors.surface,
                          width: 1.4,
                        ),
                      ),
                      child: Text(
                        badgeCount > 99 ? '99+' : '$badgeCount',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 8.5,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Editorial Module G app bar with Archivo + italic Instrument Serif accent.
class ModuleGAppBar extends StatelessWidget {
  final String leadingText;
  final String? italicAccent;
  final String? subtitle;
  final bool showBack;
  final IconData backIcon;
  final VoidCallback? onBack;
  final List<Widget> actions;

  const ModuleGAppBar({
    super.key,
    required this.leadingText,
    this.italicAccent,
    this.subtitle,
    this.showBack = true,
    this.backIcon = Icons.chevron_left_rounded,
    this.onBack,
    this.actions = const [],
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
      child: Row(
        children: [
          if (showBack) ...[
            ModuleGIconButton(
              icon: backIcon,
              tooltip: 'Back',
              onPressed: onBack ?? () => Navigator.maybePop(context),
            ),
            const SizedBox(width: 8),
          ],
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text.rich(
                  TextSpan(
                    style: ModuleGTypography.appTitle(),
                    children: [
                      TextSpan(text: leadingText),
                      if (italicAccent != null && italicAccent!.isNotEmpty) ...[
                        const TextSpan(text: ' '),
                        TextSpan(
                          text: italicAccent,
                          style: ModuleGTypography.editorialAccent(),
                        ),
                      ],
                    ],
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                if (subtitle != null && subtitle!.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    subtitle!,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: ModuleGTypography.metadata(),
                  ),
                ],
              ],
            ),
          ),
          if (actions.isNotEmpty) ...[
            const SizedBox(width: 8),
            ...actions,
          ],
        ],
      ),
    );
  }
}

/// Standard Module G Card (white surface, radius 20, 1.5 border) or Highlight variant.
class ModuleGCard extends StatelessWidget {
  final Widget child;
  final bool highlight;
  final bool danger;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry margin;
  final VoidCallback? onTap;

  const ModuleGCard({
    super.key,
    required this.child,
    this.highlight = false,
    this.danger = false,
    this.padding = const EdgeInsets.all(14),
    this.margin = const EdgeInsets.only(bottom: 10),
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final decoration = BoxDecoration(
      color: danger ? const Color(0xFFFFF9F8) : (highlight ? null : ModuleGColors.surface),
      gradient: highlight
          ? const LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [ModuleGColors.highlightTop, ModuleGColors.surface],
            )
          : null,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(
        color: danger
            ? ModuleGColors.dangerBorder
            : (highlight ? ModuleGColors.highlightBorder : ModuleGColors.border),
        width: 1.5,
      ),
    );

    final content = Container(padding: padding, child: child);

    return Container(
      margin: margin,
      decoration: decoration,
      clipBehavior: Clip.antiAlias,
      child: onTap == null
          ? content
          : Material(
              color: Colors.transparent,
              child: InkWell(
                onTap: onTap,
                borderRadius: BorderRadius.circular(20),
                child: content,
              ),
            ),
    );
  }
}

/// Dark hero card (#14110F, radius 22, top-right yellow radial glow).
class ModuleGDarkHeroCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry margin;

  const ModuleGDarkHeroCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.margin = const EdgeInsets.only(bottom: 12),
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: margin,
      decoration: BoxDecoration(
        color: ModuleGColors.ink,
        borderRadius: BorderRadius.circular(22),
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          Positioned(
            top: -36,
            right: -28,
            child: IgnorePointer(
              child: Container(
                width: 136,
                height: 136,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      ModuleGColors.primary.withValues(alpha: 0.22),
                      ModuleGColors.primary.withValues(alpha: 0.0),
                    ],
                    stops: const [0.0, 0.7],
                  ),
                ),
              ),
            ),
          ),
          Padding(padding: padding, child: child),
        ],
      ),
    );
  }
}

/// Segmented control matching HTML (`#F2ECE1` track, 13 radius, white selected pill).
class ModuleGSegmentedTabs extends StatelessWidget {
  final List<String> labels;
  final int selectedIndex;
  final ValueChanged<int> onChanged;
  final EdgeInsetsGeometry margin;

  const ModuleGSegmentedTabs({
    super.key,
    required this.labels,
    required this.selectedIndex,
    required this.onChanged,
    this.margin = const EdgeInsets.symmetric(horizontal: 16),
  });

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    return Container(
      margin: margin,
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: ModuleGColors.bgSecondary,
        borderRadius: BorderRadius.circular(13),
      ),
      child: Row(
        children: List.generate(labels.length, (i) {
          final isSelected = i == selectedIndex;
          return Expanded(
            child: GestureDetector(
              onTap: () => onChanged(i),
              behavior: HitTestBehavior.opaque,
              child: AnimatedContainer(
                duration: reduceMotion
                    ? Duration.zero
                    : const Duration(milliseconds: 180),
                curve: Curves.easeOutCubic,
                padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                decoration: BoxDecoration(
                  color: isSelected ? ModuleGColors.surface : Colors.transparent,
                  borderRadius: BorderRadius.circular(10),
                  boxShadow: isSelected
                      ? [
                          BoxShadow(
                            color: ModuleGColors.ink.withValues(alpha: 0.08),
                            blurRadius: 4,
                            offset: const Offset(0, 1),
                          ),
                        ]
                      : null,
                ),
                alignment: Alignment.center,
                child: Text(
                  labels[i],
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w800,
                    color: isSelected
                        ? ModuleGColors.ink
                        : ModuleGColors.textSecondary,
                  ),
                ),
              ),
            ),
          );
        }),
      ),
    );
  }
}

enum ModuleGTagTone { yellow, dark, mint, gray, warn, red }

class ModuleGTag extends StatelessWidget {
  final String label;
  final ModuleGTagTone tone;

  const ModuleGTag({
    super.key,
    required this.label,
    this.tone = ModuleGTagTone.gray,
  });

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color fg, Color? border) = switch (tone) {
      ModuleGTagTone.yellow => (
          ModuleGColors.tintYellow,
          ModuleGColors.yellowText,
          ModuleGColors.yellowChipBorder,
        ),
      ModuleGTagTone.dark => (
          ModuleGColors.ink,
          ModuleGColors.bgPrimary,
          null,
        ),
      ModuleGTagTone.mint => (
          ModuleGColors.successBg,
          ModuleGColors.success,
          null,
        ),
      ModuleGTagTone.gray => (
          ModuleGColors.bgSecondary,
          ModuleGColors.textSecondary,
          null,
        ),
      ModuleGTagTone.warn => (
          ModuleGColors.warningBg,
          ModuleGColors.warning,
          null,
        ),
      ModuleGTagTone.red => (
          ModuleGColors.errorBg,
          ModuleGColors.error,
          null,
        ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: border != null ? Border.all(color: border) : null,
      ),
      child: Text(
        label,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w800,
          color: fg,
        ),
      ),
    );
  }
}

class ModuleGVerifiedBadge extends StatelessWidget {
  final double size;

  const ModuleGVerifiedBadge({super.key, this.size = 15});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: const BoxDecoration(
        color: ModuleGColors.success,
        shape: BoxShape.circle,
      ),
      alignment: Alignment.center,
      child: Icon(
        Icons.check_rounded,
        size: size * 0.68,
        color: Colors.white,
      ),
    );
  }
}

/// Compact one-tap copyable Assignment Reference Code chip (#ASG-YYYY-XXXXX).
class CopyableReferenceChip extends StatelessWidget {
  final String referenceCode;
  final bool onDark;

  const CopyableReferenceChip({
    super.key,
    required this.referenceCode,
    this.onDark = false,
  });

  Future<void> _copy(BuildContext context) async {
    await Clipboard.setData(ClipboardData(text: referenceCode));
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Copied #$referenceCode'),
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 2),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bg = onDark
        ? Colors.white.withValues(alpha: 0.12)
        : ModuleGColors.bgSecondary;
    final fg = onDark ? ModuleGColors.bgPrimary : ModuleGColors.ink;
    final border = onDark
        ? Colors.white.withValues(alpha: 0.22)
        : ModuleGColors.border;

    return InkWell(
      onTap: () => _copy(context),
      borderRadius: BorderRadius.circular(8),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: border),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              '#$referenceCode',
              style: ModuleGTypography.mono(
                fontSize: 10.5,
                fontWeight: FontWeight.w700,
                color: fg,
              ),
            ),
            const SizedBox(width: 4),
            Icon(Icons.copy_rounded, size: 11, color: fg),
          ],
        ),
      ),
    );
  }
}

class ModuleGChip extends StatelessWidget {
  final String label;
  final bool selected;
  final bool yellowSelected;
  final VoidCallback onTap;
  final IconData? trailingIcon;

  const ModuleGChip({
    super.key,
    required this.label,
    this.selected = false,
    this.yellowSelected = false,
    required this.onTap,
    this.trailingIcon,
  });

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final Color bg;
    final Color border;
    final Color fg;

    if (yellowSelected) {
      bg = ModuleGColors.tintYellow;
      border = ModuleGColors.ink;
      fg = ModuleGColors.ink;
    } else if (selected) {
      bg = ModuleGColors.ink;
      border = ModuleGColors.ink;
      fg = ModuleGColors.bgPrimary;
    } else {
      bg = ModuleGColors.surface;
      border = ModuleGColors.border;
      fg = ModuleGColors.textSecondary;
    }

    return GestureDetector(
      onTap: onTap,
      child: AnimatedContainer(
        duration:
            reduceMotion ? Duration.zero : const Duration(milliseconds: 160),
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: border, width: 1.5),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: (selected || yellowSelected)
                    ? FontWeight.w800
                    : FontWeight.w700,
                color: fg,
              ),
            ),
            if (trailingIcon != null) ...[
              const SizedBox(width: 4),
              Icon(trailingIcon, size: 14, color: fg),
            ],
          ],
        ),
      ),
    );
  }
}

class ModuleGProgressTrack extends StatelessWidget {
  final int totalSegments;
  final int activeIndex;
  final bool isDarkHero;

  const ModuleGProgressTrack({
    super.key,
    required this.totalSegments,
    required this.activeIndex,
    this.isDarkHero = true,
  });

  @override
  Widget build(BuildContext context) {
    final inactiveColor = isDarkHero
        ? Colors.white.withValues(alpha: 0.16)
        : ModuleGColors.border;

    return Row(
      children: List.generate(totalSegments, (i) {
        final Color segColor;
        if (i < activeIndex) {
          segColor = ModuleGColors.success;
        } else if (i == activeIndex) {
          segColor = ModuleGColors.primary;
        } else {
          segColor = inactiveColor;
        }

        return Expanded(
          child: Container(
            height: 4.5,
            margin: EdgeInsets.only(right: i == totalSegments - 1 ? 0 : 4),
            decoration: BoxDecoration(
              color: segColor,
              borderRadius: BorderRadius.circular(999),
            ),
          ),
        );
      }),
    );
  }
}

class ModuleGCheckRow extends StatelessWidget {
  final String title;
  final bool checked;
  final VoidCallback onTap;

  const ModuleGCheckRow({
    super.key,
    required this.title,
    required this.checked,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(13),
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 160),
        margin: const EdgeInsets.only(bottom: 8),
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
        decoration: BoxDecoration(
          color: checked ? ModuleGColors.checkedRowBg : ModuleGColors.surface,
          borderRadius: BorderRadius.circular(13),
          border: Border.all(
            color: checked
                ? ModuleGColors.checkedRowBorder
                : ModuleGColors.border,
            width: 1.5,
          ),
        ),
        child: Row(
          children: [
            Container(
              width: 20,
              height: 20,
              decoration: BoxDecoration(
                color: checked ? ModuleGColors.success : Colors.transparent,
                borderRadius: BorderRadius.circular(6),
                border: Border.all(
                  color: checked ? ModuleGColors.success : ModuleGColors.border,
                  width: 1.5,
                ),
              ),
              alignment: Alignment.center,
              child: checked
                  ? const Icon(
                      Icons.check_rounded,
                      size: 13,
                      color: Colors.white,
                    )
                  : null,
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                title,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w800,
                  color: ModuleGColors.ink,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Pill button factory matching HTML `.btn-primary`, `.btn-dark`, `.btn-outline`, `.btn-danger`.
enum ModuleGButtonStyle { primary, dark, outline, danger }

class ModuleGPillButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final ModuleGButtonStyle style;
  final bool fullWidth;
  final bool compact;
  final bool isLoading;

  const ModuleGPillButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.style = ModuleGButtonStyle.primary,
    this.fullWidth = false,
    this.compact = false,
    this.isLoading = false,
  });

  @override
  Widget build(BuildContext context) {
    final (Color bg, Color fg, BorderSide? side) = switch (style) {
      ModuleGButtonStyle.primary => (
          ModuleGColors.primary,
          ModuleGColors.ink,
          null,
        ),
      ModuleGButtonStyle.dark => (
          ModuleGColors.ink,
          ModuleGColors.bgPrimary,
          null,
        ),
      ModuleGButtonStyle.outline => (
          ModuleGColors.surface,
          ModuleGColors.ink,
          const BorderSide(color: ModuleGColors.border, width: 1.5),
        ),
      ModuleGButtonStyle.danger => (
          ModuleGColors.errorBg,
          ModuleGColors.error,
          const BorderSide(color: ModuleGColors.dangerBorder, width: 1.5),
        ),
    };

    final button = ElevatedButton(
      onPressed: isLoading ? null : onPressed,
      style: ElevatedButton.styleFrom(
        backgroundColor: bg,
        foregroundColor: fg,
        disabledBackgroundColor: ModuleGColors.disabled,
        disabledForegroundColor: ModuleGColors.textSecondary,
        elevation: 0,
        minimumSize: Size(0, compact ? 36 : 44),
        padding: EdgeInsets.symmetric(
          horizontal: compact ? 14 : 18,
          vertical: compact ? 6 : 10,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(999),
          side: side ?? BorderSide.none,
        ),
      ),
      child: isLoading
          ? SizedBox(
              width: 16,
              height: 16,
              child: CircularProgressIndicator(strokeWidth: 2, color: fg),
            )
          : Text(
              label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: compact ? 12 : 14,
                fontWeight: FontWeight.w800,
              ),
            ),
    );

    return fullWidth
        ? SizedBox(width: double.infinity, child: button)
        : button;
  }
}

/// Shared AssignmentCard used identically in G01 Discovery Work, Creator Home, G02 Search, and G06 Preview.
class AssignmentCard extends StatelessWidget {
  final AssignmentEntity assignment;
  final VoidCallback? onTapCard;
  final VoidCallback? onTapBrand;
  final VoidCallback? onTapApply;
  final String? overrideBrandName;
  final String? overrideBrandAvatarUrl;
  final bool? overrideBrandVerified;
  final bool showApplyButton;
  final String? ctaLabel;
  final bool ctaDisabled;

  const AssignmentCard({
    super.key,
    required this.assignment,
    this.onTapCard,
    this.onTapBrand,
    this.onTapApply,
    this.overrideBrandName,
    this.overrideBrandAvatarUrl,
    this.overrideBrandVerified,
    this.showApplyButton = true,
    this.ctaLabel,
    this.ctaDisabled = false,
  });

  @override
  Widget build(BuildContext context) {
    final brandName = (overrideBrandName ??
            assignment.brand?.companyName ??
            '')
        .trim();
    final displayBrandName =
        brandName.isNotEmpty ? brandName : 'Verified Brand Partner';
    final brandLogo =
        (overrideBrandAvatarUrl ?? assignment.brand?.avatarUrl ?? '').trim();
    final isVerified =
        overrideBrandVerified ?? assignment.brand?.isVerified ?? false;
    final badge = ModuleGDates.deadlineBadge(assignment.deadline);
    final hasApplied = assignment.hasApplied == true;

    final metaParts = <String>[
      if (assignment.brand?.industry != null &&
          assignment.brand!.industry!.trim().isNotEmpty)
        assignment.brand!.industry!.trim(),
      assignment.locationLabel,
    ];

    final effectiveCtaLabel = ctaLabel ??
        (hasApplied
            ? 'Applied ✓'
            : (badge.isExpired ||
                    assignment.status != ModuleGAssignmentStatus.published
                ? 'Closed'
                : 'Apply'));

    final isCtaDisabled = ctaDisabled ||
        (!hasApplied &&
            (badge.isExpired ||
                assignment.status != ModuleGAssignmentStatus.published));

    return ModuleGCard(
      highlight: assignment.status == ModuleGAssignmentStatus.published &&
          !badge.isExpired,
      padding: const EdgeInsets.all(13),
      onTap: onTapCard,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Top Row: Brand identity (tappable separately) + Deadline pill
          Row(
            children: [
              Expanded(
                child: GestureDetector(
                  onTap: onTapBrand,
                  behavior: HitTestBehavior.opaque,
                  child: Row(
                    children: [
                      CreatorAvatarImage(
                        imageUrl: brandLogo,
                        name: displayBrandName,
                        size: 38,
                        borderRadius: 999,
                        backgroundColor: ModuleGColors.ink,
                        foregroundColor: ModuleGColors.primary,
                        singleInitial: true,
                      ),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    displayBrandName,
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 13.5,
                                      fontWeight: FontWeight.w900,
                                      color: ModuleGColors.ink,
                                    ),
                                  ),
                                ),
                                if (isVerified) ...[
                                  const SizedBox(width: 4),
                                  const ModuleGVerifiedBadge(size: 14),
                                ],
                              ],
                            ),
                            if (metaParts.isNotEmpty)
                              Text(
                                metaParts.join(' · '),
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: ModuleGTypography.metadata().copyWith(
                                  fontSize: 11.5,
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 8),
              ModuleGTag(
                label: badge.label,
                tone: badge.isUrgent ? ModuleGTagTone.red : ModuleGTagTone.gray,
              ),
            ],
          ),
          const SizedBox(height: 10),

          // Title & Deliverables summary
          Text(
            assignment.title,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: ModuleGTypography.cardTitle(),
          ),
          const SizedBox(height: 4),
          Text(
            assignment.deliverablesSummary,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: ModuleGTypography.body().copyWith(fontSize: 12.5),
          ),
          const SizedBox(height: 8),

          // Type + Category + Mode + Reference ID Tags
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              const ModuleGTag(label: 'Paid Brief', tone: ModuleGTagTone.yellow),
              if (assignment.categoryName != null &&
                  assignment.categoryName!.isNotEmpty)
                ModuleGTag(
                  label: assignment.categoryName!,
                  tone: ModuleGTagTone.gray,
                ),
              ModuleGTag(
                label: assignment.isRemote ? 'Remote' : 'On-Site',
                tone: ModuleGTagTone.gray,
              ),
              if (assignment.id.isNotEmpty && assignment.id != 'preview-draft')
                CopyableReferenceChip(referenceCode: assignment.referenceCode),
            ],
          ),
          const SizedBox(height: 10),
          const Divider(height: 1, color: ModuleGColors.divider),
          const SizedBox(height: 10),

          // Footer: Budget + Optional real applicant count + Apply CTA
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      assignment.budgetFormatted,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                        color: ModuleGColors.ink,
                      ),
                    ),
                    if (assignment.applicantsCount != null)
                      Text(
                        '${assignment.applicantsCount} applied',
                        style: ModuleGTypography.metadata().copyWith(
                          fontSize: 11.5,
                        ),
                      ),
                  ],
                ),
              ),
              if (showApplyButton) ...[
                const SizedBox(width: 8),
                ModuleGPillButton(
                  label: effectiveCtaLabel,
                  compact: true,
                  style: hasApplied
                      ? ModuleGButtonStyle.outline
                      : ModuleGButtonStyle.primary,
                  onPressed: isCtaDisabled ? null : (onTapApply ?? onTapCard),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

/// Polished "Building" state bottom sheet for Creator Collaboration posting (Section 22).
/// Never invokes POST /api/v1/assignments, never fakes submissions or countdowns.
class BuildingFeatureSheet extends StatelessWidget {
  final String title;
  final String? description;
  final String? secondaryButtonLabel;

  const BuildingFeatureSheet({
    super.key,
    this.title = 'Creator Collab',
    this.description,
    this.secondaryButtonLabel,
  });

  static Future<void> show(
    BuildContext context, {
    String title = 'Creator Collab',
    String? description,
    String? secondaryButtonLabel,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => BuildingFeatureSheet(
        title: title,
        description: description,
        secondaryButtonLabel: secondaryButtonLabel,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Container(
        decoration: const BoxDecoration(
          color: ModuleGColors.bgPrimary,
          borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
        ),
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 22),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: ModuleGColors.border,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            const SizedBox(height: 16),
            StaggeredEntrance(
              index: 0,
              duration: const Duration(milliseconds: 220),
              slideOffset: const Offset(0, 0.05),
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: ModuleGColors.surface,
                  borderRadius: BorderRadius.circular(22),
                  border: Border.all(color: ModuleGColors.border, width: 1.5),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 54,
                      height: 54,
                      decoration: BoxDecoration(
                        color: ModuleGColors.tintYellow,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(
                          color: ModuleGColors.yellowChipBorder,
                          width: 1.5,
                        ),
                      ),
                      child: const Icon(
                        Icons.construction_rounded,
                        size: 28,
                        color: ModuleGColors.ink,
                      ),
                    ),
                    const SizedBox(height: 12),
                    const ModuleGTag(
                      label: 'Building',
                      tone: ModuleGTagTone.yellow,
                    ),
                    const SizedBox(height: 10),
                    Text(
                      title,
                      style: ModuleGTypography.appTitle(),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      description ??
                          "Creator collaboration posting is being built. You'll be able to post collaboration ideas here when it is ready.",
                      textAlign: TextAlign.center,
                      style: ModuleGTypography.body(),
                    ),
                    const SizedBox(height: 18),
                    ModuleGPillButton(
                      label: 'Got It',
                      fullWidth: true,
                      onPressed: () => Navigator.pop(context),
                    ),
                    if (secondaryButtonLabel != null) ...[
                      const SizedBox(height: 8),
                      ModuleGPillButton(
                        label: secondaryButtonLabel!,
                        fullWidth: true,
                        style: ModuleGButtonStyle.outline,
                        onPressed: () => Navigator.pop(context),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class ModuleGLoadingSkeleton extends StatelessWidget {
  final int count;

  const ModuleGLoadingSkeleton({super.key, this.count = 3});

  @override
  Widget build(BuildContext context) {
    return ListView.separated(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      itemCount: count,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (_, __) => Container(
        height: 148,
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: ModuleGColors.surface,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: ModuleGColors.border, width: 1.5),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 36,
                  height: 36,
                  decoration: BoxDecoration(
                    color: ModuleGColors.bgSecondary,
                    borderRadius: BorderRadius.circular(11),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 120,
                        height: 12,
                        decoration: BoxDecoration(
                          color: ModuleGColors.bgSecondary,
                          borderRadius: BorderRadius.circular(6),
                        ),
                      ),
                      const SizedBox(height: 6),
                      Container(
                        width: 80,
                        height: 10,
                        decoration: BoxDecoration(
                          color: ModuleGColors.divider,
                          borderRadius: BorderRadius.circular(5),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            Container(
              width: double.infinity,
              height: 14,
              decoration: BoxDecoration(
                color: ModuleGColors.bgSecondary,
                borderRadius: BorderRadius.circular(6),
              ),
            ),
            const SizedBox(height: 8),
            Container(
              width: 180,
              height: 12,
              decoration: BoxDecoration(
                color: ModuleGColors.divider,
                borderRadius: BorderRadius.circular(6),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class ModuleGEmptyState extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  const ModuleGEmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return ModuleGCard(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 50,
            height: 50,
            decoration: BoxDecoration(
              color: ModuleGColors.tintWarm,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: ModuleGColors.border),
            ),
            child: Icon(icon, size: 24, color: ModuleGColors.textMuted),
          ),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: ModuleGTypography.cardTitle(),
          ),
          const SizedBox(height: 5),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: ModuleGTypography.body().copyWith(fontSize: 13),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 14),
            ModuleGPillButton(
              label: actionLabel!,
              compact: true,
              style: ModuleGButtonStyle.outline,
              onPressed: onAction,
            ),
          ],
        ],
      ),
    );
  }
}

class ModuleGErrorState extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const ModuleGErrorState({
    super.key,
    required this.message,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    return ModuleGEmptyState(
      icon: Icons.cloud_off_rounded,
      title: "Couldn't load data",
      subtitle: message,
      actionLabel: 'Retry',
      onAction: onRetry,
    );
  }
}
