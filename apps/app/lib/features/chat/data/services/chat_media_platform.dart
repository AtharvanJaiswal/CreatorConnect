import 'dart:typed_data';

import 'chat_media_platform_stub.dart'
    if (dart.library.io) 'chat_media_platform_io.dart'
    if (dart.library.js_interop) 'chat_media_platform_web.dart' as platform;

/// Writes [bytes] into local storage (on mobile/desktop) or triggers a real
/// browser download (on web). Returns the saved local file path or web token.
Future<String> saveAttachmentBytes({
  required Uint8List bytes,
  required String fileName,
  String? mimeType,
}) {
  return platform.saveAttachmentBytes(
    bytes: bytes,
    fileName: fileName,
    mimeType: mimeType,
  );
}

/// Opens a saved local file using the platform's native document/media viewer.
Future<({bool opened, String? message})> openLocalAttachmentFile(
  String filePath, {
  String? mimeType,
}) {
  return platform.openLocalAttachmentFile(filePath, mimeType: mimeType);
}

/// Shares [bytes] / [savedPath] through the native share sheet.
Future<void> shareAttachmentContent({
  required Uint8List bytes,
  required String fileName,
  String? mimeType,
  String? savedPath,
  String? subject,
}) {
  return platform.shareAttachmentContent(
    bytes: bytes,
    fileName: fileName,
    mimeType: mimeType,
    savedPath: savedPath,
    subject: subject,
  );
}
