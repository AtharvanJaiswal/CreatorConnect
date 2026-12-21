import 'dart:typed_data';

Future<String> saveAttachmentBytes({
  required Uint8List bytes,
  required String fileName,
  String? mimeType,
}) {
  throw UnsupportedError('Attachment saving is not supported on this platform.');
}

Future<({bool opened, String? message})> openLocalAttachmentFile(
  String filePath, {
  String? mimeType,
}) async {
  return (opened: false, message: 'Opening local files is not supported on this platform.');
}

Future<void> shareAttachmentContent({
  required Uint8List bytes,
  required String fileName,
  String? mimeType,
  String? savedPath,
  String? subject,
}) {
  throw UnsupportedError('Sharing attachments is not supported on this platform.');
}
