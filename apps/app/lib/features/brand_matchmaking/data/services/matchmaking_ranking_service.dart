import '../../../discovery/domain/entities/discovery_entities.dart';
import '../../domain/entities/creator_match.dart';
import '../../domain/entities/search_requirements.dart';

class RankedMatchOutput {
  final List<CreatorMatch> primaryMatches;
  final List<CreatorMatch> potentialMatches;
  final bool relaxedFallbackUsed;

  const RankedMatchOutput({
    this.primaryMatches = const [],
    this.potentialMatches = const [],
    this.relaxedFallbackUsed = false,
  });

  List<CreatorMatch> get combined => [...primaryMatches, ...potentialMatches];
}

class MatchmakingRankingService {
  MatchmakingRankingService._();

  static const Map<String, List<String>> _ncrClusters = {
    'greater noida': ['greater noida', 'noida', 'delhi', 'delhi ncr', 'new delhi', 'ghaziabad', 'gurugram', 'gurgaon', 'faridabad'],
    'noida': ['noida', 'greater noida', 'delhi', 'delhi ncr', 'new delhi', 'ghaziabad'],
    'delhi': ['delhi', 'new delhi', 'delhi ncr', 'noida', 'greater noida', 'gurugram', 'gurgaon', 'ghaziabad', 'faridabad'],
    'new delhi': ['new delhi', 'delhi', 'delhi ncr', 'noida', 'gurugram'],
    'gurugram': ['gurugram', 'gurgaon', 'delhi', 'delhi ncr', 'new delhi', 'faridabad'],
    'mumbai': ['mumbai', 'navi mumbai', 'thane', 'pune'],
    'bengaluru': ['bengaluru', 'bangalore', 'mysuru'],
  };

  /// Deterministically scores and ranks real backend candidates against [req].
  /// Never invents missing follower counts, ratings, or pricing.
  static RankedMatchOutput rank({
    required List<ProfileCardModel> cards,
    required Map<String, PublicProfileModel> enrichedProfiles,
    required SearchRequirements req,
    MatchSortOption sortBy = MatchSortOption.bestMatch,
  }) {
    final primary = <CreatorMatch>[];
    final potential = <CreatorMatch>[];

    for (final card in cards) {
      final uid = card.effectiveUserId;
      final detail = enrichedProfiles[uid] ?? enrichedProfiles[card.id];
      final scored = _scoreCandidate(card: card, detail: detail, req: req);
      if (scored == null) continue;
      if (scored.isConfirmedMatch) {
        primary.add(scored);
      } else {
        potential.add(scored);
      }
    }

    _sortList(primary, sortBy);
    _sortList(potential, sortBy);

    // If strict primary count is less than requested and potential matches exist,
    // allow showing potential matches transparently under a separate section.
    final bool relaxed = primary.length < req.resultCount && potential.isNotEmpty;

    return RankedMatchOutput(
      primaryMatches: primary.take(req.resultCount).toList(),
      potentialMatches: potential.take(req.resultCount).toList(),
      relaxedFallbackUsed: relaxed,
    );
  }

  static void _sortList(List<CreatorMatch> list, MatchSortOption sortBy) {
    list.sort((a, b) {
      switch (sortBy) {
        case MatchSortOption.bestMatch:
          return b.suitabilityScore.compareTo(a.suitabilityScore);
        case MatchSortOption.audienceClosest:
          final diffA = a.targetAudienceDifference ?? 1 << 30;
          final diffB = b.targetAudienceDifference ?? 1 << 30;
          final cmp = diffA.compareTo(diffB);
          return cmp != 0
              ? cmp
              : b.suitabilityScore.compareTo(a.suitabilityScore);
        case MatchSortOption.priceLowToHigh:
          final pA = a.priceInfo.amountInr ?? 1 << 30;
          final pB = b.priceInfo.amountInr ?? 1 << 30;
          final cmp = pA.compareTo(pB);
          return cmp != 0
              ? cmp
              : b.suitabilityScore.compareTo(a.suitabilityScore);
        case MatchSortOption.priceHighToLow:
          final pA = a.priceInfo.amountInr ?? -1;
          final pB = b.priceInfo.amountInr ?? -1;
          final cmp = pB.compareTo(pA);
          return cmp != 0
              ? cmp
              : b.suitabilityScore.compareTo(a.suitabilityScore);
        case MatchSortOption.ratingHighToLow:
          final rA = a.rating ?? -1;
          final rB = b.rating ?? -1;
          final cmp = rB.compareTo(rA);
          return cmp != 0
              ? cmp
              : b.suitabilityScore.compareTo(a.suitabilityScore);
      }
    });
  }

