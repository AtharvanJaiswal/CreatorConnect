import 'dart:async';
import 'dart:io';
import 'dart:math';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/network/api_client.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../profile/domain/services/avatar_image_preprocessor.dart';
import '../../domain/entities/chat_entities.dart';

String _generateUuidV4() {
  final rng = Random();
  final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // RFC 4122 version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}

bool _isUuid(String id) {
  final reg = RegExp(
    r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
  );
  return reg.hasMatch(id.trim());
}

/// Typed API exception mapping RFC 7807 / domain error codes cleanly without raw leaks.
class ChatApiException implements Exception {
  final int statusCode;
  final String code;
  final String message;

  const ChatApiException({
    required this.statusCode,
    required this.code,
    required this.message,
  });

  bool get isRequestPending => code == 'CHAT_REQUEST_PENDING';
  bool get isRequestDeclined => code == 'CHAT_REQUEST_DECLINED';
  bool get isUserBlocked => code == 'USER_BLOCKED';
  bool get isDuplicateClientMessageId => code == 'DUPLICATE_CLIENT_MESSAGE_ID';
  bool get isRateLimited => statusCode == 429 || code == 'RATE_LIMITED';

  @override
  String toString() => message;
}

class ChatRemoteDataSource {
  final Dio _dio;
  final Dio _uploadDio;

  ChatRemoteDataSource({Dio? dio, Dio? uploadDio})
      : _dio = dio ?? ApiClient.createDio(),
        _uploadDio = uploadDio ?? Dio();

  Future<String> _resolveCurrentUserId() async {
    try {
      final cachedBackendId =
          await AuthLocalDataSource().getAuthoritativeBackendUserId();
      if (cachedBackendId != null && cachedBackendId.isNotEmpty) {
        return cachedBackendId;
      }
      final token = await ApiClient.getValidAccessToken();
      if (token != null && token.isNotEmpty) {
        final res = await _dio.get('/api/v1/users/me');
        if (res.statusCode == 200 && res.data != null) {
          final data = res.data;
          final id = (data is Map ? (data['id'] ?? data['user']?['id']) : null)
              ?.toString();
          if (id != null && id.isNotEmpty) {
            await AuthLocalDataSource().saveCurrentUserId(id);
            return id;
          }
        }
      }
      final cachedId = await AuthLocalDataSource().getCurrentUserId();
      if (cachedId != null && cachedId.isNotEmpty) {
        return cachedId;
      }
    } catch (_) {}
    try {
      return Supabase.instance.client.auth.currentUser?.id ?? '';
    } catch (_) {
      return '';
    }
  }

  ChatApiException _mapDioError(DioException e, {String fallback = 'Request failed'}) {
    final status = e.response?.statusCode ?? 0;
    final data = e.response?.data;
    String code = '';
    String detail = fallback;

    if (data is Map) {
      code = (data['code'] ?? data['errorCode'] ?? '').toString().toUpperCase();
      detail = (data['detail'] ?? data['message'] ?? data['title'] ?? fallback)
          .toString();
    }

    switch (code) {
      case 'USER_BLOCKED':
        detail = 'Messaging is unavailable because one of you has blocked the other.';
        break;
      case 'CHAT_REQUEST_PENDING':
        if (!detail.toLowerCase().contains('accept')) {
          detail =
              'You have already sent your introduction message. Wait for the recipient to accept.';
        }
        break;
      case 'CHAT_REQUEST_DECLINED':
        detail = 'This chat request was declined and cannot receive new messages.';
        break;
      case 'DUPLICATE_CLIENT_MESSAGE_ID':
        detail = 'A different message was already sent with that delivery identifier.';
        break;
      case 'ATTACHMENT_NOT_ACTIVE':
        detail = 'Attachment is still scanning or failed safety checks.';
        break;
    }

    if (status == 429) {
      code = code.isEmpty ? 'RATE_LIMITED' : code;
      detail = 'You are sending requests too quickly. Please wait a moment and try again.';
    }

    return ChatApiException(
      statusCode: status,
      code: code.isEmpty ? 'HTTP_$status' : code,
      message: detail,
    );
  }

  // ---------------------------------------------------------------------------
  // 1. Fetch Conversations (SCR-E01, SCR-E02) — `bucket=inbox|requests|all`
  // ---------------------------------------------------------------------------

  Future<PagedChatResult<ConversationItem>> getConversationsPage({
    ChatTab tab = ChatTab.primary,
    String? cursor,
    int limit = 20,
    String? query,
  }) async {
    try {
      final response = await _dio.get(
        '/api/v1/conversations',
        queryParameters: {
          'bucket': tab == ChatTab.requests ? 'requests' : 'inbox',
          'limit': limit,
          if (cursor != null && cursor.trim().isNotEmpty)
            'cursor': cursor.trim(),
        },
      );

      if (response.statusCode == 200 && response.data != null) {
        final data = response.data;
        final rawList =
            (data is List
                    ? data
                    : (data is Map && data['items'] is List
                        ? data['items']
                        : []))
                as List<dynamic>;
        final nextCursor = data is Map ? data['nextCursor'] as String? : null;
        final hasMore = data is Map ? (data['hasMore'] as bool? ?? false) : false;

        final currentUserId = await _resolveCurrentUserId();
        final parsed = rawList
            .whereType<Map>()
            .map(
              (e) => ConversationItem.fromJson(
                Map<String, dynamic>.from(e),
                currentUserId: currentUserId,
              ),
            )
            .toList();

        final filtered = _filterConversations(parsed, tab: tab, query: query);
        return PagedChatResult(
          items: filtered,
          nextCursor: nextCursor,
          hasMore: hasMore,
        );
      }
      return const PagedChatResult(items: []);
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Unable to load conversations.');
    }
  }

  Future<List<ConversationItem>> getConversations({
    ChatTab tab = ChatTab.primary,
    String? query,
  }) async {
    final page = await getConversationsPage(tab: tab, query: query);
    return page.items;
  }

  List<ConversationItem> _filterConversations(
    List<ConversationItem> items, {
    required ChatTab tab,
    String? query,
  }) {
    var filtered = items.where((conv) {
      if (conv.isBlocked) return false;
      if (tab == ChatTab.primary) {
        return !conv.isPendingRequest;
      } else {
        return conv.isPendingRequest;
      }
    }).toList();

    if (query != null && query.trim().isNotEmpty) {
      final q = query.toLowerCase().trim();
      filtered = filtered.where((conv) {
        return conv.peerName.toLowerCase().contains(q) ||
            conv.peerHandle.toLowerCase().contains(q) ||
            conv.lastMessage.toLowerCase().contains(q);
      }).toList();
    }

    return filtered;
  }

  // ---------------------------------------------------------------------------
  // 1b. Create or Retrieve Direct Conversation
  // ---------------------------------------------------------------------------

  Future<ConversationItem> createOrGetDirectConversation(
    String recipientId, {
    String? assignmentId,
    String? applicationId,
  }) async {
    try {
      final response = await _dio.post(
        '/api/v1/conversations',
        data: {
          'recipientId': recipientId,
          if (assignmentId != null && _isUuid(assignmentId))
            'assignmentId': assignmentId,
          if (applicationId != null && _isUuid(applicationId))
            'applicationId': applicationId,
        },
      );
      if ((response.statusCode == 200 || response.statusCode == 201) &&
          response.data != null) {
        final currentUserId = await _resolveCurrentUserId();
        return ConversationItem.fromJson(
          Map<String, dynamic>.from(response.data as Map),
          currentUserId: currentUserId,
        );
      }
      throw const ChatApiException(
        statusCode: 500,
        code: 'CONVERSATION_CREATE_FAILED',
        message: 'Could not open direct conversation.',
      );
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Could not start conversation.');
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Fetch Single Conversation
  // ---------------------------------------------------------------------------

  Future<ConversationItem?> getConversation(String conversationId) async {
    if (!_isUuid(conversationId)) return null;
    try {
      final response = await _dio.get('/api/v1/conversations/$conversationId');
      if (response.statusCode == 200 && response.data != null) {
        final currentUserId = await _resolveCurrentUserId();
        return ConversationItem.fromJson(
          Map<String, dynamic>.from(response.data as Map),
          currentUserId: currentUserId,
        );
      }
      return null;
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      throw _mapDioError(e, fallback: 'Could not load conversation details.');
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Message History (SCR-E04, SCR-E05, SCR-E06)
  // ---------------------------------------------------------------------------

  Future<PagedChatResult<ChatMessage>> getMessagesPage(
    String conversationId, {
    String? cursor,
    int limit = 50,
    String direction = 'prev',
    String? currentUserId,
    String? peerId,
    String? peerName,
    String? peerAvatar,
  }) async {
    if (!_isUuid(conversationId)) {
      return const PagedChatResult(items: []);
    }
    try {
      final response = await _dio.get(
        '/api/v1/conversations/$conversationId/messages',
        queryParameters: {
          'limit': limit,
          'direction': direction,
          if (cursor != null && cursor.trim().isNotEmpty)
            'cursor': cursor.trim(),
        },
      );
      if (response.statusCode == 200 && response.data != null) {
        final data = response.data;
        final list =
            (data is List
                    ? data
                    : (data is Map && data['items'] is List
                        ? data['items']
                        : []))
                as List<dynamic>;
        final nextCursor = data is Map ? data['nextCursor'] as String? : null;
        final hasMore = data is Map ? (data['hasMore'] as bool? ?? false) : false;

        final effectiveUid = currentUserId ?? await _resolveCurrentUserId();
        final messages = list
            .whereType<Map>()
            .map(
              (e) => ChatMessage.fromJson(
                Map<String, dynamic>.from(e),
                currentUserId: effectiveUid,
                peerId: peerId ?? '',
                peerName: peerName ?? '',
                peerAvatar: peerAvatar ?? '',
              ),
            )
            .toList();

        messages.sort(ChatMessage.compareMessages);
        return PagedChatResult(
          items: messages,
          nextCursor: nextCursor,
          hasMore: hasMore,
        );
      }
      return const PagedChatResult(items: []);
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Unable to load message history.');
    }
  }

  Future<List<ChatMessage>> getMessages(
    String conversationId, {
    String? currentUserId,
    String? peerId,
    String? peerName,
    String? peerAvatar,
  }) async {
    final page = await getMessagesPage(
      conversationId,
      currentUserId: currentUserId,
      peerId: peerId,
      peerName: peerName,
      peerAvatar: peerAvatar,
    );
    return page.items;
  }

  // ---------------------------------------------------------------------------
  // 4. Send Message (SCR-E04, SCR-E06) — Idempotent 200 / 201 support
  // ---------------------------------------------------------------------------

  Future<ChatMessage> sendMessage(
    String conversationId,
    String text, {
    String? clientMessageId,
    MessageAttachment? attachment,
    List<MessageAttachment>? attachments,
  }) async {
    final cId = clientMessageId ?? _generateUuidV4();
    final currentUserId = await _resolveCurrentUserId();

    if (!_isUuid(conversationId)) {
      throw ArgumentError('Invalid conversation UUID: $conversationId');
    }

    final effectiveAttachments = <MessageAttachment>[
      if (attachments != null) ...attachments
      else if (attachment != null) attachment,
    ];
    final assetIds = effectiveAttachments
        .map((a) => a.mediaAssetId ?? a.id)
        .where((id) => _isUuid(id))
        .toList();

    final trimmedText = text.trim();
    if (trimmedText.isEmpty && assetIds.isEmpty) {
      throw ArgumentError('Message content or attachment is required.');
    }

    try {
      final response = await _dio.post(
        '/api/v1/conversations/$conversationId/messages',
        data: {
          'clientMessageId': cId,
          if (trimmedText.isNotEmpty) 'content': trimmedText,
          if (trimmedText.isEmpty && assetIds.isNotEmpty) 'content': '',
          if (assetIds.isNotEmpty) 'mediaAssetIds': assetIds,
        },
        options: Options(headers: {'Idempotency-Key': cId}),
      );

      if ((response.statusCode == 200 || response.statusCode == 201) &&
          response.data != null) {
        final json = Map<String, dynamic>.from(response.data as Map);
        json['isMe'] = true;
        return ChatMessage.fromJson(json, currentUserId: currentUserId);
      }

      throw ChatApiException(
        statusCode: response.statusCode ?? 500,
        code: 'SEND_FAILED',
        message: 'Failed to send message.',
      );
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Failed to send message.');
    }
  }

  // ---------------------------------------------------------------------------
  // 4b. Edit Message
  // ---------------------------------------------------------------------------

  Future<ChatMessage> editMessage(
    String conversationId,
    String messageId,
    String content,
  ) async {
    final currentUserId = await _resolveCurrentUserId();
    try {
      final response = await _dio.patch(
        '/api/v1/conversations/$conversationId/messages/$messageId',
        data: {'content': content.trim()},
      );

      if (response.statusCode == 200 && response.data != null) {
        final json = Map<String, dynamic>.from(response.data as Map);
        json['isMe'] = true;
        return ChatMessage.fromJson(json, currentUserId: currentUserId);
      }

      throw ChatApiException(
        statusCode: response.statusCode ?? 500,
        code: 'EDIT_FAILED',
        message: 'Failed to edit message.',
      );
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Failed to edit message.');
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Read & Delivery Receipts (SCR-E04)
  // ---------------------------------------------------------------------------

  Future<void> markConversationRead(
    String conversationId, {
    required String sequence,
  }) async {
    if (!_isUuid(conversationId) || sequence.trim().isEmpty) return;
    await _dio.post(
      '/api/v1/conversations/$conversationId/read',
      data: {'sequence': sequence},
    );
  }

  Future<void> markConversationDelivered(
    String conversationId, {
    required String sequence,
  }) async {
    if (!_isUuid(conversationId) || sequence.trim().isEmpty) return;
    await _dio.post(
      '/api/v1/conversations/$conversationId/delivered',
      data: {'sequence': sequence},
    );
  }

  // ---------------------------------------------------------------------------
  // 6. Chat Requests (Unified Direct Conversations on `origin/dev` 0019)
  // ---------------------------------------------------------------------------

  Future<String> acceptRequest(String conversationId) async {
    try {
      final response = await _dio.post(
        '/api/v1/conversations/$conversationId/accept',
      );
      if (response.statusCode == 200 && response.data != null) {
        final data = response.data as Map<String, dynamic>;
        final conv = data['conversation'] as Map<String, dynamic>?;
        final id = (data['id'] ?? conv?['id'] ?? conversationId).toString();
        return id;
      }
      throw const ChatApiException(
        statusCode: 500,
        code: 'ACCEPT_FAILED',
        message: 'Failed to accept chat request.',
      );
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Failed to accept chat request.');
    }
  }

  Future<void> declineRequest(
    String conversationId, {
    String? reason,
    bool block = false,
  }) async {
    try {
      final response = await _dio.post(
        '/api/v1/conversations/$conversationId/decline',
        data: {
          if (reason != null && reason.trim().isNotEmpty)
            'reason': reason.trim(),
          if (block) 'block': true,
        },
      );
      if (response.statusCode != 200) {
        throw const ChatApiException(
          statusCode: 500,
          code: 'DECLINE_FAILED',
          message: 'Failed to decline chat request.',
        );
      }
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Failed to decline chat request.');
    }
  }

  Future<MessageRequestItem> getRequestDetails(String conversationId) async {
    final conv = await getConversation(conversationId);
    if (conv == null) {
      throw const ChatApiException(
        statusCode: 404,
        code: 'NOT_FOUND',
        message: 'Chat request not found.',
      );
    }
    final currentUserId = await _resolveCurrentUserId();
    final isOutgoing = conv.isInitiatedBy(currentUserId);
    return MessageRequestItem(
      id: conv.id,
      conversationId: conv.id,
      senderId: isOutgoing ? currentUserId : conv.peerId,
      recipientId: isOutgoing ? conv.peerId : currentUserId,
      initialMessage: conv.lastMessage,
      status: conv.requestStatus == ConversationRequestStatus.accepted
          ? 'ACCEPTED'
          : (conv.requestStatus == ConversationRequestStatus.declined
              ? 'DECLINED'
              : 'PENDING'),
      createdAt: conv.lastMessageAt,
      respondedAt: conv.respondedAt,
      senderName: conv.peerName,
      senderAvatar: conv.peerAvatar,
      senderRole: conv.peerRole,
      location: conv.location,
      isVerified: conv.isPeerVerified,
      followers: conv.followers,
    );
  }

  Future<List<Map<String, dynamic>>> searchRecipients(
    String query, {
    int limit = 20,
  }) async {
    final trimmed = query.trim();
    if (trimmed.isEmpty) return [];

    try {
      final response = await _dio.get(
        '/api/v1/conversations/recipients',
        queryParameters: {'query': trimmed, 'limit': limit.clamp(1, 50)},
      );

      if (response.statusCode == 200 && response.data != null) {
        final currentUserId = await _resolveCurrentUserId();
        final data = response.data;
        final list =
            (data is List
                    ? data
                    : (data is Map && data['items'] is List
                        ? data['items']
                        : []))
                as List<dynamic>;
        return list
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .where((item) => item['id']?.toString() != currentUserId)
            .toList();
      }
      return [];
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Unable to search recipients.');
    }
  }

  /// Creates or retrieves the direct conversation and sends the 1st introduction message.
  Future<MessageRequestItem> createMessageRequest({
    required String recipientId,
    required String initialMessage,
  }) async {
    final trimmed = initialMessage.trim();
    if (trimmed.isEmpty || trimmed.length > 500) {
      throw ArgumentError(
        'Introductory message must be between 1 and 500 characters.',
      );
    }

    final currentUserId = await _resolveCurrentUserId();
    final conv = await createOrGetDirectConversation(recipientId);

    if (conv.isDeclined) {
      throw const ChatApiException(
        statusCode: 403,
        code: 'CHAT_REQUEST_DECLINED',
        message: 'This user has declined your previous chat request.',
      );
    }

    if (conv.isPendingRequest &&
        conv.isInitiatedBy(currentUserId) &&
        conv.requestMessageCount >= 1) {
      throw const ChatApiException(
        statusCode: 403,
        code: 'CHAT_REQUEST_PENDING',
        message:
            'You already sent an initial request message. Wait for the recipient to accept.',
      );
    }

    final msg = await sendMessage(conv.id, trimmed);

    return MessageRequestItem(
      id: conv.id,
      conversationId: conv.id,
      senderId: currentUserId,
      recipientId: recipientId,
      initialMessage: msg.text,
      status: conv.isAccepted ? 'ACCEPTED' : 'PENDING',
      createdAt: msg.timestamp,
      senderName: conv.peerName,
      senderAvatar: conv.peerAvatar,
      senderRole: conv.peerRole,
      location: conv.location,
      isVerified: conv.isPeerVerified,
      followers: conv.followers,
    );
  }

  Future<List<MessageRequestItem>> getMessageRequests({
    String direction = 'incoming',
    String status = 'PENDING',
  }) async {
    final currentUserId = await _resolveCurrentUserId();
    final page = await getConversationsPage(tab: ChatTab.requests, limit: 50);
    return page.items
        .where((conv) {
          final isOutgoing = conv.isInitiatedBy(currentUserId);
          return direction == 'outgoing' ? isOutgoing : !isOutgoing;
        })
        .map(
          (conv) => MessageRequestItem(
            id: conv.id,
            conversationId: conv.id,
            senderId: conv.isInitiatedBy(currentUserId)
                ? currentUserId
                : conv.peerId,
            recipientId: conv.isInitiatedBy(currentUserId)
                ? conv.peerId
                : currentUserId,
            initialMessage: conv.lastMessage,
            status: conv.isAccepted ? 'ACCEPTED' : 'PENDING',
            createdAt: conv.lastMessageAt,
            respondedAt: conv.respondedAt,
            senderName: conv.peerName,
            senderAvatar: conv.peerAvatar,
            senderRole: conv.peerRole,
            location: conv.location,
            isVerified: conv.isPeerVerified,
            followers: conv.followers,
          ),
        )
        .toList();
  }

  Future<void> cancelMessageRequest(String requestId) async {
    // Decline with optional cleanup is recipient-only; sender cancellation
    // isn't exposed separately in 0019 unified direct requests.
    throw const ChatApiException(
      statusCode: 400,
      code: 'UNSUPPORTED_ACTION',
      message: 'Pending requests remain awaiting recipient review.',
    );
  }

  // ---------------------------------------------------------------------------
  // 7. Presence (Bulk REST)
  // ---------------------------------------------------------------------------

  Future<List<PeerPresence>> getBulkPresence(List<String> userIds) async {
    final uniqueIds =
        userIds.where(_isUuid).toSet().toList(growable: false);
    if (uniqueIds.isEmpty) return const [];

    final results = <PeerPresence>[];
    for (var i = 0; i < uniqueIds.length; i += 50) {
      final chunk = uniqueIds.sublist(i, min(i + 50, uniqueIds.length));
      try {
        final response = await _dio.get(
          '/api/v1/presence',
          queryParameters: {'userIds': chunk.join(',')},
        );
        if (response.statusCode == 200 && response.data is Map) {
          final items = (response.data['items'] as List?) ?? const [];
          for (final item in items.whereType<Map>()) {
            results.add(
              PeerPresence.fromJson(Map<String, dynamic>.from(item)),
            );
          }
        }
      } catch (_) {}
    }
    return results;
  }

  // ---------------------------------------------------------------------------
  // 8. Delete Message (DLG-E09)
  // ---------------------------------------------------------------------------

  Future<void> deleteMessage(
    String conversationId,
    String messageId, {
    required bool forEveryone,
  }) async {
    if (forEveryone && _isUuid(conversationId) && _isUuid(messageId)) {
      try {
        await _dio.delete(
          '/api/v1/conversations/$conversationId/messages/$messageId',
        );
      } on DioException catch (e) {
        throw _mapDioError(e, fallback: 'Unable to delete message.');
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 9. Block & Unblock User (DLG-E10, 0020)
  // ---------------------------------------------------------------------------

  Future<void> blockUser(String targetUserId, {String? reason}) async {
    try {
      await _dio.post(
        '/api/v1/blocks',
        data: {
          'targetUserId': targetUserId,
          if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
        },
      );
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Unable to block user.');
    }
  }

  Future<void> unblockUser(String targetUserIdOrBlockId) async {
    try {
      await _dio.delete('/api/v1/blocks/$targetUserIdOrBlockId');
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Unable to unblock user.');
    }
  }

  // ---------------------------------------------------------------------------
  // 10. Report User / Message (DLG-E11, 0020)
  // ---------------------------------------------------------------------------

  Future<void> reportUser({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
    String targetType = 'USER',
    bool blockUser = false,
  }) async {
    final category = _resolveReportCategory(reason);
    final rawDetails = (details ?? '').trim();
    final baseText = rawDetails.isNotEmpty ? rawDetails : reason.trim();
    final safeDetails =
        baseText.length >= 10
            ? baseText
            : '$baseText (reported in chat)'.padRight(10, '.');

    try {
      await _dio.post(
        '/api/v1/reports',
        data: {
          'targetId': targetUserId,
          'targetType': targetType,
          'category': category,
          'details': safeDetails,
          if (conversationId != null && _isUuid(conversationId))
            'conversationId': conversationId,
          if (blockUser) 'blockUser': true,
        },
      );
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Unable to submit report.');
    }
  }

  String _resolveReportCategory(String reason) {
    final lower = reason.toLowerCase();
    if (lower.contains('payment') ||
        lower.contains('scam') ||
        lower.contains('off-platform')) {
      return 'SCAM';
    } else if (lower.contains('harass') || lower.contains('abusive')) {
      return 'HARASSMENT';
    } else if (lower.contains('abuse')) {
      return 'ABUSE';
    } else if (lower.contains('spam') || lower.contains('advertising')) {
      return 'SPAM';
    } else if (lower.contains('inappropriate') ||
        lower.contains('copyright') ||
        lower.contains('media')) {
      return 'INAPPROPRIATE_CONTENT';
    } else if (lower.contains('file') ||
        lower.contains('malicious') ||
        lower.contains('virus')) {
      return 'MALICIOUS_FILE';
    }
    return 'OTHER';
  }

  // ---------------------------------------------------------------------------
  // 10b. Attachment Download Presigned URL (SCR-E07)
  // ---------------------------------------------------------------------------

  Future<String?> getAttachmentDownloadUrl({
    required String conversationId,
    required String attachmentId,
  }) async {
    try {
      final response = await _dio.get(
        '/api/v1/conversations/$conversationId/attachments/$attachmentId/download',
      );
      if (response.statusCode == 200 && response.data != null) {
        return response.data['downloadUrl'] as String?;
      }
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Unable to authorize attachment download.');
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // 11. Attachment Upload + Async Processing / Compression Polling (0020)
  // ---------------------------------------------------------------------------

  Future<MessageAttachment> uploadAttachment(
    String filePath,
    AttachmentType type, {
    String? originalName,
    int? fileSize,
    Uint8List? fileBytes,
    void Function(AttachmentProcessingStage stage, double? progress)?
    onProgress,
  }) async {
    var effectiveFileName = (originalName != null && originalName.trim().isNotEmpty)
        ? originalName.trim()
        : filePath.split('/').last.split('\\').last;

    Uint8List? resolvedBytes = fileBytes;
    if (resolvedBytes == null && filePath.isNotEmpty) {
      final file = File(filePath);
      if (await file.exists()) {
        resolvedBytes = await file.readAsBytes();
      }
    }

    var effectiveSize = fileSize ?? resolvedBytes?.length ?? 0;
    if (effectiveSize <= 0) {
      throw const ChatApiException(
        statusCode: 400,
        code: 'EMPTY_FILE',
        message: 'Selected file could not be read or is empty.',
      );
    }

    const maxImageDocBytes = 25 * 1024 * 1024;
    const maxVideoBytes = 100 * 1024 * 1024;

    if (type == AttachmentType.image && resolvedBytes != null) {
      final lowerName = effectiveFileName.toLowerCase();
      final hasSupportedExt =
          lowerName.endsWith('.jpg') ||
          lowerName.endsWith('.jpeg') ||
          lowerName.endsWith('.png') ||
          lowerName.endsWith('.webp');
      if (!hasSupportedExt || resolvedBytes.length > maxImageDocBytes) {
        try {
          final prepared = await AvatarImagePreprocessor.prepare(
            resolvedBytes,
            originalName: effectiveFileName,
            maxDimension: 2048,
            maxBytes: maxImageDocBytes,
          );
          resolvedBytes = prepared.bytes;
          effectiveFileName = prepared.uploadFilename;
          effectiveSize = prepared.bytes.length;
        } on AvatarPreprocessingException catch (e) {
          throw ChatApiException(
            statusCode: 400,
            code: 'UNSUPPORTED_MEDIA_TYPE',
            message: e.message,
          );
        }
      }
    }

    if ((type == AttachmentType.image || type == AttachmentType.document) &&
        effectiveSize > maxImageDocBytes) {
      throw const ChatApiException(
        statusCode: 413,
        code: 'FILE_TOO_LARGE',
        message: 'Images and PDF documents must be 25 MB or smaller.',
      );
    }
    if (type == AttachmentType.video && effectiveSize > maxVideoBytes) {
      throw const ChatApiException(
        statusCode: 413,
        code: 'FILE_TOO_LARGE',
        message: 'Videos in chat must be 100 MB or smaller.',
      );
    }

    final mimeAndType = _resolveMediaTypeAndMime(effectiveFileName, type);
    final mediaType = mimeAndType.$1;
    final mimeType = mimeAndType.$2;

    onProgress?.call(AttachmentProcessingStage.uploading, 0.05);

    try {
      // 1. Initiate upload with `purpose: 'CHAT_ATTACHMENT'` (0020+),
      // falling back cleanly to `'GENERAL'` if running against an older 0018 backend.
      Response<dynamic> initRes;
      try {
        initRes = await _dio.post(
          '/api/v1/media/uploads/initiate',
          data: {
            'originalName': effectiveFileName,
            'mimeType': mimeType,
            'byteSize': effectiveSize,
            'mediaType': mediaType,
            'purpose': 'CHAT_ATTACHMENT',
          },
        );
      } on DioException catch (e) {
        if (e.response?.statusCode == 400) {
          initRes = await _dio.post(
            '/api/v1/media/uploads/initiate',
            data: {
              'originalName': effectiveFileName,
              'mimeType': mimeType,
              'byteSize': effectiveSize,
              'mediaType': mediaType,
              'purpose': 'GENERAL',
            },
          );
        } else {
          rethrow;
        }
      }

      final initData = Map<String, dynamic>.from(initRes.data as Map);
      final assetId = initData['assetId']?.toString() ?? '';
      final uploadId = initData['uploadId']?.toString() ?? assetId;
      final uploadUrl = initData['uploadUrl']?.toString() ?? '';
      final requiredHeaders = <String, dynamic>{
        'Content-Type': mimeType,
        if (resolvedBytes != null)
          'Content-Length': resolvedBytes.length.toString(),
        if (initData['requiredHeaders'] is Map)
          ...(initData['requiredHeaders'] as Map).map(
            (k, v) => MapEntry(k.toString(), v),
          ),
      };

      // 2. PUT file bytes directly to signed object storage URL
      if (resolvedBytes != null && uploadUrl.isNotEmpty) {
        await _uploadDio.put(
          uploadUrl,
          data: resolvedBytes,
          options: Options(headers: requiredHeaders),
          onSendProgress: (sent, total) {
            if (total > 0) {
              onProgress?.call(
                AttachmentProcessingStage.uploading,
                (sent / total).clamp(0.05, 0.75),
              );
            }
          },
        );
      }

      // 3. Complete upload so worker begins scanning & image compression
      onProgress?.call(AttachmentProcessingStage.scanning, 0.8);
      final completeRes = await _dio.post(
        '/api/v1/media/uploads/$uploadId/complete',
        data: const <String, dynamic>{},
      );

      var assetMap = completeRes.data is Map
          ? Map<String, dynamic>.from(completeRes.data as Map)
          : <String, dynamic>{};

      // 4. Poll GET /api/v1/media/:mediaId until ACTIVE / READY (bounded ~35s)
      for (var attempt = 0; attempt < 30; attempt++) {
        final status = (assetMap['status'] ?? '').toString().toUpperCase();
        final stageRaw =
            (assetMap['processingStage'] ?? '').toString().toUpperCase();

        if (status == 'ACTIVE' || stageRaw == 'READY') {
          onProgress?.call(AttachmentProcessingStage.ready, 1.0);
          break;
        }
        if (status == 'REJECTED_INVALID' ||
            stageRaw == 'REJECTED' ||
            stageRaw == 'FAILED') {
          throw const ChatApiException(
            statusCode: 422,
            code: 'MEDIA_REJECTED',
            message: 'Uploaded attachment failed security scan or validation.',
          );
        }

        final stage = AttachmentProcessingStage.fromApi(
          stageRaw.isNotEmpty ? stageRaw : 'SCANNING',
        );
        onProgress?.call(stage, 0.82 + (attempt * 0.005).clamp(0.0, 0.15));

        await Future<void>.delayed(
          Duration(milliseconds: attempt < 4 ? 500 : 1200),
        );
        final pollRes = await _dio.get('/api/v1/media/$assetId');
        if (pollRes.statusCode == 200 && pollRes.data is Map) {
          assetMap = Map<String, dynamic>.from(pollRes.data as Map);
        }
      }

      final finalStatus = (assetMap['status'] ?? '').toString().toUpperCase();
      final finalStage =
          (assetMap['processingStage'] ?? '').toString().toUpperCase();
      if (finalStatus != 'ACTIVE' && finalStage != 'READY') {
        throw const ChatApiException(
          statusCode: 408,
          code: 'MEDIA_PROCESSING_TIMEOUT',
          message:
              'Attachment is still processing on server. Please retry in a moment.',
        );
      }

      final finalBytes =
          (assetMap['byteSize'] as num?)?.toInt() ?? effectiveSize;
      final sizeStr =
          finalBytes >= 1024 * 1024
              ? '${(finalBytes / (1024 * 1024)).toStringAsFixed(1)} MB'
              : '${(finalBytes / 1024).toStringAsFixed(1)} KB';

      final resolvedAssetUrl =
          assetMap['downloadUrl']?.toString() ??
          assetMap['previewUrl']?.toString() ??
          assetMap['thumbnailUrl']?.toString() ??
          assetMap['url']?.toString() ??
          '';

      return MessageAttachment(
        id: assetId,
        mediaAssetId: assetId,
        type: type,
        fileName: assetMap['originalName']?.toString() ?? effectiveFileName,
        fileSize: sizeStr,
        sizeBytes: finalBytes,
        url: resolvedAssetUrl,
        thumbnailUrl: assetMap['thumbnailUrl']?.toString(),
        previewUrl: assetMap['previewUrl']?.toString(),
        mimeType: assetMap['mimeType']?.toString() ?? mimeType,
        width: (assetMap['width'] as num?)?.toInt(),
        height: (assetMap['height'] as num?)?.toInt(),
        durationMs: (assetMap['durationMs'] as num?)?.toInt(),
        pageCount: type == AttachmentType.document ? 1 : null,
        processingStage: AttachmentProcessingStage.ready,
      );
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Failed to upload attachment.');
    }
  }

  (String, String) _resolveMediaTypeAndMime(
    String fileName,
    AttachmentType type,
  ) {
    final lower = fileName.toLowerCase();
    switch (type) {
      case AttachmentType.image:
        if (lower.endsWith('.png')) return ('IMAGE', 'image/png');
        if (lower.endsWith('.webp')) return ('IMAGE', 'image/webp');
        if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
          return ('IMAGE', 'image/jpeg');
        }
        throw const ChatApiException(
          statusCode: 400,
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Unsupported image format. Please choose a JPG, PNG, or WebP photo.',
        );
      case AttachmentType.video:
        if (lower.endsWith('.mov')) return ('VIDEO', 'video/quicktime');
        if (lower.endsWith('.mp4')) return ('VIDEO', 'video/mp4');
        throw const ChatApiException(
          statusCode: 400,
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Unsupported video format. Please choose an MP4 or MOV video.',
        );
      case AttachmentType.document:
      case AttachmentType.brief:
        if (lower.endsWith('.png')) return ('IMAGE', 'image/png');
        if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
          return ('IMAGE', 'image/jpeg');
        }
        if (lower.endsWith('.webp')) return ('IMAGE', 'image/webp');
        if (lower.endsWith('.pdf')) return ('DOCUMENT', 'application/pdf');
        throw const ChatApiException(
          statusCode: 400,
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Only PDF documents and JPG/PNG/WebP images are supported for chat upload.',
        );
    }
  }
}
