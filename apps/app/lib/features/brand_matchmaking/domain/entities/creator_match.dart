import 'package:flutter/foundation.dart';
import 'search_requirements.dart';

enum MetricAvailability { known, unavailable }

@immutable
class AudienceMetric {
  final SocialPlatformTarget platform;
  final int? count;
  final String formattedCount;
  final bool isVerified;
  final MetricAvailability availability;
  final String? handle;

  const AudienceMetric({
    required this.platform,
    this.count,
    this.formattedCount = '',
    this.isVerified = false,
    this.availability = MetricAvailability.unavailable,
    this.handle,
  });

  bool get isKnown =>
      availability == MetricAvailability.known && count != null && count! > 0;
}

@immutable
class PriceInfo {
  final int? amountInr;
  final String currency;
  final RateUnit unit;
  final String rawLabel;

  const PriceInfo({
    this.amountInr,
    this.currency = 'INR',
    this.unit = RateUnit.unknown,
    this.rawLabel = '',
  });

  bool get isKnown => amountInr != null && amountInr! > 0;

  String get displayLabel {
    if (!isKnown) {
      return rawLabel.isNotEmpty && rawLabel != 'Contact for pricing'
          ? rawLabel
          : 'Quote required';
    }
    final formatted = _formatInr(amountInr!);
    return switch (unit) {
      RateUnit.perVideo => '$formatted / video',
      RateUnit.perReel => '$formatted / reel',
      RateUnit.perCreator => '$formatted / creator',
      RateUnit.perCampaign => '$formatted / campaign',
      RateUnit.totalBudget => '$formatted total',
      RateUnit.unknown => 'Starting rate $formatted',
    };
  }

  static String _formatInr(int amount) {
    final s = amount.toString();
    if (s.length <= 3) return '₹$s';
    final last3 = s.substring(s.length - 3);
    var rest = s.substring(0, s.length - 3);
    final parts = <String>[];
    while (rest.length > 2) {
      parts.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) parts.insert(0, rest);
    return '₹${parts.join(',')},$last3';
  }
}

@immutable
class MatchReasonItem {
  final String label;
  final bool isTradeoff;
  final bool isConfirmed;

  const MatchReasonItem({
    required this.label,
    this.isTradeoff = false,
    this.isConfirmed = true,
  });
}

@immutable
class CreatorMatch {
  final String profileId;
  final String userId;
  final String name;
  final String handle;
  final String avatarUrl;
  final bool isVerified;
  final String role;
  final String category;
  final String city;
  final String bio;
  final List<String> skills;
  final List<AudienceMetric> audienceMetrics;
  final PriceInfo priceInfo;
  final double? rating;
  final int reviewCount;
  final int collabsCompleted;
  final int portfolioCount;
  final bool isAvailable;
  final double suitabilityScore; // Deterministic 0..100 based on available data
  final String matchTier;
  final List<MatchReasonItem> reasons;
  final List<MatchReasonItem> tradeoffs;
  final List<String> positiveChips;
  final bool isConfirmedMatch;
  final bool detailEnriched;
  final int? targetAudienceDifference;

  const CreatorMatch({
    required this.profileId,
    required this.userId,
    required this.name,
    required this.handle,
    required this.avatarUrl,
    required this.isVerified,
    required this.role,
    required this.category,
    required this.city,
    this.bio = '',
    this.skills = const [],
    this.audienceMetrics = const [],
    this.priceInfo = const PriceInfo(),
    this.rating,
    this.reviewCount = 0,
    this.collabsCompleted = 0,
    this.portfolioCount = 0,
    this.isAvailable = false,
    this.suitabilityScore = 0,
    this.matchTier = 'Match',
    this.reasons = const [],
    this.tradeoffs = const [],
    this.positiveChips = const [],
    this.isConfirmedMatch = true,
    this.detailEnriched = false,
    this.targetAudienceDifference,
  });

  AudienceMetric? metricFor(SocialPlatformTarget platform) {
    for (final m in audienceMetrics) {
      if (m.platform == platform) return m;
    }
    return null;
  }

  int? get bestKnownAudienceCount {
    int? best;
    for (final m in audienceMetrics) {
      if (m.isKnown && (best == null || m.count! > best)) {
        best = m.count;
      }
    }
    return best;
  }

  bool get hasValidRating => rating != null && rating! > 0 && reviewCount > 0;
}

@immutable
class SearchConversationMessage {
  final String id;
  final bool isBrand;
  final String text;
  final DateTime timestamp;

