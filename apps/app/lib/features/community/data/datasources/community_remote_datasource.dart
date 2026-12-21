import 'package:dio/dio.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/community_entities.dart';

class CommunityRemoteDataSource {
  final Dio _dio;

  CommunityRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  // ==============================================================================
  // Managed Communities & Memberships
  // ==============================================================================

  Future<CommunityPage<ManagedCommunity>> listCommunities({
    String? city,
    String? category,
    CommunityType? communityType,
    String? search,
    bool? joinedOnly,
    String? cursor,
    int limit = 20,
    bool includeTotal = false,
  }) async {
    final query = <String, dynamic>{
      'limit': limit.clamp(1, 50),
      if (city != null && city.trim().isNotEmpty) 'city': city.trim(),
      if (category != null && category.trim().isNotEmpty)
        'category': category.trim(),
      if (communityType != null) 'communityType': communityType.toApiString(),
      if (search != null && search.trim().isNotEmpty) 'search': search.trim(),
      if (joinedOnly != null) 'joinedOnly': joinedOnly,
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
      if (includeTotal) 'includeTotal': true,
    };

    final response = await _dio.get(
      '/api/v1/communities',
      queryParameters: query,
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      final rawItems = data['items'] as List<dynamic>? ?? const [];
      return CommunityPage(
        items: rawItems
            .map((e) => ManagedCommunity.fromJson(e as Map<String, dynamic>))
            .toList(),
        nextCursor: data['nextCursor'] as String?,
        hasMore: data['hasMore'] as bool? ?? false,
        total: data['total'] as int?,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load communities',
    );
  }

  Future<ManagedCommunity> getCommunityByIdOrSlug(String idOrSlug) async {
    final response = await _dio.get('/api/v1/communities/$idOrSlug');
    if (response.statusCode == 200 && response.data != null) {
      return ManagedCommunity.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Community not found',
    );
  }

  Future<
    ({
      String communityId,
      CommunityMembershipRecord membership,
      int membersCount,
    })
  >
  joinCommunity(String idOrSlug, {String? note}) async {
    final payload = <String, dynamic>{
      if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
    };
    final response = await _dio.post(
      '/api/v1/communities/$idOrSlug/join',
      data: payload,
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      return (
        communityId: data['communityId'] as String? ?? '',
        membership: CommunityMembershipRecord.fromJson(
          data['membership'] as Map<String, dynamic>? ?? const {},
        ),
        membersCount: data['membersCount'] as int? ?? 0,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to join community',
    );
  }

  Future<
    ({
      String communityId,
      CommunityMembershipRecord membership,
      int membersCount,
    })
  >
  leaveCommunity(String idOrSlug) async {
    final response = await _dio.post('/api/v1/communities/$idOrSlug/leave');
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      return (
        communityId: data['communityId'] as String? ?? '',
        membership: CommunityMembershipRecord.fromJson(
          data['membership'] as Map<String, dynamic>? ?? const {},
        ),
        membersCount: data['membersCount'] as int? ?? 0,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to leave community',
    );
  }

  Future<
    ({
      String communityId,
      CommunityMemberStatus status,
      CommunityMembershipRecord? membership,
    })
  >
  getViewerMembership(String idOrSlug) async {
    final response = await _dio.get('/api/v1/communities/$idOrSlug/membership');
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      final membershipJson = data['membership'] as Map<String, dynamic>?;
      return (
        communityId: data['communityId'] as String? ?? '',
        status: CommunityMemberStatus.fromString(data['status'] as String?),
        membership: membershipJson != null
            ? CommunityMembershipRecord.fromJson(membershipJson)
            : null,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to check membership status',
    );
  }

  Future<CommunityPage<CommunityMemberItem>> listCommunityMembers(
    String idOrSlug, {
    CommunityMemberRole? role,
    CommunityMemberStatus? status,
    String? cursor,
    int limit = 20,
    bool includeTotal = false,
  }) async {
    final query = <String, dynamic>{
      'limit': limit.clamp(1, 50),
      if (role != null) 'role': role.toApiString(),
      if (status != null && status != CommunityMemberStatus.none)
        'status': status.toApiString(),
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
      if (includeTotal) 'includeTotal': true,
    };

    final response = await _dio.get(
      '/api/v1/communities/$idOrSlug/members',
      queryParameters: query,
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      final rawItems = data['items'] as List<dynamic>? ?? const [];
      return CommunityPage(
        items: rawItems
            .map((e) => CommunityMemberItem.fromJson(e as Map<String, dynamic>))
            .toList(),
        nextCursor: data['nextCursor'] as String?,
        hasMore: data['hasMore'] as bool? ?? false,
        total: data['total'] as int?,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load community members',
    );
  }

  Future<
    ({
      String communityId,
      CommunityMembershipRecord membership,
      int membersCount,
    })
  >
  decideMembership({
    required String communityIdOrSlug,
    required String targetUserId,
    required String action, // APPROVE, REJECT, BAN, UNBAN, SET_ROLE
    CommunityMemberRole? role,
    String? reason,
  }) async {
    final payload = <String, dynamic>{
      'action': action,
      if (role != null) 'role': role.toApiString(),
      if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
    };
    final response = await _dio.post(
      '/api/v1/communities/$communityIdOrSlug/memberships/$targetUserId/decision',
      data: payload,
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      return (
        communityId: data['communityId'] as String? ?? '',
        membership: CommunityMembershipRecord.fromJson(
          data['membership'] as Map<String, dynamic>? ?? const {},
        ),
        membersCount: data['membersCount'] as int? ?? 0,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update membership decision',
    );
  }

  // ==============================================================================
  // Posts & Feeds
  // ==============================================================================

  Future<CommunityPage<CommunityPostItem>> listPostsPage({
    String? communityId,
    String? city,
    String? type,
    String? cursor,
    int limit = 20,
    bool includeTotal = false,
  }) async {
    final query = <String, dynamic>{
      'limit': limit.clamp(1, 50),
      if (communityId == null && city != null && city.isNotEmpty) 'city': city,
      if (type != null && type.isNotEmpty) 'type': type,
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
      if (includeTotal) 'includeTotal': true,
    };

    final path = (communityId != null && communityId.isNotEmpty)
        ? '/api/v1/communities/$communityId/posts'
        : '/api/v1/community/posts';

    final response = await _dio.get(path, queryParameters: query);
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      if (data is Map<String, dynamic>) {
        final rawItems = data['items'] as List<dynamic>? ?? const [];
        return CommunityPage(
          items: rawItems
              .map((e) => CommunityPostItem.fromJson(e as Map<String, dynamic>))
              .toList(),
          nextCursor: data['nextCursor'] as String?,
          hasMore: data['hasMore'] as bool? ?? false,
          total: data['total'] as int?,
        );
      }
      if (data is List) {
        return CommunityPage(
          items: data
              .map((e) => CommunityPostItem.fromJson(e as Map<String, dynamic>))
              .toList(),
        );
      }
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load community posts',
    );
  }

  Future<List<CommunityPostItem>> listPosts({
    String? communityId,
    String? city,
    String? type,
    String? cursor,
    int limit = 20,
  }) async {
    final page = await listPostsPage(
      communityId: communityId,
      city: city,
      type: type,
      cursor: cursor,
      limit: limit,
    );
    return page.items;
  }

  Future<CommunityPostItem> getPostById(String id) async {
    final response = await _dio.get('/api/v1/community/posts/$id');
    if (response.statusCode == 200 && response.data != null) {
      return CommunityPostItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Post not found',
    );
  }

  Future<CommunityPostItem> createPost({
    required String title,
    required String body,
    String? type,
    String? communityId,
    String? city,
    List<String>? tags,
    String? linkedAssignmentId,
    String? linkedEventId,
  }) async {
    final payload = <String, dynamic>{
      'title': title.trim(),
      'body': body.trim(),
      if (type != null) 'type': type,
      if (communityId != null && communityId.isNotEmpty)
        'communityId': communityId,
      if (city != null && city.isNotEmpty) 'city': city,
      if (tags != null && tags.isNotEmpty) 'tags': tags,
      if (linkedAssignmentId != null && linkedAssignmentId.isNotEmpty)
        'linkedAssignmentId': linkedAssignmentId,
      if (linkedEventId != null && linkedEventId.isNotEmpty)
        'linkedEventId': linkedEventId,
    };

    final path = (communityId != null && communityId.isNotEmpty)
        ? '/api/v1/communities/$communityId/posts'
        : '/api/v1/community/posts';

    final response = await _dio.post(path, data: payload);
    if ((response.statusCode == 200 || response.statusCode == 201) &&
        response.data != null) {
      return CommunityPostItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create community post',
    );
  }

  Future<CommunityPostItem> updatePost(
    String id, {
    String? title,
    String? body,
    List<String>? tags,
  }) async {
    final payload = <String, dynamic>{
      if (title != null) 'title': title.trim(),
      if (body != null) 'body': body.trim(),
      if (tags != null) 'tags': tags,
    };

    final response = await _dio.patch(
      '/api/v1/community/posts/$id',
      data: payload,
    );
    if (response.statusCode == 200 && response.data != null) {
      return CommunityPostItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update post',
    );
  }

  Future<void> deletePost(String id) async {
    final response = await _dio.delete('/api/v1/community/posts/$id');
    if (response.statusCode != 200 && response.statusCode != 204) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to delete post',
      );
    }
  }

  Future<({bool applauded, int applaudsCount})> applaudPost(String id) async {
    final response = await _dio.post('/api/v1/community/posts/$id/applaud');
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      return (
        applauded: data['applauded'] as bool? ?? true,
        applaudsCount: data['applaudsCount'] as int? ?? 0,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to applaud post',
    );
  }

  // ==============================================================================
  // Comments, Replies & Reactions
  // ==============================================================================

  Future<CommunityPage<CommunityCommentItem>> listCommentsPage(
    String postId, {
    String? parentCommentId,
    String? cursor,
    int limit = 50,
    bool includeTotal = false,
  }) async {
    final query = <String, dynamic>{
      'limit': limit.clamp(1, 100),
      if (parentCommentId != null && parentCommentId.isNotEmpty)
        'parentCommentId': parentCommentId,
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
      if (includeTotal) 'includeTotal': true,
    };

    final response = await _dio.get(
      '/api/v1/community/posts/$postId/comments',
      queryParameters: query,
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      if (data is Map<String, dynamic>) {
        final rawItems = data['items'] as List<dynamic>? ?? const [];
        return CommunityPage(
          items: rawItems
              .map(
                (e) => CommunityCommentItem.fromJson(e as Map<String, dynamic>),
              )
              .toList(),
          nextCursor: data['nextCursor'] as String?,
          hasMore: data['hasMore'] as bool? ?? false,
          total: data['total'] as int?,
        );
      }
      if (data is List) {
        return CommunityPage(
          items: data
              .map(
                (e) => CommunityCommentItem.fromJson(e as Map<String, dynamic>),
              )
              .toList(),
        );
      }
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load comments',
    );
  }

  Future<List<CommunityCommentItem>> listComments(
    String postId, {
    String? parentCommentId,
    String? cursor,
    int limit = 50,
  }) async {
    final page = await listCommentsPage(
      postId,
      parentCommentId: parentCommentId,
      cursor: cursor,
      limit: limit,
    );
    return page.items;
  }

  Future<CommunityCommentItem> createComment(
    String postId,
    String content, {
    String? parentCommentId,
  }) async {
    final payload = <String, dynamic>{
      'content': content.trim(),
      if (parentCommentId != null && parentCommentId.isNotEmpty)
        'parentCommentId': parentCommentId,
    };
    final response = await _dio.post(
      '/api/v1/community/posts/$postId/comments',
      data: payload,
    );
    if ((response.statusCode == 200 || response.statusCode == 201) &&
        response.data != null) {
      return CommunityCommentItem.fromJson(
        response.data as Map<String, dynamic>,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create comment',
    );
  }

  Future<CommunityCommentItem> updateComment(
    String commentId,
    String content,
  ) async {
    final response = await _dio.patch(
      '/api/v1/community/comments/$commentId',
      data: {'content': content.trim()},
    );
    if (response.statusCode == 200 && response.data != null) {
      return CommunityCommentItem.fromJson(
        response.data as Map<String, dynamic>,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update comment',
    );
  }

  Future<void> deleteComment(String commentId) async {
    final response = await _dio.delete('/api/v1/community/comments/$commentId');
    if (response.statusCode != 200 && response.statusCode != 204) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to delete comment',
      );
    }
  }

  Future<({String commentId, bool applauded, int applaudsCount})>
  applaudComment(String commentId) async {
    final response = await _dio.post(
      '/api/v1/community/comments/$commentId/applaud',
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      return (
        commentId: data['commentId'] as String? ?? commentId,
        applauded: data['applauded'] as bool? ?? true,
        applaudsCount: data['applaudsCount'] as int? ?? 0,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to applaud comment',
    );
  }

  // ==============================================================================
  // Events & RSVPs
  // ==============================================================================

  Future<CommunityPage<CommunityEventItem>> listEventsPage({
    String? communityId,
    String? city,
    String? cursor,
    int limit = 20,
    bool includeTotal = false,
  }) async {
    final query = <String, dynamic>{
      'limit': limit.clamp(1, 50),
      if (communityId == null && city != null && city.isNotEmpty) 'city': city,
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
      if (includeTotal) 'includeTotal': true,
    };

    final path = (communityId != null && communityId.isNotEmpty)
        ? '/api/v1/communities/$communityId/events'
        : '/api/v1/community/events';

    final response = await _dio.get(path, queryParameters: query);
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      if (data is Map<String, dynamic>) {
        final rawItems = data['items'] as List<dynamic>? ?? const [];
        return CommunityPage(
          items: rawItems
              .map(
                (e) => CommunityEventItem.fromJson(e as Map<String, dynamic>),
              )
              .toList(),
          nextCursor: data['nextCursor'] as String?,
          hasMore: data['hasMore'] as bool? ?? false,
          total: data['total'] as int?,
        );
      }
      if (data is List) {
        return CommunityPage(
          items: data
              .map(
                (e) => CommunityEventItem.fromJson(e as Map<String, dynamic>),
              )
              .toList(),
        );
      }
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load community events',
    );
  }

  Future<List<CommunityEventItem>> listEvents({
    String? communityId,
    String? city,
    String? cursor,
    int limit = 20,
  }) async {
    final page = await listEventsPage(
      communityId: communityId,
      city: city,
      cursor: cursor,
      limit: limit,
    );
    return page.items;
  }

  Future<CommunityEventItem> getEventById(String id) async {
    final response = await _dio.get('/api/v1/community/events/$id');
    if (response.statusCode == 200 && response.data != null) {
      return CommunityEventItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Event not found',
    );
  }

  Future<CommunityEventItem> createEvent({
    String? communityId,
    required String title,
    required String description,
    String? city,
    required String venue,
    String? timezone,
    required String eventDate,
    String? endDate,
    int? capacity,
    bool isOfficial = false,
  }) async {
    final payload = <String, dynamic>{
      if (communityId != null && communityId.isNotEmpty)
        'communityId': communityId,
      'title': title.trim(),
      'description': description.trim(),
      if (city != null && city.isNotEmpty) 'city': city,
      'venue': venue.trim(),
      if (timezone != null && timezone.isNotEmpty) 'timezone': timezone,
      'eventDate': eventDate,
      if (endDate != null) 'endDate': endDate,
      if (capacity != null) 'capacity': capacity,
      'isOfficial': isOfficial,
    };

    final path = (communityId != null && communityId.isNotEmpty)
        ? '/api/v1/communities/$communityId/events'
        : '/api/v1/community/events';

    final response = await _dio.post(path, data: payload);
    if ((response.statusCode == 200 || response.statusCode == 201) &&
        response.data != null) {
      return CommunityEventItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create event',
    );
  }

  Future<CommunityEventItem> updateEvent(
    String id, {
    String? title,
    String? description,
    String? venue,
    String? timezone,
    String? eventDate,
    String? endDate,
    int? capacity,
  }) async {
    final payload = <String, dynamic>{
      if (title != null) 'title': title.trim(),
      if (description != null) 'description': description.trim(),
      if (venue != null) 'venue': venue.trim(),
      if (timezone != null) 'timezone': timezone,
      if (eventDate != null) 'eventDate': eventDate,
      if (endDate != null) 'endDate': endDate,
      if (capacity != null) 'capacity': capacity,
    };

    final response = await _dio.patch(
      '/api/v1/community/events/$id',
      data: payload,
    );
    if (response.statusCode == 200 && response.data != null) {
      return CommunityEventItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update event',
    );
  }

  Future<CommunityEventItem> cancelEvent(
    String id, {
    required String reason,
  }) async {
    final response = await _dio.post(
      '/api/v1/community/events/$id/cancel',
      data: {'reason': reason.trim()},
    );
    if (response.statusCode == 200 && response.data != null) {
      return CommunityEventItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to cancel event',
    );
  }

  Future<({String status, int rsvpCount})> rsvpEvent(
    String eventId, {
    String status = 'CONFIRMED',
  }) async {
    final response = await _dio.post(
      '/api/v1/community/events/$eventId/rsvp',
      data: {'status': status},
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      return (
        status: data['status'] as String? ?? status,
        rsvpCount: data['rsvpCount'] as int? ?? 0,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update RSVP',
    );
  }

  // ==============================================================================
  // City Topic Subscriptions (Legacy Hub Following)
  // ==============================================================================

  Future<List<String>> getUserFollowedHubs() async {
    final response = await _dio.get('/api/v1/community/hubs/following');
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      final cities = data['cities'] as List<dynamic>? ?? [];
      return cities.map((e) => e.toString()).toList();
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load followed city hubs',
    );
  }

  Future<bool> followHub(String city) async {
    final response = await _dio.post(
      '/api/v1/community/hubs/follow',
      data: {'city': city.trim()},
    );
    return response.statusCode == 200;
  }

  Future<bool> unfollowHub(String city) async {
    final response = await _dio.post(
      '/api/v1/community/hubs/unfollow',
      data: {'city': city.trim()},
    );
    return response.statusCode == 200;
  }

  // ==============================================================================
  // Safety Reporting & Moderation (Admin / Community Moderator)
  // ==============================================================================

  Future<void> submitReport({
    required String targetType,
    required String targetId,
    required String category,
    required String details,
  }) async {
    final response = await _dio.post(
      '/api/v1/reports',
      data: {
        'targetType': targetType,
        'targetId': targetId,
        'category': category,
        'details': details.trim(),
      },
    );
    if (response.statusCode != 200 && response.statusCode != 201) {
      throw DioException(
        requestOptions: response.requestOptions,
        response: response,
        error: 'Failed to submit report',
      );
    }
  }

  Future<CommunityPostItem> pinPost({
    required String communityId,
    required String postId,
    required bool isPinned,
    required String reason,
  }) async {
    final response = await _dio.patch(
      '/api/v1/admin/communities/$communityId/posts/$postId/pin',
      data: {'isPinned': isPinned, 'reason': reason.trim()},
    );
    if (response.statusCode == 200 && response.data != null) {
      return CommunityPostItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update post pin state',
    );
  }

  Future<void> moderatePost(
    String id, {
    required String action,
    required String reason,
  }) async {
    await _dio.patch(
      '/api/v1/admin/community/posts/$id/moderate',
      data: {'action': action, 'reason': reason.trim()},
    );
  }
}
