import '../../domain/entities/search_requirements.dart';

class NaturalLanguageQueryParser {
  NaturalLanguageQueryParser._();

  static const Map<String, String> _categorySynonyms = {
    'tech': 'Technology',
    'technology': 'Technology',
    'smartphone': 'Technology',
    'smartphones': 'Technology',
    'phone': 'Technology',
    'phones': 'Technology',
    'mobile': 'Technology',
    'gadget': 'Technology',
    'gadgets': 'Technology',
    'laptop': 'Technology',
    'laptops': 'Technology',
    'electronics': 'Technology',
    'unboxing': 'Technology',
    'saas': 'Technology',
    'software': 'Technology',
    'coding': 'Technology',
    'ai': 'Technology',
    'fashion': 'Fashion',
    'apparel': 'Fashion',
    'clothing': 'Fashion',
    'streetwear': 'Fashion',
    'style': 'Fashion',
    'outfit': 'Fashion',
    'lookbook': 'Fashion',
    'beauty': 'Beauty',
    'makeup': 'Beauty',
    'skincare': 'Beauty',
    'cosmetics': 'Beauty',
    'grooming': 'Beauty',
    'food': 'Food',
    'culinary': 'Food',
    'recipe': 'Food',
    'recipes': 'Food',
    'restaurant': 'Food',
    'cafe': 'Food',
    'chef': 'Food',
    'fitness': 'Fitness',
    'gym': 'Fitness',
    'workout': 'Fitness',
    'yoga': 'Fitness',
    'wellness': 'Fitness',
    'health': 'Fitness',
    'nutrition': 'Fitness',
    'finance': 'Finance',
    'fintech': 'Finance',
    'investing': 'Finance',
    'investment': 'Finance',
    'stocks': 'Finance',
    'mutual funds': 'Finance',
    'crypto': 'Finance',
    'travel': 'Travel',
    'tourism': 'Travel',
    'hotel': 'Travel',
    'vacation': 'Travel',
    'gaming': 'Gaming',
    'gamer': 'Gaming',
    'esports': 'Gaming',
    'streamer': 'Gaming',
    'lifestyle': 'Lifestyle',
    'vlog': 'Lifestyle',
    'vlogs': 'Lifestyle',
    'vlogger': 'Lifestyle',
    'parenting': 'Lifestyle',
    'family': 'Lifestyle',
    'home decor': 'Lifestyle',
    'education': 'Education',
    'edtech': 'Education',
    'study': 'Education',
    'teacher': 'Education',
    'entertainment': 'Entertainment',
    'comedy': 'Entertainment',
    'music': 'Entertainment',
    'dance': 'Entertainment',
    'film': 'Entertainment',
  };

  /// Multi-word entries must be checked longest-first so "Greater Noida" matches before "Noida".
  static const List<String> _knownCities = [
    'Greater Noida',
    'Navi Mumbai',
    'Delhi NCR',
    'New Delhi',
    'Bengaluru',
    'Bangalore',
    'Hyderabad',
    'Ahmedabad',
    'Chandigarh',
    'Faridabad',
    'Ghaziabad',
    'Gurugram',
    'Gurgaon',
    'Chennai',
    'Kolkata',
    'Lucknow',
    'Mumbai',
    'Indore',
    'Jaipur',
    'Noida',
    'Delhi',
    'Pune',
    'Kochi',
    'Surat',
    'Goa',
  ];

  static const Map<String, String> _cityCanonical = {
    'bangalore': 'Bengaluru',
    'gurgaon': 'Gurugram',
  };

  static const List<String> _topicKeywords = [
    'smartphones',
    'smartphone',
    'reviews',
    'review',
    'unboxing',
    'gadgets',
    'gadget',
    'laptops',
    'laptop',
    'comparison',
    'skincare',
    'makeup',
    'fashion',
    'lookbook',
    'reels',
    'shorts',
    'podcast',
    'vlogs',
    'tutorials',
    'editing',
    'fitness',
    'recipes',
    'fintech',
    'gaming',
    'camera',
    'audio',
  ];

