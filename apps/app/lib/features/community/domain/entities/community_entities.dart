import 'package:flutter/foundation.dart';

/// Author summary returned with community posts, comments, and events
@immutable
class CommunityAuthorSummary {
  final String id;
  final String name;
  final String? firstName;
  final String? lastName;
  final String? avatarUrl;
  final String? role;
  final bool isVerified;
  final String initials;

  const CommunityAuthorSummary({
    required this.id,
    required this.name,
    this.firstName,
    this.lastName,
    this.avatarUrl,
    this.role,
    this.isVerified = false,
    required this.initials,
  });

  factory CommunityAuthorSummary.fromJson(Map<String, dynamic> json) {
    return CommunityAuthorSummary(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? 'Community Member',
      firstName: json['firstName'] as String?,
      lastName: json['lastName'] as String?,
      avatarUrl: json['avatarUrl'] as String?,
      role: json['role'] as String? ?? 'Creator',
      isVerified: json['isVerified'] as bool? ?? false,
      initials: json['initials'] as String? ?? 'CM',
    );
  }
}

/// Post type enum
enum CommunityPostType {
  announcement,
  opportunity,
  discussion,
  event,
  question;

  String toApiString() {
    switch (this) {
      case CommunityPostType.announcement:
        return 'ANNOUNCEMENT';
      case CommunityPostType.opportunity:
        return 'OPPORTUNITY';
      case CommunityPostType.discussion:
        return 'DISCUSSION';
      case CommunityPostType.event:
        return 'EVENT';
      case CommunityPostType.question:
        return 'QUESTION';
    }
  }

  static CommunityPostType fromString(String val) {
    switch (val.toUpperCase()) {
      case 'ANNOUNCEMENT':
        return CommunityPostType.announcement;
      case 'OPPORTUNITY':
        return CommunityPostType.opportunity;
      case 'EVENT':
        return CommunityPostType.event;
      case 'QUESTION':
        return CommunityPostType.question;
      case 'DISCUSSION':
      default:
        return CommunityPostType.discussion;
    }
  }

  String get displayName {
    switch (this) {
      case CommunityPostType.announcement:
        return '📢 Announcement';
      case CommunityPostType.opportunity:
        return '💼 Opportunity';
      case CommunityPostType.discussion:
        return '💬 Discussion';
      case CommunityPostType.event:
        return '🎉 Event';
      case CommunityPostType.question:
        return '❓ Question';
    }
  }
}

/// Linked assignment data
@immutable
class CommunityLinkedAssignment {
  final String id;
  final String title;
  final int budgetMin;
  final int budgetMax;
  final String currency;

  const CommunityLinkedAssignment({
    required this.id,
    required this.title,
    required this.budgetMin,
    required this.budgetMax,
    this.currency = 'INR',
  });

  factory CommunityLinkedAssignment.fromJson(Map<String, dynamic> json) {
    return CommunityLinkedAssignment(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      budgetMin: json['budgetMin'] as int? ?? 0,
      budgetMax: json['budgetMax'] as int? ?? 0,
      currency: json['currency'] as String? ?? 'INR',
    );
  }
}

/// Linked event data
@immutable
class CommunityLinkedEvent {
  final String id;
  final String title;
  final String venue;
  final DateTime? eventDate;
  final int rsvpCount;

  const CommunityLinkedEvent({
    required this.id,
    required this.title,
    required this.venue,
    this.eventDate,
    this.rsvpCount = 0,
  });

  factory CommunityLinkedEvent.fromJson(Map<String, dynamic> json) {
    return CommunityLinkedEvent(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      venue: json['venue'] as String? ?? '',
      eventDate: json['eventDate'] != null ? DateTime.tryParse(json['eventDate'].toString()) : null,
      rsvpCount: json['rsvpCount'] as int? ?? 0,
    );
  }
}

/// Community Post Item
@immutable
class CommunityPostItem {
  final String id;
  final String authorId;
  final CommunityAuthorSummary author;
  final CommunityPostType type;
  final String title;
  final String body;
  final String city;
  final List<String> tags;
  final bool isPinned;
  final String status;
  final String? linkedAssignmentId;
  final CommunityLinkedAssignment? linkedAssignment;
  final String? linkedEventId;
  final CommunityLinkedEvent? linkedEvent;
  final int applaudsCount;
  final bool hasApplauded;
  final int commentsCount;
  final DateTime createdAt;
  final DateTime updatedAt;

  const CommunityPostItem({
    required this.id,
    required this.authorId,
    required this.author,
    required this.type,
    required this.title,
    required this.body,
    required this.city,
    required this.tags,
    this.isPinned = false,
    this.status = 'ACTIVE',
    this.linkedAssignmentId,
    this.linkedAssignment,
    this.linkedEventId,
    this.linkedEvent,
    this.applaudsCount = 0,
    this.hasApplauded = false,
    this.commentsCount = 0,
    required this.createdAt,
    required this.updatedAt,
  });

