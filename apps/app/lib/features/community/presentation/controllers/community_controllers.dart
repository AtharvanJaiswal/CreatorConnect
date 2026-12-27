import 'dart:async';
import 'dart:collection';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../auth/application/auth_bootstrap_service.dart';
import '../../data/datasources/community_local_datasource.dart';
import '../../data/datasources/community_realtime_service.dart';
import '../../data/datasources/community_remote_datasource.dart';
import '../../domain/entities/community_entities.dart';

/// Shared safe user-friendly error translator for Module J network calls.
String communityFriendlyError(
  Object error, {
  String fallback = 'Something went wrong. Please try again.',
}) {
  if (error is DioException) {
    final status = error.response?.statusCode;
    final data = error.response?.data;
    String? detail;
    if (data is Map) {
      final raw = data['detail'] ?? data['message'];
      if (raw is String && AppErrorHandler.isSafeUserText(raw)) {
        detail = raw.trim();
      }
    }
    if (detail != null && detail.isNotEmpty) {
      return detail;
    }
    if (status == 401) {
      return 'Your session expired. Please sign in again.';
    }
    if (status == 403) {
      return 'You do not have permission for this community action.';
    }
    if (status == 404) {
      return 'This community resource is unavailable or could not be found.';
    }
    if (status == 409) {
      return 'This action conflicts with the current state. Please refresh.';
    }
    if (status == 429) {
      return 'Too many requests right now. Please wait a moment.';
    }
  }
  final msg = AppErrorHandler.friendlyMessage(
    error,
    context: ErrorUiContext.general,
    operation: 'community',
  );
  if (msg.isNotEmpty) return msg;
  return fallback;
}

final communityRemoteDataSourceProvider = Provider<CommunityRemoteDataSource>((
  ref,
) {
  return CommunityRemoteDataSource();
});

final communityLocalDataSourceProvider = Provider<CommunityLocalDataSource>((
  ref,
) {
  return CommunityLocalDataSource();
});

final communityRealtimeServiceProvider = Provider<CommunityRealtimeService>((
  ref,
) {
  final service = CommunityRealtimeService();
  ref.onDispose(() => service.dispose());
  return service;
});

final communityLiveStatusProvider =
    StreamProvider<CommunityLiveConnectionStatus>((ref) async* {
      final service = ref.watch(communityRealtimeServiceProvider);
      yield service.status;
      yield* service.onStatusChange;
    });

/// Authenticated backend user ID from auth bootstrap state.
final currentCommunityUserIdProvider = Provider<String?>((ref) {
  return ref.watch(authBootstrapProvider.select((s) => s.backendUserId));
});

/// Current active City Hub label (used for city feed filtering & fallback matching)
final currentHubCityProvider = StateProvider<String>((ref) {
  return 'Noida';
});

/// Explicitly selected Managed Community (when user picks a specific community)
final selectedCommunityProvider = StateProvider<ManagedCommunity?>((ref) {
  return null;
});

/// Tracks the post ID currently viewed on J05 so realtime events update it live.
final activeDetailPostIdProvider = StateProvider<String?>((ref) => null);

/// Current active feed filter (null = All Feed)
final communityFeedFilterProvider = StateProvider<CommunityPostType?>((ref) {
  return null;
});

/// Transient refresh error for FollowedHubsNotifier when retaining last valid list.
final followedHubsRefreshErrorProvider = StateProvider<String?>((ref) => null);

/// Atomically switches the active Managed Community & City Hub, clears any active
/// type filter so posts from the previous hub never linger, persists selection per
/// authenticated user, and updates the active realtime room target.
Future<void> selectCommunityHub(
  WidgetRef ref,
  ManagedCommunity comm, {
  bool resetFeedFilter = true,
}) async {
  ref.read(selectedCommunityProvider.notifier).state = comm;
  ref.read(currentHubCityProvider.notifier).state = comm.city;
  if (resetFeedFilter) {
    ref.read(communityFeedFilterProvider.notifier).state = null;
  }

  final userId = ref.read(currentCommunityUserIdProvider);
  if (userId != null && userId.isNotEmpty) {
    unawaited(
      ref
          .read(communityLocalDataSourceProvider)
          .saveSelectedHub(
            userId: userId,
            communityId: comm.id,
            city: comm.city,
          ),
    );
  }

  final rt = ref.read(communityRealtimeServiceProvider);
  unawaited(
    rt.setActiveRoom(
      CommunityRoomTarget(
        communityId: comm.id,
        normalizedCity: comm.city.trim().toLowerCase(),
        postId: ref.read(activeDetailPostIdProvider),
      ),
    ),
  );
}

/// Atomically switches to a city topic feed, clears selected managed community
/// & type filter, persists the per-user city selection, and updates the socket room.
Future<void> selectCityHub(
  WidgetRef ref,
  String city, {
  bool resetFeedFilter = true,
}) async {
  final cleanCity = city.trim();
  if (cleanCity.isEmpty) return;
  ref.read(selectedCommunityProvider.notifier).state = null;
  ref.read(currentHubCityProvider.notifier).state = cleanCity;
  if (resetFeedFilter) {
    ref.read(communityFeedFilterProvider.notifier).state = null;
  }

  final userId = ref.read(currentCommunityUserIdProvider);
  if (userId != null && userId.isNotEmpty) {
    unawaited(
      ref
          .read(communityLocalDataSourceProvider)
          .saveSelectedHub(userId: userId, communityId: null, city: cleanCity),
    );
  }

  final rt = ref.read(communityRealtimeServiceProvider);
  unawaited(
    rt.setActiveRoom(
      CommunityRoomTarget(
        communityId: null,
        normalizedCity: cleanCity.toLowerCase(),
        postId: ref.read(activeDetailPostIdProvider),
      ),
    ),
  );
}

/// Reusable paginated collection state
@immutable
class PaginatedCommunityState<T> {
  final List<T> items;
  final String? nextCursor;
  final bool hasMore;
  final bool isLoadingMore;
  final String? loadMoreError;
  final String? refreshError;
  final int? total;

  const PaginatedCommunityState({
    this.items = const [],
    this.nextCursor,
    this.hasMore = false,
    this.isLoadingMore = false,
    this.loadMoreError,
    this.refreshError,
    this.total,
  });

  PaginatedCommunityState<T> copyWith({
    List<T>? items,
    String? nextCursor,
    bool clearNextCursor = false,
    bool? hasMore,
    bool? isLoadingMore,
    String? loadMoreError,
    bool clearLoadMoreError = false,
    String? refreshError,
    bool clearRefreshError = false,
    int? total,
  }) {
    return PaginatedCommunityState<T>(
      items: items ?? this.items,
      nextCursor: clearNextCursor ? null : (nextCursor ?? this.nextCursor),
      hasMore: hasMore ?? this.hasMore,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      loadMoreError: clearLoadMoreError
          ? null
          : (loadMoreError ?? this.loadMoreError),
      refreshError: clearRefreshError
          ? null
          : (refreshError ?? this.refreshError),
      total: total ?? this.total,
    );
  }
}

// ==============================================================================
// 1. Managed Communities Directory & Membership Notifiers
// ==============================================================================

@immutable
class CommunitiesFilterState {
  final String? search;
  final String? city;
  final CommunityType? communityType;
  final bool joinedOnly;

  const CommunitiesFilterState({
    this.search,
    this.city,
    this.communityType,
    this.joinedOnly = false,
  });

  CommunitiesFilterState copyWith({
    String? search,
    bool clearSearch = false,
    String? city,
    bool clearCity = false,
    CommunityType? communityType,
    bool clearCommunityType = false,
    bool? joinedOnly,
  }) {
    return CommunitiesFilterState(
      search: clearSearch ? null : (search ?? this.search),
      city: clearCity ? null : (city ?? this.city),
      communityType: clearCommunityType
          ? null
          : (communityType ?? this.communityType),
      joinedOnly: joinedOnly ?? this.joinedOnly,
    );
  }

  @override
  bool operator ==(Object other) {
    return other is CommunitiesFilterState &&
        other.search == search &&
        other.city == city &&
        other.communityType == communityType &&
        other.joinedOnly == joinedOnly;
  }

  @override
  int get hashCode => Object.hash(search, city, communityType, joinedOnly);
}

final communitiesFilterProvider = StateProvider<CommunitiesFilterState>((ref) {
  return const CommunitiesFilterState();
});