  static const Map<String, String> _topicCanonical = {
    'smartphone': 'smartphones',
    'review': 'reviews',
    'gadget': 'gadgets',
    'laptop': 'laptops',
  };

  static const Map<String, int> _wordNumbers = {
    'one': 1,
    'two': 2,
    'couple': 2,
    'three': 3,
    'four': 4,
    'five': 5,
    'six': 6,
    'seven': 7,
    'eight': 8,
    'nine': 9,
    'ten': 10,
    'twelve': 12,
    'fifteen': 15,
    'twenty': 20,
  };

  static ParsedQuery parse(
    String rawInput, {
    int defaultCount = 6,
    SearchRequirements? seedRequirements,
  }) {
    final trimmed = rawInput.trim();
    if (trimmed.isEmpty) {
      return ParsedQuery(
        rawPrompt: rawInput,
        requirements: seedRequirements ?? SearchRequirements(resultCount: defaultCount),
        validationError: 'Describe what kind of creators you are looking for.',
      );
    }

    // Reject pure symbols, numbers-only without meaning, or single noisy chars.
    final alphaChars = RegExp(r'[A-Za-z]').allMatches(trimmed).length;
    if (alphaChars < 3) {
      return ParsedQuery(
        rawPrompt: rawInput,
        requirements: seedRequirements ?? SearchRequirements(resultCount: defaultCount),
        validationError:
            'Please write a short campaign description (e.g., niche, city, platform, or budget).',
      );
    }

    final lower = trimmed.toLowerCase();
    final clarificationQuestions = <String>[];
    final unsupported = <String>[];
    final unresolved = <String>[];
    String? validationError;

    // 1. Check zero/negative requested count explicitly
    final zeroCountMatch = RegExp(
      r'(?:find|show|get|need|want|top)\s+(-\d+|0)(?:\s+[a-z&]+){0,2}\s+(?:creators?|influencers?|podcasters?|pros?|profiles?)',
      caseSensitive: false,
    ).firstMatch(trimmed);
    if (zeroCountMatch != null) {
      validationError = 'Please request at least 1 creator.';
    }

    // 2. Result count
    final countResult = _extractResultCount(trimmed, lower, defaultCount);

    // 3. Role
    var role = seedRequirements?.role ?? 'CREATOR';
    var roleLevel = seedRequirements?.roleLevel ?? RequirementLevel.preferred;
    if (RegExp(r'\b(podcaster|podcasters|podcast host)\b').hasMatch(lower)) {
      role = 'PODCASTER';
      roleLevel = RequirementLevel.required;
    } else if (RegExp(
      r'\b(editor|video editor|videographer|photographer|cinematographer|stylist|makeup artist|production pro|director|sound engineer)\b',
    ).hasMatch(lower)) {
      role = 'PROFESSIONAL';
      roleLevel = RequirementLevel.required;
    } else if (RegExp(r'\bcreators?\s+(?:and|or)\s+(?:pros?|professionals?)\b')
        .hasMatch(lower)) {
      role = 'ALL';
    }

    // 4. Category
    String? category = seedRequirements?.category;
    var categoryLevel =
        seedRequirements?.categoryLevel ?? RequirementLevel.required;
    for (final entry in _categorySynonyms.entries) {
      if (RegExp('\\b${RegExp.escape(entry.key)}\\b').hasMatch(lower)) {
        category = entry.value;
        break;
      }
    }
    if (role == 'PODCASTER' && category == null) {
      category = 'Podcast';
    }

    // 5. Location & Remote
    String? city = seedRequirements?.city;
    var cityLevel = seedRequirements?.cityLevel ?? RequirementLevel.preferred;
    var isRemote = seedRequirements?.isRemote ?? false;
    if (RegExp(
      r'\b(remote|work from home|anywhere|pan[\s-]india|all over india)\b',
    ).hasMatch(lower)) {
      isRemote = true;
      city = null;
      cityLevel = RequirementLevel.preferred;
    } else {
      for (final candidate in _knownCities) {
        final pattern = RegExp(
          '\\b${RegExp.escape(candidate.toLowerCase())}\\b',
        );
        final match = pattern.firstMatch(lower);
        if (match != null) {
          final canonical = _cityCanonical[candidate.toLowerCase()] ?? candidate;
          city = canonical;
          isRemote = false;

          // Determine Required vs Preferred wording
          final before = lower.substring(0, match.start);
          final after = lower.substring(match.end);
          if (RegExp(r'\b(near|around|nearby|close to|or nearby)$')
                  .hasMatch(before.trim()) ||
              RegExp(r'^(?:\s+or\s+nearby|\s+ncr|\s+area|\s+preferably)')
                  .hasMatch(after)) {
            cityLevel = RequirementLevel.preferred;
          } else if (RegExp(r'\b(only in|strictly in|based in|from|in)$')
              .hasMatch(before.trim())) {
            cityLevel = RequirementLevel.required;
          } else {
            cityLevel = RequirementLevel.preferred;
          }
          break;
        }
      }
    }

    // 6. Platforms
    final platforms = <SocialPlatformTarget>{
      ...?seedRequirements?.platforms,
    };
    if (RegExp(r'\b(youtube|yt|subscribers?|subs|shorts)\b').hasMatch(lower)) {
      platforms.add(SocialPlatformTarget.youtube);
    }
    if (RegExp(r'\b(instagram|insta|ig|reels?)\b').hasMatch(lower)) {
      platforms.add(SocialPlatformTarget.instagram);
    }
    if (RegExp(r'\b(podcast|podcasters?|spotify|apple podcasts)\b')
        .hasMatch(lower)) {
      platforms.add(SocialPlatformTarget.podcast);
    }

    var platformLevel =
        seedRequirements?.platformLevel ?? RequirementLevel.required;
    if (platforms.isNotEmpty &&
        RegExp(r'\b(preferably|ideally|optional|bonus)\b').hasMatch(lower)) {
      platformLevel = RequirementLevel.preferred;
    }

    // 7. Audience size
    final audience = _extractAudience(trimmed, lower) ?? seedRequirements?.audience;

    // 8. Budget
    final budget = _extractBudget(
      trimmed,
      lower,
      resultCount: countResult,
      clarificationQuestions: clarificationQuestions,
    ) ??
        seedRequirements?.budget;

    // 9. Content keywords
    final keywords = <String>{...?seedRequirements?.contentKeywords};
    for (final kw in _topicKeywords) {
      if (RegExp('\\b${RegExp.escape(kw)}\\b').hasMatch(lower)) {
        keywords.add(_topicCanonical[kw] ?? kw);
      }
    }

    // 10. Verification, portfolio, rating, availability
    final requireVerified =
        (seedRequirements?.requireVerified ?? false) ||
        RegExp(r'\b(verified|blue tick|kyc)\b').hasMatch(lower);
    final requirePortfolio =
        (seedRequirements?.requirePortfolio ?? false) ||
        RegExp(r'\b(portfolio|work samples?|previous work|case stud(?:y|ies))\b')
            .hasMatch(lower);
    final requireAvailableNow =
        (seedRequirements?.requireAvailableNow ?? false) ||
        RegExp(r'\b(available now|immediately|urgent|this week)\b')
            .hasMatch(lower);

    var minRating = seedRequirements?.minRating;
    final ratingMatch = RegExp(
      r'(?:rating(?:\s+of|\s+above|\s+at least)?|rated)\s*(\d(?:\.\d)?)\s*\+?|(\d(?:\.\d)?)\s*(?:\+|★|stars?)',
      caseSensitive: false,
    ).firstMatch(lower);
    if (ratingMatch != null) {
      final rawR = ratingMatch.group(1) ?? ratingMatch.group(2);
      final parsedR = double.tryParse(rawR ?? '');
      if (parsedR != null && parsedR >= 1.0 && parsedR <= 5.0) {
        minRating = parsedR;
      }
    }

    // 11. Detect unsupported filters honestly
    if (RegExp(r'\b\d+(?:\.\d+)?%\s*(?:engagement|er)\b').hasMatch(lower) ||
        RegExp(r'\bengagement rate\b').hasMatch(lower)) {
      unsupported.add(
        'Engagement rate filtering is not indexed on the server yet and cannot be enforced strictly.',
      );
    }
    if (RegExp(r'\b(male|female|women|men|age \d+|gen z|millennial)\b')
        .hasMatch(lower)) {
      unsupported.add(
        'Demographic filters (gender/age) are not supported in Discovery search.',
      );
    }
    if (RegExp(
      r'\b(hindi|english|tamil|telugu|marathi|bengali|kannada|punjabi|gujarati|malayalam)\b',
    ).hasMatch(lower)) {
      unsupported.add(
        'Spoken language filtering is not indexed by the backend Discovery endpoint.',
      );
    }

    final req = SearchRequirements(
      resultCount: countResult,
      role: role,
      roleLevel: roleLevel,
      category: category,
      categoryLevel: categoryLevel,
      city: city,
      cityLevel: cityLevel,
      isRemote: isRemote,
      platforms: platforms.toList(),
      platformLevel: platformLevel,
      audience: audience,
      budget: budget,
      contentKeywords: keywords.toList(),
      requireVerified: requireVerified,
      requirePortfolio: requirePortfolio,
      minRating: minRating,
      requireAvailableNow: requireAvailableNow,
    );

    // Build structured chips partitioned by required / preferred
    final allChips = req.toChips();
    final requiredChips =
        allChips.where((c) => c.level == RequirementLevel.required).toList();
    final preferredChips =
        allChips.where((c) => c.level == RequirementLevel.preferred).toList();

    if (category == null &&
        city == null &&
        !isRemote &&
        platforms.isEmpty &&
        audience == null &&
        budget == null &&
        keywords.isEmpty) {
      unresolved.add(trimmed);
      clarificationQuestions.add(
        'Could you mention a category/niche, city, platform, or budget (for example: "Tech creators in Noida on YouTube under ₹15,000")?',
      );
    }

    return ParsedQuery(
      rawPrompt: rawInput,
      requirements: req,
      requiredFilters: requiredChips,
      preferredFilters: preferredChips,
      unresolvedTerms: unresolved,
      unsupportedRequirements: unsupported,
      clarificationQuestions: clarificationQuestions,
      validationError: validationError,
    );
  }

