import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../domain/entities/review_entities.dart';
import '../../data/datasources/reviews_remote_datasource.dart';

final reviewsRemoteDataSourceProvider = Provider<ReviewsRemoteDataSource>((ref) {
  return ReviewsRemoteDataSource();
});

abstract class ReviewsRepository {
  Future<PeerReviewEntity> submitReview(
    String projectId, {
    required int rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    required String feedback,
  });

  Future<PeerReviewEntity> updateReview(
    String reviewId, {
    int? rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    String? feedback,
  });

  Future<PeerReviewEntity> getReview(String reviewId);
  Future<List<PendingReviewEntity>> getPendingReviews();
  Future<PublicReviewsPageEntity> getUserReviews(
    String userId, {
    String? cursor,
    int limit = 20,
    int? minRating,
  });
  Future<ReputationSummaryEntity> getUserReputation(String userId);
  Future<MyReviewsBundle> loadMyReviewsBundle(String currentUserId);
  Future<void> reportReview(
    String reviewId, {
    required ReviewReportReason reason,
    required String details,
    String? alsoBlockUserId,
  });
}

class ReviewsRepositoryImpl implements ReviewsRepository {
  final ReviewsRemoteDataSource _remote;

  ReviewsRepositoryImpl({ReviewsRemoteDataSource? remote})
      : _remote = remote ?? ReviewsRemoteDataSource();

  @override
  Future<PeerReviewEntity> submitReview(
    String projectId, {
    required int rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    required String feedback,
  }) =>
      _remote.submitReview(
        projectId,
        rating: rating,
        communicationRating: communicationRating,
        qualityRating: qualityRating,
        adherenceRating: adherenceRating,
        feedback: feedback,
      );

  @override
  Future<PeerReviewEntity> updateReview(
    String reviewId, {
    int? rating,
    int? communicationRating,
    int? qualityRating,
    int? adherenceRating,
    String? feedback,
  }) =>
      _remote.updateReview(
        reviewId,
        rating: rating,
        communicationRating: communicationRating,
        qualityRating: qualityRating,
        adherenceRating: adherenceRating,
        feedback: feedback,
      );

  @override
  Future<PeerReviewEntity> getReview(String reviewId) =>
      _remote.getReview(reviewId);

  @override
  Future<List<PendingReviewEntity>> getPendingReviews() =>
      _remote.getPendingReviews();

  @override
  Future<PublicReviewsPageEntity> getUserReviews(
    String userId, {
    String? cursor,
    int limit = 20,
    int? minRating,
  }) =>
      _remote.getUserReviews(
        userId,
        cursor: cursor,
        limit: limit,
        minRating: minRating,
      );

  @override
  Future<ReputationSummaryEntity> getUserReputation(String userId) =>
      _remote.getUserReputation(userId);

  @override
  Future<MyReviewsBundle> loadMyReviewsBundle(String currentUserId) =>
      _remote.loadMyReviewsBundle(currentUserId);

  @override
  Future<void> reportReview(
    String reviewId, {
    required ReviewReportReason reason,
    required String details,
    String? alsoBlockUserId,
  }) =>
      _remote.reportReview(
        reviewId,
        reason: reason,
        details: details,
        alsoBlockUserId: alsoBlockUserId,
      );
}

final reviewsRepositoryProvider = Provider<ReviewsRepository>((ref) {
  return ReviewsRepositoryImpl(remote: ref.watch(reviewsRemoteDataSourceProvider));
});

@immutable
class MyReviewsState {
  final String currentUserId;
  final ReputationSummaryEntity? reputation;
  final List<PendingReviewEntity> pending;
  final List<PeerReviewEntity> received;
  final List<PeerReviewEntity> given;
  final bool isLoading;
  final bool isOffline;
  final String? errorMessage;

  const MyReviewsState({
    this.currentUserId = '',
    this.reputation,
    this.pending = const [],
    this.received = const [],
    this.given = const [],
    this.isLoading = false,
    this.isOffline = false,
    this.errorMessage,
  });

  bool get hasAnyData =>
      reputation != null || pending.isNotEmpty || received.isNotEmpty || given.isNotEmpty;

