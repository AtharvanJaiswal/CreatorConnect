import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../../../../core/config/env_config.dart';
import '../../../../core/errors/app_exception.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/settings_entities.dart';

class EscrowLiabilityConflictException extends AppException {
  final int activeAssignmentsCount;
  final int totalEscrowLocked;

  const EscrowLiabilityConflictException({
    super.title = 'Cannot Delete Account',
    super.message =
        'You have active assignments with funds locked in escrow. All assignments must be completed or closed before account termination.',
    super.statusCode = 409,
    super.code = 'ESCROW_LIABILITY_ACTIVE',
    this.activeAssignmentsCount = 1,
    this.totalEscrowLocked = 12000,
  });
}

class SettingsRemoteDataSource {
  static const Duration _timeout = Duration(seconds: 12);
  final http.Client _client;

  SettingsRemoteDataSource({http.Client? client}) : _client = client ?? http.Client();

  Future<http.Response> _send(
    Future<http.Response> Function(Map<String, String> headers) requestFn,
  ) async {
    var headers = await ApiClient.buildHeaders();
    var res = await requestFn(headers).timeout(_timeout);
    if (res.statusCode == 401) {
      final refreshedToken = await ApiClient.refreshSessionSingleFlight();
      if (refreshedToken != null && refreshedToken.isNotEmpty) {
        headers = await ApiClient.buildHeaders(refreshedToken);
        res = await requestFn(headers).timeout(_timeout);
      }
    }
    return res;
  }

  Uri _uri(String path, [Map<String, dynamic>? queryParams]) {
    final baseUri = EnvironmentConfig.normalizeApiUri(path);
    if (queryParams != null && queryParams.isNotEmpty) {
      return baseUri.replace(
        queryParameters: queryParams.map((k, v) => MapEntry(k, v.toString())),
      );
    }
    return baseUri;
  }

  void _handleHttpError(http.Response res, String context) {
    if (res.statusCode >= 200 && res.statusCode < 300) return;

    String title = 'Request Failed';
    String message = 'Server returned status ${res.statusCode}';
    String? code;

    try {
      final body = jsonDecode(res.body);
      if (body is Map<String, dynamic>) {
        title = body['title'] as String? ?? title;
        message = body['detail'] as String? ?? body['message'] as String? ?? message;
        code = body['code'] as String?;

        if (code == 'ESCROW_LIABILITY_ACTIVE' ||
            message.toLowerCase().contains('escrow') ||
            message.toLowerCase().contains('active assignment')) {
          throw const EscrowLiabilityConflictException();
        }
      }
    } catch (e) {
      if (e is EscrowLiabilityConflictException) rethrow;
    }

    if (res.statusCode == 401) {
      throw UnauthorizedException(
        title: 'Authentication Required',
        message: message,
      );
    }

    throw ServerException(
      title: title,
      message: message,
      statusCode: res.statusCode,
      code: code,
    );
  }

