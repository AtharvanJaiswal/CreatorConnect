import 'dart:ui' show FontFeature;

/// Money formatting and safe integer-paise helpers (all math stays in backend integer paise).
abstract final class ModuleLMoney {
  static const List<FontFeature> tabular = [FontFeature.tabularFigures()];

  static String formatPaise(
    int paise, {
    String currency = 'INR',
    bool showDecimals = false,
  }) {
    final symbol = currency.toUpperCase() == 'INR' ? '₹' : '$currency ';
    final negative = paise < 0;
    final absPaise = paise.abs();
    final rupees = absPaise ~/ 100;
    final remPaise = absPaise % 100;
    final formattedInt = _formatIndianInt(rupees);
    final prefix = negative ? '-$symbol' : symbol;
    if (showDecimals || remPaise != 0) {
      return '$prefix$formattedInt.${remPaise.toString().padLeft(2, '0')}';
    }
    return '$prefix$formattedInt';
  }

  static String _formatIndianInt(int value) {
    final s = value.toString();
    if (s.length <= 3) return s;
    final lastThree = s.substring(s.length - 3);
    var rest = s.substring(0, s.length - 3);
    final parts = <String>[];
    while (rest.length > 2) {
      parts.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) {
      parts.insert(0, rest);
    }
    return '${parts.join(',')},$lastThree';
  }

  static String formatBpsAsPercent(int bps) {
    final pct = bps / 100.0;
    if (bps % 100 == 0) {
      return '${pct.toInt()}%';
    }
    return '${pct.toStringAsFixed(2).replaceFirst(RegExp(r'\.?0+$'), '')}%';
  }
}

enum MembershipRole {
  creator,
  brand;

  String get apiValue => this == MembershipRole.brand ? 'BRAND' : 'CREATOR';
  String get displayLabel =>
      this == MembershipRole.brand ? 'Brand' : 'Creator';

  static MembershipRole fromString(String? raw) {
    return (raw ?? '').trim().toUpperCase() == 'BRAND'
        ? MembershipRole.brand
        : MembershipRole.creator;
  }
}

enum BillingCycle {
  monthly,
  quarterly,
  yearly,
  lifetime,
  custom;

  String get apiValue {
    switch (this) {
      case BillingCycle.monthly:
        return 'MONTHLY';
      case BillingCycle.quarterly:
        return 'QUARTERLY';
      case BillingCycle.yearly:
        return 'YEARLY';
      case BillingCycle.lifetime:
        return 'LIFETIME';
      case BillingCycle.custom:
        return 'CUSTOM';
    }
  }

  String get shortLabel {
    switch (this) {
      case BillingCycle.monthly:
        return 'Monthly';
      case BillingCycle.quarterly:
        return 'Quarterly';
      case BillingCycle.yearly:
        return 'Yearly';
      case BillingCycle.lifetime:
        return 'Lifetime';
      case BillingCycle.custom:
        return 'Custom';
    }
  }

  static BillingCycle fromString(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'QUARTERLY':
        return BillingCycle.quarterly;
      case 'YEARLY':
        return BillingCycle.yearly;
      case 'LIFETIME':
        return BillingCycle.lifetime;
      case 'CUSTOM':
        return BillingCycle.custom;
      case 'MONTHLY':
      default:
        return BillingCycle.monthly;
    }
  }
}

enum BillingMode {
  prepaidOrder,
  recurringMandate,
  hybrid;

  String get apiValue {
    switch (this) {
      case BillingMode.prepaidOrder:
        return 'PREPAID_ORDER';
      case BillingMode.recurringMandate:
        return 'RECURRING_MANDATE';
      case BillingMode.hybrid:
        return 'HYBRID';
    }
  }

  String get pillLabel {
    switch (this) {
      case BillingMode.prepaidOrder:
        return 'One-time Prepaid';
      case BillingMode.recurringMandate:
        return 'Auto-renew Mandate';
      case BillingMode.hybrid:
        return 'Prepaid / Auto-renew';
    }
  }

  static BillingMode fromString(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'RECURRING_MANDATE':
        return BillingMode.recurringMandate;
      case 'HYBRID':
        return BillingMode.hybrid;
      case 'PREPAID_ORDER':
      default:
        return BillingMode.prepaidOrder;
    }
  }
}

enum SubscriptionStatus {
  trialing,
  active,
  pastDue,
  gracePeriod,
  paused,
  cancelled,
  expired;

  String get displayLabel {
    switch (this) {
      case SubscriptionStatus.trialing:
        return 'Free Trial';
      case SubscriptionStatus.active:
        return 'Active';
      case SubscriptionStatus.pastDue:
        return 'Payment Failed';
      case SubscriptionStatus.gracePeriod:
        return 'Grace Period';
      case SubscriptionStatus.paused:
        return 'Paused';
      case SubscriptionStatus.cancelled:
        return 'Cancelled';
      case SubscriptionStatus.expired:
        return 'Expired';
    }
  }

  bool get grantsAccess =>
      this == SubscriptionStatus.trialing ||
      this == SubscriptionStatus.active ||
      this == SubscriptionStatus.gracePeriod;