class CommunitiesDirectoryNotifier
    extends
        StateNotifier<AsyncValue<PaginatedCommunityState<ManagedCommunity>>> {
  final CommunityRemoteDataSource _dataSource;
  final Ref _ref;
  final CommunitiesFilterState _filter;
  final bool _restoreSavedSelection;
  final Set<String> _inFlightMembershipOps = {};
  int _fetchEpoch = 0;

  CommunitiesDirectoryNotifier(
    this._dataSource,
    this._ref,
    this._filter, {
    bool restoreSavedSelection = false,
  }) : _restoreSavedSelection = restoreSavedSelection,
       super(const AsyncValue.loading()) {
    fetchCommunities();
  }

  Future<void> fetchCommunities() async {
    final epoch = ++_fetchEpoch;
    final previous = state.valueOrNull;
    if (previous == null) {
      state = const AsyncValue.loading();
    }

    try {
      final page = await _dataSource.listCommunities(
        search: _filter.search,
        city: _filter.city,
        communityType: _filter.communityType,
        joinedOnly: _filter.joinedOnly ? true : null,
        limit: 50,
        includeTotal: true,
      );
      if (!mounted || epoch != _fetchEpoch) return;

      state = AsyncValue.data(
        PaginatedCommunityState(
          items: page.items,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          total: page.total,
        ),
      );

      // Reconcile explicitly selected community with authoritative server metadata
      final selected = _ref.read(selectedCommunityProvider);
      if (selected != null) {
        final refreshedMatch = page.items.cast<ManagedCommunity?>().firstWhere(
          (c) => c?.id == selected.id,
          orElse: () => null,
        );
        if (refreshedMatch != null) {
          _ref.read(selectedCommunityProvider.notifier).state = refreshedMatch;
        }
      } else if (_restoreSavedSelection && page.items.isNotEmpty) {
        await _tryRestorePersistedSelection(page.items, epoch);
      }
    } catch (e, st) {
      if (!mounted || epoch != _fetchEpoch) return;
      if (previous != null) {
        // Retain last known valid communities while exposing a retryable refresh error
        state = AsyncValue.data(
          previous.copyWith(
            refreshError: communityFriendlyError(
              e,
              fallback: 'Could not refresh communities.',
            ),
          ),
        );
      } else {
        state = AsyncValue.error(e, st);
      }
    }
  }

  Future<void> _tryRestorePersistedSelection(
    List<ManagedCommunity> items,
    int epoch,
  ) async {
    final userId = _ref.read(currentCommunityUserIdProvider);
    if (userId == null || userId.isEmpty) return;
    final saved = await _ref
        .read(communityLocalDataSourceProvider)
        .getSelectedHub(userId);
    if (!mounted || epoch != _fetchEpoch) return;
    if (_ref.read(selectedCommunityProvider) != null) return;

    ManagedCommunity? match;
    if (saved.communityId != null) {
      match = items.cast<ManagedCommunity?>().firstWhere(
        (c) => c?.id == saved.communityId,
        orElse: () => null,
      );
    }
    if (match == null && saved.city != null) {
      final targetCity = saved.city!.trim().toLowerCase();
      match = items.cast<ManagedCommunity?>().firstWhere(
        (c) => c?.city.trim().toLowerCase() == targetCity,
        orElse: () => null,
      );
      if (match == null && saved.city!.trim().isNotEmpty) {
        _ref.read(currentHubCityProvider.notifier).state = saved.city!.trim();
      }
    }
    match ??= items.cast<ManagedCommunity?>().firstWhere(
      (c) => c != null && (c.isNational || c.slug == 'pan-india'),
      orElse: () => null,
    );
    if (match != null) {
      _ref.read(selectedCommunityProvider.notifier).state = match;
      _ref.read(currentHubCityProvider.notifier).state = match.city;
    }
  }

  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current == null ||
        current.isLoadingMore ||
        !current.hasMore ||
        current.nextCursor == null) {
      return;
    }

    final epoch = _fetchEpoch;
    state = AsyncValue.data(
      current.copyWith(isLoadingMore: true, clearLoadMoreError: true),
    );
    try {
      final page = await _dataSource.listCommunities(
        search: _filter.search,
        city: _filter.city,
        communityType: _filter.communityType,
        joinedOnly: _filter.joinedOnly ? true : null,
        cursor: current.nextCursor,
        limit: 25,
      );
      if (!mounted || epoch != _fetchEpoch) return;
      final existingIds = current.items.map((c) => c.id).toSet();
      final merged = [
        ...current.items,
        ...page.items.where((c) => !existingIds.contains(c.id)),
      ];
      state = AsyncValue.data(
        current.copyWith(
          items: merged,
          nextCursor: page.nextCursor,
          clearNextCursor: page.nextCursor == null,
          hasMore: page.hasMore,
          isLoadingMore: false,
        ),
      );
    } catch (e) {
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.data(
        current.copyWith(
          isLoadingMore: false,
          loadMoreError: communityFriendlyError(
            e,
            fallback: 'Could not load more communities.',
          ),
        ),
      );
    }
  }

  Future<({bool ok, CommunityMemberStatus? status, String? error})>
  joinCommunity(String communityIdOrSlug, {String? note}) async {
    if (_inFlightMembershipOps.contains(communityIdOrSlug)) {
      return (ok: false, status: null, error: 'Request already in progress.');
    }
    _inFlightMembershipOps.add(communityIdOrSlug);
    try {
      final res = await _dataSource.joinCommunity(
        communityIdOrSlug,
        note: note,
      );
      _broadcastMembershipSync(
        communityId: res.communityId,
        status: res.membership.status,
        role: res.membership.role,
        membersCount: res.membersCount,
      );
      return (ok: true, status: res.membership.status, error: null);
    } catch (e) {
      return (
        ok: false,
        status: null,
        error: communityFriendlyError(e, fallback: 'Could not join community.'),
      );
    } finally {
      _inFlightMembershipOps.remove(communityIdOrSlug);
    }
  }

  Future<({bool ok, CommunityMemberStatus? status, String? error})>
  leaveCommunity(String communityIdOrSlug) async {
    if (_inFlightMembershipOps.contains(communityIdOrSlug)) {
      return (ok: false, status: null, error: 'Request already in progress.');
    }
    _inFlightMembershipOps.add(communityIdOrSlug);
    try {
      final res = await _dataSource.leaveCommunity(communityIdOrSlug);
      _broadcastMembershipSync(
        communityId: res.communityId,
        status: res.membership.status,
        role: null,
        clearRole: true,
        membersCount: res.membersCount,
      );
      return (ok: true, status: res.membership.status, error: null);
    } catch (e) {
      return (
        ok: false,
        status: null,
        error: communityFriendlyError(
          e,
          fallback: 'Could not leave community.',
        ),
      );
    } finally {
      _inFlightMembershipOps.remove(communityIdOrSlug);
    }
  }

  void _broadcastMembershipSync({
    required String communityId,
    required CommunityMemberStatus status,
    CommunityMemberRole? role,
    bool clearRole = false,
    required int membersCount,
  }) {
    syncMembershipOutcome(
      communityId: communityId,
      status: status,
      role: role,
      clearRole: clearRole,
      membersCount: membersCount,
    );
    // Keep unfiltered and search-filtered directories synchronized cleanly
    try {
      _ref
          .read(communitiesDirectoryProvider.notifier)
          .syncMembershipOutcome(
            communityId: communityId,
            status: status,
            role: role,
            clearRole: clearRole,
            membersCount: membersCount,
          );
    } catch (_) {}
    try {
      _ref
          .read(hubSearchDirectoryProvider.notifier)
          .syncMembershipOutcome(
            communityId: communityId,
            status: status,
            role: role,
            clearRole: clearRole,
            membersCount: membersCount,
          );
    } catch (_) {}
  }

  void syncMembersCount(String communityId, int membersCount) {
    final current = state.valueOrNull;
    if (current != null && mounted) {
      final idx = current.items.indexWhere((c) => c.id == communityId);
      if (idx != -1) {
        final updated = List<ManagedCommunity>.from(current.items);
        updated[idx] = updated[idx].copyWith(membersCount: membersCount);
        state = AsyncValue.data(current.copyWith(items: updated));
      }
    }
    final selected = _ref.read(selectedCommunityProvider);
    if (selected != null && selected.id == communityId) {
      _ref.read(selectedCommunityProvider.notifier).state = selected.copyWith(
        membersCount: membersCount,
      );
    }
  }

  void syncMembershipOutcome({
    required String communityId,
    required CommunityMemberStatus status,
    CommunityMemberRole? role,
    bool clearRole = false,
    required int membersCount,
  }) {
    final current = state.valueOrNull;
    if (current != null && mounted) {
      final idx = current.items.indexWhere((c) => c.id == communityId);
      if (idx != -1) {
        final updated = List<ManagedCommunity>.from(current.items);
        updated[idx] = updated[idx].copyWith(
          viewerMembershipStatus: status,
          viewerRole: role,
          clearViewerRole: clearRole,
          membersCount: membersCount,
        );
        state = AsyncValue.data(current.copyWith(items: updated));
      }
    }

    final selected = _ref.read(selectedCommunityProvider);
    if (selected != null && selected.id == communityId) {
      _ref.read(selectedCommunityProvider.notifier).state = selected.copyWith(
        viewerMembershipStatus: status,
        viewerRole: role,
        clearViewerRole: clearRole,
        membersCount: membersCount,
      );
    }
  }
}

/// Primary unfiltered community catalogue backing activeCommunityProvider & J01 switcher.
final communitiesDirectoryProvider =
    StateNotifierProvider<
      CommunitiesDirectoryNotifier,
      AsyncValue<PaginatedCommunityState<ManagedCommunity>>
    >((ref) {
      final ds = ref.watch(communityRemoteDataSourceProvider);
      return CommunitiesDirectoryNotifier(
        ds,
        ref,
        const CommunitiesFilterState(),
        restoreSavedSelection: true,
      );
    });

/// Search & filter directory isolated for J08 so searching in J08 never alters activeCommunityProvider.
final hubSearchDirectoryProvider =
    StateNotifierProvider<
      CommunitiesDirectoryNotifier,
      AsyncValue<PaginatedCommunityState<ManagedCommunity>>
    >((ref) {
      final ds = ref.watch(communityRemoteDataSourceProvider);
      final filter = ref.watch(communitiesFilterProvider);
      return CommunitiesDirectoryNotifier(ds, ref, filter);
    });

