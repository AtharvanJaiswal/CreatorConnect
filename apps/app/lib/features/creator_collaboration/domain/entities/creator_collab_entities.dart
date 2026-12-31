import 'package:flutter/foundation.dart';

/// Backend-eligible roles allowed to create or express interest in peer
/// Creator Collaboration Requests (verified against `collaboration-request.policy.ts`).
abstract final class CollabRolePolicy {
  static const List<String> eligibleRoles = [
    'CREATOR',
    'PROFESSIONAL',
    'PODCASTER',
  ];

  static bool hasEligibleRole(Iterable<String> roles, [String? activeRole]) {
    for (final role in roles) {
      if (eligibleRoles.contains(role.trim().toUpperCase())) {
        return true;
      }
    }
    if (activeRole != null &&
        eligibleRoles.contains(activeRole.trim().toUpperCase())) {
      return true;
    }
    return false;
  }
}

enum CollabRequestStatus {
  draft,
  published,
  paused,
  filled,
  closed,
  cancelled,
  expired,
  unknown;

  String get apiValue => switch (this) {
    CollabRequestStatus.draft => 'DRAFT',
    CollabRequestStatus.published => 'PUBLISHED',
    CollabRequestStatus.paused => 'PAUSED',
    CollabRequestStatus.filled => 'FILLED',
    CollabRequestStatus.closed => 'CLOSED',
    CollabRequestStatus.cancelled => 'CANCELLED',
    CollabRequestStatus.expired => 'EXPIRED',
    CollabRequestStatus.unknown => 'UNKNOWN',
  };

  String get label => switch (this) {
    CollabRequestStatus.draft => 'Draft',
    CollabRequestStatus.published => 'Open for collaboration',
    CollabRequestStatus.paused => 'Paused',
    CollabRequestStatus.filled => 'All roles filled',
    CollabRequestStatus.closed => 'Closed',
    CollabRequestStatus.cancelled => 'Cancelled',
    CollabRequestStatus.expired => 'Response deadline passed',
    CollabRequestStatus.unknown => 'Status unavailable',
  };

  bool get isTerminal =>
      this == CollabRequestStatus.closed ||
      this == CollabRequestStatus.cancelled ||
      this == CollabRequestStatus.expired;

  bool get isOpenForInterests => this == CollabRequestStatus.published;

  bool get canEdit =>
      this == CollabRequestStatus.draft ||
      this == CollabRequestStatus.published ||
      this == CollabRequestStatus.paused;

  bool get canPublish =>
      this == CollabRequestStatus.draft || this == CollabRequestStatus.paused;

  bool get canPause => this == CollabRequestStatus.published;

  bool get canClose =>
      this == CollabRequestStatus.published ||
      this == CollabRequestStatus.paused ||
      this == CollabRequestStatus.filled;

  bool get canCancel =>
      this == CollabRequestStatus.draft ||
      this == CollabRequestStatus.published ||
      this == CollabRequestStatus.paused ||
      this == CollabRequestStatus.filled;

  static CollabRequestStatus fromApi(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'DRAFT':
        return CollabRequestStatus.draft;
      case 'PUBLISHED':
        return CollabRequestStatus.published;
      case 'PAUSED':
        return CollabRequestStatus.paused;
      case 'FILLED':
        return CollabRequestStatus.filled;
      case 'CLOSED':
        return CollabRequestStatus.closed;
      case 'CANCELLED':
        return CollabRequestStatus.cancelled;
      case 'EXPIRED':
        return CollabRequestStatus.expired;
      default:
        return CollabRequestStatus.unknown;
    }
  }
}

enum CollabInterestStatus {
  submitted,
  underReview,
  shortlisted,
  selected,
  declined,
  withdrawn,
  unknown;

  String get apiValue => switch (this) {
    CollabInterestStatus.submitted => 'SUBMITTED',
    CollabInterestStatus.underReview => 'UNDER_REVIEW',
    CollabInterestStatus.shortlisted => 'SHORTLISTED',
    CollabInterestStatus.selected => 'SELECTED',
    CollabInterestStatus.declined => 'DECLINED',
    CollabInterestStatus.withdrawn => 'WITHDRAWN',
    CollabInterestStatus.unknown => 'UNKNOWN',
  };

  String get label => switch (this) {
    CollabInterestStatus.submitted => 'Submitted',
    CollabInterestStatus.underReview => 'Under review',
    CollabInterestStatus.shortlisted => 'Shortlisted',
    CollabInterestStatus.selected => 'Selected',
    CollabInterestStatus.declined => 'Declined',
    CollabInterestStatus.withdrawn => 'Withdrawn',
    CollabInterestStatus.unknown => 'Status unavailable',
  };

  bool get canWithdraw =>
      this == CollabInterestStatus.submitted ||
      this == CollabInterestStatus.underReview ||
      this == CollabInterestStatus.shortlisted;

