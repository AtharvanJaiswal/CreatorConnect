import 'package:flutter/foundation.dart';
import '../../../notifications/domain/entities/notification_entities.dart'
    show resolveNotificationTypeConfig;

/// Role enum for Discovery & Dashboard surfaces
enum DiscoveryRole {
  all,
  creator,
  brand,
  professional,
  podcaster,
}

extension DiscoveryRoleExtension on DiscoveryRole {
  String get displayName {
    switch (this) {
      case DiscoveryRole.all:
        return 'All';
      case DiscoveryRole.creator:
        return 'Creator';
      case DiscoveryRole.brand:
        return 'Brand';
      case DiscoveryRole.professional:
        return 'Production Pro';
      case DiscoveryRole.podcaster:
        return 'Podcaster';
    }
  }

  String get keyName {
    switch (this) {
      case DiscoveryRole.all:
        return 'ALL';
      case DiscoveryRole.creator:
        return 'CREATOR';
      case DiscoveryRole.brand:
        return 'BRAND';
      case DiscoveryRole.professional:
        return 'PROFESSIONAL';
      case DiscoveryRole.podcaster:
        return 'PODCASTER';
    }
  }

  static DiscoveryRole fromString(String? role) {
    if (role == null) return DiscoveryRole.creator;
    switch (role.toUpperCase()) {
      case 'ALL':
        return DiscoveryRole.all;
      case 'BRAND':
        return DiscoveryRole.brand;
      case 'PROFESSIONAL':
        return DiscoveryRole.professional;
      case 'PODCASTER':
        return DiscoveryRole.podcaster;
      default:
        return DiscoveryRole.creator;
    }
  }
}

/// Match reason tag under SOW §13 rule-based matching
@immutable
class MatchReason {
  final String label;
  final String icon;

  const MatchReason({
    required this.label,
    this.icon = '⭐',
  });

  factory MatchReason.fromJson(Map<String, dynamic> json) {
    return MatchReason(
      label: json['label'] as String? ?? 'High match',
      icon: json['icon'] as String? ?? '⭐',
    );
  }

  Map<String, dynamic> toJson() => {
    'label': label,
    'icon': icon,
  };
}

/// Profile Card entity used across Discovery, Carousel, and Results
@immutable
class ProfileCardModel {
  final String id;
  final String userId;
  final String name;
  final String handle;
  final String role;
  final String avatarUrl;
  final bool isVerified;
  final bool isOnline;
  final String niche;
  final double rating;
  final int reviewCount;
  final int startingRate;
  final String currency;
  final String city;
  final int followersCount;
  final String followersFormatted;
  final int followingCount;
  final bool isFollowing;
  final List<String> deliverableTags;
  final List<MatchReason> matchReasons;
  final int completionScore;
  final String bio;
  final List<String> portfolioThumbnails;
  final bool isAvailable;
  final bool isAdmin;

  const ProfileCardModel({
    required this.id,
    this.userId = '',
    required this.name,
    required this.handle,
    required this.role,
    required this.avatarUrl,
    this.isVerified = false,
    this.isOnline = false,
    required this.niche,
    this.rating = 0.0,
    this.reviewCount = 0,
    this.startingRate = 0,
    this.currency = '₹',
    this.city = '',
    this.followersCount = 0,
    this.followersFormatted = '',
    this.followingCount = 0,
    this.isFollowing = false,
    this.deliverableTags = const [],
    this.matchReasons = const [],
    this.completionScore = 0,
    this.bio = '',
    this.portfolioThumbnails = const [],
    this.isAvailable = false,
    this.isAdmin = false,
  });

  String get effectiveUserId => userId.isNotEmpty ? userId : id;
  bool get isAdminOrStaff {
    if (isAdmin) return true;
    final upper = role.trim().toUpperCase();
    return upper == 'ADMIN' || upper == 'SUPER_ADMIN';
  }
  bool get availableForCollab => isAvailable;
  String get category => niche;
  String get rate => startingRate > 0 ? '$currency$startingRate' : '';

  String get initials {
    final parts = name.trim().split(RegExp(r'\s+'));
    if (parts.isEmpty || parts.first.isEmpty) return 'CR';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
  }

  String get matchReason => matchReasons.isNotEmpty ? matchReasons.first.label : '';

  static String formatFollowersCompact(int count) {
    if (count <= 0) return '';
    if (count >= 1000000) {
      return '${(count / 1000000).toStringAsFixed(1)}M';
    }
    if (count >= 1000) {
      return '${(count / 1000).toStringAsFixed(1)}K';
    }
    return count.toString();
  }

