import 'package:flutter/foundation.dart';

/// Author / Member summary returned with community entities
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
    final name = (json['name'] as String?)?.trim();
    final safeName = (name != null && name.isNotEmpty)
        ? name
        : 'Community Member';
    final rawInitials = (json['initials'] as String?)?.trim();
    return CommunityAuthorSummary(
      id: json['id'] as String? ?? '',
      name: safeName,
      firstName: json['firstName'] as String?,
      lastName: json['lastName'] as String?,
      avatarUrl: json['avatarUrl'] as String?,
      role: (json['role'] as String?)?.trim().isNotEmpty == true
          ? json['role'] as String?
          : 'Creator',
      isVerified: json['isVerified'] as bool? ?? false,
      initials: (rawInitials != null && rawInitials.isNotEmpty)
          ? rawInitials
          : _computeInitials(safeName),
    );
  }

  static String _computeInitials(String name) {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((p) => p.isNotEmpty)
        .toList();
    if (parts.isEmpty) return 'CM';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return (parts.first.substring(0, 1) + parts.last.substring(0, 1))
        .toUpperCase();
  }
}

/// Managed Community scope (National All-India vs Local City)
enum CommunityScope {
  national,
  local;

  String toApiString() => this == CommunityScope.national ? 'NATIONAL' : 'LOCAL';

  static CommunityScope fromString(String? val, {String? slug}) {
    final normalized = (val ?? '').trim().toUpperCase();
    if (normalized == 'NATIONAL') return CommunityScope.national;
    if (normalized == 'LOCAL') return CommunityScope.local;
    final cleanSlug = (slug ?? '').trim().toLowerCase();
    if (cleanSlug == 'pan-india' || cleanSlug == 'creatorconnect-india') {
      return CommunityScope.national;
    }
    return CommunityScope.local;
  }
}

/// Authoritative WhatsApp-style badge label supplied by backend
enum CommunityAuthorBadge {
  owner,
  admin,
  moderator;

  String get displayLabel {
    switch (this) {
      case CommunityAuthorBadge.owner:
        return 'Owner';
      case CommunityAuthorBadge.admin:
        return 'Admin';
      case CommunityAuthorBadge.moderator:
        return 'Mod';
    }
  }

  static CommunityAuthorBadge? fromNullableString(String? val) {
    switch ((val ?? '').trim().toUpperCase()) {
      case 'OWNER':
        return CommunityAuthorBadge.owner;
      case 'ADMIN':
        return CommunityAuthorBadge.admin;
      case 'MODERATOR':
        return CommunityAuthorBadge.moderator;
      default:
        return null;
    }
  }
}

/// Summary of community Owner or Admin displayed in headers/rosters
@immutable
class CommunityLeaderSummary {
  final String id;
  final String name;
  final String? avatarUrl;
  final String roleLabel;

  const CommunityLeaderSummary({
    required this.id,
    required this.name,
    this.avatarUrl,
    required this.roleLabel,
  });

  factory CommunityLeaderSummary.fromJson(
    Map<String, dynamic> json, {
    String fallbackRole = 'ADMIN',
  }) {
    final rawName = (json['name'] as String?)?.trim();
    return CommunityLeaderSummary(
      id: json['id'] as String? ?? '',
      name: (rawName != null && rawName.isNotEmpty)
          ? rawName
          : 'Community Admin',
      avatarUrl: json['avatarUrl'] as String?,
      roleLabel: (json['badgeLabel'] as String?) ??
          (json['role'] as String?) ??
          fallbackRole,
    );
  }
}

/// Community visibility enum
enum CommunityVisibility {
  public,
  private;

  String toApiString() =>
      this == CommunityVisibility.private ? 'PRIVATE' : 'PUBLIC';

  static CommunityVisibility fromString(String? val) {
    return (val ?? '').toUpperCase() == 'PRIVATE'
        ? CommunityVisibility.private
        : CommunityVisibility.public;
  }
}

/// Community join policy enum
enum CommunityJoinPolicy {
  open,
  approvalRequired;

  String toApiString() => this == CommunityJoinPolicy.approvalRequired
      ? 'APPROVAL_REQUIRED'
      : 'OPEN';

