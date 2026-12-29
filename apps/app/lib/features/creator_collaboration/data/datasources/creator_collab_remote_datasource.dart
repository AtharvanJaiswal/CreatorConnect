import 'package:dio/dio.dart';
import '../../../../core/errors/app_exception.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/creator_collab_entities.dart';

class CollabApiException implements Exception {
  final int? statusCode;
  final String? code;
  final String message;

  const CollabApiException({
    this.statusCode,
    this.code,
    required this.message,
  });

  String get normalizedCode => (code ?? '').trim().toUpperCase();

  bool get isVersionConflict =>
      normalizedCode == 'COLLAB_VERSION_CONFLICT' ||
      (statusCode == 409 && normalizedCode.isEmpty);

  bool get isCapacityFilled => normalizedCode == 'COLLAB_CAPACITY_FILLED';

  bool get isAlreadyExists =>
      normalizedCode == 'COLLAB_INTEREST_ALREADY_EXISTS';

  bool get isClosedOrExpired =>
      normalizedCode == 'COLLAB_REQUEST_CLOSED' ||
      normalizedCode == 'COLLAB_REQUEST_EXPIRED' ||
      statusCode == 410;

  bool get isInsufficientRole => normalizedCode == 'AUTH_INSUFFICIENT_ROLE';

  bool get isMediaNotAuthorized =>
      normalizedCode == 'COLLAB_MEDIA_NOT_AUTHORIZED';

  bool get isNotFound =>
      statusCode == 404 || normalizedCode == 'COLLAB_REQUEST_NOT_FOUND';

  bool get isUnauthorized =>
      statusCode == 401 || normalizedCode == 'AUTH_INVALID_TOKEN';

  bool get isForbidden => statusCode == 403;

  bool get isGoneOrClosed => isClosedOrExpired;

  @override
  String toString() => message;
}

class CreatorCollabRemoteDataSource {
  final Dio _dio;

  CreatorCollabRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  Future<CollabPageResult<CollabRequestEntity>> listDiscovery(
    CollabDiscoveryFilter filter, {
    String? cursor,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    try {
      final response = await _dio.get(
        '/api/v1/creator-collaboration-requests',
        queryParameters: filter.toQueryParameters(cursor: cursor, limit: limit),
        options: Options(listFormat: ListFormat.multi),
        cancelToken: cancelToken,
      );
      return _parseRequestList(response.data);
    } on DioException catch (e) {
      if (CancelToken.isCancel(e)) rethrow;
      throw _mapDioError(e, fallback: 'Could not load creative collaborations.');
    }
  }

  Future<CollabPageResult<CollabRequestEntity>> listMine({
    CollabRequestStatus? status,
    String? cursor,
    int limit = 20,
  }) async {
    try {
      final params = <String, dynamic>{'limit': limit.clamp(1, 50)};
      if (status != null && status != CollabRequestStatus.unknown) {
        params['status'] = status.apiValue;
      }
      if (cursor != null && cursor.trim().isNotEmpty) {
        params['cursor'] = cursor.trim();
      }
      final response = await _dio.get(
        '/api/v1/creator-collaboration-requests/mine',
        queryParameters: params,
      );
      return _parseRequestList(response.data);
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Could not load your collaboration posts.');
    }
  }

  Future<CollabRequestEntity> getById(String requestId) async {
    try {
      final response = await _dio.get(
        '/api/v1/creator-collaboration-requests/$requestId',
      );
      return CollabRequestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(
        e,
        fallback: 'This collaboration request could not be loaded.',
      );
    }
  }

  Future<CollabRequestEntity> createRequest(
    CreateCollabRequestInput input, {
    String? idempotencyKey,
  }) async {
    final validationError = input.validate();
    if (validationError != null) {
      throw CollabApiException(
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: validationError,
      );
    }
    try {
      final response = await _dio.post(
        '/api/v1/creator-collaboration-requests',
        data: input.toJson(),
        options: Options(
          headers: {
            if (idempotencyKey != null && idempotencyKey.trim().isNotEmpty)
              'Idempotency-Key': idempotencyKey.trim(),
          },
        ),
      );
      return CollabRequestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(
        e,
        fallback: 'Your collaboration request could not be saved. Please try again.',
      );
    }
  }

  Future<CollabRequestEntity> updateRequest(
    String requestId,
    UpdateCollabRequestInput input,
  ) async {
    try {
      final response = await _dio.patch(
        '/api/v1/creator-collaboration-requests/$requestId',
        data: input.toJson(),
      );
      return CollabRequestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(
        e,
        fallback: 'Your changes could not be saved. Please try again.',
      );
    }
  }

  Future<CollabRequestEntity> publishRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      _postVersionAction(
        '/api/v1/creator-collaboration-requests/$requestId/publish',
        version: version,
        idempotencyKey: idempotencyKey,
        fallback: 'Could not publish this collaboration request.',
      );

  Future<CollabRequestEntity> pauseRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      _postVersionAction(
        '/api/v1/creator-collaboration-requests/$requestId/pause',
        version: version,
        idempotencyKey: idempotencyKey,
        fallback: 'Could not pause this collaboration request.',
      );

  Future<CollabRequestEntity> closeRequest(
    String requestId,
    int version, {
    String? idempotencyKey,
  }) =>
      _postVersionAction(
        '/api/v1/creator-collaboration-requests/$requestId/close',
        version: version,
        idempotencyKey: idempotencyKey,
        fallback: 'Could not close this collaboration request.',
      );

  Future<CollabRequestEntity> cancelRequest(
    String requestId, {
    required int version,
    String? reason,
    String? idempotencyKey,
  }) async {
    try {
      final cleanReason = reason?.trim();
      final response = await _dio.post(
        '/api/v1/creator-collaboration-requests/$requestId/cancel',
        data: {
          'version': version,
          if (cleanReason != null && cleanReason.length >= 3)
            'reason': cleanReason,
        },
        options: _idempotencyOptions(idempotencyKey),
      );
      return CollabRequestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(
        e,
        fallback: 'Could not cancel this collaboration request.',
      );
    }
  }

  Future<CollabInterestEntity> submitInterest(
    String requestId,
    CreateCollabInterestInput input, {
    String? idempotencyKey,
  }) async {
    try {
      final response = await _dio.post(
        '/api/v1/creator-collaboration-requests/$requestId/interests',
        data: input.toJson(),
        options: Options(
          headers: {
            if (idempotencyKey != null && idempotencyKey.trim().isNotEmpty)
              'Idempotency-Key': idempotencyKey.trim(),
          },
        ),
      );
      return CollabInterestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(
        e,
        fallback: 'Your interest could not be submitted. Please try again.',
      );
    }
  }

  Future<CollabPageResult<CollabInterestEntity>> listInterestsForRequest(
    String requestId, {
    CollabInterestStatus? status,
    String? roleRequirementId,
    String? cursor,
    int limit = 20,
  }) async {
    try {
      final params = <String, dynamic>{'limit': limit.clamp(1, 50)};
      if (status != null && status != CollabInterestStatus.unknown) {
        params['status'] = status.apiValue;
      }
      if (roleRequirementId != null && roleRequirementId.trim().isNotEmpty) {
        params['roleRequirementId'] = roleRequirementId.trim();
      }
      if (cursor != null && cursor.trim().isNotEmpty) {
        params['cursor'] = cursor.trim();
      }
      final response = await _dio.get(
        '/api/v1/creator-collaboration-requests/$requestId/interests',
        queryParameters: params,
      );
      return _parseInterestList(response.data);
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Could not load incoming interests.');
    }
  }

  Future<CollabPageResult<CollabInterestEntity>> listMyInterests({
    CollabInterestStatus? status,
    String? cursor,
    int limit = 20,
  }) async {
    try {
      final params = <String, dynamic>{'limit': limit.clamp(1, 50)};
      if (status != null && status != CollabInterestStatus.unknown) {
        params['status'] = status.apiValue;
      }
      if (cursor != null && cursor.trim().isNotEmpty) {
        params['cursor'] = cursor.trim();
      }
      final response = await _dio.get(
        '/api/v1/creator-collaboration-interests/mine',
        queryParameters: params,
      );
      return _parseInterestList(response.data);
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: 'Could not load your submitted interests.');
    }
  }

  Future<CollabInterestEntity> shortlistInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      _postInterestDecision(
        '/api/v1/creator-collaboration-requests/$requestId/interests/$interestId/shortlist',
        note: note,
        idempotencyKey: idempotencyKey,
        fallback: 'Could not shortlist this responder.',
      );

