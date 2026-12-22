import 'package:flutter/foundation.dart';

enum RequirementLevel { required, preferred }

enum AudienceMode { approximate, minimum, maximum, range, exact }

enum SocialPlatformTarget { youtube, instagram, podcast }

extension SocialPlatformTargetX on SocialPlatformTarget {
  String get apiValue => switch (this) {
    SocialPlatformTarget.youtube => 'YOUTUBE',
    SocialPlatformTarget.instagram => 'INSTAGRAM',
    SocialPlatformTarget.podcast => 'PODCAST',
  };

  String get displayName => switch (this) {
    SocialPlatformTarget.youtube => 'YouTube',
    SocialPlatformTarget.instagram => 'Instagram',
    SocialPlatformTarget.podcast => 'Podcast',
  };
}

enum RateUnit {
  perVideo,
  perReel,
  perCreator,
  perCampaign,
  totalBudget,
  unknown,
}

extension RateUnitX on RateUnit {
  String get apiValue => switch (this) {
    RateUnit.perVideo => 'PER_VIDEO',
    RateUnit.perReel => 'PER_REEL',
    RateUnit.perCreator => 'PER_CREATOR',
    RateUnit.perCampaign => 'PER_CAMPAIGN',
    RateUnit.totalBudget => 'TOTAL_BUDGET',
    RateUnit.unknown => 'UNKNOWN',
  };

  String get displayLabel => switch (this) {
    RateUnit.perVideo => 'Per video',
    RateUnit.perReel => 'Per reel',
    RateUnit.perCreator => 'Per creator',
    RateUnit.perCampaign => 'Per campaign',
    RateUnit.totalBudget => 'Total budget',
    RateUnit.unknown => 'Starting rate',
  };

  bool get isPerDeliverableOrCreator =>
      this == RateUnit.perVideo ||
      this == RateUnit.perReel ||
      this == RateUnit.perCreator;
}

enum MatchSearchPhase {
  idle,
  parsing,
  clarificationRequired,
  loading,
  success,
  partialResults,
  empty,
  error,
  offline,
}

enum MatchSortOption {
  bestMatch,
  audienceClosest,
  priceLowToHigh,
  priceHighToLow,
  ratingHighToLow,
}

extension MatchSortOptionX on MatchSortOption {
  String get label => switch (this) {
    MatchSortOption.bestMatch => 'Best match',
    MatchSortOption.audienceClosest => 'Audience fit',
    MatchSortOption.priceLowToHigh => 'Price ↑',
    MatchSortOption.priceHighToLow => 'Price ↓',
    MatchSortOption.ratingHighToLow => 'Rating',
  };
}

@immutable
class AudiencePreference {
  final int? target;
  final int? min;
  final int? max;
  final AudienceMode mode;
  final double toleranceRatio;
  final RequirementLevel level;

  const AudiencePreference({
    this.target,
    this.min,
    this.max,
    this.mode = AudienceMode.approximate,
    this.toleranceRatio = 0.20,
    this.level = RequirementLevel.preferred,
  });

  bool get hasValue => target != null || min != null || max != null;

  int? get effectiveMin {
    if (min != null) return min;
    if (target == null) return null;
    if (mode == AudienceMode.exact) return target;
    if (mode == AudienceMode.approximate) {
      return (target! * (1.0 - toleranceRatio)).round();
    }
    return null;
  }

  int? get effectiveMax {
    if (max != null) return max;
    if (target == null) return null;
    if (mode == AudienceMode.exact) return target;
    if (mode == AudienceMode.approximate) {
      return (target! * (1.0 + toleranceRatio)).round();
    }
    return null;
  }

  String get chipLabel {
    String fmt(int n) {
      if (n >= 1000000) {
        final v = n / 1000000;
        return '${v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toStringAsFixed(1)}M';
      }
      if (n >= 1000) {
        final v = n / 1000;
        return '${v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toStringAsFixed(1)}K';
      }
      return '$n';
    }

    return switch (mode) {
      AudienceMode.approximate => 'Around ${fmt(target ?? 0)}',
      AudienceMode.minimum => '${fmt(min ?? target ?? 0)}+ audience',
      AudienceMode.maximum => 'Under ${fmt(max ?? target ?? 0)}',
      AudienceMode.range => '${fmt(min ?? 0)}–${fmt(max ?? 0)}',
      AudienceMode.exact => 'Exact ${fmt(target ?? 0)}',
    };
  }