  static CommunityJoinPolicy fromString(String? val) {
    return (val ?? '').toUpperCase() == 'APPROVAL_REQUIRED'
        ? CommunityJoinPolicy.approvalRequired
        : CommunityJoinPolicy.open;
  }
}

/// Community lifecycle status enum
enum CommunityStatus {
  draft,
  active,
  archived;

  static CommunityStatus fromString(String? val) {
    switch ((val ?? '').toUpperCase()) {
      case 'DRAFT':
        return CommunityStatus.draft;
      case 'ARCHIVED':
        return CommunityStatus.archived;
      case 'ACTIVE':
      default:
        return CommunityStatus.active;
    }
  }
}

/// Community type enum
enum CommunityType {
  city,
  interest,
  hybrid;

  String toApiString() {
    switch (this) {
      case CommunityType.city:
        return 'CITY';
      case CommunityType.interest:
        return 'INTEREST';
      case CommunityType.hybrid:
        return 'HYBRID';
    }
  }

  String get displayLabel {
    switch (this) {
      case CommunityType.city:
        return 'City Hub';
      case CommunityType.interest:
        return 'Interest Circle';
      case CommunityType.hybrid:
        return 'Hybrid Hub';
    }
  }

  static CommunityType fromString(String? val) {
    switch ((val ?? '').toUpperCase()) {
      case 'INTEREST':
        return CommunityType.interest;
      case 'HYBRID':
        return CommunityType.hybrid;
      case 'CITY':
      default:
        return CommunityType.city;
    }
  }
}

/// Member role within a managed community
enum CommunityMemberRole {
  member,
  moderator,
  communityAdmin;

  String toApiString() {
    switch (this) {
      case CommunityMemberRole.member:
        return 'MEMBER';
      case CommunityMemberRole.moderator:
        return 'MODERATOR';
      case CommunityMemberRole.communityAdmin:
        return 'COMMUNITY_ADMIN';
    }
  }

  String get displayLabel {
    switch (this) {
      case CommunityMemberRole.member:
        return 'Member';
      case CommunityMemberRole.moderator:
        return 'Moderator';
      case CommunityMemberRole.communityAdmin:
        return 'Community Admin';
    }
  }

  static CommunityMemberRole? fromNullableString(String? val) {
    if (val == null || val.isEmpty) return null;
    switch (val.toUpperCase()) {
      case 'MODERATOR':
        return CommunityMemberRole.moderator;
      case 'COMMUNITY_ADMIN':
        return CommunityMemberRole.communityAdmin;
      case 'MEMBER':
        return CommunityMemberRole.member;
      default:
        return null;
    }
  }

  static CommunityMemberRole fromString(String? val) =>
      fromNullableString(val) ?? CommunityMemberRole.member;
}

/// Viewer / Member status inside a managed community
enum CommunityMemberStatus {
  none,
  pending,
  active,
  rejected,
  left,
  banned;

  String toApiString() {
    switch (this) {
      case CommunityMemberStatus.none:
        return 'NONE';
      case CommunityMemberStatus.pending:
        return 'PENDING';
      case CommunityMemberStatus.active:
        return 'ACTIVE';
      case CommunityMemberStatus.rejected:
        return 'REJECTED';
      case CommunityMemberStatus.left:
        return 'LEFT';
      case CommunityMemberStatus.banned:
        return 'BANNED';
    }
  }

  static CommunityMemberStatus fromString(String? val) {
    switch ((val ?? '').toUpperCase()) {
      case 'PENDING':
        return CommunityMemberStatus.pending;
      case 'ACTIVE':
        return CommunityMemberStatus.active;
      case 'REJECTED':
        return CommunityMemberStatus.rejected;
      case 'LEFT':
        return CommunityMemberStatus.left;
      case 'BANNED':
        return CommunityMemberStatus.banned;
      case 'NONE':
      default:
        return CommunityMemberStatus.none;
    }
  }
}

/// Generic cursor-paginated response wrapper
@immutable
class CommunityPage<T> {
  final List<T> items;
  final String? nextCursor;
  final bool hasMore;
  final int? total;

  const CommunityPage({
    required this.items,
    this.nextCursor,
    this.hasMore = false,
    this.total,
  });
}