  factory ProfileCardModel.fromJson(Map<String, dynamic> json) {
    List<MatchReason> parsedReasons = [];
    if (json['matchReasons'] is List) {
      parsedReasons = (json['matchReasons'] as List)
          .whereType<Map>()
          .map((e) => MatchReason.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } else if (json['matchReason'] is String &&
        (json['matchReason'] as String).trim().isNotEmpty) {
      parsedReasons = [MatchReason(label: (json['matchReason'] as String).trim())];
    }

    final rawTags = json['deliverableTags'] ?? json['skills'] ?? const [];
    final tagsList = (rawTags is List ? rawTags : const [])
        .map((e) => e.toString().trim())
        .where((e) => e.isNotEmpty)
        .toList();
    final thumbsRaw = json['portfolioThumbnails'] as List<dynamic>? ?? const [];
    final parsedFollowersCount = (json['followersCount'] as num?)?.toInt() ?? 0;
    final rawFormattedFollowers = (json['followersFormatted'] as String? ?? '').trim();
    final effectiveFollowersFormatted =
        (rawFormattedFollowers.isNotEmpty && rawFormattedFollowers != '0')
            ? rawFormattedFollowers
            : formatFollowersCompact(parsedFollowersCount);

    final idVal = json['id'] as String? ?? '';
    final userIdVal = json['userId'] as String? ?? idVal;
    final rawAvatar =
        (json['avatarUrl'] ??
                json['photoUrl'] ??
                (json['user'] is Map
                    ? (json['user'] as Map)['avatarUrl']
                    : null) ??
                (json['profile'] is Map
                    ? (json['profile'] as Map)['avatarUrl']
                    : null) ??
                '')
            .toString()
            .trim();
    final cleanAvatar =
        (rawAvatar.toLowerCase() == 'null' ||
                rawAvatar.toLowerCase() == 'undefined')
            ? ''
            : rawAvatar;
    final rawRoles = (json['roles'] is List ? json['roles'] as List : const [])
        .map((r) => r.toString().trim().toUpperCase())
        .toList();
    final hasAdminFlag =
        json['isAdmin'] == true ||
        rawRoles.contains('ADMIN') ||
        rawRoles.contains('SUPER_ADMIN');

    return ProfileCardModel(
      id: idVal,
      userId: userIdVal,
      name: (json['name'] as String? ?? json['displayName'] as String? ?? '').trim(),
      handle: (json['handle'] as String? ?? '').trim(),
      role: (json['role'] as String?)?.trim().toUpperCase() ?? 'CREATOR',
      avatarUrl: cleanAvatar,
      isVerified: (json['isVerified'] as bool?) ?? (json['verified'] as bool?) ?? false,
      isOnline: json['isOnline'] as bool? ?? false,
      niche: (json['niche'] as String? ?? json['category'] as String? ?? '').trim(),
      rating: (json['rating'] as num?)?.toDouble() ?? 0.0,
      reviewCount:
          (json['reviewCount'] as num?)?.toInt() ??
          (json['reviewsCount'] as num?)?.toInt() ??
          0,
      startingRate:
          (json['startingRate'] as num?)?.toInt() ??
          (json['rateMin'] as num?)?.toInt() ??
          0,
      currency: json['currency'] as String? ?? '₹',
      city: (json['city'] as String? ?? json['locationCity'] as String? ?? '').trim(),
      followersCount: parsedFollowersCount,
      followersFormatted: effectiveFollowersFormatted,
      followingCount: (json['followingCount'] as num?)?.toInt() ?? 0,
      isFollowing: json['isFollowing'] as bool? ?? false,
      deliverableTags: tagsList,
      matchReasons: parsedReasons,
      completionScore: (json['completionScore'] as num?)?.toInt() ?? 0,
      bio: (json['bio'] as String? ?? json['bioSnippet'] as String? ?? '').trim(),
      portfolioThumbnails: thumbsRaw.map((e) => e.toString()).toList(),
      isAvailable:
          (json['isAvailable'] as bool?) ??
          (json['available_for_collab'] as bool?) ??
          (json['availableNow'] as bool?) ??
          false,
      isAdmin: hasAdminFlag,
    );
  }
}

/// Brief Opportunity for Creator D01
@immutable
class OpportunityBrief {
  final String id;
  final String title;
  final String brandName;
  final String brandLogo;
  final bool brandVerified;
  final int budget;
  final String? budgetFormatted;
  final String currency;
  final String location;
  final String deadline;
  final String deliverableType;
  final String category;
  final int applicantsCount;
  final bool hasApplied;

  String get budgetLabel => (budgetFormatted != null && budgetFormatted!.isNotEmpty)
      ? budgetFormatted!
      : (budget > 0 ? '$currency$budget' : '');

  const OpportunityBrief({
    required this.id,
    required this.title,
    required this.brandName,
    required this.brandLogo,
    this.brandVerified = false,
    required this.budget,
    this.budgetFormatted,
    this.currency = '₹',
    required this.location,
    required this.deadline,
    required this.deliverableType,
    this.category = '',
    this.applicantsCount = 0,
    this.hasApplied = false,
  });