  AudiencePreference copyWith({
    int? target,
    bool clearTarget = false,
    int? min,
    bool clearMin = false,
    int? max,
    bool clearMax = false,
    AudienceMode? mode,
    double? toleranceRatio,
    RequirementLevel? level,
  }) {
    return AudiencePreference(
      target: clearTarget ? null : (target ?? this.target),
      min: clearMin ? null : (min ?? this.min),
      max: clearMax ? null : (max ?? this.max),
      mode: mode ?? this.mode,
      toleranceRatio: toleranceRatio ?? this.toleranceRatio,
      level: level ?? this.level,
    );
  }

  Map<String, dynamic> toJson() => {
    if (target != null) 'target': target,
    if (min != null) 'min': min,
    if (max != null) 'max': max,
    'mode': mode.name,
    'toleranceRatio': toleranceRatio,
    'level': level.name,
  };

  factory AudiencePreference.fromJson(Map<String, dynamic> json) {
    return AudiencePreference(
      target: (json['target'] as num?)?.toInt(),
      min: (json['min'] as num?)?.toInt(),
      max: (json['max'] as num?)?.toInt(),
      mode: AudienceMode.values.firstWhere(
        (m) => m.name == json['mode'],
        orElse: () => AudienceMode.approximate,
      ),
      toleranceRatio: (json['toleranceRatio'] as num?)?.toDouble() ?? 0.20,
      level: json['level'] == 'required'
          ? RequirementLevel.required
          : RequirementLevel.preferred,
    );
  }
}

@immutable
class BudgetPreference {
  final int? minAmount;
  final int? maxAmount;
  final String currency;
  final RateUnit unit;
  final RequirementLevel level;
  final bool needsUnitClarification;

  const BudgetPreference({
    this.minAmount,
    this.maxAmount,
    this.currency = 'INR',
    this.unit = RateUnit.unknown,
    this.level = RequirementLevel.required,
    this.needsUnitClarification = false,
  });

  bool get hasValue => minAmount != null || maxAmount != null;

  bool get canCompareWithStartingRate =>
      currency.toUpperCase() == 'INR' &&
      (unit.isPerDeliverableOrCreator || !needsUnitClarification);

  String get chipLabel {
    String fmt(int n) {
      if (n >= 1000 && n % 1000 == 0) return '₹${n ~/ 1000}K';
      return '₹$n';
    }

    final suffix = switch (unit) {
      RateUnit.perReel => ' / reel',
      RateUnit.perVideo => ' / video',
      RateUnit.perCreator => ' / creator',
      RateUnit.perCampaign => ' / campaign',
      RateUnit.totalBudget => ' total',
      RateUnit.unknown => '',
    };

    if (minAmount != null && maxAmount != null) {
      return '${fmt(minAmount!)}–${fmt(maxAmount!)}$suffix';
    }
    if (maxAmount != null) {
      return 'Under ${fmt(maxAmount!)}$suffix';
    }
    if (minAmount != null) {
      return 'From ${fmt(minAmount!)}$suffix';
    }
    return 'Budget';
  }

  BudgetPreference copyWith({
    int? minAmount,
    bool clearMin = false,
    int? maxAmount,
    bool clearMax = false,
    String? currency,
    RateUnit? unit,
    RequirementLevel? level,
    bool? needsUnitClarification,
  }) {
    return BudgetPreference(
      minAmount: clearMin ? null : (minAmount ?? this.minAmount),
      maxAmount: clearMax ? null : (maxAmount ?? this.maxAmount),
      currency: currency ?? this.currency,
      unit: unit ?? this.unit,
      level: level ?? this.level,
      needsUnitClarification:
          needsUnitClarification ?? this.needsUnitClarification,
    );
  }