/// Resolves the active Managed Community for J01/J02/J03/J04/J09:
/// prefers the explicitly selected community, otherwise defaults to PAN India (All-India)
/// before falling back to matching the user's active city hub.
final activeCommunityProvider = Provider<ManagedCommunity?>((ref) {
  final explicit = ref.watch(selectedCommunityProvider);
  if (explicit != null) return explicit;

  final dir = ref.watch(communitiesDirectoryProvider).valueOrNull;
  if (dir == null || dir.items.isEmpty) return null;

  for (final c in dir.items) {
    if (c.isNational || c.slug == 'pan-india') {
      return c;
    }
  }

  final city = ref.watch(currentHubCityProvider).trim().toLowerCase();
  for (final c in dir.items) {
    if (c.communityType == CommunityType.city &&
        c.city.trim().toLowerCase() == city) {
      return c;
    }
  }
  for (final c in dir.items) {
    if (c.city.trim().toLowerCase() == city) {
      return c;
    }
  }
  return null;
});

// ==============================================================================
// 2. Community Feed Notifier (Paginated + Epoch Guarded + Live Reconciled)
// ==============================================================================

class CommunityFeedNotifier
    extends
        StateNotifier<AsyncValue<PaginatedCommunityState<CommunityPostItem>>> {
  final CommunityRemoteDataSource _dataSource;
  final Ref _ref;
  final String? _communityId;
  final String _city;
  final CommunityPostType? _type;
  final Set<String> _inFlightApplauds = {};
  final Map<String, int> _postApplaudEpoch = {};
  final Map<String, DateTime> _latestReactionTimestamp = {};
  final LinkedHashSet<String> _countedCommentIds = LinkedHashSet<String>();
  final LinkedHashSet<String> _countedDeletedCommentIds =
      LinkedHashSet<String>();
  Future<void>? _inFlightFetch;
  int _fetchEpoch = 0;

  CommunityFeedNotifier(
    this._dataSource,
    this._ref, {
    String? communityId,
    required String city,
    CommunityPostType? type,
  }) : _communityId = communityId,
       _city = city,
       _type = type,
       super(const AsyncValue.loading()) {
    fetchFeed();
  }

  Future<void> fetchFeed({bool force = false}) {
    if (!force && _inFlightFetch != null) return _inFlightFetch!;
    _inFlightFetch = _performFetchFeed();
    return _inFlightFetch!;
  }

  Future<void> _performFetchFeed() async {
    final epoch = ++_fetchEpoch;
    final previous = state.valueOrNull;
    if (previous == null) {
      state = const AsyncValue.loading();
    }

    try {
      final page = await _dataSource.listPostsPage(
        communityId: _communityId,
        city: _communityId == null ? _city : null,
        type: _type?.toApiString(),
        limit: 20,
      );
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.data(
        PaginatedCommunityState(
          items: page.items,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          total: page.total,
        ),
      );
    } catch (e, st) {
      if (!mounted || epoch != _fetchEpoch) return;
      if (previous != null) {
        state = AsyncValue.data(
          previous.copyWith(
            refreshError: communityFriendlyError(
              e,
              fallback: 'Could not refresh community feed.',
            ),
          ),
        );
      } else {
        state = AsyncValue.error(e, st);
      }
    } finally {
      if (epoch == _fetchEpoch) {
        _inFlightFetch = null;
      }
    }
  }

  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current == null ||
        current.isLoadingMore ||
        !current.hasMore ||
        current.nextCursor == null) {
      return;
    }

    final epoch = _fetchEpoch;
    state = AsyncValue.data(
      current.copyWith(isLoadingMore: true, clearLoadMoreError: true),
    );
    try {
      final page = await _dataSource.listPostsPage(
        communityId: _communityId,
        city: _communityId == null ? _city : null,
        type: _type?.toApiString(),
        cursor: current.nextCursor,
        limit: 20,
      );
      if (!mounted || epoch != _fetchEpoch) return;
      final existingIds = current.items.map((p) => p.id).toSet();
      final merged = [
        ...current.items,
        ...page.items.where((p) => !existingIds.contains(p.id)),
      ];
      state = AsyncValue.data(
        current.copyWith(
          items: merged,
          nextCursor: page.nextCursor,
          clearNextCursor: page.nextCursor == null,
          hasMore: page.hasMore,
          isLoadingMore: false,
        ),
      );
    } catch (e) {
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.data(
        current.copyWith(
          isLoadingMore: false,
          loadMoreError: communityFriendlyError(
            e,
            fallback: 'Could not load more posts.',
          ),
        ),
      );
    }
  }

  Future<({bool ok, String? error})> toggleApplaud(String postId) async {
    final current = state.valueOrNull;
    if (current == null || _inFlightApplauds.contains(postId)) {
      return (ok: false, error: null);
    }

    final index = current.items.indexWhere((p) => p.id == postId);
    if (index == -1) return (ok: false, error: null);

    _inFlightApplauds.add(postId);
    final reqEpoch = (_postApplaudEpoch[postId] ?? 0) + 1;
    _postApplaudEpoch[postId] = reqEpoch;
    final fetchEpochAtStart = _fetchEpoch;

    final post = current.items[index];
    final wasApplauded = post.hasApplauded;
    final optimisticCount = wasApplauded
        ? (post.applaudsCount > 0 ? post.applaudsCount - 1 : 0)
        : post.applaudsCount + 1;

    final updatedList = List<CommunityPostItem>.from(current.items);
    updatedList[index] = post.copyWith(
      hasApplauded: !wasApplauded,
      applaudsCount: optimisticCount,
    );
    state = AsyncValue.data(current.copyWith(items: updatedList));

    try {
      final res = await _dataSource.applaudPost(postId);
      if (!mounted ||
          fetchEpochAtStart != _fetchEpoch ||
          _postApplaudEpoch[postId] != reqEpoch) {
        return (ok: true, error: null);
      }
      final latest = state.valueOrNull ?? current;
      final reconciledList = List<CommunityPostItem>.from(latest.items);
      final rIndex = reconciledList.indexWhere((p) => p.id == postId);
      if (rIndex != -1) {
        reconciledList[rIndex] = reconciledList[rIndex].copyWith(
          hasApplauded: res.applauded,
          applaudsCount: res.applaudsCount,
        );
        state = AsyncValue.data(latest.copyWith(items: reconciledList));
      }
      return (ok: true, error: null);
    } catch (e) {
      if (!mounted) {
        return (ok: false, error: communityFriendlyError(e));
      }
      if (fetchEpochAtStart == _fetchEpoch &&
          _postApplaudEpoch[postId] == reqEpoch) {
        final latest = state.valueOrNull ?? current;
        final rollbackList = List<CommunityPostItem>.from(latest.items);
        final rbIndex = rollbackList.indexWhere((p) => p.id == postId);
        if (rbIndex != -1) {
          rollbackList[rbIndex] = post;
          state = AsyncValue.data(latest.copyWith(items: rollbackList));
        }
      }
      return (
        ok: false,
        error: communityFriendlyError(
          e,
          fallback: 'Could not update applause.',
        ),
      );
    } finally {
      _inFlightApplauds.remove(postId);
    }
  }

  void syncPostLocal(CommunityPostItem updatedPost) {
    final current = state.valueOrNull;
    if (current == null) return;
    final idx = current.items.indexWhere((p) => p.id == updatedPost.id);
    if (idx == -1) return;
    final updatedList = List<CommunityPostItem>.from(current.items);
    updatedList[idx] = updatedPost;
    state = AsyncValue.data(current.copyWith(items: updatedList));
  }

  void addPost(CommunityPostItem newPost) {
    if (!_matchesActiveScope(newPost.communityId, newPost.city)) return;
    if (_type != null && newPost.type != _type) return;

    final current = state.valueOrNull;
    if (current == null) {
      state = AsyncValue.data(PaginatedCommunityState(items: [newPost]));
      return;
    }
    final existingIdx = current.items.indexWhere((p) => p.id == newPost.id);
    if (existingIdx != -1) {
      syncPostLocal(newPost);
      return;
    }
    // Keep pinned posts ahead of unpinned new posts
    final pinned = current.items.where((p) => p.isPinned).toList();
    final unpinned = current.items.where((p) => !p.isPinned).toList();
    final nextItems = newPost.isPinned
        ? [newPost, ...pinned, ...unpinned]
        : [...pinned, newPost, ...unpinned];
    state = AsyncValue.data(current.copyWith(items: nextItems));
  }

  void removePost(String postId) {
    final current = state.valueOrNull;
    if (current == null) return;
    state = AsyncValue.data(
      current.copyWith(
        items: current.items.where((p) => p.id != postId).toList(),
      ),
    );
  }

  void recordCountedComment(String commentId) {
    if (commentId.isEmpty) return;
    _countedCommentIds.add(commentId);
    if (_countedCommentIds.length > 500) {
      _countedCommentIds.remove(_countedCommentIds.first);
    }
  }

  void recordDeletedComment(String commentId) {
    if (commentId.isEmpty) return;
    _countedDeletedCommentIds.add(commentId);
    if (_countedDeletedCommentIds.length > 500) {
      _countedDeletedCommentIds.remove(_countedDeletedCommentIds.first);
    }
  }

  bool _matchesActiveScope(String? eventCommunityId, String? eventCity) {
    if (_communityId != null && _communityId.isNotEmpty) {
      return eventCommunityId == _communityId;
    }
    if (eventCity == null || eventCity.trim().isEmpty) return false;
    return eventCity.trim().toLowerCase() == _city.trim().toLowerCase();
  }

  /// Applies verified realtime community events to the feed without double-counting
  /// or leaking events from unrelated communities/cities or filters.
  void applyRealtimeEvent(CommunityRealtimeEvent event) {
    if (!mounted) return;
    final payload = event.payload;
    final current = state.valueOrNull;

    switch (event.eventType) {
      case 'community:post:created':
        final postMap = payload['post'] is Map
            ? Map<String, dynamic>.from(payload['post'] as Map)
            : (payload.containsKey('title') && payload.containsKey('author')
                  ? payload
                  : null);
        if (postMap != null) {
          final incoming = CommunityPostItem.fromJson(postMap);
          addPost(incoming);
        } else if (_matchesActiveScope(event.communityId, event.city)) {
          // Minimal outbox summary payload: reconcile cleanly via backend REST
          fetchFeed(force: true);
        }
        break;

      case 'community:post:updated':
        if (current == null) return;
        final postMap = payload['post'] is Map
            ? Map<String, dynamic>.from(payload['post'] as Map)
            : (payload.containsKey('title') && payload.containsKey('author')
                  ? payload
                  : null);
        if (postMap != null) {
          final updated = CommunityPostItem.fromJson(postMap);
          syncPostLocal(updated);
        } else if (event.entityId != null &&
            current.items.any((p) => p.id == event.entityId)) {
          final targetId = event.entityId!;
          final existingIdx = current.items.indexWhere((p) => p.id == targetId);
          if (existingIdx != -1) {
            final cur = current.items[existingIdx];
            syncPostLocal(
              cur.copyWith(
                title: payload['title'] as String? ?? cur.title,
                body: payload['body'] as String? ?? cur.body,
                isPinned: payload['isPinned'] as bool? ?? cur.isPinned,
              ),
            );
          }
        }
        break;

      case 'community:post:deleted':
        final id = payload['postId'] as String? ?? event.entityId;
        if (id != null) removePost(id);
        break;

      case 'community:post:moderated':
        final id = payload['postId'] as String? ?? event.entityId;
        final status = (payload['status'] as String? ?? '').toUpperCase();
        if (id != null && status != 'ACTIVE') {
          removePost(id);
        } else if (status == 'ACTIVE' &&
            _matchesActiveScope(event.communityId, event.city)) {
          fetchFeed(force: true);
        }
        break;

      case 'community:post:reaction_changed':
        if (current == null) return;
        final postId = payload['postId'] as String? ?? event.entityId;
        if (postId == null) return;
        final idx = current.items.indexWhere((p) => p.id == postId);
        if (idx == -1) return;

        final ts = event.timestamp;
        if (ts != null) {
          final prev = _latestReactionTimestamp[postId];
          if (prev != null && ts.isBefore(prev)) return;
          _latestReactionTimestamp[postId] = ts;
        }

        final serverCount = payload['applaudsCount'] as int?;
        if (serverCount == null) return;
        final viewerId = _ref.read(currentCommunityUserIdProvider);
        final isOwnEvent =
            viewerId != null &&
            viewerId.isNotEmpty &&
            event.actorId == viewerId;

        final existing = current.items[idx];
        final nextHasApplauded = isOwnEvent && payload['applauded'] is bool
            ? payload['applauded'] as bool
            : existing.hasApplauded;

        _postApplaudEpoch[postId] = (_postApplaudEpoch[postId] ?? 0) + 1;
        syncPostLocal(
          existing.copyWith(
            applaudsCount: serverCount < 0 ? 0 : serverCount,
            hasApplauded: nextHasApplauded,
          ),
        );
        break;

      case 'community:comment:created':
        if (current == null) return;
        final postId = payload['postId'] as String?;
        final commentId = payload['commentId'] as String? ?? event.entityId;
        if (postId == null || commentId == null) return;
        if (_countedCommentIds.contains(commentId)) return;
        final idx = current.items.indexWhere((p) => p.id == postId);
        if (idx == -1) return;
        recordCountedComment(commentId);
        final existing = current.items[idx];
        final authoritativeCount = payload['commentsCount'] as int?;
        syncPostLocal(
          existing.copyWith(
            commentsCount: authoritativeCount ?? (existing.commentsCount + 1),
          ),
        );
        break;

      case 'community:comment:deleted':
        if (current == null) return;
        final postId = payload['postId'] as String?;
        final commentId = payload['commentId'] as String? ?? event.entityId;
        if (postId == null || commentId == null) return;
        if (_countedDeletedCommentIds.contains(commentId)) return;
        final idx = current.items.indexWhere((p) => p.id == postId);
        if (idx == -1) return;
        recordDeletedComment(commentId);
        final existing = current.items[idx];
        final authoritativeCount = payload['commentsCount'] as int?;
        syncPostLocal(
          existing.copyWith(
            commentsCount:
                authoritativeCount ??
                (existing.commentsCount > 0 ? existing.commentsCount - 1 : 0),
          ),
        );
        break;
    }
  }
}

