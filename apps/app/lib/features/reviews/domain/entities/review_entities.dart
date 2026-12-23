import 'package:flutter/foundation.dart';

enum ReviewStatus {
  published('PUBLISHED'),
  flagged('FLAGGED'),
  hidden('HIDDEN'),
  removed('REMOVED');

  final String apiValue;
  const ReviewStatus(this.apiValue);

  static ReviewStatus fromApi(String? raw) {
    switch ((raw ?? '').trim().toUpperCase()) {
      case 'FLAGGED':
        return ReviewStatus.flagged;
      case 'HIDDEN':
        return ReviewStatus.hidden;
      case 'REMOVED':
        return ReviewStatus.removed;
      case 'PUBLISHED':
      default:
        return ReviewStatus.published;
    }
  }
}

enum ReviewReportReason {
  spam('SPAM', 'Contact details or spam', 'Links, solicitation, or unsolicited spam'),
  harassment('HARASSMENT', 'Harassment or abusive language', 'Personal attacks, threats, or abusive tone'),
  defamation('DEFAMATION', 'False or misleading claim', 'Factually false statements about deliverables or payment'),
  inappropriateContent('INAPPROPRIATE_CONTENT', 'Inappropriate content', 'Offensive or policy-violating remarks'),
  conflictOfInterest('CONFLICT_OF_INTEREST', 'Conflict of interest', 'Coordinated, biased, or non-genuine review'),
  other('OTHER', 'Other policy violation', 'Something else that violates review guidelines');

  final String apiValue;
  final String label;
  final String subtitle;

  const ReviewReportReason(this.apiValue, this.label, this.subtitle);
}

@immutable
class PeerReviewEntity {
  static const Duration editWindow = Duration(hours: 48);
  static const int minFeedbackLength = 10;
  static const int maxFeedbackLength = 2000;
  static const int minReportDetailsLength = 10;
  static const int maxReportDetailsLength = 1000;

  final String id;
  final String projectId;
  final String? projectTitle;
  final String reviewerId;
  final String revieweeId;
  final int rating;
  final int? communicationRating;
  final int? qualityRating;
  final int? adherenceRating;
  final String feedback;
  final ReviewStatus status;
  final int editCount;
  final DateTime? editedAt;
  final DateTime createdAt;
  final DateTime updatedAt;
  final String? reviewerName;
  final String? reviewerAvatarUrl;
  final String? revieweeName;
  final String? revieweeAvatarUrl;

  const PeerReviewEntity({
    required this.id,
    required this.projectId,
    this.projectTitle,
    required this.reviewerId,
    required this.revieweeId,
    required this.rating,
    this.communicationRating,
    this.qualityRating,
    this.adherenceRating,
    required this.feedback,
    required this.status,
    required this.editCount,
    this.editedAt,
    required this.createdAt,
    required this.updatedAt,
    this.reviewerName,
    this.reviewerAvatarUrl,
    this.revieweeName,
    this.revieweeAvatarUrl,
  });

  /// Exact 48-hour edit deadline derived from backend `ReviewsService.EDIT_WINDOW_MS` (`createdAt + 48h`).
  DateTime get editableUntil => createdAt.toUtc().add(editWindow);

  bool get isModerationLocked =>
      status == ReviewStatus.hidden || status == ReviewStatus.removed;

  bool get isVisiblePublicly =>
      status == ReviewStatus.published || status == ReviewStatus.flagged;

  bool isEditableBy(String? currentUserId, {DateTime? now}) {
    if (currentUserId == null || currentUserId.trim().isEmpty) return false;
    if (reviewerId != currentUserId.trim()) return false;
    if (isModerationLocked) return false;
    final refNow = (now ?? DateTime.now()).toUtc();
    return refNow.difference(createdAt.toUtc()) <= editWindow;
  }

  Duration remainingEditWindow({DateTime? now}) {
    final refNow = (now ?? DateTime.now()).toUtc();
    final diff = editableUntil.difference(refNow);
    return diff.isNegative ? Duration.zero : diff;
  }

  String remainingEditLabel({DateTime? now}) {
    if (isModerationLocked) return 'Edit locked';
    final rem = remainingEditWindow(now: now);
    if (rem <= Duration.zero) return 'Edit window closed';
    if (rem.inHours >= 1) {
      return 'Editable for ${rem.inHours}h left';
    }
    final mins = rem.inMinutes.clamp(1, 59);
    return 'Editable for ${mins}m left';
  }