  Map<String, dynamic> toJson() => {
    if (minAmount != null) 'minAmount': minAmount,
    if (maxAmount != null) 'maxAmount': maxAmount,
    'currency': currency,
    'unit': unit.apiValue,
    'level': level.name,
    'needsUnitClarification': needsUnitClarification,
  };

  factory BudgetPreference.fromJson(Map<String, dynamic> json) {
    return BudgetPreference(
      minAmount: (json['minAmount'] as num?)?.toInt(),
      maxAmount: (json['maxAmount'] as num?)?.toInt(),
      currency: json['currency'] as String? ?? 'INR',
      unit: RateUnit.values.firstWhere(
        (u) => u.apiValue == json['unit'],
        orElse: () => RateUnit.unknown,
      ),
      level: json['level'] == 'preferred'
          ? RequirementLevel.preferred
          : RequirementLevel.required,
      needsUnitClarification: json['needsUnitClarification'] as bool? ?? false,
    );
  }
}

@immutable
class RequirementChipItem {
  final String id;
  final String label;
  final RequirementLevel level;
  final bool supportedByApi;

  const RequirementChipItem({
    required this.id,
    required this.label,
    required this.level,
    this.supportedByApi = true,
  });
}

@immutable
class SearchRequirements {
  final int resultCount;
  final String role; // CREATOR | PROFESSIONAL | PODCASTER | ALL
  final RequirementLevel roleLevel;
  final String? category;
  final String? categoryId;
  final RequirementLevel categoryLevel;
  final String? city;
  final RequirementLevel cityLevel;
  final bool isRemote;
  final List<SocialPlatformTarget> platforms;
  final RequirementLevel platformLevel;
  final AudiencePreference? audience;
  final BudgetPreference? budget;
  final List<String> contentKeywords;
  final bool requireVerified;
  final bool requirePortfolio;
  final double? minRating;
  final bool requireAvailableNow;
  final List<String> excludedTerms;

  const SearchRequirements({
    this.resultCount = 6,
    this.role = 'CREATOR',
    this.roleLevel = RequirementLevel.preferred,
    this.category,
    this.categoryId,
    this.categoryLevel = RequirementLevel.required,
    this.city,
    this.cityLevel = RequirementLevel.preferred,
    this.isRemote = false,
    this.platforms = const [],
    this.platformLevel = RequirementLevel.required,
    this.audience,
    this.budget,
    this.contentKeywords = const [],
    this.requireVerified = false,
    this.requirePortfolio = false,
    this.minRating,
    this.requireAvailableNow = false,
    this.excludedTerms = const [],
  });

  List<RequirementChipItem> toChips() {
    final chips = <RequirementChipItem>[];
    if (role != 'CREATOR' && role != 'ALL') {
      chips.add(
        RequirementChipItem(
          id: 'role',
          label: role == 'PODCASTER' ? 'Podcasters' : 'Production Pros',
          level: roleLevel,
        ),
      );
    }
    if (category != null && category!.isNotEmpty) {
      chips.add(
        RequirementChipItem(
          id: 'category',
          label: category!,
          level: categoryLevel,
        ),
      );
    }
    if (isRemote) {
      chips.add(
        const RequirementChipItem(
          id: 'remote',
          label: 'Remote / Anywhere',
          level: RequirementLevel.preferred,
          supportedByApi: false,
        ),
      );
    } else if (city != null && city!.isNotEmpty) {
      final prefix = cityLevel == RequirementLevel.preferred ? 'Near ' : '';
      chips.add(
        RequirementChipItem(
          id: 'city',
          label: '$prefix$city',
          level: cityLevel,
        ),
      );
    }
    if (platforms.isNotEmpty) {
      chips.add(
        RequirementChipItem(
          id: 'platform',
          label: platforms.map((p) => p.displayName).join(' + '),
          level: platformLevel,
          supportedByApi: false,
        ),
      );
    }
    if (audience != null && audience!.hasValue) {
      chips.add(
        RequirementChipItem(
          id: 'audience',
          label: audience!.chipLabel,
          level: audience!.level,
          supportedByApi: false,
        ),
      );
    }
    if (budget != null && budget!.hasValue) {
      chips.add(
        RequirementChipItem(
          id: 'budget',
          label: budget!.chipLabel,
          level: budget!.level,
        ),
      );
    }
    if (requirePortfolio) {
      chips.add(
        const RequirementChipItem(
          id: 'portfolio',
          label: 'With Portfolio',
          level: RequirementLevel.required,
          supportedByApi: false,
        ),
      );
    }
    if (requireVerified) {
      chips.add(
        const RequirementChipItem(
          id: 'verified',
          label: 'Verified Only',
          level: RequirementLevel.required,
        ),
      );
    }
    if (minRating != null && minRating! > 0) {
      chips.add(
        RequirementChipItem(
          id: 'rating',
          label: '${minRating!.toStringAsFixed(1)}★+ Rating',
          level: RequirementLevel.required,
          supportedByApi: false,
        ),
      );
    }
    for (final kw in contentKeywords.take(2)) {
      chips.add(
        RequirementChipItem(
          id: 'kw:$kw',
          label: kw,
          level: RequirementLevel.preferred,
          supportedByApi: false,
        ),
      );
    }
    chips.add(
      RequirementChipItem(
        id: 'count',
        label: '$resultCount creators',
        level: RequirementLevel.preferred,
      ),
    );
    return chips;
  }

