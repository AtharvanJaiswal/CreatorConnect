import 'package:flutter/foundation.dart';
import '../../presentation/theme/module_g_theme.dart';

/// Backend assignment lifecycle statuses (`AssignmentStatus` enum in schema.prisma).
enum ModuleGAssignmentStatus {
  draft('DRAFT', 'Draft'),
  published('PUBLISHED', 'Live'),
  inProgress('IN_PROGRESS', 'In Progress'),
  completed('COMPLETED', 'Completed'),
  closed('CLOSED', 'Closed');

  final String apiValue;
  final String label;
  const ModuleGAssignmentStatus(this.apiValue, this.label);

  static ModuleGAssignmentStatus fromString(String? value) {
    final upper = (value ?? '').trim().toUpperCase();
    for (final item in values) {
      if (item.apiValue == upper) return item;
    }
    return ModuleGAssignmentStatus.published;
  }
}

/// Backend budget pricing structure (`BudgetType` enum in schema.prisma).
enum ModuleGBudgetType {
  fixed('FIXED', 'Fixed'),
  range('RANGE', 'Range'),
  hourly('HOURLY', 'Hourly');

  final String apiValue;
  final String label;
  const ModuleGBudgetType(this.apiValue, this.label);

  static ModuleGBudgetType fromString(String? value) {
    final upper = (value ?? '').trim().toUpperCase();
    for (final item in values) {
      if (item.apiValue == upper) return item;
    }
    return ModuleGBudgetType.fixed;
  }
}

/// Backend application lifecycle statuses (`ApplicationStatus` enum).
enum ModuleGApplicationStatus {
  submitted('SUBMITTED', 'Submitted'),
  underReview('UNDER_REVIEW', 'Under Review'),
  shortlisted('SHORTLISTED', 'Shortlisted'),
  accepted('ACCEPTED', 'Selected'),
  rejected('REJECTED', 'Rejected'),
  withdrawn('WITHDRAWN', 'Withdrawn');

  final String apiValue;
  final String label;
  const ModuleGApplicationStatus(this.apiValue, this.label);

  static ModuleGApplicationStatus fromString(String? value) {
    final upper = (value ?? '').trim().toUpperCase();
    for (final item in values) {
      if (item.apiValue == upper) return item;
    }
    return ModuleGApplicationStatus.submitted;
  }

  bool get canWithdraw =>
      this == submitted || this == underReview || this == shortlisted;

  bool get canShortlist => this == submitted || this == underReview;

  bool get canReject =>
      this == submitted || this == underReview || this == shortlisted;

  bool get canAccept => this == shortlisted;
}

/// Backend project lifecycle statuses (`ProjectStatus` enum).
enum ModuleGProjectStatus {
  inProgress('IN_PROGRESS', 'In Progress'),
  submitted('SUBMITTED', 'Submitted'),
  revisionRequested('REVISION_REQUESTED', 'Revision Requested'),
  approved('APPROVED', 'Approved'),
  completed('COMPLETED', 'Completed'),
  cancelled('CANCELLED', 'Cancelled'),
  disputed('DISPUTED', 'Disputed');

  final String apiValue;
  final String label;
  const ModuleGProjectStatus(this.apiValue, this.label);

  static ModuleGProjectStatus fromString(String? value) {
    final upper = (value ?? '').trim().toUpperCase();
    for (final item in values) {
      if (item.apiValue == upper) return item;
    }
    return ModuleGProjectStatus.inProgress;
  }

  int get timelineStepIndex {
    switch (this) {
      case inProgress:
        return 1; // Selected done, Working active
      case submitted:
      case revisionRequested:
      case approved:
        return 2; // Delivered active
      case completed:
        return 3; // Done
      case cancelled:
      case disputed:
        return 1;
    }
  }
}

/// Backend deliverable milestone statuses (`DeliverableStatus` enum).
enum ModuleGDeliverableStatus {
  pending('PENDING', 'Pending'),
  submitted('SUBMITTED', 'Submitted'),
  inReview('IN_REVIEW', 'In Review'),
  approved('APPROVED', 'Approved'),
  revisionRequested('REVISION_REQUESTED', 'Revision Requested');

  final String apiValue;
  final String label;
  const ModuleGDeliverableStatus(this.apiValue, this.label);

  static ModuleGDeliverableStatus fromString(String? value) {
    final upper = (value ?? '').trim().toUpperCase();
    for (final item in values) {
      if (item.apiValue == upper) return item;
    }
    return ModuleGDeliverableStatus.pending;
  }
}

/// Backend dispute statuses (`DisputeStatus` enum).
enum ModuleGDisputeStatus {
  open('OPEN', 'Submitted'),
  underReview('UNDER_REVIEW', 'In Review'),
  evidenceRequested('EVIDENCE_REQUESTED', 'Evidence Requested'),
  resolvedForClient('RESOLVED_FOR_CLIENT', 'Resolved (Brand)'),
  resolvedForCreator('RESOLVED_FOR_CREATOR', 'Resolved (Creator)'),
  closed('CLOSED', 'Closed');

  final String apiValue;
  final String label;
  const ModuleGDisputeStatus(this.apiValue, this.label);

