import 'dart:async';
import 'dart:convert';
import 'dart:math';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../features/auth/data/datasources/auth_local_datasource.dart';
import '../../features/membership/models/membership_models.dart';
import '../config/env_config.dart';
import '../logging/app_logger.dart';

typedef AccessTokenReader = Future<String?> Function();
typedef AccessTokenRefresher = Future<String?> Function();
typedef RetryDelayFn = Future<void> Function(Duration delay);

/// Single-flight JWT refresh coordinator shared across concurrent `401` responses.
class SingleFlightTokenRefresher {
  Completer<String?>? _inFlight;
  final Future<String?> Function() _performRefresh;

  SingleFlightTokenRefresher(this._performRefresh);

  Future<String?> refresh() {
    final existing = _inFlight;
    if (existing != null) {
      return existing.future;
    }

    final completer = Completer<String?>();
    _inFlight = completer;

    Future<void>(() async {
      try {
        final token = await _performRefresh();
        if (!completer.isCompleted) {
          completer.complete(token);
        }
      } catch (e, st) {
        AppLogger.logError('auth.singleFlightRefresh', e, stackTrace: st);
        if (!completer.isCompleted) {
          completer.complete(null);
        }
      } finally {
        if (identical(_inFlight, completer)) {
          _inFlight = null;
        }
      }
    });

    return completer.future;
  }
}

/// Auth header injector, URL normalizer, single-flight 401 refresh handler, and identity auto-sync interceptor.
class AuthInterceptor extends Interceptor {
  final Dio _dio;
  final AccessTokenReader _readToken;
  final SingleFlightTokenRefresher _refresher;
  final Future<void> Function()? _onRefreshFailed;
  final Future<bool> Function(String token)? _syncIdentity;
  final bool Function() _isLocalEnv;

  AuthInterceptor({
    required Dio dio,
    required AccessTokenReader readToken,
    required SingleFlightTokenRefresher refresher,
    Future<void> Function()? onRefreshFailed,
    Future<bool> Function(String token)? syncIdentity,
    bool Function()? isLocalEnv,
  }) : _dio = dio,
       _readToken = readToken,
       _refresher = refresher,
       _onRefreshFailed = onRefreshFailed,
       _syncIdentity = syncIdentity,
       _isLocalEnv =
           isLocalEnv ??
           (() => EnvironmentConfig.currentEnv == AppEnvironment.local);

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    options.path = EnvironmentConfig.normalizeApiUrl(options.path);
    options.baseUrl = '';

    final skipAuth = options.extra['skip_auth'] == true;
    if (!skipAuth && _isFirstPartyRequest(options.path)) {
      try {
        final token = await _readToken();
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
      } catch (e, st) {
        AppLogger.logError('apiClient.resolveToken', e, stackTrace: st);
      }
    }

