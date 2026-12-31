import 'dart:async';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import 'app_exception.dart';
import '../logging/app_logger.dart';
import '../widgets/dialogs/app_error_dialog.dart';

enum ErrorUiContext {
  signIn,
  signUp,
  profileLoad,
  profileSave,
  connection,
  general,
}

class AppErrorHandler {
  AppErrorHandler._();

  static bool isConnectivityError(dynamic error) {
    if (error is TimeoutException ||
        error is SocketException ||
        error is http.ClientException ||
        error is NetworkTimeoutException ||
        error is OfflineException) {
      return true;
    }
    if (error is DioException) {
      return error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.sendTimeout ||
          error.type == DioExceptionType.receiveTimeout ||
          error.type == DioExceptionType.connectionError;
    }
    final raw = error.toString().toLowerCase();
    return raw.contains('socketexception') ||
        raw.contains('clientexception') ||
        raw.contains('connection refused') ||
        raw.contains('failed host lookup') ||
        raw.contains('network is unreachable') ||
        raw.contains('timed out') ||
        raw.contains('timeoutexception') ||
        raw.contains('authretryablefetchexception');
  }

  static bool isSafeUserText(String text) {
    final trimmed = text.trim();
    if (trimmed.isEmpty || trimmed.length > 180) return false;
    final lower = trimmed.toLowerCase();
    const forbiddenPatterns = [
      'http://',
      'https://',
      'uri=',
      'socketexception',
      'clientexception',
      'dioexception',
      'timeoutexception',
      'os error',
      'errno',
      '127.0.0.1',
      'localhost',
      'stacktrace',
      '#0 ',
      'prisma',
      'postgresql',
      'postgres',
      'sql',
      'statuscode',
      'http ',
      'validatestatus',
      'database',
      'internal server',
      'null check',
      '/api/',
      'route get ',
      'route post ',
      'route put ',
      'route patch ',
      'route delete ',
      'type \'',
      'subtype of type',
    ];
    for (final p in forbiddenPatterns) {
      if (lower.contains(p)) return false;
    }
    return true;
  }

  /// Returns a concise, user-friendly message with zero technical leaks.
  static String friendlyMessage(
    dynamic error, {
    ErrorUiContext context = ErrorUiContext.general,
    String? operation,
    bool log = true,
  }) {
    final appEx = parse(error);
    if (log) {
      AppLogger.logError(
        operation ?? context.name,
        error,
        requestId: appEx.requestId,
        statusCode: appEx.statusCode,
        errorCode: appEx.code,
      );
    }

    if (appEx is UnauthorizedException) {
      if (context == ErrorUiContext.signIn) {
        return "We couldn't sign you in. Check your details and try again.";
      }
      return 'Your session has expired. Please sign in again.';
    }

    if (appEx is ConflictException) {
      return isSafeUserText(appEx.message)
          ? appEx.message
          : 'An account with these details already exists. Try signing in instead.';
    }

    if (isConnectivityError(error) ||
        appEx is OfflineException ||
        appEx is NetworkTimeoutException) {
      switch (context) {
        case ErrorUiContext.profileLoad:
          return "Your profile couldn't be loaded. Retry or continue later.";
        case ErrorUiContext.profileSave:
          return "Your changes haven't been saved yet. Retry.";
        case ErrorUiContext.signIn:
        case ErrorUiContext.signUp:
        case ErrorUiContext.connection:
        case ErrorUiContext.general:
          return "We couldn't connect right now. Please try again.";
      }
    }

    if (appEx is ValidationException) {
      if (isSafeUserText(appEx.message)) {
        return appEx.message;
      }
    }

    final rawStr = error
        .toString()
        .replaceFirst(RegExp(r'^(?:Exception|Bad state):\s*'), '')
        .trim();
    final lower = rawStr.toLowerCase();
    if (lower.contains('invalid login') ||
        lower.contains('invalid credentials') ||
        lower.contains('wrong password')) {
      return "That password isn't right. Try again or reset it.";
    }
    if (lower.contains('email not confirmed')) {
      return 'Please confirm your email address before signing in.';
    }

    if (isSafeUserText(appEx.message)) {
      return appEx.message;
    }

    switch (context) {
      case ErrorUiContext.signIn:
        return "We couldn't sign you in. Check your details and try again.";
      case ErrorUiContext.signUp:
        return "We couldn't finish creating your account right now. Please try again.";
      case ErrorUiContext.profileLoad:
        return "Your profile couldn't be loaded. Retry or continue later.";
      case ErrorUiContext.profileSave:
        return "Your changes haven't been saved yet. Retry.";
      case ErrorUiContext.connection:
        return "We couldn't connect right now. Please try again.";
      case ErrorUiContext.general:
        return 'Something went wrong. Please try again.';
    }
  }