  static CreatorMatch? _scoreCandidate({
    required ProfileCardModel card,
    required PublicProfileModel? detail,
    required SearchRequirements req,
  }) {
    final name = card.name.isNotEmpty
        ? card.name
        : (detail?.name ?? 'Creator');
    final handle = card.handle.isNotEmpty
        ? card.handle
        : (detail?.handle ?? '');
    final avatarUrl = card.avatarUrl.isNotEmpty
        ? card.avatarUrl
        : (detail?.avatarUrl ?? '');
    final city = card.city.isNotEmpty ? card.city : (detail?.city ?? '');
    final category = card.niche.isNotEmpty
        ? card.niche
        : (detail?.tagline ?? '');
    final bio = (detail?.bio.isNotEmpty == true) ? detail!.bio : card.bio;
    final skills = <String>{
      ...card.deliverableTags,
      ...?detail?.deliverableTags,
    }.toList();
    final isVerified = card.isVerified || (detail?.isVerified ?? false);
    final isAvailable = card.isAvailable || (detail?.isAvailable ?? false);
    final double? rating = (detail?.rating ?? card.rating) > 0
        ? (detail?.rating ?? card.rating)
        : null;
    final int reviewCount =
        (detail?.reviewCount ?? 0) > 0 ? detail!.reviewCount : card.reviewCount;
    final int portfolioCount = (detail?.portfolioItems.length ?? 0) > 0
        ? detail!.portfolioItems.length
        : card.portfolioThumbnails.length;

    // Extract social links cleanly WITHOUT fabricating followers
    final metrics = _extractAudienceMetrics(card: card, detail: detail);

    // Extract price cleanly WITHOUT inventing fallback pricing
    final effectiveRate = card.startingRate > 0
        ? card.startingRate
        : _parseRateFromString(detail?.ratePerDeliverable ?? '');
    final priceInfo = PriceInfo(
      amountInr: effectiveRate > 0 ? effectiveRate : null,
      currency: 'INR',
      unit: req.budget?.unit ?? RateUnit.unknown,
      rawLabel: detail?.ratePerDeliverable ?? '',
    );

    // Exclude verified / portfolio / minimum rating hard filters if checked
    if (req.requireVerified && !isVerified) return null;
    if (req.requirePortfolio && portfolioCount == 0 && detail != null) {
      return null;
    }
    if (req.minRating != null &&
        req.minRating! > 0 &&
        rating != null &&
        rating < req.minRating!) {
      return null;
    }

    var earnedWeight = 0.0;
    var availableWeight = 0.0;
    var confirmedMatch = true;
    final reasons = <MatchReasonItem>[];
    final tradeoffs = <MatchReasonItem>[];
    final positiveChips = <String>[];

    // 1. Category / Niche (30)
    if (req.category != null && req.category!.isNotEmpty) {
      availableWeight += 30;
      final hay = '$category $bio ${skills.join(' ')}'.toLowerCase();
      final targetCat = req.category!.toLowerCase();
      final kwHits = req.contentKeywords
          .where((k) => hay.contains(k.toLowerCase()))
          .toList();
      if (category.toLowerCase().contains(targetCat) || hay.contains(targetCat)) {
        earnedWeight += 30;
        reasons.add(MatchReasonItem(label: '$category creator matches brief niche'));
        positiveChips.add('${req.category} fit');
      } else if (kwHits.isNotEmpty) {
        earnedWeight += 21;
        reasons.add(
          MatchReasonItem(label: 'Content overlaps (${kwHits.join(', ')})'),
        );
        positiveChips.add(kwHits.first);
      } else if (req.categoryLevel == RequirementLevel.required) {
        confirmedMatch = false;
        tradeoffs.add(
          MatchReasonItem(
            label: category.isNotEmpty
                ? 'Primary niche is $category instead of ${req.category}'
                : 'Category not listed on profile',
            isTradeoff: true,
            isConfirmed: false,
          ),
        );
      } else {
        earnedWeight += 8;
      }
    }

    // 2. Platform & Deliverables (20)
    if (req.platforms.isNotEmpty) {
      availableWeight += 20;
      final matchedPlatforms = <SocialPlatformTarget>[];
      final missingPlatforms = <SocialPlatformTarget>[];
      final skillText = '$bio ${skills.join(' ')} $category'.toLowerCase();

      for (final p in req.platforms) {
        final hasLink = metrics.any((m) => m.platform == p);
        final hasBioSkillCue = switch (p) {
          SocialPlatformTarget.youtube =>
            skillText.contains('youtube') || skillText.contains('yt'),
          SocialPlatformTarget.instagram =>
            skillText.contains('instagram') || skillText.contains('reels'),
          SocialPlatformTarget.podcast =>
            skillText.contains('podcast') || skillText.contains('spotify'),
        };
        if (hasLink || hasBioSkillCue) {
          matchedPlatforms.add(p);
        } else {
          missingPlatforms.add(p);
        }
      }

      if (matchedPlatforms.length == req.platforms.length) {
        earnedWeight += 20;
        reasons.add(
          MatchReasonItem(
            label:
                'Active on ${matchedPlatforms.map((p) => p.displayName).join(' & ')}',
          ),
        );
        positiveChips.add(matchedPlatforms.first.displayName);
      } else if (matchedPlatforms.isNotEmpty) {
        earnedWeight += 12;
        reasons.add(
          MatchReasonItem(
            label: 'Active on ${matchedPlatforms.first.displayName}',
          ),
        );
        tradeoffs.add(
          MatchReasonItem(
            label:
                'No linked ${missingPlatforms.map((p) => p.displayName).join(', ')} account confirmed',
            isTradeoff: true,
            isConfirmed: false,
          ),
        );
        if (req.platformLevel == RequirementLevel.required) {
          confirmedMatch = false;
        }
      } else if (detail == null) {
        // Profile detail hasn't been fetched yet -> potential match needing confirmation
        availableWeight -= 20;
        confirmedMatch = false;
        tradeoffs.add(
          const MatchReasonItem(
            label: 'Social platform links pending confirmation',
            isTradeoff: true,
            isConfirmed: false,
          ),
        );
      } else {
        confirmedMatch = false;
        tradeoffs.add(
          MatchReasonItem(
            label:
                'No ${req.platforms.map((p) => p.displayName).join('/')} link added on profile',
            isTradeoff: true,
            isConfirmed: false,
          ),
        );
      }
    }

    // 3. Location Proximity (15)
    if (!req.isRemote && req.city != null && req.city!.isNotEmpty) {
      availableWeight += 15;
      final cLower = city.trim().toLowerCase();
      final tLower = req.city!.trim().toLowerCase();
      if (cLower == tLower || cLower.contains(tLower)) {
        earnedWeight += 15;
        reasons.add(MatchReasonItem(label: 'Based in $city'));
        positiveChips.add(city);
      } else if (_isSameRegion(tLower, cLower)) {
        earnedWeight += 11;
        reasons.add(
          MatchReasonItem(label: 'Nearby in $city (${req.city} region)'),
        );
        positiveChips.add('Near ${req.city}');
        if (req.cityLevel == RequirementLevel.required) {
          tradeoffs.add(
            MatchReasonItem(
              label: 'Located in $city (near ${req.city})',
              isTradeoff: true,
            ),
          );
        }
      } else if (cLower.isEmpty) {
        confirmedMatch = false;
        tradeoffs.add(
          const MatchReasonItem(
            label: 'City not provided on profile',
            isTradeoff: true,
            isConfirmed: false,
          ),
        );
      } else {
        if (req.cityLevel == RequirementLevel.required) {
          confirmedMatch = false;
        }
        tradeoffs.add(
          MatchReasonItem(
            label: 'Based in $city rather than ${req.city}',
            isTradeoff: true,
          ),
        );
      }
    }

    // 4. Audience Fit (15)
    int? audienceDiff;
    if (req.audience != null && req.audience!.hasValue) {
      int? candidateCount;
      for (final p in req.platforms) {
        final metric = metrics.where((m) => m.platform == p && m.isKnown).firstOrNull;
        if (metric != null) {
          candidateCount = metric.count;
          break;
        }
      }
      candidateCount ??= metrics.where((m) => m.isKnown).firstOrNull?.count;

      if (candidateCount != null && candidateCount > 0) {
        availableWeight += 15;
        final target = req.audience!.target ??
            req.audience!.min ??
            req.audience!.max ??
            candidateCount;
        audienceDiff = (candidateCount - target).abs();

        final effMin = req.audience!.effectiveMin;
        final effMax = req.audience!.effectiveMax;
        final inRange =
            (effMin == null || candidateCount >= effMin) &&
            (effMax == null || candidateCount <= effMax);

        if (inRange) {
          earnedWeight += 15;
          reasons.add(
            MatchReasonItem(
              label:
                  'Audience fits ${req.audience!.chipLabel.toLowerCase()} target',
            ),
          );
          positiveChips.add('Audience fit');
        } else {
          final ratioDiff = target > 0 ? audienceDiff / target : 1.0;
          if (req.audience!.level == RequirementLevel.preferred &&
              ratioDiff <= 0.65) {
            earnedWeight += 8;
            tradeoffs.add(
              MatchReasonItem(
                label:
                    'Audience is slightly outside ${req.audience!.chipLabel.toLowerCase()}',
                isTradeoff: true,
              ),
            );
          } else {
            if (req.audience!.level == RequirementLevel.required) {
              confirmedMatch = false;
            }
            tradeoffs.add(
              MatchReasonItem(
                label:
                    'Audience differs from ${req.audience!.chipLabel.toLowerCase()}',
                isTradeoff: true,
              ),
            );
          }
        }
      } else {
        confirmedMatch = false;
        tradeoffs.add(
          const MatchReasonItem(
            label: 'Follower/subscriber count not verified on backend',
            isTradeoff: true,
            isConfirmed: false,
          ),
        );
      }
    }

    // 5. Price / Budget Fit (10)
    if (req.budget != null &&
        req.budget!.hasValue &&
        req.budget!.canCompareWithStartingRate) {
      if (priceInfo.isKnown) {
        availableWeight += 10;
        final rate = priceInfo.amountInr!;
        final cap = req.budget!.unit == RateUnit.totalBudget && req.resultCount > 1 && req.budget!.maxAmount != null
            ? (req.budget!.maxAmount! / req.resultCount).round()
            : req.budget!.maxAmount;
        final minAllowed = req.budget!.minAmount;
        final fitsMax = cap == null || rate <= cap;
        final fitsMin = minAllowed == null || rate >= minAllowed;

        if (fitsMax && fitsMin) {
          earnedWeight += 10;
          reasons.add(
            MatchReasonItem(
              label: 'Starting rate ${priceInfo.displayLabel} fits budget',
            ),
          );
          positiveChips.add('Within budget');
        } else if (cap != null && rate <= (cap * 1.15).round()) {
          earnedWeight += 4;
          tradeoffs.add(
            MatchReasonItem(
              label: 'Starting rate (₹$rate) slightly above ₹$cap target',
              isTradeoff: true,
            ),
          );
        } else {
          if (req.budget!.level == RequirementLevel.required) {
            confirmedMatch = false;
          }
          tradeoffs.add(
            MatchReasonItem(
              label: 'Listed starting rate is ${priceInfo.displayLabel}',
              isTradeoff: true,
            ),
          );
        }
      } else {
        confirmedMatch = false;
        tradeoffs.add(
          const MatchReasonItem(
            label: 'Starting rate not listed (quote required)',
            isTradeoff: true,
            isConfirmed: false,
          ),
        );
      }
    }

    // 6. Content, Portfolio, Verification, Rating (10)
    availableWeight += 10;
    var bonus = 0.0;
    if (isVerified) {
      bonus += 3.5;
      reasons.add(const MatchReasonItem(label: 'Verified CreatorConnect profile'));
    }
    if (portfolioCount > 0) {
      bonus += 3.0;
      reasons.add(
        MatchReasonItem(label: '$portfolioCount portfolio sample(s) available'),
      );
      if (positiveChips.length < 3) positiveChips.add('Portfolio');
    }
    if (rating != null && rating >= 4.0 && reviewCount > 0) {
      bonus += 3.5;
      reasons.add(
        MatchReasonItem(
          label: '${rating.toStringAsFixed(1)}★ from $reviewCount review(s)',
        ),
      );
    } else if (req.contentKeywords.isNotEmpty) {
      final hay = '$bio ${skills.join(' ')} $category'.toLowerCase();
      final hit = req.contentKeywords.any((k) => hay.contains(k.toLowerCase()));
      if (hit) bonus += 3.0;
    }
    earnedWeight += bonus.clamp(0.0, 10.0);

    final score = availableWeight > 0
        ? ((earnedWeight / availableWeight) * 100.0).clamp(0.0, 99.0)
        : 60.0;

    final tier = !confirmedMatch
        ? 'Potential Match'
        : score >= 82
            ? 'Top Match'
            : score >= 64
                ? 'Strong Match'
                : 'Good Match';

    if (reasons.isEmpty) {
      reasons.add(
        MatchReasonItem(
          label: category.isNotEmpty
              ? '$category creator in CreatorConnect directory'
              : 'Listed creator profile',
        ),
      );
    }

    return CreatorMatch(
      profileId: card.id.isNotEmpty ? card.id : card.effectiveUserId,
      userId: card.effectiveUserId,
      name: name,
      handle: handle,
      avatarUrl: avatarUrl,
      isVerified: isVerified,
      role: card.role.isNotEmpty ? card.role : (detail?.role ?? 'CREATOR'),
      category: category,
      city: city,
      bio: bio,
      skills: skills,
      audienceMetrics: metrics,
      priceInfo: priceInfo,
      rating: rating,
      reviewCount: reviewCount,
      collabsCompleted: detail?.collabsCompleted ?? 0,
      portfolioCount: portfolioCount,
      isAvailable: isAvailable,
      suitabilityScore: double.parse(score.toStringAsFixed(1)),
      matchTier: tier,
      reasons: reasons,
      tradeoffs: tradeoffs,
      positiveChips: positiveChips.take(3).toList(),
      isConfirmedMatch: confirmedMatch,
      detailEnriched: detail != null,
      targetAudienceDifference: audienceDiff,
    );
  }

