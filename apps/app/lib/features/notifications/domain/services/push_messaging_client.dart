import 'dart:async';
import 'dart:convert';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import '../entities/notification_entities.dart';

/// ISP/LSP abstraction around FCM platform APIs so PushNotificationService can
/// be thoroughly unit-tested with a fake client without platform channels.
abstract class PushMessagingClient {
  bool get isAvailable;
  Future<bool> requestPermission();
  Future<String?> getToken();
  Future<void> deleteToken();
  Stream<String> get onTokenRefresh;
  Stream<NotificationPushPayload> get onForegroundMessage;
  Stream<NotificationPushPayload> get onMessageOpenedApp;
  Future<NotificationPushPayload?> getInitialMessage();
}

/// Real `firebase_messaging` implementation guarding uninitialized Firebase apps cleanly.
class FirebasePushMessagingClient implements PushMessagingClient {
  @override
  bool get isAvailable {
    try {
      return Firebase.apps.isNotEmpty;
    } catch (_) {
      return false;
    }
  }

  FirebaseMessaging? get _messaging {
    if (!isAvailable) return null;
    try {
      return FirebaseMessaging.instance;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<bool> requestPermission() async {
    final msg = _messaging;
    if (msg == null) return false;
    try {
      final settings = await msg.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
      return settings.authorizationStatus == AuthorizationStatus.authorized ||
          settings.authorizationStatus == AuthorizationStatus.provisional;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<String?> getToken() async {
    final msg = _messaging;
    if (msg == null) return null;
    try {
      return await msg.getToken();
    } catch (e) {
      debugPrint('[PushMessaging] getToken error: $e');
      return null;
    }
  }

  @override
  Future<void> deleteToken() async {
    final msg = _messaging;
    if (msg == null) return;
    try {
      await msg.deleteToken();
    } catch (e) {
      debugPrint('[PushMessaging] deleteToken error: $e');
    }
  }

  @override
  Stream<String> get onTokenRefresh {
    final msg = _messaging;
    if (msg == null) return const Stream.empty();
    return msg.onTokenRefresh;
  }

  @override
  Stream<NotificationPushPayload> get onForegroundMessage =>
      FirebaseMessaging.onMessage.map(_remoteMessageToPayload);

  @override
  Stream<NotificationPushPayload> get onMessageOpenedApp =>
      FirebaseMessaging.onMessageOpenedApp.map(_remoteMessageToPayload);

  @override
  Future<NotificationPushPayload?> getInitialMessage() async {
    final msg = _messaging;
    if (msg == null) return null;
    try {
      final initial = await msg.getInitialMessage();
      if (initial == null) return null;
      return _remoteMessageToPayload(initial);
    } catch (_) {
      return null;
    }
  }

  static NotificationPushPayload _remoteMessageToPayload(RemoteMessage msg) {
    return NotificationPushPayload.fromMap(
      msg.data,
      fallbackTitle: msg.notification?.title,
      fallbackBody: msg.notification?.body,
    );
  }
}

/// ISP/LSP abstraction around `flutter_local_notifications` for foreground heads-up banners.
abstract class LocalNotificationPresenter {
  Future<void> initialize({
    required List<AndroidChannelSpec> channels,
    required void Function(NotificationPushPayload payload) onTapPayload,
  });

  Future<bool> requestAndroidPermission();

  Future<void> show({
    required int id,
    required String title,
    required String body,
    required AndroidChannelSpec channel,
    required NotificationPushPayload payload,
    String? groupKey,
  });
}

class FlutterLocalNotificationPresenter implements LocalNotificationPresenter {
  final FlutterLocalNotificationsPlugin _plugin;
  bool _initialized = false;

  FlutterLocalNotificationPresenter({FlutterLocalNotificationsPlugin? plugin})
    : _plugin = plugin ?? FlutterLocalNotificationsPlugin();

  @override
  Future<void> initialize({
    required List<AndroidChannelSpec> channels,
    required void Function(NotificationPushPayload payload) onTapPayload,
  }) async {
    if (_initialized || kIsWeb) return;

    const androidSettings = AndroidInitializationSettings('@drawable/ic_notification');
    const darwinSettings = DarwinInitializationSettings(
      requestAlertPermission: false,
      requestBadgePermission: false,
      requestSoundPermission: false,
    );

    const initSettings = InitializationSettings(
      android: androidSettings,
      iOS: darwinSettings,
    );

    await _plugin.initialize(
      settings: initSettings,
      onDidReceiveNotificationResponse: (details) {
        final raw = details.payload;
        if (raw == null || raw.isEmpty) return;
        try {
          final decoded = jsonDecode(raw);
          if (decoded is Map) {
            onTapPayload(
              NotificationPushPayload.fromMap(
                Map<String, dynamic>.from(decoded),
              ),
            );
          }
        } catch (_) {}
      },
    );

    final androidPlugin = _plugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >();
    if (androidPlugin != null) {
      for (final ch in channels) {
        await androidPlugin.createNotificationChannel(
          AndroidNotificationChannel(
            ch.id,
            ch.name,
            description: ch.description,
            importance: ch.importance == PushImportanceLevel.high
                ? Importance.high
                : Importance.defaultImportance,
            enableVibration: ch.enableVibration,
            playSound: ch.playSound,
          ),
        );
      }
    }

    _initialized = true;
  }

  @override
  Future<bool> requestAndroidPermission() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return true;
    final androidPlugin = _plugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >();
    if (androidPlugin == null) return true;
    try {
      return await androidPlugin.requestNotificationsPermission() ?? true;
    } catch (_) {
      return true;
    }
  }

  @override
  Future<void> show({
    required int id,
    required String title,
    required String body,
    required AndroidChannelSpec channel,
    required NotificationPushPayload payload,
    String? groupKey,
  }) async {
    if (kIsWeb) return;
    final androidDetails = AndroidNotificationDetails(
      channel.id,
      channel.name,
      channelDescription: channel.description,
      importance: channel.importance == PushImportanceLevel.high
          ? Importance.high
          : Importance.defaultImportance,
      priority: channel.importance == PushImportanceLevel.high
          ? Priority.high
          : Priority.defaultPriority,
      icon: '@drawable/ic_notification',
      groupKey: groupKey,
      enableVibration: channel.enableVibration,
      playSound: channel.playSound,
    );
    const darwinDetails = DarwinNotificationDetails(
      presentAlert: true,
      presentBadge: true,
      presentSound: true,
    );
    await _plugin.show(
      id: id,
      title: title,
      body: body,
      notificationDetails: NotificationDetails(
        android: androidDetails,
        iOS: darwinDetails,
      ),
      payload: jsonEncode(payload.toJson()),
    );
  }
}
