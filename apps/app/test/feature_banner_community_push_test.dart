import 'dart:async';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:shared_preferences/shared_preferences.dart';

import 'package:creatorconnect/features/community/domain/entities/community_entities.dart';
import 'package:creatorconnect/features/community/presentation/widgets/community_feed_cards.dart';
import 'package:creatorconnect/features/discovery/data/datasources/module_d_remote_datasource.dart';
import 'package:creatorconnect/features/discovery/domain/entities/discovery_entities.dart';
import 'package:creatorconnect/features/discovery/presentation/controllers/module_d_controllers.dart';
import 'package:creatorconnect/features/notifications/application/notification_router.dart';
import 'package:creatorconnect/features/notifications/application/push_notification_service.dart';
import 'package:creatorconnect/features/notifications/data/datasources/notification_api_service.dart';
import 'package:creatorconnect/features/notifications/domain/entities/notification_entities.dart';
import 'package:creatorconnect/features/notifications/domain/services/push_messaging_client.dart';
import 'package:creatorconnect/features/notifications/presentation/widgets/notification_bell_badge.dart';
import 'package:creatorconnect/features/profile/domain/services/banner_image_preprocessor.dart';

class _FakePushMessagingClient implements PushMessagingClient {
  @override
  bool isAvailable = true;

  String? token = 'fcm-test-token-1234567890';
  final List<String> callLog = [];

  final _refreshCtrl = StreamController<String>.broadcast();
  final _fgCtrl = StreamController<NotificationPushPayload>.broadcast();
  final _openedCtrl = StreamController<NotificationPushPayload>.broadcast();

  @override
  Future<bool> requestPermission() async => true;

  @override
  Future<String?> getToken() async {
    callLog.add('getToken');
    return token;
  }

  @override
  Future<void> deleteToken() async {
    callLog.add('deleteToken');
    token = null;
  }

  @override
  Stream<String> get onTokenRefresh => _refreshCtrl.stream;

  @override
  Stream<NotificationPushPayload> get onForegroundMessage => _fgCtrl.stream;

  @override
  Stream<NotificationPushPayload> get onMessageOpenedApp => _openedCtrl.stream;

  @override
  Future<NotificationPushPayload?> getInitialMessage() async => null;
}

class _FakeLocalPresenter implements LocalNotificationPresenter {
  final List<NotificationPushPayload> shown = [];
  final List<AndroidChannelSpec> initializedChannels = [];

  @override
  Future<void> initialize({
    required List<AndroidChannelSpec> channels,
    required void Function(NotificationPushPayload payload) onTapPayload,
  }) async {
    initializedChannels.addAll(channels);
  }

  @override
  Future<bool> requestAndroidPermission() async => true;

  @override
  Future<void> show({
    required int id,
    required String title,
    required String body,
    required AndroidChannelSpec channel,
    required NotificationPushPayload payload,
    String? groupKey,
  }) async {
    shown.add(payload);
  }
}

class _FakeNotificationApi extends NotificationApiService {
  final List<String> events = [];
  int registerCalls = 0;

  @override
  Future<bool> registerDevice({
    required String token,
    required String platform,
    String? deviceLabel,
  }) async {
    registerCalls++;
    events.add('registerDevice:$token');
    return true;
  }

  @override
  Future<bool> unregisterDevice(String token) async {
    events.add('unregisterDevice:$token');
    return true;
  }
}

class _StubNotificationModuleDDataSource extends ModuleDRemoteDataSource {
  bool shouldFailMarkSingle = false;
  bool shouldFailMarkAll = false;

  @override
  Future<NotificationPageResult> getNotificationsPage({
    String? cursor,
    bool unreadOnly = false,
  }) async {
    return NotificationPageResult(
      items: [
        NotificationItemModel(
          id: 'n1',
          title: 'Aarav liked your post',
          body: 'Aarav and 4 others liked your post',
          timeAgo: '1m ago',
          rawType: 'COMMUNITY_LIKE',
          type: 'SYSTEM',
          actorCount: 5,
          isUnread: true,
          createdAt: DateTime.utc(2026, 12, 30, 12, 0),
        ),
        NotificationItemModel(
          id: 'n2',
          title: 'New Collab Request',
          body: 'Maya sent a collaboration invite',
          timeAgo: '2m ago',
          rawType: 'COLLAB_REQUEST',
          type: 'APPLICATION',
          isUnread: true,
          createdAt: DateTime.utc(2026, 12, 30, 11, 55),
        ),
      ],
      unreadCount: 2,
      nextCursor: 'cursor-1',
      hasMore: true,
    );
  }