  // ---------------------------------------------------------------------------
  // Blocked Users
  // ---------------------------------------------------------------------------
  Future<List<BlockedUserModel>> getBlockedUsers() async {
    final res = await _send(
      (headers) => _client.get(_uri('/api/v1/blocks', {'limit': 100}), headers: headers),
    );
    _handleHttpError(res, 'getBlockedUsers');

    final data = jsonDecode(res.body);
    final items = (data['items'] as List<dynamic>?) ?? [];
    return items.map((e) => BlockedUserModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  // ---------------------------------------------------------------------------
  // Messaging Privacy Settings (0019: /api/v1/users/me/messaging-privacy)
  // ---------------------------------------------------------------------------
  Future<Map<String, dynamic>?> getMessagingPrivacy() async {
    final res = await _send(
      (headers) => _client.get(_uri('/api/v1/users/me/messaging-privacy'), headers: headers),
    );
    if (res.statusCode == 404) return null;
    _handleHttpError(res, 'getMessagingPrivacy');
    final decoded = jsonDecode(res.body);
    return decoded is Map ? Map<String, dynamic>.from(decoded) : null;
  }

  Future<Map<String, dynamic>?> updateMessagingPrivacy({
    bool? showOnlineStatus,
    bool? readReceiptsEnabled,
  }) async {
    final body = jsonEncode({
      if (showOnlineStatus != null) 'showOnlineStatus': showOnlineStatus,
      if (readReceiptsEnabled != null)
        'readReceiptsEnabled': readReceiptsEnabled,
    });
    final res = await _send(
      (headers) => _client.patch(
        _uri('/api/v1/users/me/messaging-privacy'),
        headers: headers,
        body: body,
      ),
    );
    _handleHttpError(res, 'updateMessagingPrivacy');
    final decoded = jsonDecode(res.body);
    return decoded is Map ? Map<String, dynamic>.from(decoded) : null;
  }

  Future<void> unblockUser(String blockIdOrUserId) async {
    final res = await _send(
      (headers) => _client.delete(_uri('/api/v1/blocks/$blockIdOrUserId'), headers: headers),
    );
    _handleHttpError(res, 'unblockUser');
  }

  Future<BlockedUserModel> blockUser({required String targetUserId, String? reason}) async {
    final body = jsonEncode({
      'targetUserId': targetUserId,
      if (reason != null && reason.isNotEmpty) 'reason': reason,
    });
    final res = await _send(
      (headers) => _client.post(_uri('/api/v1/blocks'), headers: headers, body: body),
    );
    _handleHttpError(res, 'blockUser');

    final data = jsonDecode(res.body);
    return BlockedUserModel.fromJson(data as Map<String, dynamic>);
  }

  // ---------------------------------------------------------------------------
  // Notification Preferences
  // ---------------------------------------------------------------------------
  Future<NotificationPreferenceSetting> getNotificationPreferences() async {
    final res = await _send(
      (headers) => _client.get(_uri('/api/v1/notification-preferences'), headers: headers),
    );
    _handleHttpError(res, 'getNotificationPreferences');

    final data = jsonDecode(res.body);
    final items = (data['items'] as List<dynamic>?) ?? [];
    return NotificationPreferenceSetting.fromApiList(items);
  }

  Future<void> updateNotificationPreferences(NotificationPreferenceSetting preferences) async {
    final body = jsonEncode({
      'preferences': preferences.toApiUpdateItems(),
    });
    final res = await _send(
      (headers) => _client.put(_uri('/api/v1/notification-preferences'), headers: headers, body: body),
    );
    _handleHttpError(res, 'updateNotificationPreferences');
  }

  // ---------------------------------------------------------------------------
  // Support Tickets
  // ---------------------------------------------------------------------------
  Future<SupportTicketModel> createSupportTicket({
    required SupportCategory category,
    required String subject,
    required String description,
    String? linkedAssignmentId,
    int? escrowAmount,
  }) async {
    final trimmedAssignmentId = linkedAssignmentId?.trim();
    final validAssignmentId = isValidSupportUuid(trimmedAssignmentId)
        ? trimmedAssignmentId
        : null;
    final payload = <String, dynamic>{
      'category': category.apiValue,
      'subject': subject,
      'description': description,
      if (validAssignmentId != null) 'linkedAssignmentId': validAssignmentId,
      if (escrowAmount != null && escrowAmount > 0)
        'escrowAmount': escrowAmount,
    };
    final res = await _send(
      (headers) => _client.post(_uri('/api/v1/support/tickets'), headers: headers, body: jsonEncode(payload)),
    );
    _handleHttpError(res, 'createSupportTicket');

    final data = jsonDecode(res.body);
    return SupportTicketModel.fromJson(data as Map<String, dynamic>);
  }

  Future<List<SupportTicketModel>> getMyTickets() async {
    final res = await _send(
      (headers) => _client.get(_uri('/api/v1/support/tickets'), headers: headers),
    );
    _handleHttpError(res, 'getMyTickets');

    final data = jsonDecode(res.body);
    final items = (data['items'] as List<dynamic>?) ?? [];
    return items.map((e) => SupportTicketModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<SupportTicketModel> getSupportTicket(String ticketIdOrNumber) async {
    final encoded = Uri.encodeComponent(ticketIdOrNumber.trim());
    final res = await _send(
      (headers) => _client.get(_uri('/api/v1/support/tickets/$encoded'), headers: headers),
    );
    _handleHttpError(res, 'getSupportTicket');

    final data = jsonDecode(res.body);
    return SupportTicketModel.fromJson(data as Map<String, dynamic>);
  }

  Future<List<SupportTicketMessageModel>> getTicketMessages(String ticketId) async {
    final encoded = Uri.encodeComponent(ticketId.trim());
    final res = await _send(
      (headers) => _client.get(_uri('/api/v1/support/tickets/$encoded/messages'), headers: headers),
    );
    _handleHttpError(res, 'getTicketMessages');

    final data = jsonDecode(res.body);
    final items = (data['items'] as List<dynamic>?) ?? [];
    return items
        .whereType<Map<String, dynamic>>()
        .map(SupportTicketMessageModel.fromJson)
        .toList();
  }

  Future<SupportTicketMessageModel> sendTicketMessage({
    required String ticketId,
    required String body,
    String? mediaAssetId,
    String? attachmentName,
    String? attachmentSize,
    String? attachmentType,
  }) async {
    final encoded = Uri.encodeComponent(ticketId.trim());
    final payload = <String, dynamic>{
      'body': body,
      if (mediaAssetId != null && mediaAssetId.isNotEmpty)
        'mediaAssetId': mediaAssetId,
      if (attachmentName != null && attachmentName.isNotEmpty)
        'attachmentName': attachmentName,
      if (attachmentSize != null && attachmentSize.isNotEmpty)
        'attachmentSize': attachmentSize,
      if (attachmentType != null && attachmentType.isNotEmpty)
        'attachmentType': attachmentType,
    };
    final res = await _send(
      (headers) => _client.post(
        _uri('/api/v1/support/tickets/$encoded/messages'),
        headers: headers,
        body: jsonEncode(payload),
      ),
    );
    _handleHttpError(res, 'sendTicketMessage');

    final data = jsonDecode(res.body);
    return SupportTicketMessageModel.fromJson(data as Map<String, dynamic>);
  }

  // ---------------------------------------------------------------------------
  // Account Lifecycle & Erasure
  // ---------------------------------------------------------------------------
  Future<void> deactivateAccount({String? reason}) async {
    final body = jsonEncode({
      if (reason != null && reason.isNotEmpty) 'reason': reason,
      'confirmation': true,
    });
    final res = await _send(
      (headers) => _client.post(_uri('/api/v1/users/me/deactivate'), headers: headers, body: body),
    );
    _handleHttpError(res, 'deactivateAccount');
  }

  Future<void> reactivateAccount() async {
    final body = jsonEncode({'confirmation': true});
    final res = await _send(
      (headers) => _client.post(_uri('/api/v1/users/me/reactivate'), headers: headers, body: body),
    );
    _handleHttpError(res, 'reactivateAccount');
  }

  Future<ErasureRequestStatusModel> requestAccountErasure({String? reason}) async {
    final body = jsonEncode({
      if (reason != null && reason.isNotEmpty) 'reason': reason,
    });
    final res = await _send(
      (headers) => _client.post(_uri('/api/v1/privacy/erasure-request'), headers: headers, body: body),
    );
    _handleHttpError(res, 'requestAccountErasure');

    final data = jsonDecode(res.body);
    return ErasureRequestStatusModel.fromJson(data as Map<String, dynamic>);
  }

  Future<ErasureRequestStatusModel?> getErasureStatus() async {
    try {
      final res = await _send(
        (headers) => _client.get(_uri('/api/v1/privacy/erasure-request/status'), headers: headers),
      );
      if (res.statusCode == 404) return null;
      _handleHttpError(res, 'getErasureStatus');

      final data = jsonDecode(res.body);
      return ErasureRequestStatusModel.fromJson(data as Map<String, dynamic>);
    } catch (e) {
      debugPrint('No active erasure request found: $e');
      return null;
    }
  }

  Future<void> confirmErasure(String confirmationCode) async {
    final body = jsonEncode({'confirmationCode': confirmationCode});
    final res = await _send(
      (headers) => _client.post(_uri('/api/v1/privacy/erasure-request/confirm'), headers: headers, body: body),
    );
    _handleHttpError(res, 'confirmErasure');
  }

  Future<void> cancelErasure(String reason) async {
    final body = jsonEncode({'reason': reason});
    final res = await _send(
      (headers) => _client.post(_uri('/api/v1/privacy/erasure-request/cancel'), headers: headers, body: body),
    );
    _handleHttpError(res, 'cancelErasure');
  }
}
