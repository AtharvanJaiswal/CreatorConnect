import 'dart:math' as math;
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image/image.dart' as img;

enum BannerAspectPreset {
  ratio4x1('4:1', 4 / 1),
  ratio3x1('3:1', 3 / 1),
  ratio2x1('2:1', 2 / 1);

  final String label;
  final double aspectRatio;

  const BannerAspectPreset(this.label, this.aspectRatio);
}

class BannerPreprocessingException implements Exception {
  final String message;
  const BannerPreprocessingException(this.message);

  @override
  String toString() => message;
}

class PreparedBannerImage {
  final Uint8List bytes;
  final String uploadFilename;
  final String mimeType;
  final int width;
  final int height;

  const PreparedBannerImage({
    required this.bytes,
    required this.uploadFilename,
    required this.mimeType,
    required this.width,
    required this.height,
  });
}

/// Pure, unit-testable crop geometry calculator mapping interactive viewport
/// coordinates and pan/zoom matrix onto exact source-image pixel bounds.
class BannerCropCalculator {
  BannerCropCalculator._();

  /// Computes the fitted crop frame inside [stageSize] for [preset].
  static Rect computeCropFrame({
    required Size stageSize,
    required BannerAspectPreset preset,
    double horizontalMargin = 20,
    double verticalMargin = 20,
  }) {
    final availW = math.max(80.0, stageSize.width - horizontalMargin * 2);
    final availH = math.max(80.0, stageSize.height - verticalMargin * 2);
    final targetRatio = preset.aspectRatio;

    double frameW = availW;
    double frameH = frameW / targetRatio;
    if (frameH > availH) {
      frameH = availH;
      frameW = frameH * targetRatio;
    }

    final left = (stageSize.width - frameW) / 2;
    final top = (stageSize.height - frameH) / 2;
    return Rect.fromLTWH(left, top, frameW, frameH);
  }

  /// Computes initial base scale and translation so the image completely covers [cropFrame].
  static ({double scale, Offset translation, Size displayedSize})
  computeInitialTransform({
    required Size imageSize,
    required Rect cropFrame,
  }) {
    final safeW = math.max(1.0, imageSize.width);
    final safeH = math.max(1.0, imageSize.height);
    final coverScale = math.max(
      cropFrame.width / safeW,
      cropFrame.height / safeH,
    );
    final dispW = safeW * coverScale;
    final dispH = safeH * coverScale;
    final tx = cropFrame.center.dx - dispW / 2;
    final ty = cropFrame.center.dy - dispH / 2;
    return (
      scale: coverScale,
      translation: Offset(tx, ty),
      displayedSize: Size(dispW, dispH),
    );
  }

  /// Converts a [Matrix4] transform of the source-dimension child (`0..imageWidth`,
  /// `0..imageHeight`) in stage space into a clamped pixel [Rect] inside the image.
  static Rect mapMatrixToImageCropRect({
    required Matrix4 transform,
    required Rect cropFrame,
    required int imageWidth,
    required int imageHeight,
    required double fallbackAspectRatio,
  }) {
    final det = transform.determinant();
    if (det.abs() < 1e-9 || imageWidth <= 0 || imageHeight <= 0) {
      return computeCenteredCropRect(
        imageWidth: imageWidth,
        imageHeight: imageHeight,
        targetAspectRatio: fallbackAspectRatio,
      );
    }

    final inverted = Matrix4.inverted(transform);
    final topLeft = MatrixUtils.transformPoint(inverted, cropFrame.topLeft);
    final bottomRight = MatrixUtils.transformPoint(
      inverted,
      cropFrame.bottomRight,
    );

    final maxLeft = math.max(0.0, imageWidth - 1.0);
    final maxTop = math.max(0.0, imageHeight - 1.0);
    final left = topLeft.dx.clamp(0.0, maxLeft).toDouble();
    final top = topLeft.dy.clamp(0.0, maxTop).toDouble();
    final right = bottomRight.dx.clamp(left + 1.0, imageWidth.toDouble()).toDouble();
    final bottom = bottomRight.dy.clamp(top + 1.0, imageHeight.toDouble()).toDouble();

    return Rect.fromLTRB(left, top, right, bottom);
  }