  static SubscriptionStatus fromString(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'TRIALING':
        return SubscriptionStatus.trialing;
      case 'ACTIVE':
        return SubscriptionStatus.active;
      case 'PAST_DUE':
        return SubscriptionStatus.pastDue;
      case 'GRACE_PERIOD':
        return SubscriptionStatus.gracePeriod;
      case 'PAUSED':
        return SubscriptionStatus.paused;
      case 'CANCELLED':
        return SubscriptionStatus.cancelled;
      case 'EXPIRED':
      default:
        return SubscriptionStatus.expired;
    }
  }
}

class PlanEntitlementSummary {
  final String featureKey;
  final String targetRole;
  final String value;

  const PlanEntitlementSummary({
    required this.featureKey,
    required this.targetRole,
    required this.value,
  });

  factory PlanEntitlementSummary.fromJson(Map<String, dynamic> json) {
    return PlanEntitlementSummary(
      featureKey: json['featureKey'] as String? ?? '',
      targetRole: json['targetRole'] as String? ?? 'BOTH',
      value: json['value']?.toString() ?? '',
    );
  }

  Map<String, dynamic> toJson() => {
    'featureKey': featureKey,
    'targetRole': targetRole,
    'value': value,
  };
}

class SubscriptionPlanVersionModel {
  final String id;
  final String planId;
  final int version;
  final BillingCycle billingCycle;
  final int durationDays;
  final int pricePaise;
  final String currency;
  final BillingMode billingMode;
  final int trialDays;
  final int gracePeriodDays;
  final String? razorpayPlanId;
  final bool gstInclusive;
  final int? gstBps;
  final bool isActiveForNewSignups;
  final List<PlanEntitlementSummary> entitlements;

  const SubscriptionPlanVersionModel({
    required this.id,
    required this.planId,
    required this.version,
    required this.billingCycle,
    required this.durationDays,
    required this.pricePaise,
    required this.currency,
    required this.billingMode,
    required this.trialDays,
    required this.gracePeriodDays,
    this.razorpayPlanId,
    this.gstInclusive = true,
    this.gstBps,
    this.isActiveForNewSignups = true,
    this.entitlements = const [],
  });

  int get monthlyEquivalentPaise {
    if (pricePaise <= 0) return 0;
    if (billingCycle == BillingCycle.yearly) {
      return (pricePaise / 12).round();
    }
    if (billingCycle == BillingCycle.quarterly) {
      return (pricePaise / 3).round();
    }
    return pricePaise;
  }

  factory SubscriptionPlanVersionModel.fromJson(Map<String, dynamic> json) {
    final rawEnts = json['entitlements'] as List<dynamic>? ?? const [];
    return SubscriptionPlanVersionModel(
      id: json['id'] as String? ?? '',
      planId: json['planId'] as String? ?? '',
      version: (json['version'] as num?)?.toInt() ?? 1,
      billingCycle: BillingCycle.fromString(json['billingCycle'] as String?),
      durationDays: (json['durationDays'] as num?)?.toInt() ?? 30,
      pricePaise: (json['pricePaise'] as num?)?.toInt() ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      billingMode: BillingMode.fromString(json['billingMode'] as String?),
      trialDays: (json['trialDays'] as num?)?.toInt() ?? 0,
      gracePeriodDays: (json['gracePeriodDays'] as num?)?.toInt() ?? 3,
      razorpayPlanId: json['razorpayPlanId'] as String?,
      gstInclusive: json['gstInclusive'] as bool? ?? true,
      gstBps: (json['gstBps'] as num?)?.toInt(),
      isActiveForNewSignups: json['isActiveForNewSignups'] as bool? ?? true,
      entitlements: rawEnts
          .whereType<Map<String, dynamic>>()
          .map(PlanEntitlementSummary.fromJson)
          .toList(),
    );
  }
}

class SubscriptionPlanModel {
  final String id;
  final String code;
  final String name;
  final String? description;
  final String targetRole;
  final String status;
  final int displayOrder;
  final String? badgeText;
  final bool isPopular;
  final List<SubscriptionPlanVersionModel> versions;

  const SubscriptionPlanModel({
    required this.id,
    required this.code,
    required this.name,
    this.description,
    required this.targetRole,
    required this.status,
    required this.displayOrder,
    this.badgeText,
    this.isPopular = false,
    this.versions = const [],
  });

  SubscriptionPlanVersionModel? versionForCycle(BillingCycle cycle) {
    for (final v in versions) {
      if (v.billingCycle == cycle && v.isActiveForNewSignups) return v;
    }
    if (versions.isNotEmpty) return versions.first;
    return null;
  }

  factory SubscriptionPlanModel.fromJson(Map<String, dynamic> json) {
    final rawVersions = json['versions'] as List<dynamic>? ?? const [];
    return SubscriptionPlanModel(
      id: json['id'] as String? ?? '',
      code: json['code'] as String? ?? '',
      name: json['name'] as String? ?? '',
      description: json['description'] as String?,
      targetRole: json['targetRole'] as String? ?? 'CREATOR',
      status: json['status'] as String? ?? 'ACTIVE',
      displayOrder: (json['displayOrder'] as num?)?.toInt() ?? 0,
      badgeText: json['badgeText'] as String?,
      isPopular: json['isPopular'] as bool? ?? false,
      versions: rawVersions
          .whereType<Map<String, dynamic>>()
          .map(SubscriptionPlanVersionModel.fromJson)
          .toList(),
    );
  }
}

