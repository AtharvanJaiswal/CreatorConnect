import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:creatorconnect/core/widgets/safe_image.dart';
import 'package:creatorconnect/features/auth/data/datasources/auth_local_datasource.dart';
import 'package:creatorconnect/features/chat/data/datasources/chat_socket_service.dart';
import 'package:creatorconnect/features/chat/data/services/chat_media_service.dart';
import 'package:creatorconnect/features/chat/domain/entities/chat_entities.dart';
import 'package:creatorconnect/features/chat/domain/repositories/chat_repository.dart';
import 'package:creatorconnect/features/chat/presentation/controllers/chat_controllers.dart';
import 'package:creatorconnect/features/chat/presentation/screens/e04_chat_thread_screen.dart';
import 'package:creatorconnect/features/chat/presentation/screens/e07_attachment_viewer_screen.dart';
import 'package:creatorconnect/features/chat/presentation/widgets/message_bubble_widget.dart';
import 'package:creatorconnect/features/discovery/presentation/bottom_sheets/d11_profile_more_options_sheet.dart';
import 'package:creatorconnect/features/discovery/presentation/controllers/module_d_controllers.dart';
import 'package:creatorconnect/features/profile/data/datasources/profile_local_datasource.dart';
import 'package:creatorconnect/features/profile/data/datasources/profile_remote_datasource.dart';
import 'package:creatorconnect/features/profile/data/repositories/profile_repository_impl.dart';
import 'package:creatorconnect/features/profile/domain/entities/profile_entities.dart';
import 'package:creatorconnect/features/profile/domain/services/avatar_image_preprocessor.dart';
import 'package:creatorconnect/features/settings/domain/entities/settings_entities.dart';
import 'package:creatorconnect/features/settings/domain/repositories/settings_repository.dart';
import 'package:creatorconnect/features/settings/presentation/controllers/settings_controllers.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:image/image.dart' as img;
import 'package:shared_preferences/shared_preferences.dart';

class _TestHttpOverrides extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) => _StubHttpClient();
}