  CommunityPostItem copyWith({
    int? applaudsCount,
    bool? hasApplauded,
    int? commentsCount,
    String? status,
  }) {
    return CommunityPostItem(
      id: id,
      authorId: authorId,
      author: author,
      type: type,
      title: title,
      body: body,
      city: city,
      tags: tags,
      isPinned: isPinned,
      status: status ?? this.status,
      linkedAssignmentId: linkedAssignmentId,
      linkedAssignment: linkedAssignment,
      linkedEventId: linkedEventId,
      linkedEvent: linkedEvent,
      applaudsCount: applaudsCount ?? this.applaudsCount,
      hasApplauded: hasApplauded ?? this.hasApplauded,
      commentsCount: commentsCount ?? this.commentsCount,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  factory CommunityPostItem.fromJson(Map<String, dynamic> json) {
    final authorJson = json['author'] as Map<String, dynamic>? ?? {};
    final tagsRaw = json['tags'] as List<dynamic>? ?? [];
    final linkedAssignJson = json['linkedAssignment'] as Map<String, dynamic>?;
    final linkedEventJson = json['linkedEvent'] as Map<String, dynamic>?;

    return CommunityPostItem(
      id: json['id'] as String? ?? '',
      authorId: json['authorId'] as String? ?? '',
      author: CommunityAuthorSummary.fromJson(authorJson),
      type: CommunityPostType.fromString(json['type'] as String? ?? 'DISCUSSION'),
      title: json['title'] as String? ?? '',
      body: json['body'] as String? ?? '',
      city: json['city'] as String? ?? 'Mumbai',
      tags: tagsRaw.map((e) => e.toString()).toList(),
      isPinned: json['isPinned'] as bool? ?? false,
      status: (json['status'] as String? ?? 'ACTIVE').toUpperCase(),
      linkedAssignmentId: json['linkedAssignmentId'] as String?,
      linkedAssignment: linkedAssignJson != null ? CommunityLinkedAssignment.fromJson(linkedAssignJson) : null,
      linkedEventId: json['linkedEventId'] as String?,
      linkedEvent: linkedEventJson != null ? CommunityLinkedEvent.fromJson(linkedEventJson) : null,
      applaudsCount: json['applaudsCount'] as int? ?? 0,
      hasApplauded: json['hasApplauded'] as bool? ?? false,
      commentsCount: json['commentsCount'] as int? ?? 0,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

/// Community Comment Item
@immutable
class CommunityCommentItem {
  final String id;
  final String postId;
  final String authorId;
  final CommunityAuthorSummary author;
  final String content;
  final int applaudsCount;
  final DateTime createdAt;

  const CommunityCommentItem({
    required this.id,
    required this.postId,
    required this.authorId,
    required this.author,
    required this.content,
    this.applaudsCount = 0,
    required this.createdAt,
  });

  factory CommunityCommentItem.fromJson(Map<String, dynamic> json) {
    final authorJson = json['author'] as Map<String, dynamic>? ?? {};
    return CommunityCommentItem(
      id: json['id'] as String? ?? '',
      postId: json['postId'] as String? ?? '',
      authorId: json['authorId'] as String? ?? '',
      author: CommunityAuthorSummary.fromJson(authorJson),
      content: json['content'] as String? ?? '',
      applaudsCount: json['applaudsCount'] as int? ?? 0,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

/// Community Event Item
@immutable
class CommunityEventItem {
  final String id;
  final String organizerId;
  final CommunityAuthorSummary organizer;
  final String title;
  final String description;
  final String city;
  final String venue;
  final DateTime eventDate;
  final DateTime? endDate;
  final bool isOfficial;
  final int? capacity;
  final int rsvpCount;
  final bool isRsvpd;
  final String status;
  final DateTime createdAt;

  const CommunityEventItem({
    required this.id,
    required this.organizerId,
    required this.organizer,
    required this.title,
    required this.description,
    required this.city,
    required this.venue,
    required this.eventDate,
    this.endDate,
    this.isOfficial = false,
    this.capacity,
    this.rsvpCount = 0,
    this.isRsvpd = false,
    this.status = 'UPCOMING',
    required this.createdAt,
  });

  bool get isFull => capacity != null && rsvpCount >= capacity!;

  CommunityEventItem copyWith({
    bool? isRsvpd,
    int? rsvpCount,
    String? status,
  }) {
    return CommunityEventItem(
      id: id,
      organizerId: organizerId,
      organizer: organizer,
      title: title,
      description: description,
      city: city,
      venue: venue,
      eventDate: eventDate,
      endDate: endDate,
      isOfficial: isOfficial,
      capacity: capacity,
      rsvpCount: rsvpCount ?? this.rsvpCount,
      isRsvpd: isRsvpd ?? this.isRsvpd,
      status: status ?? this.status,
      createdAt: createdAt,
    );
  }

  factory CommunityEventItem.fromJson(Map<String, dynamic> json) {
    final orgJson = json['organizer'] as Map<String, dynamic>? ?? {};
    return CommunityEventItem(
      id: json['id'] as String? ?? '',
      organizerId: json['organizerId'] as String? ?? '',
      organizer: CommunityAuthorSummary.fromJson(orgJson),
      title: json['title'] as String? ?? '',
      description: json['description'] as String? ?? '',
      city: json['city'] as String? ?? 'Mumbai',
      venue: json['venue'] as String? ?? 'TBD',
      eventDate: json['eventDate'] != null
          ? DateTime.tryParse(json['eventDate'].toString()) ?? DateTime.now()
          : DateTime.now(),
      endDate: json['endDate'] != null ? DateTime.tryParse(json['endDate'].toString()) : null,
      isOfficial: json['isOfficial'] as bool? ?? false,
      capacity: json['capacity'] as int?,
      rsvpCount: json['rsvpCount'] as int? ?? 0,
      isRsvpd: json['isRsvpd'] as bool? ?? false,
      status: (json['status'] as String? ?? 'UPCOMING').toUpperCase(),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

/// Regional Creative Hub item
@immutable
class RegionalHub {
  final String city;
  final String state;
  final String flag;
  final int memberCount;
  final bool isDefaultHome;

  const RegionalHub({
    required this.city,
    required this.state,
    this.flag = '🇮🇳',
    required this.memberCount,
    this.isDefaultHome = false,
  });
}