  factory OpportunityBrief.fromJson(Map<String, dynamic> json) {
    int parsedBudget = 0;
    String? formattedBudget;
    if (json['budget'] is int) {
      parsedBudget = json['budget'] as int;
    } else if (json['budget'] is num) {
      parsedBudget = (json['budget'] as num).toInt();
    } else if (json['budget'] is String) {
      final str = (json['budget'] as String).trim();
      formattedBudget = str.isNotEmpty ? str : null;
      final digitsOnly = str.replaceAll(RegExp(r'\D'), '');
      parsedBudget = int.tryParse(digitsOnly) ?? 0;
    } else if (json['budgetFormatted'] is String) {
      formattedBudget = (json['budgetFormatted'] as String).trim();
    }

    String parsedDeadline = '';
    if (json['deadline'] is String) {
      parsedDeadline = (json['deadline'] as String).trim();
    } else if (json['daysLeft'] is num) {
      final days = (json['daysLeft'] as num).toInt();
      parsedDeadline = days > 0 ? '$days days left' : 'Closing soon';
    }

    return OpportunityBrief(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      brandName: json['brandName'] as String? ?? '',
      brandLogo: json['brandLogo'] as String? ?? json['brandAvatar'] as String? ?? '',
      brandVerified:
          (json['brandVerified'] as bool?) ?? (json['isVerified'] as bool?) ?? false,
      budget: parsedBudget,
      budgetFormatted: formattedBudget,
      currency: json['currency'] as String? ?? '₹',
      location: (json['location'] as String? ?? '').trim(),
      deadline: parsedDeadline,
      deliverableType:
          (json['deliverableType'] as String? ?? json['deliverable'] as String? ?? '')
              .trim(),
      category: (json['category'] as String? ?? '').trim(),
      applicantsCount:
          (json['applicantsCount'] as num?)?.toInt() ??
          (json['appliedCount'] as num?)?.toInt() ??
          0,
      hasApplied: json['hasApplied'] as bool? ?? false,
    );
  }
}

/// Brand Campaign brief progress for Brand D02
@immutable
class BrandBriefProgress {
  final String id;
  final String title;
  final int applicantsCount;
  final int shortlistedCount;
  final int hiredCount;
  final int targetApplicants;
  final String deadline;
  final String status;
  final String category;
  final String? budgetFormatted;
  final String? location;

  const BrandBriefProgress({
    required this.id,
    required this.title,
    required this.applicantsCount,
    this.shortlistedCount = 0,
    this.hiredCount = 0,
    required this.targetApplicants,
    required this.deadline,
    this.status = 'ACTIVE',
    this.category = '',
    this.budgetFormatted,
    this.location,
  });

  double get progressRatio =>
      targetApplicants > 0 ? (applicantsCount / targetApplicants).clamp(0.0, 1.0) : 0.0;

  factory BrandBriefProgress.fromJson(Map<String, dynamic> json) {
    String parsedDeadline = '';
    if (json['deadline'] is String) {
      parsedDeadline = (json['deadline'] as String).trim();
    } else if (json['daysLeft'] is num) {
      final days = (json['daysLeft'] as num).toInt();
      parsedDeadline = days > 0 ? '$days days left' : 'Closing today';
    }

    return BrandBriefProgress(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      applicantsCount:
          (json['applicantsCount'] as num?)?.toInt() ??
          (json['appliedCount'] as num?)?.toInt() ??
          0,
      shortlistedCount: (json['shortlistedCount'] as num?)?.toInt() ?? 0,
      hiredCount: (json['hiredCount'] as num?)?.toInt() ?? 0,
      targetApplicants:
          (json['targetApplicants'] as num?)?.toInt() ??
          (json['maxApplicants'] as num?)?.toInt() ??
          0,
      deadline: parsedDeadline,
      status: (json['status'] as String? ?? 'ACTIVE').toUpperCase(),
      category: (json['category'] as String? ?? '').trim(),
      budgetFormatted: json['budgetFormatted'] as String?,
      location: json['location'] as String?,
    );
  }
}

/// Filter bottom sheet state (D07)
@immutable
class FilterState {
  final DiscoveryRole role;
  final List<String> categories;
  final String? city;
  final bool includeNearby;
  final double minFollowers;
  final double maxFollowers;
  final double minBudget;
  final double maxBudget;
  final bool verifiedOnly;
  final bool availableImmediately;
  final bool hasPortfolio;
  final double minRating;
  final List<String> languages;
  final String sortOption;

  const FilterState({
    this.role = DiscoveryRole.all,
    this.categories = const [],
    this.city,
    this.includeNearby = false,
    this.minFollowers = 0.0,
    this.maxFollowers = 500000.0,
    this.minBudget = 0.0,
    this.maxBudget = 100000.0,
    this.verifiedOnly = false,
    this.availableImmediately = false,
    this.hasPortfolio = false,
    this.minRating = 0.0,
    this.languages = const ['English', 'Hindi'],
    this.sortOption = 'relevance',
  });