    options.headers['Content-Type'] ??= 'application/json';
    options.headers['Accept'] ??= 'application/json';
    return handler.next(options);
  }

  bool _isFirstPartyRequest(String resolvedUrl) {
    final uri = Uri.tryParse(resolvedUrl);
    if (uri == null || !uri.hasAuthority) return true;
    final apiUri = Uri.tryParse(EnvironmentConfig.current.apiBaseUrl);
    if (apiUri == null) return true;
    return uri.host == apiUri.host;
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final res = err.response;
    final req = err.requestOptions;

    // 1. Handle 401 Unauthorized via single-flight refresh or IDENTITY_NOT_SYNCED provisioning
    if (res?.statusCode == 401 && req.extra['retried_401'] != true) {
      final data = res?.data;
      final isNotSynced =
          (data is Map &&
              (data['code'] == 'IDENTITY_NOT_SYNCED' ||
                  data['error'] == 'IDENTITY_NOT_SYNCED')) ||
          data.toString().contains('IDENTITY_NOT_SYNCED') ||
          data.toString().contains('not synchronized');

      if (isNotSynced && _syncIdentity != null) {
        try {
          final token = await _readToken();
          if (token != null && token.isNotEmpty) {
            final synced = await _syncIdentity(token);
            if (synced) {
              req.extra['retried_401'] = true;
              req.headers['Authorization'] = 'Bearer $token';
              final retriedResponse = await _dio.fetch(req);
              return handler.resolve(retriedResponse);
            }
          }
        } catch (e, st) {
          AppLogger.logError('apiClient.autoSync', e, stackTrace: st);
        }
      }

      // If another concurrent caller already refreshed Supabase's token to a newer value,
      // retry immediately with that token instead of triggering an extra refreshSession call.
      final currentAuthHeader = req.headers['Authorization']?.toString();
      String? latestToken;
      try {
        latestToken = await _readToken();
      } catch (_) {}
      if (latestToken != null &&
          latestToken.isNotEmpty &&
          'Bearer $latestToken' != currentAuthHeader) {
        req.extra['retried_401'] = true;
        req.headers['Authorization'] = 'Bearer $latestToken';
        try {
          final retried = await _dio.fetch(req);
          return handler.resolve(retried);
        } on DioException catch (retryErr) {
          return handler.next(retryErr);
        }
      }

      // Single-flight token refresh for AUTH_INVALID_TOKEN / AUTH_TOKEN_EXPIRED / any other 401
      final newToken = await _refresher.refresh();
      if (newToken != null && newToken.isNotEmpty) {
        req.extra['retried_401'] = true;
        req.headers['Authorization'] = 'Bearer $newToken';
        try {
          final retried = await _dio.fetch(req);
          return handler.resolve(retried);
        } on DioException catch (retryErr) {
          return handler.next(retryErr);
        }
      } else {
        if (_onRefreshFailed != null) {
          await _onRefreshFailed();
        }
      }
    }

    // 2. Local development candidate host failover (never runs on staging/dev/prod)
    final isConnError =
        err.type == DioExceptionType.connectionError ||
        err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.sendTimeout;

    if (isConnError &&
        !kReleaseMode &&
        req.extra['retried_fallback'] != true &&
        _isLocalEnv() &&
        !EnvironmentConfig.hasExplicitLocalTarget) {
      final uri = Uri.tryParse(req.path);
      if (uri != null) {
        for (final candidate in EnvironmentConfig.localHostCandidates) {
          if (candidate == uri.host) continue;
          try {
            final newPath = req.path.replaceFirst(
              '${uri.host}:${uri.port}',
              '$candidate:${uri.port}',
            );
            final fallbackOptions = Options(
              method: req.method,
              headers: req.headers,
              responseType: req.responseType,
              contentType: req.contentType,
              sendTimeout: const Duration(seconds: 2),
              receiveTimeout: const Duration(seconds: 2),
              extra: {...req.extra, 'retried_fallback': true},
            );
            final response = await _dio.request(
              newPath,
              data: req.data,
              queryParameters: req.queryParameters,
              options: fallbackOptions,
            );
            EnvironmentConfig.setActiveHost(candidate);
            debugPrint('ApiClient: Successfully fell back to $candidate');
            return handler.resolve(response);
          } catch (_) {
            // Continue candidate scan
          }
        }
      }
    }

    return handler.next(err);
  }
}

/// Bounded exponential backoff retry interceptor for transient server/network failures:
/// `delay_n = min(d_base * 2^n + jitter, d_max)` with `d_base = 500ms`, `d_max = 8s`, max 3 retries.
/// Retries ONLY idempotent `GET` requests or `POST` requests with `Idempotency-Key`.
/// Never retries `400`, `401`, `403`, `404`, `409`, `410`, or `422`.
class TransientRetryInterceptor extends Interceptor {
  final Dio _dio;
  final int maxRetries;
  final Duration baseDelay;
  final Duration maxDelay;
  final RetryDelayFn _delayFn;
  final int Function() _jitterMs;
  final List<Duration>? recordedDelays;

