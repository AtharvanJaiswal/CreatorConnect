import 'dart:typed_data';
import 'package:image/image.dart' as img;

class AvatarPreprocessingException implements Exception {
  final String message;
  const AvatarPreprocessingException(this.message);

  @override
  String toString() => message;
}

class PreparedAvatarImage {
  final Uint8List bytes;
  final String uploadFilename;
  final String mimeType;
  final int width;
  final int height;

  const PreparedAvatarImage({
    required this.bytes,
    required this.uploadFilename,
    required this.mimeType,
    required this.width,
    required this.height,
  });
}

/// Cross-platform pure-Dart preprocessor that normalizes EXIF orientation,
/// resizes large camera photos to fit within [maxDimension], compresses safely
/// below the backend's 5 MiB avatar ceiling, and emits a canonical filename
/// whose extension matches the verified MIME signature.
class AvatarImagePreprocessor {
  AvatarImagePreprocessor._();

  static const int maxAvatarBytes = 5 * 1024 * 1024;
  static const int defaultMaxDimension = 1024;

  static Future<PreparedAvatarImage> prepare(
    Uint8List rawBytes, {
    String? originalName,
    int maxDimension = defaultMaxDimension,
    int maxBytes = maxAvatarBytes,
  }) async {
    if (rawBytes.isEmpty) {
      throw const AvatarPreprocessingException(
        'Selected image file is empty.',
      );
    }

    final decoded = img.decodeImage(rawBytes);
    if (decoded == null) {
      throw const AvatarPreprocessingException(
        'Could not decode that image. Please choose a valid JPG, PNG, or WebP photo.',
      );
    }

    var current = img.bakeOrientation(decoded);
    if (current.width <= 0 || current.height <= 0) {
      throw const AvatarPreprocessingException(
        'Selected image has invalid dimensions.',
      );
    }

    if (current.width > maxDimension || current.height > maxDimension) {
      current = _resizeFit(current, maxDimension);
    }

    final isPngInput = _isPngMagic(rawBytes);
    final preservePng = isPngInput && current.hasAlpha;
    final stamp = DateTime.now().millisecondsSinceEpoch;

    if (preservePng) {
      final pngBytes = Uint8List.fromList(img.encodePng(current));
      if (pngBytes.isNotEmpty && pngBytes.length <= maxBytes) {
        return PreparedAvatarImage(
          bytes: pngBytes,
          uploadFilename: 'avatar_$stamp.png',
          mimeType: 'image/png',
          width: current.width,
          height: current.height,
        );
      }
    }

    const jpegQualities = [88, 78, 66, 54];
    for (final q in jpegQualities) {
      final encoded = Uint8List.fromList(img.encodeJpg(current, quality: q));
      if (encoded.isNotEmpty && encoded.length <= maxBytes) {
        return PreparedAvatarImage(
          bytes: encoded,
          uploadFilename: 'avatar_$stamp.jpg',
          mimeType: 'image/jpeg',
          width: current.width,
          height: current.height,
        );
      }
    }

    for (final dim in [768, 512]) {
      final scaled = _resizeFit(current, dim);
      final encoded = Uint8List.fromList(img.encodeJpg(scaled, quality: 72));
      if (encoded.isNotEmpty && encoded.length <= maxBytes) {
        return PreparedAvatarImage(
          bytes: encoded,
          uploadFilename: 'avatar_$stamp.jpg',
          mimeType: 'image/jpeg',
          width: scaled.width,
          height: scaled.height,
        );
      }
    }

    throw const AvatarPreprocessingException(
      'Photo is still over 5 MB after compression. Please pick a smaller image.',
    );
  }

  static img.Image _resizeFit(img.Image src, int maxEdge) {
    if (src.width <= maxEdge && src.height <= maxEdge) {
      return src;
    }
    if (src.width >= src.height) {
      return img.copyResize(
        src,
        width: maxEdge,
        interpolation: img.Interpolation.linear,
      );
    }
    return img.copyResize(
      src,
      height: maxEdge,
      interpolation: img.Interpolation.linear,
    );
  }

  static bool _isPngMagic(Uint8List bytes) {
    if (bytes.length < 8) return false;
    return bytes[0] == 0x89 &&
        bytes[1] == 0x50 &&
        bytes[2] == 0x4E &&
        bytes[3] == 0x47 &&
        bytes[4] == 0x0D &&
        bytes[5] == 0x0A &&
        bytes[6] == 0x1A &&
        bytes[7] == 0x0A;
  }
}