  bool get isBudgetFiltered => minBudget > 0.0 || maxBudget < 100000.0;
  bool get isRatingFiltered => minRating > 0.0;
  bool get isFollowersFiltered => minFollowers > 0.0 || maxFollowers < 500000.0;

  int get activeFilterCount {
    int count = 0;
    if (role != DiscoveryRole.all) count++;
    if (categories.isNotEmpty) count += categories.length;
    if (city != null && city!.isNotEmpty) count++;
    if (verifiedOnly) count++;
    if (availableImmediately) count++;
    if (hasPortfolio) count++;
    if (isRatingFiltered) count++;
    if (isBudgetFiltered) count++;
    if (isFollowersFiltered) count++;
    return count;
  }

  FilterState copyWith({
    DiscoveryRole? role,
    List<String>? categories,
    String? city,
    bool clearCity = false,
    bool? includeNearby,
    double? minFollowers,
    double? maxFollowers,
    double? minBudget,
    double? maxBudget,
    bool? verifiedOnly,
    bool? availableImmediately,
    bool? hasPortfolio,
    double? minRating,
    List<String>? languages,
    String? sortOption,
  }) {
    return FilterState(
      role: role ?? this.role,
      categories: categories ?? this.categories,
      city: clearCity ? null : (city ?? this.city),
      includeNearby: includeNearby ?? this.includeNearby,
      minFollowers: minFollowers ?? this.minFollowers,
      maxFollowers: maxFollowers ?? this.maxFollowers,
      minBudget: minBudget ?? this.minBudget,
      maxBudget: maxBudget ?? this.maxBudget,
      verifiedOnly: verifiedOnly ?? this.verifiedOnly,
      availableImmediately: availableImmediately ?? this.availableImmediately,
      hasPortfolio: hasPortfolio ?? this.hasPortfolio,
      minRating: minRating ?? this.minRating,
      languages: languages ?? this.languages,
      sortOption: sortOption ?? this.sortOption,
    );
  }
}

/// Autocomplete result suggestion (D06 / D14)
@immutable
class AutocompleteSuggestion {
  final String text;
  final String category; // 'Niche', 'Skill', 'Location', 'Profile'
  final String? icon;
  final String? avatarUrl;
  final String? profileId;
  final String? role;
  final bool isAdmin;

  const AutocompleteSuggestion({
    required this.text,
    required this.category,
    this.icon,
    this.avatarUrl,
    this.profileId,
    this.role,
    this.isAdmin = false,
  });

  bool get isAdminOrStaff {
    if (isAdmin) return true;
    final upper = (role ?? '').trim().toUpperCase();
    return upper == 'ADMIN' || upper == 'SUPER_ADMIN';
  }

  factory AutocompleteSuggestion.fromJson(Map<String, dynamic> json) {
    final rawAvatar = (json['avatarUrl'] ?? json['photoUrl'] ?? '').toString().trim();
    final cleanAvatar =
        (rawAvatar.isEmpty ||
                rawAvatar.toLowerCase() == 'null' ||
                rawAvatar.toLowerCase() == 'undefined')
            ? null
            : rawAvatar;
    return AutocompleteSuggestion(
      text: json['text'] as String? ?? '',
      category: json['category'] as String? ?? 'General',
      icon: json['icon'] as String?,
      avatarUrl: cleanAvatar,
      profileId:
          json['profileId']?.toString() ??
          json['userId']?.toString() ??
          json['id']?.toString(),
      role: json['role']?.toString(),
      isAdmin: json['isAdmin'] == true,
    );
  }
}

/// Notification Item model (D04)
@immutable
class NotificationItemModel {
  final String id;
  final String title;
  final String body;
  final String timeAgo;
  final String type; // 'APPLICATION', 'SYSTEM', 'CONNECTION', 'REVIEW'
  final String rawType;
  final bool isUnread;
  final String? actionUrl;
  final String? deepLink;
  final String? entityType;
  final String? entityId;
  final String? groupKey;
  final int actorCount;
  final String? latestActorId;
  final Map<String, dynamic>? data;
  final DateTime? createdAt;

  const NotificationItemModel({
    required this.id,
    required this.title,
    required this.body,
    required this.timeAgo,
    this.type = 'SYSTEM',
    this.rawType = 'SYSTEM_ANNOUNCEMENT',
    this.isUnread = false,
    this.actionUrl,
    this.deepLink,
    this.entityType,
    this.entityId,
    this.groupKey,
    this.actorCount = 1,
    this.latestActorId,
    this.data,
    this.createdAt,
  });

  String? get effectiveDeepLink {
    final dl = (deepLink ?? '').trim();
    if (dl.isNotEmpty) return dl;
    final au = (actionUrl ?? '').trim();
    return au.isNotEmpty ? au : null;
  }