  static bool _isSameRegion(String targetCityLower, String candidateCityLower) {
    if (targetCityLower.isEmpty || candidateCityLower.isEmpty) return false;
    for (final entry in _ncrClusters.entries) {
      if (targetCityLower.contains(entry.key) || entry.key.contains(targetCityLower)) {
        return entry.value.any((c) => candidateCityLower.contains(c));
      }
    }
    return false;
  }

  static List<AudienceMetric> _extractAudienceMetrics({
    required ProfileCardModel card,
    required PublicProfileModel? detail,
  }) {
    final metrics = <AudienceMetric>[];
    final seen = <SocialPlatformTarget>{};

    if (detail != null && detail.socialLinks.isNotEmpty) {
      for (final raw in detail.socialLinks) {
        final platRaw = (raw['platform'] ?? '').toString().toUpperCase();
        SocialPlatformTarget? plat;
        if (platRaw.contains('YOUTUBE')) {
          plat = SocialPlatformTarget.youtube;
        } else if (platRaw.contains('INSTAGRAM')) {
          plat = SocialPlatformTarget.instagram;
        } else if (platRaw.contains('PODCAST') || platRaw.contains('SPOTIFY')) {
          plat = SocialPlatformTarget.podcast;
        }
        if (plat == null || seen.contains(plat)) continue;
        seen.add(plat);

        final countVal = (raw['followersCount'] as num?)?.toInt() ??
            (raw['subscriberCount'] as num?)?.toInt();
        final fmt = (raw['followersFormatted'] ?? '').toString().trim();
        final hasRealCount = countVal != null && countVal > 0 && fmt != '0';
        metrics.add(
          AudienceMetric(
            platform: plat,
            count: hasRealCount ? countVal : null,
            formattedCount: hasRealCount ? fmt : '',
            isVerified: (raw['isVerified'] as bool?) ?? false,
            availability: hasRealCount
                ? MetricAvailability.known
                : MetricAvailability.unavailable,
            handle: (raw['handle'] ?? '').toString().trim(),
          ),
        );
      }
    }

    // Fallback card aggregate only when > 0
    if (metrics.isEmpty && card.followersCount > 0) {
      metrics.add(
        AudienceMetric(
          platform: SocialPlatformTarget.youtube,
          count: card.followersCount,
          formattedCount: card.followersFormatted.isNotEmpty
              ? card.followersFormatted
              : ProfileCardModel.formatFollowersCompact(card.followersCount),
          isVerified: card.isVerified,
          availability: MetricAvailability.known,
        ),
      );
    }

    return metrics;
  }

  static int _parseRateFromString(String raw) {
    if (raw.isEmpty) return 0;
    final digits = raw.replaceAll(RegExp(r'\D'), '');
    return int.tryParse(digits) ?? 0;
  }
}
