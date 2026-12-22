import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../data/datasources/creator_collab_remote_datasource.dart';
import '../../data/repositories/creator_collab_repository_impl.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../../domain/repositories/creator_collab_repository.dart';

final creatorCollabRemoteDataSourceProvider =
    Provider<CreatorCollabRemoteDataSource>((ref) {
      return CreatorCollabRemoteDataSource();
    });

final creatorCollabRepositoryProvider = Provider<CreatorCollabRepository>((
  ref,
) {
  final ds = ref.watch(creatorCollabRemoteDataSourceProvider);
  return CreatorCollabRepositoryImpl(remote: ds);
});

@immutable
class CollabDiscoveryState {
  final CollabDiscoveryFilter filter;
  final List<CollabRequestEntity> items;
  final String? nextCursor;
  final bool hasMore;
  final bool isLoading;
  final bool isLoadingMore;
  final String? errorMessage;
  final bool isEndpointUnsupported;

  const CollabDiscoveryState({
    this.filter = const CollabDiscoveryFilter(),
    this.items = const [],
    this.nextCursor,
    this.hasMore = false,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.errorMessage,
    this.isEndpointUnsupported = false,
  });

  CollabDiscoveryState copyWith({
    CollabDiscoveryFilter? filter,
    List<CollabRequestEntity>? items,
    String? nextCursor,
    bool clearCursor = false,
    bool? hasMore,
    bool? isLoading,
    bool? isLoadingMore,
    String? errorMessage,
    bool clearError = false,
    bool? isEndpointUnsupported,
  }) {
    return CollabDiscoveryState(
      filter: filter ?? this.filter,
      items: items ?? this.items,
      nextCursor: clearCursor ? null : (nextCursor ?? this.nextCursor),
      hasMore: hasMore ?? this.hasMore,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      isEndpointUnsupported:
          isEndpointUnsupported ?? this.isEndpointUnsupported,
    );
  }
}

class CollabDiscoveryNotifier extends StateNotifier<CollabDiscoveryState> {
  final CreatorCollabRepository _repo;
  Timer? _debounce;
  CancelToken? _cancelToken;

  CollabDiscoveryNotifier(this._repo)
      : super(const CollabDiscoveryState(isLoading: true)) {
    refresh();
  }

  void searchWithDebounce(String query) {
    _debounce?.cancel();
    state = state.copyWith(
      filter: state.filter.copyWith(query: query),
      clearError: true,
    );
    _debounce = Timer(const Duration(milliseconds: 350), refresh);
  }

  void applyFilter(CollabDiscoveryFilter nextFilter) {
    state = state.copyWith(filter: nextFilter, clearError: true);
    refresh();
  }

  void clearFilters() {
    state = state.copyWith(
      filter: const CollabDiscoveryFilter(),
      clearError: true,
    );
    refresh();
  }

  Future<void> refresh() async {
    _cancelToken?.cancel('Superseded by new collab query');
    _cancelToken = CancelToken();
    state = state.copyWith(
      isLoading: true,
      clearError: true,
      isEndpointUnsupported: false,
    );
    try {
      final page = await _repo.listDiscovery(
        state.filter,
        cancelToken: _cancelToken,
      );
      if (!mounted) return;
      state = state.copyWith(
        items: page.items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoading: false,
      );
    } on DioException catch (e) {
      if (CancelToken.isCancel(e)) return;
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Could not load creative collaborations.',
      );
    } catch (e) {
      if (!mounted) return;
      final unsupported = e is CollabApiException && e.statusCode == 404;
      state = state.copyWith(
        isLoading: false,
        isEndpointUnsupported: unsupported,
        errorMessage: unsupported
            ? 'Creator collaboration API is not deployed on the active server yet.'
            : e.toString(),
      );
    }
  }

  Future<void> loadMore() async {
    if (state.isLoadingMore || !state.hasMore || state.nextCursor == null) {
      return;
    }
    state = state.copyWith(isLoadingMore: true, clearError: true);
    try {
      final page = await _repo.listDiscovery(
        state.filter,
        cursor: state.nextCursor,
      );
      if (!mounted) return;
      final existingIds = state.items.map((e) => e.id).toSet();
      final appended =
          page.items.where((e) => !existingIds.contains(e.id)).toList();
      state = state.copyWith(
        items: [...state.items, ...appended],
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoadingMore: false,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoadingMore: false,
        errorMessage: e.toString(),
      );
    }
  }

  void upsertLocalRequest(CollabRequestEntity req) {
    final idx = state.items.indexWhere((e) => e.id == req.id);
    if (req.effectiveStatus != CollabRequestStatus.published) {
      if (idx >= 0) {
        final next = [...state.items]..removeAt(idx);
        state = state.copyWith(items: next);
      }
      return;
    }
    if (idx >= 0) {
      final next = [...state.items];
      next[idx] = req;
      state = state.copyWith(items: next);
    } else {
      state = state.copyWith(items: [req, ...state.items]);
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _cancelToken?.cancel();
    super.dispose();
  }
}

