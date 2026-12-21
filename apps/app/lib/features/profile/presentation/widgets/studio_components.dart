import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

/// Scoped Studio design tokens matching the CreatorConnect Profile Studio,
/// Setup & Settings UI redesign.
abstract final class StudioColors {
  static const Color bgPrimary = AppColors.backgroundPrimary; // #FAF6EF
  static const Color bgSecondary = AppColors.backgroundSecondary; // #F2ECE1
  static const Color surface = AppColors.surface; // #FFFFFF
  static const Color primary = AppColors.primary; // #FFD64A
  static const Color primaryPress = AppColors.primaryPressed; // #F0C52F
  static const Color ink = AppColors.textPrimary; // #14110F
  static const Color inkSoft = Color(0xFF26221E);
  static const Color textSecondary = AppColors.textSecondary; // #6F675E
  static const Color textMuted = Color(0xFF9E958A);
  static const Color border = AppColors.border; // #E7E0D5
  static const Color divider = AppColors.divider; // #EFE9DF
  static const Color disabled = AppColors.disabled; // #D8D1C6
  static const Color success = AppColors.success; // #2E9E6B
  static const Color successBg = Color(0xFFE8F5EE);
  static const Color warning = Color(0xFFB97A12);
  static const Color warningBg = Color(0xFFFBF2DE);
  static const Color error = AppColors.error; // #D8483C
  static const Color errorBg = Color(0xFFFBEAE8);
  static const Color tintWarm = Color(0xFFF8F3EA);
  static const Color tintYellow = Color(0xFFFFF8DF);
  static const Color highlightBorder = Color(0xFFE7C854);
  static const Color highlightTop = Color(0xFFFFFDF5);
}

abstract final class StudioRadii {
  static const double darkHero = 24.0;
  static const double card = 20.0;
  static const double stepRow = 16.0;
  static const double kpiTile = 15.0;
  static const double input = 14.0;
  static const double segTrack = 13.0;
  static const double segPill = 10.0;
  static const double sheetTop = 28.0;
  static const double pill = 999.0;
}

/// Top editorial app bar for Studio, Setup, Socials, Verification & Settings.
class StudioAppBar extends StatelessWidget {
  final String titleLeading;
  final String? titleItalic;
  final Widget? trailing;
  final VoidCallback? onBack;
  final bool showBack;

  const StudioAppBar({
    super.key,
    required this.titleLeading,
    this.titleItalic,
    this.trailing,
    this.onBack,
    this.showBack = true,
  });

  @override
  Widget build(BuildContext context) {
    final canPop = showBack && (onBack != null || Navigator.canPop(context));
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
        child: Row(
          children: [
            if (canPop) ...[
              StudioCircleIconButton(
                icon: Icons.arrow_back_rounded,
                tooltip: 'Back',
                size: 36,
                onTap: onBack ?? () => Navigator.of(context).maybePop(),
              ),
              const SizedBox(width: 10),
            ],
            Expanded(
              child: (titleItalic == null || titleItalic!.isEmpty)
                  ? Text(
                      titleLeading,
                      style: AppTypography.headingLarge().copyWith(
                        fontSize: 20,
                        fontWeight: FontWeight.w900,
                        letterSpacing: -0.5,
                        color: StudioColors.ink,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    )
                  : Text.rich(
                      TextSpan(
                        style: AppTypography.headingLarge().copyWith(
                          fontSize: 20,
                          fontWeight: FontWeight.w900,
                          letterSpacing: -0.5,
                          color: StudioColors.ink,
                        ),
                        children: [
                          TextSpan(text: titleLeading),
                          TextSpan(
                            text: ' $titleItalic',
                            style: AppTypography.editorialWord(
                              fontSize: 23,
                              color: StudioColors.ink,
                            ),
                          ),
                        ],
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
            ),
            if (trailing != null) ...[
              const SizedBox(width: 8),
              trailing!,
            ],
          ],
        ),
      ),
    );
  }
}

/// 34-36px circular outline icon button with 48px accessible hit target.
class StudioCircleIconButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;
  final double size;