class CouponPreviewModel {
  final bool valid;
  final String code;
  final String? appliedCouponCode;
  final String? discountType;
  final String? discountLabel;
  final int basePricePaise;
  final int discountPaise;
  final int discountedPricePaise;
  final int bonusTrialDays;
  final int taxPaise;
  final int? gstBps;
  final int finalPayablePaise;
  final String currency;
  final String? razorpayOfferId;
  final String? reason;

  const CouponPreviewModel({
    required this.valid,
    required this.code,
    this.appliedCouponCode,
    this.discountType,
    this.discountLabel,
    required this.basePricePaise,
    required this.discountPaise,
    int? discountedPricePaise,
    required this.bonusTrialDays,
    required this.taxPaise,
    this.gstBps,
    required this.finalPayablePaise,
    this.currency = 'INR',
    this.razorpayOfferId,
    this.reason,
  }) : discountedPricePaise =
           discountedPricePaise ??
           (basePricePaise - discountPaise < 0
               ? 0
               : basePricePaise - discountPaise);

  int get subtotalPaise => discountedPricePaise;

  factory CouponPreviewModel.fromJson(Map<String, dynamic> json) {
    final base = (json['basePricePaise'] as num?)?.toInt() ?? 0;
    final disc = (json['discountPaise'] as num?)?.toInt() ?? 0;
    final remaining =
        (json['discountedPricePaise'] as num?)?.toInt() ??
        (base - disc).clamp(0, base);
    return CouponPreviewModel(
      valid: json['valid'] as bool? ?? false,
      code: json['code'] as String? ?? '',
      appliedCouponCode: json['appliedCouponCode'] as String?,
      discountType: json['discountType'] as String?,
      discountLabel: json['discountLabel'] as String?,
      basePricePaise: base,
      discountPaise: disc,
      discountedPricePaise: remaining,
      bonusTrialDays: (json['bonusTrialDays'] as num?)?.toInt() ?? 0,
      taxPaise: (json['taxPaise'] as num?)?.toInt() ?? 0,
      gstBps: (json['gstBps'] as num?)?.toInt(),
      finalPayablePaise: (json['finalPayablePaise'] as num?)?.toInt() ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      razorpayOfferId: json['razorpayOfferId'] as String?,
      reason: json['reason'] as String?,
    );
  }
}

class CouponOfferModel {
  final String id;
  final String code;
  final String title;
  final String? description;
  final String discountType;
  final int discountValue;
  final int? minOrderPaise;
  final String? applicableTargetRole;
  final DateTime? validUntil;
  final bool isActive;

  const CouponOfferModel({
    required this.id,
    required this.code,
    required this.title,
    this.description,
    required this.discountType,
    required this.discountValue,
    this.minOrderPaise,
    this.applicableTargetRole,
    this.validUntil,
    this.isActive = true,
  });

  factory CouponOfferModel.fromJson(Map<String, dynamic> json) {
    return CouponOfferModel(
      id: json['id'] as String? ?? '',
      code: json['code'] as String? ?? '',
      title: json['title'] as String? ?? '',
      description: json['description'] as String?,
      discountType: json['discountType'] as String? ?? 'PERCENT',
      discountValue: (json['discountValue'] as num?)?.toInt() ?? 0,
      minOrderPaise: (json['minOrderPaise'] as num?)?.toInt(),
      applicableTargetRole: json['applicableTargetRole'] as String?,
      validUntil: json['validUntil'] != null
          ? DateTime.tryParse(json['validUntil'].toString())
          : null,
      isActive: json['isActive'] as bool? ?? true,
    );
  }
}

class SubscriptionCheckoutResponseModel {
  final bool activatedImmediately;
  final String subscriptionId;
  final SubscriptionStatus status;
  final BillingMode billingMode;
  final String provider;
  final String? razorpayOrderId;
  final String? razorpaySubscriptionId;
  final String? razorpayKeyId;
  final String? razorpayOfferId;
  final int grossAmountPaise;
  final int discountPaise;
  final int taxPaise;
  final int finalPayablePaise;
  final String currency;

  const SubscriptionCheckoutResponseModel({
    required this.activatedImmediately,
    required this.subscriptionId,
    required this.status,
    required this.billingMode,
    required this.provider,
    this.razorpayOrderId,
    this.razorpaySubscriptionId,
    this.razorpayKeyId,
    this.razorpayOfferId,
    required this.grossAmountPaise,
    required this.discountPaise,
    required this.taxPaise,
    required this.finalPayablePaise,
    this.currency = 'INR',
  });

