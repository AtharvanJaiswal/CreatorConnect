import 'package:dio/dio.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/review_entities.dart';

class ReviewsApiException implements Exception {
  final int statusCode;
  final String code;
  final String message;

  const ReviewsApiException({
    required this.statusCode,
    required this.code,
    required this.message,
  });

  bool get isEditWindowExpired => code == 'REVIEW_EDIT_WINDOW_EXPIRED';
  bool get isAlreadyReviewed => code == 'REVIEW_ALREADY_EXISTS';
  bool get isAlreadyReported => code == 'REVIEW_REPORT_ALREADY_EXISTS';
  bool get isOfflineOrTimeout => statusCode == 0;

  @override
  String toString() => message;
}

class MyReviewsBundle {
  final ReputationSummaryEntity reputation;
  final List<PendingReviewEntity> pending;
  final List<PeerReviewEntity> received;
  final List<PeerReviewEntity> given;

  const MyReviewsBundle({
    required this.reputation,
    required this.pending,
    required this.received,
    required this.given,
  });
}

class ReviewsRemoteDataSource {
  final Dio _dio;

  ReviewsRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  ReviewsApiException _mapError(DioException e, String fallback) {
    if (AppErrorHandler.isConnectivityError(e)) {
      return const ReviewsApiException(
        statusCode: 0,
        code: 'NETWORK_ERROR',
        message: "We couldn't connect right now. Check your network and try again.",
      );
    }

    final status = e.response?.statusCode ?? 500;
    final data = e.response?.data;
    String code = '';
    String detail = '';
    if (data is Map) {
      code = (data['code'] ?? data['errorCode'] ?? '').toString().toUpperCase();
      detail = (data['detail'] ?? data['message'] ?? '').toString().trim();
    }

    String msg;
    switch (code) {
      case 'REVIEW_EDIT_WINDOW_EXPIRED':
        msg = 'The 48-hour edit window for this review has closed.';
        break;
      case 'REVIEW_ALREADY_EXISTS':
        msg = 'You have already submitted a review for this project.';
        break;
      case 'REVIEW_REPORT_ALREADY_EXISTS':
        msg = 'You have already reported this review.';
        break;
      case 'PROJECT_NOT_REVIEWABLE':
        msg = detail.isNotEmpty
            ? detail
            : 'Only completed projects without active disputes can be reviewed.';
        break;
      case 'SELF_REVIEW_NOT_ALLOWED':
        msg = 'You cannot submit a review for yourself.';
        break;
      case 'REVIEW_ALREADY_MODERATED':
        msg = 'This review has been moderated and can no longer be edited.';
        break;
      case 'NOT_PROJECT_PARTICIPANT':
        msg = 'Only participants of this completed project can review it.';
        break;
      default:
        if (status == 401) {
          msg = 'Your session expired. Please sign in again.';
        } else if (status == 403) {
          msg = AppErrorHandler.isSafeUserText(detail)
              ? detail
              : 'You do not have permission to perform this action.';
        } else if (status == 404) {
          msg = 'This review or project could not be found.';
        } else if (status == 429) {
          msg = 'Too many requests right now. Please wait a moment and try again.';
        } else if (status >= 400 &&
            status < 500 &&
            AppErrorHandler.isSafeUserText(detail)) {
          msg = detail;
        } else {
          msg = fallback;
        }
    }

    return ReviewsApiException(
      statusCode: status,
      code: code.isEmpty ? 'HTTP_$status' : code,
      message: msg,
    );
  }

  Future<PeerReviewEntity> submitReview(
    String projectId, {
    required int rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    required String feedback,
  }) async {
    try {
      final res = await _dio.post(
        '/api/v1/projects/$projectId/reviews',
        data: {
          'rating': rating,
          if (communicationRating != null)
            'communicationRating': communicationRating,
          if (qualityRating != null) 'qualityRating': qualityRating,
          if (adherenceRating != null) 'adherenceRating': adherenceRating,
          'feedback': feedback.trim(),
        },
      );
      return PeerReviewEntity.fromJson(
        Map<String, dynamic>.from(res.data as Map),
      );
    } on DioException catch (e) {
      throw _mapError(e, 'Could not submit your review right now. Please try again.');
    }
  }

  Future<PeerReviewEntity> updateReview(
    String reviewId, {
    int? rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    String? feedback,
  }) async {
    try {
      final payload = <String, dynamic>{
        if (rating != null) 'rating': rating,
        if (communicationRating != null)
          'communicationRating': communicationRating,
        if (qualityRating != null) 'qualityRating': qualityRating,
        if (adherenceRating != null) 'adherenceRating': adherenceRating,
        if (feedback != null) 'feedback': feedback.trim(),
      };
      final res = await _dio.patch(
        '/api/v1/reviews/$reviewId',
        data: payload,
      );
      return PeerReviewEntity.fromJson(
        Map<String, dynamic>.from(res.data as Map),
      );
    } on DioException catch (e) {
      throw _mapError(e, 'Could not update your review right now. Please try again.');
    }
  }

  Future<PeerReviewEntity> getReview(String reviewId) async {
    try {
      final res = await _dio.get('/api/v1/reviews/$reviewId');
      return PeerReviewEntity.fromJson(
        Map<String, dynamic>.from(res.data as Map),
      );
    } on DioException catch (e) {
      throw _mapError(e, 'Could not load review details.');
    }
  }