  /// Merges a follow-up refinement phrase into existing requirements without losing prior constraints.
  static ParsedQuery applyRefinement(
    SearchRequirements current,
    String followUpInput,
  ) {
    final trimmed = followUpInput.trim();
    if (trimmed.isEmpty) {
      return ParsedQuery(
        rawPrompt: followUpInput,
        requirements: current,
        validationError: 'Enter a refinement like "Only Instagram reels" or "Budget ₹20,000".',
      );
    }

    var next = current;
    final lower = trimmed.toLowerCase();

    // Clear location / broaden location
    if (RegExp(
      r'\b(remove location|clear location|remove city|any location|anywhere|all cities|broaden location)\b',
    ).hasMatch(lower)) {
      next = next.copyWith(
        clearCity: true,
        isRemote: false,
        cityLevel: RequirementLevel.preferred,
      );
    }

    // Clear budget
    if (RegExp(
      r'\b(remove budget|clear budget|no budget|any budget|ignore budget)\b',
    ).hasMatch(lower)) {
      next = next.copyWith(clearBudget: true);
    }

    // Clear audience
    if (RegExp(
      r'\b(remove audience|clear audience|any followers|any subscribers|broaden audience)\b',
    ).hasMatch(lower)) {
      next = next.copyWith(clearAudience: true);
    }

    // Handle "only show X" / count override cleanly without discarding other filters
    final reParsed = parse(trimmed, defaultCount: current.resultCount);
    final hasExplicitNewCount =
        RegExp(r'\b(?:show(?:\s+only)?|top|only|limit|find|get)\s+\d+\b')
                .hasMatch(lower) ||
            RegExp(r'\b\d+\s+(?:creators?|results?|matches?)\b')
                .hasMatch(lower);

    final mergedPlatforms = <SocialPlatformTarget>{
      ...next.platforms,
      ...reParsed.requirements.platforms,
    }.toList();

    final mergedKeywords = <String>{
      ...next.contentKeywords,
      ...reParsed.requirements.contentKeywords,
    }.toList();

    next = next.copyWith(
      resultCount:
          hasExplicitNewCount ? reParsed.requirements.resultCount : next.resultCount,
      role: reParsed.requirements.role != 'CREATOR'
          ? reParsed.requirements.role
          : next.role,
      category: reParsed.requirements.category ?? next.category,
      city: reParsed.requirements.city ?? next.city,
      isRemote: reParsed.requirements.isRemote || next.isRemote,
      cityLevel: reParsed.requirements.city != null
          ? reParsed.requirements.cityLevel
          : next.cityLevel,
      platforms: mergedPlatforms,
      budget: reParsed.requirements.budget ?? next.budget,
      audience: reParsed.requirements.audience ?? next.audience,
      contentKeywords: mergedKeywords,
      requireVerified:
          reParsed.requirements.requireVerified || next.requireVerified,
      requirePortfolio:
          reParsed.requirements.requirePortfolio || next.requirePortfolio,
      requireAvailableNow:
          reParsed.requirements.requireAvailableNow || next.requireAvailableNow,
      minRating: reParsed.requirements.minRating ?? next.minRating,
    );

    final allChips = next.toChips();
    return ParsedQuery(
      rawPrompt: followUpInput,
      requirements: next,
      requiredFilters:
          allChips.where((c) => c.level == RequirementLevel.required).toList(),
      preferredFilters:
          allChips.where((c) => c.level == RequirementLevel.preferred).toList(),
      unsupportedRequirements: reParsed.unsupportedRequirements,
      clarificationQuestions: reParsed.clarificationQuestions,
    );
  }