  static ModuleGDisputeStatus fromString(String? value) {
    final upper = (value ?? '').trim().toUpperCase();
    for (final item in values) {
      if (item.apiValue == upper) return item;
    }
    return ModuleGDisputeStatus.open;
  }

  bool get isResolvedOrClosed =>
      this == resolvedForClient || this == resolvedForCreator || this == closed;

  int get progressIndex {
    switch (this) {
      case open:
        return 0;
      case underReview:
      case evidenceRequested:
        return 1;
      case resolvedForClient:
      case resolvedForCreator:
      case closed:
        return 2;
    }
  }
}

/// Backend dispute reasons (`DisputeReason` enum in contracts/disputes.ts).
enum ModuleGDisputeReason {
  missedDeadline('MISSED_DEADLINE', 'Missed Deadline'),
  deliverablePoorQuality('DELIVERABLE_POOR_QUALITY', 'Deliverable Mismatch'),
  unresponsiveParty('UNRESPONSIVE_PARTY', 'Unresponsive Party'),
  scopeMismatch('SCOPE_MISMATCH', 'Scope Dispute'),
  unauthorizedWork('UNAUTHORIZED_WORK', 'Unauthorized Work'),
  other('OTHER', 'Other');

  final String apiValue;
  final String label;
  const ModuleGDisputeReason(this.apiValue, this.label);

  static ModuleGDisputeReason fromString(String? value) {
    final upper = (value ?? '').trim().toUpperCase();
    for (final item in values) {
      if (item.apiValue == upper) return item;
    }
    return ModuleGDisputeReason.other;
  }
}

@immutable
class TaxonomyCategory {
  final String id;
  final String slug;
  final String name;
  final String? description;

  const TaxonomyCategory({
    required this.id,
    required this.slug,
    required this.name,
    this.description,
  });

  factory TaxonomyCategory.fromJson(Map<String, dynamic> json) {
    return TaxonomyCategory(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      description: json['description'] as String?,
    );
  }
}

@immutable
class TaxonomySkill {
  final String id;
  final String slug;
  final String name;

  const TaxonomySkill({
    required this.id,
    required this.slug,
    required this.name,
  });

