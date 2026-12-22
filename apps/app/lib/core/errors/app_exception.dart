import 'package:flutter/foundation.dart';

/// Base class for all application-level errors conforming to RFC 7807 Problem Details.
@immutable
abstract class AppException implements Exception {
  final String title;
  final String message;
  final int? statusCode;
  final String? code;
  final String? requestId;
  final dynamic originalError;

  const AppException({
    required this.title,
    required this.message,
    this.statusCode,
    this.code,
    this.requestId,
    this.originalError,
  });

  @override
  String toString() => '$title: $message (code: $code, status: $statusCode, reqId: $requestId)';
}

/// Network timeout or socket latency failure
class NetworkTimeoutException extends AppException {
  const NetworkTimeoutException({
    super.title = 'Connection Timeout',
    super.message = 'The server took too long to respond. Please check your internet connection.',
    super.statusCode,
    super.code = 'TIMEOUT',
    super.requestId,
    super.originalError,
  });
}

/// Device is offline or server host is unreachable
class OfflineException extends AppException {
  const OfflineException({
    super.title = 'No Internet Connection',
    super.message = 'You appear to be offline. Showing cached data where available.',
    super.statusCode,
    super.code = 'OFFLINE',
    super.requestId,
    super.originalError,
  });
}

/// HTTP 401: Invalid, expired, or unsynced authentication token
class UnauthorizedException extends AppException {
  const UnauthorizedException({
    super.title = 'Session Expired',
    super.message = 'Your login session has expired. Please sign in again to continue.',
    super.statusCode = 401,
    super.code = 'UNAUTHORIZED',
    super.requestId,
    super.originalError,
  });
}

/// HTTP 403: Action forbidden or quota exceeded
class ForbiddenException extends AppException {
  const ForbiddenException({
    super.title = 'Access Restricted',
    super.message = 'You do not have permission for this resource or your daily action limit was reached.',
    super.statusCode = 403,
    super.code = 'FORBIDDEN',
    super.requestId,
    super.originalError,
  });
}

/// HTTP 404: Resource or endpoint not found
class ResourceNotFoundException extends AppException {
  const ResourceNotFoundException({
    super.title = 'Resource Not Found',
    super.message = 'The requested profile, brief, or endpoint could not be found.',
    super.statusCode = 404,
    super.code = 'NOT_FOUND',
    super.requestId,
    super.originalError,
  });
}

/// HTTP 409: Identity collision or duplicate record
class ConflictException extends AppException {
  const ConflictException({
    super.title = 'Account / Record Conflict',
    super.message = 'An account or record with these details already exists.',
    super.statusCode = 409,
    super.code = 'CONFLICT',
    super.requestId,
    super.originalError,
  });
}

/// HTTP 500/502/503: Backend server errors
class ServerException extends AppException {
  const ServerException({
    super.title = 'Server Unavailable',
    super.message = 'The server encountered an unexpected error. Your data is safe; please try again shortly.',
    super.statusCode = 500,
    super.code = 'INTERNAL_ERROR',
    super.requestId,
    super.originalError,
  });
}

/// Alias matching standard Clean Architecture `AppFailure` naming.
typedef AppFailure = AppException;

/// HTTP 400 / 422: Validation or payload formatting error
class ValidationException extends AppException {
  const ValidationException({
    super.title = 'Invalid Request',
    super.message = 'Please check the information entered and try again.',
    super.statusCode = 400,
    super.code = 'VALIDATION_ERROR',
    super.requestId,
    super.originalError,
  });
}

/// HTTP 410: Resource expired or permanently closed
class GoneException extends AppException {
  const GoneException({
    super.title = 'Unavailable',
    super.message = 'This item has expired or is no longer available.',
    super.statusCode = 410,
    super.code = 'GONE',
    super.requestId,
    super.originalError,
  });
}

/// Deterministic mapper from RFC 7807 Problem Details & Dio failures to typed [AppFailure].
class AppFailureMapper {
  AppFailureMapper._();

