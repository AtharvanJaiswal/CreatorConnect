import 'package:flutter/material.dart';

/// Returns a valid [NetworkImage] only if the URL is non-empty and has a valid HTTP/HTTPS scheme.
/// Avoids CanvasKit/Web runtime crashes when empty strings or invalid schemas are supplied.
ImageProvider? safeNetworkImage(String? url) {
  if (url == null || url.trim().isEmpty) return null;
  final clean = url.trim();
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return NetworkImage(clean);
  }
  return null;
}

/// Returns a [DecorationImage] only if [safeNetworkImage] resolves to a valid provider.
DecorationImage? safeDecorationImage(String? url, {BoxFit fit = BoxFit.cover}) {
  final provider = safeNetworkImage(url);
  if (provider == null) return null;
  return DecorationImage(image: provider, fit: fit);
}

/// A safe network image widget that validates URL and handles load errors gracefully without crashing.
class SafeImage extends StatelessWidget {
  final String? url;
  final double? width;
  final double? height;
  final BoxFit fit;
  final Widget? errorWidget;

  const SafeImage({
    super.key,
    required this.url,
    this.width,
    this.height,
    this.fit = BoxFit.cover,
    this.errorWidget,
  });

  @override
  Widget build(BuildContext context) {
    final provider = safeNetworkImage(url);
    if (provider == null) {
      return errorWidget ??
          Container(
            width: width,
            height: height,
            color: const Color(0xFFF0EAE1),
          );
    }
    return Image(
      image: provider,
      width: width,
      height: height,
      fit: fit,
      errorBuilder: (context, error, stackTrace) {
        return errorWidget ??
            Container(
              width: width,
              height: height,
              color: const Color(0xFFF0EAE1),
            );
      },
    );
  }
}