  /// Converts any dynamic exception (DioException, HttpException, SocketException, AuthException, etc.)
  /// into a strongly-typed, user-safe [AppException].
  static AppException parse(dynamic error, [StackTrace? stackTrace]) {
    if (error is AppException) return error;

    if (error is TimeoutException) {
      return NetworkTimeoutException(
        title: 'Connection Problem',
        message: "We couldn't connect right now. Please try again.",
        originalError: error,
      );
    }

    if (error is http.ClientException || error is SocketException) {
      return OfflineException(
        title: 'Connection Problem',
        message: "We couldn't connect right now. Please try again.",
        originalError: error,
      );
    }

    if (error is DioException) {
      final res = error.response;
      final status = res?.statusCode;
      final data = res?.data;

      String? rfcTitle;
      String? rfcDetail;
      String? rfcCode;
      String? rfcReqId;

      if (data is Map) {
        final rawDetail =
            data['detail'] as String? ??
            data['message'] as String? ??
            data['error'] as String?;
        rfcTitle = data['title'] as String?;
        if (rawDetail != null && isSafeUserText(rawDetail)) {
          rfcDetail = rawDetail;
        }
        rfcCode = data['code'] as String?;
        rfcReqId = data['requestId'] as String?;
      }

      switch (error.type) {
        case DioExceptionType.connectionTimeout:
        case DioExceptionType.sendTimeout:
        case DioExceptionType.receiveTimeout:
          return NetworkTimeoutException(
            title: 'Connection Problem',
            message: "We couldn't connect right now. Please try again.",
            statusCode: status,
            requestId: rfcReqId,
            originalError: error,
          );

        case DioExceptionType.connectionError:
          return OfflineException(
            title: 'Connection Problem',
            message: "We couldn't connect right now. Please try again.",
            originalError: error,
          );

        case DioExceptionType.badResponse:
          if (status == 401) {
            return UnauthorizedException(
              title: 'Session Expired',
              message: 'Your session has expired. Please sign in again.',
              code: rfcCode ?? 'AUTH_TOKEN_EXPIRED',
              requestId: rfcReqId,
              originalError: error,
            );
          }
          if (status == 403) {
            return ForbiddenException(
              title: 'Access Restricted',
              message:
                  rfcDetail ??
                  'You do not have permission to perform this action.',
              code: rfcCode ?? 'FORBIDDEN',
              requestId: rfcReqId,
              originalError: error,
            );
          }
          if (status == 404) {
            return ResourceNotFoundException(
              title: 'Not Available',
              message: 'This information is not available right now.',
              code: rfcCode ?? 'NOT_FOUND',
              requestId: rfcReqId,
              originalError: error,
            );
          }
          if (status == 409) {
            return ConflictException(
              title: 'Account Already Exists',
              message:
                  rfcDetail ?? 'An account with these details already exists.',
              code: rfcCode ?? 'CONFLICT',
              requestId: rfcReqId,
              originalError: error,
            );
          }
          if (status != null && status >= 500) {
            return ServerException(
              title: 'Service Unavailable',
              message: "We couldn't connect right now. Please try again.",
              statusCode: status,
              code: rfcCode ?? 'INTERNAL_SERVER_ERROR',
              requestId: rfcReqId,
              originalError: error,
            );
          }
          return ValidationException(
            title: isSafeUserText(rfcTitle ?? '')
                ? rfcTitle!
                : 'Check Your Details',
            message:
                rfcDetail ?? 'Please verify your information and try again.',
            statusCode: status,
            code: rfcCode ?? 'VALIDATION_ERROR',
            requestId: rfcReqId,
            originalError: error,
          );

        case DioExceptionType.cancel:
          return const ValidationException(
            title: 'Request Cancelled',
            message: 'The action was cancelled.',
            code: 'CANCELLED',
          );

        default:
          return ServerException(
            title: 'Connection Problem',
            message: "We couldn't connect right now. Please try again.",
            statusCode: status,
            originalError: error,
          );
      }
    }

    if (error is HttpException) {
      return ServerException(
        title: 'Connection Problem',
        message: "We couldn't connect right now. Please try again.",
        originalError: error,
      );
    }

    if (error is AuthException) {
      if (isConnectivityError(error) || !isSafeUserText(error.message)) {
        return OfflineException(
          title: 'Connection Problem',
          message: "We couldn't connect right now. Please try again.",
          originalError: error,
        );
      }
      return UnauthorizedException(
        title: 'Sign-In Issue',
        message: error.message,
        code: error.statusCode,
        originalError: error,
      );
    }

    final text = error
        .toString()
        .replaceFirst(RegExp(r'^(?:Exception|Bad state):\s*'), '')
        .trim();
    if (isConnectivityError(text)) {
      return OfflineException(
        title: 'Connection Problem',
        message: "We couldn't connect right now. Please try again.",
        originalError: error,
      );
    }

    return ServerException(
      title: 'Something Went Wrong',
      message: isSafeUserText(text)
          ? text
          : 'We encountered a temporary issue. Please try again.',
      originalError: error,
    );
  }

  /// Displays the friendly [AppErrorDialog] modal without raw technical leaks.
  static Future<void> showErrorDialog(
    BuildContext context,
    dynamic error, {
    ErrorUiContext uiContext = ErrorUiContext.general,
    String? operation,
    VoidCallback? onRetry,
    VoidCallback? onDismiss,
  }) async {
    final appEx = parse(error);
    final cleanMsg = friendlyMessage(
      error,
      context: uiContext,
      operation: operation,
    );
    final sanitizedEx = ServerException(
      title: appEx.title,
      message: cleanMsg,
      statusCode: appEx.statusCode,
      code: appEx.code,
      requestId: appEx.requestId,
      originalError: error,
    );
    await AppErrorDialog.show(
      context,
      exception: appEx is UnauthorizedException
          ? UnauthorizedException(
              title: appEx.title,
              message: cleanMsg,
              code: appEx.code,
              requestId: appEx.requestId,
            )
          : (appEx is OfflineException || appEx is NetworkTimeoutException)
          ? OfflineException(
              title: appEx.title,
              message: cleanMsg,
              code: appEx.code,
              requestId: appEx.requestId,
            )
          : sanitizedEx,
      onRetry: onRetry,
      onDismiss: onDismiss,
    );
  }
}
