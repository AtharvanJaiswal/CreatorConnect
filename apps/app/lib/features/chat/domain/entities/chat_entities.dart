import 'package:flutter/foundation.dart';

/// Parses a server or cached timestamp (ISO-8601 UTC or offset string, including
/// naive UTC strings without a trailing `Z`) and returns it in device local time.
DateTime? parseLocalDateTime(dynamic raw) {
  if (raw == null) return null;
  if (raw is DateTime) return raw.toLocal();
  final str = raw.toString().trim();
  if (str.isEmpty || str.toLowerCase() == 'null') return null;

  final hasDateAndTime = str.contains('T') || str.contains(' ');
  final hasZone =
      str.endsWith('Z') ||
      str.endsWith('z') ||
      RegExp(r'[+-]\d{2}:?\d{2}$').hasMatch(str);
  final normalized = (hasDateAndTime && !hasZone) ? '${str}Z' : str;
  return DateTime.tryParse(normalized)?.toLocal();
}

/// Enum representing the primary tabs on SCR-E01 / SCR-E02
enum ChatTab { primary, requests }

/// Message delivery and read state per SOW §7.1 & SCR-E04 / SCR-E06
enum MessageStatus { pending, sent, delivered, read, edited, deleted, failed }

/// Authoritative backend direct conversation request state (migration 0019)
enum ConversationRequestStatus {
  none('NONE'),
  requestPending('REQUEST_PENDING'),
  accepted('ACCEPTED'),
  declined('DECLINED');

  final String apiValue;
  const ConversationRequestStatus(this.apiValue);

  static ConversationRequestStatus fromApi(String? raw) {
    final normalized = (raw ?? '').trim().toUpperCase();
    for (final val in ConversationRequestStatus.values) {
      if (val.apiValue == normalized) return val;
    }
    return ConversationRequestStatus.none;
  }
}

/// Supported attachment types per SCR-E06 & SCR-E07
enum AttachmentType { image, video, document, brief }

/// Cursor-paginated response envelope matching upgraded messaging APIs
@immutable
class PagedChatResult<T> {
  final List<T> items;
  final String? nextCursor;
  final bool hasMore;

  const PagedChatResult({
    required this.items,
    this.nextCursor,
    this.hasMore = false,
  });
}

/// Peer online presence status returned by `/api/v1/presence` and socket `presence:updated`
@immutable
class PeerPresence {
  final String userId;
  final bool isOnline;
  final DateTime? lastSeenAt;

  const PeerPresence({
    required this.userId,
    required this.isOnline,
    this.lastSeenAt,
  });

  factory PeerPresence.fromJson(Map<String, dynamic> json) {
    return PeerPresence(
      userId: json['userId']?.toString() ?? '',
      isOnline: json['isOnline'] == true,
      lastSeenAt: parseLocalDateTime(json['lastSeenAt']),
    );
  }

  String? get formattedLastSeen {
    if (isOnline) return null;
    if (lastSeenAt == null) return null;
    return ConversationItem.formatRelativeTime(lastSeenAt!);
  }
}

/// Messaging privacy settings returned by `/api/v1/users/me/messaging-privacy`
@immutable
class MessagingPrivacySettings {
  final String userId;
  final bool showOnlineStatus;
  final bool readReceiptsEnabled;

  const MessagingPrivacySettings({
    this.userId = '',
    this.showOnlineStatus = true,
    this.readReceiptsEnabled = true,
  });

  factory MessagingPrivacySettings.fromJson(Map<String, dynamic> json) {
    return MessagingPrivacySettings(
      userId: json['userId']?.toString() ?? '',
      showOnlineStatus: json['showOnlineStatus'] as bool? ?? true,
      readReceiptsEnabled: json['readReceiptsEnabled'] as bool? ?? true,
    );
  }

  Map<String, dynamic> toPatchJson() => {
    'showOnlineStatus': showOnlineStatus,
    'readReceiptsEnabled': readReceiptsEnabled,
  };
}

/// Upload / processing pipeline stage tracked before sending a media attachment
enum AttachmentProcessingStage {
  uploading('UPLOADING'),
  scanning('SCANNING'),
  processing('PROCESSING'),
  ready('READY'),
  rejected('REJECTED'),
  failed('FAILED');

  final String apiValue;
  const AttachmentProcessingStage(this.apiValue);

  static AttachmentProcessingStage fromApi(String? raw) {
    final normalized = (raw ?? '').trim().toUpperCase();
    for (final s in AttachmentProcessingStage.values) {
      if (s.apiValue == normalized) return s;
    }
    return AttachmentProcessingStage.ready;
  }
}

/// Pinned collaboration brief context pinned to top of thread (SCR-E04)
@immutable
class PinnedBriefContext {
  final String id;
  final String title;
  final String budgetRange;
  final String location;
  final String? category;

  const PinnedBriefContext({
    required this.id,
    required this.title,
    required this.budgetRange,
    required this.location,
    this.category,
  });