  factory SubscriptionCheckoutResponseModel.fromJson(
    Map<String, dynamic> json,
  ) {
    return SubscriptionCheckoutResponseModel(
      activatedImmediately: json['activatedImmediately'] as bool? ?? false,
      subscriptionId: json['subscriptionId'] as String? ?? '',
      status: SubscriptionStatus.fromString(json['status'] as String?),
      billingMode: BillingMode.fromString(json['billingMode'] as String?),
      provider: json['provider'] as String? ?? 'RAZORPAY',
      razorpayOrderId: json['razorpayOrderId'] as String?,
      razorpaySubscriptionId: json['razorpaySubscriptionId'] as String?,
      razorpayKeyId: json['razorpayKeyId'] as String?,
      razorpayOfferId: json['razorpayOfferId'] as String?,
      grossAmountPaise: (json['grossAmountPaise'] as num?)?.toInt() ?? 0,
      discountPaise: (json['discountPaise'] as num?)?.toInt() ?? 0,
      taxPaise: (json['taxPaise'] as num?)?.toInt() ?? 0,
      finalPayablePaise: (json['finalPayablePaise'] as num?)?.toInt() ?? 0,
      currency: json['currency'] as String? ?? 'INR',
    );
  }
}

class UserSubscriptionModel {
  final String id;
  final String userId;
  final String planVersionId;
  final String? planCode;
  final String? planName;
  final SubscriptionStatus status;
  final String provider;
  final String? providerSubscriptionId;
  final DateTime? trialStartsAt;
  final DateTime? trialEndsAt;
  final DateTime currentPeriodStart;
  final DateTime currentPeriodEnd;
  final DateTime? graceEndsAt;
  final bool cancelAtPeriodEnd;
  final DateTime? cancelledAt;
  final String? cancelReason;
  final bool autoRenew;

  const UserSubscriptionModel({
    required this.id,
    required this.userId,
    required this.planVersionId,
    this.planCode,
    this.planName,
    required this.status,
    required this.provider,
    this.providerSubscriptionId,
    this.trialStartsAt,
    this.trialEndsAt,
    required this.currentPeriodStart,
    required this.currentPeriodEnd,
    this.graceEndsAt,
    this.cancelAtPeriodEnd = false,
    this.cancelledAt,
    this.cancelReason,
    this.autoRenew = false,
  });

  factory UserSubscriptionModel.fromJson(Map<String, dynamic> json) {
    final now = DateTime.now();
    return UserSubscriptionModel(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      planVersionId: json['planVersionId'] as String? ?? '',
      planCode: json['planCode'] as String?,
      planName: json['planName'] as String?,
      status: SubscriptionStatus.fromString(json['status'] as String?),
      provider: json['provider'] as String? ?? 'RAZORPAY',
      providerSubscriptionId: json['providerSubscriptionId'] as String?,
      trialStartsAt: json['trialStartsAt'] != null
          ? DateTime.tryParse(json['trialStartsAt'].toString())
          : null,
      trialEndsAt: json['trialEndsAt'] != null
          ? DateTime.tryParse(json['trialEndsAt'].toString())
          : null,
      currentPeriodStart:
          DateTime.tryParse(json['currentPeriodStart']?.toString() ?? '') ??
          now,
      currentPeriodEnd:
          DateTime.tryParse(json['currentPeriodEnd']?.toString() ?? '') ?? now,
      graceEndsAt: json['graceEndsAt'] != null
          ? DateTime.tryParse(json['graceEndsAt'].toString())
          : null,
      cancelAtPeriodEnd: json['cancelAtPeriodEnd'] as bool? ?? false,
      cancelledAt: json['cancelledAt'] != null
          ? DateTime.tryParse(json['cancelledAt'].toString())
          : null,
      cancelReason: json['cancelReason'] as String?,
      autoRenew: json['autoRenew'] as bool? ?? false,
    );
  }
}

class SubscriptionPaymentModel {
  final String id;
  final String subscriptionId;
  final String userId;
  final int grossAmountPaise;
  final int discountPaise;
  final int taxPaise;
  final int netPaidPaise;
  final String currency;
  final String? razorpayOrderId;
  final String? razorpayPaymentId;
  final String status;
  final String? failureReason;
  final DateTime? paidAt;
  final String? invoiceNumber;
  final DateTime createdAt;

  const SubscriptionPaymentModel({
    required this.id,
    required this.subscriptionId,
    required this.userId,
    required this.grossAmountPaise,
    required this.discountPaise,
    required this.taxPaise,
    required this.netPaidPaise,
    this.currency = 'INR',
    this.razorpayOrderId,
    this.razorpayPaymentId,
    required this.status,
    this.failureReason,
    this.paidAt,
    this.invoiceNumber,
    required this.createdAt,
  });

  bool get isRefunded => status.toUpperCase() == 'REFUNDED';
  bool get isFailed => status.toUpperCase() == 'FAILED';
  bool get isCaptured =>
      status.toUpperCase() == 'CAPTURED' || status.toUpperCase() == 'SUCCEEDED';