  static const Set<int> _retryableStatusCodes = {502, 503, 504};
  static const Set<int> _nonRetryableStatusCodes = {
    400,
    401,
    403,
    404,
    409,
    410,
    422,
  };

  TransientRetryInterceptor({
    required Dio dio,
    this.maxRetries = 3,
    this.baseDelay = const Duration(milliseconds: 500),
    this.maxDelay = const Duration(seconds: 8),
    RetryDelayFn? delayFn,
    int Function()? jitterMs,
    this.recordedDelays,
  }) : _dio = dio,
       _delayFn = delayFn ?? ((d) => Future<void>.delayed(d)),
       _jitterMs = jitterMs ?? (() => Random().nextInt(200));

  bool _isRetryEligibleRequest(RequestOptions options) {
    final method = options.method.toUpperCase();
    if (method == 'GET') return true;
    if (method == 'POST') {
      final idemKey =
          options.headers['Idempotency-Key'] ??
          options.headers['idempotency-key'];
      return idemKey != null && idemKey.toString().trim().isNotEmpty;
    }
    return false;
  }

  bool _isTransientFailure(DioException err) {
    final status = err.response?.statusCode;
    if (status != null) {
      if (_nonRetryableStatusCodes.contains(status)) return false;
      return _retryableStatusCodes.contains(status);
    }
    return err.type == DioExceptionType.connectionTimeout ||
        err.type == DioExceptionType.sendTimeout ||
        err.type == DioExceptionType.receiveTimeout ||
        err.type == DioExceptionType.connectionError;
  }

  Duration computeBackoffDelay(int retryAttemptIndex) {
    final expMs = baseDelay.inMilliseconds * (1 << retryAttemptIndex);
    final cappedMs = min(expMs + _jitterMs(), maxDelay.inMilliseconds);
    return Duration(milliseconds: cappedMs);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final req = err.requestOptions;
    final attempt = (req.extra['retry_attempt'] as int?) ?? 0;

    if (attempt >= maxRetries ||
        !_isRetryEligibleRequest(req) ||
        !_isTransientFailure(err)) {
      return handler.next(err);
    }

    final delay = computeBackoffDelay(attempt);
    recordedDelays?.add(delay);
    await _delayFn(delay);

    req.extra['retry_attempt'] = attempt + 1;
    try {
      final retried = await _dio.fetch(req);
      return handler.resolve(retried);
    } on DioException catch (nextErr) {
      return handler.next(nextErr);
    }
  }
}

/// Global Dio interceptor that detects HTTP 403 entitlement / quota blocks
/// (`ENTITLEMENT_REQUIRED`, `FEATURE_LOCKED`, `QUOTA_EXCEEDED`) and triggers DLG-87.
class FeatureLockedInterceptor extends Interceptor {
  final void Function(FeatureLockedPayload payload)? _onFeatureLocked;

  FeatureLockedInterceptor({
    void Function(FeatureLockedPayload payload)? onFeatureLocked,
  }) : _onFeatureLocked = onFeatureLocked;

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final payload = FeatureLockedPayload.tryParse(
      err.response?.statusCode,
      err.response?.data,
    );
    if (payload != null) {
      (_onFeatureLocked ?? ApiClient.onFeatureLocked)?.call(payload);
    }
    return handler.next(err);
  }
}

class ApiClient {
  ApiClient._();

  /// Global callback invoked when an authenticated session has expired (e.g. unresolvable 401).
  static VoidCallback? onSessionExpired;

  /// Global callback invoked when any endpoint rejects with `403` `ENTITLEMENT_REQUIRED` / `FEATURE_LOCKED` / `QUOTA_EXCEEDED`.
  static void Function(FeatureLockedPayload payload)? onFeatureLocked;

  static final SingleFlightTokenRefresher _tokenRefresher =
      SingleFlightTokenRefresher(() async {
        final session = Supabase.instance.client.auth.currentSession;
        if (session == null) return null;
        final res = await Supabase.instance.client.auth.refreshSession();
        return res.session?.accessToken;
      });