  SearchRequirements copyWith({
    int? resultCount,
    String? role,
    RequirementLevel? roleLevel,
    String? category,
    bool clearCategory = false,
    String? categoryId,
    bool clearCategoryId = false,
    RequirementLevel? categoryLevel,
    String? city,
    bool clearCity = false,
    RequirementLevel? cityLevel,
    bool? isRemote,
    List<SocialPlatformTarget>? platforms,
    RequirementLevel? platformLevel,
    AudiencePreference? audience,
    bool clearAudience = false,
    BudgetPreference? budget,
    bool clearBudget = false,
    List<String>? contentKeywords,
    bool? requireVerified,
    bool? requirePortfolio,
    double? minRating,
    bool clearMinRating = false,
    bool? requireAvailableNow,
    List<String>? excludedTerms,
  }) {
    return SearchRequirements(
      resultCount: resultCount ?? this.resultCount,
      role: role ?? this.role,
      roleLevel: roleLevel ?? this.roleLevel,
      category: clearCategory ? null : (category ?? this.category),
      categoryId: clearCategoryId ? null : (categoryId ?? this.categoryId),
      categoryLevel: categoryLevel ?? this.categoryLevel,
      city: clearCity ? null : (city ?? this.city),
      cityLevel: cityLevel ?? this.cityLevel,
      isRemote: isRemote ?? this.isRemote,
      platforms: platforms ?? this.platforms,
      platformLevel: platformLevel ?? this.platformLevel,
      audience: clearAudience ? null : (audience ?? this.audience),
      budget: clearBudget ? null : (budget ?? this.budget),
      contentKeywords: contentKeywords ?? this.contentKeywords,
      requireVerified: requireVerified ?? this.requireVerified,
      requirePortfolio: requirePortfolio ?? this.requirePortfolio,
      minRating: clearMinRating ? null : (minRating ?? this.minRating),
      requireAvailableNow: requireAvailableNow ?? this.requireAvailableNow,
      excludedTerms: excludedTerms ?? this.excludedTerms,
    );
  }

  Map<String, dynamic> toJson() => {
    'resultCount': resultCount,
    'role': role,
    'roleLevel': roleLevel.name,
    if (category != null) 'category': category,
    if (categoryId != null) 'categoryId': categoryId,
    'categoryLevel': categoryLevel.name,
    if (city != null) 'city': city,
    'cityLevel': cityLevel.name,
    'isRemote': isRemote,
    'platforms': platforms.map((p) => p.apiValue).toList(),
    'platformLevel': platformLevel.name,
    if (audience != null) 'audience': audience!.toJson(),
    if (budget != null) 'budget': budget!.toJson(),
    'contentKeywords': contentKeywords,
    'requireVerified': requireVerified,
    'requirePortfolio': requirePortfolio,
    if (minRating != null) 'minRating': minRating,
    'requireAvailableNow': requireAvailableNow,
    'excludedTerms': excludedTerms,
  };

