import 'dart:math' as math;
import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/discovery_entities.dart';

/// J12 Radar Canvas: CustomPainter with animated pulsing rings and creator markers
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
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 6),
    )..repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  // Generate deterministic illustrative positions for up to 6 creators
  List<_RadarMarkerPosition> _computePositions(double radius) {
    final count = math.min(widget.creators.length, 6);
    final positions = <_RadarMarkerPosition>[];

    // Predefined pleasing angles (in radians) and normalized radii (0.35 to 0.85)
    final presetConfigs = [
      (angle: -math.pi / 4, rFactor: 0.55),     // Top-right (~2 o'clock)
      (angle: -3 * math.pi / 4, rFactor: 0.65), // Top-left (~10 o'clock)
      (angle: math.pi / 3, rFactor: 0.80),      // Bottom-right (~4 o'clock)
      (angle: 5 * math.pi / 6, rFactor: 0.50),  // Bottom-left (~8 o'clock)
      (angle: -math.pi / 12, rFactor: 0.85),    // Right (~3 o'clock)
      (angle: -11 * math.pi / 12, rFactor: 0.38),// Left (~9 o'clock)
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
    return LayoutBuilder(
      builder: (context, constraints) {
        final size = math.min(constraints.maxWidth, 260.0);
        final radius = size / 2 - 16;
        final positions = _computePositions(radius);

        return SizedBox(
          width: size,
          height: size,
          child: Stack(
            alignment: Alignment.center,
            children: [
              // Background radar grid and sweeping animation
              AnimatedBuilder(
                animation: _controller,
                builder: (context, child) {
                  return CustomPaint(
                    size: Size(size, size),
                    painter: _RadarBackgroundPainter(
                      sweepAngle: _controller.value * 2 * math.pi,
                      radius: radius,
                    ),
                  );
                },
              ),

              // Center "YOU" marker
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  shape: BoxShape.circle,
                  border: Border.all(color: AppColors.textPrimary, width: 2),
                  boxShadow: [
                    BoxShadow(
                      color: AppColors.primary.withValues(alpha: 0.5),
                      blurRadius: 8,
                      offset: const Offset(0, 2),
                    ),
                  ],
                ),
                alignment: Alignment.center,
                child: const Text(
                  'YOU',
                  style: TextStyle(
                    fontSize: 9,
                    fontWeight: FontWeight.w900,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),

              // Creator Marker Badges
              for (final pos in positions) ...[
                Positioned(
                  left: (size / 2) + pos.offset.dx - 18,
                  top: (size / 2) + pos.offset.dy - 18,
                  child: GestureDetector(
                    onTap: () => widget.onSelectCreator(pos.creator),
                    child: _RadarMarkerWidget(
                      creator: pos.creator,
                      isSelected: widget.selectedCreator?.id == pos.creator.id,
                      index: pos.index,
                    ),
                  ),
                ),
              ],
            ],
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

  const _RadarMarkerWidget({
    required this.creator,
    required this.isSelected,
    required this.index,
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

    return AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      width: isSelected ? 38 : 34,
      height: isSelected ? 38 : 34,
      decoration: BoxDecoration(
        color: bgColor,
        shape: BoxShape.circle,
        border: Border.all(
          color: isSelected ? AppColors.textPrimary : AppColors.textPrimary.withValues(alpha: 0.7),
          width: isSelected ? 2.5 : 1.5,
        ),
        boxShadow: [
          if (isSelected)
            BoxShadow(
              color: AppColors.textPrimary.withValues(alpha: 0.25),
              blurRadius: 6,
              spreadRadius: 1,
            ),
        ],
      ),
      alignment: Alignment.center,
      child: Text(
        initials,
        style: TextStyle(
          fontSize: isSelected ? 11 : 9.5,
          fontWeight: FontWeight.w900,
          color: AppColors.textPrimary,
        ),
      ),
    );
  }
}

class _RadarBackgroundPainter extends CustomPainter {
  final double sweepAngle;
  final double radius;

  _RadarBackgroundPainter({
    required this.sweepAngle,
    required this.radius,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final center = Offset(size.width / 2, size.height / 2);

    final linePaint = Paint()
      ..color = AppColors.border.withValues(alpha: 0.8)
      ..strokeWidth = 1.0
      ..style = PaintingStyle.stroke;

    final dashPaint = Paint()
      ..color = AppColors.primary.withValues(alpha: 0.8)
      ..strokeWidth = 1.2
      ..style = PaintingStyle.stroke;

    // Crosshairs
    canvas.drawLine(Offset(center.dx, center.dy - radius), Offset(center.dx, center.dy + radius), linePaint);
    canvas.drawLine(Offset(center.dx - radius, center.dy), Offset(center.dx + radius, center.dy), linePaint);

    // Outer Ring
    canvas.drawCircle(center, radius, linePaint);

    // Middle Ring
    canvas.drawCircle(center, radius * 0.66, linePaint);

    // Inner Dotted Ring
    _drawDashedCircle(canvas, center, radius * 0.33, dashPaint);

    // Rotating Sweep Radar Line & Sector Gradient
    final sweepPaint = Paint()
      ..shader = SweepGradient(
        center: Alignment.center,
        startAngle: sweepAngle - (math.pi / 3),
        endAngle: sweepAngle,
        colors: [
          AppColors.primary.withValues(alpha: 0.0),
          AppColors.primary.withValues(alpha: 0.20),
        ],
      ).createShader(Rect.fromCircle(center: center, radius: radius))
      ..style = PaintingStyle.fill;

    canvas.drawCircle(center, radius, sweepPaint);

    // Leading line of sweep
    final sweepLinePaint = Paint()
      ..color = AppColors.primary.withValues(alpha: 0.6)
      ..strokeWidth = 1.5;
    final endPoint = Offset(
      center.dx + radius * math.cos(sweepAngle),
      center.dy + radius * math.sin(sweepAngle),
    );
    canvas.drawLine(center, endPoint, sweepLinePaint);

    // Distance Labels on Rings
    _drawText(canvas, '~5 km', Offset(center.dx + radius * 0.36, center.dy - 6));
    _drawText(canvas, '~15 km', Offset(center.dx + radius * 0.70, center.dy - 6));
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
          fontSize: 8,
          fontWeight: FontWeight.w700,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    textPainter.paint(canvas, position);
  }

  @override
  bool shouldRepaint(covariant _RadarBackgroundPainter oldDelegate) {
    return oldDelegate.sweepAngle != sweepAngle || oldDelegate.radius != radius;
  }
}