  /// Retrieves an active valid Supabase token, refreshing it once via single-flight if expired.
  static Future<String?> getValidAccessToken() async {
    try {
      final auth = Supabase.instance.client.auth;
      final session = auth.currentSession;
      if (session == null) return null;
      if (session.isExpired) {
        return await _tokenRefresher.refresh() ?? session.accessToken;
      }
      return session.accessToken;
    } catch (_) {
      return null;
    }
  }

  /// Generates a UUID v4 suitable for `Idempotency-Key` headers on POST mutations.
  static String generateIdempotencyKey() {
    final rng = Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    String hex(int n) => n.toRadixString(16).padLeft(2, '0');
    final b = bytes.map(hex).join();
    return '${b.substring(0, 8)}-${b.substring(8, 12)}-${b.substring(12, 16)}-${b.substring(16, 20)}-${b.substring(20)}';
  }

  /// Forces a single-flight session refresh across concurrent 401s.
  static Future<String?> refreshSessionSingleFlight() =>
      _tokenRefresher.refresh();

  /// Builds standardized headers for HTTP / Dio requests.
  static Future<Map<String, String>> buildHeaders([String? customToken]) async {
    final token = customToken ?? await getValidAccessToken();
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };
  }

  /// Probes local Wi-Fi / Hotspot / USB / emulator candidates ONLY when non-release and ENV=local.
  static Future<void> probeBestLocalHost() async {
    if (kIsWeb ||
        kReleaseMode ||
        EnvironmentConfig.currentEnv != AppEnvironment.local ||
        EnvironmentConfig.customApiBaseUrl.trim().isNotEmpty) {
      return;
    }
    if (EnvironmentConfig.hasExplicitLocalTarget) {
      if (EnvironmentConfig.customApiHost.trim().isNotEmpty) {
        EnvironmentConfig.setActiveHost(EnvironmentConfig.customApiHost.trim());
      }
      return;
    }

    final candidates = EnvironmentConfig.localHostCandidates;
    final tempDio = Dio(
      BaseOptions(
        connectTimeout: const Duration(milliseconds: 1500),
        receiveTimeout: const Duration(milliseconds: 1500),
      ),
    );

    final reachable = <String>{};
    await Future.wait(
      candidates.map((host) async {
        try {
          final res = await tempDio.get('http://$host:3000/health');
          if (res.statusCode == 200) {
            reachable.add(host);
          }
        } catch (_) {}
      }),
    );

    for (final host in candidates) {
      if (reachable.contains(host)) {
        EnvironmentConfig.setActiveHost(host);
        debugPrint('ApiClient: Verified reachable backend host -> $host:3000');
        return;
      }
    }
  }

  /// Verifies `/health` and `/ready` on the active backend origin (staging ALB / local / prod).
  static Future<Map<String, dynamic>> checkBackendHealthAndReadiness({
    Dio? dio,
  }) async {
    final client =
        dio ??
        Dio(
          BaseOptions(
            connectTimeout: const Duration(seconds: 6),
            receiveTimeout: const Duration(seconds: 6),
          ),
        );
    final root = EnvironmentConfig.rootBaseUrl;
    final healthRes = await client.get('$root/health');
    final readyRes = await client.get('$root/ready');
    return {
      'healthStatus': healthRes.statusCode,
      'health': healthRes.data,
      'readyStatus': readyRes.statusCode,
      'ready': readyRes.data,
    };
  }

  /// Creates a standard Dio client with path normalization, single-flight token refresh,
  /// mutation deduplication, and exponential backoff retry for transient errors.
  static Dio createDio({Duration timeout = const Duration(seconds: 12)}) {
    final dio = Dio(
      BaseOptions(
        connectTimeout: timeout,
        receiveTimeout: timeout,
        sendTimeout: timeout,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      ),
    );

    dio.interceptors.add(MutationDeduplicationInterceptor());
    dio.interceptors.add(
      AuthInterceptor(
        dio: dio,
        readToken: getValidAccessToken,
        refresher: _tokenRefresher,
        syncIdentity: (token) async {
          final syncUrl = EnvironmentConfig.normalizeApiUrl('/api/v1/auth/sync');
          final syncDio = Dio(
            BaseOptions(
              connectTimeout: const Duration(seconds: 5),
              receiveTimeout: const Duration(seconds: 5),
              headers: {
                'Content-Type': 'application/json',
                'Authorization': 'Bearer $token',
              },
            ),
          );
          final savedRole = await AuthLocalDataSource().getSelectedRole();
          final effectiveRole = (savedRole != null && savedRole.isNotEmpty)
              ? savedRole.toUpperCase()
              : 'CREATOR';
          final res = await syncDio.post(
            syncUrl,
            data: {'preferredRole': effectiveRole},
          );
          return res.statusCode != null &&
              res.statusCode! >= 200 &&
              res.statusCode! < 300;
        },
        onRefreshFailed: () async {
          debugPrint(
            'ApiClient: Token invalid/expired -> Clearing invalid session & notifying',
          );
          try {
            await AuthLocalDataSource().clearUserSession();
            await Supabase.instance.client.auth.signOut();
          } catch (_) {}
          onSessionExpired?.call();
        },
      ),
    );
    dio.interceptors.add(TransientRetryInterceptor(dio: dio));
    dio.interceptors.add(FeatureLockedInterceptor());

    return dio;
  }
}