  PeerReviewEntity copyWith({
    String? projectTitle,
    int? rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    String? feedback,
    ReviewStatus? status,
    int? editCount,
    DateTime? editedAt,
    DateTime? updatedAt,
    String? reviewerName,
    String? reviewerAvatarUrl,
    String? revieweeName,
    String? revieweeAvatarUrl,
  }) {
    return PeerReviewEntity(
      id: id,
      projectId: projectId,
      projectTitle: projectTitle ?? this.projectTitle,
      reviewerId: reviewerId,
      revieweeId: revieweeId,
      rating: rating ?? this.rating,
      communicationRating: communicationRating ?? this.communicationRating,
      qualityRating: qualityRating ?? this.qualityRating,
      adherenceRating: adherenceRating ?? this.adherenceRating,
      feedback: feedback ?? this.feedback,
      status: status ?? this.status,
      editCount: editCount ?? this.editCount,
      editedAt: editedAt ?? this.editedAt,
      createdAt: createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
      reviewerName: reviewerName ?? this.reviewerName,
      reviewerAvatarUrl: reviewerAvatarUrl ?? this.reviewerAvatarUrl,
      revieweeName: revieweeName ?? this.revieweeName,
      revieweeAvatarUrl: revieweeAvatarUrl ?? this.revieweeAvatarUrl,
    );
  }

  static String? _parsePersonName(dynamic raw) {
    if (raw is! Map) return null;
    final direct = (raw['name'] ?? raw['displayName'] ?? '').toString().trim();
    if (direct.isNotEmpty) return direct;
    final first = (raw['firstName'] ?? '').toString().trim();
    final last = (raw['lastName'] ?? '').toString().trim();
    final joined = [first, last].where((s) => s.isNotEmpty).join(' ').trim();
    return joined.isNotEmpty ? joined : null;
  }

  static String? _parseAvatar(dynamic raw) {
    if (raw is! Map) return null;
    final url = raw['avatarUrl']?.toString().trim() ?? '';
    return url.isNotEmpty ? url : null;
  }

  factory PeerReviewEntity.fromJson(Map<String, dynamic> json) {
    final created =
        DateTime.tryParse((json['createdAt'] ?? '').toString()) ??
        DateTime.now().toUtc();
    final updated =
        DateTime.tryParse((json['updatedAt'] ?? '').toString()) ?? created;
    final edited = DateTime.tryParse((json['editedAt'] ?? '').toString());
    final projectMap = json['project'] is Map
        ? Map<String, dynamic>.from(json['project'] as Map)
        : null;

    return PeerReviewEntity(
      id: (json['id'] ?? '').toString(),
      projectId: (json['projectId'] ?? '').toString(),
      projectTitle:
          (json['projectTitle'] ?? projectMap?['title'])?.toString().trim(),
      reviewerId: (json['reviewerId'] ?? '').toString(),
      revieweeId: (json['revieweeId'] ?? '').toString(),
      rating: (json['rating'] as num?)?.toInt().clamp(1, 5) ?? 5,
      communicationRating: (json['communicationRating'] as num?)?.toInt(),
      qualityRating: (json['qualityRating'] as num?)?.toInt(),
      adherenceRating: (json['adherenceRating'] as num?)?.toInt(),
      feedback: (json['feedback'] ?? '').toString(),
      status: ReviewStatus.fromApi(json['status']?.toString()),
      editCount: (json['editCount'] as num?)?.toInt() ?? 0,
      editedAt: edited,
      createdAt: created,
      updatedAt: updated,
      reviewerName:
          _parsePersonName(json['reviewer']) ??
          json['reviewerName']?.toString() ??
          json['brandName']?.toString(),
      reviewerAvatarUrl:
          _parseAvatar(json['reviewer']) ?? json['reviewerAvatarUrl']?.toString(),
      revieweeName:
          _parsePersonName(json['reviewee']) ?? json['revieweeName']?.toString(),
      revieweeAvatarUrl:
          _parseAvatar(json['reviewee']) ?? json['revieweeAvatarUrl']?.toString(),
    );
  }
}

@immutable
class PendingReviewEntity {
  final String projectId;
  final String projectTitle;
  final DateTime? completedAt;
  final String counterpartyId;
  final String counterpartyName;
  final String? counterpartyAvatarUrl;
  final String counterpartyRole;

  const PendingReviewEntity({
    required this.projectId,
    required this.projectTitle,
    this.completedAt,
    required this.counterpartyId,
    required this.counterpartyName,
    this.counterpartyAvatarUrl,
    required this.counterpartyRole,
  });

