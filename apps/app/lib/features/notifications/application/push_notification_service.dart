import 'dart:async';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:device_info_plus/device_info_plus.dart';
import '../data/datasources/notification_api_service.dart';
import '../domain/entities/notification_entities.dart';
import '../domain/services/push_messaging_client.dart';
import 'notification_router.dart';

/// Top-level background isolate FCM handler registered before `runApp()`.
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  try {
    if (Firebase.apps.isEmpty) {
      await Firebase.initializeApp();
    }
  } catch (e) {
    debugPrint('[FCM Background] Firebase init notice: $e');
  }
}

/// SRP Coordinator managing Firebase initialization, Android channels, idempotent
/// FCM token sync, logout cleanup ordering, foreground active-chat suppression,
/// and 3-state notification tap routing.
class PushNotificationService {
  static const String _lastSyncedTokenKey = 'cc_fcm_last_synced_token';
  static const String _lastSyncedUserKey = 'cc_fcm_last_synced_user_id';

  static final PushNotificationService instance = PushNotificationService();

  final PushMessagingClient _messagingClient;
  final LocalNotificationPresenter _localPresenter;
  final NotificationApiService _apiService;
  final Future<SharedPreferences> Function() _prefsFactory;

  StreamSubscription<String>? _tokenRefreshSub;
  StreamSubscription<NotificationPushPayload>? _foregroundSub;
  StreamSubscription<NotificationPushPayload>? _openedSub;

  String? _activeUserId;
  String? _activeConversationId;
  bool _isInitialized = false;
  GlobalKey<NavigatorState>? _navigatorKey;
  void Function(NotificationPushPayload payload)? _onForegroundNotification;
  void Function(NotificationPushPayload payload)? _onTapPayload;

  PushNotificationService({
    PushMessagingClient? messagingClient,
    LocalNotificationPresenter? localPresenter,
    NotificationApiService? apiService,
    Future<SharedPreferences> Function()? prefsFactory,
  }) : _messagingClient = messagingClient ?? FirebasePushMessagingClient(),
       _localPresenter =
           localPresenter ?? FlutterLocalNotificationPresenter(),
       _apiService = apiService ?? NotificationApiService(),
       _prefsFactory = prefsFactory ?? SharedPreferences.getInstance;

  String? get activeConversationId => _activeConversationId;

  void setActiveConversationId(String? conversationId) {
    final clean = conversationId?.trim();
    _activeConversationId = (clean == null || clean.isEmpty) ? null : clean;
  }

  /// Attempts native Firebase initialization without crashing local dev builds if
  /// `google-services.json` / `GoogleService-Info.plist` has not been dropped in yet.
  static Future<bool> tryInitializeFirebase() async {
    try {
      if (Firebase.apps.isNotEmpty) return true;
      await Firebase.initializeApp();
      return Firebase.apps.isNotEmpty;
    } catch (e) {
      debugPrint(
        '[PushNotificationService] Firebase not configured locally '
        '(run `flutterfire configure --project=creatorpeep-staging` to bundle '
        'google-services.json / GoogleService-Info.plist): $e',
      );
      return false;
    }
  }

  Future<void> initialize({
    required GlobalKey<NavigatorState> navigatorKey,
    void Function(NotificationPushPayload payload)? onForegroundNotification,
    void Function(NotificationPushPayload payload)? onTapPayload,
  }) async {
    _navigatorKey = navigatorKey;
    _onForegroundNotification = onForegroundNotification;
    _onTapPayload = onTapPayload;

    if (!_isInitialized) {
      try {
        await _localPresenter.initialize(
          channels: NotificationChannels.all,
          onTapPayload: _handleNotificationTap,
        );
      } catch (e) {
        debugPrint('[PushNotificationService] Local notification init skipped: $e');
      }

      try {
        _foregroundSub?.cancel();
        _foregroundSub = _messagingClient.onForegroundMessage.listen(
          handleForegroundMessage,
        );

        _openedSub?.cancel();
        _openedSub = _messagingClient.onMessageOpenedApp.listen(
          _handleNotificationTap,
        );

        _tokenRefreshSub?.cancel();
        _tokenRefreshSub = _messagingClient.onTokenRefresh.listen((newToken) {
          final uid = _activeUserId;
          if (uid != null && uid.isNotEmpty) {
            syncDeviceToken(userId: uid, overrideToken: newToken);
          }
        });

        final initial = await _messagingClient.getInitialMessage();
        if (initial != null) {
          NotificationRouter.deferPayload(initial);
        }
      } catch (e) {
        debugPrint('[PushNotificationService] Messaging stream listener notice: $e');
      }
      _isInitialized = true;
    }
  }

