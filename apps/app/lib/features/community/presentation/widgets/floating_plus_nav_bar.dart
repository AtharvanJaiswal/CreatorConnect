import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

/// Shared 5-slot bottom navigation bar matching the Module J redesigned spec:
/// Home | Discover | + (Community entry point) | Alerts | Profile.
/// Tapping the center '+' control animates a short lift + scale press and opens
/// the Community feed (J01), while keeping post creation strictly inside J01.
class FloatingPlusBottomNavBar extends StatefulWidget {
  final int currentIndex;
  final int unreadAlertsCount;
  final ValueChanged<int> onSelectTab;
  final VoidCallback onTapPlus;

  const FloatingPlusBottomNavBar({
    super.key,
    required this.currentIndex,
    required this.onSelectTab,
    required this.onTapPlus,
    this.unreadAlertsCount = 0,
  });

  @override
  State<FloatingPlusBottomNavBar> createState() =>
      _FloatingPlusBottomNavBarState();
}

class _FloatingPlusBottomNavBarState extends State<FloatingPlusBottomNavBar>
    with SingleTickerProviderStateMixin {
  late final AnimationController _fabController;
  late final Animation<double> _scale;
  late final Animation<double> _lift;

  @override
  void initState() {
    super.initState();
    _fabController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 200),
    );
    final curved = CurvedAnimation(
      parent: _fabController,
      curve: Curves.easeOutCubic,
      reverseCurve: Curves.easeInCubic,
    );
    _scale = TweenSequence<double>([
      TweenSequenceItem(tween: Tween(begin: 1.0, end: 0.92), weight: 40),
      TweenSequenceItem(tween: Tween(begin: 0.92, end: 1.08), weight: 60),
    ]).animate(curved);
    _lift = Tween<double>(begin: 0.0, end: -4.0).animate(curved);
  }

  @override
  void dispose() {
    _fabController.dispose();
    super.dispose();
  }

  Future<void> _handlePlusTap() async {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    if (!reduceMotion) {
      await _fabController.forward();
      if (mounted) {
        await _fabController.reverse();
      }
    }
    if (mounted) {
      widget.onTapPlus();
    }
  }

  @override
  Widget build(BuildContext context) {
    final isCommunitySelected = widget.currentIndex == 2;
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface.withValues(alpha: 0.96),
        border: const Border(top: BorderSide(color: AppColors.border, width: 1)),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.06),
            blurRadius: 14,
            offset: const Offset(0, -3),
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
              final plusDiameter = compact ? 48.0 : 50.0;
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
                          onTap: () => widget.onSelectTab(0),
                        ),
                      ),
                      Expanded(
                        child: _NavDestinationItem(
                          icon: Icons.search_rounded,
                          activeIcon: Icons.explore_rounded,
                          label: 'Discover',
                          isSelected: widget.currentIndex == 1,
                          compact: compact,
                          onTap: () => widget.onSelectTab(1),
                        ),
                      ),
                      SizedBox(width: slotWidth),
                      Expanded(
                        child: _NavDestinationItem(
                          icon: Icons.notifications_none_rounded,
                          activeIcon: Icons.notifications_rounded,
                          label: 'Alerts',
                          isSelected: widget.currentIndex == 3,
                          compact: compact,
                          badgeCount: widget.unreadAlertsCount,
                          onTap: () => widget.onSelectTab(3),
                        ),
                      ),
                      Expanded(
                        child: _NavDestinationItem(
                          icon: Icons.person_outline_rounded,
                          activeIcon: Icons.person_rounded,
                          label: 'Profile',
                          isSelected: widget.currentIndex == 4,
                          compact: compact,
                          onTap: () => widget.onSelectTab(4),
                        ),
                      ),
                    ],
                  ),

                  // Center Circular '+' Control -> Community Entry Point (J01)
                  Positioned(
                    top: -11,
                    left: (constraints.maxWidth - plusDiameter) / 2.0,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        AnimatedBuilder(
                          animation: _fabController,
                          builder: (context, child) {
                            final selectedLift =
                                isCommunitySelected ? -2.0 : 0.0;
                            return Transform.translate(
                              offset: Offset(0, selectedLift + _lift.value),
                              child: Transform.scale(
                                scale: _scale.value,
                                child: child,
                              ),
                            );
                          },
                          child: Semantics(
                            button: true,
                            selected: isCommunitySelected,
                            label: 'Community',
                            hint: 'Opens City Community Hub feed',
                            child: Tooltip(
                              message: 'Community',
                              child: Material(
                                color: Colors.transparent,
                                shape: const CircleBorder(),
                                child: InkWell(
                                  onTap: _handlePlusTap,
                                  customBorder: const CircleBorder(),
                                  child: AnimatedContainer(
                                    duration:
                                        MediaQuery.disableAnimationsOf(context)
                                        ? Duration.zero
                                        : const Duration(milliseconds: 180),
                                    width: plusDiameter,
                                    height: plusDiameter,
                                    decoration: BoxDecoration(
                                      color: isCommunitySelected
                                          ? AppColors.primary
                                          : AppColors.surface,
                                      shape: BoxShape.circle,
                                      border: Border.all(
                                        color: isCommunitySelected
                                            ? AppColors.textPrimary
                                            : AppColors.primary,
                                        width: isCommunitySelected ? 2.2 : 2.0,
                                      ),
                                      boxShadow: [
                                        BoxShadow(
                                          color: AppColors.primary.withValues(
                                            alpha: isCommunitySelected
                                                ? 0.55
                                                : 0.38,
                                          ),
                                          blurRadius: isCommunitySelected
                                              ? 14
                                              : 10,
                                          offset: const Offset(0, 4),
                                        ),
                                        BoxShadow(
                                          color: AppColors.textPrimary
                                              .withValues(alpha: 0.14),
                                          blurRadius: 6,
                                          offset: const Offset(0, 2),
                                        ),
                                      ],
                                    ),
                                    child: Icon(
                                      Icons.add_rounded,
                                      size: compact ? 25 : 27,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 5),
                        AnimatedContainer(
                          duration: MediaQuery.disableAnimationsOf(context)
                              ? Duration.zero
                              : const Duration(milliseconds: 180),
                          width: isCommunitySelected ? 14 : 0,
                          height: 3.5,
                          decoration: BoxDecoration(
                            color: AppColors.textPrimary,
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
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
  final int badgeCount;
  final VoidCallback onTap;

  const _NavDestinationItem({
    required this.icon,
    required this.activeIcon,
    required this.label,
    required this.isSelected,
    required this.compact,
    required this.onTap,
    this.badgeCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    final clampedScale = MediaQuery.textScalerOf(context).scale(1.0).clamp(1.0, 1.25);

    return Semantics(
      button: true,
      selected: isSelected,
      label: badgeCount > 0 ? '$label, $badgeCount unread' : label,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: EdgeInsets.symmetric(
            horizontal: compact ? 2 : 4,
            vertical: 6,
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Stack(
                clipBehavior: Clip.none,
                children: [
                  AnimatedScale(
                    scale: isSelected ? 1.08 : 1.0,
                    duration: MediaQuery.disableAnimationsOf(context)
                        ? Duration.zero
                        : const Duration(milliseconds: 180),
                    curve: Curves.easeOutCubic,
                    child: Icon(
                      isSelected ? activeIcon : icon,
                      size: compact ? 22 : 24,
                      color: isSelected
                          ? AppColors.textPrimary
                          : AppColors.textMuted,
                    ),
                  ),
                  if (badgeCount > 0)
                    Positioned(
                      top: -3,
                      right: -6,
                      child: Container(
                        constraints: const BoxConstraints(minWidth: 16),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 1.5,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.error,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: Colors.white, width: 1.2),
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
              const SizedBox(height: 3),
              MediaQuery(
                data: MediaQuery.of(context).copyWith(
                  textScaler: TextScaler.linear(clampedScale),
                ),
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: compact ? 9.5 : 10.5,
                    fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
                    color: isSelected
                        ? AppColors.textPrimary
                        : AppColors.textMuted,
                  ),
                ),
              ),
              const SizedBox(height: 2),
              AnimatedContainer(
                duration: MediaQuery.disableAnimationsOf(context)
                    ? Duration.zero
                    : const Duration(milliseconds: 180),
                width: isSelected ? 14 : 0,
                height: 3,
                decoration: BoxDecoration(
                  color: AppColors.textPrimary,
                  borderRadius: BorderRadius.circular(999),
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