  factory SearchRequirements.fromJson(Map<String, dynamic> json) {
    return SearchRequirements(
      resultCount: (json['resultCount'] as num?)?.toInt() ?? 6,
      role: (json['role'] as String?) ?? 'CREATOR',
      roleLevel: json['roleLevel'] == 'required'
          ? RequirementLevel.required
          : RequirementLevel.preferred,
      category: json['category'] as String?,
      categoryId: json['categoryId'] as String?,
      categoryLevel: json['categoryLevel'] == 'preferred'
          ? RequirementLevel.preferred
          : RequirementLevel.required,
      city: json['city'] as String?,
      cityLevel: json['cityLevel'] == 'required'
          ? RequirementLevel.required
          : RequirementLevel.preferred,
      isRemote: json['isRemote'] as bool? ?? false,
      platforms: (json['platforms'] as List? ?? const [])
          .map(
            (p) => SocialPlatformTarget.values.firstWhere(
              (v) => v.apiValue == p.toString().toUpperCase(),
              orElse: () => SocialPlatformTarget.youtube,
            ),
          )
          .toList(),
      platformLevel: json['platformLevel'] == 'preferred'
          ? RequirementLevel.preferred
          : RequirementLevel.required,
      audience: json['audience'] is Map
          ? AudiencePreference.fromJson(
              Map<String, dynamic>.from(json['audience'] as Map),
            )
          : null,
      budget: json['budget'] is Map
          ? BudgetPreference.fromJson(
              Map<String, dynamic>.from(json['budget'] as Map),
            )
          : null,
      contentKeywords: (json['contentKeywords'] as List? ?? const [])
          .map((e) => e.toString())
          .toList(),
      requireVerified: json['requireVerified'] as bool? ?? false,
      requirePortfolio: json['requirePortfolio'] as bool? ?? false,
      minRating: (json['minRating'] as num?)?.toDouble(),
      requireAvailableNow: json['requireAvailableNow'] as bool? ?? false,
      excludedTerms: (json['excludedTerms'] as List? ?? const [])
          .map((e) => e.toString())
          .toList(),
    );
  }
}

@immutable
class ParsedQuery {
  final String rawPrompt;
  final SearchRequirements requirements;
  final List<RequirementChipItem> requiredFilters;
  final List<RequirementChipItem> preferredFilters;
  final List<String> unresolvedTerms;
  final List<String> unsupportedRequirements;
  final List<String> clarificationQuestions;
  final String? validationError;

  const ParsedQuery({
    required this.rawPrompt,
    required this.requirements,
    this.requiredFilters = const [],
    this.preferredFilters = const [],
    this.unresolvedTerms = const [],
    this.unsupportedRequirements = const [],
    this.clarificationQuestions = const [],
    this.validationError,
  });

  bool get needsClarification =>
      validationError != null || clarificationQuestions.isNotEmpty;
}

@immutable
class DiscoveryQuery {
  final String? role;
  final String? category;
  final String? city;
  final bool? verifiedOnly;
  final int? minRate;
  final int? maxRate;
  final int limit;
  final List<String> localOnlyConstraints;
  final List<String> unsupportedConstraints;

  const DiscoveryQuery({
    this.role,
    this.category,
    this.city,
    this.verifiedOnly,
    this.minRate,
    this.maxRate,
    this.limit = 50,
    this.localOnlyConstraints = const [],
    this.unsupportedConstraints = const [],
  });

  Map<String, dynamic> toQueryParameters() {
    return {
      if (role != null && role!.trim().isNotEmpty) 'role': role!.trim(),
      if (category != null && category!.trim().isNotEmpty)
        'category': category!.trim(),
      if (city != null && city!.trim().isNotEmpty) 'city': city!.trim(),
      if (verifiedOnly == true) 'verifiedOnly': true,
      if (minRate != null && minRate! >= 0) 'minRate': minRate,
      if (maxRate != null && maxRate! >= 0) 'maxRate': maxRate,
      'limit': limit.clamp(1, 50),
    };
  }
}
