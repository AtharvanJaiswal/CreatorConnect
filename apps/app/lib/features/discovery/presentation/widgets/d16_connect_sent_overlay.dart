import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

/// D16: Centered confirmation modal overlay after sending a connection request.
///
/// Only renders an Undo action when [onUndo] is provided (because the backend
/// connection-request contract currently has no cancel endpoint).
class D16ConnectSentOverlay extends StatefulWidget {
  final String handle;
  final String? targetName;
  final VoidCallback? onUndo;
  final VoidCallback onDismissed;

  const D16ConnectSentOverlay({
    super.key,
    required this.handle,
    this.targetName,
    this.onUndo,
    required this.onDismissed,
  });

  static void show(
    BuildContext context, {
    required String handle,
    String? targetName,
    VoidCallback? onUndo,
  }) {
    final overlayState = Overlay.of(context, rootOverlay: true);
    late OverlayEntry overlayEntry;
    var dismissed = false;

    void dismiss() {
      if (dismissed) return;
      dismissed = true;
      overlayEntry.remove();
    }

    overlayEntry = OverlayEntry(
      builder: (ctx) => Stack(
        children: [
          Positioned.fill(
            child: GestureDetector(
              onTap: dismiss,
              behavior: HitTestBehavior.opaque,
              child: Container(
                color: Colors.black.withValues(alpha: 0.45),
              ),
            ),
          ),
          SafeArea(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 340),
                  child: Material(
                    color: Colors.transparent,
                    child: D16ConnectSentOverlay(
                      handle: handle,
                      targetName: targetName,
                      onUndo: onUndo == null
                          ? null
                          : () {
                              dismiss();
                              onUndo();
                            },
                      onDismissed: dismiss,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );

    overlayState.insert(overlayEntry);
  }

  @override
  State<D16ConnectSentOverlay> createState() => _D16ConnectSentOverlayState();
}

class _D16ConnectSentOverlayState extends State<D16ConnectSentOverlay>
    with TickerProviderStateMixin {
  late AnimationController _animController;
  late AnimationController _entranceController;
  late Animation<double> _scaleBadgeAnimation;
  late Animation<Offset> _slideCardAnimation;
  late Animation<double> _fadeCardAnimation;

  @override
  void initState() {
    super.initState();
    _entranceController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 280),
    );

    _slideCardAnimation = Tween<Offset>(
      begin: const Offset(0.0, 0.08),
      end: Offset.zero,
    ).animate(
      CurvedAnimation(parent: _entranceController, curve: Curves.easeOutCubic),
    );

    _fadeCardAnimation = Tween<double>(begin: 0.0, end: 1.0).animate(
      CurvedAnimation(parent: _entranceController, curve: Curves.easeOut),
    );

    _scaleBadgeAnimation = Tween<double>(begin: 0.75, end: 1.0).animate(
      CurvedAnimation(
        parent: _entranceController,
        curve: const Interval(0.1, 1.0, curve: Curves.easeOutBack),
      ),
    );

    _entranceController.forward();

    _animController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2400),
    )..forward();

    _animController.addStatusListener((status) {
      if (status == AnimationStatus.completed) {
        widget.onDismissed();
      }
    });
  }

  @override
  void dispose() {
    _entranceController.dispose();
    _animController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final disableAnimations = MediaQuery.disableAnimationsOf(context);
    final recipient = (widget.targetName?.trim().isNotEmpty ?? false)
        ? '${widget.targetName!.trim()} (${widget.handle})'
        : widget.handle;

    final card = Container(
      padding: const EdgeInsets.fromLTRB(22, 24, 22, 18),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: AppColors.border, width: 1.25),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.16),
            blurRadius: 24,
            offset: const Offset(0, 10),
          ),
        ],
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          ScaleTransition(
            scale: disableAnimations
                ? const AlwaysStoppedAnimation(1.0)
                : _scaleBadgeAnimation,
            child: Container(
              width: 50,
              height: 50,
              decoration: BoxDecoration(
                color: AppColors.primary,
                shape: BoxShape.circle,
                border: Border.all(color: AppColors.textPrimary, width: 2),
              ),
              child: const Icon(
                Icons.check_rounded,
                size: 24,
                color: AppColors.textPrimary,
              ),
            ),
          ),
          const SizedBox(height: 14),
          Text(
            'Connection Request Sent',
            textAlign: TextAlign.center,
            style: AppTypography.headingMedium().copyWith(
              fontSize: 17,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            "We've notified $recipient of your collaboration interest.",
            textAlign: TextAlign.center,
            style: AppTypography.bodyMedium().copyWith(
              fontSize: 13,
              color: AppColors.textSecondary,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 16),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: SizedBox(
              width: 180,
              child: AnimatedBuilder(
                animation: _animController,
                builder: (context, child) {
                  return LinearProgressIndicator(
                    value: 1.0 - _animController.value,
                    backgroundColor: AppColors.divider,
                    valueColor:
                        const AlwaysStoppedAnimation<Color>(AppColors.primary),
                    minHeight: 3.5,
                  );
                },
              ),
            ),
          ),
          const SizedBox(height: 10),
          if (widget.onUndo != null)
            TextButton(
              onPressed: widget.onUndo,
              style: TextButton.styleFrom(
                foregroundColor: AppColors.textPrimary,
                minimumSize: const Size(48, 40),
              ),
              child: const Text(
                'Undo request',
                style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
              ),
            )
          else
            TextButton(
              onPressed: widget.onDismissed,
              style: TextButton.styleFrom(
                foregroundColor: AppColors.textSecondary,
                minimumSize: const Size(48, 40),
              ),
              child: const Text(
                'Done',
                style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
              ),
            ),
        ],
      ),
    );

    if (disableAnimations) return card;

    return SlideTransition(
      position: _slideCardAnimation,
      child: FadeTransition(
        opacity: _fadeCardAnimation,
        child: card,
      ),
    );
  }
}
