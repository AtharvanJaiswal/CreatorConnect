import 'dart:js_interop';
import 'dart:typed_data';
import 'package:share_plus/share_plus.dart';
// ignore: depend_on_referenced_packages
import 'package:web/web.dart' as web;

String _sanitizeFileName(String raw) {
  final base = raw.split('/').last.split('\\').last.trim();
  if (base.isEmpty) return 'attachment';
  return base.replaceAll(RegExp(r'[^a-zA-Z0-9._ -]'), '_');
}

Future<String> saveAttachmentBytes({
  required Uint8List bytes,
  required String fileName,
  String? mimeType,
}) async {
  if (bytes.isEmpty) {
    throw StateError('Cannot download an empty file.');
  }
  final safeName = _sanitizeFileName(fileName);
  final blob = web.Blob(
    <JSUint8Array>[bytes.toJS].toJS,
    web.BlobPropertyBag(type: mimeType ?? 'application/octet-stream'),
  );
  final objectUrl = web.URL.createObjectURL(blob);
  final anchor = web.document.createElement('a') as web.HTMLAnchorElement
    ..href = objectUrl
    ..download = safeName
    ..style.display = 'none';
  web.document.body?.appendChild(anchor);
  anchor.click();
  anchor.remove();
  Future<void>.delayed(const Duration(seconds: 10), () {
    web.URL.revokeObjectURL(objectUrl);
  });
  return safeName;
}

Future<({bool opened, String? message})> openLocalAttachmentFile(
  String filePath, {
  String? mimeType,
}) async {
  return (
    opened: false,
    message: 'Use Download to save this file in your browser.',
  );
}

Future<void> shareAttachmentContent({
  required Uint8List bytes,
  required String fileName,
  String? mimeType,
  String? savedPath,
  String? subject,
}) async {
  final safeName = _sanitizeFileName(fileName);
  await SharePlus.instance.share(
    ShareParams(
      files: [XFile.fromData(bytes, name: safeName, mimeType: mimeType)],
      subject: subject ?? safeName,
    ),
  );
}