  /// Computes a centered crop rectangle matching [targetAspectRatio] inside
  /// an image of `[imageWidth] x [imageHeight]`.
  static Rect computeCenteredCropRect({
    required int imageWidth,
    required int imageHeight,
    required double targetAspectRatio,
  }) {
    if (imageWidth <= 0 || imageHeight <= 0) {
      return const Rect.fromLTWH(0, 0, 1, 1);
    }
    final srcRatio = imageWidth / imageHeight;
    if (srcRatio > targetAspectRatio) {
      final cropH = imageHeight.toDouble();
      final cropW = (cropH * targetAspectRatio).clamp(1.0, imageWidth.toDouble());
      final left = (imageWidth - cropW) / 2.0;
      return Rect.fromLTWH(left, 0, cropW, cropH);
    } else {
      final cropW = imageWidth.toDouble();
      final cropH = (cropW / targetAspectRatio).clamp(1.0, imageHeight.toDouble());
      final top = (imageHeight - cropH) / 2.0;
      return Rect.fromLTWH(0, top, cropW, cropH);
    }
  }
}

/// Pure-Dart EXIF orientation baker, exact pixel cropper, resizer, and JPEG/PNG
/// compressor keeping banner uploads under backend's 8 MiB limit.
class BannerImagePreprocessor {
  BannerImagePreprocessor._();

  static const int maxBannerBytes = 8 * 1024 * 1024;
  static const int minOutputWidth = 800;
  static const int minOutputHeight = 200;
  static const int maxOutputWidth = 1920;
  static const int maxOutputHeight = 2048;
  static const double minBannerAspectRatio = 2.0;
  static const double maxBannerAspectRatio = 6.0;

  static ({int width, int height}) decodeDimensions(Uint8List rawBytes) {
    final decoded = img.decodeImage(rawBytes);
    if (decoded == null) {
      throw const BannerPreprocessingException(
        'Could not decode that image. Please choose a valid JPG, PNG, or WebP photo.',
      );
    }
    final baked = img.bakeOrientation(decoded);
    return (width: baked.width, height: baked.height);
  }

  static img.Image _enforceBackendGeometry(
    img.Image source, {
    required int maxWidth,
  }) {
    var out = source;

    // 1. Scale up small crops so width >= 800 and height >= 200 (backend minWidth/minHeight).
    if (out.width < minOutputWidth || out.height < minOutputHeight) {
      final scaleUp = math.max(
        minOutputWidth / math.max(1, out.width),
        minOutputHeight / math.max(1, out.height),
      );
      final upW = math.max(minOutputWidth, (out.width * scaleUp).ceil());
      final upH = math.max(minOutputHeight, (out.height * scaleUp).ceil());
      out = img.copyResize(
        out,
        width: upW,
        height: upH,
        interpolation: img.Interpolation.linear,
      );
    }

    // 2. Cap width / height to <= maxWidth x 2048 while preserving minimum bounds.
    if (out.width > maxWidth || out.height > maxOutputHeight) {
      final scaleDown = math.min(
        maxWidth / out.width,
        maxOutputHeight / out.height,
      );
      final downW = math.max(minOutputWidth, (out.width * scaleDown).floor());
      final downH = math.max(minOutputHeight, (out.height * scaleDown).floor());
      out = img.copyResize(
        out,
        width: downW,
        height: downH,
        interpolation: img.Interpolation.average,
      );
    }

    // 3. Enforce strict 2.0 <= width/height <= 6.0 after integer rounding.
    final ratio = out.width / math.max(1, out.height);
    if (ratio < minBannerAspectRatio) {
      final targetW = out.width.clamp(minOutputWidth, maxWidth);
      final targetH = math.max(
        minOutputHeight,
        (targetW / minBannerAspectRatio).floor(),
      );
      out = img.copyResize(
        out,
        width: targetW,
        height: targetH,
        interpolation: img.Interpolation.average,
      );
    } else if (ratio > maxBannerAspectRatio) {
      final targetH = out.height.clamp(minOutputHeight, maxOutputHeight);
      final targetW = math
          .min(maxWidth, (targetH * maxBannerAspectRatio).floor())
          .clamp(minOutputWidth, maxWidth);
      out = img.copyResize(
        out,
        width: targetW,
        height: targetH,
        interpolation: img.Interpolation.average,
      );
    }

    return out;
  }