  bool get canShortlist =>
      this == CollabInterestStatus.submitted ||
      this == CollabInterestStatus.underReview;

  bool get canSelect =>
      this == CollabInterestStatus.submitted ||
      this == CollabInterestStatus.underReview ||
      this == CollabInterestStatus.shortlisted;

  bool get canDecline =>
      this == CollabInterestStatus.submitted ||
      this == CollabInterestStatus.underReview ||
      this == CollabInterestStatus.shortlisted;

  static CollabInterestStatus fromApi(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'SUBMITTED':
        return CollabInterestStatus.submitted;
      case 'UNDER_REVIEW':
        return CollabInterestStatus.underReview;
      case 'SHORTLISTED':
        return CollabInterestStatus.shortlisted;
      case 'SELECTED':
        return CollabInterestStatus.selected;
      case 'DECLINED':
        return CollabInterestStatus.declined;
      case 'WITHDRAWN':
        return CollabInterestStatus.withdrawn;
      default:
        return CollabInterestStatus.unknown;
    }
  }
}

enum CollabWorkMode {
  remote,
  hybrid,
  inPerson,
  unknown;

  String get apiValue => switch (this) {
    CollabWorkMode.remote => 'REMOTE',
    CollabWorkMode.hybrid => 'HYBRID',
    CollabWorkMode.inPerson => 'IN_PERSON',
    CollabWorkMode.unknown => 'REMOTE',
  };

  String get label => switch (this) {
    CollabWorkMode.remote => 'Remote',
    CollabWorkMode.hybrid => 'Hybrid',
    CollabWorkMode.inPerson => 'In person',
    CollabWorkMode.unknown => 'Flexible',
  };

  static CollabWorkMode fromApi(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'REMOTE':
        return CollabWorkMode.remote;
      case 'HYBRID':
        return CollabWorkMode.hybrid;
      case 'IN_PERSON':
        return CollabWorkMode.inPerson;
      default:
        return CollabWorkMode.unknown;
    }
  }
}

enum CollabSortOption {
  latest,
  deadline,
  relevance;

  String get apiValue => switch (this) {
    CollabSortOption.latest => 'latest',
    CollabSortOption.deadline => 'deadline',
    CollabSortOption.relevance => 'relevance',
  };

  String get label => switch (this) {
    CollabSortOption.latest => 'Newest first',
    CollabSortOption.deadline => 'Deadline soonest',
    CollabSortOption.relevance => 'Most relevant',
  };
}

@immutable
class CollabAuthorSummary {
  final String userId;
  final String displayName;
  final String? avatarUrl;
  final List<String> roles;
  final bool isVerified;
  final String? city;
  final String? countryCode;

  const CollabAuthorSummary({
    required this.userId,
    required this.displayName,
    this.avatarUrl,
    this.roles = const [],
    this.isVerified = false,
    this.city,
    this.countryCode,
  });

  String get locationLabel {
    final parts = <String>[
      if (city != null && city!.trim().isNotEmpty) city!.trim(),
      if (countryCode != null && countryCode!.trim().isNotEmpty)
        countryCode!.trim().toUpperCase(),
    ];
    return parts.join(', ');
  }