final communityFeedProvider =
    StateNotifierProvider<
      CommunityFeedNotifier,
      AsyncValue<PaginatedCommunityState<CommunityPostItem>>
    >((ref) {
      final ds = ref.watch(communityRemoteDataSourceProvider);
      final activeCommunity = ref.watch(activeCommunityProvider);
      final city = ref.watch(currentHubCityProvider);
      final filter = ref.watch(communityFeedFilterProvider);
      return CommunityFeedNotifier(
        ds,
        ref,
        communityId: activeCommunity?.id,
        city: city,
        type: filter,
      );
    });

// ==============================================================================
// 3. Followed City Hubs Notifier (Legacy Topic Subscriptions — No Fake Fallback)
// ==============================================================================

class FollowedHubsNotifier extends StateNotifier<AsyncValue<List<String>>> {
  final CommunityRemoteDataSource _dataSource;
  final Ref _ref;
  final Set<String> _inFlightCities = {};
  int _fetchEpoch = 0;

  FollowedHubsNotifier(this._dataSource, this._ref)
    : super(const AsyncValue.loading()) {
    loadHubs();
  }

  Future<void> loadHubs() async {
    final epoch = ++_fetchEpoch;
    final previous = state.valueOrNull;
    if (previous == null) {
      state = const AsyncValue.loading();
    }
    try {
      final hubs = await _dataSource.getUserFollowedHubs();
      if (!mounted || epoch != _fetchEpoch) return;
      _ref.read(followedHubsRefreshErrorProvider.notifier).state = null;
      state = AsyncValue.data(hubs);
    } catch (e, st) {
      if (!mounted || epoch != _fetchEpoch) return;
      if (previous != null) {
        // Preserve last known valid hubs on transient refresh failure
        _ref
            .read(followedHubsRefreshErrorProvider.notifier)
            .state = communityFriendlyError(
          e,
          fallback: 'Could not refresh followed hubs.',
        );
        state = AsyncValue.data(previous);
      } else {
        state = AsyncValue.error(e, st);
      }
    }
  }

  Future<({bool ok, String? error})> follow(String city) async {
    final normalized = city.trim();
    if (normalized.isEmpty ||
        _inFlightCities.contains(normalized.toLowerCase())) {
      return (ok: false, error: null);
    }
    final current = state.valueOrNull ?? const <String>[];
    if (current
        .map((c) => c.toLowerCase())
        .contains(normalized.toLowerCase())) {
      return (ok: true, error: null);
    }

    _inFlightCities.add(normalized.toLowerCase());
    try {
      final success = await _dataSource.followHub(normalized);
      if (success && mounted) {
        final latest = state.valueOrNull ?? current;
        if (!latest
            .map((c) => c.toLowerCase())
            .contains(normalized.toLowerCase())) {
          state = AsyncValue.data([...latest, normalized]);
        }
        return (ok: true, error: null);
      }
      return (ok: false, error: 'Could not follow city hub.');
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(
          e,
          fallback: 'Could not follow city hub.',
        ),
      );
    } finally {
      _inFlightCities.remove(normalized.toLowerCase());
    }
  }

  Future<({bool ok, String? error})> unfollow(String city) async {
    final normalized = city.trim();
    if (normalized.isEmpty ||
        _inFlightCities.contains(normalized.toLowerCase())) {
      return (ok: false, error: null);
    }
    final current = state.valueOrNull ?? const <String>[];

    _inFlightCities.add(normalized.toLowerCase());
    try {
      final success = await _dataSource.unfollowHub(normalized);
      if (success && mounted) {
        final latest = state.valueOrNull ?? current;
        state = AsyncValue.data(
          latest
              .where((c) => c.toLowerCase() != normalized.toLowerCase())
              .toList(),
        );
        return (ok: true, error: null);
      }
      return (ok: false, error: 'Could not unfollow city hub.');
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(
          e,
          fallback: 'Could not unfollow city hub.',
        ),
      );
    } finally {
      _inFlightCities.remove(normalized.toLowerCase());
    }
  }
}

final followedHubsProvider =
    StateNotifierProvider<FollowedHubsNotifier, AsyncValue<List<String>>>((
      ref,
    ) {
      final ds = ref.watch(communityRemoteDataSourceProvider);
      return FollowedHubsNotifier(ds, ref);
    });

// ==============================================================================
// 4. Community Events Notifier (Paginated + Create/Update/Cancel/RSVP)
// ==============================================================================