/// Central single-flight mutation deduplication interceptor.
/// Prevents concurrent identical requests (POST, PUT, PATCH, DELETE) from double-submitting.
class MutationDeduplicationInterceptor extends Interceptor {
  static final Map<String, Completer<Response>> _inFlightMutations = {};

  static String _requestFingerprint(RequestOptions options) {
    try {
      if (options.data is FormData) {
        return '${options.method.toUpperCase()}:${options.path}:FORMDATA';
      }
      return '${options.method.toUpperCase()}:${options.path}:${jsonEncode(options.data ?? {})}';
    } catch (_) {
      return '${options.method.toUpperCase()}:${options.path}:${options.data.hashCode}';
    }
  }

  @override
  void onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final method = options.method.toUpperCase();
    final isMutation =
        method == 'POST' ||
        method == 'PUT' ||
        method == 'PATCH' ||
        method == 'DELETE';

    if (!isMutation || options.extra['retry_attempt'] != null) {
      return handler.next(options);
    }

    final key = _requestFingerprint(options);
    if (_inFlightMutations.containsKey(key)) {
      debugPrint(
        'ApiClient: Single-Flight -> Deduplicating concurrent mutation: $key',
      );
      try {
        final existing = await _inFlightMutations[key]!.future;
        return handler.resolve(existing);
      } catch (e) {
        if (e is DioException) return handler.reject(e);
        return handler.reject(
          DioException(
            requestOptions: options,
            error: e.toString(),
            type: DioExceptionType.cancel,
          ),
        );
      }
    }

    final completer = Completer<Response>();
    completer.future.ignore();
    _inFlightMutations[key] = completer;
    options.extra['mutation_fingerprint'] = key;

    return handler.next(options);
  }

  @override
  void onResponse(Response response, ResponseInterceptorHandler handler) {
    final key =
        response.requestOptions.extra['mutation_fingerprint'] as String?;
    if (key != null && _inFlightMutations.containsKey(key)) {
      final completer = _inFlightMutations.remove(key);
      if (completer != null && !completer.isCompleted) {
        completer.complete(response);
      }
    }
    return handler.next(response);
  }

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final key = err.requestOptions.extra['mutation_fingerprint'] as String?;
    if (key != null && _inFlightMutations.containsKey(key)) {
      final completer = _inFlightMutations.remove(key);
      if (completer != null && !completer.isCompleted) {
        completer.completeError(err);
      }
    }
    return handler.next(err);
  }
}