  factory SubscriptionPaymentModel.fromJson(Map<String, dynamic> json) {
    final now = DateTime.now();
    return SubscriptionPaymentModel(
      id: json['id'] as String? ?? '',
      subscriptionId: json['subscriptionId'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      grossAmountPaise: (json['grossAmountPaise'] as num?)?.toInt() ?? 0,
      discountPaise: (json['discountPaise'] as num?)?.toInt() ?? 0,
      taxPaise: (json['taxPaise'] as num?)?.toInt() ?? 0,
      netPaidPaise: (json['netPaidPaise'] as num?)?.toInt() ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      razorpayOrderId: json['razorpayOrderId'] as String?,
      razorpayPaymentId: json['razorpayPaymentId'] as String?,
      status: json['status'] as String? ?? 'PENDING',
      failureReason: json['failureReason'] as String?,
      paidAt: json['paidAt'] != null
          ? DateTime.tryParse(json['paidAt'].toString())
          : null,
      invoiceNumber: json['invoiceNumber'] as String?,
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ?? now,
    );
  }
}

class MySubscriptionsBundle {
  final UserSubscriptionModel? active;
  final List<UserSubscriptionModel> history;
  final List<SubscriptionPaymentModel> payments;
  final bool isOfflineCache;

  const MySubscriptionsBundle({
    this.active,
    this.history = const [],
    this.payments = const [],
    this.isOfflineCache = false,
  });

  factory MySubscriptionsBundle.fromJson(
    Map<String, dynamic> json, {
    bool isOfflineCache = false,
  }) {
    final activeMap = json['active'] as Map<String, dynamic>?;
    final historyRaw = json['history'] as List<dynamic>? ?? const [];
    final paymentsRaw = json['payments'] as List<dynamic>? ?? const [];
    return MySubscriptionsBundle(
      active: activeMap != null
          ? UserSubscriptionModel.fromJson(activeMap)
          : null,
      history: historyRaw
          .whereType<Map<String, dynamic>>()
          .map(UserSubscriptionModel.fromJson)
          .toList(),
      payments: paymentsRaw
          .whereType<Map<String, dynamic>>()
          .map(SubscriptionPaymentModel.fromJson)
          .toList(),
      isOfflineCache: isOfflineCache,
    );
  }
}

class ResolvedFeatureEntitlementModel {
  final String featureKey;
  final String name;
  final String module;
  final String valueType;
  final String rawValue;
  final Object typedValue;
  final String source;
  final int? usedCount;
  final int? remainingCount;
  final DateTime? expiresAt;

  const ResolvedFeatureEntitlementModel({
    required this.featureKey,
    required this.name,
    required this.module,
    required this.valueType,
    required this.rawValue,
    required this.typedValue,
    required this.source,
    this.usedCount,
    this.remainingCount,
    this.expiresAt,
  });

  bool get isBooleanEnabled =>
      typedValue == true || rawValue.toLowerCase() == 'true';

  int? get integerLimit {
    if (typedValue is int) return typedValue as int;
    return int.tryParse(rawValue);
  }

  factory ResolvedFeatureEntitlementModel.fromJson(Map<String, dynamic> json) {
    final rawVal = json['rawValue']?.toString() ?? '';
    final typedVal = json['typedValue'] ?? rawVal;
    return ResolvedFeatureEntitlementModel(
      featureKey: json['featureKey'] as String? ?? '',
      name: json['name'] as String? ?? '',
      module: json['module'] as String? ?? '',
      valueType: json['valueType'] as String? ?? 'STRING_ENUM',
      rawValue: rawVal,
      typedValue: typedVal,
      source: json['source'] as String? ?? 'FREE_DEFAULT',
      usedCount: (json['usedCount'] as num?)?.toInt(),
      remainingCount: (json['remainingCount'] as num?)?.toInt(),
      expiresAt: json['expiresAt'] != null
          ? DateTime.tryParse(json['expiresAt'].toString())
          : null,
    );
  }
}

class EntitlementSubscriptionHeader {
  final String id;
  final String planCode;
  final String planName;
  final SubscriptionStatus status;
  final DateTime currentPeriodEnd;
  final DateTime? graceEndsAt;

  const EntitlementSubscriptionHeader({
    required this.id,
    required this.planCode,
    required this.planName,
    required this.status,
    required this.currentPeriodEnd,
    this.graceEndsAt,
  });

  factory EntitlementSubscriptionHeader.fromJson(Map<String, dynamic> json) {
    final now = DateTime.now();
    return EntitlementSubscriptionHeader(
      id: json['id'] as String? ?? '',
      planCode: json['planCode'] as String? ?? '',
      planName: json['planName'] as String? ?? '',
      status: SubscriptionStatus.fromString(json['status'] as String?),
      currentPeriodEnd:
          DateTime.tryParse(json['currentPeriodEnd']?.toString() ?? '') ?? now,
      graceEndsAt: json['graceEndsAt'] != null
          ? DateTime.tryParse(json['graceEndsAt'].toString())
          : null,
    );
  }
}

class MyEntitlementsModel {
  final String userId;
  final EntitlementSubscriptionHeader? subscription;
  final Map<String, ResolvedFeatureEntitlementModel> features;
  final DateTime resolvedAt;
  final bool isOfflineCache;

  const MyEntitlementsModel({
    required this.userId,
    this.subscription,
    this.features = const {},
    required this.resolvedAt,
    this.isOfflineCache = false,
  });

  int get maxCommunities =>
      features['community.max_joined_hubs']?.integerLimit ?? 2;