class CommunityEventsNotifier
    extends
        StateNotifier<AsyncValue<PaginatedCommunityState<CommunityEventItem>>> {
  final CommunityRemoteDataSource _dataSource;
  final String? _communityId;
  final String _city;
  final Set<String> _inFlightRsvps = {};
  int _fetchEpoch = 0;

  CommunityEventsNotifier(
    this._dataSource, {
    String? communityId,
    required String city,
  }) : _communityId = communityId,
       _city = city,
       super(const AsyncValue.loading()) {
    fetchEvents();
  }

  Future<void> fetchEvents() async {
    final epoch = ++_fetchEpoch;
    final previous = state.valueOrNull;
    if (previous == null) {
      state = const AsyncValue.loading();
    }

    try {
      final page = await _dataSource.listEventsPage(
        communityId: _communityId,
        city: _communityId == null ? _city : null,
        limit: 20,
      );
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.data(
        PaginatedCommunityState(
          items: page.items,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          total: page.total,
        ),
      );
    } catch (e, st) {
      if (!mounted || epoch != _fetchEpoch) return;
      if (previous != null) {
        state = AsyncValue.data(
          previous.copyWith(
            refreshError: communityFriendlyError(
              e,
              fallback: 'Could not refresh events.',
            ),
          ),
        );
      } else {
        state = AsyncValue.error(e, st);
      }
    }
  }

  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current == null ||
        current.isLoadingMore ||
        !current.hasMore ||
        current.nextCursor == null) {
      return;
    }

    final epoch = _fetchEpoch;
    state = AsyncValue.data(
      current.copyWith(isLoadingMore: true, clearLoadMoreError: true),
    );
    try {
      final page = await _dataSource.listEventsPage(
        communityId: _communityId,
        city: _communityId == null ? _city : null,
        cursor: current.nextCursor,
        limit: 20,
      );
      if (!mounted || epoch != _fetchEpoch) return;
      final existingIds = current.items.map((e) => e.id).toSet();
      final merged = [
        ...current.items,
        ...page.items.where((e) => !existingIds.contains(e.id)),
      ];
      state = AsyncValue.data(
        current.copyWith(
          items: merged,
          nextCursor: page.nextCursor,
          clearNextCursor: page.nextCursor == null,
          hasMore: page.hasMore,
          isLoadingMore: false,
        ),
      );
    } catch (e) {
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.data(
        current.copyWith(
          isLoadingMore: false,
          loadMoreError: communityFriendlyError(
            e,
            fallback: 'Could not load more events.',
          ),
        ),
      );
    }
  }

  void upsertEventLocal(CommunityEventItem event) {
    final current = state.valueOrNull;
    if (current == null) {
      state = AsyncValue.data(PaginatedCommunityState(items: [event]));
      return;
    }
    final idx = current.items.indexWhere((e) => e.id == event.id);
    final updated = List<CommunityEventItem>.from(current.items);
    if (idx == -1) {
      updated.insert(0, event);
    } else {
      updated[idx] = event;
    }
    state = AsyncValue.data(current.copyWith(items: updated));
  }

  void applyRealtimeEvent(
    CommunityRealtimeEvent event, {
    String? currentUserId,
  }) {
    if (!mounted) return;
    final payload = event.payload;
    final matchesScope = (_communityId != null && _communityId.isNotEmpty)
        ? event.communityId == _communityId
        : (event.city != null &&
              event.city!.trim().toLowerCase() == _city.trim().toLowerCase());

    if (event.eventType == 'community:event:created' && matchesScope) {
      final evMap = payload['event'] is Map
          ? Map<String, dynamic>.from(payload['event'] as Map)
          : null;
      if (evMap != null) {
        upsertEventLocal(CommunityEventItem.fromJson(evMap));
      } else {
        fetchEvents();
      }
      return;
    }

    if (event.eventType == 'community:event:rsvp_changed') {
      final current = state.valueOrNull;
      if (current == null) return;
      final eventId = payload['eventId'] as String? ?? event.entityId;
      final idx = current.items.indexWhere((e) => e.id == eventId);
      if (idx == -1) return;
      final existing = current.items[idx];
      final nextCount = payload['rsvpCount'] as int? ?? existing.rsvpCount;
      final isOwnEvent =
          currentUserId != null &&
          currentUserId.isNotEmpty &&
          event.actorId == currentUserId;
      final nextRsvpd = isOwnEvent && payload['status'] is String
          ? (payload['status'] as String).toUpperCase() == 'CONFIRMED'
          : existing.isRsvpd;
      upsertEventLocal(
        existing.copyWith(rsvpCount: nextCount, isRsvpd: nextRsvpd),
      );
    }
  }

  Future<({bool ok, String? status, int? rsvpCount, String? error})> toggleRsvp(
    String eventId, {
    bool? currentlyRsvpd,
  }) async {
    if (_inFlightRsvps.contains(eventId)) {
      return (ok: false, status: null, rsvpCount: null, error: null);
    }

    final current = state.valueOrNull;
    final index = current?.items.indexWhere((e) => e.id == eventId) ?? -1;
    final existing = index != -1 ? current!.items[index] : null;
    if (existing != null && (existing.isCancelled || existing.isCompleted)) {
      return (
        ok: false,
        status: existing.status,
        rsvpCount: existing.rsvpCount,
        error: 'RSVP is closed for this event.',
      );
    }
    final isCurrentlyRsvpd = currentlyRsvpd ?? (existing?.isRsvpd ?? false);
    if (existing != null && !isCurrentlyRsvpd && !existing.canRsvp) {
      return (
        ok: false,
        status: existing.status,
        rsvpCount: existing.rsvpCount,
        error: 'Event is at full capacity.',
      );
    }
    final targetStatus = isCurrentlyRsvpd ? 'CANCELLED' : 'CONFIRMED';

    _inFlightRsvps.add(eventId);
    final fetchEpochAtStart = _fetchEpoch;
    try {
      final res = await _dataSource.rsvpEvent(eventId, status: targetStatus);
      if (mounted &&
          fetchEpochAtStart == _fetchEpoch &&
          current != null &&
          index != -1) {
        final latest = state.valueOrNull ?? current;
        final updatedList = List<CommunityEventItem>.from(latest.items);
        final latestIdx = updatedList.indexWhere((e) => e.id == eventId);
        if (latestIdx != -1) {
          updatedList[latestIdx] = updatedList[latestIdx].copyWith(
            isRsvpd: res.status == 'CONFIRMED',
            rsvpCount: res.rsvpCount,
          );
          state = AsyncValue.data(latest.copyWith(items: updatedList));
        }
      }
      return (
        ok: true,
        status: res.status,
        rsvpCount: res.rsvpCount,
        error: null,
      );
    } catch (e) {
      return (
        ok: false,
        status: null,
        rsvpCount: null,
        error: communityFriendlyError(e, fallback: 'Could not update RSVP.'),
      );
    } finally {
      _inFlightRsvps.remove(eventId);
    }
  }
}

final communityEventsProvider =
    StateNotifierProvider<
      CommunityEventsNotifier,
      AsyncValue<PaginatedCommunityState<CommunityEventItem>>
    >((ref) {
      final ds = ref.watch(communityRemoteDataSourceProvider);
      final activeCommunity = ref.watch(activeCommunityProvider);
      final city = ref.watch(currentHubCityProvider);
      return CommunityEventsNotifier(
        ds,
        communityId: activeCommunity?.id,
        city: city,
      );
    });

// ==============================================================================
// 5. Post Detail, Threaded Comments & Comment Applause Notifier
// ==============================================================================

@immutable
class PostDetailState {
  final CommunityPostItem post;
  final List<CommunityCommentItem> comments;
  final String? commentsNextCursor;
  final bool hasMoreComments;
  final bool isLoadingMoreComments;
  final String? commentsError;
  final int? commentsTotal;
  final bool isRefreshing;
  final String? refreshError;

  const PostDetailState({
    required this.post,
    this.comments = const [],
    this.commentsNextCursor,
    this.hasMoreComments = false,
    this.isLoadingMoreComments = false,
    this.commentsError,
    this.commentsTotal,
    this.isRefreshing = false,
    this.refreshError,
  });

  /// Canonical count shown in J05 headers: prefers authoritative backend total
  /// when available, never computes from loaded page length.
  int get displayCommentsCount => commentsTotal ?? post.commentsCount;

  PostDetailState copyWith({
    CommunityPostItem? post,
    List<CommunityCommentItem>? comments,
    String? commentsNextCursor,
    bool clearCommentsNextCursor = false,
    bool? hasMoreComments,
    bool? isLoadingMoreComments,
    String? commentsError,
    bool clearCommentsError = false,
    int? commentsTotal,
    bool clearCommentsTotal = false,
    bool? isRefreshing,
    String? refreshError,
    bool clearRefreshError = false,
  }) {
    return PostDetailState(
      post: post ?? this.post,
      comments: comments ?? this.comments,
      commentsNextCursor: clearCommentsNextCursor
          ? null
          : (commentsNextCursor ?? this.commentsNextCursor),
      hasMoreComments: hasMoreComments ?? this.hasMoreComments,
      isLoadingMoreComments:
          isLoadingMoreComments ?? this.isLoadingMoreComments,
      commentsError: clearCommentsError
          ? null
          : (commentsError ?? this.commentsError),
      commentsTotal: clearCommentsTotal
          ? null
          : (commentsTotal ?? this.commentsTotal),
      isRefreshing: isRefreshing ?? this.isRefreshing,
      refreshError: clearRefreshError
          ? null
          : (refreshError ?? this.refreshError),
    );
  }
}

class PostDetailNotifier extends StateNotifier<AsyncValue<PostDetailState>> {
  final CommunityRemoteDataSource _dataSource;
  final Ref _ref;
  final String _postId;
  bool _isPostApplaudInFlight = false;
  bool _isAddingComment = false;
  int _loadEpoch = 0;
  int _postApplaudEpoch = 0;
  DateTime? _lastReactionEventAt;
  final Set<String> _inFlightCommentApplauds = {};
  final Set<String> _countedCommentIds = {};
  final Set<String> _countedDeletedCommentIds = {};

  PostDetailNotifier(this._dataSource, this._ref, this._postId)
    : super(const AsyncValue.loading()) {
    loadPostAndComments();
  }

  List<CommunityCommentItem> _dedupeComments(
    Iterable<CommunityCommentItem> items,
  ) {
    final byId = <String, CommunityCommentItem>{};
    for (final item in items) {
      byId[item.id] = item;
    }
    return byId.values.toList();
  }

