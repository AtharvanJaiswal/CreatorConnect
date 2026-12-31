import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../../../../core/theme/app_colors.dart';

/// Shared 5-slot bottom navigation bar:
/// - Creator / Pro / Podcaster: Home | Discover | Community | Collab | Profile
/// - Brand: Home | Discover | Matchmaking (elevated circular mustard button) | Community | Profile
class FloatingPlusBottomNavBar extends StatefulWidget {
  final int currentIndex;
  final int unreadAlertsCount;
  final ValueChanged<int> onSelectTab;
  final VoidCallback onTapPlus;
  final bool isBrandMode;

  const FloatingPlusBottomNavBar({
    super.key,
    required this.currentIndex,
    required this.onSelectTab,
    required this.onTapPlus,
    this.unreadAlertsCount = 0,
    this.isBrandMode = false,
  });

  @override
  State<FloatingPlusBottomNavBar> createState() =>
      _FloatingPlusBottomNavBarState();
}

class _FloatingPlusBottomNavBarState extends State<FloatingPlusBottomNavBar>
    with TickerProviderStateMixin {
  static const Cubic _silkCurve = Cubic(0.22, 1.0, 0.36, 1.0);

  late final AnimationController _pressController;
  late final AnimationController _fxController;
  late final Animation<double> _pressScale;
  late final Animation<double> _fxLift;
  late final Animation<double> _haloProgress;
  late final Animation<double> _sheenProgress;
  late final Animation<double> _iconBounce;

  bool _isPressed = false;

  @override
  void initState() {
    super.initState();
    _pressController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 120),
      reverseDuration: const Duration(milliseconds: 300),
    );
    _pressScale = Tween<double>(begin: 1.0, end: 0.90).animate(
      CurvedAnimation(
        parent: _pressController,
        curve: Curves.easeOutCubic,
        reverseCurve: Curves.easeOutBack,
      ),
    );

    _fxController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 680),
    );

    _fxLift = TweenSequence<double>([
      TweenSequenceItem(
        tween: Tween<double>(
          begin: 0.0,
          end: -5.5,
        ).chain(CurveTween(curve: Curves.easeOutCubic)),
        weight: 34,
      ),
      TweenSequenceItem(
        tween: Tween<double>(
          begin: -5.5,
          end: 0.0,
        ).chain(CurveTween(curve: Curves.easeOutBack)),
        weight: 66,
      ),
    ]).animate(_fxController);

    _haloProgress = CurvedAnimation(
      parent: _fxController,
      curve: const Interval(0.0, 0.85, curve: _silkCurve),
    );

    _sheenProgress = CurvedAnimation(
      parent: _fxController,
      curve: const Interval(0.08, 0.92, curve: _silkCurve),
    );

    _iconBounce = TweenSequence<double>([
      TweenSequenceItem(
        tween: Tween<double>(
          begin: 1.0,
          end: 1.14,
        ).chain(CurveTween(curve: Curves.easeOutCubic)),
        weight: 35,
      ),
      TweenSequenceItem(
        tween: Tween<double>(
          begin: 1.14,
          end: 1.0,
        ).chain(CurveTween(curve: Curves.easeOutBack)),
        weight: 65,
      ),
    ]).animate(_fxController);
  }

  @override
  void didUpdateWidget(covariant FloatingPlusBottomNavBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.currentIndex == 2 &&
        oldWidget.currentIndex != 2 &&
        !MediaQuery.disableAnimationsOf(context)) {
      _fxController.forward(from: 0.0);
    }
  }

  @override
  void dispose() {
    _pressController.dispose();
    _fxController.dispose();
    super.dispose();
  }

  void _handleTapDown(TapDownDetails _) {
    if (_isPressed) return;
    _isPressed = true;
    if (!MediaQuery.disableAnimationsOf(context)) {
      _pressController.forward();
    }
  }

  void _handleTapCancel() {
    if (!_isPressed) return;
    _isPressed = false;
    if (!MediaQuery.disableAnimationsOf(context)) {
      _pressController.reverse();
    }
  }

  void _handleCommunityTap() {
    _isPressed = false;
    HapticFeedback.selectionClick();
    if (!MediaQuery.disableAnimationsOf(context)) {
      _pressController.reverse();
      _fxController.forward(from: 0.0);
    }
    widget.onTapPlus();
  }

  void _handleSelectTab(int index) {
    if (widget.currentIndex != index) {
      HapticFeedback.selectionClick();
    }
    widget.onSelectTab(index);
  }

  @override
  Widget build(BuildContext context) {
    final isCommunitySelected = widget.currentIndex == 2;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final smoothDuration = reduceMotion
        ? Duration.zero
        : const Duration(milliseconds: 280);

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface.withValues(alpha: 0.97),
        border: const Border(top: BorderSide(color: AppColors.border, width: 1)),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.06),
            blurRadius: 16,
            offset: const Offset(0, -4),
          ),
        ],
      ),
      child: SafeArea(
        top: false,
        child: SizedBox(
          height: 64,
          child: LayoutBuilder(
            builder: (context, constraints) {
              final compact = constraints.maxWidth < 350;
              final badgeDiameter = compact ? 48.0 : 52.0;
              final slotWidth = constraints.maxWidth / 5.0;

              return Stack(
                clipBehavior: Clip.none,
                alignment: Alignment.topCenter,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Expanded(
                        child: _NavDestinationItem(
                          icon: Icons.home_outlined,
                          activeIcon: Icons.home_rounded,
                          label: 'Home',
                          isSelected: widget.currentIndex == 0,
                          compact: compact,
                          onTap: () => _handleSelectTab(0),
                        ),
                      ),
                      Expanded(
                        child: _NavDestinationItem(
                          icon: Icons.search_rounded,
                          activeIcon: Icons.explore_rounded,
                          label: 'Discover',
                          isSelected: widget.currentIndex == 1,
                          compact: compact,
                          onTap: () => _handleSelectTab(1),
                        ),
                      ),
                      SizedBox(width: slotWidth),
                      Expanded(
                        child: _NavDestinationItem(
                          icon: widget.isBrandMode
                              ? Icons.groups_outlined
                              : Icons.handshake_outlined,
                          activeIcon: widget.isBrandMode
                              ? Icons.groups_rounded
                              : Icons.handshake_rounded,
                          label: widget.isBrandMode ? 'Community' : 'Collab',
                          isSelected: widget.currentIndex == 3,
                          compact: compact,
                          onTap: () => _handleSelectTab(3),
                        ),
                      ),
                      Expanded(
                        child: _NavDestinationItem(
                          icon: Icons.person_outline_rounded,
                          activeIcon: Icons.person_rounded,
                          label: 'Profile',
                          isSelected: widget.currentIndex == 4,
                          compact: compact,
                          onTap: () => _handleSelectTab(4),
                        ),
                      ),
                    ],
                  ),

                  // Center Animated Circular Community Control (J01)
                  Positioned(
                    top: -12,
                    left: (constraints.maxWidth - badgeDiameter) / 2.0,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        AnimatedBuilder(
                          animation: Listenable.merge([
                            _pressController,
                            _fxController,
                          ]),
                          builder: (context, _) {
                            final selectedLift =
                                isCommunitySelected ? -2.5 : 0.0;
                            final haloT = _haloProgress.value;
                            final sheenT = _sheenProgress.value;
                            final showHalo =
                                !reduceMotion &&
                                _fxController.isAnimating &&
                                haloT > 0.0 &&
                                haloT < 1.0;

                            return Transform.translate(
                              offset: Offset(0, selectedLift + _fxLift.value),
                              child: Transform.scale(
                                scale: _pressScale.value,
                                child: Stack(
                                  alignment: Alignment.center,
                                  clipBehavior: Clip.none,
                                  children: [
                                    if (showHalo)
                                      IgnorePointer(
                                        child: Transform.scale(
                                          scale: 1.0 + (haloT * 0.44),
                                          child: Container(
                                            width: badgeDiameter,
                                            height: badgeDiameter,
                                            decoration: BoxDecoration(
                                              shape: BoxShape.circle,
                                              border: Border.all(
                                                color: AppColors.primary
                                                    .withValues(
                                                  alpha: (1.0 - haloT) * 0.55,
                                                ),
                                                width: 2.2 * (1.0 - haloT * 0.5),
                                              ),
                                              boxShadow: [
                                                BoxShadow(
                                                  color: AppColors.primary
                                                      .withValues(
                                                    alpha:
                                                        (1.0 - haloT) * 0.24,
                                                  ),
                                                  blurRadius: 12,
                                                ),
                                              ],
                                            ),
                                          ),
                                        ),
                                      ),
                                    Semantics(
                                      button: true,
                                      selected: isCommunitySelected,
                                      label: widget.isBrandMode
                                          ? 'Matchmaking'
                                          : 'Community',
                                      hint: widget.isBrandMode
                                          ? 'Opens AI Brand Matchmaking finder'
                                          : 'Opens City Community Hub feed',
                                      child: Tooltip(
                                        message: widget.isBrandMode
                                            ? 'Matchmaking'
                                            : 'Community',
                                        child: Material(
                                          color: Colors.transparent,
                                          shape: const CircleBorder(),
                                          child: InkWell(
                                            onTapDown: _handleTapDown,
                                            onTapCancel: _handleTapCancel,
                                            onTap: _handleCommunityTap,
                                            customBorder: const CircleBorder(),
                                            splashColor: AppColors.primary
                                                .withValues(alpha: 0.24),
                                            highlightColor: AppColors.primary
                                                .withValues(alpha: 0.12),
                                            child: AnimatedContainer(
                                              duration: smoothDuration,
                                              curve: _silkCurve,
                                              width: badgeDiameter,
                                              height: badgeDiameter,
                                              decoration: BoxDecoration(
                                                gradient: LinearGradient(
                                                  begin: Alignment.topLeft,
                                                  end: Alignment.bottomRight,
                                                  colors: (widget.isBrandMode ||
                                                          isCommunitySelected)
                                                      ? const [
                                                          AppColors.primary,
                                                          AppColors
                                                              .primaryPressed,
                                                        ]
                                                      : const [
                                                          AppColors.surface,
                                                          AppColors.tintSun,
                                                        ],
                                                ),
                                                shape: BoxShape.circle,
                                                border: Border.all(
                                                  color: isCommunitySelected
                                                      ? AppColors.textPrimary
                                                      : AppColors.primary,
                                                  width: isCommunitySelected
                                                      ? 2.2
                                                      : 2.0,
                                                ),
                                                boxShadow: [
                                                  BoxShadow(
                                                    color: AppColors.primary
                                                        .withValues(
                                                      alpha: isCommunitySelected
                                                          ? 0.56
                                                          : 0.34,
                                                    ),
                                                    blurRadius:
                                                        isCommunitySelected
                                                            ? 16
                                                            : 11,
                                                    offset: const Offset(0, 4),
                                                  ),
                                                  BoxShadow(
                                                    color: AppColors.textPrimary
                                                        .withValues(
                                                      alpha: isCommunitySelected
                                                          ? 0.18
                                                          : 0.10,
                                                    ),
                                                    blurRadius: 7,
                                                    offset: const Offset(0, 2),
                                                  ),
                                                ],
                                              ),
                                              child: ClipOval(
                                                child: Stack(
                                                  fit: StackFit.expand,
                                                  alignment: Alignment.center,
                                                  children: [
                                                    if (!reduceMotion &&
                                                        _fxController
                                                            .isAnimating &&
                                                        sheenT > 0.0 &&
                                                        sheenT < 1.0)
                                                      Positioned.fill(
                                                        child:
                                                            FractionalTranslation(
                                                          translation: Offset(
                                                            (sheenT * 2.4) -
                                                                1.2,
                                                            0,
                                                          ),
                                                          child: Transform.rotate(
                                                            angle: -0.45,
                                                            child: Container(
                                                              width:
                                                                  badgeDiameter *
                                                                      0.48,
                                                              decoration:
                                                                  BoxDecoration(
                                                                gradient:
                                                                    LinearGradient(
                                                                  colors: [
                                                                    Colors.white
                                                                        .withValues(
                                                                      alpha: 0,
                                                                    ),
                                                                    Colors.white
                                                                        .withValues(
                                                                      alpha:
                                                                          0.44,
                                                                    ),
                                                                    Colors.white
                                                                        .withValues(
                                                                      alpha: 0,
                                                                    ),
                                                                  ],
                                                                ),
                                                              ),
                                                            ),
                                                          ),
                                                        ),
                                                      ),
                                                    Center(
                                                      child: Transform.scale(
                                                        scale: _iconBounce.value,
                                                        child: AnimatedSwitcher(
                                                          duration: reduceMotion
                                                              ? Duration.zero
                                                              : const Duration(
                                                                  milliseconds:
                                                                      240,
                                                                ),
                                                          switchInCurve:
                                                              _silkCurve,
                                                          switchOutCurve: Curves
                                                              .easeInCubic,
                                                          transitionBuilder: (
                                                            child,
                                                            animation,
                                                          ) {
                                                            return FadeTransition(
                                                              opacity:
                                                                  animation,
                                                              child:
                                                                  ScaleTransition(
                                                                scale: Tween<
                                                                  double
                                                                >(
                                                                  begin: 0.84,
                                                                  end: 1.0,
                                                                ).animate(
                                                                  animation,
                                                                ),
                                                                child: child,
                                                              ),
                                                            );
                                                          },
                                                          child: Icon(
                                                            widget.isBrandMode
                                                                ? Icons
                                                                    .auto_awesome_rounded
                                                                : (isCommunitySelected
                                                                    ? Icons
                                                                        .groups_rounded
                                                                    : Icons
                                                                        .groups_outlined),
                                                            key: ValueKey<String>(
                                                              '${widget.isBrandMode}_$isCommunitySelected',
                                                            ),
                                                            size: compact
                                                                ? 24
                                                                : 26,
                                                            color: isCommunitySelected
                                                                ? AppColors
                                                                    .textPrimary
                                                                : AppColors
                                                                    .textDarkSecondary,
                                                          ),
                                                        ),
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                        if (widget.isBrandMode) ...[
                          const SizedBox(height: 2),
                          Text(
                            'Matchmaking',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: compact ? 9 : 10,
                              fontWeight: isCommunitySelected
                                  ? FontWeight.w900
                                  : FontWeight.w700,
                              color: isCommunitySelected
                                  ? AppColors.textPrimary
                                  : AppColors.textSecondary,
                            ),
                          ),
                        ] else ...[
                          const SizedBox(height: 5),
                          AnimatedOpacity(
                            opacity: isCommunitySelected ? 1.0 : 0.0,
                            duration: smoothDuration,
                            curve: _silkCurve,
                            child: AnimatedContainer(
                              duration: smoothDuration,
                              curve: _silkCurve,
                              width: isCommunitySelected ? 16 : 0,
                              height: 3.5,
                              decoration: BoxDecoration(
                                color: AppColors.textPrimary,
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class _NavDestinationItem extends StatelessWidget {
  final IconData icon;
  final IconData activeIcon;
  final String label;
  final bool isSelected;
  final bool compact;
  final VoidCallback onTap;

  const _NavDestinationItem({
    required this.icon,
    required this.activeIcon,
    required this.label,
    required this.isSelected,
    required this.compact,
    required this.onTap,
  });

  static const Cubic _silkCurve = Cubic(0.22, 1.0, 0.36, 1.0);

  @override
  Widget build(BuildContext context) {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final animDuration = reduceMotion
        ? Duration.zero
        : const Duration(milliseconds: 240);
    final clampedScale = MediaQuery.textScalerOf(context).scale(1.0).clamp(1.0, 1.25);

    return Semantics(
      button: true,
      selected: isSelected,
      label: label,
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        splashColor: AppColors.primary.withValues(alpha: 0.16),
        highlightColor: AppColors.primary.withValues(alpha: 0.08),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: compact ? 2 : 4,
            vertical: 6,
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              AnimatedSlide(
                offset: isSelected ? const Offset(0, -0.05) : Offset.zero,
                duration: animDuration,
                curve: _silkCurve,
                child: AnimatedScale(
                  scale: isSelected ? 1.09 : 1.0,
                  duration: animDuration,
                  curve: _silkCurve,
                  child: AnimatedSwitcher(
                    duration: animDuration,
                    switchInCurve: _silkCurve,
                    switchOutCurve: Curves.easeInCubic,
                    transitionBuilder: (child, animation) => FadeTransition(
                      opacity: animation,
                      child: ScaleTransition(
                        scale: Tween<double>(
                          begin: 0.88,
                          end: 1.0,
                        ).animate(animation),
                        child: child,
                      ),
                    ),
                    child: Icon(
                      isSelected ? activeIcon : icon,
                      key: ValueKey<bool>(isSelected),
                      size: compact ? 22 : 24,
                      color: isSelected
                          ? AppColors.textPrimary
                          : AppColors.textMuted,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 3),
              MediaQuery(
                data: MediaQuery.of(context).copyWith(
                  textScaler: TextScaler.linear(clampedScale),
                ),
                child: AnimatedDefaultTextStyle(
                  duration: animDuration,
                  curve: _silkCurve,
                  style: TextStyle(
                    fontSize: compact ? 9.5 : 10.5,
                    fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
                    color: isSelected
                        ? AppColors.textPrimary
                        : AppColors.textMuted,
                  ),
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ),
              const SizedBox(height: 2),
              AnimatedOpacity(
                opacity: isSelected ? 1.0 : 0.0,
                duration: animDuration,
                curve: _silkCurve,
                child: AnimatedContainer(
                  duration: animDuration,
                  curve: _silkCurve,
                  width: isSelected ? 16 : 0,
                  height: 3,
                  decoration: BoxDecoration(
                    color: AppColors.textPrimary,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

enum FloatingPlusAction {
  createPost,
  createOpportunity,
  createEvent,
}

/// Compact composer action sheet opened by tapping the Floating Plus button.
class FloatingPlusActionSheet extends StatelessWidget {
  final String hubLabel;
  final bool canCreate;
  final String? lockedMessage;

  const FloatingPlusActionSheet({
    super.key,
    required this.hubLabel,
    this.canCreate = true,
    this.lockedMessage,
  });

  static Future<FloatingPlusAction?> show(
    BuildContext context, {
    required String hubLabel,
    bool canCreate = true,
    String? lockedMessage,
  }) {
    return showModalBottomSheet<FloatingPlusAction>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => FloatingPlusActionSheet(
        hubLabel: hubLabel,
        canCreate: canCreate,
        lockedMessage: lockedMessage,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Container(
        decoration: const BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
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
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Share with Community',
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w900,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Posting in $hubLabel',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Close menu',
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              if (!canCreate && lockedMessage != null) ...[
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF9E6),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.primary),
                  ),
                  child: Text(
                    lockedMessage!,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: Color(0xFF7A5900),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 14),
              _ActionOptionTile(
                icon: Icons.edit_note_rounded,
                iconBg: const Color(0xFFFFF9E6),
                title: 'Create Post',
                subtitle: 'Start a discussion, question, or hub update',
                enabled: canCreate,
                onTap: () =>
                    Navigator.pop(context, FloatingPlusAction.createPost),
              ),
              const SizedBox(height: 10),
              _ActionOptionTile(
                icon: Icons.work_outline_rounded,
                iconBg: const Color(0xFFE6F4EC),
                title: 'Create Opportunity',
                subtitle: 'Post a paid gig or link an assignment brief',
                enabled: canCreate,
                onTap: () =>
                    Navigator.pop(context, FloatingPlusAction.createOpportunity),
              ),
              const SizedBox(height: 10),
              _ActionOptionTile(
                icon: Icons.celebration_outlined,
                iconBg: const Color(0xFFEAF4FF),
                title: 'Create Event',
                subtitle: 'Host a city meetup, photo walk, or workshop',
                enabled: canCreate,
                onTap: () =>
                    Navigator.pop(context, FloatingPlusAction.createEvent),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _ActionOptionTile extends StatelessWidget {
  final IconData icon;
  final Color iconBg;
  final String title;
  final String subtitle;
  final bool enabled;
  final VoidCallback onTap;

  const _ActionOptionTile({
    required this.icon,
    required this.iconBg,
    required this.title,
    required this.subtitle,
    required this.enabled,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Opacity(
      opacity: enabled ? 1.0 : 0.55,
      child: Material(
        color: AppColors.backgroundPrimary,
        borderRadius: BorderRadius.circular(18),
        child: InkWell(
          onTap: enabled ? onTap : null,
          borderRadius: BorderRadius.circular(18),
          child: Container(
            constraints: const BoxConstraints(minHeight: 62),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: AppColors.border, width: 1.2),
            ),
            child: Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(
                    color: iconBg,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Icon(icon, color: AppColors.textPrimary, size: 22),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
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
      ),
    );
  }
}
