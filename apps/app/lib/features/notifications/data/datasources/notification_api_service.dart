import 'dart:async';
import 'dart:math' as math;
import 'package:dio/dio.dart';
import '../../../../core/network/api_client.dart';
import '../../../discovery/data/datasources/module_d_remote_datasource.dart';
import '../../../discovery/domain/entities/discovery_entities.dart';
import '../../domain/entities/notification_entities.dart';

typedef NotificationRetryDelayFn = Future<void> Function(Duration delay);

/// SRP REST data service for `/api/v1/notifications/*`.
class NotificationApiService {
  final Dio _dio;
  final NotificationRetryDelayFn _delay;

  NotificationApiService({
    Dio? dio,
    NotificationRetryDelayFn? delay,
  }) : _dio = dio ?? ApiClient.createDio(),
       _delay = delay ?? ((d) => Future<void>.delayed(d));

  /// Registers or refreshes an FCM device token with exponential backoff retry
  /// (`min(1000ms * 2^attempt, 16000ms)`, up to 3 retries) on transient errors.
  Future<bool> registerDevice({
    required String token,
    required String platform, // ANDROID | IOS
    String? deviceLabel,
  }) async {
    final cleanToken = token.trim();
    if (cleanToken.length < 10) return false;

    const maxRetries = 3;
    for (var attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        final response = await _dio.post(
          '/api/v1/notifications/devices',
          data: {
            'token': cleanToken,
            'platform': platform,
            if (deviceLabel != null && deviceLabel.trim().isNotEmpty)
              'deviceLabel': deviceLabel.trim(),
          },
        );
        if (response.statusCode == 200 || response.statusCode == 201) {
          return true;
        }
        return false;
      } on DioException catch (e) {
        final status = e.response?.statusCode;
        final isTransient =
            status == null ||
            status == 408 ||
            status == 429 ||
            status >= 500;
        if (!isTransient || attempt >= maxRetries) {
          rethrow;
        }
        final waitMs = math.min(1000 * (1 << attempt), 16000);
        await _delay(Duration(milliseconds: waitMs));
      }
    }
    return false;
  }

  /// Unregisters an FCM device token before clearing auth session on logout.
  Future<bool> unregisterDevice(String token) async {
    final cleanToken = token.trim();
    if (cleanToken.isEmpty) return true;
    final encoded = Uri.encodeComponent(cleanToken);
    final response = await _dio.delete('/api/v1/notifications/devices/$encoded');
    return response.statusCode == 200 || response.statusCode == 204;
  }

  /// Keyset-paginated notification feed + live server `unreadCount`.
  Future<NotificationPageResult> listNotifications({
    String? cursor,
    int limit = 20,
    bool unreadOnly = false,
  }) async {
    final response = await _dio.get(
      '/api/v1/notifications',
      queryParameters: {
        'limit': limit.clamp(1, 50),
        if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
        if (unreadOnly) 'unreadOnly': true,
      },
    );

    if (response.statusCode == 200 && response.data != null) {
      final map = Map<String, dynamic>.from(response.data as Map);
      final rawItems = map['items'] as List<dynamic>? ?? const [];
      final parsed = rawItems
          .whereType<Map>()
          .map(
            (e) => NotificationItemModel.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
      final unread =
          (map['unreadCount'] as num?)?.toInt() ??
          parsed.where((n) => n.isUnread).length;
      return NotificationPageResult(
        items: parsed,
        unreadCount: unread,
        nextCursor: map['nextCursor'] as String?,
        hasMore: map['hasMore'] as bool? ?? false,
      );
    }

    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load notifications',
    );
  }

  Future<bool> markAsRead(String id) async {
    final response = await _dio.patch('/api/v1/notifications/$id/read');
    return response.statusCode == 200;
  }

  Future<bool> markAllRead() async {
    final response = await _dio.post('/api/v1/notifications/read-all');
    return response.statusCode == 200;
  }

  Future<NotificationSettingsModel> getPreferences() async {
    final response = await _dio.get('/api/v1/notifications/preferences');
    if (response.statusCode == 200 && response.data is Map) {
      return NotificationSettingsModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load notification preferences',
    );
  }

  Future<NotificationSettingsModel> updatePreferences(
    NotificationSettingsModel settings,
  ) async {
    final response = await _dio.put(
      '/api/v1/notifications/preferences',
      data: settings.toUpdateJson(),
    );
    if (response.statusCode == 200 && response.data is Map) {
      return NotificationSettingsModel.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to update notification preferences',
    );
  }
}