  factory PendingReviewEntity.fromJson(Map<String, dynamic> json) {
    final cp = json['counterparty'] is Map
        ? Map<String, dynamic>.from(json['counterparty'] as Map)
        : const <String, dynamic>{};
    final avatarRaw = cp['avatarUrl']?.toString().trim() ?? '';
    return PendingReviewEntity(
      projectId: (json['projectId'] ?? '').toString(),
      projectTitle: (json['projectTitle'] ?? 'Completed Project').toString(),
      completedAt: DateTime.tryParse((json['completedAt'] ?? '').toString()),
      counterpartyId: (cp['id'] ?? '').toString(),
      counterpartyName: (cp['name'] ?? 'Collaborator').toString(),
      counterpartyAvatarUrl: avatarRaw.isNotEmpty ? avatarRaw : null,
      counterpartyRole: (cp['role'] ?? 'CREATOR').toString(),
    );
  }
}

@immutable
class ReputationSummaryEntity {
  final String userId;
  final int totalReviews;
  final double? averageRating;
  final double? bayesianScore;
  final Map<int, int> ratingDistribution;
  final double? communicationAverage;
  final double? qualityAverage;
  final double? adherenceAverage;
  final int completedProjectCount;

  const ReputationSummaryEntity({
    required this.userId,
    required this.totalReviews,
    this.averageRating,
    this.bayesianScore,
    this.ratingDistribution = const {1: 0, 2: 0, 3: 0, 4: 0, 5: 0},
    this.communicationAverage,
    this.qualityAverage,
    this.adherenceAverage,
    this.completedProjectCount = 0,
  });

  bool get hasReviews => totalReviews > 0 && averageRating != null;

  factory ReputationSummaryEntity.empty(String userId) => ReputationSummaryEntity(
    userId: userId,
    totalReviews: 0,
  );

  factory ReputationSummaryEntity.fromJson(Map<String, dynamic> json) {
    final distRaw = json['ratingDistribution'] is Map
        ? Map<dynamic, dynamic>.from(json['ratingDistribution'] as Map)
        : const <dynamic, dynamic>{};
    final dist = <int, int>{
      for (var star = 1; star <= 5; star++)
        star: (distRaw['$star'] as num? ?? distRaw[star] as num?)?.toInt() ?? 0,
    };
    final catRaw = json['categoryAverages'] is Map
        ? Map<String, dynamic>.from(json['categoryAverages'] as Map)
        : const <String, dynamic>{};

    return ReputationSummaryEntity(
      userId: (json['userId'] ?? '').toString(),
      totalReviews: (json['totalReviews'] as num?)?.toInt() ?? 0,
      averageRating: (json['averageRating'] as num?)?.toDouble(),
      bayesianScore: (json['bayesianScore'] as num?)?.toDouble(),
      ratingDistribution: dist,
      communicationAverage: (catRaw['communication'] as num?)?.toDouble(),
      qualityAverage: (catRaw['quality'] as num?)?.toDouble(),
      adherenceAverage: (catRaw['adherence'] as num?)?.toDouble(),
      completedProjectCount:
          (json['completedProjectCount'] as num?)?.toInt() ?? 0,
    );
  }
}

@immutable
class PublicReviewsPageEntity {
  final List<PeerReviewEntity> items;
  final String? nextCursor;

  const PublicReviewsPageEntity({
    required this.items,
    this.nextCursor,
  });

  bool get hasMore => nextCursor != null && nextCursor!.trim().isNotEmpty;
}

class ReviewValidation {
  ReviewValidation._();

  static String? validateRating(int? rating) {
    if (rating == null || rating < 1 || rating > 5) {
      return 'Please select a rating from 1 to 5 stars.';
    }
    return null;
  }

  static String? validateFeedback(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) {
      return 'Please share written feedback about the collaboration.';
    }
    if (trimmed.length < PeerReviewEntity.minFeedbackLength) {
      return 'Feedback must be at least ${PeerReviewEntity.minFeedbackLength} characters.';
    }
    if (trimmed.length > PeerReviewEntity.maxFeedbackLength) {
      return 'Feedback must be ${PeerReviewEntity.maxFeedbackLength} characters or fewer.';
    }
    return null;
  }

  static String? validateReportDetails(String raw) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) {
      return 'Please explain why you are reporting this review.';
    }
    if (trimmed.length < PeerReviewEntity.minReportDetailsLength) {
      return 'Please include at least ${PeerReviewEntity.minReportDetailsLength} characters.';
    }
    if (trimmed.length > PeerReviewEntity.maxReportDetailsLength) {
      return 'Report details must be ${PeerReviewEntity.maxReportDetailsLength} characters or fewer.';
    }
    return null;
  }

  static String ratingDescriptor(int? rating) {
    switch (rating) {
      case 1:
        return '1 / 5 · Very difficult experience';
      case 2:
        return '2 / 5 · Below expectations';
      case 3:
        return '3 / 5 · Satisfactory collaboration';
      case 4:
        return '4 / 5 · Great to work with';
      case 5:
        return '5 / 5 · Exceptional collaboration';
      default:
        return 'Tap a star to rate';
    }
  }
}