  NotificationItemModel copyWith({
    String? title,
    String? body,
    String? timeAgo,
    bool? isUnread,
    int? actorCount,
    String? latestActorId,
    DateTime? createdAt,
  }) {
    return NotificationItemModel(
      id: id,
      title: title ?? this.title,
      body: body ?? this.body,
      timeAgo: timeAgo ?? this.timeAgo,
      type: type,
      rawType: rawType,
      isUnread: isUnread ?? this.isUnread,
      actionUrl: actionUrl,
      deepLink: deepLink,
      entityType: entityType,
      entityId: entityId,
      groupKey: groupKey,
      actorCount: actorCount ?? this.actorCount,
      latestActorId: latestActorId ?? this.latestActorId,
      data: data,
      createdAt: createdAt ?? this.createdAt,
    );
  }

  static String formatRelativeTime(DateTime dt) {
    final local = dt.toLocal();
    final diff = DateTime.now().difference(local);
    if (diff.inDays > 0) return '${diff.inDays}d ago';
    if (diff.inHours > 0) return '${diff.inHours}h ago';
    if (diff.inMinutes > 0) return '${diff.inMinutes}m ago';
    return 'Just now';
  }

  factory NotificationItemModel.fromJson(Map<String, dynamic> json) {
    DateTime? parsedCreated;
    String computedTime = json['timeAgo'] as String? ?? '';
    if (json['createdAt'] != null) {
      parsedCreated = DateTime.tryParse(json['createdAt'].toString())?.toLocal();
      if (computedTime.isEmpty && parsedCreated != null) {
        computedTime = formatRelativeTime(parsedCreated);
      }
    }
    if (computedTime.isEmpty) computedTime = 'Just now';

    final rawType = (json['type'] as String? ?? 'SYSTEM').toUpperCase();
    final cfg = resolveNotificationTypeConfig(rawType);
    final normalizedType = cfg.uiCategory != 'SYSTEM'
        ? cfg.uiCategory
        : (rawType.contains('APPLICATION') ||
                  rawType.contains('BRIEF') ||
                  rawType.contains('INVITATION') ||
                  rawType.contains('PROJECT')
              ? 'APPLICATION'
              : (rawType.contains('CONNECTION')
                    ? 'CONNECTION'
                    : (rawType.contains('REVIEW') ? 'REVIEW' : 'SYSTEM')));

    final payload = json['data'] is Map
        ? Map<String, dynamic>.from(json['data'] as Map)
        : null;

    final rawActorCount = json['actorCount'];
    final parsedActorCount = rawActorCount is num
        ? rawActorCount.toInt()
        : int.tryParse(rawActorCount?.toString() ?? '') ?? 1;

    final deepLink =
        (json['deepLink'] as String? ?? payload?['deepLink'] as String?)?.trim();
    final actionUrl =
        (json['actionUrl'] as String? ??
                payload?['actionUrl'] as String? ??
                deepLink)
            ?.trim();

    return NotificationItemModel(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? 'Notification',
      body: json['body'] as String? ?? json['message'] as String? ?? '',
      timeAgo: computedTime,
      type: normalizedType,
      rawType: rawType,
      isUnread: json['isUnread'] != null
          ? json['isUnread'] as bool
          : (json['isRead'] != null
                ? !(json['isRead'] as bool)
                : (json['readAt'] == null)),
      actionUrl: actionUrl,
      deepLink: deepLink,
      entityType: json['entityType']?.toString(),
      entityId: json['entityId']?.toString(),
      groupKey: json['groupKey']?.toString(),
      actorCount: parsedActorCount < 1 ? 1 : parsedActorCount,
      latestActorId: json['latestActorId']?.toString(),
      data: payload,
      createdAt: parsedCreated,
    );
  }
}

/// Public Profile Entity (D09 / D10)
@immutable
class PublicProfileModel {
  final String id;
  final String userId;
  final String name;
  final String handle;
  final String role;
  final String avatarUrl;
  final String coverUrl;
  final bool isVerified;
  final bool isAvailable;
  final String city;
  final String state;
  final String tagline;
  final String bio;
  final String? websiteUrl;
  final String? companySize;
  final String followersCount;
  final int? followersCountValue;
  final int? followingCountValue;
  final bool hasFollowerCount;
  final double rating;
  final int reviewCount;
  final int collabsCompleted;
  final String ratePerDeliverable;
  final List<String> deliverableTags;
  final List<Map<String, dynamic>> socialLinks;
  final List<Map<String, dynamic>> portfolioItems;
  final List<Map<String, dynamic>> reviews;
  final Map<String, dynamic>? latestReview;
  final List<OpportunityBrief> activeBriefs;
  final bool isSaved;
  final bool isFollowing;
  final bool isBlocked;
  final bool isConnectionRequested;

  String get category => tagline.isNotEmpty
      ? tagline
      : (deliverableTags.isNotEmpty ? deliverableTags.first : '');
  String get rateDisplay => ratePerDeliverable;
  List<String> get skills => deliverableTags;