class _StubHttpClient implements HttpClient {
  @override
  Future<HttpClientRequest> getUrl(Uri url) async => _StubHttpClientRequest();
  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async =>
      _StubHttpClientRequest();
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _StubHttpClientRequest implements HttpClientRequest {
  @override
  HttpHeaders get headers => _StubHttpHeaders();
  @override
  Future<HttpClientResponse> close() async => _StubHttpClientResponse();
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _StubHttpHeaders implements HttpHeaders {
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _StubHttpClientResponse implements HttpClientResponse {
  static final List<int> _png1x1 = [
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, //
    0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4,
    0x89, 0x00, 0x00, 0x00, 0x0A, 0x49, 0x44, 0x41,
    0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00,
    0x00, 0x00, 0x00, 0x49, 0x45, 0x4E, 0x44, 0xAE,
    0x42, 0x60, 0x82,
  ];
  @override
  int get statusCode => 200;
  @override
  int get contentLength => _png1x1.length;
  @override
  HttpClientResponseCompressionState get compressionState =>
      HttpClientResponseCompressionState.notCompressed;
  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) => Stream<List<int>>.fromIterable([_png1x1]).listen(
    onData,
    onError: onError,
    onDone: onDone,
    cancelOnError: cancelOnError,
  );
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _SpyChatRepository extends ChatRepository {
  ConversationItem? serverConversation;
  List<ChatMessage> serverMessages = const [];
  final List<String> unblockedTargets = [];
  int getConversationCalls = 0;

  @override
  Future<List<ConversationItem>> getConversations({
    ChatTab tab = ChatTab.primary,
    String? query,
  }) async => serverConversation != null ? [serverConversation!] : const [];

  @override
  Future<ConversationItem> createOrGetDirectConversation(
    String recipientId,
  ) async =>
      serverConversation!;

  @override
  Future<ConversationItem?> getConversation(String conversationId) async {
    getConversationCalls++;
    return serverConversation;
  }

  @override
  Future<List<ChatMessage>> getMessages(
    String conversationId, {
    String? currentUserId,
    String? peerId,
    String? peerName,
    String? peerAvatar,
  }) async => serverMessages;

  @override
  Future<ChatMessage> sendMessage(
    String conversationId,
    String text, {
    String? clientMessageId,
    MessageAttachment? attachment,
  }) async => ChatMessage(
    id: 'm1',
    conversationId: conversationId,
    senderId: 'me',
    sequence: '1',
    senderName: 'Me',
    isMe: true,
    text: text,
    timestamp: DateTime.now(),
  );

  @override
  Future<ChatMessage> editMessage(
    String conversationId,
    String messageId,
    String content,
  ) async => throw UnimplementedError();

  @override
  Future<void> markConversationRead(
    String conversationId, {
    required String sequence,
  }) async {}

  @override
  Future<void> markConversationDelivered(
    String conversationId, {
    required String sequence,
  }) async {}

  @override
  Future<String> acceptRequest(String requestId) async => '';

  @override
  Future<void> declineRequest(String requestId, {String? reason}) async {}

  @override
  Future<MessageRequestItem> getRequestDetails(String requestId) async =>
      throw UnimplementedError();

  @override
  Future<List<Map<String, dynamic>>> searchRecipients(String query) async =>
      const [];

  @override
  Future<MessageRequestItem> createMessageRequest({
    required String recipientId,
    required String initialMessage,
  }) async => throw UnimplementedError();

  @override
  Future<List<MessageRequestItem>> getMessageRequests({
    String direction = 'incoming',
    String status = 'PENDING',
  }) async => const [];

  @override
  Future<void> cancelMessageRequest(String requestId) async {}

  @override
  Future<String?> getAttachmentDownloadUrl({
    required String conversationId,
    required String attachmentId,
  }) async => null;

  @override
  Future<void> deleteMessage(
    String conversationId,
    String messageId, {
    required bool forEveryone,
  }) async {}

  @override
  Future<void> blockUser(String targetUserId, {String? reason}) async {}

  @override
  Future<void> unblockUser(String targetUserId) async {
    unblockedTargets.add(targetUserId);
    if (serverConversation != null) {
      serverConversation = serverConversation!.copyWith(isBlocked: false);
    }
  }

  @override
  Future<void> reportUser({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
  }) async {}

  @override
  Future<MessageAttachment> uploadAttachment(
    String filePath,
    AttachmentType type, {
    String? originalName,
    int? fileSize,
  }) async => throw UnimplementedError();
}

class _StubSettingsRepository implements SettingsRepository {
  List<BlockedUserModel> blocked = [];
  final List<String> unblocked = [];

  @override
  Future<List<BlockedUserModel>> getBlockedUsers() async => blocked;

  @override
  Future<void> unblockUser(String targetId) async {
    unblocked.add(targetId);
    blocked = blocked
        .where((u) => u.id != targetId && u.blockedUserId != targetId)
        .toList();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _SpyProfileRemoteDataSource extends ProfileRemoteDataSource {
  Map<String, dynamic>? lastUpdateUserInfoArgs;

  @override
  Future<Map<String, dynamic>?> updateUserInfo({
    String? firstName,
    String? lastName,
    String? avatarUrl,
    String? avatarMediaId,
  }) async {
    lastUpdateUserInfoArgs = {
      'firstName': firstName,
      'lastName': lastName,
      'avatarUrl': avatarUrl,
      'avatarMediaId': avatarMediaId,
    };
    return {'id': 'u-1', 'firstName': firstName, 'lastName': lastName};
  }

  @override
  Future<void> syncWithSupabaseUserMetadata({
    String? displayName,
    String? avatarUrl,
    String? bio,
    String? city,
    Map<String, dynamic>? additionalData,
  }) async {}

  @override
  Future<Map<String, dynamic>?> getCurrentUser({bool throwOnError = false}) async =>
      null;

  @override
  Future<Map<String, dynamic>?> updateCreatorProfile(
    Map<String, dynamic> payload,
  ) async => null;

  @override
  Future<Map<String, dynamic>?> updateProfessionalProfile(
    Map<String, dynamic> payload,
  ) async => null;

  @override
  Future<Map<String, dynamic>?> updateBrandProfile(
    Map<String, dynamic> payload,
  ) async => null;

  @override
  Future<Map<String, dynamic>?> updatePodcasterProfile(
    Map<String, dynamic> payload,
  ) async => null;

  @override
  Future<Map<String, dynamic>?> getCreatorCompletion() async => null;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  setUp(() {
    HttpOverrides.global = _TestHttpOverrides();
    SharedPreferences.setMockInitialValues({});
  });

  group('Part A: Chat Media Classification, Downloads & Viewers', () {
    test('classify prioritizes MIME metadata cleanly over filename extension', () {
      const pdfAtt = MessageAttachment(
        id: 'a1',
        type: AttachmentType.document,
        fileName: 'contract.pdf',
        fileSize: '1.2 MB',
        url: 'https://cdn.example.com/contract.pdf',
        mimeType: 'application/pdf',
      );
      expect(ChatMediaService.classify(pdfAtt), ChatAttachmentKind.pdf);

      const imageNamedOdd = MessageAttachment(
        id: 'a2',
        type: AttachmentType.document,
        fileName: 'preview.bin',
        fileSize: '420 KB',
        url: 'https://cdn.example.com/img',
        mimeType: 'image/jpeg',
      );
      expect(
        ChatMediaService.classify(imageNamedOdd),
        ChatAttachmentKind.image,
      );

      const videoAtt = MessageAttachment(
        id: 'a3',
        type: AttachmentType.video,
        fileName: 'reel.mp4',
        fileSize: '8.5 MB',
        url: 'https://cdn.example.com/reel.mp4',
        mimeType: 'video/mp4',
        durationMs: 15000,
      );
      expect(ChatMediaService.classify(videoAtt), ChatAttachmentKind.video);
      expect(ChatMediaService.formatDurationMs(videoAtt.durationMs), '0:15');

      const docxAtt = MessageAttachment(
        id: 'a4',
        type: AttachmentType.document,
        fileName: 'brief.docx',
        fileSize: '210 KB',
        url: 'https://cdn.example.com/brief.docx',
        mimeType:
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      );
      expect(
        ChatMediaService.classify(docxAtt),
        ChatAttachmentKind.supportedDocument,
      );

      const zipAtt = MessageAttachment(
        id: 'a5',
        type: AttachmentType.document,
        fileName: 'archive.zip',
        fileSize: '5.0 MB',
        url: 'https://cdn.example.com/archive.zip',
        mimeType: 'application/zip',
      );
      expect(
        ChatMediaService.classify(zipAtt),
        ChatAttachmentKind.unsupported,
      );
    });

    test('downloadAuthorizedBytes handles 200 bytes and explicit 403/404 errors', () async {
      final dio = Dio();
      int nextStatus = 200;
      dio.interceptors.add(
        InterceptorsWrapper(
          onRequest: (options, handler) {
            if (nextStatus == 200) {
              handler.resolve(
                Response(
                  requestOptions: options,
                  statusCode: 200,
                  data: [37, 80, 68, 70],
                ),
              );
            } else {
              handler.resolve(
                Response(
                  requestOptions: options,
                  statusCode: nextStatus,
                  data: const <int>[],
                ),
              );
            }
          },
        ),
      );
      final svc = ChatMediaService(downloadDio: dio);
      final bytes = await svc.downloadAuthorizedBytes('https://s3.example.com/a.pdf');
      expect(bytes, Uint8List.fromList([37, 80, 68, 70]));

      nextStatus = 403;
      await expectLater(
        svc.downloadAuthorizedBytes('https://s3.example.com/expired.pdf'),
        throwsA(
          isA<ChatMediaHttpException>().having(
            (e) => e.isExpiredOrForbidden,
            'isExpiredOrForbidden',
            isTrue,
          ),
        ),
      );

      nextStatus = 404;
      await expectLater(
        svc.downloadAuthorizedBytes('https://s3.example.com/missing.pdf'),
        throwsA(
          isA<ChatMediaHttpException>().having(
            (e) => e.isNotFound,
            'isNotFound',
            isTrue,
          ),
        ),
      );
    });

    testWidgets('MessageBubbleWidget renders photo thumbnails, multi-image grid, video play & PDF cards', (
      tester,
    ) async {
      List<MessageAttachment>? openedGallery;
      int? openedIdx;

      final multiImgMsg = ChatMessage(
        id: 'm-img',
        conversationId: 'c1',
        senderId: 'u1',
        sequence: '1',
        senderName: 'Asha',
        isMe: false,
        text: '',
        timestamp: DateTime.now(),
        attachments: const [
          MessageAttachment(
            id: 'img1',
            type: AttachmentType.image,
            fileName: 'shot1.jpg',
            fileSize: '400 KB',
            url: 'https://cdn.example.com/shot1.jpg',
            mimeType: 'image/jpeg',
            width: 800,
            height: 600,
          ),
          MessageAttachment(
            id: 'img2',
            type: AttachmentType.image,
            fileName: 'shot2.jpg',
            fileSize: '500 KB',
            url: 'https://cdn.example.com/shot2.jpg',
            mimeType: 'image/jpeg',
            width: 800,
            height: 600,
          ),
          MessageAttachment(
            id: 'vid1',
            type: AttachmentType.video,
            fileName: 'cut.mp4',
            fileSize: '6.2 MB',
            url: 'https://cdn.example.com/cut.mp4',
            mimeType: 'video/mp4',
            durationMs: 12000,
          ),
          MessageAttachment(
            id: 'doc1',
            type: AttachmentType.document,
            fileName: 'brief.pdf',
            fileSize: '1.1 MB',
            url: 'https://cdn.example.com/brief.pdf',
            mimeType: 'application/pdf',
            pageCount: 3,
          ),
        ],
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: MessageBubbleWidget(
                message: multiImgMsg,
                onOpenAttachmentGallery: (att, gallery, idx) {
                  openedGallery = gallery;
                  openedIdx = idx;
                },
              ),
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.byType(GridView), findsOneWidget);
      expect(find.text('cut.mp4'), findsOneWidget);
      expect(find.text('0:12 • 6.2 MB'), findsOneWidget);
      expect(find.text('brief.pdf'), findsOneWidget);
      expect(find.text('PDF'), findsOneWidget);

      await tester.tap(find.byType(Image).first);
      expect(openedGallery?.length, 2);
      expect(openedIdx, 0);
    });

    testWidgets('E07AttachmentViewerScreen renders interactive zoomable image viewer without fake metadata card', (
      tester,
    ) async {
      await tester.pumpWidget(
        const ProviderScope(
          child: MaterialApp(
            home: E07AttachmentViewerScreen(
              attachment: MessageAttachment(
                id: 'img1',
                type: AttachmentType.image,
                fileName: 'lookbook.jpg',
                fileSize: '1.2 MB',
                url: 'https://cdn.example.com/lookbook.jpg',
                mimeType: 'image/jpeg',
              ),
              sentBy: 'Asha',
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.byType(InteractiveViewer), findsOneWidget);
      expect(find.text('lookbook.jpg'), findsOneWidget);
      expect(find.text('ATTACHMENT DETAILS'), findsNothing);
      expect(find.text('Attachment saved.'), findsNothing);
    });
  });

  group('Part B: Block & Unblock Synchronization', () {
    test('ChatThreadNotifier.unblockUser removes block state and revalidates thread', () async {
      const convId = '11111111-1111-4111-8111-111111111111';
      final spyRepo = _SpyChatRepository()
        ..serverConversation = const ConversationItem(
          id: convId,
          peerId: 'peer-22',
          peerName: 'Zara',
          peerHandle: '@zara',
          peerRole: 'BRAND',
          peerAvatar: '',
          lastMessage: 'Hi',
          lastMessageTime: 'Now',
          isBlocked: true,
        );
      final socket = ChatSocketService();
      final blockEvents = <(String, bool)>[];

      final notifier = ChatThreadNotifier(
        spyRepo,
        socket,
        convId,
        onBlockStateChanged: (peerId, isBlocked) {
          blockEvents.add((peerId, isBlocked));
        },
      );
      await Future.delayed(const Duration(milliseconds: 20));
      expect(notifier.state.conversation?.isBlocked, isTrue);

      await notifier.unblockUser();
      expect(spyRepo.unblockedTargets, ['peer-22']);
      expect(blockEvents, [('peer-22', false)]);
      expect(notifier.state.conversation?.isBlocked, isFalse);
      expect(notifier.state.isComposerLocked, isFalse);
      expect(spyRepo.getConversationCalls, greaterThanOrEqualTo(2));
    });

    test('BlockedUsersNotifier syncs and clears blockedUserIdsProvider on load and unblock', () async {
      final stubSettings = _StubSettingsRepository()
        ..blocked = [
          BlockedUserModel(
            id: 'blk-1',
            blockedUserId: 'peer-A',
            displayName: 'Alpha',
            role: 'CREATOR',
            blockedAt: DateTime(2026, 12, 1),
          ),
        ];

      final container = ProviderContainer(
        overrides: [
          settingsRepositoryProvider.overrideWithValue(stubSettings),
          blockedUserIdsProvider.overrideWith((ref) => {'stale-peer'}),
        ],
      );
      addTearDown(container.dispose);

      await container.read(blockedUsersProvider.notifier).loadBlockedUsers();
      expect(container.read(blockedUserIdsProvider), {'peer-A'});

      final revBefore = container.read(blockSyncRevisionProvider);
      final ok = await container
          .read(blockedUsersProvider.notifier)
          .unblockUser('blk-1');
      expect(ok, isTrue);
      expect(container.read(blockedUserIdsProvider), isEmpty);
      expect(container.read(blockSyncRevisionProvider), revBefore + 1);
    });

    testWidgets('D11ProfileMoreOptionsSheet switches between Block and Unblock dynamically', (
      tester,
    ) async {
      bool unblockedTapped = false;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: D11ProfileMoreOptionsSheet(
              userName: 'Maya',
              userHandle: '@maya',
              userId: 'u-maya',
              isBlocked: true,
              onUserBlocked: () {},
              onUserUnblocked: () => unblockedTapped = true,
            ),
          ),
        ),
      );
      await tester.pump();

      expect(find.text('Unblock Maya'), findsOneWidget);
      expect(find.text('Block Maya'), findsNothing);
      await tester.tap(find.text('Unblock Maya'));
      expect(unblockedTapped, isTrue);
    });

    testWidgets('E04ChatThreadScreen differentiates blocker Unblock CTA vs peer block', (
      tester,
    ) async {
      const convId = '22222222-2222-4222-8222-222222222222';
      final blockedConv = const ConversationItem(
        id: convId,
        peerId: 'peer-blocked-9',
        peerName: 'Neha',
        peerHandle: '@neha',
        peerRole: 'CREATOR',
        peerAvatar: '',
        lastMessage: 'Hello',
        lastMessageTime: 'Now',
        isBlocked: true,
      );
      final spyRepo = _SpyChatRepository()..serverConversation = blockedConv;
      final stubSettings = _StubSettingsRepository()
        ..blocked = [
          BlockedUserModel(
            id: 'blk-9',
            blockedUserId: 'peer-blocked-9',
            displayName: 'Neha',
            role: 'CREATOR',
            blockedAt: DateTime(2026, 12, 1),
          ),
        ];

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            chatRepositoryProvider.overrideWithValue(spyRepo),
            settingsRepositoryProvider.overrideWithValue(stubSettings),
            blockedUserIdsProvider.overrideWith((ref) => {'peer-blocked-9'}),
          ],
          child: MaterialApp(
            home: E04ChatThreadScreen(
              conversationId: convId,
              initialPeer: blockedConv,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('You blocked this account.'), findsOneWidget);
      expect(find.widgetWithText(OutlinedButton, 'Unblock'), findsOneWidget);

      stubSettings.blocked = [];
      await tester.pumpWidget(
        ProviderScope(
          key: const ValueKey('peer-block'),
          overrides: [
            chatRepositoryProvider.overrideWithValue(spyRepo),
            settingsRepositoryProvider.overrideWithValue(stubSettings),
            blockedUserIdsProvider.overrideWith((ref) => <String>{}),
          ],
          child: MaterialApp(
            home: E04ChatThreadScreen(
              conversationId: convId,
              initialPeer: blockedConv,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('Messaging is unavailable for this conversation.'),
        findsOneWidget,
      );
      expect(find.widgetWithText(OutlinedButton, 'Unblock'), findsNothing);
    });
  });

  group('Part C & D: Avatar Preprocessing, Safe URL Binding & Global Avatars', () {
    test('AvatarImagePreprocessor resizes large images cleanly and emits canonical matching filename', () async {
      final large = img.Image(width: 2400, height: 1800);
      img.fill(large, color: img.ColorRgb8(255, 214, 74));
      final rawPng = Uint8List.fromList(img.encodePng(large));

      final prepared = await AvatarImagePreprocessor.prepare(
        rawPng,
        originalName: "IMG 2026 final (1)'.HEIC",
      );

      expect(prepared.bytes.length, lessThanOrEqualTo(5 * 1024 * 1024));
      expect(prepared.width, lessThanOrEqualTo(1024));
      expect(prepared.height, lessThanOrEqualTo(1024));
      expect(prepared.mimeType, 'image/jpeg');
      expect(prepared.uploadFilename.endsWith('.jpg'), isTrue);
      expect(prepared.uploadFilename.contains(' '), isFalse);
    });

    test('AvatarImagePreprocessor rejects empty or corrupt payloads cleanly', () async {
      expect(
        () => AvatarImagePreprocessor.prepare(Uint8List(0)),
        throwsA(isA<AvatarPreprocessingException>()),
      );
      expect(
        () => AvatarImagePreprocessor.prepare(
          Uint8List.fromList([1, 2, 3, 4, 5, 6, 7]),
        ),
        throwsA(isA<AvatarPreprocessingException>()),
      );
    });

    test('ProfileRepositoryImpl does not send >512-char presigned S3 URLs back to PATCH /users/me', () async {
      final spyRemote = _SpyProfileRemoteDataSource();
      final repo = ProfileRepositoryImpl(
        remoteDataSource: spyRemote,
        localDataSource: AuthLocalDataSource(),
        profileLocalDataSource: ProfileLocalDataSource(userId: 'u-1'),
      );

      final presignedUrl =
          'https://bucket.s3.ap-south-1.amazonaws.com/profiles/u-1/avatar.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Security-Token=${'A' * 600}&X-Amz-Signature=deadbeef';

      final revBefore = ProfileRepositoryImpl.stateRevision.value;
      await repo.syncUploadedAvatar(avatarUrl: presignedUrl);
      expect(ProfileRepositoryImpl.stateRevision.value, greaterThan(revBefore));

      await repo.updateBasicInfo(
        BasicInfoData(
          photoUrl: presignedUrl,
          displayName: 'Ananya Verma',
          bio: 'Tech creator',
          city: 'Mumbai',
        ),
      );

      expect(spyRemote.lastUpdateUserInfoArgs, isNotNull);
      expect(spyRemote.lastUpdateUserInfoArgs!['firstName'], 'Ananya');
      expect(spyRemote.lastUpdateUserInfoArgs!['avatarUrl'], isNull);
    });

    testWidgets('safeNetworkImage & CreatorAvatarImage handle invalid URLs safely and fall back to initials or default person icon', (
      tester,
    ) async {
      expect(safeNetworkImage(''), isNull);
      expect(safeNetworkImage('file:///storage/emulated/0/a.jpg'), isNull);
      expect(safeNetworkImage('blob:http://localhost/123'), isNull);
      expect(safeNetworkImage('https://cdn.example.com/a.jpg'), isNotNull);
      expect(resolveSafeImageUrl('/uploads/avatars/u-1.jpg'), endsWith('/uploads/avatars/u-1.jpg'));

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: CreatorAvatarImage(
              imageUrl: 'file:///bad-local-path.jpg',
              name: 'Riya Kapoor',
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.text('RK'), findsOneWidget);

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: CreatorAvatarImage(
              imageUrl: '',
              name: '',
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.byIcon(Icons.person_rounded), findsOneWidget);
    });

    testWidgets('CreatorAvatarImage tries loading real network URL while showing default placeholder until frame arrives', (
      tester,
    ) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: CreatorAvatarImage(
              imageUrl: 'https://cdn.example.com/avatars/riya.jpg',
              name: 'Riya Kapoor',
            ),
          ),
        ),
      );
      await tester.pump();
      expect(find.byType(Image), findsOneWidget);
      expect(find.text('RK'), findsOneWidget);
    });
  });
}
