import 'package:flutter/foundation.dart';

/// Enum representing the primary tabs on SCR-E01 / SCR-E02
enum ChatTab { primary, requests }

/// Message delivery and read state per SOW §7.1 & SCR-E04 / SCR-E06
enum MessageStatus { pending, sent, delivered, read, edited, deleted }

/// Supported attachment types per SCR-E06 & SCR-E07
enum AttachmentType { image, video, document, brief }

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
  final String url;
  final String? mimeType;
  final String? thumbnailUrl;
  final int? pageCount;

  const MessageAttachment({
    required this.id,
    this.mediaAssetId,
    required this.type,
    required this.fileName,
    required this.fileSize,
    required this.url,
    this.mimeType,
    this.thumbnailUrl,
    this.pageCount,
  });

  MessageAttachment copyWith({
    String? id,
    String? mediaAssetId,
    AttachmentType? type,
    String? fileName,
    String? fileSize,
    String? url,
    String? mimeType,
    String? thumbnailUrl,
    int? pageCount,
  }) {
    return MessageAttachment(
      id: id ?? this.id,
      mediaAssetId: mediaAssetId ?? this.mediaAssetId,
      type: type ?? this.type,
      fileName: fileName ?? this.fileName,
      fileSize: fileSize ?? this.fileSize,
      url: url ?? this.url,
      mimeType: mimeType ?? this.mimeType,
      thumbnailUrl: thumbnailUrl ?? this.thumbnailUrl,
      pageCount: pageCount ?? this.pageCount,
    );
  }

  factory MessageAttachment.fromJson(Map<String, dynamic> json) {
    final id = json['attachmentId'] as String? ?? json['id'] as String? ?? '';
    final mediaAssetId = json['mediaAssetId'] as String?;
    final fileName = json['fileName'] as String? ?? json['originalName'] as String? ?? 'Attachment';
    final mimeType = json['mimeType'] as String?;

    String fileSizeStr;
    final rawSize = json['fileSize'] ?? json['byteSize'];
    if (rawSize is int) {
      if (rawSize >= 1024 * 1024) {
        fileSizeStr = '${(rawSize / (1024 * 1024)).toStringAsFixed(1)} MB';
      } else if (rawSize >= 1024) {
        fileSizeStr = '${(rawSize / 1024).toStringAsFixed(1)} KB';
      } else {
        fileSizeStr = '$rawSize B';
      }
    } else if (rawSize is String && rawSize.isNotEmpty) {
      fileSizeStr = rawSize;
    } else {
      fileSizeStr = 'Attachment';
    }

    final url = json['downloadUrl'] as String? ?? json['url'] as String? ?? '';

    AttachmentType attType;
    final typeStr = json['type'] as String?;
    if (typeStr != null && typeStr.isNotEmpty) {
      attType = AttachmentType.values.firstWhere(
        (e) => e.name.toLowerCase() == typeStr.toLowerCase(),
        orElse: () => AttachmentType.document,
      );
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

    return MessageAttachment(
      id: id,
      mediaAssetId: mediaAssetId,
      type: attType,
      fileName: fileName,
      fileSize: fileSizeStr,
      url: url,
      mimeType: mimeType,
      thumbnailUrl: json['thumbnailUrl'] as String?,
      pageCount: json['pageCount'] as int?,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    if (mediaAssetId != null) 'mediaAssetId': mediaAssetId,
    'type': type.name,
    'fileName': fileName,
    'fileSize': fileSize,
    'url': url,
    if (mimeType != null) 'mimeType': mimeType,
    'thumbnailUrl': thumbnailUrl,
    'pageCount': pageCount,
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
  final List<MessageAttachment> attachments;
  final List<String> mediaAssetIds;
  final DateTime? deletedAt;
  final DateTime? updatedAt;
  final bool isSecurityShielded;
  final MessageAttachment? _legacyAttachment;

  MessageAttachment? get attachment => attachments.isNotEmpty ? attachments.first : _legacyAttachment;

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
    MessageAttachment? attachment,
    this.attachments = const [],
    this.mediaAssetIds = const [],
    this.deletedAt,
    this.updatedAt,
    this.isSecurityShielded = false,
  })  : _legacyAttachment = attachment;

  /// Monotonic sequence parsed as BigInt for strict numeric ordering (not lexicographical).
  BigInt get sequenceNumber => BigInt.tryParse(sequence) ?? BigInt.zero;

  /// Whether this message has been soft-deleted by sender or moderator.
  bool get isDeleted => deletedAt != null || status == MessageStatus.deleted;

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

    final timeComp = a.timestamp.compareTo(b.timestamp);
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
    MessageAttachment? attachment,
    List<MessageAttachment>? attachments,
    List<String>? mediaAssetIds,
    DateTime? deletedAt,
    DateTime? updatedAt,
    bool? isSecurityShielded,
  }) {
    final effectiveAttachments = attachments ?? (attachment != null ? [attachment] : this.attachments);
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

    final resolvedAvatar = isMe
        ? null
        : (json['senderAvatar'] as String? ??
              (peerAvatar.isNotEmpty ? peerAvatar : null));

    final rawDeletedAt = json['deletedAt'];
    final deletedAt = rawDeletedAt != null
        ? DateTime.tryParse(rawDeletedAt.toString())
        : null;

    final rawUpdatedAt = json['updatedAt'];
    final updatedAt = rawUpdatedAt != null
        ? DateTime.tryParse(rawUpdatedAt.toString())
        : null;

    final rawStatus =
        (json['status'] as String? ?? json['deliveryStatus'] as String? ?? '')
            .toLowerCase();
    MessageStatus status;
    if (deletedAt != null || rawStatus == 'deleted') {
      status = MessageStatus.deleted;
    } else if (rawStatus == 'edited') {
      status = MessageStatus.edited;
    } else {
      status = MessageStatus.values.firstWhere(
        (e) => e.name.toLowerCase() == rawStatus,
        orElse: () => MessageStatus.delivered,
      );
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
        MessageAttachment.fromJson(Map<String, dynamic>.from(json['attachment'] as Map))
      ];
    }

    final rawMediaIds = json['mediaAssetIds'] as List?;
    final mediaAssetIds = rawMediaIds != null
        ? rawMediaIds.map((e) => e.toString()).toList()
        : (parsedAttachments.isNotEmpty
            ? parsedAttachments.map((a) => a.mediaAssetId ?? a.id).where((id) => id.isNotEmpty).toList()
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
      timestamp: json['timestamp'] != null
          ? DateTime.tryParse(json['timestamp'].toString()) ?? DateTime.now()
          : (json['createdAt'] != null
                ? DateTime.tryParse(json['createdAt'].toString()) ??
                      DateTime.now()
                : DateTime.now()),
      status: status,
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
    'status': status.name,
    'attachment': attachment?.toJson(),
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
  final String peerRole; // BRAND, CREATOR, PRODUCTION HOUSE, etc.
  final String peerAvatar;
  final bool isPeerVerified;
  final bool isOnline;
  final String? lastSeen;
  final String lastMessage;
  final String lastMessageTime;
  final int unreadCount;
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
    required this.lastMessage,
    required this.lastMessageTime,
    this.unreadCount = 0,
    this.isRequest = false,
    this.followers,
    this.location,
    this.pinnedBrief,
    this.isAccepted = true,
    this.isBlocked = false,
  });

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
    String? lastMessage,
    String? lastMessageTime,
    int? unreadCount,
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
      lastMessage: lastMessage ?? this.lastMessage,
      lastMessageTime: lastMessageTime ?? this.lastMessageTime,
      unreadCount: unreadCount ?? this.unreadCount,
      isRequest: isRequest ?? this.isRequest,
      followers: followers ?? this.followers,
      location: location ?? this.location,
      pinnedBrief: pinnedBrief ?? this.pinnedBrief,
      isAccepted: isAccepted ?? this.isAccepted,
      isBlocked: isBlocked ?? this.isBlocked,
    );
  }

  factory ConversationItem.fromJson(
    Map<String, dynamic> json, {
    String currentUserId = '',
  }) {
    String peerId = json['peerId'] as String? ?? '';
    String peerName = json['peerName'] as String? ?? '';
    String peerHandle = json['peerHandle'] as String? ?? '';
    String peerRole = (json['peerRole'] as String? ?? 'CREATOR').toUpperCase();
    String peerAvatar = json['peerAvatar'] as String? ?? '';
    bool isPeerVerified = json['isPeerVerified'] as bool? ?? false;
    String? location = json['location'] as String?;
    String? followers = json['followers'] as String?;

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
      peer ??= participants.isNotEmpty ? participants.first : null;

      if (peer is Map) {
        if (peerId.isEmpty) peerId = peer['userId'] as String? ?? '';
        final profile = peer['profile'] as Map<String, dynamic>?;
        if (profile != null) {
          final profileName =
              profile['displayName'] as String? ??
              profile['name'] as String? ??
              profile['fullName'] as String?;
          if (profileName != null && profileName.trim().isNotEmpty) {
            peerName = profileName.trim();
          }
          final avatar = profile['avatarUrl'] as String?;
          if (avatar != null && avatar.isNotEmpty) {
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
              json['title'] as String? ??
              'User';
        }
        if (peerHandle.isEmpty) peerHandle = peer['handle'] as String? ?? '';
        if (peerAvatar.isEmpty) peerAvatar = peer['avatarUrl'] as String? ?? '';
      }
    }

    if (peerRole == 'MEMBER' || peerRole == 'ADMIN' || peerRole == 'OWNER') {
      peerRole = 'CREATOR';
    }

    if (peerName.isEmpty) {
      peerName = json['title'] as String? ?? 'User';
    }

    return ConversationItem(
      id: json['id'] as String? ?? '',
      peerId: peerId,
      peerName: peerName,
      peerHandle: peerHandle,
      peerRole: peerRole,
      peerAvatar: peerAvatar,
      isPeerVerified: isPeerVerified,
      isOnline: json['isOnline'] as bool? ?? false,
      lastSeen: json['lastSeen'] as String?,
      lastMessage:
          json['lastMessage'] as String? ?? (json['title'] as String? ?? ''),
      lastMessageTime: json['lastMessageTime'] as String? ?? 'Recently',
      unreadCount: json['unreadCount'] as int? ?? 0,
      isRequest: json['isRequest'] as bool? ?? false,
      followers: followers ?? json['followers'] as String?,
      location: location ?? json['location'] as String?,
      pinnedBrief: json['pinnedBrief'] != null
          ? PinnedBriefContext.fromJson(
              json['pinnedBrief'] as Map<String, dynamic>,
            )
          : null,
      isAccepted: json['isAccepted'] as bool? ?? true,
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
    'lastMessage': lastMessage,
    'lastMessageTime': lastMessageTime,
    'unreadCount': unreadCount,
    'isRequest': isRequest,
    'followers': followers,
    'location': location,
    'pinnedBrief': pinnedBrief?.toJson(),
    'isAccepted': isAccepted,
    'isBlocked': isBlocked,
  };

  /// Factory helper to adapt a Phase 19F MessageRequestItem into a ConversationItem
  factory ConversationItem.fromMessageRequest(MessageRequestItem request) {
    return ConversationItem(
      id: request.id,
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
          ? _formatRelativeTime(request.createdAt!)
          : 'Recently',
      unreadCount: 1,
      isRequest: true,
      isAccepted: request.status == 'ACCEPTED',
      location: request.location,
      followers: request.followers,
    );
  }

  static String _formatRelativeTime(DateTime dt) {
    final now = DateTime.now();
    final diff = now.difference(dt);
    if (diff.inMinutes < 60) {
      return diff.inMinutes <= 1 ? 'Just now' : '${diff.inMinutes}m ago';
    } else if (diff.inHours < 24) {
      return '${diff.inHours}h ago';
    } else if (diff.inDays < 7) {
      return '${diff.inDays}d ago';
    } else {
      return '${dt.day}/${dt.month}/${dt.year}';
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
      expiresAt: json['expiresAt'] != null
          ? DateTime.tryParse(json['expiresAt'].toString())
          : null,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
      respondedAt: json['respondedAt'] != null
          ? DateTime.tryParse(json['respondedAt'].toString())
          : null,
      senderName:
          profile?['displayName'] as String? ??
          (isOutgoing
              ? json['recipientName'] as String?
              : json['senderName'] as String?) ??
          'Creator',
      senderAvatar:
          profile?['avatarUrl'] as String? ??
          (isOutgoing
              ? json['recipientAvatar'] as String?
              : json['senderAvatar'] as String?),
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