  const PublicProfileModel({
    required this.id,
    required this.userId,
    required this.name,
    required this.handle,
    required this.role,
    required this.avatarUrl,
    required this.coverUrl,
    this.isVerified = false,
    this.isAvailable = false,
    required this.city,
    required this.state,
    this.tagline = '',
    required this.bio,
    this.websiteUrl,
    this.companySize,
    this.followersCount = '',
    this.followersCountValue,
    this.followingCountValue,
    this.hasFollowerCount = false,
    this.rating = 0.0,
    this.reviewCount = 0,
    this.collabsCompleted = 0,
    this.ratePerDeliverable = '',
    this.deliverableTags = const [],
    this.socialLinks = const [],
    this.portfolioItems = const [],
    this.reviews = const [],
    this.latestReview,
    this.activeBriefs = const [],
    this.isSaved = false,
    this.isFollowing = false,
    this.isBlocked = false,
    this.isConnectionRequested = false,
  });

  PublicProfileModel copyWith({
    String? followersCount,
    int? followersCountValue,
    int? followingCountValue,
    bool? hasFollowerCount,
    bool? isSaved,
    bool? isFollowing,
    bool? isBlocked,
    bool? isConnectionRequested,
    List<OpportunityBrief>? activeBriefs,
    List<Map<String, dynamic>>? reviews,
    Map<String, dynamic>? latestReview,
    double? rating,
    int? reviewCount,
    int? collabsCompleted,
    List<Map<String, dynamic>>? portfolioItems,
  }) {
    return PublicProfileModel(
      id: id,
      userId: userId,
      name: name,
      handle: handle,
      role: role,
      avatarUrl: avatarUrl,
      coverUrl: coverUrl,
      isVerified: isVerified,
      isAvailable: isAvailable,
      city: city,
      state: state,
      tagline: tagline,
      bio: bio,
      websiteUrl: websiteUrl,
      companySize: companySize,
      followersCount: followersCount ?? this.followersCount,
      followersCountValue: followersCountValue ?? this.followersCountValue,
      followingCountValue: followingCountValue ?? this.followingCountValue,
      hasFollowerCount: hasFollowerCount ?? this.hasFollowerCount,
      rating: rating ?? this.rating,
      reviewCount: reviewCount ?? this.reviewCount,
      collabsCompleted: collabsCompleted ?? this.collabsCompleted,
      ratePerDeliverable: ratePerDeliverable,
      deliverableTags: deliverableTags,
      socialLinks: socialLinks,
      portfolioItems: portfolioItems ?? this.portfolioItems,
      reviews: reviews ?? this.reviews,
      latestReview: latestReview ?? this.latestReview,
      activeBriefs: activeBriefs ?? this.activeBriefs,
      isSaved: isSaved ?? this.isSaved,
      isFollowing: isFollowing ?? this.isFollowing,
      isBlocked: isBlocked ?? this.isBlocked,
      isConnectionRequested:
          isConnectionRequested ?? this.isConnectionRequested,
    );
  }

