import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../data/datasources/community_remote_datasource.dart';
import '../../domain/entities/community_entities.dart';

final communityRemoteDataSourceProvider = Provider<CommunityRemoteDataSource>((ref) {
  return CommunityRemoteDataSource();
});

/// Current active City Hub
final currentHubCityProvider = StateProvider<String>((ref) {
  return 'Noida';
});

/// Current active feed filter (null = All Feed)
final communityFeedFilterProvider = StateProvider<CommunityPostType?>((ref) {
  return null;
});

// ==============================================================================
// 1. Community Feed Notifier
// ==============================================================================

class CommunityFeedNotifier extends StateNotifier<AsyncValue<List<CommunityPostItem>>> {
  final CommunityRemoteDataSource _dataSource;
  final String _city;
  final CommunityPostType? _type;

  CommunityFeedNotifier(this._dataSource, this._city, this._type)
      : super(const AsyncValue.loading()) {
    fetchFeed();
  }

  Future<void> fetchFeed() async {
    try {
      state = const AsyncValue.loading();
      final posts = await _dataSource.listPosts(
        city: _city,
        type: _type?.toApiString(),
        limit: 30,
      );
      state = AsyncValue.data(posts);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> toggleApplaud(String postId) async {
    final currentList = state.value;
    if (currentList == null) return;

    final index = currentList.indexWhere((p) => p.id == postId);
    if (index == -1) return;

    final post = currentList[index];
    final wasApplauded = post.hasApplauded;
    final optimisticCount = wasApplauded ? post.applaudsCount - 1 : post.applaudsCount + 1;

    // Optimistic update
    final updatedList = List<CommunityPostItem>.from(currentList);
    updatedList[index] = post.copyWith(
      hasApplauded: !wasApplauded,
      applaudsCount: optimisticCount,
    );
    state = AsyncValue.data(updatedList);

    try {
      final res = await _dataSource.applaudPost(postId);
      // Reconcile with server response
      final reconciledList = List<CommunityPostItem>.from(state.value ?? updatedList);
      final rIndex = reconciledList.indexWhere((p) => p.id == postId);
      if (rIndex != -1) {
        reconciledList[rIndex] = reconciledList[rIndex].copyWith(
          hasApplauded: res.applauded,
          applaudsCount: res.applaudsCount,
        );
        state = AsyncValue.data(reconciledList);
      }
    } catch (e) {
      // Rollback on failure
      final rollbackList = List<CommunityPostItem>.from(state.value ?? updatedList);
      final rbIndex = rollbackList.indexWhere((p) => p.id == postId);
      if (rbIndex != -1) {
        rollbackList[rbIndex] = post;
        state = AsyncValue.data(rollbackList);
      }
    }
  }

  void addPost(CommunityPostItem newPost) {
    final current = state.value ?? [];
    state = AsyncValue.data([newPost, ...current]);
  }

  void removePost(String postId) {
    final current = state.value ?? [];
    state = AsyncValue.data(current.where((p) => p.id != postId).toList());
  }
}

final communityFeedProvider = StateNotifierProvider<CommunityFeedNotifier, AsyncValue<List<CommunityPostItem>>>((ref) {
  final ds = ref.watch(communityRemoteDataSourceProvider);
  final city = ref.watch(currentHubCityProvider);
  final filter = ref.watch(communityFeedFilterProvider);
  return CommunityFeedNotifier(ds, city, filter);
});

// ==============================================================================
// 2. Followed Hubs Notifier (5-Hub Quota)
// ==============================================================================

class FollowedHubsNotifier extends StateNotifier<AsyncValue<List<String>>> {
  final CommunityRemoteDataSource _dataSource;

  FollowedHubsNotifier(this._dataSource) : super(const AsyncValue.loading()) {
    loadHubs();
  }

  Future<void> loadHubs() async {
    try {
      state = const AsyncValue.loading();
      final hubs = await _dataSource.getUserFollowedHubs();
      state = AsyncValue.data(hubs);
    } catch (_) {
      // Default to initial hubs if network fails
      state = const AsyncValue.data(['Noida', 'Mumbai', 'Delhi']);
    }
  }

  Future<bool> follow(String city) async {
    final current = state.value ?? [];
    if (current.length >= 5) {
      return false; // Quota reached
    }
    if (current.map((c) => c.toLowerCase()).contains(city.toLowerCase())) {
      return true; // Already following
    }

    try {
      final success = await _dataSource.followHub(city);
      if (success) {
        state = AsyncValue.data([...current, city]);
        return true;
      }
    } catch (_) {}
    return false;
  }

  Future<bool> unfollow(String city) async {
    final current = state.value ?? [];
    try {
      final success = await _dataSource.unfollowHub(city);
      if (success) {
        state = AsyncValue.data(current.where((c) => c.toLowerCase() != city.toLowerCase()).toList());
        return true;
      }
    } catch (_) {}
    return false;
  }
}

final followedHubsProvider = StateNotifierProvider<FollowedHubsNotifier, AsyncValue<List<String>>>((ref) {
  final ds = ref.watch(communityRemoteDataSourceProvider);
  return FollowedHubsNotifier(ds);
});

// ==============================================================================
// 3. Community Events Notifier
// ==============================================================================

class CommunityEventsNotifier extends StateNotifier<AsyncValue<List<CommunityEventItem>>> {
  final CommunityRemoteDataSource _dataSource;
  final String _city;

  CommunityEventsNotifier(this._dataSource, this._city) : super(const AsyncValue.loading()) {
    fetchEvents();
  }

  Future<void> fetchEvents() async {
    try {
      state = const AsyncValue.loading();
      final events = await _dataSource.listEvents(city: _city, limit: 30);
      state = AsyncValue.data(events);
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<bool> toggleRsvp(String eventId) async {
    final current = state.value ?? [];
    final index = current.indexWhere((e) => e.id == eventId);
    if (index == -1) return false;

    final event = current[index];
    final targetStatus = event.isRsvpd ? 'CANCELLED' : 'CONFIRMED';

    try {
      final res = await _dataSource.rsvpEvent(eventId, status: targetStatus);
      final updatedList = List<CommunityEventItem>.from(current);
      updatedList[index] = event.copyWith(
        isRsvpd: res.status == 'CONFIRMED',
        rsvpCount: res.rsvpCount,
      );
      state = AsyncValue.data(updatedList);
      return true;
    } catch (_) {
      return false;
    }
  }
}

final communityEventsProvider = StateNotifierProvider<CommunityEventsNotifier, AsyncValue<List<CommunityEventItem>>>((ref) {
  final ds = ref.watch(communityRemoteDataSourceProvider);
  final city = ref.watch(currentHubCityProvider);
  return CommunityEventsNotifier(ds, city);
});

// ==============================================================================
// 4. Post Detail State & Notifier
// ==============================================================================

class PostDetailState {
  final CommunityPostItem post;
  final List<CommunityCommentItem> comments;
  final bool isLoadingComments;

  PostDetailState({
    required this.post,
    this.comments = const [],
    this.isLoadingComments = false,
  });

  PostDetailState copyWith({
    CommunityPostItem? post,
    List<CommunityCommentItem>? comments,
    bool? isLoadingComments,
  }) {
    return PostDetailState(
      post: post ?? this.post,
      comments: comments ?? this.comments,
      isLoadingComments: isLoadingComments ?? this.isLoadingComments,
    );
  }
}

class PostDetailNotifier extends StateNotifier<AsyncValue<PostDetailState>> {
  final CommunityRemoteDataSource _dataSource;
  final String _postId;

  PostDetailNotifier(this._dataSource, this._postId) : super(const AsyncValue.loading()) {
    loadPostAndComments();
  }

  Future<void> loadPostAndComments() async {
    try {
      state = const AsyncValue.loading();
      final post = await _dataSource.getPostById(_postId);
      final comments = await _dataSource.listComments(_postId);
      state = AsyncValue.data(PostDetailState(post: post, comments: comments));
    } catch (e, st) {
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> toggleApplaud() async {
    final current = state.value;
    if (current == null) return;

    final post = current.post;
    final wasApplauded = post.hasApplauded;
    final optimisticCount = wasApplauded ? post.applaudsCount - 1 : post.applaudsCount + 1;

    state = AsyncValue.data(
      current.copyWith(
        post: post.copyWith(hasApplauded: !wasApplauded, applaudsCount: optimisticCount),
      ),
    );

    try {
      final res = await _dataSource.applaudPost(_postId);
      state = AsyncValue.data(
        current.copyWith(
          post: post.copyWith(hasApplauded: res.applauded, applaudsCount: res.applaudsCount),
        ),
      );
    } catch (_) {
      // Rollback
      state = AsyncValue.data(current);
    }
  }

  Future<bool> addComment(String content) async {
    final current = state.value;
    if (current == null || content.trim().isEmpty) return false;

    try {
      final newComment = await _dataSource.createComment(_postId, content.trim());
      state = AsyncValue.data(
        current.copyWith(
          comments: [...current.comments, newComment],
          post: current.post.copyWith(commentsCount: current.post.commentsCount + 1),
        ),
      );
      return true;
    } catch (_) {
      return false;
    }
  }
}

final postDetailProvider = StateNotifierProvider.family<PostDetailNotifier, AsyncValue<PostDetailState>, String>((ref, id) {
  final ds = ref.watch(communityRemoteDataSourceProvider);
  return PostDetailNotifier(ds, id);
});
