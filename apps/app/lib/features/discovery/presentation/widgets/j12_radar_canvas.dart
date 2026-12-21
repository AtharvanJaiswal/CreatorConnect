import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/discovery_entities.dart';

/// J12 Radar Canvas: CustomPainter with enlarged responsive layout,
/// smooth restrained rotating sweep, pulsing rings, and distinct profile markers.
class J12RadarCanvas extends StatefulWidget {
  final List<ProfileCardModel> creators;
  final ProfileCardModel? selectedCreator;
  final ValueChanged<ProfileCardModel> onSelectCreator;

  const J12RadarCanvas({
    super.key,
    required this.creators,
    this.selectedCreator,
    required this.onSelectCreator,
  });

  @override
  State<J12RadarCanvas> createState() => _J12RadarCanvasState();
}

class _J12RadarCanvasState extends State<J12RadarCanvas>
    with TickerProviderStateMixin, WidgetsBindingObserver {
  late final AnimationController _sweepController;
  late final AnimationController _pulseController;
  bool _appResumed = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // Restrained, slow rotating sweep (8 seconds full rotation)
    _sweepController = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 8),
    );

    // Subtle breathing pulse for concentric rings and selected marker (3 seconds)
    _pulseController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 3000),
    );
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncAnimationState();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _appResumed = state == AppLifecycleState.resumed;
    _syncAnimationState();
  }

  void _syncAnimationState() {
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final tickerEnabled = TickerMode.of(context);
    final shouldAnimate = !reduceMotion && tickerEnabled && _appResumed;
    if (shouldAnimate) {
      if (!_sweepController.isAnimating) {
        _sweepController.repeat();
      }
      if (!_pulseController.isAnimating) {
        _pulseController.repeat(reverse: true);
      }
    } else {
      if (_sweepController.isAnimating) {
        _sweepController.stop();
      }
      if (_pulseController.isAnimating) {
        _pulseController.stop();
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _sweepController.dispose();
    _pulseController.dispose();
    super.dispose();
  }

  // Generate deterministic illustrative positions for up to 6 creators
  List<_RadarMarkerPosition> _computePositions(double radius) {
    final count = math.min(widget.creators.length, 6);
    final positions = <_RadarMarkerPosition>[];

    // Predefined pleasing angles (in radians) and normalized radii (0.38 to 0.82)
    final presetConfigs = [
      (angle: -math.pi / 4, rFactor: 0.58),      // Top-right (~2 o'clock)
      (angle: -3 * math.pi / 4, rFactor: 0.65),  // Top-left (~10 o'clock)
      (angle: math.pi / 3, rFactor: 0.78),       // Bottom-right (~4 o'clock)
      (angle: 5 * math.pi / 6, rFactor: 0.52),   // Bottom-left (~8 o'clock)
      (angle: -math.pi / 14, rFactor: 0.82),     // Right (~3 o'clock)
      (angle: -11 * math.pi / 12, rFactor: 0.40),// Left (~9 o'clock)
    ];

    for (int i = 0; i < count; i++) {
      final config = presetConfigs[i % presetConfigs.length];
      final r = radius * config.rFactor;
      final x = r * math.cos(config.angle);
      final y = r * math.sin(config.angle);
      positions.add(_RadarMarkerPosition(
        creator: widget.creators[i],
        offset: Offset(x, y),
        index: i,
      ));
    }
    return positions;
  }

  @override
  Widget build(BuildContext context) {
    final reducedMotion = MediaQuery.disableAnimationsOf(context);

    return LayoutBuilder(
      builder: (context, constraints) {
        // Fill available width cleanly on 320–430dp screens while keeping a square aspect ratio.
        final maxAvailable = constraints.maxWidth.isFinite
            ? constraints.maxWidth
            : 320.0;
        final size = maxAvailable.clamp(240.0, 360.0);
        final radius = (size / 2) - 24;
        final positions = _computePositions(radius);

        return Center(
          child: SizedBox(
            width: size,
            height: size,
            child: Stack(
              alignment: Alignment.center,
              children: [
                // Background radar grid and sweeping animation
                AnimatedBuilder(
                  animation: Listenable.merge([_sweepController, _pulseController]),
                  builder: (context, child) {
                    final sweepVal = reducedMotion ? 0.0 : _sweepController.value;
                    final pulseVal = reducedMotion ? 0.5 : _pulseController.value;

                    return CustomPaint(
                      size: Size(size, size),
                      painter: _RadarBackgroundPainter(
                        sweepAngle: sweepVal * 2 * math.pi,
                        pulseFactor: pulseVal,
                        radius: radius,
                      ),
                    );
                  },
                ),

                // Center "YOU" marker
                Container(
                  width: 38,
                  height: 38,
                  decoration: BoxDecoration(
                    color: AppColors.primary,
                    shape: BoxShape.circle,
                    border: Border.all(color: AppColors.textPrimary, width: 2.2),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primary.withValues(alpha: 0.45),
                        blurRadius: 10,
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  alignment: Alignment.center,
                  child: const Text(
                    'YOU',
                    style: TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w900,
                      color: AppColors.textPrimary,
                      letterSpacing: 0.5,
                    ),
                  ),
                ),

                // Creator Marker Badges (up to 6 visible markers on canvas)
                for (final pos in positions) ...[
                  Positioned(
                    left: (size / 2) + pos.offset.dx - 24,
                    top: (size / 2) + pos.offset.dy - 24,
                    child: SizedBox(
                      width: 48,
                      height: 48,
                      child: Material(
                        color: Colors.transparent,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(24),
                          onTap: () => widget.onSelectCreator(pos.creator),
                          child: Center(
                            child: _RadarMarkerWidget(
                              creator: pos.creator,
                              isSelected: widget.selectedCreator?.id == pos.creator.id,
                              index: pos.index,
                              pulseAnimation: _pulseController,
                              reducedMotion: reducedMotion,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}

class _RadarMarkerPosition {
  final ProfileCardModel creator;
  final Offset offset;
  final int index;

  _RadarMarkerPosition({
    required this.creator,
    required this.offset,
    required this.index,
  });
}

class _RadarMarkerWidget extends StatelessWidget {
  final ProfileCardModel creator;
  final bool isSelected;
  final int index;
  final Animation<double> pulseAnimation;
  final bool reducedMotion;

  const _RadarMarkerWidget({
    required this.creator,
    required this.isSelected,
    required this.index,
    required this.pulseAnimation,
    required this.reducedMotion,
  });

  static const _markerColors = [
    Color(0xFFFFD1DC), // Pink
    Color(0xFFD4E6F1), // Sky
    Color(0xFFD5F5E3), // Mint
    Color(0xFFE8DAEF), // Lavender
    Color(0xFFFCF3CF), // Yellow
    Color(0xFFEDBB99), // Peach
  ];

  @override
  Widget build(BuildContext context) {
    final bgColor = _markerColors[index % _markerColors.length];
    final initials = creator.name.isNotEmpty
        ? creator.name.trim().split(' ').map((w) => w.isNotEmpty ? w[0] : '').take(2).join('').toUpperCase()
        : 'CR';
    final hasPhoto = creator.avatarUrl.isNotEmpty;

    return AnimatedBuilder(
      animation: pulseAnimation,
      builder: (context, child) {
        final haloScale = isSelected && !reducedMotion ? (1.0 + (pulseAnimation.value * 0.18)) : 1.0;
        final haloAlpha = isSelected && !reducedMotion ? (0.28 - (pulseAnimation.value * 0.12)) : 0.0;

        return Stack(
          alignment: Alignment.center,
          children: [
            // Selected pulsing halo
            if (isSelected)
              Transform.scale(
                scale: haloScale,
                child: Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: AppColors.primary.withValues(alpha: haloAlpha),
                  ),
                ),
              ),

            // Main avatar badge
            AnimatedContainer(
              duration: const Duration(milliseconds: 240),
              curve: Curves.easeOutCubic,
              width: isSelected ? 40 : 34,
              height: isSelected ? 40 : 34,
              decoration: BoxDecoration(
                color: bgColor,
                shape: BoxShape.circle,
                border: Border.all(
                  color: isSelected ? AppColors.textPrimary : AppColors.textPrimary.withValues(alpha: 0.8),
                  width: isSelected ? 2.5 : 1.6,
                ),
                boxShadow: [
                  BoxShadow(
                    color: isSelected
                        ? AppColors.primary.withValues(alpha: 0.45)
                        : Colors.black.withValues(alpha: 0.08),
                    blurRadius: isSelected ? 8 : 4,
                    offset: const Offset(0, 2),
                  ),
                ],
              ),
              child: ClipOval(
                child: hasPhoto
                    ? SafeImage(
                        url: creator.avatarUrl,
                        fit: BoxFit.cover,
                        errorWidget: _buildInitials(initials),
                      )
                    : _buildInitials(initials),
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _buildInitials(String initials) {
    return Center(
      child: Text(
        initials,
        style: TextStyle(
          fontSize: isSelected ? 11.5 : 10,
          fontWeight: FontWeight.w900,
          color: AppColors.textPrimary,
        ),
      ),
    );
  }
}

class _RadarBackgroundPainter extends CustomPainter {
  final double sweepAngle;
  final double pulseFactor;
  final double radius;

  _RadarBackgroundPainter({
    required this.sweepAngle,
    required this.pulseFactor,
    required this.radius,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);

    final linePaint = Paint()
      ..color = AppColors.border.withValues(alpha: 0.85)
      ..strokeWidth = 1.2
      ..style = PaintingStyle.stroke;

    final softPulsePaint = Paint()
      ..color = AppColors.primary.withValues(alpha: 0.15 + (pulseFactor * 0.12))
      ..strokeWidth = 1.0 + (pulseFactor * 0.6)
      ..style = PaintingStyle.stroke;

    final dashPaint = Paint()
      ..color = AppColors.primary.withValues(alpha: 0.75)
      ..strokeWidth = 1.3
      ..style = PaintingStyle.stroke;

    // Outer boundary ring
    canvas.drawCircle(center, radius, linePaint);

    // Soft pulsing breathing ring
    canvas.drawCircle(center, radius * (0.85 + (pulseFactor * 0.04)), softPulsePaint);

    // Middle Ring
    canvas.drawCircle(center, radius * 0.66, linePaint);

    // Inner Dotted Ring
    _drawDashedCircle(canvas, center, radius * 0.36, dashPaint);

    // Subtle Crosshairs
    final crossHairPaint = Paint()
      ..color = AppColors.border.withValues(alpha: 0.65)
      ..strokeWidth = 1.0;
    canvas.drawLine(Offset(center.dx, center.dy - radius), Offset(center.dx, center.dy + radius), crossHairPaint);
    canvas.drawLine(Offset(center.dx - radius, center.dy), Offset(center.dx + radius, center.dy), crossHairPaint);

    // Rotating Sweep Radar Line & Sector Gradient
    final sweepPaint = Paint()
      ..shader = SweepGradient(
        center: Alignment.center,
        startAngle: sweepAngle - (math.pi / 3),
        endAngle: sweepAngle,
        colors: [
          AppColors.primary.withValues(alpha: 0.0),
          AppColors.primary.withValues(alpha: 0.22),
        ],
      ).createShader(Rect.fromCircle(center: center, radius: radius))
      ..style = PaintingStyle.fill;

    canvas.drawCircle(center, radius, sweepPaint);

    // Leading line of sweep with subtle glow
    final sweepLinePaint = Paint()
      ..color = AppColors.primary.withValues(alpha: 0.75)
      ..strokeWidth = 1.8;
    final endPoint = Offset(
      center.dx + radius * math.cos(sweepAngle),
      center.dy + radius * math.sin(sweepAngle),
    );
    canvas.drawLine(center, endPoint, sweepLinePaint);

    // Truthful Ring Labels: Concentric illustrative zones, strictly NOT fake km distances
    _drawText(canvas, 'City Core', Offset(center.dx + radius * 0.38, center.dy - 7));
    _drawText(canvas, 'Metro Area', Offset(center.dx + radius * 0.68, center.dy - 7));
  }

  void _drawDashedCircle(Canvas canvas, Offset center, double r, Paint paint) {
    const int dashCount = 36;
    const double dashAngle = (2 * math.pi) / dashCount;
    for (int i = 0; i < dashCount; i += 2) {
      final startAngle = i * dashAngle;
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: r),
        startAngle,
        dashAngle,
        false,
        paint,
      );
    }
  }

  void _drawText(Canvas canvas, String text, Offset position) {
    final textPainter = TextPainter(
      text: TextSpan(
        text: text,
        style: const TextStyle(
          color: AppColors.textMuted,
          fontSize: 8.5,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.2,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    textPainter.paint(canvas, position);
  }

  @override
  bool shouldRepaint(covariant _RadarBackgroundPainter oldDelegate) {
    return oldDelegate.sweepAngle != sweepAngle ||
        oldDelegate.pulseFactor != pulseFactor ||
        oldDelegate.radius != radius;
  }
}