  const SearchConversationMessage({
    required this.id,
    required this.isBrand,
    required this.text,
    required this.timestamp,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'isBrand': isBrand,
    'text': text,
    'timestamp': timestamp.toUtc().toIso8601String(),
  };

  factory SearchConversationMessage.fromJson(Map<String, dynamic> json) {
    return SearchConversationMessage(
      id: json['id'] as String? ?? '',
      isBrand: json['isBrand'] as bool? ?? true,
      text: json['text'] as String? ?? '',
      timestamp:
          DateTime.tryParse(json['timestamp'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}

@immutable
class SearchHistoryEntry {
  final String id;
  final String ownerUserId;
  final String title;
  final String prompt;
  final SearchRequirements requirements;
  final int requestedCount;
  final int lastMatchCount;
  final List<String> matchedUserIds;
  final DateTime createdAt;
  final DateTime updatedAt;
  final bool isLiveRefreshed;

  const SearchHistoryEntry({
    required this.id,
    required this.ownerUserId,
    required this.title,
    required this.prompt,
    required this.requirements,
    required this.requestedCount,
    this.lastMatchCount = 0,
    this.matchedUserIds = const [],
    required this.createdAt,
    required this.updatedAt,
    this.isLiveRefreshed = false,
  });

  String get groupLabel {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final date = DateTime(updatedAt.year, updatedAt.month, updatedAt.day);
    final diffDays = today.difference(date).inDays;
    if (diffDays <= 0) return 'Today';
    if (diffDays == 1) return 'Yesterday';
    if (diffDays <= 7) return 'Previous 7 days';
    return 'Older';
  }

  SearchHistoryEntry copyWith({
    String? title,
    int? lastMatchCount,
    List<String>? matchedUserIds,
    DateTime? updatedAt,
    bool? isLiveRefreshed,
  }) {
    return SearchHistoryEntry(
      id: id,
      ownerUserId: ownerUserId,
      title: title ?? this.title,
      prompt: prompt,
      requirements: requirements,
      requestedCount: requestedCount,
      lastMatchCount: lastMatchCount ?? this.lastMatchCount,
      matchedUserIds: matchedUserIds ?? this.matchedUserIds,
      createdAt: createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      isLiveRefreshed: isLiveRefreshed ?? this.isLiveRefreshed,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'ownerUserId': ownerUserId,
    'title': title,
    'prompt': prompt,
    'requirements': requirements.toJson(),
    'requestedCount': requestedCount,
    'lastMatchCount': lastMatchCount,
    'matchedUserIds': matchedUserIds,
    'createdAt': createdAt.toUtc().toIso8601String(),
    'updatedAt': updatedAt.toUtc().toIso8601String(),
  };

  factory SearchHistoryEntry.fromJson(Map<String, dynamic> json) {
    return SearchHistoryEntry(
      id: json['id'] as String? ?? '',
      ownerUserId: json['ownerUserId'] as String? ?? '',
      title: json['title'] as String? ?? 'Creator Search',
      prompt: json['prompt'] as String? ?? '',
      requirements: json['requirements'] is Map
          ? SearchRequirements.fromJson(
              Map<String, dynamic>.from(json['requirements'] as Map),
            )
          : const SearchRequirements(),
      requestedCount: (json['requestedCount'] as num?)?.toInt() ?? 6,
      lastMatchCount: (json['lastMatchCount'] as num?)?.toInt() ?? 0,
      matchedUserIds: (json['matchedUserIds'] as List? ?? const [])
          .map((e) => e.toString())
          .toList(),
      createdAt:
          DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.now(),
      updatedAt:
          DateTime.tryParse(json['updatedAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}

@immutable
class SavedCreatorRecord {
  final String userId;
  final String name;
  final String handle;
  final String avatarUrl;
  final String city;
  final String tagline;
  final int? startingRate;
  final bool isVerified;

  const SavedCreatorRecord({
    required this.userId,
    required this.name,
    this.handle = '',
    this.avatarUrl = '',
    this.city = '',
    this.tagline = '',
    this.startingRate,
    this.isVerified = false,
  });

  factory SavedCreatorRecord.fromJson(Map<String, dynamic> json) {
    final creator = json['creator'] is Map
        ? Map<String, dynamic>.from(json['creator'] as Map)
        : <String, dynamic>{};
    final cp = creator['creatorProfile'] is Map
        ? Map<String, dynamic>.from(creator['creatorProfile'] as Map)
        : <String, dynamic>{};
    final rawName =
        (creator['displayName'] ?? creator['name'] ?? json['name'] ?? '')
            .toString()
            .trim();
    return SavedCreatorRecord(
      userId: (json['creatorId'] ?? creator['id'] ?? json['userId'] ?? '')
          .toString(),
      name: rawName.isNotEmpty ? rawName : 'Creator',
      handle: (creator['handle'] ?? '').toString().trim(),
      avatarUrl: (creator['avatarUrl'] ?? '').toString().trim(),
      city: (cp['locationCity'] ?? json['city'] ?? '').toString().trim(),
      tagline: (cp['tagline'] ?? json['tagline'] ?? '').toString().trim(),
      startingRate: (cp['startingRate'] as num?)?.toInt(),
      isVerified: (cp['isVerified'] as bool?) ?? false,
    );
  }
}

@immutable
class ShortlistCollection {
  final String id;
  final String name;
  final String? description;
  final String? projectId;
  final int memberCount;
  final List<String> memberCreatorIds;

  const ShortlistCollection({
    required this.id,
    required this.name,
    this.description,
    this.projectId,
    this.memberCount = 0,
    this.memberCreatorIds = const [],
  });

  factory ShortlistCollection.fromJson(Map<String, dynamic> json) {
    final rawMembers = json['members'] as List? ?? const [];
    final memberIds = rawMembers
        .whereType<Map>()
        .map((m) => (m['creatorId'] ?? m['userId'] ?? '').toString())
        .where((id) => id.isNotEmpty)
        .toList();
    return ShortlistCollection(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? 'Shortlist').toString(),
      description: json['description'] as String?,
      projectId: json['projectId'] as String?,
      memberCount: (json['memberCount'] as num?)?.toInt() ?? memberIds.length,
      memberCreatorIds: memberIds,
    );
  }
}