  factory MyEntitlementsModel.fromJson(
    Map<String, dynamic> json, {
    bool isOfflineCache = false,
  }) {
    final subMap = json['subscription'] as Map<String, dynamic>?;
    final rawFeatures = json['features'] as Map<String, dynamic>? ?? const {};
    final parsed = <String, ResolvedFeatureEntitlementModel>{};
    rawFeatures.forEach((key, val) {
      if (val is Map<String, dynamic>) {
        parsed[key] = ResolvedFeatureEntitlementModel.fromJson(val);
      }
    });
    return MyEntitlementsModel(
      userId: json['userId'] as String? ?? '',
      subscription: subMap != null
          ? EntitlementSubscriptionHeader.fromJson(subMap)
          : null,
      features: parsed,
      resolvedAt:
          DateTime.tryParse(json['resolvedAt']?.toString() ?? '') ??
          DateTime.now(),
      isOfflineCache: isOfflineCache,
    );
  }
}

class PaymentQuoteModel {
  final int projectAmountPaise;
  final String currency;
  final int commissionBps;
  final String commissionPayerMode;
  final int gstOnCommissionBps;
  final int platformFeePaise;
  final int gstOnFeePaise;
  final int totalFeeWithGstPaise;
  final int creatorCommissionSharePaise;
  final int brandCommissionSharePaise;
  final int brandTotalPayablePaise;
  final int creatorNetReceivablePaise;
  final int? appliedDiscountBps;

  const PaymentQuoteModel({
    required this.projectAmountPaise,
    this.currency = 'INR',
    required this.commissionBps,
    required this.commissionPayerMode,
    required this.gstOnCommissionBps,
    required this.platformFeePaise,
    required this.gstOnFeePaise,
    required this.totalFeeWithGstPaise,
    required this.creatorCommissionSharePaise,
    required this.brandCommissionSharePaise,
    required this.brandTotalPayablePaise,
    required this.creatorNetReceivablePaise,
    this.appliedDiscountBps,
  });

  factory PaymentQuoteModel.fromJson(Map<String, dynamic> json) {
    return PaymentQuoteModel(
      projectAmountPaise: (json['projectAmountPaise'] as num?)?.toInt() ?? 0,
      currency: json['currency'] as String? ?? 'INR',
      commissionBps: (json['commissionBps'] as num?)?.toInt() ?? 0,
      commissionPayerMode:
          json['commissionPayerMode'] as String? ?? 'CREATOR_DEDUCTED',
      gstOnCommissionBps: (json['gstOnCommissionBps'] as num?)?.toInt() ?? 1800,
      platformFeePaise: (json['platformFeePaise'] as num?)?.toInt() ?? 0,
      gstOnFeePaise: (json['gstOnFeePaise'] as num?)?.toInt() ?? 0,
      totalFeeWithGstPaise:
          (json['totalFeeWithGstPaise'] as num?)?.toInt() ?? 0,
      creatorCommissionSharePaise:
          (json['creatorCommissionSharePaise'] as num?)?.toInt() ?? 0,
      brandCommissionSharePaise:
          (json['brandCommissionSharePaise'] as num?)?.toInt() ?? 0,
      brandTotalPayablePaise:
          (json['brandTotalPayablePaise'] as num?)?.toInt() ?? 0,
      creatorNetReceivablePaise:
          (json['creatorNetReceivablePaise'] as num?)?.toInt() ?? 0,
      appliedDiscountBps: (json['appliedDiscountBps'] as num?)?.toInt(),
    );
  }
}

enum PayoutAccountType {
  bankAccount,
  upi;

  String get apiValue =>
      this == PayoutAccountType.upi ? 'UPI' : 'BANK_ACCOUNT';

  static PayoutAccountType fromString(String? raw) =>
      (raw ?? '').trim().toUpperCase() == 'UPI'
      ? PayoutAccountType.upi
      : PayoutAccountType.bankAccount;
}

enum PayoutVerificationStatus {
  pending,
  verified,
  rejected;

  String get label {
    switch (this) {
      case PayoutVerificationStatus.verified:
        return 'Verified';
      case PayoutVerificationStatus.rejected:
        return 'Rejected';
      case PayoutVerificationStatus.pending:
        return 'Awaiting admin verification';
    }
  }

  static PayoutVerificationStatus fromString(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'VERIFIED':
        return PayoutVerificationStatus.verified;
      case 'REJECTED':
        return PayoutVerificationStatus.rejected;
      case 'PENDING':
      default:
        return PayoutVerificationStatus.pending;
    }
  }
}

enum PayoutMode {
  upi,
  imps,
  rtgs,
  neft;

  String get apiValue => name.toUpperCase();

  String get displayLabel {
    switch (this) {
      case PayoutMode.upi:
        return 'UPI Instant';
      case PayoutMode.imps:
        return 'IMPS';
      case PayoutMode.rtgs:
        return 'RTGS';
      case PayoutMode.neft:
        return 'NEFT';
    }
  }

  static PayoutMode fromString(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'IMPS':
        return PayoutMode.imps;
      case 'RTGS':
        return PayoutMode.rtgs;
      case 'NEFT':
        return PayoutMode.neft;
      case 'UPI':
      default:
        return PayoutMode.upi;
    }
  }
}

