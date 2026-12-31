import 'dart:typed_data';
import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/services/banner_image_preprocessor.dart';

/// Interactive Banner Aspect-Ratio Cropper supporting `4:1` (default),
/// `3:1`, and `2:1` presets, pinch/slider zoom, pan, and pure-Dart JPEG crop.
class BannerCropScreen extends StatefulWidget {
  final Uint8List rawBytes;
  final BannerAspectPreset initialPreset;

  const BannerCropScreen({
    super.key,
    required this.rawBytes,
    this.initialPreset = BannerAspectPreset.ratio4x1,
  });

  static Future<PreparedBannerImage?> open(
    BuildContext context, {
    required Uint8List rawBytes,
    BannerAspectPreset initialPreset = BannerAspectPreset.ratio4x1,
  }) {
    return Navigator.of(context).push<PreparedBannerImage?>(
      MaterialPageRoute(
        fullscreenDialog: true,
        builder: (_) => BannerCropScreen(
          rawBytes: rawBytes,
          initialPreset: initialPreset,
        ),
      ),
    );
  }

  @override
  State<BannerCropScreen> createState() => _BannerCropScreenState();
}

class _BannerCropScreenState extends State<BannerCropScreen> {
  final TransformationController _transformCtrl = TransformationController();
  late BannerAspectPreset _preset;
  Size _imageSize = const Size(1600, 900);
  Size _stageSize = Size.zero;
  double _baseScale = 1.0;
  double _zoomFactor = 1.0;
  bool _isProcessing = false;
  String? _decodeError;

  @override
  void initState() {
    super.initState();
    _preset = widget.initialPreset;
    _initDimensions();
  }

  void _initDimensions() {
    try {
      final dims = BannerImagePreprocessor.decodeDimensions(widget.rawBytes);
      _imageSize = Size(dims.width.toDouble(), dims.height.toDouble());
    } catch (e) {
      _decodeError = e.toString();
    }
  }

  @override
  void dispose() {
    _transformCtrl.dispose();
    super.dispose();
  }

  void _resetTransformForStage(Size stageSize) {
    if (stageSize.isEmpty) return;
    final cropFrame = BannerCropCalculator.computeCropFrame(
      stageSize: stageSize,
      preset: _preset,
    );
    final init = BannerCropCalculator.computeInitialTransform(
      imageSize: _imageSize,
      cropFrame: cropFrame,
    );
    _baseScale = init.scale;
    _zoomFactor = 1.0;
    _transformCtrl.value = Matrix4.identity()
      ..translateByDouble(init.translation.dx, init.translation.dy, 0, 1)
      ..scaleByDouble(_baseScale, _baseScale, 1, 1);
  }

  void _applyZoomSlider(double factor) {
    if (_stageSize.isEmpty) return;
    final cropFrame = BannerCropCalculator.computeCropFrame(
      stageSize: _stageSize,
      preset: _preset,
    );
    final targetScale = _baseScale * factor;
    final current = _transformCtrl.value.clone();
    final currentScale = current.getMaxScaleOnAxis().clamp(0.001, 100.0);
    final focalStage = cropFrame.center;
    final focalImage = MatrixUtils.transformPoint(
      Matrix4.inverted(current),
      focalStage,
    );
    final ratio = targetScale / currentScale;
    final nextTx = focalStage.dx - focalImage.dx * currentScale * ratio;
    final nextTy = focalStage.dy - focalImage.dy * currentScale * ratio;

    setState(() {
      _zoomFactor = factor;
      _transformCtrl.value = Matrix4.identity()
        ..translateByDouble(nextTx, nextTy, 0, 1)
        ..scaleByDouble(targetScale, targetScale, 1, 1);
    });
  }