  factory PinnedBriefContext.fromJson(Map<String, dynamic> json) {
    return PinnedBriefContext(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? 'Collaboration Brief',
      budgetRange: json['budgetRange'] as String? ?? '₹8k–15k',
      location: json['location'] as String? ?? 'Mumbai',
      category: json['category'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'title': title,
    'budgetRange': budgetRange,
    'location': location,
    'category': category,
  };
}

/// Strongly-typed identifier wrappers to prevent accidental interchange between request ID and conversation ID
@immutable
class ConversationId {
  final String value;
  const ConversationId(this.value);
  @override
  String toString() => value;
  @override
  bool operator ==(Object other) => identical(this, other) || other is ConversationId && other.value == value;
  @override
  int get hashCode => value.hashCode;
}

@immutable
class MessageRequestId {
  final String value;
  const MessageRequestId(this.value);
  @override
  String toString() => value;
  @override
  bool operator ==(Object other) => identical(this, other) || other is MessageRequestId && other.value == value;
  @override
  int get hashCode => value.hashCode;
}

/// Attachment metadata for Cloudflare R2 / S3 file transfers (SCR-E06, SCR-E07)
@immutable
class MessageAttachment {
  final String id;
  final String? mediaAssetId;
  final AttachmentType type;
  final String fileName;
  final String fileSize;
  final int? sizeBytes;
  final String url;
  final String? mimeType;
  final String? thumbnailUrl;
  final String? previewUrl;
  final int? width;
  final int? height;
  final int? durationMs;
  final int? expiresInSeconds;
  final int? pageCount;
  final AttachmentProcessingStage processingStage;

  const MessageAttachment({
    required this.id,
    this.mediaAssetId,
    required this.type,
    required this.fileName,
    required this.fileSize,
    this.sizeBytes,
    required this.url,
    this.mimeType,
    this.thumbnailUrl,
    this.previewUrl,
    this.width,
    this.height,
    this.durationMs,
    this.expiresInSeconds,
    this.pageCount,
    this.processingStage = AttachmentProcessingStage.ready,
  });

  MessageAttachment copyWith({
    String? id,
    String? mediaAssetId,
    AttachmentType? type,
    String? fileName,
    String? fileSize,
    int? sizeBytes,
    String? url,
    String? mimeType,
    String? thumbnailUrl,
    String? previewUrl,
    int? width,
    int? height,
    int? durationMs,
    int? expiresInSeconds,
    int? pageCount,
    AttachmentProcessingStage? processingStage,
  }) {
    return MessageAttachment(
      id: id ?? this.id,
      mediaAssetId: mediaAssetId ?? this.mediaAssetId,
      type: type ?? this.type,
      fileName: fileName ?? this.fileName,
      fileSize: fileSize ?? this.fileSize,
      sizeBytes: sizeBytes ?? this.sizeBytes,
      url: url ?? this.url,
      mimeType: mimeType ?? this.mimeType,
      thumbnailUrl: thumbnailUrl ?? this.thumbnailUrl,
      previewUrl: previewUrl ?? this.previewUrl,
      width: width ?? this.width,
      height: height ?? this.height,
      durationMs: durationMs ?? this.durationMs,
      expiresInSeconds: expiresInSeconds ?? this.expiresInSeconds,
      pageCount: pageCount ?? this.pageCount,
      processingStage: processingStage ?? this.processingStage,
    );
  }

  factory MessageAttachment.fromJson(Map<String, dynamic> json) {
    final id = json['attachmentId'] as String? ?? json['id'] as String? ?? '';
    final mediaAssetId = json['mediaAssetId'] as String?;
    final fileName =
        json['fileName'] as String? ??
        json['originalName'] as String? ??
        'Attachment';
    final mimeType = json['mimeType'] as String?;

    final rawSize = json['sizeBytes'] ?? json['fileSize'] ?? json['byteSize'];
    final sizeBytes = rawSize is num ? rawSize.toInt() : null;
    String fileSizeStr;
    if (sizeBytes != null) {
      if (sizeBytes >= 1024 * 1024) {
        fileSizeStr = '${(sizeBytes / (1024 * 1024)).toStringAsFixed(1)} MB';
      } else if (sizeBytes >= 1024) {
        fileSizeStr = '${(sizeBytes / 1024).toStringAsFixed(1)} KB';
      } else {
        fileSizeStr = '$sizeBytes B';
      }
    } else if (rawSize is String && rawSize.isNotEmpty) {
      fileSizeStr = rawSize;
    } else {
      fileSizeStr = 'Attachment';
    }

    final url =
        json['downloadUrl'] as String? ??
        json['previewUrl'] as String? ??
        json['url'] as String? ??
        '';

    AttachmentType attType;
    final typeStr = (json['type'] as String? ?? json['mediaType'] as String?)?.trim();
    if (typeStr != null && typeStr.isNotEmpty) {
      final lowerType = typeStr.toLowerCase();
      if (lowerType == 'image') {
        attType = AttachmentType.image;
      } else if (lowerType == 'video') {
        attType = AttachmentType.video;
      } else if (lowerType == 'brief') {
        attType = AttachmentType.brief;
      } else {
        attType = AttachmentType.document;
      }
    } else if (mimeType != null && mimeType.isNotEmpty) {
      if (mimeType.startsWith('image/')) {
        attType = AttachmentType.image;
      } else if (mimeType.startsWith('video/')) {
        attType = AttachmentType.video;
      } else {
        attType = AttachmentType.document;
      }
    } else {
      final lowerName = fileName.toLowerCase();
      if (lowerName.endsWith('.png') ||
          lowerName.endsWith('.jpg') ||
          lowerName.endsWith('.jpeg') ||
          lowerName.endsWith('.webp') ||
          lowerName.endsWith('.gif')) {
        attType = AttachmentType.image;
      } else if (lowerName.endsWith('.mp4') ||
          lowerName.endsWith('.mov') ||
          lowerName.endsWith('.avi') ||
          lowerName.endsWith('.mkv')) {
        attType = AttachmentType.video;
      } else {
        attType = AttachmentType.document;
      }
    }

    final stageRaw = json['processingStage'] as String?;
    final assetStatusRaw = json['status'] as String?;
    AttachmentProcessingStage stage;
    if (stageRaw != null && stageRaw.isNotEmpty) {
      stage = AttachmentProcessingStage.fromApi(stageRaw);
    } else if (assetStatusRaw != null &&
        (assetStatusRaw == 'QUARANTINED' || assetStatusRaw == 'PENDING_SCAN')) {
      stage = AttachmentProcessingStage.scanning;
    } else if (assetStatusRaw == 'REJECTED_INVALID') {
      stage = AttachmentProcessingStage.rejected;
    } else {
      stage = AttachmentProcessingStage.ready;
    }

    return MessageAttachment(
      id: id,
      mediaAssetId: mediaAssetId,
      type: attType,
      fileName: fileName,
      fileSize: fileSizeStr,
      sizeBytes: sizeBytes,
      url: url,
      mimeType: mimeType,
      thumbnailUrl: json['thumbnailUrl'] as String?,
      previewUrl: json['previewUrl'] as String?,
      width: (json['width'] as num?)?.toInt(),
      height: (json['height'] as num?)?.toInt(),
      durationMs: (json['durationMs'] as num?)?.toInt(),
      expiresInSeconds: (json['expiresInSeconds'] as num?)?.toInt(),
      pageCount: (json['pageCount'] as num?)?.toInt(),
      processingStage: stage,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    if (mediaAssetId != null) 'mediaAssetId': mediaAssetId,
    'type': type.name,
    'fileName': fileName,
    'fileSize': fileSize,
    if (sizeBytes != null) 'sizeBytes': sizeBytes,
    'url': url,
    if (mimeType != null) 'mimeType': mimeType,
    'thumbnailUrl': thumbnailUrl,
    if (previewUrl != null) 'previewUrl': previewUrl,
    if (width != null) 'width': width,
    if (height != null) 'height': height,
    if (durationMs != null) 'durationMs': durationMs,
    if (expiresInSeconds != null) 'expiresInSeconds': expiresInSeconds,
    'pageCount': pageCount,
    'processingStage': processingStage.apiValue,
  };
}

/// Individual chat bubble message item (SCR-E04, SCR-E05, SCR-E06)
@immutable
class ChatMessage {
  final String id;
  final String conversationId;
  final String senderId;
  final String sequence;
  final String clientMessageId;
  final String senderName;
  final String? senderAvatar;
  final bool isMe;
  final String text;
  final DateTime timestamp;
  final MessageStatus status;
  final bool isEdited;
  final String? sendError;
  final List<MessageAttachment> attachments;
  final List<String> mediaAssetIds;
  final DateTime? deletedAt;
  final DateTime? updatedAt;
  final bool isSecurityShielded;
  final MessageAttachment? _legacyAttachment;

  MessageAttachment? get attachment =>
      attachments.isNotEmpty ? attachments.first : _legacyAttachment;

  const ChatMessage({
    required this.id,
    required this.conversationId,
    required this.senderId,
    this.sequence = '',
    this.clientMessageId = '',
    required this.senderName,
    this.senderAvatar,
    required this.isMe,
    required this.text,
    required this.timestamp,
    this.status = MessageStatus.sent,
    this.isEdited = false,
    this.sendError,
    MessageAttachment? attachment,
    this.attachments = const [],
    this.mediaAssetIds = const [],
    this.deletedAt,
    this.updatedAt,
    this.isSecurityShielded = false,
  }) : _legacyAttachment = attachment;

  /// Monotonic sequence parsed as BigInt for strict numeric ordering (not lexicographical).
  BigInt get sequenceNumber => BigInt.tryParse(sequence) ?? BigInt.zero;

  /// Whether this message has been soft-deleted by sender or moderator.
  bool get isDeleted => deletedAt != null || status == MessageStatus.deleted;

  /// Whether this message failed locally and can be retried with the same clientMessageId.
  bool get isFailed => status == MessageStatus.failed;

  /// Deterministic message sorting:
  /// Ascending by numeric sequence (34 before 35).
  /// Confirmed messages come before unsequenced optimistic messages.
  /// Unsequenced messages fall back to timestamp.
  static int compareMessages(ChatMessage a, ChatMessage b) {
    final aSeq = a.sequenceNumber;
    final bSeq = b.sequenceNumber;
    if (aSeq > BigInt.zero && bSeq > BigInt.zero) {
      final seqComp = aSeq.compareTo(bSeq);
      if (seqComp != 0) return seqComp;
    } else if (aSeq > BigInt.zero && bSeq == BigInt.zero) {
      return -1; // a is confirmed, b is optimistic -> a before b
    } else if (aSeq == BigInt.zero && bSeq > BigInt.zero) {
      return 1; // a is optimistic, b is confirmed -> b before a
    }

    final timeComp = a.timestamp.millisecondsSinceEpoch.compareTo(
      b.timestamp.millisecondsSinceEpoch,
    );
    if (timeComp != 0) return timeComp;
    return a.id.compareTo(b.id);
  }

  ChatMessage copyWith({
    String? id,
    String? conversationId,
    String? senderId,
    String? sequence,
    String? clientMessageId,
    String? senderName,
    String? senderAvatar,
    bool? isMe,
    String? text,
    DateTime? timestamp,
    MessageStatus? status,
    bool? isEdited,
    String? sendError,
    MessageAttachment? attachment,
    List<MessageAttachment>? attachments,
    List<String>? mediaAssetIds,
    DateTime? deletedAt,
    DateTime? updatedAt,
    bool? isSecurityShielded,
  }) {
    final effectiveAttachments =
        attachments ?? (attachment != null ? [attachment] : this.attachments);
    return ChatMessage(
      id: id ?? this.id,
      conversationId: conversationId ?? this.conversationId,
      senderId: senderId ?? this.senderId,
      sequence: sequence ?? this.sequence,
      clientMessageId: clientMessageId ?? this.clientMessageId,
      senderName: senderName ?? this.senderName,
      senderAvatar: senderAvatar ?? this.senderAvatar,
      isMe: isMe ?? this.isMe,
      text: text ?? this.text,
      timestamp: timestamp ?? this.timestamp,
      status: status ?? this.status,
      isEdited: isEdited ?? this.isEdited,
      sendError: sendError,
      attachments: effectiveAttachments,
      mediaAssetIds: mediaAssetIds ?? this.mediaAssetIds,
      deletedAt: deletedAt ?? this.deletedAt,
      updatedAt: updatedAt ?? this.updatedAt,
      isSecurityShielded: isSecurityShielded ?? this.isSecurityShielded,
    );
  }

  /// Shields contact details (phone numbers, email addresses, external URLs)
  /// under the anti-circumvention rules for unaccepted message requests.
  String get displayText {
    if (isDeleted) return 'This message was deleted';
    if (!isSecurityShielded) return text;
    var masked = text;
    masked = masked.replaceAll(
      RegExp(r'\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b'),
      '[Contact Shielded]',
    );
    masked = masked.replaceAll(
      RegExp(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,7}\b'),
      '[Email Shielded]',
    );
    masked = masked.replaceAll(
      RegExp(r'https?:\/\/[^\s]+|www\.[^\s]+'),
      '[Link Shielded]',
    );
    return masked;
  }

  factory ChatMessage.fromJson(
    Map<String, dynamic> json, {
    String currentUserId = '',
    String peerId = '',
    String peerName = '',
    String peerAvatar = '',
  }) {
    final senderId = json['senderId'] as String? ?? '';

    // Explicit isMe if provided in JSON or optimistic message
    bool isMe = json['isMe'] as bool? ?? false;

    // Sender-based identification: strictly compare senderId against authenticated user ID
    if (!isMe && currentUserId.isNotEmpty && senderId.isNotEmpty) {
      isMe = (senderId == currentUserId);
    }

    final rawName = json['senderName'] as String?;
    final resolvedSenderName = isMe
        ? 'You'
        : (rawName != null && rawName.isNotEmpty && rawName != 'User'
              ? rawName
              : (peerName.isNotEmpty ? peerName : 'User'));

    final senderMap = json['sender'] is Map
        ? Map<String, dynamic>.from(json['sender'] as Map)
        : null;
    final explicitAvatar = ConversationItem._cleanAvatarUrl(
      json['senderAvatar'] ??
          senderMap?['avatarUrl'] ??
          senderMap?['photoUrl'] ??
          json['avatarUrl'],
    );
    final cleanPeerAvatar = ConversationItem._cleanAvatarUrl(peerAvatar);
    final resolvedAvatar = isMe
        ? null
        : (explicitAvatar.isNotEmpty
              ? explicitAvatar
              : (cleanPeerAvatar.isNotEmpty ? cleanPeerAvatar : null));

    final deletedAt = parseLocalDateTime(json['deletedAt']);
    final updatedAt = parseLocalDateTime(json['updatedAt']);

    final contentStatus = (json['status'] as String? ?? '').trim().toUpperCase();
    final deliveryStatusRaw =
        (json['deliveryStatus'] as String? ?? '').trim().toUpperCase();
    final isEdited =
        contentStatus == 'EDITED' || (json['isEdited'] as bool? ?? false);

    MessageStatus status;
    if (deletedAt != null || contentStatus == 'DELETED') {
      status = MessageStatus.deleted;
    } else if (deliveryStatusRaw.isNotEmpty) {
      status = MessageStatus.values.firstWhere(
        (e) => e.name.toUpperCase() == deliveryStatusRaw,
        orElse: () => MessageStatus.sent,
      );
    } else if (contentStatus == 'EDITED') {
      status = MessageStatus.edited;
    } else if (contentStatus.isNotEmpty) {
      status = MessageStatus.values.firstWhere(
        (e) => e.name.toUpperCase() == contentStatus,
        orElse: () => MessageStatus.delivered,
      );
    } else {
      status = MessageStatus.delivered;
    }

    // Parse attachments (supports both single attachment and attachments list)
    List<MessageAttachment> parsedAttachments = [];
    final rawAttachments = json['attachments'];
    if (rawAttachments is List && rawAttachments.isNotEmpty) {
      parsedAttachments = rawAttachments
          .whereType<Map>()
          .map((a) => MessageAttachment.fromJson(Map<String, dynamic>.from(a)))
          .toList();
    } else if (json['attachment'] is Map) {
      parsedAttachments = [
        MessageAttachment.fromJson(
          Map<String, dynamic>.from(json['attachment'] as Map),
        ),
      ];
    }

    final rawMediaIds = json['mediaAssetIds'] as List?;
    final mediaAssetIds = rawMediaIds != null
        ? rawMediaIds.map((e) => e.toString()).toList()
        : (parsedAttachments.isNotEmpty
            ? parsedAttachments
                .map((a) => a.mediaAssetId ?? a.id)
                .where((id) => id.isNotEmpty)
                .toList()
            : <String>[]);

    return ChatMessage(
      id: json['id'] as String? ?? '',
      conversationId: json['conversationId'] as String? ?? '',
      senderId: senderId,
      sequence: json['sequence']?.toString() ?? '',
      clientMessageId: json['clientMessageId'] as String? ?? '',
      senderName: resolvedSenderName,
      senderAvatar: resolvedAvatar,
      isMe: isMe,
      text: json['text'] as String? ?? json['content'] as String? ?? '',
      timestamp:
          parseLocalDateTime(json['timestamp']) ??
          parseLocalDateTime(json['createdAt']) ??
          DateTime.now(),
      status: status,
      isEdited: isEdited,
      sendError: json['sendError'] as String?,
      attachments: parsedAttachments,
      mediaAssetIds: mediaAssetIds,
      deletedAt: deletedAt,
      updatedAt: updatedAt,
      isSecurityShielded: json['isSecurityShielded'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'conversationId': conversationId,
    'senderId': senderId,
    'sequence': sequence,
    'clientMessageId': clientMessageId,
    'senderName': senderName,
    'senderAvatar': senderAvatar,
    'isMe': isMe,
    'text': text,
    'timestamp': timestamp.toIso8601String(),
    'status': isDeleted
        ? 'DELETED'
        : (isEdited ? 'EDITED' : status.name.toUpperCase()),
    'deliveryStatus': status.name.toUpperCase(),
    'isEdited': isEdited,
    'attachment': attachment?.toJson(),
    'attachments': attachments.map((a) => a.toJson()).toList(),
    'mediaAssetIds': mediaAssetIds,
    'deletedAt': deletedAt?.toIso8601String(),
    'updatedAt': updatedAt?.toIso8601String(),
    'isSecurityShielded': isSecurityShielded,
  };
}

/// Inbox conversation item representing peer thread in SCR-E01 / SCR-E02
@immutable
class ConversationItem {
  final String id;
  final String peerId;
  final String peerName;
  final String peerHandle;
  final String peerRole; // BRAND, CREATOR, PROFESSIONAL, PODCASTER, etc.
  final String peerAvatar;
  final bool isPeerVerified;
  final bool isOnline;
  final String? lastSeen;
  final DateTime? lastSeenAt;
  final String lastMessage;
  final String lastMessageTime;
  final DateTime? lastMessageAt;
  final String? lastMessageSenderId;
  final String currentSequence;
  final String? peerLastReadSequence;
  final String? peerLastDeliveredSequence;
  final int unreadCount;
  final ConversationRequestStatus requestStatus;
  final String? initiatedById;
  final int requestMessageCount;
  final DateTime? respondedAt;
  final String? assignmentId;
  final String? applicationId;
  final bool isRequest; // true = quarantined in Requests tab (SCR-E02)
  final String? followers;
  final String? location;
  final PinnedBriefContext? pinnedBrief;
  final bool isAccepted;
  final bool isBlocked;

  const ConversationItem({
    required this.id,
    required this.peerId,
    required this.peerName,
    required this.peerHandle,
    required this.peerRole,
    required this.peerAvatar,
    this.isPeerVerified = false,
    this.isOnline = false,
    this.lastSeen,
    this.lastSeenAt,
    required this.lastMessage,
    required this.lastMessageTime,
    this.lastMessageAt,
    this.lastMessageSenderId,
    this.currentSequence = '0',
    this.peerLastReadSequence,
    this.peerLastDeliveredSequence,
    this.unreadCount = 0,
    this.requestStatus = ConversationRequestStatus.accepted,
    this.initiatedById,
    this.requestMessageCount = 0,
    this.respondedAt,
    this.assignmentId,
    this.applicationId,
    this.isRequest = false,
    this.followers,
    this.location,
    this.pinnedBrief,
    this.isAccepted = true,
    this.isBlocked = false,
  });

  bool get isPendingRequest =>
      requestStatus == ConversationRequestStatus.requestPending ||
      (isRequest && !isAccepted && !isDeclined);

  bool get isDeclined => requestStatus == ConversationRequestStatus.declined;

  bool isInitiatedBy(String currentUserId) =>
      currentUserId.isNotEmpty &&
      initiatedById != null &&
      initiatedById == currentUserId;

  ConversationItem copyWith({
    String? id,
    String? peerId,
    String? peerName,
    String? peerHandle,
    String? peerRole,
    String? peerAvatar,
    bool? isPeerVerified,
    bool? isOnline,
    String? lastSeen,
    DateTime? lastSeenAt,
    String? lastMessage,
    String? lastMessageTime,
    DateTime? lastMessageAt,
    String? lastMessageSenderId,
    String? currentSequence,
    String? peerLastReadSequence,
    String? peerLastDeliveredSequence,
    int? unreadCount,
    ConversationRequestStatus? requestStatus,
    String? initiatedById,
    int? requestMessageCount,
    DateTime? respondedAt,
    String? assignmentId,
    String? applicationId,
    bool? isRequest,
    String? followers,
    String? location,
    PinnedBriefContext? pinnedBrief,
    bool? isAccepted,
    bool? isBlocked,
  }) {
    return ConversationItem(
      id: id ?? this.id,
      peerId: peerId ?? this.peerId,
      peerName: peerName ?? this.peerName,
      peerHandle: peerHandle ?? this.peerHandle,
      peerRole: peerRole ?? this.peerRole,
      peerAvatar: peerAvatar ?? this.peerAvatar,
      isPeerVerified: isPeerVerified ?? this.isPeerVerified,
      isOnline: isOnline ?? this.isOnline,
      lastSeen: lastSeen ?? this.lastSeen,
      lastSeenAt: lastSeenAt ?? this.lastSeenAt,
      lastMessage: lastMessage ?? this.lastMessage,
      lastMessageTime: lastMessageTime ?? this.lastMessageTime,
      lastMessageAt: lastMessageAt ?? this.lastMessageAt,
      lastMessageSenderId: lastMessageSenderId ?? this.lastMessageSenderId,
      currentSequence: currentSequence ?? this.currentSequence,
      peerLastReadSequence: peerLastReadSequence ?? this.peerLastReadSequence,
      peerLastDeliveredSequence:
          peerLastDeliveredSequence ?? this.peerLastDeliveredSequence,
      unreadCount: unreadCount ?? this.unreadCount,
      requestStatus: requestStatus ?? this.requestStatus,
      initiatedById: initiatedById ?? this.initiatedById,
      requestMessageCount: requestMessageCount ?? this.requestMessageCount,
      respondedAt: respondedAt ?? this.respondedAt,
      assignmentId: assignmentId ?? this.assignmentId,
      applicationId: applicationId ?? this.applicationId,
      isRequest: isRequest ?? this.isRequest,
      followers: followers ?? this.followers,
      location: location ?? this.location,
      pinnedBrief: pinnedBrief ?? this.pinnedBrief,
      isAccepted: isAccepted ?? this.isAccepted,
      isBlocked: isBlocked ?? this.isBlocked,
    );
  }

  static String _cleanAvatarUrl(dynamic raw) {
    final trimmed = (raw ?? '').toString().trim();
    if (trimmed.isEmpty) return '';
    final lower = trimmed.toLowerCase();
    if (lower == 'null' || lower == 'undefined') return '';
    return trimmed;
  }

  factory ConversationItem.fromJson(
    Map<String, dynamic> json, {
    String currentUserId = '',
  }) {
    String peerId = json['peerId'] as String? ?? '';
    String peerName = json['peerName'] as String? ?? '';
    String peerHandle = json['peerHandle'] as String? ?? '';
    String peerRole = (json['peerRole'] as String? ?? 'CREATOR').toUpperCase();
    String peerAvatar = _cleanAvatarUrl(
      json['peerAvatar'] ?? json['avatarUrl'] ?? json['photoUrl'],
    );
    bool isPeerVerified = json['isPeerVerified'] as bool? ?? false;
    String? location = json['location'] as String?;
    String? followers = json['followers'] as String?;
    String? peerLastReadSequence;
    String? peerLastDeliveredSequence;

    if (json['participants'] is List) {
      final participants = json['participants'] as List;
      dynamic peer;
      if (currentUserId.isNotEmpty) {
        for (final p in participants) {
          if (p is Map && p['userId'] != currentUserId) {
            peer = p;
            break;
          }
        }
      }
      peer ??= (currentUserId.isEmpty && participants.isNotEmpty)
          ? participants.first
          : null;

      if (peer is Map) {
        if (peerId.isEmpty) peerId = peer['userId'] as String? ?? '';
        peerLastReadSequence = peer['lastReadSequence']?.toString();
        peerLastDeliveredSequence = peer['lastDeliveredSequence']?.toString();
        final profile = peer['profile'] as Map<String, dynamic>?;
        final peerUser = peer['user'] as Map<String, dynamic>?;
        if (profile != null) {
          final profileName =
              profile['displayName'] as String? ??
              profile['name'] as String? ??
              profile['fullName'] as String?;
          if (profileName != null && profileName.trim().isNotEmpty) {
            peerName = profileName.trim();
          }
          final avatar = _cleanAvatarUrl(
            profile['avatarUrl'] ?? profile['photoUrl'],
          );
          if (avatar.isNotEmpty) {
            peerAvatar = avatar;
          }
          final role = profile['role'] as String?;
          if (role != null && role.isNotEmpty) {
            peerRole = role.toUpperCase();
          }
          if (profile['location'] != null) {
            location = profile['location'] as String?;
          }
          if (profile['isVerified'] is bool) {
            isPeerVerified = profile['isVerified'] as bool;
          }
        }

        if (peerName.isEmpty) {
          peerName =
              peer['userName'] as String? ??
              peer['name'] as String? ??
              peer['fullName'] as String? ??
              'Collaborator';
        }
        if (peerHandle.isEmpty) peerHandle = peer['handle'] as String? ?? '';
        if (peerAvatar.isEmpty) {
          peerAvatar = _cleanAvatarUrl(
            peer['avatarUrl'] ??
                peer['photoUrl'] ??
                peerUser?['avatarUrl'] ??
                peerUser?['photoUrl'],
          );
        }
      }
    }

    if (peerRole == 'MEMBER' || peerRole == 'ADMIN' || peerRole == 'OWNER') {
      peerRole = 'CREATOR';
    }

    if (peerName.isEmpty) {
      peerName = (json['title'] as String?)?.isNotEmpty == true
          ? json['title'] as String
          : 'Collaborator';
    }

    final peerPresenceJson = json['peerPresence'] as Map<String, dynamic>?;
    final isOnline =
        peerPresenceJson != null
            ? (peerPresenceJson['isOnline'] as bool? ?? false)
            : (json['isOnline'] as bool? ?? false);
    final lastSeenAt =
        parseLocalDateTime(peerPresenceJson?['lastSeenAt']) ??
        parseLocalDateTime(json['lastSeenAt']);
    final lastSeen =
        json['lastSeen'] as String? ??
        (lastSeenAt != null && !isOnline
            ? formatRelativeTime(lastSeenAt)
            : null);

    final lastMessageAt =
        parseLocalDateTime(json['lastMessageAt']) ??
        parseLocalDateTime(json['updatedAt']);

    final rawLastPreview = json['lastMessagePreview'] as String?;
    final rawLastMessage = json['lastMessage'] as String?;
    final lastMessage =
        (rawLastPreview != null && rawLastPreview.isNotEmpty)
            ? rawLastPreview
            : (rawLastMessage != null && rawLastMessage.isNotEmpty)
            ? rawLastMessage
            : (json['title'] as String? ?? '');

    final lastMessageTime =
        json['lastMessageTime'] as String? ??
        (lastMessageAt != null ? formatRelativeTime(lastMessageAt) : 'New');

    ConversationRequestStatus reqStatus;
    if (json['requestStatus'] != null) {
      reqStatus = ConversationRequestStatus.fromApi(
        json['requestStatus'] as String?,
      );
    } else if (json['isRequest'] == true && json['isAccepted'] != true) {
      reqStatus = ConversationRequestStatus.requestPending;
    } else {
      reqStatus = ConversationRequestStatus.accepted;
    }

    final isRequest =
        reqStatus == ConversationRequestStatus.requestPending ||
        (json['isRequest'] as bool? ?? false);
    final isAccepted =
        (reqStatus == ConversationRequestStatus.accepted ||
            reqStatus == ConversationRequestStatus.none) &&
        (json['isAccepted'] as bool? ?? true);

    return ConversationItem(
      id: json['id'] as String? ?? '',
      peerId: peerId,
      peerName: peerName,
      peerHandle: peerHandle,
      peerRole: peerRole,
      peerAvatar: peerAvatar,
      isPeerVerified: isPeerVerified,
      isOnline: isOnline,
      lastSeen: lastSeen,
      lastSeenAt: lastSeenAt,
      lastMessage: lastMessage,
      lastMessageTime: lastMessageTime,
      lastMessageAt: lastMessageAt,
      lastMessageSenderId: json['lastMessageSenderId'] as String?,
      currentSequence: json['currentSequence']?.toString() ?? '0',
      peerLastReadSequence: peerLastReadSequence,
      peerLastDeliveredSequence: peerLastDeliveredSequence,
      unreadCount: (json['unreadCount'] as num?)?.toInt() ?? 0,
      requestStatus: reqStatus,
      initiatedById: json['initiatedById'] as String?,
      requestMessageCount: (json['requestMessageCount'] as num?)?.toInt() ?? 0,
      respondedAt: parseLocalDateTime(json['respondedAt']),
      assignmentId: json['assignmentId'] as String?,
      applicationId: json['applicationId'] as String?,
      isRequest: isRequest,
      followers: followers ?? json['followers'] as String?,
      location: location ?? json['location'] as String?,
      pinnedBrief: json['pinnedBrief'] != null
          ? PinnedBriefContext.fromJson(
              json['pinnedBrief'] as Map<String, dynamic>,
            )
          : null,
      isAccepted: isAccepted,
      isBlocked: json['isBlocked'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'peerId': peerId,
    'peerName': peerName,
    'peerHandle': peerHandle,
    'peerRole': peerRole,
    'peerAvatar': peerAvatar,
    'isPeerVerified': isPeerVerified,
    'isOnline': isOnline,
    'lastSeen': lastSeen,
    if (lastSeenAt != null) 'lastSeenAt': lastSeenAt!.toIso8601String(),
    'lastMessage': lastMessage,
    'lastMessagePreview': lastMessage,
    'lastMessageTime': lastMessageTime,
    if (lastMessageAt != null)
      'lastMessageAt': lastMessageAt!.toIso8601String(),
    if (lastMessageSenderId != null)
      'lastMessageSenderId': lastMessageSenderId,
    'currentSequence': currentSequence,
    'unreadCount': unreadCount,
    'requestStatus': requestStatus.apiValue,
    if (initiatedById != null) 'initiatedById': initiatedById,
    'requestMessageCount': requestMessageCount,
    if (respondedAt != null) 'respondedAt': respondedAt!.toIso8601String(),
    if (assignmentId != null) 'assignmentId': assignmentId,
    if (applicationId != null) 'applicationId': applicationId,
    'isRequest': isRequest,
    'followers': followers,
    'location': location,
    'pinnedBrief': pinnedBrief?.toJson(),
    'isAccepted': isAccepted,
    'isBlocked': isBlocked,
  };

  /// Factory helper to adapt a Phase 19F MessageRequestItem into a ConversationItem
  factory ConversationItem.fromMessageRequest(MessageRequestItem request) {
    final reqStatus = switch (request.status.toUpperCase()) {
      'ACCEPTED' => ConversationRequestStatus.accepted,
      'DECLINED' => ConversationRequestStatus.declined,
      _ => ConversationRequestStatus.requestPending,
    };
    return ConversationItem(
      id: request.conversationId ?? request.id,
      peerId: request.senderId,
      peerName: request.senderName,
      peerHandle:
          '@${request.senderName.toLowerCase().replaceAll(RegExp(r'\s+'), '_')}',
      peerRole: request.senderRole ?? 'CREATOR',
      peerAvatar: request.senderAvatar ?? '',
      isPeerVerified: request.isVerified,
      isOnline: false,
      lastMessage: request.initialMessage,
      lastMessageTime: request.createdAt != null
          ? formatRelativeTime(request.createdAt!)
          : 'New',
      lastMessageAt: request.createdAt,
      unreadCount: 1,
      requestStatus: reqStatus,
      initiatedById: request.senderId,
      requestMessageCount: 1,
      isRequest: true,
      isAccepted: reqStatus == ConversationRequestStatus.accepted,
      location: request.location,
      followers: request.followers,
    );
  }

  static String formatRelativeTime(DateTime dt) {
    final local = dt.toLocal();
    final now = DateTime.now();
    final diff = now.difference(local);
    if (diff.inMinutes < 60) {
      return diff.inMinutes <= 1 ? 'Just now' : '${diff.inMinutes}m ago';
    } else if (diff.inHours < 24) {
      return '${diff.inHours}h ago';
    } else if (diff.inDays < 7) {
      return '${diff.inDays}d ago';
    } else {
      return '${local.day}/${local.month}/${local.year}';
    }
  }
}

/// Phase 19F Inbound/Outbound Message Request Entity
@immutable
class MessageRequestItem {
  final String id;
  final String senderId;
  final String recipientId;
  final String? conversationId;
  final String initialMessage;
  final String status; // PENDING, ACCEPTED, DECLINED, EXPIRED, CANCELLED
  final String? declinedReason;
  final DateTime? expiresAt;
  final DateTime? createdAt;
  final DateTime? respondedAt;
  final String senderName;
  final String? senderAvatar;
  final String? senderRole;
  final String? location;
  final bool isVerified;
  final String? followers;

  const MessageRequestItem({
    required this.id,
    required this.senderId,
    required this.recipientId,
    this.conversationId,
    required this.initialMessage,
    required this.status,
    this.declinedReason,
    this.expiresAt,
    this.createdAt,
    this.respondedAt,
    this.senderName = 'Creator',
    this.senderAvatar,
    this.senderRole = 'CREATOR',
    this.location,
    this.isVerified = false,
    this.followers,
  });

  factory MessageRequestItem.fromJson(
    Map<String, dynamic> json, {
    String currentUserId = '',
  }) {
    final senderProfile = json['senderProfile'] as Map<String, dynamic>?;
    final recipientProfile = json['recipientProfile'] as Map<String, dynamic>?;
    final senderId = json['senderId'] as String? ?? '';
    final isOutgoing = currentUserId.isNotEmpty && senderId == currentUserId;
    final profile = (isOutgoing && recipientProfile != null)
        ? recipientProfile
        : senderProfile;
    return MessageRequestItem(
      id: json['id'] as String? ?? '',
      senderId: senderId,
      recipientId: json['recipientId'] as String? ?? '',
      conversationId: json['conversationId'] as String?,
      initialMessage: json['initialMessage'] as String? ?? '',
      status: (json['status'] as String? ?? 'PENDING').toUpperCase(),
      declinedReason: json['declinedReason'] as String?,
      expiresAt: parseLocalDateTime(json['expiresAt']),
      createdAt: parseLocalDateTime(json['createdAt']),
      respondedAt: parseLocalDateTime(json['respondedAt']),
      senderName:
          profile?['displayName'] as String? ??
          (isOutgoing
              ? json['recipientName'] as String?
              : json['senderName'] as String?) ??
          'Creator',
      senderAvatar: () {
        final cleaned = ConversationItem._cleanAvatarUrl(
          profile?['avatarUrl'] ??
              profile?['photoUrl'] ??
              (isOutgoing
                  ? (json['recipientAvatar'] ?? json['avatarUrl'])
                  : (json['senderAvatar'] ?? json['avatarUrl'])),
        );
        return cleaned.isEmpty ? null : cleaned;
      }(),
      senderRole:
          (profile?['role'] as String? ??
                  (isOutgoing
                      ? json['recipientRole'] as String?
                      : json['senderRole'] as String?) ??
                  'CREATOR')
              .toUpperCase(),
      location: profile?['location'] as String? ?? json['location'] as String?,
      isVerified:
          profile?['isVerified'] as bool? ??
          json['isVerified'] as bool? ??
          false,
      followers:
          profile?['followers'] as String? ?? json['followers'] as String?,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'senderId': senderId,
    'recipientId': recipientId,
    'conversationId': conversationId,
    'initialMessage': initialMessage,
    'status': status,
    'declinedReason': declinedReason,
    'expiresAt': expiresAt?.toIso8601String(),
    'createdAt': createdAt?.toIso8601String(),
    'respondedAt': respondedAt?.toIso8601String(),
    'senderProfile': {
      'displayName': senderName,
      'avatarUrl': senderAvatar,
      'role': senderRole,
      'location': location,
      'isVerified': isVerified,
    },
  };
}

/// DTO for composing introductory message requests
@immutable
class SendRequestInput {
  final String recipientId;
  final String initialMessage;

  const SendRequestInput({
    required this.recipientId,
    required this.initialMessage,
  });

  Map<String, dynamic> toJson() => {
    'recipientId': recipientId,
    'initialMessage': initialMessage,
  };
}