  static int _extractResultCount(String raw, String lower, int fallback) {
    final numericPattern = RegExp(
      r'(?:find|need|want|show(?:\s+only)?|get|top|give me|looking for)\s+(\d+)(?!\s*[kKmM\.\-])\b|\b(\d+)\s+(?:creators?|influencers?|podcasters?|results?|matches?|pros?|people)\b',
      caseSensitive: false,
    );
    final m = numericPattern.firstMatch(lower);
    if (m != null) {
      final parsed = int.tryParse(m.group(1) ?? m.group(2) ?? '');
      if (parsed != null && parsed >= 1) {
        return parsed.clamp(1, 30);
      }
    }

    for (final entry in _wordNumbers.entries) {
      final wordPattern = RegExp(
        '(?:find|need|want|show(?:\\s+only)?|get|a|top)\\s+${entry.key}(?:\\s+[a-z&]+){0,2}\\s+(?:creators?|influencers?|podcasters?|results?|matches?)|\\b${entry.key}(?:\\s+[a-z&]+){0,2}\\s+(?:creators?|influencers?|podcasters?)\\b',
      );
      if (wordPattern.hasMatch(lower)) {
        return entry.value.clamp(1, 30);
      }
    }

    return fallback.clamp(1, 30);
  }

  static AudiencePreference? _extractAudience(String raw, String lower) {
    int? parseScaled(String numStr, String? suffix) {
      final clean = numStr.replaceAll(',', '');
      final base = double.tryParse(clean);
      if (base == null || base <= 0) return null;
      final s = (suffix ?? '').toLowerCase();
      if (s == 'k' || s == 'thousand') return (base * 1000).round();
      if (s == 'm' || s == 'million') return (base * 1000000).round();
      if (s == 'lakh' || s == 'lakhs' || s == 'lac') {
        return (base * 100000).round();
      }
      return base.round();
    }

    // Range pattern: "10K to 50K subscribers" or "between 10K and 50K followers"
    final rangeRe = RegExp(
      r'(?:between\s+)?(\d+(?:[.,]\d+)?)\s*(k|m|thousand|million|lakhs?|lac)?\s*(?:to|and|-|–)\s*(\d+(?:[.,]\d+)?)\s*(k|m|thousand|million|lakhs?|lac)?\s*(?:youtube|ig|instagram)?\s*(?:subscribers?|subs|followers?|audience)',
      caseSensitive: false,
    );
    final rangeMatch = rangeRe.firstMatch(lower);
    if (rangeMatch != null) {
      final minVal = parseScaled(
        rangeMatch.group(1)!,
        rangeMatch.group(2) ?? rangeMatch.group(4),
      );
      final maxVal = parseScaled(rangeMatch.group(3)!, rangeMatch.group(4));
      if (minVal != null && maxVal != null && maxVal >= minVal) {
        return AudiencePreference(
          min: minVal,
          max: maxVal,
          mode: AudienceMode.range,
          level: RequirementLevel.required,
        );
      }
    }

    // Single target pattern tied to audience words
    final singleRe = RegExp(
      r'(around|approx(?:imately)?|about|roughly|near|~|at least|min(?:imum)?|more than|above|over|under|below|less than|max(?:imum)?|up to|exact(?:ly)?|strictly)?\s*(\d+(?:[.,]\d+)?)\s*(k|m|thousand|million|lakhs?|lac)?(\+)?\s+(?:youtube|ig|instagram|podcast)?\s*(?:subscribers?|subs|followers?|audience|reach)',
      caseSensitive: false,
    );
    final singleMatch = singleRe.firstMatch(lower);
    if (singleMatch != null) {
      final qualifier = (singleMatch.group(1) ?? '').trim();
      final val = parseScaled(singleMatch.group(2)!, singleMatch.group(3));
      final hasPlus = singleMatch.group(4) == '+';
      if (val != null) {
        if (qualifier.contains('exact') || qualifier.contains('strictly')) {
          return AudiencePreference(
            target: val,
            mode: AudienceMode.exact,
            level: RequirementLevel.required,
          );
        }
        if (hasPlus ||
            qualifier.contains('at least') ||
            qualifier.contains('min') ||
            qualifier.contains('more than') ||
            qualifier.contains('above') ||
            qualifier.contains('over')) {
          return AudiencePreference(
            min: val,
            target: val,
            mode: AudienceMode.minimum,
            level: RequirementLevel.required,
          );
        }
        if (qualifier.contains('under') ||
            qualifier.contains('below') ||
            qualifier.contains('less than') ||
            qualifier.contains('max') ||
            qualifier.contains('up to')) {
          return AudiencePreference(
            max: val,
            target: val,
            mode: AudienceMode.maximum,
            level: RequirementLevel.required,
          );
        }
        return AudiencePreference(
          target: val,
          mode: AudienceMode.approximate,
          toleranceRatio: 0.25,
          level: RequirementLevel.preferred,
        );
      }
    }
    return null;
  }