  static Future<PreparedBannerImage> cropAndPrepare(
    Uint8List rawBytes, {
    required Rect cropRect,
    BannerAspectPreset preset = BannerAspectPreset.ratio4x1,
    int maxWidth = maxOutputWidth,
    int maxBytes = maxBannerBytes,
  }) async {
    if (rawBytes.isEmpty) {
      throw const BannerPreprocessingException('Selected image file is empty.');
    }

    final decoded = img.decodeImage(rawBytes);
    if (decoded == null) {
      throw const BannerPreprocessingException(
        'Could not decode that image. Please choose a valid JPG, PNG, or WebP photo.',
      );
    }

    final baked = img.bakeOrientation(decoded);
    if (baked.width <= 0 || baked.height <= 0) {
      throw const BannerPreprocessingException(
        'Selected image has invalid dimensions.',
      );
    }

    final maxX = math.max(0, baked.width - 1);
    final maxY = math.max(0, baked.height - 1);
    final x = cropRect.left.round().clamp(0, maxX).toInt();
    final y = cropRect.top.round().clamp(0, maxY).toInt();
    final w = cropRect.width.round().clamp(1, baked.width - x).toInt();
    final h = cropRect.height.round().clamp(1, baked.height - y).toInt();

    var cropped = img.copyCrop(baked, x: x, y: y, width: w, height: h);
    cropped = _enforceBackendGeometry(cropped, maxWidth: maxWidth);

    final stamp = DateTime.now().millisecondsSinceEpoch;
    final isPngInput = _isPngMagic(rawBytes);
    if (isPngInput && cropped.hasAlpha) {
      final pngBytes = Uint8List.fromList(img.encodePng(cropped));
      if (pngBytes.isNotEmpty && pngBytes.length <= maxBytes) {
        return PreparedBannerImage(
          bytes: pngBytes,
          uploadFilename: 'banner_$stamp.png',
          mimeType: 'image/png',
          width: cropped.width,
          height: cropped.height,
        );
      }
    }

    const jpegQualities = [90, 82, 72, 60];
    for (final q in jpegQualities) {
      final encoded = Uint8List.fromList(img.encodeJpg(cropped, quality: q));
      if (encoded.isNotEmpty && encoded.length <= maxBytes) {
        return PreparedBannerImage(
          bytes: encoded,
          uploadFilename: 'banner_$stamp.jpg',
          mimeType: 'image/jpeg',
          width: cropped.width,
          height: cropped.height,
        );
      }
    }

    for (final scaledWidth in [1440, 1200, 960, 800]) {
      final targetH = math.max(
        minOutputHeight,
        (scaledWidth / preset.aspectRatio).floor(),
      );
      final scaled = _enforceBackendGeometry(
        img.copyResize(
          cropped,
          width: scaledWidth,
          height: targetH,
          interpolation: img.Interpolation.average,
        ),
        maxWidth: maxWidth,
      );
      final encoded = Uint8List.fromList(img.encodeJpg(scaled, quality: 75));
      if (encoded.isNotEmpty && encoded.length <= maxBytes) {
        return PreparedBannerImage(
          bytes: encoded,
          uploadFilename: 'banner_$stamp.jpg',
          mimeType: 'image/jpeg',
          width: scaled.width,
          height: scaled.height,
        );
      }
    }

    throw const BannerPreprocessingException(
      'Banner image is still over 8 MB after compression. Please pick a smaller image.',
    );
  }

  static bool _isPngMagic(Uint8List bytes) {
    if (bytes.length < 8) return false;
    return bytes[0] == 0x89 &&
        bytes[1] == 0x50 &&
        bytes[2] == 0x4E &&
        bytes[3] == 0x47;
  }
}