  factory TaxonomySkill.fromJson(Map<String, dynamic> json) {
    return TaxonomySkill(
      id: (json['id'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
    );
  }
}

@immutable
class AssignmentRequirementEntity {
  final String id;
  final String title;
  final bool isMandatory;
  final DateTime? createdAt;

  const AssignmentRequirementEntity({
    required this.id,
    required this.title,
    this.isMandatory = true,
    this.createdAt,
  });

  factory AssignmentRequirementEntity.fromJson(Map<String, dynamic> json) {
    return AssignmentRequirementEntity(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      isMandatory: json['isMandatory'] as bool? ?? true,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
    );
  }

  Map<String, dynamic> toCreateJson() => {
        'title': title,
        'isMandatory': isMandatory,
      };
}

@immutable
class AssignmentBrandSummary {
  final String brandId;
  final String? ownerUserId;
  final String? companyName;
  final String? avatarUrl;
  final String? industry;
  final bool isVerified;

  const AssignmentBrandSummary({
    required this.brandId,
    this.ownerUserId,
    this.companyName,
    this.avatarUrl,
    this.industry,
    this.isVerified = false,
  });
}

@immutable
class AssignmentEntity {
  final String id;
  final String? assignmentCode;
  final String brandId;
  final String? categoryId;
  final String? categoryName;
  final String title;
  final String description;
  final ModuleGBudgetType budgetType;
  final int budgetMinMinor;
  final int budgetMaxMinor;
  final String currency;
  final DateTime deadline;
  final bool isRemote;
  final String? location;
  final ModuleGAssignmentStatus status;
  final int version;
  final List<AssignmentRequirementEntity> requirements;
  final DateTime createdAt;
  final DateTime updatedAt;

  /// Optional hydrated fields from public brand profile or owner endpoints.
  /// Null means unknown (never fabricated as 0 or placeholder brand).
  final AssignmentBrandSummary? brand;
  final int? applicantsCount;
  final bool? hasApplied;

  const AssignmentEntity({
    required this.id,
    this.assignmentCode,
    required this.brandId,
    this.categoryId,
    this.categoryName,
    required this.title,
    required this.description,
    required this.budgetType,
    required this.budgetMinMinor,
    required this.budgetMaxMinor,
    required this.currency,
    required this.deadline,
    required this.isRemote,
    this.location,
    required this.status,
    required this.version,
    this.requirements = const [],
    required this.createdAt,
    required this.updatedAt,
    this.brand,
    this.applicantsCount,
    this.hasApplied,
  });

  static String formatReferenceCode({
    required String id,
    DateTime? createdAt,
    String? explicitCode,
  }) {
    final provided = (explicitCode ?? '').trim();
    if (provided.isNotEmpty) return provided;
    final clean = id.replaceAll('-', '').toUpperCase();
    if (clean.isEmpty) return 'ASG-PENDING';
    final shortPart = clean.padRight(5, '0').substring(0, 5);
    final year = (createdAt ?? DateTime.now()).toUtc().year;
    return 'ASG-$year-$shortPart';
  }

  String get referenceCode => formatReferenceCode(
        id: id,
        createdAt: createdAt,
        explicitCode: assignmentCode,
      );

  String get budgetFormatted => ModuleGMoney.formatBudget(
        minMinor: budgetMinMinor,
        maxMinor: budgetMaxMinor,
        budgetType: budgetType.apiValue,
        currency: currency,
      );

  bool get isExpired => deadline.toUtc().isBefore(DateTime.now().toUtc());

  bool get isOpenForApplications =>
      status == ModuleGAssignmentStatus.published && !isExpired;

  String get locationLabel {
    final loc = (location ?? '').trim();
    if (loc.isNotEmpty && isRemote) return '$loc · Remote';
    if (loc.isNotEmpty) return loc;
    return isRemote ? 'Remote' : 'On-Site';
  }

  String get deliverablesSummary {
    if (requirements.isEmpty) {
      final trimmed = description.trim();
      if (trimmed.length <= 72) return trimmed;
      return '${trimmed.substring(0, 69)}…';
    }
    return requirements.take(3).map((r) => r.title).join(' · ');
  }

  AssignmentEntity copyWith({
    String? assignmentCode,
    String? categoryName,
    AssignmentBrandSummary? brand,
    int? applicantsCount,
    bool? hasApplied,
    ModuleGAssignmentStatus? status,
    int? version,
    String? title,
    String? description,
    DateTime? deadline,
    bool? isRemote,
    String? location,
  }) {
    return AssignmentEntity(
      id: id,
      assignmentCode: assignmentCode ?? this.assignmentCode,
      brandId: brandId,
      categoryId: categoryId,
      categoryName: categoryName ?? this.categoryName,
      title: title ?? this.title,
      description: description ?? this.description,
      budgetType: budgetType,
      budgetMinMinor: budgetMinMinor,
      budgetMaxMinor: budgetMaxMinor,
      currency: currency,
      deadline: deadline ?? this.deadline,
      isRemote: isRemote ?? this.isRemote,
      location: location ?? this.location,
      status: status ?? this.status,
      version: version ?? this.version,
      requirements: requirements,
      createdAt: createdAt,
      updatedAt: updatedAt,
      brand: brand ?? this.brand,
      applicantsCount: applicantsCount ?? this.applicantsCount,
      hasApplied: hasApplied ?? this.hasApplied,
    );
  }

  factory AssignmentEntity.fromJson(Map<String, dynamic> json) {
    final reqsRaw = json['requirements'] as List<dynamic>? ?? const [];
    return AssignmentEntity(
      id: (json['id'] ?? '').toString(),
      assignmentCode: (json['assignmentCode'] ?? json['referenceCode'])
          ?.toString(),
      brandId: (json['brandId'] ?? '').toString(),
      categoryId: json['categoryId'] as String?,
      title: (json['title'] ?? '').toString(),
      description: (json['description'] ?? '').toString(),
      budgetType: ModuleGBudgetType.fromString(json['budgetType'] as String?),
      budgetMinMinor: (json['budgetMin'] as num?)?.toInt() ?? 0,
      budgetMaxMinor: (json['budgetMax'] as num?)?.toInt() ?? 0,
      currency: (json['currency'] as String? ?? 'INR').toUpperCase(),
      deadline: DateTime.tryParse((json['deadline'] ?? '').toString()) ??
          DateTime.now().add(const Duration(days: 7)),
      isRemote: json['isRemote'] as bool? ?? true,
      location: json['location'] as String?,
      status: ModuleGAssignmentStatus.fromString(json['status'] as String?),
      version: (json['version'] as num?)?.toInt() ?? 1,
      requirements: reqsRaw
          .whereType<Map>()
          .map((e) => AssignmentRequirementEntity.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'brandId': brandId,
        'categoryId': categoryId,
        'title': title,
        'description': description,
        'budgetType': budgetType.apiValue,
        'budgetMin': budgetMinMinor,
        'budgetMax': budgetMaxMinor,
        'currency': currency,
        'deadline': deadline.toUtc().toIso8601String(),
        'isRemote': isRemote,
        'location': location,
        'status': status.apiValue,
        'version': version,
        'requirements': requirements
            .map((r) => {
                  'id': r.id,
                  'title': r.title,
                  'isMandatory': r.isMandatory,
                  if (r.createdAt != null)
                    'createdAt': r.createdAt!.toUtc().toIso8601String(),
                })
            .toList(),
        'createdAt': createdAt.toUtc().toIso8601String(),
        'updatedAt': updatedAt.toUtc().toIso8601String(),
      };
}

@immutable
class AssignmentSearchFilter {
  final String query;
  final String? categoryId;
  final String? categoryName;
  final int? budgetMinRupees;
  final int? budgetMaxRupees;
  final bool? isRemote;
  final String? location;
  final String sortBy; // 'relevance' | 'budgetHigh' | 'deadlineSoon'

  const AssignmentSearchFilter({
    this.query = '',
    this.categoryId,
    this.categoryName,
    this.budgetMinRupees,
    this.budgetMaxRupees,
    this.isRemote,
    this.location,
    this.sortBy = 'relevance',
  });

  bool get hasAnyFilter =>
      query.trim().isNotEmpty ||
      (categoryId != null && categoryId!.isNotEmpty) ||
      budgetMinRupees != null ||
      budgetMaxRupees != null ||
      isRemote != null ||
      (location != null && location!.trim().isNotEmpty);

  int get activeFilterCount {
    var count = 0;
    if (categoryId != null && categoryId!.isNotEmpty) count++;
    if (budgetMinRupees != null || budgetMaxRupees != null) count++;
    if (isRemote != null) count++;
    if (location != null && location!.trim().isNotEmpty) count++;
    return count;
  }

  AssignmentSearchFilter copyWith({
    String? query,
    String? categoryId,
    String? categoryName,
    bool clearCategory = false,
    int? budgetMinRupees,
    int? budgetMaxRupees,
    bool clearBudget = false,
    bool? isRemote,
    bool clearRemote = false,
    String? location,
    bool clearLocation = false,
    String? sortBy,
  }) {
    return AssignmentSearchFilter(
      query: query ?? this.query,
      categoryId: clearCategory ? null : (categoryId ?? this.categoryId),
      categoryName: clearCategory ? null : (categoryName ?? this.categoryName),
      budgetMinRupees:
          clearBudget ? null : (budgetMinRupees ?? this.budgetMinRupees),
      budgetMaxRupees:
          clearBudget ? null : (budgetMaxRupees ?? this.budgetMaxRupees),
      isRemote: clearRemote ? null : (isRemote ?? this.isRemote),
      location: clearLocation ? null : (location ?? this.location),
      sortBy: sortBy ?? this.sortBy,
    );
  }

  Map<String, dynamic> toQueryParameters({String? cursor, int limit = 20}) {
    final map = <String, dynamic>{'limit': limit};
    if (query.trim().isNotEmpty) map['q'] = query.trim();
    if (categoryId != null && categoryId!.isNotEmpty) {
      map['categoryId'] = categoryId;
    }
    if (budgetMinRupees != null && budgetMinRupees! >= 0) {
      map['budgetMin'] = ModuleGMoney.rupeesToMinorUnits(budgetMinRupees!);
    }
    if (budgetMaxRupees != null && budgetMaxRupees! >= 0) {
      map['budgetMax'] = ModuleGMoney.rupeesToMinorUnits(budgetMaxRupees!);
    }
    if (isRemote != null) {
      map['isRemote'] = isRemote;
    }
    if (location != null && location!.trim().isNotEmpty) {
      map['location'] = location!.trim();
    }
    if (cursor != null && cursor.isNotEmpty) {
      map['cursor'] = cursor;
    }
    return map;
  }
}

@immutable
class AssignmentSearchResult {
  final List<AssignmentEntity> items;
  final String? nextCursor;
  final bool hasMore;

  const AssignmentSearchResult({
    required this.items,
    this.nextCursor,
    this.hasMore = false,
  });
}

@immutable
class ApplicationHistoryEntry {
  final String id;
  final String applicationId;
  final ModuleGApplicationStatus fromStatus;
  final ModuleGApplicationStatus toStatus;
  final String actorId;
  final String? reason;
  final DateTime createdAt;

  const ApplicationHistoryEntry({
    required this.id,
    required this.applicationId,
    required this.fromStatus,
    required this.toStatus,
    required this.actorId,
    this.reason,
    required this.createdAt,
  });

  factory ApplicationHistoryEntry.fromJson(Map<String, dynamic> json) {
    return ApplicationHistoryEntry(
      id: (json['id'] ?? '').toString(),
      applicationId: (json['applicationId'] ?? '').toString(),
      fromStatus: ModuleGApplicationStatus.fromString(
        json['fromStatus'] as String?,
      ),
      toStatus: ModuleGApplicationStatus.fromString(json['toStatus'] as String?),
      actorId: (json['actorId'] ?? '').toString(),
      reason: json['reason'] as String?,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

@immutable
class ApplicantProfileSummary {
  final String userId;
  final String displayName;
  final String? avatarUrl;
  final String? city;
  final String? tagline;
  final bool isVerified;
  final double? averageRating;
  final int totalReviews;
  final List<String> categories;
  final List<String> skills;
  final List<Map<String, dynamic>> portfolioItems;

  const ApplicantProfileSummary({
    required this.userId,
    required this.displayName,
    this.avatarUrl,
    this.city,
    this.tagline,
    this.isVerified = false,
    this.averageRating,
    this.totalReviews = 0,
    this.categories = const [],
    this.skills = const [],
    this.portfolioItems = const [],
  });
}

@immutable
class ModuleGApplicationEntity {
  final String id;
  final String assignmentId;
  final String applicantId;
  final String coverLetter;
  final int proposedRateMinor;
  final String currency;
  final int? durationDays;
  final ModuleGApplicationStatus status;
  final int version;
  final List<ApplicationHistoryEntry> history;
  final DateTime createdAt;
  final DateTime updatedAt;

  /// Hydrated references from related endpoints (nullable).
  final AssignmentEntity? assignment;
  final ApplicantProfileSummary? applicantProfile;
  final String? projectId;

  const ModuleGApplicationEntity({
    required this.id,
    required this.assignmentId,
    required this.applicantId,
    required this.coverLetter,
    required this.proposedRateMinor,
    required this.currency,
    this.durationDays,
    required this.status,
    required this.version,
    this.history = const [],
    required this.createdAt,
    required this.updatedAt,
    this.assignment,
    this.applicantProfile,
    this.projectId,
  });

  String get proposedRateFormatted =>
      ModuleGMoney.formatMinorUnits(proposedRateMinor, currency: currency);

  ModuleGApplicationEntity copyWith({
    AssignmentEntity? assignment,
    ApplicantProfileSummary? applicantProfile,
    String? projectId,
    ModuleGApplicationStatus? status,
    int? version,
    List<ApplicationHistoryEntry>? history,
  }) {
    return ModuleGApplicationEntity(
      id: id,
      assignmentId: assignmentId,
      applicantId: applicantId,
      coverLetter: coverLetter,
      proposedRateMinor: proposedRateMinor,
      currency: currency,
      durationDays: durationDays,
      status: status ?? this.status,
      version: version ?? this.version,
      history: history ?? this.history,
      createdAt: createdAt,
      updatedAt: updatedAt,
      assignment: assignment ?? this.assignment,
      applicantProfile: applicantProfile ?? this.applicantProfile,
      projectId: projectId ?? this.projectId,
    );
  }

  factory ModuleGApplicationEntity.fromJson(Map<String, dynamic> json) {
    final histRaw = json['history'] as List<dynamic>? ?? const [];
    return ModuleGApplicationEntity(
      id: (json['id'] ?? '').toString(),
      assignmentId: (json['assignmentId'] ?? '').toString(),
      applicantId: (json['applicantId'] ?? '').toString(),
      coverLetter: (json['coverLetter'] ?? '').toString(),
      proposedRateMinor: (json['proposedRate'] as num?)?.toInt() ?? 0,
      currency: (json['currency'] as String? ?? 'INR').toUpperCase(),
      durationDays: (json['durationDays'] as num?)?.toInt(),
      status: ModuleGApplicationStatus.fromString(json['status'] as String?),
      version: (json['version'] as num?)?.toInt() ?? 1,
      history: histRaw
          .whereType<Map>()
          .map((e) => ApplicationHistoryEntry.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

@immutable
class ProjectDeliverableEntity {
  final String id;
  final String projectId;
  final String title;
  final String? description;
  final int amountMinor;
  final DateTime? dueDate;
  final ModuleGDeliverableStatus status;
  final int version;
  final String? submittedAssetId;
  final String? submissionNotes;
  final String? revisionNotes;
  final DateTime? submittedAt;
  final DateTime? approvedAt;
  final DateTime createdAt;
  final DateTime updatedAt;

  const ProjectDeliverableEntity({
    required this.id,
    required this.projectId,
    required this.title,
    this.description,
    required this.amountMinor,
    this.dueDate,
    required this.status,
    required this.version,
    this.submittedAssetId,
    this.submissionNotes,
    this.revisionNotes,
    this.submittedAt,
    this.approvedAt,
    required this.createdAt,
    required this.updatedAt,
  });

  factory ProjectDeliverableEntity.fromJson(Map<String, dynamic> json) {
    return ProjectDeliverableEntity(
      id: (json['id'] ?? '').toString(),
      projectId: (json['projectId'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      description: json['description'] as String?,
      amountMinor: (json['amount'] as num?)?.toInt() ?? 0,
      dueDate: json['dueDate'] != null
          ? DateTime.tryParse(json['dueDate'].toString())
          : null,
      status: ModuleGDeliverableStatus.fromString(json['status'] as String?),
      version: (json['version'] as num?)?.toInt() ?? 1,
      submittedAssetId: json['submittedAssetId'] as String?,
      submissionNotes: json['submissionNotes'] as String?,
      revisionNotes: json['revisionNotes'] as String?,
      submittedAt: json['submittedAt'] != null
          ? DateTime.tryParse(json['submittedAt'].toString())
          : null,
      approvedAt: json['approvedAt'] != null
          ? DateTime.tryParse(json['approvedAt'].toString())
          : null,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

@immutable
class DeliverableSubmissionEntity {
  final String id;
  final String deliverableId;
  final int version;
  final String submittedById;
  final String? submittedAssetId;
  final String? submissionNotes;
  final ModuleGDeliverableStatus reviewStatus;
  final String? reviewedById;
  final String? reviewNotes;
  final DateTime submittedAt;
  final DateTime? reviewedAt;

  const DeliverableSubmissionEntity({
    required this.id,
    required this.deliverableId,
    required this.version,
    required this.submittedById,
    this.submittedAssetId,
    this.submissionNotes,
    required this.reviewStatus,
    this.reviewedById,
    this.reviewNotes,
    required this.submittedAt,
    this.reviewedAt,
  });

  factory DeliverableSubmissionEntity.fromJson(Map<String, dynamic> json) {
    return DeliverableSubmissionEntity(
      id: (json['id'] ?? '').toString(),
      deliverableId: (json['deliverableId'] ?? '').toString(),
      version: (json['version'] as num?)?.toInt() ?? 1,
      submittedById: (json['submittedById'] ?? '').toString(),
      submittedAssetId: json['submittedAssetId'] as String?,
      submissionNotes: json['submissionNotes'] as String?,
      reviewStatus: ModuleGDeliverableStatus.fromString(
        json['reviewStatus'] as String?,
      ),
      reviewedById: json['reviewedById'] as String?,
      reviewNotes: json['reviewNotes'] as String?,
      submittedAt: DateTime.tryParse((json['submittedAt'] ?? '').toString()) ??
          DateTime.now(),
      reviewedAt: json['reviewedAt'] != null
          ? DateTime.tryParse(json['reviewedAt'].toString())
          : null,
    );
  }
}

@immutable
class DeliverableAttachmentEntity {
  final String id;
  final String originalName;
  final String mimeType;
  final int byteSize;
  final String mediaType;
  final String status;
  final String? downloadUrl;
  final DateTime? expiresAt;

  const DeliverableAttachmentEntity({
    required this.id,
    required this.originalName,
    required this.mimeType,
    required this.byteSize,
    required this.mediaType,
    required this.status,
    this.downloadUrl,
    this.expiresAt,
  });

  factory DeliverableAttachmentEntity.fromJson(Map<String, dynamic> json) {
    return DeliverableAttachmentEntity(
      id: (json['id'] ?? '').toString(),
      originalName: (json['originalName'] ?? '').toString(),
      mimeType: (json['mimeType'] ?? '').toString(),
      byteSize: (json['byteSize'] as num?)?.toInt() ?? 0,
      mediaType: (json['mediaType'] ?? '').toString(),
      status: (json['status'] ?? '').toString(),
      downloadUrl: json['downloadUrl'] as String?,
      expiresAt: json['expiresAt'] != null
          ? DateTime.tryParse(json['expiresAt'].toString())
          : null,
    );
  }
}

@immutable
class ModuleGProjectEntity {
  final String id;
  final String assignmentId;
  final String? assignmentCode;
  final String applicationId;
  final String clientId;
  final String talentId;
  final String? clientName;
  final String? clientAvatarUrl;
  final String? talentName;
  final String? talentAvatarUrl;
  final String title;
  final String? description;
  final int totalAmountMinor;
  final String currency;
  final ModuleGProjectStatus status;
  final int version;
  final DateTime startedAt;
  final DateTime? completedAt;
  final DateTime? cancelledAt;
  final DateTime createdAt;
  final DateTime updatedAt;
  final List<ProjectDeliverableEntity> deliverables;

  const ModuleGProjectEntity({
    required this.id,
    required this.assignmentId,
    this.assignmentCode,
    required this.applicationId,
    required this.clientId,
    required this.talentId,
    this.clientName,
    this.clientAvatarUrl,
    this.talentName,
    this.talentAvatarUrl,
    required this.title,
    this.description,
    required this.totalAmountMinor,
    required this.currency,
    required this.status,
    required this.version,
    required this.startedAt,
    this.completedAt,
    this.cancelledAt,
    required this.createdAt,
    required this.updatedAt,
    this.deliverables = const [],
  });

  String get totalAmountFormatted =>
      ModuleGMoney.formatMinorUnits(totalAmountMinor, currency: currency);

  String get assignmentReferenceCode => AssignmentEntity.formatReferenceCode(
        id: assignmentId.isNotEmpty ? assignmentId : id,
        createdAt: createdAt,
        explicitCode: assignmentCode,
      );

  factory ModuleGProjectEntity.fromJson(Map<String, dynamic> json) {
    final delivsRaw = json['deliverables'] as List<dynamic>? ?? const [];
    return ModuleGProjectEntity(
      id: (json['id'] ?? '').toString(),
      assignmentId: (json['assignmentId'] ?? '').toString(),
      assignmentCode: (json['assignmentCode'] ?? json['referenceCode'])
          ?.toString(),
      applicationId: (json['applicationId'] ?? '').toString(),
      clientId: (json['clientId'] ?? '').toString(),
      talentId: (json['talentId'] ?? '').toString(),
      clientName: json['clientName']?.toString(),
      clientAvatarUrl: json['clientAvatarUrl']?.toString(),
      talentName: json['talentName']?.toString(),
      talentAvatarUrl: json['talentAvatarUrl']?.toString(),
      title: (json['title'] ?? '').toString(),
      description: json['description'] as String?,
      totalAmountMinor: (json['totalAmount'] as num?)?.toInt() ?? 0,
      currency: (json['currency'] as String? ?? 'INR').toUpperCase(),
      status: ModuleGProjectStatus.fromString(json['status'] as String?),
      version: (json['version'] as num?)?.toInt() ?? 1,
      startedAt: DateTime.tryParse((json['startedAt'] ?? '').toString()) ??
          DateTime.now(),
      completedAt: json['completedAt'] != null
          ? DateTime.tryParse(json['completedAt'].toString())
          : null,
      cancelledAt: json['cancelledAt'] != null
          ? DateTime.tryParse(json['cancelledAt'].toString())
          : null,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()) ??
          DateTime.now(),
      deliverables: delivsRaw
          .whereType<Map>()
          .map((e) => ProjectDeliverableEntity.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
    );
  }
}

@immutable
class EscrowBalanceEntity {
  final String projectId;
  final int balanceMinor;
  final String currency;

  const EscrowBalanceEntity({
    required this.projectId,
    required this.balanceMinor,
    required this.currency,
  });

  String get balanceFormatted =>
      ModuleGMoney.formatMinorUnits(balanceMinor, currency: currency);

  factory EscrowBalanceEntity.fromJson(Map<String, dynamic> json) {
    return EscrowBalanceEntity(
      projectId: (json['projectId'] ?? '').toString(),
      balanceMinor: (json['balance'] as num?)?.toInt() ?? 0,
      currency: (json['currency'] as String? ?? 'INR').toUpperCase(),
    );
  }
}

@immutable
class ProjectCancellationEntity {
  final String id;
  final String projectId;
  final String requestedById;
  final String reason;
  final String status; // PENDING | APPROVED | REJECTED | WITHDRAWN
  final String? decidedById;
  final String? decisionReason;
  final DateTime? decidedAt;
  final DateTime createdAt;

  const ProjectCancellationEntity({
    required this.id,
    required this.projectId,
    required this.requestedById,
    required this.reason,
    required this.status,
    this.decidedById,
    this.decisionReason,
    this.decidedAt,
    required this.createdAt,
  });

  factory ProjectCancellationEntity.fromJson(Map<String, dynamic> json) {
    return ProjectCancellationEntity(
      id: (json['id'] ?? '').toString(),
      projectId: (json['projectId'] ?? '').toString(),
      requestedById: (json['requestedById'] ?? '').toString(),
      reason: (json['reason'] ?? '').toString(),
      status: (json['status'] ?? 'PENDING').toString().toUpperCase(),
      decidedById: json['decidedById'] as String?,
      decisionReason: json['decisionReason'] as String?,
      decidedAt: json['decidedAt'] != null
          ? DateTime.tryParse(json['decidedAt'].toString())
          : null,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

@immutable
class DisputeEvidenceEntity {
  final String id;
  final String disputeId;
  final String uploadedById;
  final String? mediaAssetId;
  final String title;
  final String? description;
  final DateTime createdAt;

  const DisputeEvidenceEntity({
    required this.id,
    required this.disputeId,
    required this.uploadedById,
    this.mediaAssetId,
    required this.title,
    this.description,
    required this.createdAt,
  });

  factory DisputeEvidenceEntity.fromJson(Map<String, dynamic> json) {
    return DisputeEvidenceEntity(
      id: (json['id'] ?? '').toString(),
      disputeId: (json['disputeId'] ?? '').toString(),
      uploadedById: (json['uploadedById'] ?? '').toString(),
      mediaAssetId: json['mediaAssetId'] as String?,
      title: (json['title'] ?? '').toString(),
      description: json['description'] as String?,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

@immutable
class DisputeHistoryEntity {
  final String id;
  final String disputeId;
  final ModuleGDisputeStatus fromStatus;
  final ModuleGDisputeStatus toStatus;
  final String actorId;
  final String? reason;
  final DateTime createdAt;

  const DisputeHistoryEntity({
    required this.id,
    required this.disputeId,
    required this.fromStatus,
    required this.toStatus,
    required this.actorId,
    this.reason,
    required this.createdAt,
  });

  factory DisputeHistoryEntity.fromJson(Map<String, dynamic> json) {
    return DisputeHistoryEntity(
      id: (json['id'] ?? '').toString(),
      disputeId: (json['disputeId'] ?? '').toString(),
      fromStatus: ModuleGDisputeStatus.fromString(json['fromStatus'] as String?),
      toStatus: ModuleGDisputeStatus.fromString(json['toStatus'] as String?),
      actorId: (json['actorId'] ?? '').toString(),
      reason: json['reason'] as String?,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

@immutable
class ModuleGDisputeEntity {
  final String id;
  final String projectId;
  final String? deliverableId;
  final String openedById;
  final ModuleGDisputeReason reason;
  final String description;
  final ModuleGDisputeStatus status;
  final DateTime? deadline;
  final String? resolutionReason;
  final String? resolutionNotes;
  final DateTime? resolvedAt;
  final DateTime? closedAt;
  final int version;
  final DateTime createdAt;
  final DateTime updatedAt;
  final List<DisputeEvidenceEntity> evidence;
  final List<DisputeHistoryEntity> history;

  const ModuleGDisputeEntity({
    required this.id,
    required this.projectId,
    this.deliverableId,
    required this.openedById,
    required this.reason,
    required this.description,
    required this.status,
    this.deadline,
    this.resolutionReason,
    this.resolutionNotes,
    this.resolvedAt,
    this.closedAt,
    required this.version,
    required this.createdAt,
    required this.updatedAt,
    this.evidence = const [],
    this.history = const [],
  });

  String get caseCode {
    final compact = id.replaceAll('-', '');
    final suffix = compact.length >= 6
        ? compact.substring(compact.length - 6).toUpperCase()
        : compact.toUpperCase();
    return 'DSP-$suffix';
  }

  factory ModuleGDisputeEntity.fromJson(Map<String, dynamic> json) {
    final evRaw = json['evidence'] as List<dynamic>? ?? const [];
    final histRaw = json['history'] as List<dynamic>? ?? const [];
    return ModuleGDisputeEntity(
      id: (json['id'] ?? '').toString(),
      projectId: (json['projectId'] ?? '').toString(),
      deliverableId: json['deliverableId'] as String?,
      openedById: (json['openedById'] ?? '').toString(),
      reason: ModuleGDisputeReason.fromString(json['reason'] as String?),
      description: (json['description'] ?? '').toString(),
      status: ModuleGDisputeStatus.fromString(json['status'] as String?),
      deadline: json['deadline'] != null
          ? DateTime.tryParse(json['deadline'].toString())
          : null,
      resolutionReason: json['resolutionReason'] as String?,
      resolutionNotes: json['resolutionNotes'] as String?,
      resolvedAt: json['resolvedAt'] != null
          ? DateTime.tryParse(json['resolvedAt'].toString())
          : null,
      closedAt: json['closedAt'] != null
          ? DateTime.tryParse(json['closedAt'].toString())
          : null,
      version: (json['version'] as num?)?.toInt() ?? 1,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
      updatedAt: DateTime.tryParse((json['updatedAt'] ?? '').toString()) ??
          DateTime.now(),
      evidence: evRaw
          .whereType<Map>()
          .map((e) => DisputeEvidenceEntity.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
      history: histRaw
          .whereType<Map>()
          .map((e) => DisputeHistoryEntity.fromJson(Map<String, dynamic>.from(e)))
          .toList(),
    );
  }
}

@immutable
class ProjectReviewEntity {
  final String id;
  final String projectId;
  final String reviewerId;
  final String revieweeId;
  final int rating;
  final int? communicationRating;
  final int? qualityRating;
  final int? adherenceRating;
  final String feedback;
  final String status;
  final int editCount;
  final DateTime createdAt;

  const ProjectReviewEntity({
    required this.id,
    required this.projectId,
    required this.reviewerId,
    required this.revieweeId,
    required this.rating,
    this.communicationRating,
    this.qualityRating,
    this.adherenceRating,
    required this.feedback,
    required this.status,
    required this.editCount,
    required this.createdAt,
  });

  bool get canEditWithin48Hours =>
      status.toUpperCase() != 'HIDDEN' &&
      status.toUpperCase() != 'REMOVED' &&
      DateTime.now().toUtc().difference(createdAt.toUtc()) <=
          const Duration(hours: 48);

  factory ProjectReviewEntity.fromJson(Map<String, dynamic> json) {
    return ProjectReviewEntity(
      id: (json['id'] ?? '').toString(),
      projectId: (json['projectId'] ?? '').toString(),
      reviewerId: (json['reviewerId'] ?? '').toString(),
      revieweeId: (json['revieweeId'] ?? '').toString(),
      rating: (json['rating'] as num?)?.toInt() ?? 5,
      communicationRating: (json['communicationRating'] as num?)?.toInt(),
      qualityRating: (json['qualityRating'] as num?)?.toInt(),
      adherenceRating: (json['adherenceRating'] as num?)?.toInt(),
      feedback: (json['feedback'] ?? '').toString(),
      status: (json['status'] ?? 'PUBLISHED').toString(),
      editCount: (json['editCount'] as num?)?.toInt() ?? 0,
      createdAt: DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

/// Authoritative role permission helper aligned with backend route guards.
@immutable
class UserRoleContext {
  final String userId;
  final List<String> roles;
  final String activeRole;
  final String? brandProfileId;
  final String? brandName;
  final String? brandAvatarUrl;
  final bool isBrandVerified;
  final bool hasCreatorProfile;
  final bool hasProfessionalProfile;
  final bool hasPodcasterProfile;

  const UserRoleContext({
    required this.userId,
    this.roles = const [],
    this.activeRole = 'CREATOR',
    this.brandProfileId,
    this.brandName,
    this.brandAvatarUrl,
    this.isBrandVerified = false,
    this.hasCreatorProfile = false,
    this.hasProfessionalProfile = false,
    this.hasPodcasterProfile = false,
  });

  bool get hasBrandRole => roles.any((r) => r.toUpperCase() == 'BRAND');

  bool get hasCreatorRole => roles.any((r) => r.toUpperCase() == 'CREATOR');

  bool get hasProfessionalRole =>
      roles.any((r) => r.toUpperCase() == 'PROFESSIONAL');

  bool get hasPodcasterRole =>
      roles.any((r) => r.toUpperCase() == 'PODCASTER');

  /// `AssignmentsService.createAssignment` requires BRAND role + BrandProfile.
  bool get canCreateBrandAssignment =>
      hasBrandRole && (brandProfileId != null && brandProfileId!.isNotEmpty);

  /// `ApplicationsService.apply` requires CREATOR or PROFESSIONAL role.
  /// PODCASTER alone is NOT permitted by the backend.
  bool get canApplyToAssignments => hasCreatorRole || hasProfessionalRole;

  bool isOwnerOfAssignment(AssignmentEntity assignment) =>
      brandProfileId != null &&
      brandProfileId!.isNotEmpty &&
      assignment.brandId == brandProfileId;
}