  List<CommunityCommentItem> _upsertCommentById(
    List<CommunityCommentItem> current,
    CommunityCommentItem incoming,
  ) {
    final idx = current.indexWhere((c) => c.id == incoming.id);
    if (idx == -1) {
      return [...current, incoming];
    }
    final next = List<CommunityCommentItem>.from(current);
    next[idx] = incoming;
    return next;
  }

  Future<void> loadPostAndComments() async {
    final epoch = ++_loadEpoch;
    final previous = state.valueOrNull;
    if (previous != null) {
      state = AsyncValue.data(
        previous.copyWith(isRefreshing: true, clearRefreshError: true),
      );
    } else {
      state = const AsyncValue.loading();
    }

    try {
      final post = await _dataSource.getPostById(_postId);
      final commentsPage = await _dataSource.listCommentsPage(
        _postId,
        limit: 50,
        includeTotal: true,
      );
      if (!mounted || epoch != _loadEpoch) return;

      final deduped = _dedupeComments(commentsPage.items);
      for (final c in deduped) {
        _countedCommentIds.add(c.id);
      }
      final authoritativeCount = commentsPage.total ?? post.commentsCount;
      final reconciledPost = post.copyWith(commentsCount: authoritativeCount);

      state = AsyncValue.data(
        PostDetailState(
          post: reconciledPost,
          comments: deduped,
          commentsNextCursor: commentsPage.nextCursor,
          hasMoreComments: commentsPage.hasMore,
          commentsTotal: commentsPage.total,
          isRefreshing: false,
        ),
      );
      _ref.read(communityFeedProvider.notifier).syncPostLocal(reconciledPost);
    } catch (e, st) {
      if (!mounted || epoch != _loadEpoch) return;
      if (previous != null) {
        state = AsyncValue.data(
          previous.copyWith(
            isRefreshing: false,
            refreshError: communityFriendlyError(
              e,
              fallback: 'Could not refresh discussion.',
            ),
          ),
        );
      } else {
        state = AsyncValue.error(e, st);
      }
    }
  }

  Future<void> loadMoreComments() async {
    final current = state.valueOrNull;
    if (current == null ||
        current.isLoadingMoreComments ||
        !current.hasMoreComments ||
        current.commentsNextCursor == null) {
      return;
    }

    final epoch = _loadEpoch;
    state = AsyncValue.data(
      current.copyWith(isLoadingMoreComments: true, clearCommentsError: true),
    );
    try {
      final page = await _dataSource.listCommentsPage(
        _postId,
        cursor: current.commentsNextCursor,
        limit: 50,
        includeTotal: true,
      );
      if (!mounted || epoch != _loadEpoch) return;

      final latest = state.valueOrNull ?? current;
      final merged = _dedupeComments([...latest.comments, ...page.items]);
      for (final c in page.items) {
        _countedCommentIds.add(c.id);
      }
      final nextTotal = page.total ?? latest.commentsTotal;
      final updatedPost = nextTotal != null
          ? latest.post.copyWith(commentsCount: nextTotal)
          : latest.post;

      state = AsyncValue.data(
        latest.copyWith(
          post: updatedPost,
          comments: merged,
          commentsNextCursor: page.nextCursor,
          clearCommentsNextCursor: page.nextCursor == null,
          hasMoreComments: page.hasMore,
          commentsTotal: nextTotal,
          isLoadingMoreComments: false,
        ),
      );
      if (nextTotal != null) {
        _ref.read(communityFeedProvider.notifier).syncPostLocal(updatedPost);
      }
    } catch (e) {
      if (!mounted || epoch != _loadEpoch) return;
      final latest = state.valueOrNull ?? current;
      state = AsyncValue.data(
        latest.copyWith(
          isLoadingMoreComments: false,
          commentsError: communityFriendlyError(
            e,
            fallback: 'Could not load more replies.',
          ),
        ),
      );
    }
  }

  Future<({bool ok, String? error})> toggleApplaud() async {
    final current = state.valueOrNull;
    if (current == null || _isPostApplaudInFlight) {
      return (ok: false, error: null);
    }
    _isPostApplaudInFlight = true;
    final epoch = _loadEpoch;
    final reqSeq = ++_postApplaudEpoch;

    final post = current.post;
    final wasApplauded = post.hasApplauded;
    final optimisticCount = wasApplauded
        ? (post.applaudsCount > 0 ? post.applaudsCount - 1 : 0)
        : post.applaudsCount + 1;

    final optimisticPost = post.copyWith(
      hasApplauded: !wasApplauded,
      applaudsCount: optimisticCount,
    );
    state = AsyncValue.data(current.copyWith(post: optimisticPost));
    _ref.read(communityFeedProvider.notifier).syncPostLocal(optimisticPost);

    try {
      final res = await _dataSource.applaudPost(_postId);
      if (!mounted || epoch != _loadEpoch || reqSeq != _postApplaudEpoch) {
        return (ok: true, error: null);
      }
      final latest = state.valueOrNull ?? current;
      final confirmedPost = latest.post.copyWith(
        hasApplauded: res.applauded,
        applaudsCount: res.applaudsCount,
      );
      state = AsyncValue.data(latest.copyWith(post: confirmedPost));
      _ref.read(communityFeedProvider.notifier).syncPostLocal(confirmedPost);
      return (ok: true, error: null);
    } catch (e) {
      if (mounted && epoch == _loadEpoch && reqSeq == _postApplaudEpoch) {
        final latest = state.valueOrNull ?? current;
        final rolledBackPost = latest.post.copyWith(
          hasApplauded: post.hasApplauded,
          applaudsCount: post.applaudsCount,
        );
        state = AsyncValue.data(latest.copyWith(post: rolledBackPost));
        _ref.read(communityFeedProvider.notifier).syncPostLocal(rolledBackPost);
      }
      return (
        ok: false,
        error: communityFriendlyError(
          e,
          fallback: 'Could not update applause.',
        ),
      );
    } finally {
      _isPostApplaudInFlight = false;
    }
  }