  factory PublicProfileModel.fromJson(Map<String, dynamic> json) {
    final rawTags = json['deliverableTags'] ?? json['skills'] ?? json['categories'] ?? const [];
    final tagsList = <String>[];
    if (rawTags is List) {
      for (final item in rawTags) {
        if (item is String && item.trim().isNotEmpty) {
          tagsList.add(item.trim());
        } else if (item is Map && item['name'] != null) {
          final n = item['name'].toString().trim();
          if (n.isNotEmpty) tagsList.add(n);
        }
      }
    }

    final socialRaw = (json['socialLinks'] as List<dynamic>? ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();

    final rawPortfolio = json['portfolio'] ?? json['portfolioItems'] ?? const [];
    final portfolioRaw = <Map<String, dynamic>>[];
    if (rawPortfolio is List) {
      for (final e in rawPortfolio) {
        if (e is Map) portfolioRaw.add(Map<String, dynamic>.from(e));
      }
    }

    final reviewsRaw = (json['reviews'] as List<dynamic>? ?? const [])
        .whereType<Map>()
        .map((e) => Map<String, dynamic>.from(e))
        .toList();
    final briefsRaw = json['activeBriefs'] as List<dynamic>? ?? const [];

    String parsedFollowers = '';
    int? parsedFollowersInt;
    bool hasFollowerMetric = false;
    if (json['followersCount'] is num) {
      hasFollowerMetric = true;
      parsedFollowersInt = (json['followersCount'] as num).toInt();
      parsedFollowers = parsedFollowersInt >= 1000
          ? '${(parsedFollowersInt / 1000).toStringAsFixed(1)}K'
          : parsedFollowersInt.toString();
    } else if (json['followersFormatted'] is String) {
      final f = (json['followersFormatted'] as String).trim();
      if (f.isNotEmpty) {
        hasFollowerMetric = true;
        parsedFollowers = f;
        parsedFollowersInt = int.tryParse(f);
      }
    } else if (json['followersCount'] is String) {
      final s = (json['followersCount'] as String).trim();
      if (s.isNotEmpty) {
        hasFollowerMetric = true;
        parsedFollowers = s;
        parsedFollowersInt = int.tryParse(s);
      }
    }

    final int? parsedFollowingInt =
        (json['followingCount'] as num?)?.toInt();

    final parsedRating =
        (json['rating'] as num?)?.toDouble() ??
        (json['averageRating'] as num?)?.toDouble() ??
        0.0;
    final parsedReviews =
        (json['reviewCount'] as num?)?.toInt() ??
        (json['reviewsCount'] as num?)?.toInt() ??
        (json['totalReviews'] as num?)?.toInt() ??
        0;
    final parsedCollabs =
        (json['collabsCompleted'] as num?)?.toInt() ??
        (json['completedCollaborations'] as num?)?.toInt() ??
        (json['completedProjectCount'] as num?)?.toInt() ??
        0;

    String parsedRate = '';
    if (json['ratePerDeliverable'] is String &&
        (json['ratePerDeliverable'] as String).trim().isNotEmpty) {
      parsedRate = (json['ratePerDeliverable'] as String).trim();
    } else if (json['startingRate'] is num && (json['startingRate'] as num) > 0) {
      parsedRate = '₹${(json['startingRate'] as num).toInt()}';
    }

    final detectedRole = (json['role'] as String?)?.toUpperCase() ??
        (json.containsKey('companyName') ? 'BRAND' : 'CREATOR');
    final displayNameVal =
        (json['name'] as String? ??
                json['displayName'] as String? ??
                json['companyName'] as String? ??
                '')
            .trim();

    return PublicProfileModel(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? json['id'] as String? ?? '',
      name: displayNameVal,
      handle: (json['handle'] as String? ?? '').trim(),
      role: detectedRole,
      avatarUrl: (json['avatarUrl'] as String? ?? '').trim(),
      coverUrl: (json['bannerUrl'] as String? ?? json['coverUrl'] as String? ?? '').trim(),
      isVerified:
          (json['isVerified'] as bool?) ?? (json['verified'] as bool?) ?? false,
      isAvailable:
          (json['isAvailable'] as bool?) ??
          (json['availableNow'] as bool?) ??
          false,
      city: (json['city'] as String? ?? json['locationCity'] as String? ?? '').trim(),
      state: (json['state'] as String? ?? json['locationCountry'] as String? ?? '').trim(),
      tagline: (json['tagline'] as String? ?? json['industry'] as String? ?? '').trim(),
      bio: (json['bio'] as String? ?? '').trim(),
      websiteUrl: json['websiteUrl'] as String?,
      companySize: json['companySize'] as String?,
      followersCount: parsedFollowers,
      followersCountValue: parsedFollowersInt,
      followingCountValue: parsedFollowingInt,
      hasFollowerCount: hasFollowerMetric,
      rating: parsedRating,
      reviewCount: parsedReviews,
      collabsCompleted: parsedCollabs,
      ratePerDeliverable: parsedRate,
      deliverableTags: tagsList,
      socialLinks: socialRaw,
      portfolioItems: portfolioRaw,
      reviews: reviewsRaw,
      latestReview: json['latestReview'] as Map<String, dynamic>?,
      activeBriefs: briefsRaw
          .whereType<Map>()
          .map((e) => OpportunityBrief.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      isSaved: json['isSaved'] as bool? ?? false,
      isFollowing: json['isFollowing'] as bool? ?? false,
      isBlocked: json['isBlocked'] as bool? ?? false,
      isConnectionRequested: json['isConnectionRequested'] as bool? ?? false,
    );
  }
}

/// Collaboration Request / Invitation Entity
@immutable
class CollaborationRequestModel {
  final String id;
  final String senderId;
  final String senderName;
  final String senderHandle;
  final String? senderAvatarUrl;
  final String senderRole;
  final String senderCity;
  final bool isSenderVerified;
  final String title;
  final String description;
  final int? proposedBudget;
  final String currency;
  final String? deadline;
  final String status; // 'PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'COMPLETED'
  final String? createdAt;

  const CollaborationRequestModel({
    required this.id,
    required this.senderId,
    required this.senderName,
    required this.senderHandle,
    this.senderAvatarUrl,
    this.senderRole = 'CREATOR',
    this.senderCity = '',
    this.isSenderVerified = false,
    required this.title,
    required this.description,
    this.proposedBudget,
    this.currency = 'INR',
    this.deadline,
    this.status = 'PENDING',
    this.createdAt,
  });

  CollaborationRequestModel copyWith({
    String? status,
  }) {
    return CollaborationRequestModel(
      id: id,
      senderId: senderId,
      senderName: senderName,
      senderHandle: senderHandle,
      senderAvatarUrl: senderAvatarUrl,
      senderRole: senderRole,
      senderCity: senderCity,
      isSenderVerified: isSenderVerified,
      title: title,
      description: description,
      proposedBudget: proposedBudget,
      currency: currency,
      deadline: deadline,
      status: status ?? this.status,
      createdAt: createdAt,
    );
  }

  factory CollaborationRequestModel.fromJson(Map<String, dynamic> json) {
    return CollaborationRequestModel(
      id: json['id'] as String? ?? '',
      senderId: json['senderId'] as String? ?? json['clientId'] as String? ?? '',
      senderName: (json['senderName'] as String? ?? json['clientName'] as String? ?? '').trim(),
      senderHandle: (json['senderHandle'] as String? ?? '').trim(),
      senderAvatarUrl: json['senderAvatarUrl'] as String? ?? json['avatarUrl'] as String?,
      senderRole: (json['senderRole'] as String? ?? 'CREATOR').toUpperCase(),
      senderCity: (json['senderCity'] as String? ?? json['city'] as String? ?? '').trim(),
      isSenderVerified: json['isSenderVerified'] as bool? ?? false,
      title: json['title'] as String? ?? 'Collaboration Invitation',
      description: json['description'] as String? ?? json['message'] as String? ?? '',
      proposedBudget:
          (json['proposedBudget'] as num?)?.toInt() ??
          (json['proposedRate'] as num?)?.toInt(),
      currency: json['currency'] as String? ?? 'INR',
      deadline: json['deadline'] as String?,
      status: (json['status'] as String? ?? 'PENDING').toUpperCase(),
      createdAt: json['createdAt'] as String?,
    );
  }
}

@immutable
class FollowActionResultModel {
  final bool following;
  final String followerId;
  final String followingId;
  final int? followersCount;
  final int? followingCount;
  final bool? created;

  const FollowActionResultModel({
    required this.following,
    required this.followerId,
    required this.followingId,
    this.followersCount,
    this.followingCount,
    this.created,
  });

  factory FollowActionResultModel.fromJson(Map<String, dynamic> json) {
    return FollowActionResultModel(
      following: json['following'] as bool? ?? false,
      followerId: (json['followerId'] as String? ?? '').trim(),
      followingId: (json['followingId'] as String? ?? '').trim(),
      followersCount: (json['followersCount'] as num?)?.toInt(),
      followingCount: (json['followingCount'] as num?)?.toInt(),
      created: json['created'] as bool?,
    );
  }
}

@immutable
class FollowStatusModel {
  final String targetUserId;
  final bool following;
  final int followersCount;
  final int followingCount;

  const FollowStatusModel({
    required this.targetUserId,
    required this.following,
    required this.followersCount,
    required this.followingCount,
  });

  factory FollowStatusModel.fromJson(Map<String, dynamic> json) {
    return FollowStatusModel(
      targetUserId: (json['targetUserId'] as String? ?? '').trim(),
      following: json['following'] as bool? ?? false,
      followersCount: (json['followersCount'] as num?)?.toInt() ?? 0,
      followingCount: (json['followingCount'] as num?)?.toInt() ?? 0,
    );
  }
}

@immutable
class FollowUserSummary {
  final String userId;
  final String name;
  final String handle;
  final String avatarUrl;
  final String role;
  final bool isVerified;
  final String followedAt;

  const FollowUserSummary({
    required this.userId,
    required this.name,
    required this.handle,
    required this.avatarUrl,
    required this.role,
    required this.isVerified,
    required this.followedAt,
  });

  factory FollowUserSummary.fromJson(Map<String, dynamic> json) {
    final rawAvatar = (json['avatarUrl'] ?? '').toString().trim();
    final cleanAvatar = (rawAvatar.toLowerCase() == 'null' ||
            rawAvatar.toLowerCase() == 'undefined')
        ? ''
        : rawAvatar;
    return FollowUserSummary(
      userId: (json['userId'] as String? ?? json['id'] as String? ?? '').trim(),
      name: (json['name'] as String? ?? 'Creator').trim(),
      handle: (json['handle'] as String? ?? '').trim(),
      avatarUrl: cleanAvatar,
      role: (json['role'] as String? ?? 'CREATOR').trim().toUpperCase(),
      isVerified: json['isVerified'] as bool? ?? false,
      followedAt: (json['followedAt'] as String? ?? '').trim(),
    );
  }
}

@immutable
class FollowListPage {
  final List<FollowUserSummary> items;
  final String? nextCursor;
  final bool hasMore;
  final int totalCount;

  const FollowListPage({
    required this.items,
    this.nextCursor,
    this.hasMore = false,
    this.totalCount = 0,
  });

  factory FollowListPage.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'] as List<dynamic>? ?? const [];
    return FollowListPage(
      items: rawItems
          .whereType<Map>()
          .map((e) => FollowUserSummary.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      nextCursor: json['nextCursor'] as String?,
      hasMore: json['hasMore'] as bool? ?? false,
      totalCount: (json['totalCount'] as num?)?.toInt() ?? 0,
    );
  }
}