  Future<void> _onConfirmCrop() async {
    if (_isProcessing || _decodeError != null) return;
    setState(() => _isProcessing = true);

    try {
      final cropFrame = BannerCropCalculator.computeCropFrame(
        stageSize: _stageSize,
        preset: _preset,
      );
      final cropRect = BannerCropCalculator.mapMatrixToImageCropRect(
        transform: _transformCtrl.value,
        cropFrame: cropFrame,
        imageWidth: _imageSize.width.round(),
        imageHeight: _imageSize.height.round(),
        fallbackAspectRatio: _preset.aspectRatio,
      );

      final prepared = await BannerImagePreprocessor.cropAndPrepare(
        widget.rawBytes,
        cropRect: cropRect,
        preset: _preset,
      );
      if (!mounted) return;
      Navigator.of(context).pop(prepared);
    } catch (e) {
      if (!mounted) return;
      setState(() => _isProcessing = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString()),
          backgroundColor: AppColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF14110F),
      appBar: AppBar(
        backgroundColor: const Color(0xFF14110F),
        foregroundColor: Colors.white,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.close_rounded, color: Colors.white),
          tooltip: 'Cancel',
          onPressed: _isProcessing ? null : () => Navigator.of(context).pop(),
        ),
        title: const Text(
          'Crop Banner',
          style: TextStyle(
            fontWeight: FontWeight.w900,
            fontSize: 17,
            color: Colors.white,
          ),
        ),
        actions: [
          TextButton(
            onPressed: _isProcessing || _stageSize.isEmpty
                ? null
                : () => setState(() => _resetTransformForStage(_stageSize)),
            child: const Text(
              'Reset',
              style: TextStyle(
                color: AppColors.primary,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ],
      ),
      body: _decodeError != null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.broken_image_outlined,
                      color: Colors.white70,
                      size: 48,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      _decodeError!,
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: Colors.white70),
                    ),
                    const SizedBox(height: 16),
                    ElevatedButton(
                      onPressed: () => Navigator.of(context).pop(),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                      ),
                      child: const Text('Go Back'),
                    ),
                  ],
                ),
              ),
            )
          : SafeArea(
              top: false,
              child: Column(
                children: [
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 16,
                      vertical: 4,
                    ),
                    child: Text(
                      'Pinch or drag to frame your ${_preset.label} profile banner',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 12.5,
                        color: Color(0xFFBDB5AA),
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  Expanded(
                    child: LayoutBuilder(
                      builder: (context, constraints) {
                        final size = Size(
                          constraints.maxWidth,
                          constraints.maxHeight,
                        );
                        if (_stageSize != size) {
                          _stageSize = size;
                          WidgetsBinding.instance.addPostFrameCallback((_) {
                            if (mounted) {
                              setState(() => _resetTransformForStage(size));
                            }
                          });
                        }
                        final cropFrame = BannerCropCalculator.computeCropFrame(
                          stageSize: size,
                          preset: _preset,
                        );
                        return ClipRect(
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              InteractiveViewer(
                                transformationController: _transformCtrl,
                                constrained: false,
                                boundaryMargin: EdgeInsets.symmetric(
                                  horizontal: size.width,
                                  vertical: size.height,
                                ),
                                minScale: (_baseScale * 0.6).clamp(0.05, 10.0),
                                maxScale: (_baseScale * 5.0).clamp(1.0, 20.0),
                                onInteractionEnd: (_) {
                                  final s = _transformCtrl.value
                                      .getMaxScaleOnAxis();
                                  if (_baseScale > 0 && mounted) {
                                    setState(() {
                                      _zoomFactor = (s / _baseScale).clamp(
                                        1.0,
                                        4.0,
                                      );
                                    });
                                  }
                                },
                                child: SizedBox(
                                  width: _imageSize.width,
                                  height: _imageSize.height,
                                  child: Image.memory(
                                    widget.rawBytes,
                                    fit: BoxFit.fill,
                                    gaplessPlayback: true,
                                  ),
                                ),
                              ),
                              IgnorePointer(
                                child: CustomPaint(
                                  painter: _BannerCropOverlayPainter(
                                    cropFrame: cropFrame,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                    decoration: BoxDecoration(
                      color: const Color(0xFF1F1A17),
                      border: Border(
                        top: BorderSide(
                          color: Colors.white.withValues(alpha: 0.1),
                        ),
                      ),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: BannerAspectPreset.values.map((p) {
                            final selected = _preset == p;
                            return Padding(
                              padding: const EdgeInsets.symmetric(horizontal: 5),
                              child: ChoiceChip(
                                label: Text(p.label),
                                selected: selected,
                                onSelected: _isProcessing
                                    ? null
                                    : (_) {
                                        setState(() {
                                          _preset = p;
                                          _resetTransformForStage(_stageSize);
                                        });
                                      },
                                selectedColor: AppColors.primary,
                                backgroundColor: const Color(0xFF2D2722),
                                side: BorderSide(
                                  color: selected
                                      ? AppColors.primary
                                      : Colors.white.withValues(alpha: 0.18),
                                ),
                                labelStyle: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 12.5,
                                  color: selected
                                      ? AppColors.textPrimary
                                      : Colors.white,
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            const Icon(
                              Icons.zoom_out_rounded,
                              size: 18,
                              color: Colors.white70,
                            ),
                            Expanded(
                              child: Slider(
                                value: _zoomFactor.clamp(1.0, 4.0),
                                min: 1.0,
                                max: 4.0,
                                activeColor: AppColors.primary,
                                inactiveColor: Colors.white24,
                                onChanged: _isProcessing
                                    ? null
                                    : _applyZoomSlider,
                              ),
                            ),
                            const Icon(
                              Icons.zoom_in_rounded,
                              size: 18,
                              color: Colors.white70,
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        SizedBox(
                          width: double.infinity,
                          height: 48,
                          child: ElevatedButton.icon(
                            onPressed: _isProcessing ? null : _onConfirmCrop,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.primary,
                              foregroundColor: AppColors.textPrimary,
                              shape: const StadiumBorder(),
                              elevation: 0,
                            ),
                            icon: _isProcessing
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: AppColors.textPrimary,
                                    ),
                                  )
                                : const Icon(Icons.check_rounded, size: 19),
                            label: Text(
                              _isProcessing
                                  ? 'Processing crop...'
                                  : 'Crop & Upload',
                              style: const TextStyle(
                                fontWeight: FontWeight.w900,
                                fontSize: 14,
                              ),
                            ),
                          ),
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

class _BannerCropOverlayPainter extends CustomPainter {
  final Rect cropFrame;

  const _BannerCropOverlayPainter({required this.cropFrame});

  @override
  void paint(Canvas canvas, Size size) {
    final fullRect = Offset.zero & size;
    final outerPath = Path()
      ..addRect(fullRect)
      ..addRRect(RRect.fromRectAndRadius(cropFrame, const Radius.circular(12)))
      ..fillType = PathFillType.evenOdd;

    canvas.drawPath(
      outerPath,
      Paint()..color = Colors.black.withValues(alpha: 0.65),
    );

    canvas.drawRRect(
      RRect.fromRectAndRadius(cropFrame, const Radius.circular(12)),
      Paint()
        ..color = AppColors.primary
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.0,
    );

    final gridPaint = Paint()
      ..color = Colors.white.withValues(alpha: 0.28)
      ..style = PaintingStyle.stroke
      ..strokeWidth = 0.8;

    for (var i = 1; i <= 2; i++) {
      final dx = cropFrame.left + cropFrame.width * (i / 3);
      canvas.drawLine(
        Offset(dx, cropFrame.top),
        Offset(dx, cropFrame.bottom),
        gridPaint,
      );
      final dy = cropFrame.top + cropFrame.height * (i / 3);
      canvas.drawLine(
        Offset(cropFrame.left, dy),
        Offset(cropFrame.right, dy),
        gridPaint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _BannerCropOverlayPainter oldDelegate) =>
      oldDelegate.cropFrame != cropFrame;
}