  @override
  Future<bool> markNotificationRead(String id) async => !shouldFailMarkSingle;

  @override
  Future<bool> markAllNotificationsRead() async => !shouldFailMarkAll;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('Feature 1: Profile Banner Crop Preset Math & Preprocessor', () {
    test('BannerCropCalculator computes 4:1, 3:1, and 2:1 centered crop frames and source bounds', () async {
      const stageSize = Size(360, 480);

      for (final preset in BannerAspectPreset.values) {
        final frame = BannerCropCalculator.computeCropFrame(
          stageSize: stageSize,
          preset: preset,
        );
        expect(frame.width / frame.height, closeTo(preset.aspectRatio, 0.01));

        final centered = BannerCropCalculator.computeCenteredCropRect(
          imageWidth: 1600,
          imageHeight: 1200,
          targetAspectRatio: preset.aspectRatio,
        );
        expect(
          centered.width / centered.height,
          closeTo(preset.aspectRatio, 0.01),
        );
      }

      // Generate an in-memory 800x600 image and verify all presets satisfy backend geometry bounds
      final src = img.Image(width: 800, height: 600);
      img.fill(src, color: img.ColorRgb8(255, 214, 74));
      final jpg = Uint8List.fromList(img.encodeJpg(src, quality: 90));

      for (final preset in BannerAspectPreset.values) {
        final cropRect = BannerCropCalculator.computeCenteredCropRect(
          imageWidth: 800,
          imageHeight: 600,
          targetAspectRatio: preset.aspectRatio,
        );
        final prepared = await BannerImagePreprocessor.cropAndPrepare(
          jpg,
          cropRect: cropRect,
          preset: preset,
        );
        expect(prepared.mimeType, 'image/jpeg');
        expect(prepared.uploadFilename, endsWith('.jpg'));
        expect(prepared.width, greaterThanOrEqualTo(800));
        expect(prepared.height, greaterThanOrEqualTo(200));
        final outRatio = prepared.width / prepared.height;
        expect(outRatio, greaterThanOrEqualTo(2.0));
        expect(outRatio, lessThanOrEqualTo(6.0));
        expect(
          prepared.bytes.length,
          lessThanOrEqualTo(BannerImagePreprocessor.maxBannerBytes),
        );
      }
    });
  });

