import 'package:flutter/foundation.dart';

@immutable
class AppLogEvent {
  final String level;
  final String operation;
  final String message;
  final String? requestId;
  final int? statusCode;
  final String? errorCode;
  final DateTime timestamp;

  const AppLogEvent({
    required this.level,
    required this.operation,
    required this.message,
    this.requestId,
    this.statusCode,
    this.errorCode,
    required this.timestamp,
  });
}

/// Safe diagnostic logger for development logs and approved production telemetry.
/// Automatically redacts secrets (tokens, passwords, OTPs, emails, phones)
/// and deduplicates identical errors emitted across multiple catch layers.
class AppLogger {
  AppLogger._();

  static void Function(AppLogEvent event)? onTelemetry;

  static String? _lastDedupSignature;
  static DateTime? _lastDedupAt;

  static String redact(String raw) {
    var out = raw;
    out = out.replaceAll(
      RegExp(r'Bearer\s+[A-Za-z0-9\-._~+/]+=*', caseSensitive: false),
      'Bearer [REDACTED]',
    );
    out = out.replaceAll(
      RegExp(r'eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+'),
      '[REDACTED_JWT]',
    );
    out = out.replaceAll(
      RegExp(
        r'(password|passwd|access_token|refresh_token|token|otp|code)\s*[:=]\s*[^\s,&}\]]+',
        caseSensitive: false,
      ),
      r'$1=[REDACTED]',
    );
    out = out.replaceAll(
      RegExp(
        r'\?(?:X-Amz-|Signature=|Expires=|token=|code=|access_token=)[^\s"\]}]+',
        caseSensitive: false,
      ),
      '?[REDACTED_SIGNED_QUERY]',
    );
    out = out.replaceAll(
      RegExp(r'[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}'),
      '[REDACTED_EMAIL]',
    );
    out = out.replaceAll(RegExp(r'\+?[0-9]{10,15}'), '[REDACTED_PHONE]');
    return out;
  }

  static void info(String operation, String message) {
    final clean = redact(message);
    if (kDebugMode) {
      debugPrint('[$operation] $clean');
    }
  }

  static void logError(
    String operation,
    Object error, {
    StackTrace? stackTrace,
    String? requestId,
    int? statusCode,
    String? errorCode,
  }) {
    final rawMsg = redact(error.toString());
    final signature = '$operation|$rawMsg';
    final now = DateTime.now();
    if (_lastDedupSignature == signature &&
        _lastDedupAt != null &&
        now.difference(_lastDedupAt!) < const Duration(seconds: 2)) {
      return;
    }
    _lastDedupSignature = signature;
    _lastDedupAt = now;

    final event = AppLogEvent(
      level: 'ERROR',
      operation: operation,
      message: rawMsg,
      requestId: requestId,
      statusCode: statusCode,
      errorCode: errorCode,
      timestamp: now,
    );

    try {
      onTelemetry?.call(event);
    } catch (_) {
      // Telemetry hooks must never break error handling.
    }

    if (kDebugMode) {
      final parts = <String>[
        '[ERROR][$operation]',
        if (statusCode != null) 'status=$statusCode',
        if (errorCode != null && errorCode.isNotEmpty) 'code=$errorCode',
        if (requestId != null && requestId.isNotEmpty) 'requestId=$requestId',
        rawMsg,
      ];
      debugPrint(parts.join(' '));
      if (stackTrace != null) {
        final lines = stackTrace.toString().split('\n').take(4).join('\n');
        debugPrint(lines);
      }
    }
  }
}
