import 'dart:io';
import 'dart:typed_data';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

String _sanitizeFileName(String raw) {
  final base = raw.split('/').last.split('\\').last.trim();
  if (base.isEmpty) return 'attachment';
  final cleaned = base.replaceAll(RegExp(r'[^a-zA-Z0-9._ -]'), '_').trim();
  return cleaned.isEmpty ? 'attachment' : cleaned;
}

Future<Directory> _resolveSaveDirectory() async {
  try {
    final docs = await getApplicationDocumentsDirectory();
    final target = Directory('${docs.path}${Platform.pathSeparator}CreatorConnectDownloads');
    if (!await target.exists()) {
      await target.create(recursive: true);
    }
    return target;
  } catch (_) {
    final tmp = await getTemporaryDirectory();
    final target = Directory('${tmp.path}${Platform.pathSeparator}CreatorConnectDownloads');
    if (!await target.exists()) {
      await target.create(recursive: true);
    }
    return target;
  }
}

Future<String> saveAttachmentBytes({
  required Uint8List bytes,
  required String fileName,
  String? mimeType,
}) async {
  if (bytes.isEmpty) {
    throw StateError('Cannot save an empty file.');
  }
  final dir = await _resolveSaveDirectory();
  final safeName = _sanitizeFileName(fileName);
  final dotIdx = safeName.lastIndexOf('.');
  final stem = dotIdx > 0 ? safeName.substring(0, dotIdx) : safeName;
  final ext = dotIdx > 0 ? safeName.substring(dotIdx) : '';

  var candidate = File('${dir.path}${Platform.pathSeparator}$safeName');
  var counter = 1;
  while (await candidate.exists()) {
    candidate = File('${dir.path}${Platform.pathSeparator}${stem}_$counter$ext');
    counter++;
  }

  await candidate.writeAsBytes(bytes, flush: true);
  if (!await candidate.exists() || await candidate.length() <= 0) {
    throw StateError('File could not be written to local storage.');
  }
  return candidate.path;
}

Future<({bool opened, String? message})> openLocalAttachmentFile(
  String filePath, {
  String? mimeType,
}) async {
  final result = await OpenFilex.open(filePath, type: mimeType);
  if (result.type == ResultType.done) {
    return (opened: true, message: null);
  }
  return (
    opened: false,
    message: result.message.isNotEmpty
        ? result.message
        : 'No compatible app found on this device to open this file.',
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
  XFile shareFile;
  if (savedPath != null && savedPath.isNotEmpty && await File(savedPath).exists()) {
    shareFile = XFile(savedPath, name: safeName, mimeType: mimeType);
  } else {
    final tmp = await getTemporaryDirectory();
    final tempFile = File('${tmp.path}${Platform.pathSeparator}share_$safeName');
    await tempFile.writeAsBytes(bytes, flush: true);
    shareFile = XFile(tempFile.path, name: safeName, mimeType: mimeType);
  }

  await SharePlus.instance.share(
    ShareParams(
      files: [shareFile],
      subject: subject ?? safeName,
    ),
  );
}