/// Managed Community Membership record returned by join/leave/membership endpoints
@immutable
class CommunityMembershipRecord {
  final String id;
  final String communityId;
  final String userId;
  final CommunityMemberRole role;
  final CommunityMemberStatus status;
  final String? requestNote;
  final String? moderationReason;
  final DateTime requestedAt;
  final DateTime? joinedAt;
  final DateTime? approvedAt;
  final DateTime? leftAt;
  final DateTime? bannedAt;

  const CommunityMembershipRecord({
    required this.id,
    required this.communityId,
    required this.userId,
    required this.role,
    required this.status,
    this.requestNote,
    this.moderationReason,
    required this.requestedAt,
    this.joinedAt,
    this.approvedAt,
    this.leftAt,
    this.bannedAt,
  });

  factory CommunityMembershipRecord.fromJson(Map<String, dynamic> json) {
    return CommunityMembershipRecord(
      id: json['id'] as String? ?? '',
      communityId: json['communityId'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      role: CommunityMemberRole.fromString(json['role'] as String?),
      status: CommunityMemberStatus.fromString(json['status'] as String?),
      requestNote: json['requestNote'] as String?,
      moderationReason: json['moderationReason'] as String?,
      requestedAt: json['requestedAt'] != null
          ? DateTime.tryParse(json['requestedAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
      joinedAt: json['joinedAt'] != null
          ? DateTime.tryParse(json['joinedAt'].toString())
          : null,
      approvedAt: json['approvedAt'] != null
          ? DateTime.tryParse(json['approvedAt'].toString())
          : null,
      leftAt: json['leftAt'] != null
          ? DateTime.tryParse(json['leftAt'].toString())
          : null,
      bannedAt: json['bannedAt'] != null
          ? DateTime.tryParse(json['bannedAt'].toString())
          : null,
    );
  }
}

/// Managed Community Entity matching CommunityItemSchema
@immutable
class ManagedCommunity {
  final String id;
  final String slug;
  final String name;
  final String description;
  final String? rules;
  final CommunityType communityType;
  final CommunityScope scope;
  final String? category;
  final String city;
  final String? state;
  final String country;
  final CommunityVisibility visibility;
  final CommunityJoinPolicy joinPolicy;
  final CommunityStatus status;
  final bool isDiscoverable;
  final bool isOfficial;
  final String? coverUrl;
  final int membersCount;
  final int postsCount;
  final CommunityLeaderSummary? owner;
  final List<CommunityLeaderSummary> admins;
  final bool? eligibleToJoin;
  final String? ineligibilityReason;
  final CommunityMemberStatus viewerMembershipStatus;
  final CommunityMemberRole? viewerRole;
  final DateTime? publishedAt;
  final DateTime? archivedAt;
  final DateTime createdAt;
  final DateTime updatedAt;

  const ManagedCommunity({
    required this.id,
    required this.slug,
    required this.name,
    required this.description,
    this.rules,
    this.communityType = CommunityType.city,
    this.scope = CommunityScope.local,
    this.category,
    required this.city,
    this.state,
    this.country = 'IN',
    this.visibility = CommunityVisibility.public,
    this.joinPolicy = CommunityJoinPolicy.open,
    this.status = CommunityStatus.active,
    this.isDiscoverable = true,
    this.isOfficial = true,
    this.coverUrl,
    this.membersCount = 0,
    this.postsCount = 0,
    this.owner,
    this.admins = const [],
    this.eligibleToJoin,
    this.ineligibilityReason,
    this.viewerMembershipStatus = CommunityMemberStatus.none,
    this.viewerRole,
    this.publishedAt,
    this.archivedAt,
    required this.createdAt,
    required this.updatedAt,
  });

  bool get isNational => scope == CommunityScope.national;
  bool isUserOwnerOrAdmin(
    String userId, {
    CommunityMemberRole? memberRole,
    String? userRole,
  }) {
    if (owner?.id == userId) return true;
    if (admins.any((a) => a.id == userId)) return true;
    if (memberRole == CommunityMemberRole.communityAdmin) return true;
    if ((userRole ?? '').trim().toUpperCase() == 'ADMIN') return true;
    return false;
  }

  bool get isActiveMember =>
      viewerMembershipStatus == CommunityMemberStatus.active;
  bool get isPending => viewerMembershipStatus == CommunityMemberStatus.pending;
  bool get isBanned => viewerMembershipStatus == CommunityMemberStatus.banned;
  bool get isPrivate => visibility == CommunityVisibility.private;
  bool get requiresMembershipToRead =>
      visibility == CommunityVisibility.private && !isActiveMember;
  bool get requiresMembershipToWrite => !isActiveMember;
  bool get canModerate =>
      isActiveMember &&
      (viewerRole == CommunityMemberRole.moderator ||
          viewerRole == CommunityMemberRole.communityAdmin);

  ManagedCommunity copyWith({
    int? membersCount,
    int? postsCount,
    CommunityMemberStatus? viewerMembershipStatus,
    CommunityMemberRole? viewerRole,
    bool clearViewerRole = false,
  }) {
    return ManagedCommunity(
      id: id,
      slug: slug,
      name: name,
      description: description,
      rules: rules,
      communityType: communityType,
      scope: scope,
      category: category,
      city: city,
      state: state,
      country: country,
      visibility: visibility,
      joinPolicy: joinPolicy,
      status: status,
      isDiscoverable: isDiscoverable,
      isOfficial: isOfficial,
      coverUrl: coverUrl,
      membersCount: membersCount ?? this.membersCount,
      postsCount: postsCount ?? this.postsCount,
      owner: owner,
      admins: admins,
      eligibleToJoin: eligibleToJoin,
      ineligibilityReason: ineligibilityReason,
      viewerMembershipStatus:
          viewerMembershipStatus ?? this.viewerMembershipStatus,
      viewerRole: clearViewerRole ? null : (viewerRole ?? this.viewerRole),
      publishedAt: publishedAt,
      archivedAt: archivedAt,
      createdAt: createdAt,
      updatedAt: updatedAt,
    );
  }

  factory ManagedCommunity.fromJson(Map<String, dynamic> json) {
    final slug = json['slug'] as String? ?? '';
    final ownerJson = json['owner'] as Map<String, dynamic>?;
    final adminsRaw = json['admins'] as List<dynamic>? ?? const [];

    return ManagedCommunity(
      id: json['id'] as String? ?? '',
      slug: slug,
      name: json['name'] as String? ?? '',
      description: json['description'] as String? ?? '',
      rules: json['rules'] as String?,
      communityType: CommunityType.fromString(json['communityType'] as String?),
      scope: CommunityScope.fromString(json['scope'] as String?, slug: slug),
      category: json['category'] as String?,
      city: json['city'] as String? ?? '',
      state: json['state'] as String?,
      country: json['country'] as String? ?? 'IN',
      visibility: CommunityVisibility.fromString(json['visibility'] as String?),
      joinPolicy: CommunityJoinPolicy.fromString(json['joinPolicy'] as String?),
      status: CommunityStatus.fromString(json['status'] as String?),
      isDiscoverable: json['isDiscoverable'] as bool? ?? true,
      isOfficial: json['isOfficial'] as bool? ?? false,
      coverUrl: json['coverUrl'] as String?,
      membersCount: json['membersCount'] as int? ?? 0,
      postsCount: json['postsCount'] as int? ?? 0,
      owner: ownerJson != null
          ? CommunityLeaderSummary.fromJson(ownerJson, fallbackRole: 'OWNER')
          : null,
      admins: adminsRaw
          .whereType<Map<String, dynamic>>()
          .map((e) => CommunityLeaderSummary.fromJson(e))
          .toList(),
      eligibleToJoin: json['eligibleToJoin'] as bool?,
      ineligibilityReason: json['ineligibilityReason'] as String?,
      viewerMembershipStatus: CommunityMemberStatus.fromString(
        json['viewerMembershipStatus'] as String?,
      ),
      viewerRole: CommunityMemberRole.fromNullableString(
        json['viewerRole'] as String?,
      ),
      publishedAt: json['publishedAt'] != null
          ? DateTime.tryParse(json['publishedAt'].toString())
          : null,
      archivedAt: json['archivedAt'] != null
          ? DateTime.tryParse(json['archivedAt'].toString())
          : null,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

/// Community Member Directory item matching CommunityMemberItemSchema
@immutable
class CommunityMemberItem {
  final String membershipId;
  final String userId;
  final CommunityAuthorSummary user;
  final CommunityMemberRole role;
  final CommunityMemberStatus status;
  final String? requestNote;
  final String? moderationReason;
  final DateTime? joinedAt;
  final DateTime requestedAt;

  const CommunityMemberItem({
    required this.membershipId,
    required this.userId,
    required this.user,
    required this.role,
    required this.status,
    this.requestNote,
    this.moderationReason,
    this.joinedAt,
    required this.requestedAt,
  });

  CommunityMemberItem copyWith({
    CommunityMemberRole? role,
    CommunityMemberStatus? status,
    String? moderationReason,
    DateTime? joinedAt,
  }) {
    return CommunityMemberItem(
      membershipId: membershipId,
      userId: userId,
      user: user,
      role: role ?? this.role,
      status: status ?? this.status,
      requestNote: requestNote,
      moderationReason: moderationReason ?? this.moderationReason,
      joinedAt: joinedAt ?? this.joinedAt,
      requestedAt: requestedAt,
    );
  }

  factory CommunityMemberItem.fromJson(Map<String, dynamic> json) {
    return CommunityMemberItem(
      membershipId: json['membershipId'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      user: CommunityAuthorSummary.fromJson(
        json['user'] as Map<String, dynamic>? ?? const {},
      ),
      role: CommunityMemberRole.fromString(json['role'] as String?),
      status: CommunityMemberStatus.fromString(json['status'] as String?),
      requestNote: json['requestNote'] as String?,
      moderationReason: json['moderationReason'] as String?,
      joinedAt: json['joinedAt'] != null
          ? DateTime.tryParse(json['joinedAt'].toString())
          : null,
      requestedAt: json['requestedAt'] != null
          ? DateTime.tryParse(json['requestedAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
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
      eventDate: json['eventDate'] != null
          ? DateTime.tryParse(json['eventDate'].toString())
          : null,
      rsvpCount: json['rsvpCount'] as int? ?? 0,
    );
  }
}

/// Community Post Media attachment (supports backend single mediaUrl/mediaAssetId and media arrays)
@immutable
class CommunityPostMedia {
  final String id;
  final String url;
  final String? thumbnailUrl;
  final String? mimeType;
  final int? width;
  final int? height;

  const CommunityPostMedia({
    required this.id,
    required this.url,
    this.thumbnailUrl,
    this.mimeType,
    this.width,
    this.height,
  });

  String get displayUrl =>
      url.trim().isNotEmpty ? url.trim() : (thumbnailUrl ?? '').trim();

  factory CommunityPostMedia.fromJson(Map<String, dynamic> json) {
    return CommunityPostMedia(
      id: json['id'] as String? ?? '',
      url: json['url'] as String? ?? json['thumbnailUrl'] as String? ?? '',
      thumbnailUrl: json['thumbnailUrl'] as String?,
      mimeType: json['mimeType'] as String?,
      width: (json['width'] as num?)?.toInt(),
      height: (json['height'] as num?)?.toInt(),
    );
  }
}

/// Community Post Item matching CommunityPostItemSchema
@immutable
class CommunityPostItem {
  final String id;
  final String? communityId;
  final String? communitySlug;
  final String authorId;
  final CommunityAuthorSummary author;
  final CommunityAuthorBadge? authorBadge;
  final CommunityPostType type;
  final String title;
  final String body;
  final String city;
  final List<String> tags;
  final bool isPinned;
  final String status;
  final String shareUrl;
  final String? linkedAssignmentId;
  final CommunityLinkedAssignment? linkedAssignment;
  final String? linkedEventId;
  final CommunityLinkedEvent? linkedEvent;
  final String? mediaAssetId;
  final String? mediaUrl;
  final String? mediaThumbnailUrl;
  final List<CommunityPostMedia> media;
  final int applaudsCount;
  final bool hasApplauded;
  final int commentsCount;
  final DateTime? editedAt;
  final DateTime createdAt;
  final DateTime updatedAt;

  const CommunityPostItem({
    required this.id,
    this.communityId,
    this.communitySlug,
    required this.authorId,
    required this.author,
    this.authorBadge,
    required this.type,
    required this.title,
    required this.body,
    required this.city,
    required this.tags,
    this.isPinned = false,
    this.status = 'ACTIVE',
    this.shareUrl = '',
    this.linkedAssignmentId,
    this.linkedAssignment,
    this.linkedEventId,
    this.linkedEvent,
    this.mediaAssetId,
    this.mediaUrl,
    this.mediaThumbnailUrl,
    this.media = const [],
    this.applaudsCount = 0,
    this.hasApplauded = false,
    this.commentsCount = 0,
    this.editedAt,
    required this.createdAt,
    required this.updatedAt,
  });

  List<CommunityPostMedia> get resolvedMedia {
    if (media.isNotEmpty) {
      return media.where((m) => m.displayUrl.isNotEmpty).toList();
    }
    final singleUrl = (mediaUrl ?? mediaThumbnailUrl ?? '').trim();
    if (singleUrl.isNotEmpty) {
      return [
        CommunityPostMedia(
          id: mediaAssetId ?? id,
          url: singleUrl,
          thumbnailUrl: mediaThumbnailUrl,
        ),
      ];
    }
    return const [];
  }

  String get effectiveShareUrl {
    if (shareUrl.isNotEmpty) return shareUrl;
    final slug =
        communitySlug ??
        '${city.trim().toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '-')}-creators';
    return 'https://creatorconnect.in/communities/$slug/posts/$id';
  }

  CommunityPostItem copyWith({
    String? title,
    String? body,
    List<String>? tags,
    bool? isPinned,
    int? applaudsCount,
    bool? hasApplauded,
    int? commentsCount,
    String? status,
    String? mediaAssetId,
    String? mediaUrl,
    String? mediaThumbnailUrl,
    List<CommunityPostMedia>? media,
    DateTime? editedAt,
    DateTime? updatedAt,
  }) {
    return CommunityPostItem(
      id: id,
      communityId: communityId,
      communitySlug: communitySlug,
      authorId: authorId,
      author: author,
      authorBadge: authorBadge,
      type: type,
      title: title ?? this.title,
      body: body ?? this.body,
      city: city,
      tags: tags ?? this.tags,
      isPinned: isPinned ?? this.isPinned,
      status: status ?? this.status,
      shareUrl: shareUrl,
      linkedAssignmentId: linkedAssignmentId,
      linkedAssignment: linkedAssignment,
      linkedEventId: linkedEventId,
      linkedEvent: linkedEvent,
      mediaAssetId: mediaAssetId ?? this.mediaAssetId,
      mediaUrl: mediaUrl ?? this.mediaUrl,
      mediaThumbnailUrl: mediaThumbnailUrl ?? this.mediaThumbnailUrl,
      media: media ?? this.media,
      applaudsCount: applaudsCount ?? this.applaudsCount,
      hasApplauded: hasApplauded ?? this.hasApplauded,
      commentsCount: commentsCount ?? this.commentsCount,
      editedAt: editedAt ?? this.editedAt,
      createdAt: createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  factory CommunityPostItem.fromJson(Map<String, dynamic> json) {
    final authorJson = json['author'] as Map<String, dynamic>? ?? {};
    final tagsRaw = json['tags'] as List<dynamic>? ?? [];
    final linkedAssignJson = json['linkedAssignment'] as Map<String, dynamic>?;
    final linkedEventJson = json['linkedEvent'] as Map<String, dynamic>?;
    final mediaRaw = json['media'] as List<dynamic>? ?? const [];
    final parsedMedia = mediaRaw
        .whereType<Map>()
        .map((e) => CommunityPostMedia.fromJson(Map<String, dynamic>.from(e)))
        .where((m) => m.displayUrl.isNotEmpty)
        .toList();

    return CommunityPostItem(
      id: json['id'] as String? ?? '',
      communityId: json['communityId'] as String?,
      communitySlug: json['communitySlug'] as String?,
      authorId: json['authorId'] as String? ?? '',
      author: CommunityAuthorSummary.fromJson(authorJson),
      authorBadge: CommunityAuthorBadge.fromNullableString(
        json['authorBadge'] as String?,
      ),
      type: CommunityPostType.fromString(
        json['type'] as String? ?? 'DISCUSSION',
      ),
      title: json['title'] as String? ?? '',
      body: json['body'] as String? ?? '',
      city: json['city'] as String? ?? 'Mumbai',
      tags: tagsRaw.map((e) => e.toString()).toList(),
      isPinned: json['isPinned'] as bool? ?? false,
      status: (json['status'] as String? ?? 'ACTIVE').toUpperCase(),
      shareUrl: json['shareUrl'] as String? ?? '',
      linkedAssignmentId: json['linkedAssignmentId'] as String?,
      linkedAssignment: linkedAssignJson != null
          ? CommunityLinkedAssignment.fromJson(linkedAssignJson)
          : null,
      linkedEventId: json['linkedEventId'] as String?,
      linkedEvent: linkedEventJson != null
          ? CommunityLinkedEvent.fromJson(linkedEventJson)
          : null,
      mediaAssetId: json['mediaAssetId'] as String?,
      mediaUrl: json['mediaUrl'] as String?,
      mediaThumbnailUrl: json['mediaThumbnailUrl'] as String?,
      media: parsedMedia,
      applaudsCount: json['applaudsCount'] as int? ?? 0,
      hasApplauded: json['hasApplauded'] as bool? ?? false,
      commentsCount: json['commentsCount'] as int? ?? 0,
      editedAt: json['editedAt'] != null
          ? DateTime.tryParse(json['editedAt'].toString())
          : null,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

/// Community Comment Item matching CommunityCommentItemSchema
@immutable
class CommunityCommentItem {
  final String id;
  final String postId;
  final String? parentCommentId;
  final String authorId;
  final CommunityAuthorSummary author;
  final CommunityAuthorBadge? authorBadge;
  final String content;
  final String status;
  final int applaudsCount;
  final bool hasApplauded;
  final int repliesCount;
  final DateTime? editedAt;
  final DateTime createdAt;

  const CommunityCommentItem({
    required this.id,
    required this.postId,
    this.parentCommentId,
    required this.authorId,
    required this.author,
    this.authorBadge,
    required this.content,
    this.status = 'ACTIVE',
    this.applaudsCount = 0,
    this.hasApplauded = false,
    this.repliesCount = 0,
    this.editedAt,
    required this.createdAt,
  });

  bool get isDeleted => status.toUpperCase() == 'DELETED';
  bool get isHidden => status.toUpperCase() == 'HIDDEN';

  CommunityCommentItem copyWith({
    String? content,
    String? status,
    int? applaudsCount,
    bool? hasApplauded,
    int? repliesCount,
    DateTime? editedAt,
  }) {
    return CommunityCommentItem(
      id: id,
      postId: postId,
      parentCommentId: parentCommentId,
      authorId: authorId,
      author: author,
      authorBadge: authorBadge,
      content: content ?? this.content,
      status: status ?? this.status,
      applaudsCount: applaudsCount ?? this.applaudsCount,
      hasApplauded: hasApplauded ?? this.hasApplauded,
      repliesCount: repliesCount ?? this.repliesCount,
      editedAt: editedAt ?? this.editedAt,
      createdAt: createdAt,
    );
  }

  factory CommunityCommentItem.fromJson(Map<String, dynamic> json) {
    final authorJson = json['author'] as Map<String, dynamic>? ?? {};
    return CommunityCommentItem(
      id: json['id'] as String? ?? '',
      postId: json['postId'] as String? ?? '',
      parentCommentId: json['parentCommentId'] as String?,
      authorId: json['authorId'] as String? ?? '',
      author: CommunityAuthorSummary.fromJson(authorJson),
      authorBadge: CommunityAuthorBadge.fromNullableString(
        json['authorBadge'] as String?,
      ),
      content: json['content'] as String? ?? '',
      status: (json['status'] as String? ?? 'ACTIVE').toUpperCase(),
      applaudsCount: json['applaudsCount'] as int? ?? 0,
      hasApplauded: json['hasApplauded'] as bool? ?? false,
      repliesCount: json['repliesCount'] as int? ?? 0,
      editedAt: json['editedAt'] != null
          ? DateTime.tryParse(json['editedAt'].toString())
          : null,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

/// Community Event Item matching CommunityEventItemSchema
@immutable
class CommunityEventItem {
  final String id;
  final String? communityId;
  final String organizerId;
  final CommunityAuthorSummary organizer;
  final String title;
  final String description;
  final String city;
  final String venue;
  final String timezone;
  final DateTime eventDate;
  final DateTime? endDate;
  final bool isOfficial;
  final int? capacity;
  final int rsvpCount;
  final bool isRsvpd;
  final String status;
  final String? cancellationReason;
  final DateTime? cancelledAt;
  final DateTime createdAt;

  const CommunityEventItem({
    required this.id,
    this.communityId,
    required this.organizerId,
    required this.organizer,
    required this.title,
    required this.description,
    required this.city,
    required this.venue,
    this.timezone = 'Asia/Kolkata',
    required this.eventDate,
    this.endDate,
    this.isOfficial = false,
    this.capacity,
    this.rsvpCount = 0,
    this.isRsvpd = false,
    this.status = 'UPCOMING',
    this.cancellationReason,
    this.cancelledAt,
    required this.createdAt,
  });

  bool get isCancelled => status.toUpperCase() == 'CANCELLED';
  bool get isCompleted => status.toUpperCase() == 'COMPLETED';
  bool get isFull => capacity != null && rsvpCount >= capacity!;
  bool get canRsvp => !isCancelled && !isCompleted && (!isFull || isRsvpd);

  CommunityEventItem copyWith({
    String? title,
    String? description,
    String? venue,
    String? timezone,
    DateTime? eventDate,
    DateTime? endDate,
    bool clearEndDate = false,
    int? capacity,
    bool clearCapacity = false,
    bool? isRsvpd,
    int? rsvpCount,
    String? status,
    String? cancellationReason,
    DateTime? cancelledAt,
  }) {
    return CommunityEventItem(
      id: id,
      communityId: communityId,
      organizerId: organizerId,
      organizer: organizer,
      title: title ?? this.title,
      description: description ?? this.description,
      city: city,
      venue: venue ?? this.venue,
      timezone: timezone ?? this.timezone,
      eventDate: eventDate ?? this.eventDate,
      endDate: clearEndDate ? null : (endDate ?? this.endDate),
      isOfficial: isOfficial,
      capacity: clearCapacity ? null : (capacity ?? this.capacity),
      rsvpCount: rsvpCount ?? this.rsvpCount,
      isRsvpd: isRsvpd ?? this.isRsvpd,
      status: status ?? this.status,
      cancellationReason: cancellationReason ?? this.cancellationReason,
      cancelledAt: cancelledAt ?? this.cancelledAt,
      createdAt: createdAt,
    );
  }

  factory CommunityEventItem.fromJson(Map<String, dynamic> json) {
    final orgJson = json['organizer'] as Map<String, dynamic>? ?? {};
    return CommunityEventItem(
      id: json['id'] as String? ?? '',
      communityId: json['communityId'] as String?,
      organizerId: json['organizerId'] as String? ?? '',
      organizer: CommunityAuthorSummary.fromJson(orgJson),
      title: json['title'] as String? ?? '',
      description: json['description'] as String? ?? '',
      city: json['city'] as String? ?? 'Mumbai',
      venue: json['venue'] as String? ?? 'TBD',
      timezone: json['timezone'] as String? ?? 'Asia/Kolkata',
      eventDate: json['eventDate'] != null
          ? DateTime.tryParse(json['eventDate'].toString()) ?? DateTime.now()
          : DateTime.now(),
      endDate: json['endDate'] != null
          ? DateTime.tryParse(json['endDate'].toString())
          : null,
      isOfficial: json['isOfficial'] as bool? ?? false,
      capacity: json['capacity'] as int?,
      rsvpCount: json['rsvpCount'] as int? ?? 0,
      isRsvpd: json['isRsvpd'] as bool? ?? false,
      status: (json['status'] as String? ?? 'UPCOMING').toUpperCase(),
      cancellationReason: json['cancellationReason'] as String?,
      cancelledAt: json['cancelledAt'] != null
          ? DateTime.tryParse(json['cancelledAt'].toString())
          : null,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }
}

/// Regional Creative Hub topic item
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