enum PayoutStatus {
  pendingReview,
  approvedStage1,
  approvedStage2,
  queued,
  processing,
  processed,
  failed,
  reversed,
  cancelled;

  String get displayLabel {
    switch (this) {
      case PayoutStatus.pendingReview:
        return 'Awaiting Approval';
      case PayoutStatus.approvedStage1:
        return 'Approved (1/2)';
      case PayoutStatus.approvedStage2:
      case PayoutStatus.queued:
      case PayoutStatus.processing:
        return 'Processing';
      case PayoutStatus.processed:
        return 'Paid';
      case PayoutStatus.failed:
      case PayoutStatus.reversed:
        return 'Failed / Reversed';
      case PayoutStatus.cancelled:
        return 'Cancelled';
    }
  }

  static PayoutStatus fromString(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'APPROVED_STAGE_1':
        return PayoutStatus.approvedStage1;
      case 'APPROVED_STAGE_2':
        return PayoutStatus.approvedStage2;
      case 'QUEUED':
        return PayoutStatus.queued;
      case 'PROCESSING':
        return PayoutStatus.processing;
      case 'PROCESSED':
        return PayoutStatus.processed;
      case 'FAILED':
        return PayoutStatus.failed;
      case 'REVERSED':
        return PayoutStatus.reversed;
      case 'CANCELLED':
        return PayoutStatus.cancelled;
      case 'PENDING_REVIEW':
      default:
        return PayoutStatus.pendingReview;
    }
  }
}

class PayoutAccountModel {
  final String id;
  final String userId;
  final PayoutAccountType accountType;
  final String accountHolderName;
  final String? maskedAccountNumber;
  final String? ifscCode;
  final String? bankName;
  final String? maskedVpa;
  final String? maskedPanNumber;
  final PayoutVerificationStatus verificationStatus;
  final String? rejectionReason;
  final bool isPrimary;
  final bool isActive;
  final DateTime createdAt;

  const PayoutAccountModel({
    required this.id,
    required this.userId,
    required this.accountType,
    required this.accountHolderName,
    this.maskedAccountNumber,
    this.ifscCode,
    this.bankName,
    this.maskedVpa,
    this.maskedPanNumber,
    required this.verificationStatus,
    this.rejectionReason,
    this.isPrimary = false,
    this.isActive = true,
    required this.createdAt,
  });

  String get displayTitle {
    if (accountType == PayoutAccountType.upi) {
      return maskedVpa ?? 'UPI VPA';
    }
    final bank = (bankName != null && bankName!.trim().isNotEmpty)
        ? '$bankName '
        : 'Bank ';
    return '$bank${maskedAccountNumber ?? '••••'}';
  }

  factory PayoutAccountModel.fromJson(Map<String, dynamic> json) {
    return PayoutAccountModel(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      accountType: PayoutAccountType.fromString(json['accountType'] as String?),
      accountHolderName: json['accountHolderName'] as String? ?? '',
      maskedAccountNumber: json['maskedAccountNumber'] as String?,
      ifscCode: json['ifscCode'] as String?,
      bankName: json['bankName'] as String?,
      maskedVpa: json['maskedVpa'] as String?,
      maskedPanNumber: json['maskedPanNumber'] as String?,
      verificationStatus: PayoutVerificationStatus.fromString(
        json['verificationStatus'] as String?,
      ),
      rejectionReason: json['rejectionReason'] as String?,
      isPrimary: json['isPrimary'] as bool? ?? false,
      isActive: json['isActive'] as bool? ?? true,
      createdAt:
          DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          DateTime.now(),
    );
  }
}

class PayoutWalletSummaryModel {
  final String userId;
  final String currency;
  final int totalReleasedEarnedPaise;
  final int inCoolingPeriodPaise;
  final int pendingOrProcessingPayoutsPaise;
  final int settledPayoutsPaise;
  final int withdrawablePaise;
  final int minPayoutPaise;
  final int maxSinglePayoutPaise;
  final int escrowHoldDays;
  final int? dualApprovalThresholdPaise;
  final int? tdsBps;
  final int? rtgsMinPaise;
  final int? upiMaxPaise;
  final bool isOfflineCache;

  const PayoutWalletSummaryModel({
    required this.userId,
    this.currency = 'INR',
    required this.totalReleasedEarnedPaise,
    required this.inCoolingPeriodPaise,
    required this.pendingOrProcessingPayoutsPaise,
    required this.settledPayoutsPaise,
    required this.withdrawablePaise,
    required this.minPayoutPaise,
    required this.maxSinglePayoutPaise,
    required this.escrowHoldDays,
    this.dualApprovalThresholdPaise,
    this.tdsBps,
    this.rtgsMinPaise,
    this.upiMaxPaise,
    this.isOfflineCache = false,
  });