  static AppFailure fromProblemDetails({
    required int? statusCode,
    required String? code,
    required String? detail,
    String? requestId,
    dynamic originalError,
  }) {
    final normalizedCode = (code ?? '').trim().toUpperCase();
    final rawDetail = (detail ?? '').trim();

    switch (normalizedCode) {
      case 'AUTH_INVALID_TOKEN':
      case 'AUTH_TOKEN_EXPIRED':
        return UnauthorizedException(
          message: 'Your session has expired. Please sign in again.',
          statusCode: statusCode ?? 401,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'AUTH_INSUFFICIENT_ROLE':
        return ForbiddenException(
          message:
              'This action is available to Creator, Professional, and Podcaster accounts only.',
          statusCode: statusCode ?? 403,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_SELF_RESPONSE_FORBIDDEN':
        return ForbiddenException(
          message: 'You cannot respond to your own collaboration request.',
          statusCode: statusCode ?? 403,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_MEDIA_NOT_AUTHORIZED':
        return ForbiddenException(
          message:
              'Attachment authorization failed or scan is incomplete. Please re-upload media.',
          statusCode: statusCode ?? 403,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_REQUEST_NOT_FOUND':
        return ResourceNotFoundException(
          message: 'Request unavailable.',
          statusCode: statusCode ?? 404,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_VERSION_CONFLICT':
        return ConflictException(
          title: 'Version Conflict',
          message: 'This request was updated elsewhere — refreshing',
          statusCode: statusCode ?? 409,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_CAPACITY_FILLED':
        return ConflictException(
          title: 'Role Filled',
          message: 'All open slots for this role have been filled.',
          statusCode: statusCode ?? 409,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_INTEREST_ALREADY_EXISTS':
        return ConflictException(
          title: 'Already Responded',
          message: 'You have already responded to this collaboration request.',
          statusCode: statusCode ?? 409,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_REQUEST_CLOSED':
        return ConflictException(
          title: 'Request Closed',
          message: 'This collaboration request is closed and no longer accepting responses.',
          statusCode: statusCode ?? 409,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 'COLLAB_REQUEST_EXPIRED':
        return GoneException(
          message: 'This collaboration request has expired.',
          statusCode: statusCode ?? 410,
          code: normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
    }

    switch (statusCode) {
      case 400:
      case 422:
        return ValidationException(
          message: rawDetail.isNotEmpty
              ? rawDetail
              : 'Please check the information entered and try again.',
          statusCode: statusCode,
          code: normalizedCode.isEmpty ? 'VALIDATION_ERROR' : normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 401:
        return UnauthorizedException(
          message: rawDetail.isNotEmpty
              ? rawDetail
              : 'Your login session has expired. Please sign in again.',
          code: normalizedCode.isEmpty ? 'UNAUTHORIZED' : normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 403:
        return ForbiddenException(
          message: rawDetail.isNotEmpty
              ? rawDetail
              : 'You do not have permission for this action.',
          code: normalizedCode.isEmpty ? 'FORBIDDEN' : normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 404:
        return ResourceNotFoundException(
          message: rawDetail.isNotEmpty
              ? rawDetail
              : 'The requested resource could not be found.',
          code: normalizedCode.isEmpty ? 'NOT_FOUND' : normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 409:
        return ConflictException(
          message: rawDetail.isNotEmpty
              ? rawDetail
              : 'This record was modified concurrently.',
          code: normalizedCode.isEmpty ? 'CONFLICT' : normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      case 410:
        return GoneException(
          message: rawDetail.isNotEmpty
              ? rawDetail
              : 'This item has expired or is no longer available.',
          code: normalizedCode.isEmpty ? 'GONE' : normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
      default:
        return ServerException(
          statusCode: statusCode ?? 500,
          code: normalizedCode.isEmpty ? 'INTERNAL_ERROR' : normalizedCode,
          requestId: requestId,
          originalError: originalError,
        );
    }
  }
}