  Future<List<PeerReviewEntity>> getProjectReviews(String projectId) async {
    try {
      final res = await _dio.get('/api/v1/projects/$projectId/reviews');
      final list = res.data is List ? res.data as List : const [];
      return list
          .whereType<Map>()
          .map((e) => PeerReviewEntity.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } on DioException catch (e) {
      throw _mapError(e, 'Could not load project reviews.');
    }
  }

  Future<List<PendingReviewEntity>> getPendingReviews() async {
    try {
      final res = await _dio.get('/api/v1/reviews/pending');
      final list = res.data is List ? res.data as List : const [];
      return list
          .whereType<Map>()
          .map((e) => PendingReviewEntity.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } on DioException catch (e) {
      throw _mapError(e, 'Could not load pending reviews.');
    }
  }

  Future<PublicReviewsPageEntity> getUserReviews(
    String userId, {
    String? cursor,
    int limit = 20,
    int? minRating,
  }) async {
    try {
      final res = await _dio.get(
        '/api/v1/users/$userId/reviews',
        queryParameters: {
          'limit': limit.clamp(1, 50),
          if (cursor != null && cursor.trim().isNotEmpty) 'cursor': cursor.trim(),
          if (minRating != null) 'minRating': minRating,
        },
      );
      final map = Map<String, dynamic>.from(res.data as Map);
      final rawItems = map['items'] as List? ?? const [];
      return PublicReviewsPageEntity(
        items: rawItems
            .whereType<Map>()
            .map((e) => PeerReviewEntity.fromJson(Map<String, dynamic>.from(e)))
            .toList(),
        nextCursor: map['nextCursor']?.toString(),
      );
    } on DioException catch (e) {
      throw _mapError(e, 'Could not load user reviews.');
    }
  }

  Future<ReputationSummaryEntity> getUserReputation(String userId) async {
    try {
      final res = await _dio.get('/api/v1/users/$userId/reputation');
      return ReputationSummaryEntity.fromJson(
        Map<String, dynamic>.from(res.data as Map),
      );
    } on DioException catch (e) {
      throw _mapError(e, 'Could not load user reputation.');
    }
  }

  Future<void> reportReview(
    String reviewId, {
    required ReviewReportReason reason,
    required String details,
    String? alsoBlockUserId,
  }) async {
    try {
      await _dio.post(
        '/api/v1/reviews/$reviewId/report',
        data: {
          'reason': reason.apiValue,
          'details': details.trim(),
        },
      );
    } on DioException catch (e) {
      throw _mapError(e, 'Could not submit your report right now.');
    }

    if (alsoBlockUserId != null && alsoBlockUserId.trim().isNotEmpty) {
      try {
        await _dio.post(
          '/api/v1/blocks',
          data: {
            'targetUserId': alsoBlockUserId.trim(),
            'reason': 'Blocked when reporting review ($reviewId)',
          },
        );
      } catch (_) {
        // Report already succeeded; blocking failure is non-fatal for report confirmation.
      }
    }
  }

  /// Hydrates Pending, Received, Given, and Reputation using authoritative backend endpoints.
  /// Note: Backend lacks a dedicated `/reviews/given` route, so Given reviews (and project titles)
  /// are assembled from `/api/v1/projects` + `/api/v1/projects/:id/reviews`.
  Future<MyReviewsBundle> loadMyReviewsBundle(String currentUserId) async {
    final results = await Future.wait<dynamic>([
      getUserReputation(currentUserId),
      getPendingReviews(),
      getUserReviews(currentUserId, limit: 50),
      _fetchCompletedProjectsSafe(),
    ]);

    final reputation = results[0] as ReputationSummaryEntity;
    final pending = results[1] as List<PendingReviewEntity>;
    final receivedPage = results[2] as PublicReviewsPageEntity;
    final projects = results[3] as List<Map<String, dynamic>>;

    final receivedById = <String, PeerReviewEntity>{
      for (final r in receivedPage.items) r.id: r,
    };
    final givenById = <String, PeerReviewEntity>{};

    // Bounded worker pool (max 4 concurrent calls) over user's completed projects
    final completedProjects = projects
        .where((p) => (p['status'] ?? '').toString().toUpperCase() == 'COMPLETED')
        .take(30)
        .toList();

    var cursor = 0;
    Future<void> worker() async {
      while (cursor < completedProjects.length) {
        final proj = completedProjects[cursor++];
        final projId = (proj['id'] ?? '').toString();
        final projTitle = (proj['title'] ?? '').toString().trim();
        if (projId.isEmpty) continue;
        try {
          final projReviews = await getProjectReviews(projId);
          for (final raw in projReviews) {
            final enriched = projTitle.isNotEmpty && (raw.projectTitle ?? '').isEmpty
                ? raw.copyWith(projectTitle: projTitle)
                : raw;
            if (enriched.reviewerId == currentUserId) {
              givenById[enriched.id] = enriched;
            }
            if (enriched.revieweeId == currentUserId) {
              receivedById[enriched.id] = enriched;
            }
          }
        } catch (_) {
          // Skip individual project review fetch error without failing whole bundle
        }
      }
    }

    final poolSize = completedProjects.length < 4 ? completedProjects.length : 4;
    if (poolSize > 0) {
      await Future.wait(List.generate(poolSize, (_) => worker()));
    }

    final received = receivedById.values.toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    final given = givenById.values.toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));

    return MyReviewsBundle(
      reputation: reputation,
      pending: pending,
      received: received,
      given: given,
    );
  }

  Future<List<Map<String, dynamic>>> _fetchCompletedProjectsSafe() async {
    try {
      final res = await _dio.get('/api/v1/projects');
      final rawList = res.data is List
          ? res.data as List
          : (res.data is Map ? ((res.data as Map)['items'] as List? ?? const []) : const []);
      return rawList
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } catch (_) {
      return const [];
    }
  }
}