  MyReviewsState copyWith({
    String? currentUserId,
    ReputationSummaryEntity? reputation,
    List<PendingReviewEntity>? pending,
    List<PeerReviewEntity>? received,
    List<PeerReviewEntity>? given,
    bool? isLoading,
    bool? isOffline,
    String? errorMessage,
    bool clearError = false,
  }) {
    return MyReviewsState(
      currentUserId: currentUserId ?? this.currentUserId,
      reputation: reputation ?? this.reputation,
      pending: pending ?? this.pending,
      received: received ?? this.received,
      given: given ?? this.given,
      isLoading: isLoading ?? this.isLoading,
      isOffline: isOffline ?? this.isOffline,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class MyReviewsNotifier extends StateNotifier<MyReviewsState> {
  final ReviewsRepository _repo;
  final Future<String?> Function()? _userIdResolver;

  MyReviewsNotifier(
    this._repo, {
    Future<String?> Function()? userIdResolver,
  })  : _userIdResolver = userIdResolver,
        super(const MyReviewsState());

  Future<String> _resolveUserId() async {
    if (_userIdResolver != null) {
      final id = await _userIdResolver();
      if (id != null && id.trim().isNotEmpty) return id.trim();
    }
    try {
      final backendId =
          await AuthLocalDataSource().getAuthoritativeBackendUserId();
      if (backendId != null && backendId.trim().isNotEmpty) {
        return backendId.trim();
      }
      final fallback = await AuthLocalDataSource().getCurrentUserId();
      if (fallback != null && fallback.trim().isNotEmpty) {
        return fallback.trim();
      }
    } catch (_) {}
    try {
      return Supabase.instance.client.auth.currentUser?.id ?? '';
    } catch (_) {
      return '';
    }
  }

  Future<void> load({bool force = false}) async {
    if (state.isLoading && !force) return;
    state = state.copyWith(isLoading: true, clearError: true);

    try {
      final userId = await _resolveUserId();
      if (userId.isEmpty) {
        if (!mounted) return;
        state = state.copyWith(
          isLoading: false,
          isOffline: false,
          errorMessage: 'Sign in to view your reviews.',
        );
        return;
      }

      final bundle = await _repo.loadMyReviewsBundle(userId);
      if (!mounted) return;
      state = state.copyWith(
        currentUserId: userId,
        reputation: bundle.reputation,
        pending: bundle.pending,
        received: bundle.received,
        given: bundle.given,
        isLoading: false,
        isOffline: false,
        clearError: true,
      );
    } on ReviewsApiException catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        isOffline: e.isOfflineOrTimeout,
        errorMessage: e.message,
      );
    } catch (_) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        isOffline: false,
        errorMessage: "Couldn't load your reviews right now. Please try again.",
      );
    }
  }

  void recordSubmittedReview(PeerReviewEntity review) {
    final nextPending = state.pending
        .where((p) => p.projectId != review.projectId)
        .toList();
    final nextGiven = [
      review,
      ...state.given.where((r) => r.id != review.id),
    ];
    state = state.copyWith(pending: nextPending, given: nextGiven);
  }

  void recordUpdatedReview(PeerReviewEntity updated) {
    final nextGiven = state.given
        .map((r) => r.id == updated.id ? updated : r)
        .toList();
    state = state.copyWith(given: nextGiven);
  }
}

final myReviewsControllerProvider =
    StateNotifierProvider<MyReviewsNotifier, MyReviewsState>((ref) {
  return MyReviewsNotifier(ref.watch(reviewsRepositoryProvider));
});

@immutable
class PublicReviewsState {
  final String userId;
  final ReputationSummaryEntity? reputation;
  final List<PeerReviewEntity> items;
  final String? nextCursor;
  final bool isLoading;
  final bool isLoadingMore;
  final bool isOffline;
  final String? errorMessage;

  const PublicReviewsState({
    required this.userId,
    this.reputation,
    this.items = const [],
    this.nextCursor,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.isOffline = false,
    this.errorMessage,
  });

  bool get hasMore => nextCursor != null && nextCursor!.trim().isNotEmpty;

  PublicReviewsState copyWith({
    ReputationSummaryEntity? reputation,
    List<PeerReviewEntity>? items,
    String? nextCursor,
    bool clearCursor = false,
    bool? isLoading,
    bool? isLoadingMore,
    bool? isOffline,
    String? errorMessage,
    bool clearError = false,
  }) {
    return PublicReviewsState(
      userId: userId,
      reputation: reputation ?? this.reputation,
      items: items ?? this.items,
      nextCursor: clearCursor ? null : (nextCursor ?? this.nextCursor),
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      isOffline: isOffline ?? this.isOffline,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class PublicReviewsNotifier extends StateNotifier<PublicReviewsState> {
  final ReviewsRepository _repo;

  PublicReviewsNotifier(this._repo, String userId)
      : super(PublicReviewsState(userId: userId)) {
    if (userId.trim().isNotEmpty) {
      load();
    }
  }

  Future<void> load() async {
    if (state.userId.trim().isEmpty) return;
    state = state.copyWith(isLoading: true, clearError: true);

    try {
      final results = await Future.wait<dynamic>([
        _repo.getUserReputation(state.userId),
        _repo.getUserReviews(state.userId, limit: 20),
      ]);
      if (!mounted) return;
      final rep = results[0] as ReputationSummaryEntity;
      final page = results[1] as PublicReviewsPageEntity;
      state = state.copyWith(
        reputation: rep,
        items: page.items,
        nextCursor: page.nextCursor,
        clearCursor: page.nextCursor == null,
        isLoading: false,
        isOffline: false,
        clearError: true,
      );
    } on ReviewsApiException catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        isOffline: e.isOfflineOrTimeout,
        errorMessage: e.message,
      );
    } catch (_) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        isOffline: false,
        errorMessage: "Couldn't load reviews right now. Please try again.",
      );
    }
  }

  Future<void> loadMore() async {
    if (state.isLoadingMore || !state.hasMore) return;
    state = state.copyWith(isLoadingMore: true);
    try {
      final page = await _repo.getUserReviews(
        state.userId,
        cursor: state.nextCursor,
        limit: 20,
      );
      if (!mounted) return;
      final seen = <String>{for (final item in state.items) item.id};
      final merged = [
        ...state.items,
        for (final item in page.items)
          if (!seen.contains(item.id)) item,
      ];
      state = state.copyWith(
        items: merged,
        nextCursor: page.nextCursor,
        clearCursor: page.nextCursor == null,
        isLoadingMore: false,
      );
    } catch (_) {
      if (!mounted) return;
      state = state.copyWith(isLoadingMore: false);
    }
  }
}

final userPublicReviewsControllerProvider = StateNotifierProvider.autoDispose
    .family<PublicReviewsNotifier, PublicReviewsState, String>((ref, userId) {
  return PublicReviewsNotifier(ref.watch(reviewsRepositoryProvider), userId);
});