final collabDiscoveryProvider =
    StateNotifierProvider<CollabDiscoveryNotifier, CollabDiscoveryState>((ref) {
      final repo = ref.watch(creatorCollabRepositoryProvider);
      return CollabDiscoveryNotifier(repo);
    });

@immutable
class MyCollabRequestsState {
  final CollabRequestStatus? statusFilter;
  final List<CollabRequestEntity> items;
  final String? nextCursor;
  final bool hasMore;
  final bool isLoading;
  final bool isLoadingMore;
  final String? errorMessage;

  const MyCollabRequestsState({
    this.statusFilter,
    this.items = const [],
    this.nextCursor,
    this.hasMore = false,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.errorMessage,
  });

  MyCollabRequestsState copyWith({
    CollabRequestStatus? statusFilter,
    bool clearStatusFilter = false,
    List<CollabRequestEntity>? items,
    String? nextCursor,
    bool clearCursor = false,
    bool? hasMore,
    bool? isLoading,
    bool? isLoadingMore,
    String? errorMessage,
    bool clearError = false,
  }) {
    return MyCollabRequestsState(
      statusFilter:
          clearStatusFilter ? null : (statusFilter ?? this.statusFilter),
      items: items ?? this.items,
      nextCursor: clearCursor ? null : (nextCursor ?? this.nextCursor),
      hasMore: hasMore ?? this.hasMore,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class MyCollabRequestsNotifier extends StateNotifier<MyCollabRequestsState> {
  final CreatorCollabRepository _repo;

  MyCollabRequestsNotifier(this._repo)
      : super(const MyCollabRequestsState(isLoading: true)) {
    load();
  }

  void setStatusFilter(CollabRequestStatus? status) {
    state = state.copyWith(
      statusFilter: status,
      clearStatusFilter: status == null,
      clearError: true,
    );
    load();
  }

  Future<void> load() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final page = await _repo.listMine(status: state.statusFilter);
      if (!mounted) return;
      state = state.copyWith(
        items: page.items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoading: false,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  Future<void> loadMore() async {
    if (state.isLoadingMore || !state.hasMore || state.nextCursor == null) {
      return;
    }
    state = state.copyWith(isLoadingMore: true, clearError: true);
    try {
      final page = await _repo.listMine(
        status: state.statusFilter,
        cursor: state.nextCursor,
      );
      if (!mounted) return;
      final existing = state.items.map((e) => e.id).toSet();
      state = state.copyWith(
        items: [
          ...state.items,
          ...page.items.where((e) => !existing.contains(e.id)),
        ],
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoadingMore: false,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(isLoadingMore: false, errorMessage: e.toString());
    }
  }

  void replaceItem(CollabRequestEntity updated) {
    final idx = state.items.indexWhere((e) => e.id == updated.id);
    if (idx >= 0) {
      final next = [...state.items];
      next[idx] = updated;
      state = state.copyWith(items: next);
    } else {
      state = state.copyWith(items: [updated, ...state.items]);
    }
  }
}

final myCollabRequestsProvider =
    StateNotifierProvider<MyCollabRequestsNotifier, MyCollabRequestsState>((
      ref,
    ) {
      final repo = ref.watch(creatorCollabRepositoryProvider);
      return MyCollabRequestsNotifier(repo);
    });

@immutable
class MyCollabInterestsState {
  final CollabInterestStatus? statusFilter;
  final List<CollabInterestEntity> items;
  final String? nextCursor;
  final bool hasMore;
  final bool isLoading;
  final bool isLoadingMore;
  final String? errorMessage;

  const MyCollabInterestsState({
    this.statusFilter,
    this.items = const [],
    this.nextCursor,
    this.hasMore = false,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.errorMessage,
  });

  int get activeCount => items
      .where(
        (i) =>
            i.status != CollabInterestStatus.declined &&
            i.status != CollabInterestStatus.withdrawn,
      )
      .length;

  MyCollabInterestsState copyWith({
    CollabInterestStatus? statusFilter,
    bool clearStatusFilter = false,
    List<CollabInterestEntity>? items,
    String? nextCursor,
    bool clearCursor = false,
    bool? hasMore,
    bool? isLoading,
    bool? isLoadingMore,
    String? errorMessage,
    bool clearError = false,
  }) {
    return MyCollabInterestsState(
      statusFilter:
          clearStatusFilter ? null : (statusFilter ?? this.statusFilter),
      items: items ?? this.items,
      nextCursor: clearCursor ? null : (nextCursor ?? this.nextCursor),
      hasMore: hasMore ?? this.hasMore,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class MyCollabInterestsNotifier extends StateNotifier<MyCollabInterestsState> {
  final CreatorCollabRepository _repo;

  MyCollabInterestsNotifier(this._repo)
      : super(const MyCollabInterestsState(isLoading: true)) {
    load();
  }

  void setStatusFilter(CollabInterestStatus? status) {
    state = state.copyWith(
      statusFilter: status,
      clearStatusFilter: status == null,
      clearError: true,
    );
    load();
  }

  Future<void> load() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final page = await _repo.listMyInterests(status: state.statusFilter);
      if (!mounted) return;
      state = state.copyWith(
        items: page.items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoading: false,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(isLoading: false, errorMessage: e.toString());
    }
  }

  Future<void> loadMore() async {
    if (state.isLoadingMore || !state.hasMore || state.nextCursor == null) {
      return;
    }
    state = state.copyWith(isLoadingMore: true, clearError: true);
    try {
      final page = await _repo.listMyInterests(
        status: state.statusFilter,
        cursor: state.nextCursor,
      );
      if (!mounted) return;
      final existing = state.items.map((e) => e.id).toSet();
      state = state.copyWith(
        items: [
          ...state.items,
          ...page.items.where((e) => !existing.contains(e.id)),
        ],
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoadingMore: false,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(isLoadingMore: false, errorMessage: e.toString());
    }
  }

  Future<CollabInterestEntity> withdrawInterest(String interestId) async {
    final updated = await _repo.withdrawInterest(interestId);
    final idx = state.items.indexWhere((e) => e.id == interestId);
    if (idx >= 0) {
      final next = [...state.items];
      next[idx] = updated;
      state = state.copyWith(items: next);
    }
    return updated;
  }
}

final myCollabInterestsProvider =
    StateNotifierProvider<MyCollabInterestsNotifier, MyCollabInterestsState>((
      ref,
    ) {
      final repo = ref.watch(creatorCollabRepositoryProvider);
      return MyCollabInterestsNotifier(repo);
    });

final collabDetailProvider =
    FutureProvider.family<CollabRequestEntity, String>((ref, requestId) async {
      final repo = ref.watch(creatorCollabRepositoryProvider);
      return repo.getById(requestId);
    });
