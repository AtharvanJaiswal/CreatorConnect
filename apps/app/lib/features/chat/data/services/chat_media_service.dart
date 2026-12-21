import 'dart:typed_data';
import 'package:dio/dio.dart';
import '../../domain/entities/chat_entities.dart';
import 'chat_media_platform.dart' as platform;

enum ChatAttachmentKind {
  image,
  video,
  pdf,
  supportedDocument,
  unsupported,
  brief,
}

class ChatMediaHttpException implements Exception {
  final int? statusCode;
  final String message;

  const ChatMediaHttpException({
    required this.message,
    this.statusCode,
  });

  bool get isExpiredOrForbidden =>
      statusCode == 401 || statusCode == 403;

  bool get isNotFound => statusCode == 404 || statusCode == 410;

  @override
  String toString() => message;
}

class ChatMediaService {
  final Dio _downloadDio;

  ChatMediaService({Dio? downloadDio})
      : _downloadDio = downloadDio ??
            Dio(
              BaseOptions(
                connectTimeout: const Duration(seconds: 20),
                receiveTimeout: const Duration(minutes: 2),
                responseType: ResponseType.bytes,
              ),
            );

  static bool isValidHttpUrl(String? url) {
    if (url == null) return false;
    final clean = url.trim();
    if (clean.isEmpty) return false;
    final uri = Uri.tryParse(clean);
    return uri != null &&
        (uri.scheme == 'http' || uri.scheme == 'https') &&
        uri.host.isNotEmpty;
  }

  /// Classifies [att] primarily using verified MIME type + server media type,
  /// only falling back to file extension when MIME metadata is generic or absent.
  static ChatAttachmentKind classify(MessageAttachment att) {
    if (att.type == AttachmentType.brief) {
      return ChatAttachmentKind.brief;
    }

    final mime = (att.mimeType ?? '').trim().toLowerCase();
    final ext = _extractExtension(att.fileName);

    if (mime.isNotEmpty && mime != 'application/octet-stream') {
      if (mime.startsWith('image/')) return ChatAttachmentKind.image;
      if (mime.startsWith('video/')) return ChatAttachmentKind.video;
      if (mime == 'application/pdf') return ChatAttachmentKind.pdf;
      if (_supportedDocMimes.contains(mime)) {
        return ChatAttachmentKind.supportedDocument;
      }
      if (mime.startsWith('text/')) {
        return ChatAttachmentKind.supportedDocument;
      }
    }

    if (att.type == AttachmentType.image) {
      return ChatAttachmentKind.image;
    }
    if (att.type == AttachmentType.video) {
      return ChatAttachmentKind.video;
    }

    if (ext == 'pdf') return ChatAttachmentKind.pdf;
    if (_supportedDocExtensions.contains(ext)) {
      return ChatAttachmentKind.supportedDocument;
    }
    if (_imageExtensions.contains(ext)) return ChatAttachmentKind.image;
    if (_videoExtensions.contains(ext)) return ChatAttachmentKind.video;

    return ChatAttachmentKind.unsupported;
  }

  static String formatDurationMs(int? durationMs) {
    if (durationMs == null || durationMs <= 0) return '';
    final totalSeconds = (durationMs / 1000).round();
    final hours = totalSeconds ~/ 3600;
    final minutes = (totalSeconds % 3600) ~/ 60;
    final seconds = totalSeconds % 60;
    if (hours > 0) {
      return '$hours:${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}';
    }
    return '$minutes:${seconds.toString().padLeft(2, '0')}';
  }

  static String? resolvedExtension(MessageAttachment att) {
    final ext = _extractExtension(att.fileName);
    if (ext.isNotEmpty) return ext.toUpperCase();
    final mime = (att.mimeType ?? '').toLowerCase();
    if (mime == 'application/pdf') return 'PDF';
    if (mime.contains('wordprocessingml') || mime == 'application/msword') {
      return 'DOCX';
    }
    if (mime.contains('spreadsheetml') || mime == 'application/vnd.ms-excel') {
      return 'XLSX';
    }
    if (mime.contains('presentationml') ||
        mime == 'application/vnd.ms-powerpoint') {
      return 'PPTX';
    }
    if (mime == 'text/csv') return 'CSV';
    if (mime == 'text/plain') return 'TXT';
    return null;
  }

  Future<Uint8List> downloadAuthorizedBytes(
    String url, {
    void Function(int received, int total)? onProgress,
    CancelToken? cancelToken,
  }) async {
    if (!isValidHttpUrl(url)) {
      throw const ChatMediaHttpException(
        statusCode: 400,
        message: 'No valid download link is available for this file.',
      );
    }

    try {
      final response = await _downloadDio.get<List<int>>(
        url,
        cancelToken: cancelToken,
        onReceiveProgress: onProgress,
        options: Options(
          responseType: ResponseType.bytes,
          followRedirects: true,
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      final status = response.statusCode ?? 0;
      if (status == 401 || status == 403) {
        throw ChatMediaHttpException(
          statusCode: status,
          message: 'This media link expired or access was revoked.',
        );
      }
      if (status == 404 || status == 410) {
        throw ChatMediaHttpException(
          statusCode: status,
          message: 'This attachment is no longer available.',
        );
      }
      if (status < 200 || status >= 300) {
        throw ChatMediaHttpException(
          statusCode: status,
          message: 'Failed to download file (HTTP $status).',
        );
      }

      final raw = response.data;
      if (raw == null || raw.isEmpty) {
        throw const ChatMediaHttpException(
          statusCode: 200,
          message: 'Downloaded file was empty.',
        );
      }
      return Uint8List.fromList(raw);
    } on DioException catch (e) {
      if (CancelToken.isCancel(e)) {
        rethrow;
      }
      final status = e.response?.statusCode;
      if (status == 401 || status == 403) {
        throw ChatMediaHttpException(
          statusCode: status,
          message: 'This media link expired or access was revoked.',
        );
      }
      if (status == 404 || status == 410) {
        throw ChatMediaHttpException(
          statusCode: status,
          message: 'This attachment is no longer available.',
        );
      }
      throw ChatMediaHttpException(
        statusCode: status,
        message: 'Network error while fetching this attachment.',
      );
    }
  }

  Future<String> saveBytes({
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

  Future<({bool opened, String? message})> openLocalFile(
    String filePath, {
    String? mimeType,
  }) {
    return platform.openLocalAttachmentFile(filePath, mimeType: mimeType);
  }

  Future<void> shareAttachment({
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

  static String _extractExtension(String fileName) {
    final clean = fileName.trim().toLowerCase();
    final idx = clean.lastIndexOf('.');
    if (idx < 0 || idx == clean.length - 1) return '';
    return clean.substring(idx + 1);
  }

  static const Set<String> _imageExtensions = {
    'jpg',
    'jpeg',
    'png',
    'webp',
    'gif',
    'bmp',
  };

  static const Set<String> _videoExtensions = {
    'mp4',
    'mov',
    'm4v',
    'webm',
    'mkv',
    'avi',
  };

  static const Set<String> _supportedDocExtensions = {
    'doc',
    'docx',
    'xls',
    'xlsx',
    'ppt',
    'pptx',
    'txt',
    'csv',
    'rtf',
  };

  static const Set<String> _supportedDocMimes = {
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/rtf',
    'text/plain',
    'text/csv',
  };
}