  Future<({bool ok, String? error})> updatePost({
    String? title,
    String? body,
    List<String>? tags,
  }) async {
    try {
      final updated = await _dataSource.updatePost(
        _postId,
        title: title,
        body: body,
        tags: tags,
      );
      if (!mounted) return (ok: true, error: null);
      final current = state.valueOrNull;
      if (current != null) {
        state = AsyncValue.data(current.copyWith(post: updated));
      }
      _ref.read(communityFeedProvider.notifier).syncPostLocal(updated);
      return (ok: true, error: null);
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(e, fallback: 'Could not update post.'),
      );
    }
  }

  Future<({bool ok, String? error})> deletePost() async {
    try {
      await _dataSource.deletePost(_postId);
      _ref.read(communityFeedProvider.notifier).removePost(_postId);
      return (ok: true, error: null);
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(e, fallback: 'Could not delete post.'),
      );
    }
  }

  /// Creates one comment with strict single-flight locking, post-await state merge,
  /// and ID-based deduplication so POST response + socket + refresh never duplicate
  /// the comment row or double-increment commentsCount.
  Future<({bool ok, String? error})> addComment(
    String content, {
    String? parentCommentId,
  }) async {
    final current = state.valueOrNull;
    final trimmed = content.trim();
    if (current == null || trimmed.isEmpty) {
      return (ok: false, error: 'Please write a comment before sending.');
    }
    if (_isAddingComment) {
      return (ok: false, error: null);
    }

    _isAddingComment = true;
    final epoch = _loadEpoch;
    try {
      final newComment = await _dataSource.createComment(
        _postId,
        trimmed,
        parentCommentId: parentCommentId,
      );
      if (!mounted || epoch != _loadEpoch) return (ok: true, error: null);

      final latest = state.valueOrNull ?? current;
      final alreadyPresent = latest.comments.any((c) => c.id == newComment.id);
      final alreadyCounted = _countedCommentIds.contains(newComment.id);
      _countedCommentIds.add(newComment.id);
      _ref
          .read(communityFeedProvider.notifier)
          .recordCountedComment(newComment.id);

      var updatedComments = _upsertCommentById(latest.comments, newComment);

      if (!alreadyPresent && parentCommentId != null) {
        final pIdx = updatedComments.indexWhere((c) => c.id == parentCommentId);
        if (pIdx != -1) {
          updatedComments[pIdx] = updatedComments[pIdx].copyWith(
            repliesCount: updatedComments[pIdx].repliesCount + 1,
          );
        }
      }

      final shouldIncrement = !alreadyPresent && !alreadyCounted;
      final nextCount = shouldIncrement
          ? latest.displayCommentsCount + 1
          : latest.displayCommentsCount;

      final updatedPost = latest.post.copyWith(commentsCount: nextCount);
      state = AsyncValue.data(
        latest.copyWith(
          comments: updatedComments,
          post: updatedPost,
          commentsTotal: nextCount,
        ),
      );
      _ref.read(communityFeedProvider.notifier).syncPostLocal(updatedPost);
      return (ok: true, error: null);
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(e, fallback: 'Could not post comment.'),
      );
    } finally {
      _isAddingComment = false;
    }
  }

  Future<({bool ok, String? error})> editComment(
    String commentId,
    String content,
  ) async {
    final current = state.valueOrNull;
    if (current == null || content.trim().isEmpty) {
      return (ok: false, error: 'Comment cannot be empty.');
    }
    try {
      final updated = await _dataSource.updateComment(
        commentId,
        content.trim(),
      );
      if (!mounted) return (ok: true, error: null);
      final latest = state.valueOrNull ?? current;
      state = AsyncValue.data(
        latest.copyWith(comments: _upsertCommentById(latest.comments, updated)),
      );
      return (ok: true, error: null);
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(e, fallback: 'Could not update comment.'),
      );
    }
  }

  Future<({bool ok, String? error})> deleteComment(String commentId) async {
    final current = state.valueOrNull;
    if (current == null) return (ok: false, error: null);
    try {
      await _dataSource.deleteComment(commentId);
      if (!mounted) return (ok: true, error: null);
      final latest = state.valueOrNull ?? current;
      final idx = latest.comments.indexWhere((c) => c.id == commentId);
      if (idx == -1) return (ok: true, error: null);

      final target = latest.comments[idx];
      final hasReplies =
          target.repliesCount > 0 ||
          latest.comments.any((c) => c.parentCommentId == commentId);

      final updatedList = List<CommunityCommentItem>.from(latest.comments);
      if (hasReplies) {
        updatedList[idx] = target.copyWith(
          status: 'DELETED',
          content: '[deleted]',
        );
      } else {
        updatedList.removeAt(idx);
      }

      final alreadyCountedDelete = _countedDeletedCommentIds.contains(
        commentId,
      );
      _countedDeletedCommentIds.add(commentId);
      _ref.read(communityFeedProvider.notifier).recordDeletedComment(commentId);

      final baseCount = latest.displayCommentsCount;
      final nextCount = alreadyCountedDelete
          ? baseCount
          : (baseCount > 0 ? baseCount - 1 : 0);

      final updatedPost = latest.post.copyWith(commentsCount: nextCount);
      state = AsyncValue.data(
        latest.copyWith(
          comments: updatedList,
          post: updatedPost,
          commentsTotal: nextCount,
        ),
      );
      _ref.read(communityFeedProvider.notifier).syncPostLocal(updatedPost);
      return (ok: true, error: null);
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(e, fallback: 'Could not delete comment.'),
      );
    }
  }

  Future<({bool ok, String? error})> toggleCommentApplaud(
    String commentId,
  ) async {
    final current = state.valueOrNull;
    if (current == null || _inFlightCommentApplauds.contains(commentId)) {
      return (ok: false, error: null);
    }

    final idx = current.comments.indexWhere((c) => c.id == commentId);
    if (idx == -1) return (ok: false, error: null);

    _inFlightCommentApplauds.add(commentId);
    final original = current.comments[idx];
    final wasApplauded = original.hasApplauded;
    final optimisticCount = wasApplauded
        ? (original.applaudsCount > 0 ? original.applaudsCount - 1 : 0)
        : original.applaudsCount + 1;

    final optimisticList = List<CommunityCommentItem>.from(current.comments);
    optimisticList[idx] = original.copyWith(
      hasApplauded: !wasApplauded,
      applaudsCount: optimisticCount,
    );
    state = AsyncValue.data(current.copyWith(comments: optimisticList));

    try {
      final res = await _dataSource.applaudComment(commentId);
      if (!mounted) return (ok: true, error: null);
      final latest = state.valueOrNull ?? current;
      final reconciled = List<CommunityCommentItem>.from(latest.comments);
      final rIdx = reconciled.indexWhere((c) => c.id == commentId);
      if (rIdx != -1) {
        reconciled[rIdx] = reconciled[rIdx].copyWith(
          hasApplauded: res.applauded,
          applaudsCount: res.applaudsCount,
        );
        state = AsyncValue.data(latest.copyWith(comments: reconciled));
      }
      return (ok: true, error: null);
    } catch (e) {
      if (mounted) {
        final latest = state.valueOrNull ?? current;
        final rolledBack = List<CommunityCommentItem>.from(latest.comments);
        final rbIdx = rolledBack.indexWhere((c) => c.id == commentId);
        if (rbIdx != -1) {
          rolledBack[rbIdx] = original;
          state = AsyncValue.data(latest.copyWith(comments: rolledBack));
        }
      }
      return (
        ok: false,
        error: communityFriendlyError(
          e,
          fallback: 'Could not update comment applause.',
        ),
      );
    } finally {
      _inFlightCommentApplauds.remove(commentId);
    }
  }

  /// Applies realtime events targeting this post with strict ID deduplication
  /// and ordering guarantees.
  void applyRealtimeEvent(CommunityRealtimeEvent event) {
    if (!mounted) return;
    final current = state.valueOrNull;
    if (current == null) return;
    final payload = event.payload;
    final viewerId = _ref.read(currentCommunityUserIdProvider);

    switch (event.eventType) {
      case 'community:post:reaction_changed':
        final targetPostId = payload['postId'] as String? ?? event.entityId;
        if (targetPostId != _postId) return;
        final ts = event.timestamp;
        if (ts != null &&
            _lastReactionEventAt != null &&
            ts.isBefore(_lastReactionEventAt!)) {
          return;
        }
        if (ts != null) _lastReactionEventAt = ts;

        final count = payload['applaudsCount'] as int?;
        if (count == null) return;
        final isOwn =
            viewerId != null &&
            viewerId.isNotEmpty &&
            event.actorId == viewerId;
        _postApplaudEpoch++;
        final nextPost = current.post.copyWith(
          applaudsCount: count < 0 ? 0 : count,
          hasApplauded: isOwn && payload['applauded'] is bool
              ? payload['applauded'] as bool
              : current.post.hasApplauded,
        );
        state = AsyncValue.data(current.copyWith(post: nextPost));
        _ref.read(communityFeedProvider.notifier).syncPostLocal(nextPost);
        break;

      case 'community:comment:created':
        final postId = payload['postId'] as String?;
        if (postId != _postId) return;
        final commentMap = payload['comment'] is Map
            ? Map<String, dynamic>.from(payload['comment'] as Map)
            : (payload.containsKey('content') && payload.containsKey('author')
                  ? payload
                  : null);
        if (commentMap == null) {
          // Summary-only event: fetch canonical server state without duplicating
          loadPostAndComments();
          return;
        }
        final incoming = CommunityCommentItem.fromJson(commentMap);
        final alreadyPresent = current.comments.any((c) => c.id == incoming.id);
        final alreadyCounted = _countedCommentIds.contains(incoming.id);
        _countedCommentIds.add(incoming.id);
        _ref
            .read(communityFeedProvider.notifier)
            .recordCountedComment(incoming.id);

        var updatedComments = _upsertCommentById(current.comments, incoming);
        if (!alreadyPresent && incoming.parentCommentId != null) {
          final pIdx = updatedComments.indexWhere(
            (c) => c.id == incoming.parentCommentId,
          );
          if (pIdx != -1) {
            updatedComments[pIdx] = updatedComments[pIdx].copyWith(
              repliesCount: updatedComments[pIdx].repliesCount + 1,
            );
          }
        }
        final serverTotal = payload['commentsCount'] as int?;
        final nextCount =
            serverTotal ??
            ((!alreadyPresent && !alreadyCounted)
                ? current.displayCommentsCount + 1
                : current.displayCommentsCount);
        final nextPost = current.post.copyWith(commentsCount: nextCount);
        state = AsyncValue.data(
          current.copyWith(
            comments: updatedComments,
            post: nextPost,
            commentsTotal: nextCount,
          ),
        );
        _ref.read(communityFeedProvider.notifier).syncPostLocal(nextPost);
        break;

      case 'community:comment:updated':
        final commentId = payload['commentId'] as String? ?? event.entityId;
        if (commentId == null) return;
        final commentMap = payload['comment'] is Map
            ? Map<String, dynamic>.from(payload['comment'] as Map)
            : null;
        if (commentMap != null) {
          final updated = CommunityCommentItem.fromJson(commentMap);
          state = AsyncValue.data(
            current.copyWith(
              comments: _upsertCommentById(current.comments, updated),
            ),
          );
        } else {
          final idx = current.comments.indexWhere((c) => c.id == commentId);
          if (idx != -1 && payload['content'] is String) {
            final list = List<CommunityCommentItem>.from(current.comments);
            list[idx] = list[idx].copyWith(
              content: payload['content'] as String,
              editedAt: payload['editedAt'] is String
                  ? DateTime.tryParse(payload['editedAt'] as String)
                  : DateTime.now(),
            );
            state = AsyncValue.data(current.copyWith(comments: list));
          }
        }
        break;

      case 'community:comment:deleted':
        final postId = payload['postId'] as String?;
        final commentId = payload['commentId'] as String? ?? event.entityId;
        if (postId != null && postId != _postId) return;
        if (commentId == null) return;
        final idx = current.comments.indexWhere((c) => c.id == commentId);
        final list = List<CommunityCommentItem>.from(current.comments);
        if (idx != -1) {
          final target = list[idx];
          final hasReplies =
              target.repliesCount > 0 ||
              list.any((c) => c.parentCommentId == commentId);
          if (hasReplies) {
            list[idx] = target.copyWith(
              status: 'DELETED',
              content: '[deleted]',
            );
          } else {
            list.removeAt(idx);
          }
        }
        final alreadyDeleted = _countedDeletedCommentIds.contains(commentId);
        _countedDeletedCommentIds.add(commentId);
        _ref
            .read(communityFeedProvider.notifier)
            .recordDeletedComment(commentId);
        final serverTotal = payload['commentsCount'] as int?;
        final nextCount =
            serverTotal ??
            (alreadyDeleted
                ? current.displayCommentsCount
                : (current.displayCommentsCount > 0
                      ? current.displayCommentsCount - 1
                      : 0));
        final nextPost = current.post.copyWith(commentsCount: nextCount);
        state = AsyncValue.data(
          current.copyWith(
            comments: list,
            post: nextPost,
            commentsTotal: nextCount,
          ),
        );
        _ref.read(communityFeedProvider.notifier).syncPostLocal(nextPost);
        break;

      case 'community:comment:reaction_changed':
        final commentId = payload['commentId'] as String? ?? event.entityId;
        if (commentId == null) return;
        final idx = current.comments.indexWhere((c) => c.id == commentId);
        if (idx == -1) return;
        final count = payload['applaudsCount'] as int?;
        if (count == null) return;
        final isOwn =
            viewerId != null &&
            viewerId.isNotEmpty &&
            event.actorId == viewerId;
        final list = List<CommunityCommentItem>.from(current.comments);
        list[idx] = list[idx].copyWith(
          applaudsCount: count < 0 ? 0 : count,
          hasApplauded: isOwn && payload['applauded'] is bool
              ? payload['applauded'] as bool
              : list[idx].hasApplauded,
        );
        state = AsyncValue.data(current.copyWith(comments: list));
        break;

      case 'community:post:moderated':
      case 'community:post:deleted':
        final targetId = payload['postId'] as String? ?? event.entityId;
        if (targetId != _postId) return;
        final status = (payload['status'] as String? ?? 'DELETED')
            .toUpperCase();
        if (status != 'ACTIVE') {
          _ref.read(communityFeedProvider.notifier).removePost(_postId);
          state = AsyncValue.error(
            Exception('This post is no longer available ($status).'),
            StackTrace.current,
          );
        }
        break;
    }
  }
}