  factory PayoutWalletSummaryModel.fromJson(
    Map<String, dynamic> json, {
    bool isOfflineCache = false,
  }) {
    return PayoutWalletSummaryModel(
      userId: json['userId'] as String? ?? '',
      currency: json['currency'] as String? ?? 'INR',
      totalReleasedEarnedPaise:
          (json['totalReleasedEarnedPaise'] as num?)?.toInt() ?? 0,
      inCoolingPeriodPaise:
          (json['inCoolingPeriodPaise'] as num?)?.toInt() ?? 0,
      pendingOrProcessingPayoutsPaise:
          (json['pendingOrProcessingPayoutsPaise'] as num?)?.toInt() ?? 0,
      settledPayoutsPaise: (json['settledPayoutsPaise'] as num?)?.toInt() ?? 0,
      withdrawablePaise: (json['withdrawablePaise'] as num?)?.toInt() ?? 0,
      minPayoutPaise: (json['minPayoutPaise'] as num?)?.toInt() ?? 10000,
      maxSinglePayoutPaise:
          (json['maxSinglePayoutPaise'] as num?)?.toInt() ?? 20000000,
      escrowHoldDays: (json['escrowHoldDays'] as num?)?.toInt() ?? 0,
      dualApprovalThresholdPaise: (json['dualApprovalThresholdPaise'] as num?)
          ?.toInt(),
      tdsBps: (json['tdsBps'] as num?)?.toInt(),
      rtgsMinPaise: (json['rtgsMinPaise'] as num?)?.toInt(),
      upiMaxPaise: (json['upiMaxPaise'] as num?)?.toInt(),
      isOfflineCache: isOfflineCache,
    );
  }
}

class PayoutRequestModel {
  final String id;
  final String userId;
  final String payoutAccountId;
  final PayoutMode mode;
  final int grossAmountPaise;
  final int payoutFeePaise;
  final int tdsPaise;
  final int netAmountPaise;
  final String currency;
  final PayoutStatus status;
  final DateTime requestedAt;
  final String? utr;
  final String? rejectionReason;
  final String? failureReason;
  final DateTime? processedAt;

  const PayoutRequestModel({
    required this.id,
    required this.userId,
    required this.payoutAccountId,
    required this.mode,
    required this.grossAmountPaise,
    required this.payoutFeePaise,
    required this.tdsPaise,
    required this.netAmountPaise,
    this.currency = 'INR',
    required this.status,
    required this.requestedAt,
    this.utr,
    this.rejectionReason,
    this.failureReason,
    this.processedAt,
  });

  factory PayoutRequestModel.fromJson(Map<String, dynamic> json) {
    final now = DateTime.now();
    return PayoutRequestModel(
      id: json['id'] as String? ?? '',
      userId: json['userId'] as String? ?? '',
      payoutAccountId: json['payoutAccountId'] as String? ?? '',
      mode: PayoutMode.fromString(json['mode'] as String?),
      grossAmountPaise: (json['grossAmountPaise'] as num?)?.toInt() ?? 0,
      payoutFeePaise: (json['payoutFeePaise'] as num?)?.toInt() ?? 0,
      tdsPaise: (json['tdsPaise'] as num?)?.toInt() ?? 0,
      netAmountPaise: (json['netPaidPaise'] ?? json['netAmountPaise']) is num
          ? ((json['netPaidPaise'] ?? json['netAmountPaise']) as num).toInt()
          : 0,
      currency: json['currency'] as String? ?? 'INR',
      status: PayoutStatus.fromString(json['status'] as String?),
      requestedAt:
          DateTime.tryParse(json['requestedAt']?.toString() ?? '') ??
          DateTime.tryParse(json['createdAt']?.toString() ?? '') ??
          now,
      utr: json['utr'] as String?,
      rejectionReason: json['rejectionReason'] as String?,
      failureReason: json['failureReason'] as String?,
      processedAt: json['processedAt'] != null
          ? DateTime.tryParse(json['processedAt'].toString())
          : null,
    );
  }
}

class FeatureLockedPayload {
  final String code;
  final String? featureKey;
  final int? usedCount;
  final int? limitValue;
  final String? resetAt;
  final String upgradePrompt;

  const FeatureLockedPayload({
    required this.code,
    this.featureKey,
    this.usedCount,
    this.limitValue,
    this.resetAt,
    required this.upgradePrompt,
  });

  static FeatureLockedPayload? tryParse(int? statusCode, dynamic data) {
    if (statusCode != 403 || data is! Map) return null;
    final code =
        (data['code'] ?? data['error'] ?? '')
            .toString()
            .trim()
            .toUpperCase();
    if (code != 'ENTITLEMENT_REQUIRED' &&
        code != 'FEATURE_LOCKED' &&
        code != 'QUOTA_EXCEEDED') {
      return null;
    }

    int? toInt(dynamic v) {
      if (v is num) return v.toInt();
      if (v is String) return int.tryParse(v);
      return null;
    }

    final used = toInt(data['usedCount'] ?? data['currentUsage']);
    final limit = toInt(data['limitValue'] ?? data['limit']);
    final resetAt = (data['resetAt'] ?? data['expiresAt'])?.toString();
    final prompt =
        (data['upgradePrompt'] ??
                data['detail'] ??
                data['message'] ??
                'Upgrade your CreatorPeep plan to unlock higher limits and pro features.')
            .toString();

    return FeatureLockedPayload(
      code: code,
      featureKey: data['featureKey']?.toString(),
      usedCount: used,
      limitValue: limit,
      resetAt: resetAt,
      upgradePrompt: prompt,
    );
  }
}