  const StudioCircleIconButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.size = 36,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      label: tooltip,
      child: Tooltip(
        message: tooltip,
        child: InkResponse(
          onTap: onTap,
          radius: 24,
          child: Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              color: StudioColors.surface,
              shape: BoxShape.circle,
              border: Border.all(color: StudioColors.border, width: 1.5),
            ),
            child: Icon(icon, size: 17, color: StudioColors.ink),
          ),
        ),
      ),
    );
  }
}

/// Dark Obsidian Hero Card (#14110F) with subtle 22% top-right yellow radial glow.
class DarkStudioHeroCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;

  const DarkStudioHeroCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
  });

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(StudioRadii.darkHero),
      child: Container(
        width: double.infinity,
        decoration: const BoxDecoration(color: StudioColors.ink),
        child: Stack(
          children: [
            Positioned(
              top: -36,
              right: -28,
              child: IgnorePointer(
                child: Container(
                  width: 120,
                  height: 120,
                  decoration: const BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(
                      colors: [
                        Color(0x38FFD64A), // 22% #FFD64A
                        Color(0x00FFD64A), // 0% transparent
                      ],
                      stops: [0.0, 0.70],
                    ),
                  ),
                ),
              ),
            ),
            Padding(padding: padding, child: child),
          ],
        ),
      ),
    );
  }
}

/// Standard or highlighted white Studio card (20px radius, 1.5px border).
class StudioCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final bool highlighted;
  final VoidCallback? onTap;
  final EdgeInsetsGeometry? margin;

  const StudioCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(14),
    this.highlighted = false,
    this.onTap,
    this.margin,
  });

  @override
  Widget build(BuildContext context) {
    final container = Container(
      width: double.infinity,
      margin: margin,
      decoration: BoxDecoration(
        color: highlighted ? null : StudioColors.surface,
        gradient: highlighted
            ? const LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [StudioColors.highlightTop, StudioColors.surface],
              )
            : null,
        borderRadius: BorderRadius.circular(StudioRadii.card),
        border: Border.all(
          color: highlighted ? StudioColors.highlightBorder : StudioColors.border,
          width: 1.5,
        ),
      ),
      padding: padding,
      child: child,
    );

    if (onTap == null) return container;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(StudioRadii.card),
        child: container,
      ),
    );
  }
}

/// Uppercase 10px section micro-label.
class StudioSectionLabel extends StatelessWidget {
  final String text;

  const StudioSectionLabel(this.text, {super.key});

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: AppTypography.label(color: StudioColors.textMuted).copyWith(
        fontSize: 10,
        fontWeight: FontWeight.w800,
        letterSpacing: 0.9,
      ),
    );
  }
}

/// Pill tag used inside dark hero cards, status headers, and category rows.
class StudioPillBadge extends StatelessWidget {
  final String label;
  final Color backgroundColor;
  final Color textColor;
  final Color? borderColor;

  const StudioPillBadge({
    super.key,
    required this.label,
    required this.backgroundColor,
    required this.textColor,
    this.borderColor,
  });

  factory StudioPillBadge.yellow(String label) => StudioPillBadge(
    label: label,
    backgroundColor: StudioColors.tintYellow,
    textColor: const Color(0xFF7C5804),
    borderColor: const Color(0xFFF2D874),
  );

  factory StudioPillBadge.mint(String label) => StudioPillBadge(
    label: label,
    backgroundColor: StudioColors.successBg,
    textColor: StudioColors.success,
  );

  factory StudioPillBadge.warning(String label) => StudioPillBadge(
    label: label,
    backgroundColor: StudioColors.warningBg,
    textColor: StudioColors.warning,
  );

