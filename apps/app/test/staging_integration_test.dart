import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:creatorconnect/core/config/env_config.dart';
import 'package:creatorconnect/core/errors/app_exception.dart';
import 'package:creatorconnect/core/logging/app_logger.dart';
import 'package:creatorconnect/core/network/api_client.dart';
import 'package:creatorconnect/features/chat/data/datasources/chat_socket_service.dart';
import 'package:creatorconnect/features/creator_collaboration/data/datasources/creator_collab_remote_datasource.dart';
import 'package:creatorconnect/features/creator_collaboration/domain/entities/creator_collab_entities.dart';
import 'package:creatorconnect/features/creator_collaboration/domain/repositories/creator_collab_repository.dart';
import 'package:creatorconnect/features/creator_collaboration/presentation/controllers/creator_collab_controllers.dart';

typedef AdapterHandler =
    Future<ResponseBody> Function(RequestOptions options, int callNumber);

class _ScriptedAdapter implements HttpClientAdapter {
  final AdapterHandler handler;
  int calls = 0;

  _ScriptedAdapter(this.handler);

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) {
    calls++;
    return handler(options, calls);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody _jsonBody(
  Map<String, dynamic> json, {
  int statusCode = 200,
}) {
  return ResponseBody.fromString(
    jsonEncode(json),
    statusCode,
    headers: {
      Headers.contentTypeHeader: ['application/json; charset=utf-8'],
    },
  );
}

class _PaginatedFakeCollabRepo implements CreatorCollabRepository {
  @override
  Future<CollabPageResult<CollabRequestEntity>> listDiscovery(
    CollabDiscoveryFilter filter, {
    String? cursor,
    int limit = 20,
    CancelToken? cancelToken,
  }) async {
    CollabRequestEntity mk(String id, String title) => CollabRequestEntity.fromJson({
      'id': id,
      'authorUserId': 'author-1',
      'title': title,
      'summary': 'Collaborative visual shoot summary exceeding 20 chars.',
      'collaborationGoal': 'Portfolio editorial shoot',
      'workMode': 'REMOTE',
      'status': 'PUBLISHED',
      'version': 1,
      'roles': [
        {'id': 'r-$id', 'roleTitle': 'Editor', 'requiredCount': 1},
      ],
    });

    if (cursor == null) {
      return CollabPageResult(
        items: [mk('c1', 'First Request'), mk('c2', 'Second Request')],
        nextCursor: 'cursor-page-2',
        hasMore: true,
      );
    }
    // Simulate overlap ('c2') + new item ('c3')
    return CollabPageResult(
      items: [mk('c2', 'Second Request Duplicate'), mk('c3', 'Third Request')],
      nextCursor: null,
      hasMore: false,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  group('EnvironmentConfig staging configuration', () {
    test('defaults to AWS staging environment and resolves staging ALB endpoints, /health /ready, and Google client ID', () {
      expect(EnvironmentConfig.currentEnv, AppEnvironment.staging);
      final cfg = EnvironmentConfig.current;

      expect(
        cfg.apiBaseUrl,
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/api/v1',
      );
      expect(
        cfg.realtimeUrl,
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com',
      );
      expect(cfg.supabaseUrl, 'https://jlmbsosbmhyafjlqvbgl.supabase.co');
      expect(
        cfg.googleWebClientId,
        '62584845810-kuqcc20oh1audcaspm0fnheoo8imaa56.apps.googleusercontent.com',
      );
      expect(
        EnvironmentConfig.normalizeApiUrl('/health'),
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/health',
      );
      expect(
        EnvironmentConfig.normalizeApiUrl('/ready'),
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/ready',
      );
      expect(
        EnvironmentConfig.normalizeApiUrl('/api/v1/communities'),
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/api/v1/communities',
      );
      expect(
        EnvironmentConfig.normalizeApiUrl('/api/v1'),
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/api/v1',
      );
      expect(
        EnvironmentConfig.normalizeApiUrl('/api/v1?cursor=next-1'),
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/api/v1?cursor=next-1',
      );
      expect(
        EnvironmentConfig.normalizeApiUrl('api/v1/profile'),
        'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/api/v1/profile',
      );
      expect(ChatSocketService.socketPath, '/socket.io');
    });

    test('validateRequired rejects missing SUPABASE_ANON_KEY or HTTP in prod, and AppLogger redacts tokens & signed URL queries', () {
      const missingAnon = EnvironmentConfig(
        environment: AppEnvironment.staging,
        apiBaseUrl: 'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/api/v1',
        realtimeUrl: 'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com',
        supabaseUrl: 'https://jlmbsosbmhyafjlqvbgl.supabase.co',
        supabaseAnonKey: '',
      );
      expect(EnvironmentConfig.validateRequired(missingAnon), contains('SUPABASE_ANON_KEY'));

      const httpProd = EnvironmentConfig(
        environment: AppEnvironment.prod,
        apiBaseUrl: 'http://insecure.example.com/api/v1',
        realtimeUrl: 'https://realtime.creatorconnect.com',
        supabaseUrl: 'https://jlmbsosbmhyafjlqvbgl.supabase.co',
        supabaseAnonKey: 'public-anon',
      );
      expect(EnvironmentConfig.validateRequired(httpProd), contains('HTTPS'));

      const validStaging = EnvironmentConfig(
        environment: AppEnvironment.staging,
        apiBaseUrl: 'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com/api/v1',
        realtimeUrl: 'http://cc-staging-alb-1828127537.ap-southeast-2.elb.amazonaws.com',
        supabaseUrl: 'https://jlmbsosbmhyafjlqvbgl.supabase.co',
        supabaseAnonKey: 'public-anon',
      );
      expect(EnvironmentConfig.validateRequired(validStaging), isNull);

      final redacted = AppLogger.redact(
        'GET https://bucket.s3.amazonaws.com/file.png?X-Amz-Signature=secret123&X-Amz-Credential=abc Bearer my-jwt-token',
      );
      expect(redacted, isNot(contains('secret123')));
      expect(redacted, isNot(contains('my-jwt-token')));
    });
  });

  group('AuthInterceptor single-flight 401 refresh', () {
    test('deduplicates N concurrent 401 responses into a single refresh call and retries once', () async {
      final prev = EnvironmentConfig.currentEnv;
      EnvironmentConfig.setEnvironment(AppEnvironment.staging);
      addTearDown(() => EnvironmentConfig.setEnvironment(prev));

      String activeToken = 'expired-jwt-1';
      int refreshCalls = 0;

      final refresher = SingleFlightTokenRefresher(() async {
        refreshCalls++;
        await Future<void>.delayed(const Duration(milliseconds: 20));
        activeToken = 'fresh-jwt-2';
        return activeToken;
      });

      final dio = Dio();
      dio.httpClientAdapter = _ScriptedAdapter((options, callNum) async {
        final authHeader = options.headers['Authorization']?.toString();
        if (authHeader != 'Bearer fresh-jwt-2') {
          return _jsonBody(
            {'code': 'AUTH_INVALID_TOKEN', 'detail': 'Token expired'},
            statusCode: 401,
          );
        }
        return _jsonBody({'ok': true, 'path': options.path});
      });

      dio.interceptors.add(
        AuthInterceptor(
          dio: dio,
          readToken: () async => activeToken,
          refresher: refresher,
          isLocalEnv: () => false,
        ),
      );

      final responses = await Future.wait([
        dio.get('/api/v1/creator-collaboration-requests'),
        dio.get('/api/v1/communities'),
        dio.get('/api/v1/users/me'),
        dio.get('/api/v1/notifications'),
        dio.get('/api/v1/presence'),
      ]);

      expect(refreshCalls, 1);
      expect(responses.length, 5);
      for (final res in responses) {
        expect(res.statusCode, 200);
        expect(res.data['ok'], isTrue);
      }
    });

    test('calls onRefreshFailed when refresh returns null without infinite retry loop', () async {
      final prev = EnvironmentConfig.currentEnv;
      EnvironmentConfig.setEnvironment(AppEnvironment.staging);
      addTearDown(() => EnvironmentConfig.setEnvironment(prev));

      bool expiredNotified = false;
      final refresher = SingleFlightTokenRefresher(() async => null);
      final dio = Dio();
      dio.httpClientAdapter = _ScriptedAdapter((_, __) async {
        return _jsonBody({'code': 'AUTH_INVALID_TOKEN'}, statusCode: 401);
      });

      dio.interceptors.add(
        AuthInterceptor(
          dio: dio,
          readToken: () async => 'expired-jwt',
          refresher: refresher,
          onRefreshFailed: () async {
            expiredNotified = true;
          },
          isLocalEnv: () => false,
        ),
      );

      await expectLater(
        () => dio.get('/api/v1/users/me'),
        throwsA(isA<DioException>()),
      );
      expect(expiredNotified, isTrue);
    });
  });

  group('TransientRetryInterceptor exponential backoff', () {
    test('retries transient 503 on GET with bounded exponential backoff (500ms, 1000ms, 2000ms)', () async {
      final prev = EnvironmentConfig.currentEnv;
      EnvironmentConfig.setEnvironment(AppEnvironment.staging);
      addTearDown(() => EnvironmentConfig.setEnvironment(prev));

      final delays = <Duration>[];
      int attempts = 0;

      final dio = Dio();
      dio.httpClientAdapter = _ScriptedAdapter((options, _) async {
        attempts++;
        if (attempts <= 3) {
          return _jsonBody({'message': 'Upstream busy'}, statusCode: 503);
        }
        return _jsonBody({'ok': true}, statusCode: 200);
      });

      dio.interceptors.add(
        TransientRetryInterceptor(
          dio: dio,
          maxRetries: 3,
          baseDelay: const Duration(milliseconds: 500),
          maxDelay: const Duration(seconds: 8),
          jitterMs: () => 0,
          delayFn: (d) async => delays.add(d),
        ),
      );

      final res = await dio.get('/api/v1/communities');
      expect(res.statusCode, 200);
      expect(attempts, 4);
      expect(delays, const [
        Duration(milliseconds: 500),
        Duration(milliseconds: 1000),
        Duration(milliseconds: 2000),
      ]);
    });

    test('retries POST only when Idempotency-Key header is present, never retries 409', () async {
      int postNoKeyAttempts = 0;
      final dioNoKey = Dio();
      dioNoKey.httpClientAdapter = _ScriptedAdapter((_, __) async {
        postNoKeyAttempts++;
        return _jsonBody({'message': 'Bad gateway'}, statusCode: 502);
      });
      dioNoKey.interceptors.add(
        TransientRetryInterceptor(
          dio: dioNoKey,
          jitterMs: () => 0,
          delayFn: (_) async {},
        ),
      );
      await expectLater(
        () => dioNoKey.post('/api/v1/creator-collaboration-requests', data: {}),
        throwsA(isA<DioException>()),
      );
      expect(postNoKeyAttempts, 1);

      int postWithKeyAttempts = 0;
      final dioWithKey = Dio();
      dioWithKey.httpClientAdapter = _ScriptedAdapter((_, __) async {
        postWithKeyAttempts++;
        if (postWithKeyAttempts == 1) {
          return _jsonBody({'message': 'Timeout'}, statusCode: 504);
        }
        return _jsonBody({'id': 'req-1'}, statusCode: 201);
      });
      dioWithKey.interceptors.add(
        TransientRetryInterceptor(
          dio: dioWithKey,
          jitterMs: () => 0,
          delayFn: (_) async {},
        ),
      );
      final ok = await dioWithKey.post(
        '/api/v1/creator-collaboration-requests',
        data: {'title': 'Test'},
        options: Options(headers: {'Idempotency-Key': 'uuid-123'}),
      );
      expect(ok.statusCode, 201);
      expect(postWithKeyAttempts, 2);

      // Verify 409 never retries even on GET/POST
      int conflictAttempts = 0;
      final dio409 = Dio();
      dio409.httpClientAdapter = _ScriptedAdapter((_, __) async {
        conflictAttempts++;
        return _jsonBody(
          {'code': 'COLLAB_VERSION_CONFLICT'},
          statusCode: 409,
        );
      });
      dio409.interceptors.add(
        TransientRetryInterceptor(
          dio: dio409,
          jitterMs: () => 0,
          delayFn: (_) async {},
        ),
      );
      await expectLater(
        () => dio409.get('/api/v1/creator-collaboration-requests/r1'),
        throwsA(isA<DioException>()),
      );
      expect(conflictAttempts, 1);
    });
  });

  group('Creator Collaboration cursor deduplication, workMode validation & 409 conflict', () {
    test('CollabDiscoveryNotifier deduplicates cursor pages by id', () async {
      final notifier = CollabDiscoveryNotifier(_PaginatedFakeCollabRepo());
      await Future<void>.delayed(Duration.zero);
      await Future<void>.delayed(Duration.zero);

      expect(notifier.state.items.map((e) => e.id).toList(), ['c1', 'c2']);
      expect(notifier.state.hasMore, isTrue);

      await notifier.loadMore();
      expect(
        notifier.state.items.map((e) => e.id).toList(),
        ['c1', 'c2', 'c3'],
      );
      expect(notifier.state.hasMore, isFalse);
    });

    test('CreateCollabRequestInput.validate enforces workMode & bounds', () {
      const roles = [CollabRoleInput(roleTitle: 'Video Editor', requiredCount: 2)];

      final badInPerson = CreateCollabRequestInput(
        title: 'Editorial Fashion Shoot',
        summary: 'Looking for an experienced editor for an editorial shoot in Delhi.',
        collaborationGoal: 'Create a 3-part lookbook series',
        workMode: CollabWorkMode.inPerson,
        city: 'Delhi', // Missing 2-letter countryCode
        roles: roles,
      );
      expect(badInPerson.validate(), isNotNull);

      final badHybrid = CreateCollabRequestInput(
        title: 'Editorial Fashion Shoot',
        summary: 'Looking for an experienced editor for an editorial shoot.',
        collaborationGoal: 'Create a 3-part lookbook series',
        workMode: CollabWorkMode.hybrid, // Missing city
        roles: roles,
      );
      expect(badHybrid.validate(), isNotNull);

      final validRemote = CreateCollabRequestInput(
        title: 'Remote Podcast Co-Host',
        summary: 'Weekly tech & creator economy video podcast filmed remotely.',
        collaborationGoal: 'Publish 4 co-hosted episodes',
        workMode: CollabWorkMode.remote,
        timezone: 'Asia/Kolkata',
        roles: roles,
      );
      expect(validRemote.validate(), isNull);
    });

    test('CreatorCollabRemoteDataSource handles 409 COLLAB_VERSION_CONFLICT & explicit ProblemDetails codes', () async {
      final dio = Dio();
      dio.httpClientAdapter = _ScriptedAdapter((options, _) async {
        if (options.path.contains('/pause')) {
          return _jsonBody(
            {'code': 'COLLAB_VERSION_CONFLICT', 'detail': 'Stale version'},
            statusCode: 409,
          );
        }
        return _jsonBody(
          {'code': 'COLLAB_INTEREST_ALREADY_EXISTS', 'detail': 'Already pitched'},
          statusCode: 409,
        );
      });

      final ds = CreatorCollabRemoteDataSource(dio: dio);

      try {
        await ds.pauseRequest('req-1', 1);
        fail('Expected CollabApiException');
      } on CollabApiException catch (e) {
        expect(e.statusCode, 409);
        expect(e.isVersionConflict, isTrue);
        expect(e.isAlreadyExists, isFalse);
        expect(e.message, 'This request was updated elsewhere — refreshing');
      }

      try {
        await ds.submitInterest(
          'req-1',
          const CreateCollabInterestInput(
            roleRequirementId: 'role-1',
            pitch: 'Excited to collaborate on cinematography and lighting.',
          ),
        );
        fail('Expected CollabApiException');
      } on CollabApiException catch (e) {
        expect(e.statusCode, 409);
        expect(e.isAlreadyExists, isTrue);
        expect(e.isVersionConflict, isFalse);
      }

      expect(
        AppFailureMapper.fromProblemDetails(
          statusCode: 403,
          code: 'AUTH_INSUFFICIENT_ROLE',
          detail: 'Forbidden',
        ),
        isA<ForbiddenException>(),
      );
      expect(
        AppFailureMapper.fromProblemDetails(
          statusCode: 410,
          code: 'COLLAB_REQUEST_EXPIRED',
          detail: 'Expired',
        ),
        isA<GoneException>(),
      );
    });

    test('probeBestLocalHost is a no-op outside local env and publishRequest sends Idempotency-Key', () async {
      final prev = EnvironmentConfig.currentEnv;
      EnvironmentConfig.setEnvironment(AppEnvironment.staging);
      addTearDown(() => EnvironmentConfig.setEnvironment(prev));

      final beforeHost = EnvironmentConfig.activeHost;
      await ApiClient.probeBestLocalHost();
      expect(EnvironmentConfig.activeHost, beforeHost);

      String? capturedKey;
      final dio = Dio();
      dio.httpClientAdapter = _ScriptedAdapter((options, _) async {
        capturedKey = options.headers['Idempotency-Key']?.toString();
        return _jsonBody({
          'id': 'req-pub-1',
          'authorUserId': 'author-1',
          'title': 'Published Collab Request',
          'summary': 'Collaborative visual shoot summary exceeding 20 chars.',
          'collaborationGoal': 'Portfolio editorial shoot',
          'workMode': 'REMOTE',
          'status': 'PUBLISHED',
          'version': 2,
          'roles': [
            {'id': 'r-1', 'roleTitle': 'Editor', 'requiredCount': 1},
          ],
        });
      });

      final ds = CreatorCollabRemoteDataSource(dio: dio);
      final published = await ds.publishRequest(
        'req-pub-1',
        1,
        idempotencyKey: 'idem-publish-uuid-1',
      );
      expect(capturedKey, 'idem-publish-uuid-1');
      expect(published.version, 2);
      expect(published.status, CollabRequestStatus.published);
    });
  });
}
