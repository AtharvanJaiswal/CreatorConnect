import '../../domain/entities/search_requirements.dart';

/// Translates [SearchRequirements] strictly into the backend-verified
/// `GET /api/v1/discover` parameter subset (`DiscoverQuerySchema` in
/// `packages/contracts/src/discovery.ts`).
///
/// Never sends unsupported backend filters (`platform`, `minFollowers`, `maxFollowers`,
/// `minRating`, or raw conversational prose as `q`), because `/api/v1/discover`
/// treats unknown or unsupported constraints silently or excludes partial candidates.
class DiscoveryQueryBuilder {
  DiscoveryQueryBuilder._();

  static DiscoveryQuery build(SearchRequirements req) {
    final localOnly = <String>[];
    final unsupported = <String>[];

    // 1. Role: /api/v1/discover maps ALL -> omits role filter; otherwise passes CREATOR / PROFESSIONAL / PODCASTER.
    final String? apiRole =
        req.role == 'ALL' ? null : req.role;

    // 2. City: ONLY pass `city` to `/api/v1/discover` when BOTH:
    //    - user explicitly selected/required that exact city (`cityLevel == RequirementLevel.required`), AND
    //    - `role` is CREATOR (because backend `where.creatorProfile = { locationCity }` overwrites non-creator queries
    //      and drops nearby NCR cities like Noida/Delhi when searching near Greater Noida).
    String? apiCity;
    if (!req.isRemote && req.city != null && req.city!.trim().isNotEmpty) {
      if (req.cityLevel == RequirementLevel.required &&
          (apiRole == null || apiRole == 'CREATOR')) {
        apiCity = req.city!.trim();
      } else {
        localOnly.add('Location preference (${req.city})');
      }
    } else if (req.isRemote) {
      localOnly.add('Remote / Pan-India preference');
    }

    // 3. Category: supported on `/api/v1/discover` as `category` substring filter on CreatorProfile primary category.
    //    Pass only if categoryLevel == required (otherwise keep wider candidate pool and rank by category weight).
    String? apiCategory;
    if (req.category != null && req.category!.trim().isNotEmpty) {
      if (req.categoryLevel == RequirementLevel.required) {
        apiCategory = req.category!.trim();
      } else {
        localOnly.add('Preferred category (${req.category})');
      }
    }

    // 4. Verified Only: enforced by `/api/v1/discover` when true.
    final bool? apiVerifiedOnly = req.requireVerified ? true : null;

    // 5. Budget / StartingRate (`minRate` / `maxRate` in rupees INR):
    //    Only pass to `/api/v1/discover` when currency is INR and unit is compatible with per-creator startingRate
    //    and not flagged ambiguous (`needsUnitClarification`).
    int? apiMinRate;
    int? apiMaxRate;
    if (req.budget != null && req.budget!.hasValue) {
      if (req.budget!.currency.toUpperCase() != 'INR') {
        unsupported.add('Non-INR budget currency conversion');
      } else if (req.budget!.unit == RateUnit.totalBudget &&
          req.resultCount > 1 &&
          req.budget!.maxAmount != null) {
        final perCreatorCap = (req.budget!.maxAmount! / req.resultCount).round();
        if (req.budget!.level == RequirementLevel.required) {
          apiMaxRate = perCreatorCap;
        }
        localOnly.add('Total budget divided across ${req.resultCount} creators (~₹$perCreatorCap each)');
      } else if (req.budget!.canCompareWithStartingRate &&
          req.budget!.level == RequirementLevel.required) {
        apiMinRate = req.budget!.minAmount;
        apiMaxRate = req.budget!.maxAmount;
      } else {
        localOnly.add('Budget preference (${req.budget!.chipLabel})');
      }
    }

    // 6. Client-ranked dimensions on loaded profiles / public-profile enrichment
    if (req.platforms.isNotEmpty) {
      localOnly.add(
        'Platforms (${req.platforms.map((p) => p.displayName).join(', ')})',
      );
    }
    if (req.audience != null && req.audience!.hasValue) {
      localOnly.add('Audience (${req.audience!.chipLabel})');
    }
    if (req.requirePortfolio) {
      localOnly.add('Portfolio availability');
    }
    if (req.minRating != null && req.minRating! > 0) {
      localOnly.add('Minimum rating (${req.minRating!.toStringAsFixed(1)}★)');
    }
    if (req.requireAvailableNow) {
      localOnly.add('Immediate availability');
    }
    if (req.contentKeywords.isNotEmpty) {
      localOnly.add('Topic keywords (${req.contentKeywords.join(', ')})');
    }

    return DiscoveryQuery(
      role: apiRole,
      category: apiCategory,
      city: apiCity,
      verifiedOnly: apiVerifiedOnly,
      minRate: apiMinRate,
      maxRate: apiMaxRate,
      limit: 50,
      localOnlyConstraints: localOnly,
      unsupportedConstraints: unsupported,
    );
  }
}