  /// Requests OS notification permission and idempotently registers FCM token for [userId].
  Future<bool> syncDeviceToken({
    required String userId,
    String? overrideToken,
  }) async {
    _activeUserId = userId.trim();
    if (_activeUserId!.isEmpty || !_messagingClient.isAvailable) return false;

    await _localPresenter.requestAndroidPermission();
    final granted = await _messagingClient.requestPermission();
    if (!granted) {
      debugPrint('[PushNotificationService] Push permission not granted.');
    }

    final token = (overrideToken ?? await _messagingClient.getToken())?.trim();
    if (token == null || token.length < 10) return false;

    final prefs = await _prefsFactory();
    final lastToken = prefs.getString(_lastSyncedTokenKey);
    final lastUser = prefs.getString(_lastSyncedUserKey);
    if (lastToken == token && lastUser == _activeUserId) {
      return true;
    }

    final platform = _detectPlatform();
    final label = await _detectDeviceLabel();
    try {
      final ok = await _apiService.registerDevice(
        token: token,
        platform: platform,
        deviceLabel: label,
      );
      if (ok) {
        await prefs.setString(_lastSyncedTokenKey, token);
        await prefs.setString(_lastSyncedUserKey, _activeUserId!);
      }
      return ok;
    } catch (e) {
      debugPrint('[PushNotificationService] Device registration failed: $e');
      return false;
    }
  }

  /// Unregisters FCM token cleanly from backend **before** JWT is cleared on logout,
  /// then calls `deleteToken()` on FCM and wipes cached sync state.
  Future<void> unregisterOnSignOut() async {
    _activeUserId = null;
    _activeConversationId = null;
    final prefs = await _prefsFactory();
    final tokenToDelete =
        (await _messagingClient.getToken())?.trim() ??
        prefs.getString(_lastSyncedTokenKey);

    if (tokenToDelete != null && tokenToDelete.isNotEmpty) {
      try {
        await _apiService.unregisterDevice(tokenToDelete);
      } catch (e) {
        debugPrint('[PushNotificationService] Unregister device warning: $e');
      }
    }

    await _messagingClient.deleteToken();
    await prefs.remove(_lastSyncedTokenKey);
    await prefs.remove(_lastSyncedUserKey);
  }

  /// Handles foreground FCM arrival: suppresses local heads-up banner if user is
  /// actively viewing that exact chat conversation; always informs in-app state.
  Future<void> handleForegroundMessage(NotificationPushPayload payload) async {
    _onForegroundNotification?.call(payload);

    if (shouldSuppressForegroundBanner(payload)) {
      return;
    }

    final cfg = resolveNotificationTypeConfig(payload.type);
    final channel = NotificationChannels.byId(cfg.channelId);
    final notifId = (payload.id ?? payload.groupKey ?? payload.title).hashCode &
        0x7fffffff;

    await _localPresenter.show(
      id: notifId,
      title: payload.title,
      body: payload.body,
      channel: channel,
      payload: payload,
      groupKey: payload.conversationId != null
          ? 'chat:${payload.conversationId}'
          : payload.groupKey,
    );
  }

  bool shouldSuppressForegroundBanner(NotificationPushPayload payload) {
    final activeConv = _activeConversationId;
    if (activeConv == null || activeConv.isEmpty) return false;
    final type = payload.type.toUpperCase();
    final isChatEvent =
        type == 'CHAT_MESSAGE' ||
        type == 'CHAT_MENTION' ||
        type == 'MESSAGE_RECEIVED';
    if (!isChatEvent) return false;
    final targetConv = payload.conversationId ?? payload.entityId;
    return targetConv != null && targetConv == activeConv;
  }

  void _handleNotificationTap(NotificationPushPayload payload) {
    if (_onTapPayload != null) {
      _onTapPayload!(payload);
      return;
    }
    final nav = _navigatorKey?.currentState;
    if (nav == null) {
      NotificationRouter.deferPayload(payload);
      return;
    }
    NotificationRouter.navigate(nav, payload);
  }

  String _detectPlatform() {
    if (defaultTargetPlatform == TargetPlatform.iOS) return 'IOS';
    return 'ANDROID';
  }

  Future<String> _detectDeviceLabel() async {
    try {
      final info = DeviceInfoPlugin();
      if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
        final android = await info.androidInfo;
        final model = '${android.brand} ${android.model}'.trim();
        return '$model • Android ${android.version.release}';
      }
      if (!kIsWeb && defaultTargetPlatform == TargetPlatform.iOS) {
        final ios = await info.iosInfo;
        return '${ios.name} • iOS ${ios.systemVersion}';
      }
    } catch (_) {}
    return defaultTargetPlatform == TargetPlatform.iOS ? 'iOS Device' : 'Android Device';
  }

  Future<void> dispose() async {
    await _tokenRefreshSub?.cancel();
    await _foregroundSub?.cancel();
    await _openedSub?.cancel();
    _tokenRefreshSub = null;
    _foregroundSub = null;
    _openedSub = null;
    _isInitialized = false;
  }
}