  factory StudioPillBadge.gray(String label) => StudioPillBadge(
    label: label,
    backgroundColor: StudioColors.bgSecondary,
    textColor: StudioColors.textSecondary,
  );

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(StudioRadii.pill),
        border: borderColor != null ? Border.all(color: borderColor!) : null,
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 9.5,
          fontWeight: FontWeight.w800,
          color: textColor,
        ),
      ),
    );
  }
}

/// Segmented tabs with #F2ECE1 track and #FFFFFF active pill.
class StudioSegmentedTabs extends StatelessWidget {
  final List<String> labels;
  final int selectedIndex;
  final ValueChanged<int> onChanged;

  const StudioSegmentedTabs({
    super.key,
    required this.labels,
    required this.selectedIndex,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: StudioColors.bgSecondary,
        borderRadius: BorderRadius.circular(StudioRadii.segTrack),
      ),
      child: Row(
        children: List.generate(labels.length, (i) {
          final selected = i == selectedIndex;
          return Expanded(
            child: GestureDetector(
              onTap: () => onChanged(i),
              child: AnimatedContainer(
                duration: reduceMotion
                    ? Duration.zero
                    : const Duration(milliseconds: 180),
                curve: Curves.easeOutCubic,
                padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
                decoration: BoxDecoration(
                  color: selected ? StudioColors.surface : Colors.transparent,
                  borderRadius: BorderRadius.circular(StudioRadii.segPill),
                  boxShadow: selected
                      ? [
                          BoxShadow(
                            color: StudioColors.ink.withValues(alpha: 0.08),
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
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: selected
                        ? StudioColors.ink
                        : StudioColors.textSecondary,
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

/// Compact 3-column KPI tile (15px radius, 1.5px border).
class StudioMetricTile extends StatelessWidget {
  final String value;
  final String label;

  const StudioMetricTile({
    super.key,
    required this.value,
    required this.label,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
      decoration: BoxDecoration(
        color: StudioColors.surface,
        borderRadius: BorderRadius.circular(StudioRadii.kpiTile),
        border: Border.all(color: StudioColors.border, width: 1.5),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w900,
              letterSpacing: -0.3,
              color: StudioColors.ink,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label.toUpperCase(),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 8.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.5,
              color: StudioColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }
}

/// 32x32 monochrome vector icon well for settings, social channels, and steps.
enum StudioIconWellTone { neutral, dark, danger }

class StudioIconWell extends StatelessWidget {
  final IconData icon;
  final StudioIconWellTone tone;
  final double size;

  const StudioIconWell({
    super.key,
    required this.icon,
    this.tone = StudioIconWellTone.neutral,
    this.size = 32,
  });

  @override
  Widget build(BuildContext context) {
    final bg = switch (tone) {
      StudioIconWellTone.dark => StudioColors.ink,
      StudioIconWellTone.danger => StudioColors.errorBg,
      StudioIconWellTone.neutral => StudioColors.bgSecondary,
    };
    final fg = switch (tone) {
      StudioIconWellTone.dark => StudioColors.primary,
      StudioIconWellTone.danger => StudioColors.error,
      StudioIconWellTone.neutral => StudioColors.ink,
    };
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Icon(icon, size: 16, color: fg),
    );
  }
}

/// Primary yellow pill CTA button.
class StudioPrimaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final bool isLoading;
  final double height;

  const StudioPrimaryButton({
    super.key,
    required this.label,
    this.onPressed,
    this.isLoading = false,
    this.height = 48,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: height,
      child: ElevatedButton(
        onPressed: isLoading ? null : onPressed,
        style: ElevatedButton.styleFrom(
          backgroundColor: StudioColors.primary,
          foregroundColor: StudioColors.ink,
          disabledBackgroundColor: StudioColors.disabled,
          disabledForegroundColor: StudioColors.textSecondary,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(StudioRadii.pill),
          ),
        ),
        child: isLoading
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: StudioColors.ink,
                ),
              )
            : Text(
                label,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w900,
                ),
              ),
      ),
    );
  }
}