  Future<CollabSelectInterestResult> selectInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) async {
    try {
      final cleanNote = note?.trim();
      final response = await _dio.post(
        '/api/v1/creator-collaboration-requests/$requestId/interests/$interestId/select',
        data: {
          if (cleanNote != null && cleanNote.isNotEmpty) 'note': cleanNote,
        },
        options: _idempotencyOptions(idempotencyKey),
      );
      return CollabSelectInterestResult.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(
        e,
        fallback: 'Could not select this collaborator.',
      );
    }
  }

  Future<CollabInterestEntity> declineInterest(
    String requestId,
    String interestId, {
    String? note,
    String? idempotencyKey,
  }) =>
      _postInterestDecision(
        '/api/v1/creator-collaboration-requests/$requestId/interests/$interestId/decline',
        note: note,
        idempotencyKey: idempotencyKey,
        fallback: 'Could not decline this responder.',
      );

  Future<CollabInterestEntity> withdrawInterest(
    String interestId, {
    String? idempotencyKey,
  }) async {
    try {
      final response = await _dio.post(
        '/api/v1/creator-collaboration-interests/$interestId/withdraw',
        options: _idempotencyOptions(idempotencyKey),
      );
      return CollabInterestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(
        e,
        fallback: 'Could not withdraw your interest right now.',
      );
    }
  }

  Options? _idempotencyOptions(String? idempotencyKey) {
    final trimmed = idempotencyKey?.trim();
    if (trimmed == null || trimmed.isEmpty) return null;
    return Options(headers: {'Idempotency-Key': trimmed});
  }

  Future<CollabRequestEntity> _postVersionAction(
    String path, {
    required int version,
    String? idempotencyKey,
    required String fallback,
  }) async {
    try {
      final response = await _dio.post(
        path,
        data: {'version': version},
        options: _idempotencyOptions(idempotencyKey),
      );
      return CollabRequestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: fallback);
    }
  }

  Future<CollabInterestEntity> _postInterestDecision(
    String path, {
    String? note,
    String? idempotencyKey,
    required String fallback,
  }) async {
    try {
      final cleanNote = note?.trim();
      final response = await _dio.post(
        path,
        data: {
          if (cleanNote != null && cleanNote.isNotEmpty) 'note': cleanNote,
        },
        options: _idempotencyOptions(idempotencyKey),
      );
      return CollabInterestEntity.fromJson(_asMap(response.data));
    } on DioException catch (e) {
      throw _mapDioError(e, fallback: fallback);
    }
  }

  CollabPageResult<CollabRequestEntity> _parseRequestList(dynamic raw) {
    final map = _asMap(raw);
    final items = (map['items'] as List<dynamic>? ?? const [])
        .whereType<Map>()
        .map((e) => CollabRequestEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    return CollabPageResult(
      items: items,
      nextCursor: map['nextCursor']?.toString(),
      hasMore: map['hasMore'] == true,
    );
  }

  CollabPageResult<CollabInterestEntity> _parseInterestList(dynamic raw) {
    final map = _asMap(raw);
    final items = (map['items'] as List<dynamic>? ?? const [])
        .whereType<Map>()
        .map((e) => CollabInterestEntity.fromJson(Map<String, dynamic>.from(e)))
        .toList();
    return CollabPageResult(
      items: items,
      nextCursor: map['nextCursor']?.toString(),
      hasMore: map['hasMore'] == true,
    );
  }

  Map<String, dynamic> _asMap(dynamic data) {
    if (data is Map<String, dynamic>) return data;
    if (data is Map) return Map<String, dynamic>.from(data);
    return const {};
  }

  CollabApiException _mapDioError(DioException e, {required String fallback}) {
    if (e.type == DioExceptionType.connectionTimeout ||
        e.type == DioExceptionType.sendTimeout ||
        e.type == DioExceptionType.receiveTimeout) {
      return const CollabApiException(
        message: 'The request timed out. Please check your connection and try again.',
      );
    }
    if (e.type == DioExceptionType.connectionError) {
      return const CollabApiException(
        message: 'You appear to be offline. Reconnect and try again.',
      );
    }

    final status = e.response?.statusCode;
    final body = e.response?.data is Map
        ? Map<String, dynamic>.from(e.response!.data as Map)
        : const <String, dynamic>{};
    final detail = (body['detail'] ?? body['message'] ?? '').toString().trim();
    final code = body['code']?.toString();

    final mapped = AppFailureMapper.fromProblemDetails(
      statusCode: status,
      code: code,
      detail: detail.isNotEmpty ? detail : fallback,
      originalError: e,
    );

    final friendly = switch (status) {
      429 => 'Too many requests right now. Please wait a moment and try again.',
      _ => (code ?? '').trim().isNotEmpty || status != null
          ? mapped.message
          : fallback,
    };

    return CollabApiException(
      statusCode: status,
      code: code,
      message: friendly,
    );
  }
}