  factory CollabAuthorSummary.fromJson(Map<String, dynamic> json) {
    return CollabAuthorSummary(
      userId: (json['userId'] ?? '').toString(),
      displayName: (json['displayName'] ?? 'CreatorPeep User').toString(),
      avatarUrl: json['avatarUrl']?.toString(),
      roles: (json['roles'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      isVerified: json['isVerified'] == true,
      city: json['city']?.toString(),
      countryCode: json['countryCode']?.toString(),
    );
  }
}

@immutable
class CollabCategorySummary {
  final String id;
  final String slug;
  final String name;

  const CollabCategorySummary({
    required this.id,
    required this.slug,
    required this.name,
  });

  factory CollabCategorySummary.fromJson(Map<String, dynamic> json) {
    return CollabCategorySummary(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
    );
  }
}

@immutable
class CollabSkillSummary {
  final String id;
  final String slug;
  final String name;

  const CollabSkillSummary({
    required this.id,
    required this.slug,
    required this.name,
  });

  factory CollabSkillSummary.fromJson(Map<String, dynamic> json) {
    return CollabSkillSummary(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
    );
  }
}

@immutable
class CollabRoleRequirement {
  final String id;
  final String roleTitle;
  final String? description;
  final int requiredCount;
  final int selectedCount;
  final int openSlots;
  final int displayOrder;

  const CollabRoleRequirement({
    required this.id,
    required this.roleTitle,
    this.description,
    required this.requiredCount,
    this.selectedCount = 0,
    required this.openSlots,
    this.displayOrder = 0,
  });

  bool get isFilled => openSlots <= 0;

  factory CollabRoleRequirement.fromJson(Map<String, dynamic> json) {
    final requiredCount = (json['requiredCount'] as num?)?.toInt() ?? 1;
    final selectedCount = (json['selectedCount'] as num?)?.toInt() ?? 0;
    final rawOpen = (json['openSlots'] as num?)?.toInt();
    return CollabRoleRequirement(
      id: (json['id'] ?? '').toString(),
      roleTitle: (json['roleTitle'] ?? '').toString(),
      description: json['description']?.toString(),
      requiredCount: requiredCount,
      selectedCount: selectedCount,
      openSlots: rawOpen ?? (requiredCount - selectedCount).clamp(0, requiredCount),
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
    );
  }
}

@immutable
class CollabMediaItem {
  final String id;
  final String mediaAssetId;
  final String mediaType;
  final String mimeType;
  final String originalName;
  final String? downloadUrl;
  final String? thumbnailUrl;
  final String? previewUrl;
  final int? expiresInSeconds;
  final int displayOrder;

  const CollabMediaItem({
    required this.id,
    required this.mediaAssetId,
    required this.mediaType,
    required this.mimeType,
    required this.originalName,
    this.downloadUrl,
    this.thumbnailUrl,
    this.previewUrl,
    this.expiresInSeconds,
    this.displayOrder = 0,
  });

  String? get bestImageUrl =>
      thumbnailUrl ?? previewUrl ?? (isImage ? downloadUrl : null);

  bool get isImage => mediaType.toUpperCase() == 'IMAGE';
  bool get isVideo => mediaType.toUpperCase() == 'VIDEO';

  factory CollabMediaItem.fromJson(Map<String, dynamic> json) {
    return CollabMediaItem(
      id: (json['id'] ?? json['mediaAssetId'] ?? '').toString(),
      mediaAssetId: (json['mediaAssetId'] ?? '').toString(),
      mediaType: (json['mediaType'] ?? 'DOCUMENT').toString(),
      mimeType: (json['mimeType'] ?? 'application/octet-stream').toString(),
      originalName: (json['originalName'] ?? 'Attachment').toString(),
      downloadUrl: json['downloadUrl']?.toString(),
      thumbnailUrl: json['thumbnailUrl']?.toString(),
      previewUrl: json['previewUrl']?.toString(),
      expiresInSeconds: (json['expiresInSeconds'] as num?)?.toInt(),
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
    );
  }
}

@immutable
class CollabViewerState {
  final bool isAuthor;
  final bool hasResponded;
  final String? myInterestId;
  final CollabInterestStatus? myInterestStatus;
  final String? conversationId;

  const CollabViewerState({
    required this.isAuthor,
    required this.hasResponded,
    this.myInterestId,
    this.myInterestStatus,
    this.conversationId,
  });

  factory CollabViewerState.fromJson(Map<String, dynamic> json) {
    final rawStatus = json['myInterestStatus']?.toString();
    return CollabViewerState(
      isAuthor: json['isAuthor'] == true,
      hasResponded: json['hasResponded'] == true,
      myInterestId: json['myInterestId']?.toString(),
      myInterestStatus: rawStatus != null && rawStatus.isNotEmpty
          ? CollabInterestStatus.fromApi(rawStatus)
          : null,
      conversationId: json['conversationId']?.toString(),
    );
  }
}

@immutable
class CollabRequestEntity {
  final String id;
  final String authorUserId;
  final CollabAuthorSummary author;
  final CollabCategorySummary? category;
  final String title;
  final String summary;
  final String collaborationGoal;
  final String? deliverableSummary;
  final CollabWorkMode workMode;
  final String? rawWorkMode;
  final String? countryCode;
  final String? city;
  final String? timezone;
  final List<String> vibeTags;
  final List<CollabSkillSummary> skills;
  final List<CollabRoleRequirement> roles;
  final List<CollabMediaItem> media;
  final CollabRequestStatus status;
  final String? rawStatus;
  final DateTime? responseDeadline;
  final DateTime? publishedAt;
  final DateTime? closedAt;
  final DateTime? cancelledAt;
  final String? cancellationReason;
  final int interestCount;
  final int version;
  final CollabViewerState? viewerState;
  final DateTime createdAt;
  final DateTime updatedAt;

  const CollabRequestEntity({
    required this.id,
    required this.authorUserId,
    required this.author,
    this.category,
    required this.title,
    required this.summary,
    required this.collaborationGoal,
    this.deliverableSummary,
    required this.workMode,
    this.rawWorkMode,
    this.countryCode,
    this.city,
    this.timezone,
    this.vibeTags = const [],
    this.skills = const [],
    this.roles = const [],
    this.media = const [],
    required this.status,
    this.rawStatus,
    this.responseDeadline,
    this.publishedAt,
    this.closedAt,
    this.cancelledAt,
    this.cancellationReason,
    this.interestCount = 0,
    this.version = 1,
    this.viewerState,
    required this.createdAt,
    required this.updatedAt,
  });

  int get totalOpenSlots =>
      roles.fold<int>(0, (sum, role) => sum + role.openSlots);

  int get totalRequiredSlots =>
      roles.fold<int>(0, (sum, role) => sum + role.requiredCount);

  String get locationDisplay {
    final parts = <String>[
      if (city != null && city!.trim().isNotEmpty) city!.trim(),
      if (countryCode != null && countryCode!.trim().isNotEmpty)
        countryCode!.trim().toUpperCase(),
    ];
    if (parts.isEmpty) {
      return workMode == CollabWorkMode.remote ? 'Anywhere (Remote)' : workMode.label;
    }
    return parts.join(', ');
  }

  DateTime get feedSortTimestamp => publishedAt ?? createdAt;

  bool isOwnedByUser(String? currentUserId) {
    if (viewerState != null) return viewerState!.isAuthor;
    if (currentUserId == null || currentUserId.trim().isEmpty) return false;
    return authorUserId == currentUserId.trim();
  }

  CollabRequestStatus get effectiveStatus {
    if (status == CollabRequestStatus.published &&
        responseDeadline != null &&
        !responseDeadline!.isAfter(DateTime.now().toUtc())) {
      return CollabRequestStatus.expired;
    }
    return status;
  }

  CollabRequestEntity copyWith({
    CollabRequestStatus? status,
    int? version,
    int? interestCount,
    List<CollabRoleRequirement>? roles,
    CollabViewerState? viewerState,
  }) {
    return CollabRequestEntity(
      id: id,
      authorUserId: authorUserId,
      author: author,
      category: category,
      title: title,
      summary: summary,
      collaborationGoal: collaborationGoal,
      deliverableSummary: deliverableSummary,
      workMode: workMode,
      rawWorkMode: rawWorkMode,
      countryCode: countryCode,
      city: city,
      timezone: timezone,
      vibeTags: vibeTags,
      skills: skills,
      roles: roles ?? this.roles,
      media: media,
      status: status ?? this.status,
      rawStatus: rawStatus,
      responseDeadline: responseDeadline,
      publishedAt: publishedAt,
      closedAt: closedAt,
      cancelledAt: cancelledAt,
      cancellationReason: cancellationReason,
      interestCount: interestCount ?? this.interestCount,
      version: version ?? this.version,
      viewerState: viewerState ?? this.viewerState,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  factory CollabRequestEntity.fromJson(Map<String, dynamic> json) {
    final rawStatus = json['status']?.toString();
    final rawWorkMode = json['workMode']?.toString();
    return CollabRequestEntity(
      id: (json['id'] ?? '').toString(),
      authorUserId: (json['authorUserId'] ?? '').toString(),
      author: json['author'] is Map
          ? CollabAuthorSummary.fromJson(
              Map<String, dynamic>.from(json['author'] as Map),
            )
          : CollabAuthorSummary(
              userId: (json['authorUserId'] ?? '').toString(),
              displayName: 'CreatorPeep User',
            ),
      category: json['category'] is Map
          ? CollabCategorySummary.fromJson(
              Map<String, dynamic>.from(json['category'] as Map),
            )
          : null,
      title: (json['title'] ?? '').toString(),
      summary: (json['summary'] ?? '').toString(),
      collaborationGoal: (json['collaborationGoal'] ?? '').toString(),
      deliverableSummary: json['deliverableSummary']?.toString(),
      workMode: CollabWorkMode.fromApi(rawWorkMode),
      rawWorkMode: rawWorkMode,
      countryCode: json['countryCode']?.toString(),
      city: json['city']?.toString(),
      timezone: json['timezone']?.toString(),
      vibeTags: (json['vibeTags'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      skills: (json['skills'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((e) => CollabSkillSummary.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      roles: (json['roles'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map(
            (e) =>
                CollabRoleRequirement.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      media: (json['media'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((e) => CollabMediaItem.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      status: CollabRequestStatus.fromApi(rawStatus),
      rawStatus: rawStatus,
      responseDeadline: _parseDate(json['responseDeadline']),
      publishedAt: _parseDate(json['publishedAt']),
      closedAt: _parseDate(json['closedAt']),
      cancelledAt: _parseDate(json['cancelledAt']),
      cancellationReason: json['cancellationReason']?.toString(),
      interestCount: (json['interestCount'] as num?)?.toInt() ?? 0,
      version: (json['version'] as num?)?.toInt() ?? 1,
      viewerState: json['viewerState'] is Map
          ? CollabViewerState.fromJson(
              Map<String, dynamic>.from(json['viewerState'] as Map),
            )
          : null,
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
      updatedAt: _parseDate(json['updatedAt']) ?? DateTime.now().toUtc(),
    );
  }
}

@immutable
class CollabRequestSummary {
  final String id;
  final String title;
  final CollabRequestStatus status;
  final CollabWorkMode workMode;
  final String authorUserId;

  const CollabRequestSummary({
    required this.id,
    required this.title,
    required this.status,
    required this.workMode,
    required this.authorUserId,
  });

  factory CollabRequestSummary.fromJson(Map<String, dynamic> json) {
    return CollabRequestSummary(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? 'Collaboration Request').toString(),
      status: CollabRequestStatus.fromApi(json['status']?.toString()),
      workMode: CollabWorkMode.fromApi(json['workMode']?.toString()),
      authorUserId: (json['authorUserId'] ?? '').toString(),
    );
  }
}

@immutable
class CollabInterestAttachment {
  final String mediaAssetId;
  final String mediaType;
  final String mimeType;
  final String originalName;
  final String? downloadUrl;
  final String? thumbnailUrl;
  final int? expiresInSeconds;

  const CollabInterestAttachment({
    required this.mediaAssetId,
    required this.mediaType,
    required this.mimeType,
    required this.originalName,
    this.downloadUrl,
    this.thumbnailUrl,
    this.expiresInSeconds,
  });

  bool get isImage => mediaType.toUpperCase() == 'IMAGE';

  factory CollabInterestAttachment.fromJson(Map<String, dynamic> json) {
    return CollabInterestAttachment(
      mediaAssetId: (json['mediaAssetId'] ?? '').toString(),
      mediaType: (json['mediaType'] ?? 'DOCUMENT').toString(),
      mimeType: (json['mimeType'] ?? 'application/octet-stream').toString(),
      originalName: (json['originalName'] ?? 'Attachment').toString(),
      downloadUrl: json['downloadUrl']?.toString(),
      thumbnailUrl: json['thumbnailUrl']?.toString(),
      expiresInSeconds: (json['expiresInSeconds'] as num?)?.toInt(),
    );
  }
}

@immutable
class CollabInterestEntity {
  final String id;
  final String requestId;
  final String roleRequirementId;
  final String roleTitle;
  final String responderUserId;
  final CollabAuthorSummary responder;
  final String pitch;
  final List<String> portfolioLinks;
  final List<CollabInterestAttachment> attachments;
  final CollabInterestStatus status;
  final String? rawStatus;
  final String? authorDecisionNote;
  final String? conversationId;
  final DateTime? selectedAt;
  final DateTime? declinedAt;
  final DateTime? withdrawnAt;
  final int version;
  final DateTime createdAt;
  final DateTime updatedAt;
  final CollabRequestSummary? requestSummary;

  const CollabInterestEntity({
    required this.id,
    required this.requestId,
    required this.roleRequirementId,
    required this.roleTitle,
    required this.responderUserId,
    required this.responder,
    required this.pitch,
    this.portfolioLinks = const [],
    this.attachments = const [],
    required this.status,
    this.rawStatus,
    this.authorDecisionNote,
    this.conversationId,
    this.selectedAt,
    this.declinedAt,
    this.withdrawnAt,
    this.version = 1,
    required this.createdAt,
    required this.updatedAt,
    this.requestSummary,
  });

  factory CollabInterestEntity.fromJson(Map<String, dynamic> json) {
    final rawStatus = json['status']?.toString();
    return CollabInterestEntity(
      id: (json['id'] ?? '').toString(),
      requestId: (json['requestId'] ?? '').toString(),
      roleRequirementId: (json['roleRequirementId'] ?? '').toString(),
      roleTitle: (json['roleTitle'] ?? 'Collaborator').toString(),
      responderUserId: (json['responderUserId'] ?? '').toString(),
      responder: json['responder'] is Map
          ? CollabAuthorSummary.fromJson(
              Map<String, dynamic>.from(json['responder'] as Map),
            )
          : CollabAuthorSummary(
              userId: (json['responderUserId'] ?? '').toString(),
              displayName: 'CreatorPeep User',
            ),
      pitch: (json['pitch'] ?? '').toString(),
      portfolioLinks: (json['portfolioLinks'] as List<dynamic>? ?? const [])
          .map((e) => e.toString())
          .toList(),
      attachments: (json['attachments'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map(
            (e) =>
                CollabInterestAttachment.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList(),
      status: CollabInterestStatus.fromApi(rawStatus),
      rawStatus: rawStatus,
      authorDecisionNote: json['authorDecisionNote']?.toString(),
      conversationId: json['conversationId']?.toString(),
      selectedAt: _parseDate(json['selectedAt']),
      declinedAt: _parseDate(json['declinedAt']),
      withdrawnAt: _parseDate(json['withdrawnAt']),
      version: (json['version'] as num?)?.toInt() ?? 1,
      createdAt: _parseDate(json['createdAt']) ?? DateTime.now().toUtc(),
      updatedAt: _parseDate(json['updatedAt']) ?? DateTime.now().toUtc(),
      requestSummary: json['requestSummary'] is Map
          ? CollabRequestSummary.fromJson(
              Map<String, dynamic>.from(json['requestSummary'] as Map),
            )
          : null,
    );
  }
}

@immutable
class CollabSelectInterestResult {
  final CollabRequestEntity request;
  final CollabInterestEntity interest;
  final String? conversationId;

  const CollabSelectInterestResult({
    required this.request,
    required this.interest,
    this.conversationId,
  });

  factory CollabSelectInterestResult.fromJson(Map<String, dynamic> json) {
    final conv = json['conversationId']?.toString();
    final interest = CollabInterestEntity.fromJson(
      Map<String, dynamic>.from((json['interest'] as Map?) ?? const {}),
    );
    return CollabSelectInterestResult(
      request: CollabRequestEntity.fromJson(
        Map<String, dynamic>.from((json['request'] as Map?) ?? const {}),
      ),
      interest: interest,
      conversationId: conv ?? interest.conversationId,
    );
  }
}

@immutable
class CollabPageResult<T> {
  final List<T> items;
  final String? nextCursor;
  final bool hasMore;

  const CollabPageResult({
    required this.items,
    this.nextCursor,
    this.hasMore = false,
  });
}

@immutable
class CollabDiscoveryFilter {
  final String query;
  final String? categoryId;
  final List<String> skillIds;
  final String? vibe;
  final CollabWorkMode? workMode;
  final String? countryCode;
  final String? city;
  final bool includeRemote;
  final CollabSortOption sort;

  const CollabDiscoveryFilter({
    this.query = '',
    this.categoryId,
    this.skillIds = const [],
    this.vibe,
    this.workMode,
    this.countryCode,
    this.city,
    this.includeRemote = true,
    this.sort = CollabSortOption.latest,
  });

  int get activeFilterCount {
    var count = 0;
    if (categoryId != null && categoryId!.trim().isNotEmpty) count++;
    if (skillIds.isNotEmpty) count += skillIds.length;
    if (vibe != null && vibe!.trim().isNotEmpty) count++;
    if (workMode != null) count++;
    if (countryCode != null && countryCode!.trim().isNotEmpty) count++;
    if (city != null && city!.trim().isNotEmpty) count++;
    if (!includeRemote) count++;
    return count;
  }

  bool get hasAnyFilter => query.trim().isNotEmpty || activeFilterCount > 0;

  CollabDiscoveryFilter copyWith({
    String? query,
    String? categoryId,
    bool clearCategory = false,
    List<String>? skillIds,
    String? vibe,
    bool clearVibe = false,
    CollabWorkMode? workMode,
    bool clearWorkMode = false,
    String? countryCode,
    bool clearCountry = false,
    String? city,
    bool clearCity = false,
    bool? includeRemote,
    CollabSortOption? sort,
  }) {
    return CollabDiscoveryFilter(
      query: query ?? this.query,
      categoryId: clearCategory ? null : (categoryId ?? this.categoryId),
      skillIds: skillIds ?? this.skillIds,
      vibe: clearVibe ? null : (vibe ?? this.vibe),
      workMode: clearWorkMode ? null : (workMode ?? this.workMode),
      countryCode: clearCountry ? null : (countryCode ?? this.countryCode),
      city: clearCity ? null : (city ?? this.city),
      includeRemote: includeRemote ?? this.includeRemote,
      sort: sort ?? this.sort,
    );
  }

  /// Exact query serialization aligned with `ListCollabRequestsQuerySchema`.
  Map<String, dynamic> toQueryParameters({String? cursor, int limit = 20}) {
    final safeLimit = limit.clamp(1, 50);
    final params = <String, dynamic>{
      'includeRemote': includeRemote,
      'sort': sort.apiValue,
      'limit': safeLimit,
    };
    final q = query.trim();
    if (q.isNotEmpty) params['q'] = q;
    if (categoryId != null && categoryId!.trim().isNotEmpty) {
      params['categoryId'] = categoryId!.trim();
    }
    if (skillIds.length == 1) {
      params['skillIds'] = skillIds.first;
    } else if (skillIds.length > 1) {
      params['skillIds'] = skillIds.take(10).toList();
    }
    final cleanVibe = vibe?.trim();
    if (cleanVibe != null && cleanVibe.length >= 2) {
      params['vibe'] = cleanVibe;
    }
    if (workMode != null && workMode != CollabWorkMode.unknown) {
      params['workMode'] = workMode!.apiValue;
    }
    final cleanCountry = countryCode?.trim().toUpperCase();
    if (cleanCountry != null && cleanCountry.length == 2) {
      params['countryCode'] = cleanCountry;
    }
    final cleanCity = city?.trim();
    if (cleanCity != null && cleanCity.isNotEmpty) {
      params['city'] = cleanCity;
    }
    if (cursor != null && cursor.trim().isNotEmpty) {
      params['cursor'] = cursor.trim();
    }
    return params;
  }
}

@immutable
class CollabRoleInput {
  final String? id;
  final String roleTitle;
  final String? description;
  final int requiredCount;

  const CollabRoleInput({
    this.id,
    required this.roleTitle,
    this.description,
    this.requiredCount = 1,
  });

  Map<String, dynamic> toCreateJson() => {
    'roleTitle': roleTitle.trim(),
    if (description != null && description!.trim().isNotEmpty)
      'description': description!.trim(),
    'requiredCount': requiredCount.clamp(1, 20),
  };

  Map<String, dynamic> toUpdateJson() => {
    if (id != null && id!.trim().isNotEmpty) 'id': id!.trim(),
    'roleTitle': roleTitle.trim(),
    'description': (description != null && description!.trim().isNotEmpty)
        ? description!.trim()
        : null,
    'requiredCount': requiredCount.clamp(1, 20),
  };
}

@immutable
class CreateCollabRequestInput {
  final String title;
  final String summary;
  final String collaborationGoal;
  final String? deliverableSummary;
  final String? categoryId;
  final List<String> skillIds;
  final List<String> vibeTags;
  final CollabWorkMode workMode;
  final String? countryCode;
  final String? city;
  final String? timezone;
  final DateTime? responseDeadline;
  final List<CollabRoleInput> roles;
  final List<String> mediaAssetIds;
  final bool publishNow;

  const CreateCollabRequestInput({
    required this.title,
    required this.summary,
    required this.collaborationGoal,
    this.deliverableSummary,
    this.categoryId,
    this.skillIds = const [],
    this.vibeTags = const [],
    required this.workMode,
    this.countryCode,
    this.city,
    this.timezone,
    this.responseDeadline,
    required this.roles,
    this.mediaAssetIds = const [],
    this.publishNow = false,
  });

  /// Client-side structural & workMode validation aligned with backend contracts.
  String? validate({DateTime? now}) {
    final cleanTitle = title.trim();
    if (cleanTitle.isEmpty || cleanTitle.length > 160) {
      return 'Title is required and must be 160 characters or fewer.';
    }
    final cleanSummary = summary.trim();
    if (cleanSummary.isEmpty || cleanSummary.length > 5000) {
      return 'Summary is required and must be 5000 characters or fewer.';
    }
    final cleanGoal = collaborationGoal.trim();
    if (cleanGoal.isEmpty || cleanGoal.length > 240) {
      return 'Collaboration goal is required and must be 240 characters or fewer.';
    }
    final cleanCountry = countryCode?.trim() ?? '';
    final cleanCity = city?.trim() ?? '';
    if (cleanCountry.isNotEmpty &&
        !RegExp(r'^[A-Z]{2}$').hasMatch(cleanCountry.toUpperCase())) {
      return 'Country code must be a 2-letter uppercase code (e.g. IN).';
    }
    if (workMode == CollabWorkMode.inPerson) {
      if (!RegExp(r'^[A-Z]{2}$').hasMatch(cleanCountry.toUpperCase()) ||
          cleanCity.isEmpty) {
        return 'In-person collaborations require both City and a 2-letter Country code (e.g. IN).';
      }
    } else if (workMode == CollabWorkMode.hybrid && cleanCity.isEmpty) {
      return 'Hybrid collaborations require a City.';
    }
    if (roles.isEmpty || roles.length > 5) {
      return 'Specify between 1 and 5 collaborator roles.';
    }
    for (var i = 0; i < roles.length; i++) {
      final r = roles[i];
      final rt = r.roleTitle.trim();
      if (rt.isEmpty || rt.length > 100) {
        return 'Role #${i + 1} title is required and must be 100 characters or fewer.';
      }
      if (r.requiredCount < 1 || r.requiredCount > 20) {
        return 'Role #${i + 1} requiredCount must be between 1 and 20.';
      }
    }
    if (responseDeadline != null) {
      final refNow = (now ?? DateTime.now()).toUtc();
      if (!responseDeadline!.toUtc().isAfter(refNow)) {
        return 'Response deadline must be in the future.';
      }
    }
    return null;
  }

  Map<String, dynamic> toJson() {
    final cleanCountry = countryCode?.trim().toUpperCase();
    final cleanCity = city?.trim();
    final cleanTz = timezone?.trim();
    final cleanDeliverables = deliverableSummary?.trim();
    return {
      'title': title.trim(),
      'summary': summary.trim(),
      'collaborationGoal': collaborationGoal.trim(),
      if (cleanDeliverables != null && cleanDeliverables.isNotEmpty)
        'deliverableSummary': cleanDeliverables,
      if (categoryId != null && categoryId!.trim().isNotEmpty)
        'categoryId': categoryId!.trim(),
      if (skillIds.isNotEmpty)
        'skillIds': skillIds.toSet().take(10).toList(),
      if (vibeTags.isNotEmpty)
        'vibeTags': vibeTags.take(8).toList(),
      'workMode': workMode.apiValue,
      if (cleanCountry != null && cleanCountry.length == 2)
        'countryCode': cleanCountry,
      if (cleanCity != null && cleanCity.isNotEmpty) 'city': cleanCity,
      if (cleanTz != null && cleanTz.isNotEmpty) 'timezone': cleanTz,
      if (responseDeadline != null)
        'responseDeadline': responseDeadline!.toUtc().toIso8601String(),
      'roles': roles.take(5).map((r) => r.toCreateJson()).toList(),
      if (mediaAssetIds.isNotEmpty)
        'mediaAssetIds': mediaAssetIds.toSet().take(5).toList(),
      'publishNow': publishNow,
    };
  }
}

@immutable
class UpdateCollabRequestInput {
  final int version;
  final String? title;
  final String? summary;
  final String? collaborationGoal;
  final String? deliverableSummary;
  final String? categoryId;
  final bool includeCategoryId;
  final List<String>? skillIds;
  final List<String>? vibeTags;
  final CollabWorkMode? workMode;
  final String? countryCode;
  final bool includeCountryCode;
  final String? city;
  final bool includeCity;
  final String? timezone;
  final bool includeTimezone;
  final DateTime? responseDeadline;
  final bool includeDeadline;
  final List<CollabRoleInput>? roles;
  final List<String>? mediaAssetIds;

  const UpdateCollabRequestInput({
    required this.version,
    this.title,
    this.summary,
    this.collaborationGoal,
    this.deliverableSummary,
    this.categoryId,
    this.includeCategoryId = false,
    this.skillIds,
    this.vibeTags,
    this.workMode,
    this.countryCode,
    this.includeCountryCode = false,
    this.city,
    this.includeCity = false,
    this.timezone,
    this.includeTimezone = false,
    this.responseDeadline,
    this.includeDeadline = false,
    this.roles,
    this.mediaAssetIds,
  });

  Map<String, dynamic> toJson() {
    final map = <String, dynamic>{'version': version};
    if (title != null) map['title'] = title!.trim();
    if (summary != null) map['summary'] = summary!.trim();
    if (collaborationGoal != null) {
      map['collaborationGoal'] = collaborationGoal!.trim();
    }
    if (deliverableSummary != null) {
      final clean = deliverableSummary!.trim();
      map['deliverableSummary'] = clean.isEmpty ? null : clean;
    }
    if (includeCategoryId) {
      map['categoryId'] =
          (categoryId != null && categoryId!.trim().isNotEmpty)
              ? categoryId!.trim()
              : null;
    }
    if (skillIds != null) {
      map['skillIds'] = skillIds!.toSet().take(10).toList();
    }
    if (vibeTags != null) {
      map['vibeTags'] = vibeTags!.take(8).toList();
    }
    if (workMode != null) map['workMode'] = workMode!.apiValue;
    if (includeCountryCode) {
      final clean = countryCode?.trim().toUpperCase();
      map['countryCode'] = (clean != null && clean.length == 2) ? clean : null;
    }
    if (includeCity) {
      final clean = city?.trim();
      map['city'] = (clean != null && clean.isNotEmpty) ? clean : null;
    }
    if (includeTimezone) {
      final clean = timezone?.trim();
      map['timezone'] = (clean != null && clean.isNotEmpty) ? clean : null;
    }
    if (includeDeadline) {
      map['responseDeadline'] = responseDeadline?.toUtc().toIso8601String();
    }
    if (roles != null) {
      map['roles'] = roles!.take(5).map((r) => r.toUpdateJson()).toList();
    }
    if (mediaAssetIds != null) {
      map['mediaAssetIds'] = mediaAssetIds!.toSet().take(5).toList();
    }
    return map;
  }
}

@immutable
class CreateCollabInterestInput {
  final String roleRequirementId;
  final String pitch;
  final List<String> portfolioLinks;
  final List<String> attachmentIds;

  const CreateCollabInterestInput({
    required this.roleRequirementId,
    required this.pitch,
    this.portfolioLinks = const [],
    this.attachmentIds = const [],
  });

  Map<String, dynamic> toJson() => {
    'roleRequirementId': roleRequirementId.trim(),
    'pitch': pitch.trim(),
    if (portfolioLinks.isNotEmpty)
      'portfolioLinks': portfolioLinks.take(5).toList(),
    if (attachmentIds.isNotEmpty)
      'attachmentIds': attachmentIds.toSet().take(5).toList(),
  };
}

/// Validates HTTP(S) links cleanly without credentials.
bool isValidHttpUrl(String raw) {
  final trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 512) return false;
  final uri = Uri.tryParse(trimmed);
  if (uri == null) return false;
  if (uri.scheme != 'http' && uri.scheme != 'https') return false;
  if (uri.host.isEmpty) return false;
  if (uri.userInfo.isNotEmpty) return false;
  return true;
}

DateTime? _parseDate(dynamic raw) {
  if (raw == null) return null;
  if (raw is DateTime) return raw;
  return DateTime.tryParse(raw.toString());
}
