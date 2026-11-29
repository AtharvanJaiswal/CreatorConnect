import 'package:dio/dio.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/community_entities.dart';

class CommunityRemoteDataSource {
  final Dio _dio;

  CommunityRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  // ==============================================================================
  // Posts
  // ==============================================================================

  Future<List<CommunityPostItem>> listPosts({
    String? city,
    String? type,
    String? cursor,
    int limit = 20,
  }) async {
    final query = <String, dynamic>{
      'limit': limit,
      if (city != null && city.isNotEmpty) 'city': city,
      if (type != null && type.isNotEmpty) 'type': type,
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
    };

    final response = await _dio.get('/api/v1/community/posts', queryParameters: query);
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      final list = (data is Map && data['items'] is List)
          ? data['items'] as List<dynamic>
          : (data is List ? data : <dynamic>[]);
      return list.map((e) => CommunityPostItem.fromJson(e as Map<String, dynamic>)).toList();
    }
    return [];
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
    String? city,
    List<String>? tags,
    String? linkedAssignmentId,
    String? linkedEventId,
  }) async {
    final payload = <String, dynamic>{
      'title': title,
      'body': body,
      if (type != null) 'type': type,
      if (city != null) 'city': city,
      if (tags != null && tags.isNotEmpty) 'tags': tags,
      if (linkedAssignmentId != null) 'linkedAssignmentId': linkedAssignmentId,
      if (linkedEventId != null) 'linkedEventId': linkedEventId,
    };

    final response = await _dio.post('/api/v1/community/posts', data: payload);
    if ((response.statusCode == 200 || response.statusCode == 201) && response.data != null) {
      return CommunityPostItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create community post',
    );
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

  Future<void> deletePost(String id) async {
    await moderatePost(id, action: 'DELETE', reason: 'Author deleted post');
  }

  // ==============================================================================
  // Comments
  // ==============================================================================

  Future<List<CommunityCommentItem>> listComments(
    String postId, {
    String? cursor,
    int limit = 50,
  }) async {
    final query = <String, dynamic>{
      'limit': limit,
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
    };

    final response = await _dio.get('/api/v1/community/posts/$postId/comments', queryParameters: query);
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      final list = (data is Map && data['items'] is List)
          ? data['items'] as List<dynamic>
          : (data is List ? data : <dynamic>[]);
      return list.map((e) => CommunityCommentItem.fromJson(e as Map<String, dynamic>)).toList();
    }
    return [];
  }

  Future<CommunityCommentItem> createComment(String postId, String content) async {
    final response = await _dio.post(
      '/api/v1/community/posts/$postId/comments',
      data: {'content': content},
    );
    if ((response.statusCode == 200 || response.statusCode == 201) && response.data != null) {
      return CommunityCommentItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create comment',
    );
  }

  // ==============================================================================
  // Events
  // ==============================================================================

  Future<List<CommunityEventItem>> listEvents({
    String? city,
    String? cursor,
    int limit = 20,
  }) async {
    final query = <String, dynamic>{
      'limit': limit,
      if (city != null && city.isNotEmpty) 'city': city,
      if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
    };

    final response = await _dio.get('/api/v1/community/events', queryParameters: query);
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      final list = (data is Map && data['items'] is List)
          ? data['items'] as List<dynamic>
          : (data is List ? data : <dynamic>[]);
      return list.map((e) => CommunityEventItem.fromJson(e as Map<String, dynamic>)).toList();
    }
    return [];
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
    required String title,
    required String description,
    required String city,
    required String venue,
    required String eventDate,
    String? endDate,
    int? capacity,
    bool isOfficial = false,
  }) async {
    final payload = <String, dynamic>{
      'title': title,
      'description': description,
      'city': city,
      'venue': venue,
      'eventDate': eventDate,
      if (endDate != null) 'endDate': endDate,
      if (capacity != null) 'capacity': capacity,
      'isOfficial': isOfficial,
    };

    final response = await _dio.post('/api/v1/community/events', data: payload);
    if ((response.statusCode == 200 || response.statusCode == 201) && response.data != null) {
      return CommunityEventItem.fromJson(response.data as Map<String, dynamic>);
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to create event',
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
  // Hubs Following
  // ==============================================================================

  Future<List<String>> getUserFollowedHubs() async {
    final response = await _dio.get('/api/v1/community/hubs/following');
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      final cities = data['cities'] as List<dynamic>? ?? [];
      return cities.map((e) => e.toString()).toList();
    }
    return [];
  }

  Future<bool> followHub(String city) async {
    final response = await _dio.post(
      '/api/v1/community/hubs/follow',
      data: {'city': city},
    );
    return response.statusCode == 200;
  }

  Future<bool> unfollowHub(String city) async {
    final response = await _dio.post(
      '/api/v1/community/hubs/unfollow',
      data: {'city': city},
    );
    return response.statusCode == 200;
  }

  // ==============================================================================
  // Moderation (Admin Only)
  // ==============================================================================

  Future<void> moderatePost(
    String id, {
    required String action,
    required String reason,
  }) async {
    await _dio.patch(
      '/api/v1/admin/community/posts/$id/moderate',
      data: {
        'action': action,
        'reason': reason,
      },
    );
  }
}