  group('Feature 2: Community Post Media Serialization & Gallery', () {
    test('CommunityPostItem parses single mediaUrl and media arrays cleanly', () {
      final single = CommunityPostItem.fromJson({
        'id': 'post-1',
        'authorId': 'u1',
        'author': {'id': 'u1', 'name': 'Riya', 'initials': 'R'},
        'type': 'DISCUSSION',
        'title': 'Studio Setup',
        'body': 'Testing lighting gear',
        'city': 'Mumbai',
        'mediaAssetId': 'asset-123',
        'mediaUrl': 'https://cdn.example.com/post1.jpg',
        'mediaThumbnailUrl': 'https://cdn.example.com/post1_thumb.jpg',
        'createdAt': '2026-12-30T10:00:00.000Z',
        'updatedAt': '2026-12-30T10:00:00.000Z',
      });
      expect(single.mediaAssetId, 'asset-123');
      expect(single.resolvedMedia.length, 1);
      expect(
        single.resolvedMedia.first.displayUrl,
        'https://cdn.example.com/post1.jpg',
      );
    });

    testWidgets('CommunityPostMediaGallery omits invalid URLs without crashing', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: CommunityPostMediaGallery(
              media: [
                CommunityPostMedia(id: 'm1', url: 'null'),
                CommunityPostMedia(id: 'm2', url: ''),
              ],
            ),
          ),
        ),
      );
      expect(find.byType(Image), findsNothing);
      expect(tester.takeException(), isNull);
    });
  });

  group('Feature 3: NotificationRouter, NotificationController & FCM Push Lifecycle', () {
    test('NotificationRouter resolves routes for all primary NotificationType values and deepLinks', () {
      expect(
        NotificationRouter.resolveTarget(
          const NotificationPushPayload(
            type: 'FOLLOW',
            title: 'New follower',
            body: '',
            entityId: 'user-99',
          ),
        ),
        const NotificationRouteTarget('/profile/detail', arguments: 'user-99'),
      );

      expect(
        NotificationRouter.resolveTarget(
          const NotificationPushPayload(
            type: 'CHAT_MESSAGE',
            title: 'Hi',
            body: '',
            entityId: 'conv-42',
          ),
        ),
        const NotificationRouteTarget('/chat', arguments: 'conv-42'),
      );

      expect(
        NotificationRouter.resolveTarget(
          const NotificationPushPayload(
            type: 'CHAT_MENTION',
            title: 'Mentioned you',
            body: '',
            data: {'conversationId': 'conv-77'},
          ),
        ),
        const NotificationRouteTarget('/chat', arguments: 'conv-77'),
      );

      for (final communityType in [
        'COMMUNITY_LIKE',
        'COMMUNITY_COMMENT',
        'COMMUNITY_REPLY',
        'COMMUNITY_POST_NEW',
      ]) {
        expect(
          NotificationRouter.resolveTarget(
            NotificationPushPayload(
              type: communityType,
              title: 'Community',
              body: '',
              entityId: 'post-5',
            ),
          ),
          const NotificationRouteTarget('/community/post', arguments: 'post-5'),
        );
      }

      for (final collabType in ['COLLAB_REQUEST', 'COLLAB_ACCEPTED']) {
        expect(
          NotificationRouter.resolveTarget(
            NotificationPushPayload(
              type: collabType,
              title: 'Collab',
              body: '',
              entityId: 'collab-8',
              entityType: 'COLLAB_REQUEST',
            ),
          ),
          const NotificationRouteTarget('/collab/detail', arguments: 'collab-8'),
        );
      }

      expect(
        NotificationRouter.resolveTarget(
          const NotificationPushPayload(
            type: 'PAYOUT_UPDATED',
            title: 'Payout processed',
            body: '',
          ),
        ),
        const NotificationRouteTarget('/membership/wallet'),
      );

      expect(
        NotificationRouter.resolveTarget(
          const NotificationPushPayload(
            type: 'SYSTEM_ALERT',
            title: 'Alert',
            body: '',
          ),
        ),
        const NotificationRouteTarget('/notifications'),
      );

      // Explicit deepLink takes priority cleanly
      expect(
        NotificationRouter.resolveTarget(
          const NotificationPushPayload(
            type: 'COMMUNITY_COMMENT',
            title: 'Comment',
            body: '',
            deepLink: '/communities/pan-india/posts/abc-123',
          ),
        ),
        const NotificationRouteTarget('/community/post', arguments: 'abc-123'),
      );
    });

    test('NotificationCenterNotifier performs optimistic mark-read, rollback on failure, and clamps unreadCount >= 0', () async {
      final ds = _StubNotificationModuleDDataSource();
      final notifier = NotificationCenterNotifier(ds);
      await Future<void>.delayed(Duration.zero);

      expect(notifier.state.items.length, 2);
      expect(notifier.state.unreadCount, 2);

      // Optimistic markSingleAsRead success
      final ok = await notifier.markSingleAsRead('n1');
      expect(ok, isTrue);
      expect(notifier.state.unreadCount, 1);
      expect(notifier.state.items.firstWhere((e) => e.id == 'n1').isUnread, isFalse);

      // Rollback when markSingleAsRead fails
      ds.shouldFailMarkSingle = true;
      final failSingle = await notifier.markSingleAsRead('n2');
      expect(failSingle, isFalse);
      expect(notifier.state.unreadCount, 1);
      expect(notifier.state.items.firstWhere((e) => e.id == 'n2').isUnread, isTrue);

      // Clamps unreadCount >= 0 on realtime updates
      notifier.ingestRealtimeNotification({
        'id': 'n3',
        'type': 'FOLLOW',
        'title': 'Follower',
        'body': 'Started following you',
        'unreadCount': -5,
        'isUnread': false,
        'createdAt': DateTime.now().toIso8601String(),
      });
      expect(notifier.state.unreadCount, 0);
    });

    test('PushNotificationService deduplicates unchanged tokens, suppresses active-chat banners, and unregisters before deleteToken on logout', () async {
      SharedPreferences.setMockInitialValues({});
      final fakeClient = _FakePushMessagingClient();
      final fakeLocal = _FakeLocalPresenter();
      final fakeApi = _FakeNotificationApi();

      final service = PushNotificationService(
        messagingClient: fakeClient,
        localPresenter: fakeLocal,
        apiService: fakeApi,
      );

      final navKey = GlobalKey<NavigatorState>();
      await service.initialize(navigatorKey: navKey);
      expect(fakeLocal.initializedChannels.map((c) => c.id), ['chats', 'social', 'collabs']);

      // First sync registers once
      final synced1 = await service.syncDeviceToken(userId: 'user-1');
      expect(synced1, isTrue);
      expect(fakeApi.registerCalls, 1);

      // Second sync with same token does NOT re-POST
      final synced2 = await service.syncDeviceToken(userId: 'user-1');
      expect(synced2, isTrue);
      expect(fakeApi.registerCalls, 1);

      // Foreground chat suppression when active conversation matches
      service.setActiveConversationId('conv-abc');
      await service.handleForegroundMessage(
        const NotificationPushPayload(
          type: 'CHAT_MESSAGE',
          title: 'New msg',
          body: 'Hey!',
          entityId: 'conv-abc',
        ),
      );
      expect(fakeLocal.shown, isEmpty);

      // Other chats or collabs DO show heads-up banner
      await service.handleForegroundMessage(
        const NotificationPushPayload(
          type: 'COLLAB_REQUEST',
          title: 'Collab',
          body: 'Check this invite',
          entityId: 'collab-9',
        ),
      );
      expect(fakeLocal.shown.length, 1);

      // Logout cleanup order: backend DELETE happens BEFORE FCM deleteToken()
      fakeApi.events.clear();
      fakeClient.callLog.clear();
      await service.unregisterOnSignOut();
      expect(fakeApi.events, ['unregisterDevice:fcm-test-token-1234567890']);
      expect(fakeClient.callLog, contains('deleteToken'));
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('cc_fcm_last_synced_token'), isNull);
    });

    test('NotificationApiService.registerDevice retries with exponential backoff on transient failures', () async {
      final delays = <Duration>[];
      var calls = 0;
      final dio = Dio();
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            calls++;
            if (calls <= 2) {
              handler.reject(
                DioException(
                  requestOptions: options,
                  type: DioExceptionType.connectionTimeout,
                ),
              );
              return;
            }
            handler.resolve(
              Response(
                requestOptions: options,
                statusCode: 200,
                data: {'id': 'dev-1'},
              ),
            );
          },
        ),
      );

      final api = NotificationApiService(
        dio: dio,
        delay: (d) async => delays.add(d),
      );

      final ok = await api.registerDevice(
        token: 'fcm-backoff-token-12345',
        platform: 'ANDROID',
      );
      expect(ok, isTrue);
      expect(calls, 3);
      expect(delays, const [
        Duration(milliseconds: 1000),
        Duration(milliseconds: 2000),
      ]);
    });

    test('NotificationBellBadge formats 0, 1..99, and 99+ accurately', () {
      expect(NotificationBellBadge.formatBadgeCount(0), '');
      expect(NotificationBellBadge.formatBadgeCount(7), '7');
      expect(NotificationBellBadge.formatBadgeCount(99), '99');
      expect(NotificationBellBadge.formatBadgeCount(120), '99+');
    });

    test('NotificationCenterNotifier excludes CHAT_MESSAGE from feed and Bell unreadCount while foreground chat push banners still display', () async {
      final ds = _StubNotificationModuleDDataSource();
      final notifier = NotificationCenterNotifier(ds);
      await Future<void>.delayed(Duration.zero);

      final initialCount = notifier.state.items.length;
      final initialUnread = notifier.state.unreadCount;

      notifier.ingestRealtimeNotification({
        'id': 'chat-msg-notif-1',
        'type': 'CHAT_MESSAGE',
        'title': 'New Message',
        'body': 'Hey, are you free?',
        'entityType': 'Conversation',
        'entityId': 'conv-other-1',
        'isUnread': true,
        'createdAt': DateTime.now().toIso8601String(),
      });

      expect(notifier.state.items.length, initialCount);
      expect(notifier.state.unreadCount, initialUnread);
      expect(
        notifier.state.filteredItems.any((it) => it.rawType == 'CHAT_MESSAGE'),
        isFalse,
      );

      // Foreground FCM banner for a different conversation still displays locally
      SharedPreferences.setMockInitialValues({});
      final fakeClient = _FakePushMessagingClient();
      final fakeLocal = _FakeLocalPresenter();
      final fakeApi = _FakeNotificationApi();
      final pushService = PushNotificationService(
        messagingClient: fakeClient,
        localPresenter: fakeLocal,
        apiService: fakeApi,
      );
      await pushService.initialize(navigatorKey: GlobalKey<NavigatorState>());
      pushService.setActiveConversationId('conv-currently-open');

      await pushService.handleForegroundMessage(
        const NotificationPushPayload(
          type: 'CHAT_MESSAGE',
          title: 'Aarav',
          body: 'Hey, are you free?',
          entityType: 'Conversation',
          entityId: 'conv-other-1',
        ),
      );
      expect(fakeLocal.shown.length, 1);
      expect(fakeLocal.shown.first.title, 'Aarav');
    });
  });
}