  static BudgetPreference? _extractBudget(
    String raw,
    String lower, {
    required int resultCount,
    required List<String> clarificationQuestions,
  }) {
    int? parseAmount(String numStr, String? suffix) {
      final clean = numStr.replaceAll(',', '');
      final base = double.tryParse(clean);
      if (base == null || base <= 0) return null;
      final s = (suffix ?? '').toLowerCase();
      if (s == 'k') return (base * 1000).round();
      if (s == 'lakh' || s == 'lakhs' || s == 'lac') {
        return (base * 100000).round();
      }
      return base.round();
    }

    // Detect non-INR currency cleanly
    if (RegExp(r'(\$|usd|eur|€|gbp|£)\s*\d+').hasMatch(lower)) {
      clarificationQuestions.add(
        'CreatorConnect pricing is stored in INR (₹). Please confirm your budget in ₹ so we can filter accurately.',
      );
      return const BudgetPreference(
        currency: 'USD',
        unit: RateUnit.unknown,
        needsUnitClarification: true,
      );
    }

    RateUnit detectUnit(String text) {
      if (RegExp(r'(?:per|\/)\s*video\b').hasMatch(text)) {
        return RateUnit.perVideo;
      }
      if (RegExp(r'(?:per|\/)\s*reel\b').hasMatch(text)) {
        return RateUnit.perReel;
      }
      if (RegExp(r'(?:per|\/)\s*(?:creator|influencer|person)\b|\beach\b')
          .hasMatch(text)) {
        return RateUnit.perCreator;
      }
      if (RegExp(r'(?:per|\/)\s*campaign\b').hasMatch(text)) {
        return RateUnit.perCampaign;
      }
      if (RegExp(r'\b(total budget|overall|in total|all together|altogether)\b')
          .hasMatch(text)) {
        return RateUnit.totalBudget;
      }
      return RateUnit.unknown;
    }

    // Range budget: "₹8,000 - ₹15,000" / "between ₹10k and ₹20k"
    final rangeRe = RegExp(
      r'(?:₹|rs\.?\s*|inr\s*)(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lakhs?|lac)?\s*(?:-|–|to|and)\s*(?:₹|rs\.?\s*|inr\s*)?(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lakhs?|lac)?',
      caseSensitive: false,
    );
    final rangeM = rangeRe.firstMatch(lower);
    if (rangeM != null) {
      final minVal = parseAmount(rangeM.group(1)!, rangeM.group(2) ?? rangeM.group(4));
      final maxVal = parseAmount(rangeM.group(3)!, rangeM.group(4));
      if (minVal != null && maxVal != null && maxVal >= minVal) {
        final unit = detectUnit(lower);
        final ambiguous = unit == RateUnit.unknown && resultCount > 1;
        if (ambiguous) {
          clarificationQuestions.add(
            'Is this ₹$minVal–₹$maxVal budget per creator or total for the campaign?',
          );
        }
        return BudgetPreference(
          minAmount: minVal,
          maxAmount: maxVal,
          currency: 'INR',
          unit: unit == RateUnit.unknown ? RateUnit.perCreator : unit,
          level: RequirementLevel.required,
          needsUnitClarification: ambiguous,
        );
      }
    }

    // Single budget amount
    final singleRe = RegExp(
      r'(?:budget(?:\s+is|\s+of|\s+around|\s+under|\s+up to)?\s*(?:₹|rs\.?\s*|inr\s*)?|(?:under|below|max(?:imum)?|up to|upto)\s*(?:₹|rs\.?\s*|inr\s*)|(?:₹|rs\.?\s*|inr\s*))(\d+(?:,\d+)*(?:\.\d+)?)\s*(k|lakhs?|lac)?',
      caseSensitive: false,
    );
    final singleM = singleRe.firstMatch(lower);
    if (singleM != null) {
      final amount = parseAmount(singleM.group(1)!, singleM.group(2));
      if (amount != null && amount >= 100) {
        final unit = detectUnit(lower);
        final isAmbiguous = unit == RateUnit.unknown && resultCount > 1;
        if (isAmbiguous) {
          clarificationQuestions.add(
            'Is ₹$amount your budget per creator or total budget across $resultCount creators?',
          );
        }
        return BudgetPreference(
          maxAmount: amount,
          currency: 'INR',
          unit: unit,
          level: RequirementLevel.required,
          needsUnitClarification: isAmbiguous,
        );
      }
    }
    return null;
  }

  /// Generates a clean short title from a prompt for Search History.
  static String summarizeTitle(String prompt, SearchRequirements req) {
    final parts = <String>[];
    if (req.category != null) parts.add(req.category!);
    if (req.platforms.isNotEmpty) {
      parts.add(req.platforms.map((p) => p.displayName).join('/'));
    }
    if (req.city != null) {
      parts.add(req.city!);
    } else if (req.isRemote) {
      parts.add('Remote');
    }
    if (parts.isNotEmpty) {
      return '${parts.join(' · ')} (${req.resultCount})';
    }
    final clean = prompt.trim();
    if (clean.length <= 36) return clean;
    return '${clean.substring(0, 33)}...';
  }
}