final postDetailProvider =
    StateNotifierProvider.family<
      PostDetailNotifier,
      AsyncValue<PostDetailState>,
      String
    >((ref, id) {
      final ds = ref.watch(communityRemoteDataSourceProvider);
      return PostDetailNotifier(ds, ref, id);
    });

// ==============================================================================
// 6. Managed Community Members Notifier (J04 + Moderator Membership Decisions)
// ==============================================================================

@immutable
class CommunityMembersQueryKey {
  final String communityIdOrSlug;
  final CommunityMemberRole? role;
  final CommunityMemberStatus? status;

  const CommunityMembersQueryKey({
    required this.communityIdOrSlug,
    this.role,
    this.status,
  });

  @override
  bool operator ==(Object other) {
    return other is CommunityMembersQueryKey &&
        other.communityIdOrSlug == communityIdOrSlug &&
        other.role == role &&
        other.status == status;
  }

  @override
  int get hashCode => Object.hash(communityIdOrSlug, role, status);
}

class CommunityMembersNotifier
    extends
        StateNotifier<
          AsyncValue<PaginatedCommunityState<CommunityMemberItem>>
        > {
  final CommunityRemoteDataSource _dataSource;
  final Ref _ref;
  final CommunityMembersQueryKey _key;
  int _fetchEpoch = 0;

  CommunityMembersNotifier(this._dataSource, this._ref, this._key)
    : super(const AsyncValue.loading()) {
    fetchMembers();
  }

  Future<void> fetchMembers() async {
    final epoch = ++_fetchEpoch;
    try {
      state = const AsyncValue.loading();
      final page = await _dataSource.listCommunityMembers(
        _key.communityIdOrSlug,
        role: _key.role,
        status: _key.status,
        limit: 25,
        includeTotal: true,
      );
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.data(
        PaginatedCommunityState(
          items: page.items,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
          total: page.total,
        ),
      );
    } catch (e, st) {
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> loadMore() async {
    final current = state.valueOrNull;
    if (current == null ||
        current.isLoadingMore ||
        !current.hasMore ||
        current.nextCursor == null) {
      return;
    }

    final epoch = _fetchEpoch;
    state = AsyncValue.data(
      current.copyWith(isLoadingMore: true, clearLoadMoreError: true),
    );
    try {
      final page = await _dataSource.listCommunityMembers(
        _key.communityIdOrSlug,
        role: _key.role,
        status: _key.status,
        cursor: current.nextCursor,
        limit: 25,
      );
      if (!mounted || epoch != _fetchEpoch) return;
      final existingIds = current.items.map((m) => m.membershipId).toSet();
      final merged = [
        ...current.items,
        ...page.items.where((m) => !existingIds.contains(m.membershipId)),
      ];
      state = AsyncValue.data(
        current.copyWith(
          items: merged,
          nextCursor: page.nextCursor,
          clearNextCursor: page.nextCursor == null,
          hasMore: page.hasMore,
          isLoadingMore: false,
        ),
      );
    } catch (e) {
      if (!mounted || epoch != _fetchEpoch) return;
      state = AsyncValue.data(
        current.copyWith(
          isLoadingMore: false,
          loadMoreError: communityFriendlyError(
            e,
            fallback: 'Could not load more members.',
          ),
        ),
      );
    }
  }

  Future<({bool ok, String? error})> decideMembership({
    required String targetUserId,
    required String action, // APPROVE, REJECT, BAN, UNBAN, SET_ROLE
    CommunityMemberRole? role,
    String? reason,
  }) async {
    try {
      final res = await _dataSource.decideMembership(
        communityIdOrSlug: _key.communityIdOrSlug,
        targetUserId: targetUserId,
        action: action,
        role: role,
        reason: reason,
      );
      _ref
          .read(communitiesDirectoryProvider.notifier)
          .syncMembersCount(res.communityId, res.membersCount);
      try {
        _ref
            .read(hubSearchDirectoryProvider.notifier)
            .syncMembersCount(res.communityId, res.membersCount);
      } catch (_) {}

      final current = state.valueOrNull;
      if (current != null && mounted) {
        final idx = current.items.indexWhere((m) => m.userId == targetUserId);
        if (idx != -1) {
          final updated = List<CommunityMemberItem>.from(current.items);
          final targetStatus = _key.status;
          if (targetStatus != null && res.membership.status != targetStatus) {
            updated.removeAt(idx);
          } else {
            updated[idx] = updated[idx].copyWith(
              role: res.membership.role,
              status: res.membership.status,
              moderationReason: res.membership.moderationReason,
              joinedAt: res.membership.joinedAt,
            );
          }
          state = AsyncValue.data(current.copyWith(items: updated));
        }
      }
      return (ok: true, error: null);
    } catch (e) {
      return (
        ok: false,
        error: communityFriendlyError(
          e,
          fallback: 'Could not update membership.',
        ),
      );
    }
  }
}

final communityMembersProvider =
    StateNotifierProvider.family<
      CommunityMembersNotifier,
      AsyncValue<PaginatedCommunityState<CommunityMemberItem>>,
      CommunityMembersQueryKey
    >((ref, key) {
      final ds = ref.watch(communityRemoteDataSourceProvider);
      return CommunityMembersNotifier(ds, ref, key);
    });

// ==============================================================================
// 7. Realtime Socket Coordinator (Single Owner, Room Sync & Reconcile)
// ==============================================================================

final communityRealtimeCoordinatorProvider = Provider<CommunityRealtimeService>((
  ref,
) {
  final service = ref.watch(communityRealtimeServiceProvider);

  final activeCommunity = ref.watch(activeCommunityProvider);
  final city = ref.watch(currentHubCityProvider);
  final detailPostId = ref.watch(activeDetailPostIdProvider);
  final userId = ref.watch(currentCommunityUserIdProvider);

  // Connect only when an authenticated user is present (avoids unauthenticated
  // sockets in tests or signed-out state).
  if (userId != null && userId.isNotEmpty) {
    service.connect();
    service.setActiveRoom(
      CommunityRoomTarget(
        communityId: activeCommunity?.id,
        normalizedCity: (activeCommunity?.city ?? city).trim().toLowerCase(),
        postId: detailPostId,
      ),
    );
  } else {
    service.resetSession();
  }

  final eventSub = service.onEvent.listen((event) {
    try {
      ref.read(communityFeedProvider.notifier).applyRealtimeEvent(event);
    } catch (_) {}
    try {
      ref
          .read(communityEventsProvider.notifier)
          .applyRealtimeEvent(event, currentUserId: userId);
    } catch (_) {}
    final activePostId = ref.read(activeDetailPostIdProvider);
    if (activePostId != null && activePostId.isNotEmpty) {
      try {
        ref
            .read(postDetailProvider(activePostId).notifier)
            .applyRealtimeEvent(event);
      } catch (_) {}
    }
  });

  final reconnectSub = service.onReconnected.listen((_) {
    try {
      ref.read(communityFeedProvider.notifier).fetchFeed(force: true);
    } catch (_) {}
    try {
      ref.read(communityEventsProvider.notifier).fetchEvents();
    } catch (_) {}
    final activePostId = ref.read(activeDetailPostIdProvider);
    if (activePostId != null && activePostId.isNotEmpty) {
      try {
        ref
            .read(postDetailProvider(activePostId).notifier)
            .loadPostAndComments();
      } catch (_) {}
    }
  });

  ref.onDispose(() {
    eventSub.cancel();
    reconnectSub.cancel();
  });

  return service;
});

/// Central helper invoked on sign-out / account switch so stale community data
/// (memberships, private feed/events, followed hubs, sockets) never leaks between accounts.
void invalidateCommunitySessionProviders(ProviderContainer container) {
  try {
    container.read(communityRealtimeServiceProvider).resetSession();
  } catch (_) {}
  container.invalidate(currentCommunityUserIdProvider);
  container.invalidate(currentHubCityProvider);
  container.invalidate(selectedCommunityProvider);
  container.invalidate(activeDetailPostIdProvider);
  container.invalidate(communitiesFilterProvider);
  container.invalidate(communityFeedFilterProvider);
  container.invalidate(followedHubsRefreshErrorProvider);
  container.invalidate(communitiesDirectoryProvider);
  container.invalidate(hubSearchDirectoryProvider);
  container.invalidate(communityFeedProvider);
  container.invalidate(communityEventsProvider);
  container.invalidate(followedHubsProvider);
  container.invalidate(postDetailProvider);
  container.invalidate(communityMembersProvider);
}
