import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:creatorconnect/core/theme/app_colors.dart';
import 'package:creatorconnect/features/chat/data/datasources/chat_local_datasource.dart';
import 'package:creatorconnect/features/chat/data/datasources/chat_remote_datasource.dart';
import 'package:creatorconnect/features/chat/domain/entities/chat_entities.dart';
import 'package:creatorconnect/features/chat/domain/repositories/chat_repository.dart';
import 'package:creatorconnect/features/chat/presentation/widgets/message_bubble_widget.dart';
import 'package:creatorconnect/features/chat/presentation/controllers/chat_controllers.dart';
import 'package:creatorconnect/features/chat/presentation/screens/e01_conversations_list_screen.dart';
import 'package:creatorconnect/features/chat/data/datasources/chat_socket_service.dart';

class TestHttpOverrides extends HttpOverrides {
  @override
  HttpClient createHttpClient(SecurityContext? context) {
    return _MockHttpClient();
  }
}

class _MockHttpClient implements HttpClient {
  @override
  Future<HttpClientRequest> getUrl(Uri url) async => _MockHttpClientRequest();

  @override
  Future<HttpClientRequest> openUrl(String method, Uri url) async =>
      _MockHttpClientRequest();

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _MockHttpClientRequest implements HttpClientRequest {
  @override
  HttpHeaders get headers => _MockHttpHeaders();

  @override
  Future<HttpClientResponse> close() async => _MockHttpClientResponse();

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _MockHttpHeaders implements HttpHeaders {
  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class _MockHttpClientResponse implements HttpClientResponse {
  static final List<int> _kTransparentImage = [
    0x89,
    0x50,
    0x4E,
    0x47,
    0x0D,
    0x0A,
    0x1A,
    0x0A,
    0x00,
    0x00,
    0x00,
    0x0D,
    0x49,
    0x48,
    0x44,
    0x52,
    0x00,
    0x00,
    0x00,
    0x01,
    0x00,
    0x00,
    0x00,
    0x01,
    0x08,
    0x06,
    0x00,
    0x00,
    0x00,
    0x1F,
    0x15,
    0xC4,
    0x89,
    0x00,
    0x00,
    0x00,
    0x0A,
    0x49,
    0x44,
    0x41,
    0x54,
    0x78,
    0x9C,
    0x63,
    0x00,
    0x01,
    0x00,
    0x00,
    0x05,
    0x00,
    0x01,
    0x0D,
    0x0A,
    0x2D,
    0xB4,
    0x00,
    0x00,
    0x00,
    0x00,
    0x49,
    0x45,
    0x4E,
    0x44,
    0xAE,
    0x42,
    0x60,
    0x82,
  ];

  @override
  int get statusCode => 200;

  @override
  int get contentLength => _kTransparentImage.length;

  @override
  HttpClientResponseCompressionState get compressionState =>
      HttpClientResponseCompressionState.notCompressed;

  @override
  StreamSubscription<List<int>> listen(
    void Function(List<int> event)? onData, {
    Function? onError,
    void Function()? onDone,
    bool? cancelOnError,
  }) {
    return Stream<List<int>>.fromIterable([_kTransparentImage]).listen(
      onData,
      onError: onError,
      onDone: onDone,
      cancelOnError: cancelOnError,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => null;
}

class FakeChatRepository extends ChatRepository {
  final List<ConversationItem> primaryList;
  final List<ConversationItem> requestList;
  final List<MessageRequestItem> outgoingList;
  final List<ChatMessage> threadMessages;
  bool createRequestCalled = false;
  String? lastRecipientId;
  String? lastInitialMessage;

  int getConversationCallCount = 0;
  int getMessagesCallCount = 0;
  int getRequestDetailsCallCount = 0;
  int acceptRequestCallCount = 0;
  int declineRequestCallCount = 0;
  int cancelRequestCallCount = 0;
  int reportCallCount = 0;
  String? lastAcceptedRequestId;
  String? lastDeclinedRequestId;
  String? lastDeclinedReason;
  String? lastCancelledRequestId;
  String? lastGetMessagesConversationId;
  String? lastReportTargetType;
  String? lastReportConversationId;
  bool? lastReportBlockUser;
  ChatApiException? nextSendError;
  final List<String> sentClientMessageIds = [];

  FakeChatRepository({
    this.primaryList = const [],
    this.requestList = const [],
    this.outgoingList = const [],
    this.threadMessages = const [],
  });

  @override
  Future<List<ConversationItem>> getConversations({
    ChatTab tab = ChatTab.primary,
    String? query,
  }) async {
    return tab == ChatTab.primary ? primaryList : requestList;
  }

  @override
  Future<ConversationItem> createOrGetDirectConversation(
    String recipientId,
  ) async {
    return ConversationItem(
      id: 'conv-new-$recipientId',
      peerId: recipientId,
      peerName: 'Test Peer',
      peerHandle: '@testpeer',
      peerRole: 'CREATOR',
      peerAvatar: '',
      lastMessage: 'Hello',
      lastMessageTime: 'Just now',
    );
  }

  @override
  Future<ConversationItem?> getConversation(String conversationId) async {
    getConversationCallCount++;
    return primaryList.firstWhere(
      (c) => c.id == conversationId,
      orElse: () => ConversationItem(
        id: conversationId,
        peerId: 'peer-1',
        peerName: 'Alex Creator',
        peerHandle: '@alex',
        peerRole: 'CREATOR',
        peerAvatar: '',
        lastMessage: 'Latest text',
        lastMessageTime: 'Just now',
      ),
    );
  }

  @override
  Future<List<ChatMessage>> getMessages(
    String conversationId, {
    String? currentUserId,
    String? peerId,
    String? peerName,
    String? peerAvatar,
  }) async {
    getMessagesCallCount++;
    lastGetMessagesConversationId = conversationId;
    final list = List<ChatMessage>.from(threadMessages);
    list.sort(ChatMessage.compareMessages);
    return list;
  }

  @override
  Future<ChatMessage> sendMessage(
    String conversationId,
    String text, {
    String? clientMessageId,
    MessageAttachment? attachment,
  }) async {
    if (clientMessageId != null) {
      sentClientMessageIds.add(clientMessageId);
    }
    if (nextSendError != null) {
      throw nextSendError!;
    }
    return ChatMessage(
      id: 'msg-srv-${DateTime.now().millisecondsSinceEpoch}',
      conversationId: conversationId,
      senderId: 'current-user-1',
      sequence: '36',
      clientMessageId: clientMessageId ?? '',
      senderName: 'You',
      isMe: true,
      text: text,
      timestamp: DateTime.now(),
      status: MessageStatus.sent,
      attachment: attachment,
    );
  }

  @override
  Future<ChatMessage> editMessage(
    String conversationId,
    String messageId,
    String content,
  ) async {
    return ChatMessage(
      id: messageId,
      conversationId: conversationId,
      senderId: 'current-user-1',
      sequence: '34',
      senderName: 'You',
      isMe: true,
      text: content,
      timestamp: DateTime.now(),
      status: MessageStatus.edited,
    );
  }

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
  Future<String> acceptRequest(String requestId) async {
    acceptRequestCallCount++;
    lastAcceptedRequestId = requestId;
    return 'conv-accepted-$requestId';
  }

  @override
  Future<void> declineRequest(String requestId, {String? reason}) async {
    declineRequestCallCount++;
    lastDeclinedRequestId = requestId;
    lastDeclinedReason = reason;
  }

  @override
  Future<MessageRequestItem> getRequestDetails(String requestId) async {
    getRequestDetailsCallCount++;
    return MessageRequestItem(
      id: requestId,
      senderId: 'sender-1',
      recipientId: 'current-user-1',
      initialMessage: 'Hi, love your work!',
      status: 'PENDING',
      senderName: 'Rohan Sharma',
      senderRole: 'CREATOR',
    );
  }

  @override
  Future<MessageRequestItem> createMessageRequest({
    required String recipientId,
    required String initialMessage,
  }) async {
    createRequestCalled = true;
    lastRecipientId = recipientId;
    lastInitialMessage = initialMessage;
    return MessageRequestItem(
      id: 'req-new',
      senderId: 'current-user-1',
      recipientId: recipientId,
      initialMessage: initialMessage,
      status: 'PENDING',
      senderName: 'You',
      senderRole: 'CREATOR',
    );
  }

  @override
  Future<List<MessageRequestItem>> getMessageRequests({
    String direction = 'incoming',
    String status = 'PENDING',
  }) async {
    return outgoingList;
  }

  @override
  Future<void> cancelMessageRequest(String requestId) async {
    cancelRequestCallCount++;
    lastCancelledRequestId = requestId;
  }

  @override
  Future<String?> getAttachmentDownloadUrl({
    required String conversationId,
    required String attachmentId,
  }) async {
    return 'https://storage.creatorconnect.com/download/$attachmentId';
  }

  @override
  Future<void> deleteMessage(
    String conversationId,
    String messageId, {
    required bool forEveryone,
  }) async {}

  @override
  Future<void> blockUser(String targetUserId, {String? reason}) async {}

  @override
  Future<void> reportUser({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
  }) async {
    reportCallCount++;
    lastReportTargetType = 'USER';
    lastReportConversationId = conversationId;
  }

  @override
  Future<void> reportIncident({
    required String targetUserId,
    required String reason,
    String? details,
    String? conversationId,
    String targetType = 'USER',
    bool blockUser = false,
  }) async {
    reportCallCount++;
    lastReportTargetType = targetType;
    lastReportConversationId = conversationId;
    lastReportBlockUser = blockUser;
  }

  @override
  Future<MessageAttachment> uploadAttachment(
    String filePath,
    AttachmentType type, {
    String? originalName,
    int? fileSize,
  }) async {
    return MessageAttachment(
      id: 'asset-1',
      type: type,
      fileName: originalName ?? 'document.pdf',
      fileSize: '1.2 MB',
      url: 'https://cdn.creatorconnect.com/asset-1',
    );
  }

  @override
  Future<List<Map<String, dynamic>>> searchRecipients(String query) async {
    return [
      {
        'id': 'peer-target-1',
        'displayName': 'Pooja Brand Rep',
        'role': 'BRAND',
        'avatarUrl': null,
        'isVerified': true,
      },
    ];
  }
}

class FakeChatSocketService extends ChatSocketService {
  int joinConversationCallCount = 0;
  String? lastJoinedConversationId;
  int syncConversationCallCount = 0;
  List<Map<String, dynamic>> syncResponses = [];
  List<String> syncSinceRequested = [];

  final _testCreatedCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testUpdatedCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testReadCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testDeliveredCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testTypingCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testRequestUpdatedCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testBlockedCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testPresenceCtrl = StreamController<Map<String, dynamic>>.broadcast();
  final _testConnChangeCtrl = StreamController<bool>.broadcast();

  @override
  Stream<Map<String, dynamic>> get onMessageCreated => _testCreatedCtrl.stream;

  @override
  Stream<Map<String, dynamic>> get onMessageUpdated => _testUpdatedCtrl.stream;

  @override
  Stream<Map<String, dynamic>> get onMessageRead => _testReadCtrl.stream;

  @override
  Stream<Map<String, dynamic>> get onMessageDelivered => _testDeliveredCtrl.stream;

  @override
  Stream<Map<String, dynamic>> get onRequestUpdated => _testRequestUpdatedCtrl.stream;

  @override
  Stream<Map<String, dynamic>> get onConversationBlocked => _testBlockedCtrl.stream;

  @override
  Stream<Map<String, dynamic>> get onPresenceUpdated => _testPresenceCtrl.stream;

  @override
  Stream<Map<String, dynamic>> get onTyping => _testTypingCtrl.stream;

  @override
  Stream<bool> get onConnectionChange => _testConnChangeCtrl.stream;

  void emitTestMessageCreated(Map<String, dynamic> data) {
    _testCreatedCtrl.add(data);
  }

  void emitTestMessageUpdated(Map<String, dynamic> data) {
    _testUpdatedCtrl.add(data);
  }

  void emitTestMessageRead(Map<String, dynamic> data) {
    _testReadCtrl.add(data);
  }

  void emitTestMessageDelivered(Map<String, dynamic> data) {
    _testDeliveredCtrl.add(data);
  }

  void emitTestRequestUpdated(Map<String, dynamic> data) {
    _testRequestUpdatedCtrl.add(data);
  }

  void emitTestConversationBlocked(Map<String, dynamic> data) {
    _testBlockedCtrl.add(data);
  }

  void emitTestPresenceUpdated(Map<String, dynamic> data) {
    _testPresenceCtrl.add(data);
  }

  void emitTestTyping(Map<String, dynamic> data) {
    _testTypingCtrl.add(data);
  }

  void emitTestConnectionChange(bool connected) {
    _testConnChangeCtrl.add(connected);
  }

  Map<String, dynamic>? Function({
    required String conversationId,
    required String clientMessageId,
    required String content,
    List<String>? mediaAssetIds,
  })? onSendMessageHandler;

  @override
  Future<Map<String, dynamic>?> sendMessage({
    required String conversationId,
    required String clientMessageId,
    required String content,
    List<String>? mediaAssetIds,
  }) async {
    if (onSendMessageHandler != null) {
      return onSendMessageHandler!(
        conversationId: conversationId,
        clientMessageId: clientMessageId,
        content: content,
        mediaAssetIds: mediaAssetIds,
      );
    }
    return {
      'id': 'msg-ack-1',
      'conversationId': conversationId,
      'senderId': 'current-user-1',
      'sequence': '101',
      'clientMessageId': clientMessageId,
      'content': content,
      'createdAt': '2026-11-27T10:10:00Z',
    };
  }

  @override
  Future<bool> joinConversation(String conversationId) async {
    joinConversationCallCount++;
    lastJoinedConversationId = conversationId;
    return true;
  }

  @override
  Future<Map<String, dynamic>?> syncConversation(String conversationId, String sinceSequence) async {
    syncConversationCallCount++;
    syncSinceRequested.add(sinceSequence);
    if (syncResponses.isNotEmpty) {
      return syncResponses.removeAt(0);
    }
    return {'messages': [], 'latestSequence': sinceSequence};
  }

  @override
  void dispose() {
    _testCreatedCtrl.close();
    _testUpdatedCtrl.close();
    _testReadCtrl.close();
    _testDeliveredCtrl.close();
    _testTypingCtrl.close();
    _testRequestUpdatedCtrl.close();
    _testBlockedCtrl.close();
    _testPresenceCtrl.close();
    _testConnChangeCtrl.close();
    super.dispose();
  }
}

void main() {
  setUpAll(() {
    SharedPreferences.setMockInitialValues({});
    HttpOverrides.global = TestHttpOverrides();
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  group('Module E: ChatMessage Entity & Canonical Monotonic Ordering', () {
    test(
      'Sequence is parsed numerically as BigInt (not lexicographical string)',
      () {
        final json34 = {
          'id': 'msg-1',
          'conversationId': 'conv-1',
          'senderId': 'user-1',
          'sequence': '34',
          'content': 'Message sequence 34',
          'createdAt': '2026-11-27T10:00:00Z',
        };
        final json35 = {
          'id': 'msg-2',
          'conversationId': 'conv-1',
          'senderId': 'user-1',
          'sequence': '35',
          'content': 'Message sequence 35',
          'createdAt': '2026-11-27T10:01:00Z',
        };
        final json300 = {
          'id': 'msg-3',
          'conversationId': 'conv-1',
          'senderId': 'user-1',
          'sequence': '300',
          'content': 'Message sequence 300',
          'createdAt': '2026-11-27T10:02:00Z',
        };
        final json4 = {
          'id': 'msg-4',
          'conversationId': 'conv-1',
          'senderId': 'user-1',
          'sequence': '4',
          'content': 'Message sequence 4',
          'createdAt': '2026-11-27T10:03:00Z',
        };

        final msg34 = ChatMessage.fromJson(json34);
        final msg35 = ChatMessage.fromJson(json35);
        final msg300 = ChatMessage.fromJson(json300);
        final msg4 = ChatMessage.fromJson(json4);

        expect(msg34.sequenceNumber, equals(BigInt.from(34)));
        expect(msg35.sequenceNumber, equals(BigInt.from(35)));
        expect(msg300.sequenceNumber, equals(BigInt.from(300)));
        expect(msg4.sequenceNumber, equals(BigInt.from(4)));

        // In lexicographical string sorting, "300" comes before "34" and "4" comes after "35".
        // But in canonical numeric sequence sorting, 4 < 34 < 35 < 300!
        final list = [msg300, msg35, msg4, msg34];
        list.sort(ChatMessage.compareMessages);

        expect(
          list.map((m) => m.sequence).toList(),
          equals(['4', '34', '35', '300']),
        );
      },
    );

    test(
      'Canonical sort places unsequenced optimistic messages after confirmed messages',
      () {
        final confirmedMsg = ChatMessage(
          id: 'msg-confirmed',
          conversationId: 'conv-1',
          senderId: 'user-1',
          sequence: '50',
          senderName: 'You',
          isMe: true,
          text: 'Confirmed on server',
          timestamp: DateTime.parse('2026-11-27T10:00:00Z'),
          status: MessageStatus.sent,
        );

        final optimisticMsg = ChatMessage(
          id: 'msg-optimistic',
          conversationId: 'conv-1',
          senderId: 'user-1',
          sequence: '', // zero sequence
          clientMessageId: 'client-uuid-1',
          senderName: 'You',
          isMe: true,
          text: 'Optimistic pending send',
          timestamp: DateTime.parse('2026-11-27T10:00:05Z'),
          status: MessageStatus.pending,
        );

        final list = [optimisticMsg, confirmedMsg];
        list.sort(ChatMessage.compareMessages);

        expect(list.first.id, equals('msg-confirmed'));
        expect(list.last.id, equals('msg-optimistic'));
      },
    );

    test(
      'isMe derivation strictly respects internal authenticated user ID',
      () {
        final jsonOwn = {
          'id': 'msg-1',
          'conversationId': 'conv-1',
          'senderId': 'internal-user-123',
          'content': 'My own message',
        };
        final jsonPeer = {
          'id': 'msg-2',
          'conversationId': 'conv-1',
          'senderId': 'peer-user-456',
          'content': 'Peer message',
        };

        final msgOwn = ChatMessage.fromJson(
          jsonOwn,
          currentUserId: 'internal-user-123',
        );
        final msgPeer = ChatMessage.fromJson(
          jsonPeer,
          currentUserId: 'internal-user-123',
        );

        expect(msgOwn.isMe, isTrue);
        expect(msgPeer.isMe, isFalse);
      },
    );

    test('Soft-deleted messages display standard notice', () {
      final msg = ChatMessage(
        id: 'msg-del',
        conversationId: 'conv-1',
        senderId: 'user-1',
        sequence: '10',
        senderName: 'You',
        isMe: true,
        text: 'Original confidential text',
        timestamp: DateTime.now(),
        status: MessageStatus.deleted,
        deletedAt: DateTime.now(),
      );

      expect(msg.isDeleted, isTrue);
      expect(msg.displayText, equals('This message was deleted'));
    });

    test(
      'Security shielded message masks contact details in unaccepted request',
      () {
        final msg = ChatMessage(
          id: 'msg-shielded',
          conversationId: 'conv-1',
          senderId: 'stranger-1',
          senderName: 'Stranger',
          isMe: false,
          text:
              'Call me at 9876543210 or email test@creator.com or check https://external.com',
          timestamp: DateTime.now(),
          isSecurityShielded: true,
        );

        expect(msg.displayText, contains('[Contact Shielded]'));
        expect(msg.displayText, contains('[Email Shielded]'));
        expect(msg.displayText, contains('[Link Shielded]'));
        expect(msg.displayText, isNot(contains('9876543210')));
        expect(msg.displayText, isNot(contains('test@creator.com')));
      },
    );
  });

  group('Module E: ConversationItem & Participant Role Resolution', () {
    test(
      'Peer role is strictly extracted from profile.role and never falls back to MEMBER/ADMIN',
      () {
        final json = {
          'id': 'conv-uuid-1',
          'title': null,
          'currentSequence': '42',
          'participants': [
            {
              'userId': 'current-user-1',
              'role': 'ADMIN',
              'profile': {'displayName': 'My Brand', 'role': 'BRAND'},
            },
            {
              'userId': 'peer-creator-2',
              'role': 'MEMBER', // Database conversation membership role
              'profile': {
                'displayName': 'Aarav Sharma',
                'role': 'CREATOR', // Platform persona role
                'avatarUrl': 'https://cdn.creatorconnect.com/aarav.png',
                'isVerified': true,
                'location': 'Mumbai',
              },
            },
          ],
          'unreadCount': 2,
        };

        final conv = ConversationItem.fromJson(
          json,
          currentUserId: 'current-user-1',
        );

        expect(conv.peerId, equals('peer-creator-2'));
        expect(conv.peerName, equals('Aarav Sharma'));
        expect(
          conv.peerRole,
          equals('CREATOR'),
        ); // Must be CREATOR, NEVER MEMBER!
        expect(conv.isPeerVerified, isTrue);
        expect(conv.unreadCount, equals(2));
      },
    );

    test(
      'Conversation disambiguation correctly identifies peer when currentUserId is provided',
      () {
        final json = {
          'id': 'conv-uuid-2',
          'participants': [
            {
              'userId': 'user-A',
              'profile': {'displayName': 'Alice', 'role': 'CREATOR'},
            },
            {
              'userId': 'user-B',
              'profile': {'displayName': 'Bob', 'role': 'BRAND'},
            },
          ],
        };

        final convForA = ConversationItem.fromJson(
          json,
          currentUserId: 'user-A',
        );
        expect(convForA.peerId, equals('user-B'));
        expect(convForA.peerName, equals('Bob'));
        expect(convForA.peerRole, equals('BRAND'));

        final convForB = ConversationItem.fromJson(
          json,
          currentUserId: 'user-B',
        );
        expect(convForB.peerId, equals('user-A'));
        expect(convForB.peerName, equals('Alice'));
        expect(convForB.peerRole, equals('CREATOR'));
      },
    );
  });

  group('Module E: Message Request Lifecycle & Quarantined Gating', () {
    test(
      'MessageRequestItem correctly parses senderProfile and quarantined status',
      () {
        final json = {
          'id': 'req-123',
          'senderId': 'sender-456',
          'recipientId': 'current-user-1',
          'initialMessage':
              'I would love to collaborate on your upcoming tech campaign.',
          'status': 'PENDING',
          'expiresAt': '2026-12-10T00:00:00Z',
          'createdAt': '2026-11-27T10:00:00Z',
          'senderProfile': {
            'displayName': 'Tech Reviewer',
            'role': 'CREATOR',
            'avatarUrl': 'https://cdn.example.com/avatar.jpg',
            'isVerified': true,
            'location': 'Bengaluru',
          },
        };

        final req = MessageRequestItem.fromJson(json);

        expect(req.id, equals('req-123'));
        expect(req.senderId, equals('sender-456'));
        expect(req.senderName, equals('Tech Reviewer'));
        expect(req.senderRole, equals('CREATOR'));
        expect(req.isVerified, isTrue);
        expect(req.status, equals('PENDING'));
        expect(req.initialMessage, contains('collaborate'));
      },
    );

    test('ConversationsNotifier prevents self-messaging client-side', () async {
      final fakeRepo = FakeChatRepository();
      final socketService = ChatSocketService();
      final notifier = ConversationsNotifier(fakeRepo, socketService);

      // Attempting to send message request where recipientId matches currentUserId
      // must throw or reject before hitting server
      expect(
        () => notifier.sendIntroductoryRequest(
          recipientId: '',
          initialMessage: 'Self test',
        ),
        throwsA(isA<ArgumentError>()),
      );
    });

    test(
      'Accepting request transitions to real conversation and refreshes inbox',
      () async {
        final fakeRepo = FakeChatRepository(
          requestList: [
            ConversationItem(
              id: 'req-999',
              peerId: 'sender-99',
              peerName: 'Siddharth',
              peerHandle: '@sid',
              peerRole: 'CREATOR',
              peerAvatar: '',
              lastMessage: 'Hello!',
              lastMessageTime: '10m ago',
              isRequest: true,
              isAccepted: false,
            ),
          ],
        );
        final socketService = ChatSocketService();
        final notifier = ConversationsNotifier(fakeRepo, socketService);

        final newConvId = await notifier.acceptRequest('req-999');

        expect(newConvId, equals('conv-accepted-req-999'));
      },
    );
  });

  group('Module E: UI Alignment & Message Bubble Presentation', () {
    testWidgets(
      'Sent messages render on the RIGHT with yellow bubble background',
      (tester) async {
        final sentMsg = ChatMessage(
          id: 'msg-sent',
          conversationId: 'conv-1',
          senderId: 'me-1',
          sequence: '1',
          senderName: 'You',
          isMe: true,
          text: 'This is my sent message',
          timestamp: DateTime.now(),
          status: MessageStatus.sent,
        );

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(body: MessageBubbleWidget(message: sentMsg)),
          ),
        );
        await tester.pumpAndSettle();

        // Check alignment: Row with MainAxisAlignment.end
        final rowFinder = find.byType(Row);
        expect(rowFinder, findsWidgets);

        final sentRow = tester.widget<Row>(rowFinder.first);
        expect(sentRow.mainAxisAlignment, equals(MainAxisAlignment.end));

        // Check bubble decoration has AppColors.primary (#FFDE43)
        final containerFinder = find.byType(Container);
        expect(containerFinder, findsWidgets);

        final container = tester.widget<Container>(containerFinder.first);
        final boxDec = container.decoration as BoxDecoration;
        expect(boxDec.color, equals(AppColors.primary));
      },
    );

    testWidgets(
      'Received messages render on the LEFT with white/neutral bubble background',
      (tester) async {
        final receivedMsg = ChatMessage(
          id: 'msg-rcv',
          conversationId: 'conv-1',
          senderId: 'peer-1',
          sequence: '2',
          senderName: 'Priya Podcaster',
          isMe: false,
          text: 'Looking forward to recording with you!',
          timestamp: DateTime.now(),
          status: MessageStatus.delivered,
        );

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: MessageBubbleWidget(
                message: receivedMsg,
                peerName: 'Priya Podcaster',
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Check alignment: Row with MainAxisAlignment.start
        final rowFinder = find.byType(Row);
        expect(rowFinder, findsWidgets);

        final rcvRow = tester.widget<Row>(rowFinder.first);
        expect(rcvRow.mainAxisAlignment, equals(MainAxisAlignment.start));

        // Check text is rendered
        expect(
          find.text('Looking forward to recording with you!'),
          findsOneWidget,
        );
        expect(find.text('Priya Podcaster'), findsOneWidget);
      },
    );

    testWidgets('Soft-deleted message renders italicized placeholder', (
      tester,
    ) async {
      final deletedMsg = ChatMessage(
        id: 'msg-del',
        conversationId: 'conv-1',
        senderId: 'peer-1',
        sequence: '3',
        senderName: 'Peer',
        isMe: false,
        text: 'Secret text',
        timestamp: DateTime.now(),
        status: MessageStatus.deleted,
        deletedAt: DateTime.now(),
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(body: MessageBubbleWidget(message: deletedMsg)),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('This message was deleted'), findsOneWidget);
      final textWidget = tester.widget<Text>(
        find.text('This message was deleted'),
      );
      expect(textWidget.style?.fontStyle, equals(FontStyle.italic));
    });
  });

  group('Module E: Request Thread Lifecycle & Endpoint Separation', () {
    test('Incoming request opens and displays its initial message without calling conversation history endpoints', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'req-abc-123', isRequest: true);

      await notifier.initRequest('req-abc-123');

      // Verify request details were fetched with request ID
      expect(fakeRepo.getRequestDetailsCallCount, equals(1));

      // Verify conversation endpoints were NOT called with request ID
      expect(fakeRepo.getConversationCallCount, equals(0));
      expect(fakeRepo.getMessagesCallCount, equals(0));
      expect(fakeSocket.joinConversationCallCount, equals(0));

      // State verification
      expect(notifier.state.isPendingRequest, isTrue);
      expect(notifier.state.activeRequestId, equals('req-abc-123'));
      expect(notifier.state.activeConversationId, isEmpty);
      expect(notifier.state.messages.length, equals(1));
      expect(notifier.state.messages.first.text, equals('Hi, love your work!'));
      expect(notifier.state.messages.first.isSecurityShielded, isTrue);
      expect(notifier.state.messages.first.displayText, equals('Hi, love your work!'));
    });

    test('Accept transitions from request ID to returned conversation ID, joins room, and loads history', () async {
      final fakeRepo = FakeChatRepository(
        threadMessages: [
          ChatMessage(
            id: 'msg-1',
            conversationId: 'conv-accepted-req-abc-123',
            senderId: 'sender-1',
            sequence: '1',
            senderName: 'Rohan Sharma',
            isMe: false,
            text: 'Initial message confirmed',
            timestamp: DateTime.now(),
            status: MessageStatus.sent,
          ),
        ],
      );
      final fakeSocket = FakeChatSocketService();
      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'req-abc-123', isRequest: true);

      await notifier.initRequest('req-abc-123');
      expect(notifier.state.isPendingRequest, isTrue);

      final returnedConvId = await notifier.acceptRequest();

      // Accepted with requestId
      expect(fakeRepo.acceptRequestCallCount, equals(1));
      expect(fakeRepo.lastAcceptedRequestId, equals('req-abc-123'));
      expect(returnedConvId, equals('conv-accepted-req-abc-123'));

      // Transitions to active conversation ID
      expect(notifier.state.isPendingRequest, isFalse);
      expect(notifier.state.activeRequestId, isNull);
      expect(notifier.state.activeConversationId, equals('conv-accepted-req-abc-123'));

      // Joined room and loaded conversation history
      expect(fakeSocket.joinConversationCallCount, equals(1));
      expect(fakeSocket.lastJoinedConversationId, equals('conv-accepted-req-abc-123'));
      expect(fakeRepo.getMessagesCallCount, equals(1));
      expect(fakeRepo.lastGetMessagesConversationId, equals('conv-accepted-req-abc-123'));
      expect(notifier.state.messages.length, equals(1));
      expect(notifier.state.messages.first.text, equals('Initial message confirmed'));
    });

    test('Decline and outgoing cancellation use request endpoints correctly without attempting conversation history', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      final threadNotifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'req-dec-456', isRequest: true);

      await threadNotifier.initRequest('req-dec-456');
      await threadNotifier.declineRequest(reason: 'Not a fit right now');

      expect(fakeRepo.declineRequestCallCount, equals(1));
      expect(fakeRepo.lastDeclinedRequestId, equals('req-dec-456'));
      expect(fakeRepo.lastDeclinedReason, equals('Not a fit right now'));
      expect(fakeRepo.getMessagesCallCount, equals(0));
      expect(threadNotifier.state.isPendingRequest, isFalse);
      expect(threadNotifier.state.messages, isEmpty);

      final inboxNotifier = ConversationsNotifier(fakeRepo, fakeSocket);
      await inboxNotifier.cancelRequest('req-out-789');

      expect(fakeRepo.cancelRequestCallCount, equals(1));
      expect(fakeRepo.lastCancelledRequestId, equals('req-out-789'));
    });
  });

  group('Module E: Reconnect Arbitrary Gap Synchronization', () {
    test('Paginates batches of 100 until latestSequence reached without duplicate messages', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();

      // Batch 1: 100 messages (sequence 51 to 150)
      final batch1Messages = List.generate(100, (i) {
        final seq = (51 + i).toString();
        return {
          'id': 'msg-$seq',
          'conversationId': 'conv-sync-1',
          'senderId': 'sender-1',
          'sequence': seq,
          'clientMessageId': 'client-$seq',
          'content': 'Message #$seq',
          'createdAt': '2026-11-27T10:00:00Z',
        };
      });

      // Batch 2: 50 messages (sequence 151 to 200)
      final batch2Messages = List.generate(50, (i) {
        final seq = (151 + i).toString();
        return {
          'id': 'msg-$seq',
          'conversationId': 'conv-sync-1',
          'senderId': 'sender-1',
          'sequence': seq,
          'clientMessageId': 'client-$seq',
          'content': 'Message #$seq',
          'createdAt': '2026-11-27T10:01:00Z',
        };
      });

      fakeSocket.syncResponses = [
        {'messages': batch1Messages, 'latestSequence': '150'},
        {'messages': batch2Messages, 'latestSequence': '200'},
      ];

      // Initial thread seeded with message at sequence 50
      final initialMessage = ChatMessage(
        id: 'msg-50',
        conversationId: 'conv-sync-1',
        senderId: 'sender-1',
        sequence: '50',
        clientMessageId: 'client-50',
        senderName: 'Sender',
        isMe: false,
        text: 'Message #50',
        timestamp: DateTime.parse('2026-11-27T09:59:00Z'),
        status: MessageStatus.sent,
      );

      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-sync-1');
      // Set initial message
      notifier.state = notifier.state.copyWith(messages: [initialMessage]);

      // Trigger socket reconnect
      await notifier.syncMissedMessagesForTest();

      // Verify pagination
      expect(fakeSocket.syncConversationCallCount, equals(2));
      expect(fakeSocket.syncSinceRequested, equals(['50', '150']));

      // Total messages: 1 initial + 100 batch1 + 50 batch2 = 151
      expect(notifier.state.messages.length, equals(151));

      // Strictly sorted by numeric sequence
      expect(notifier.state.messages.first.sequence, equals('50'));
      expect(notifier.state.messages[1].sequence, equals('51'));
      expect(notifier.state.messages[100].sequence, equals('150'));
      expect(notifier.state.messages.last.sequence, equals('200'));

      // No duplicates
      final idSet = notifier.state.messages.map((m) => m.id).toSet();
      expect(idSet.length, equals(151));
    });
  });

  group('Module E: Attachment Metadata Parsing & Multi-Attachment Presentation', () {
    test('MessageAttachment correctly parses REST, sync, and download payloads', () {
      final restJson = {
        'id': 'att-uuid-1',
        'mediaAssetId': 'asset-uuid-1',
        'createdAt': '2026-11-27T10:00:00Z',
      };
      final attRest = MessageAttachment.fromJson(restJson);
      expect(attRest.id, equals('att-uuid-1'));
      expect(attRest.mediaAssetId, equals('asset-uuid-1'));
      expect(attRest.fileName, equals('Attachment'));

      final syncJson = {
        'id': 'att-uuid-2',
        'mediaAssetId': 'asset-uuid-2',
        'fileName': 'campaign_brief.pdf',
        'fileSize': 1048576,
        'mimeType': 'application/pdf',
      };
      final attSync = MessageAttachment.fromJson(syncJson);
      expect(attSync.fileName, equals('campaign_brief.pdf'));
      expect(attSync.fileSize, equals('1.0 MB'));
      expect(attSync.type, equals(AttachmentType.document));

      final imageJson = {
        'id': 'att-uuid-3',
        'fileName': 'moodboard.png',
        'fileSize': 512000,
        'mimeType': 'image/png',
        'downloadUrl': 'https://storage.creatorconnect.com/moodboard.png',
      };
      final attImage = MessageAttachment.fromJson(imageJson);
      expect(attImage.type, equals(AttachmentType.image));
      expect(attImage.url, contains('storage.creatorconnect.com'));
    });

    test('Live attachment event with attachmentCount hydrates from REST history', () async {
      final fakeRepo = FakeChatRepository(
        threadMessages: [
          ChatMessage(
            id: 'msg-live-1',
            conversationId: 'conv-att-1',
            senderId: 'peer-1',
            sequence: '88',
            senderName: 'Peer',
            isMe: false,
            text: 'Here are the deliverables',
            timestamp: DateTime.now(),
            attachments: const [
              MessageAttachment(
                id: 'att-hydrated-1',
                mediaAssetId: 'asset-1',
                type: AttachmentType.document,
                fileName: 'Deliverables.pdf',
                fileSize: '2.5 MB',
                url: 'https://cdn.example.com/del.pdf',
              ),
            ],
          ),
        ],
      );
      final fakeSocket = FakeChatSocketService();
      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-att-1');

      // Live event emitted by socket outbox dispatcher with attachmentCount only
      fakeSocket.emitTestMessageCreated({
        'id': 'msg-live-1',
        'conversationId': 'conv-att-1',
        'senderId': 'peer-1',
        'sequence': '88',
        'clientMessageId': 'client-live-1',
        'content': 'Here are the deliverables',
        'attachmentCount': 1,
        'createdAt': '2026-11-27T10:05:00Z',
      });

      // Allow microtask / hydration future to resolve
      await Future.delayed(const Duration(milliseconds: 50));

      final msg = notifier.state.messages.firstWhere((m) => m.id == 'msg-live-1');
      expect(msg.attachments.length, equals(1));
      expect(msg.attachments.first.fileName, equals('Deliverables.pdf'));
    });

    testWidgets('Renders single and multiple attachments properly in message bubble', (tester) async {
      final multiAttMsg = ChatMessage(
        id: 'msg-multi',
        conversationId: 'conv-1',
        senderId: 'user-1',
        sequence: '10',
        senderName: 'You',
        isMe: true,
        text: 'Two project files attached',
        timestamp: DateTime.now(),
        attachments: const [
          MessageAttachment(
            id: 'att-1',
            type: AttachmentType.document,
            fileName: 'Brand_Guidelines.pdf',
            fileSize: '1.4 MB',
            url: '',
          ),
          MessageAttachment(
            id: 'att-2',
            type: AttachmentType.video,
            fileName: 'Promo_Draft.mp4',
            fileSize: '12.8 MB',
            url: '',
          ),
        ],
      );

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: MessageBubbleWidget(message: multiAttMsg),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Brand_Guidelines.pdf'), findsOneWidget);
      expect(find.text('Promo_Draft.mp4'), findsOneWidget);
      expect(find.text('Two project files attached'), findsOneWidget);
    });
  });

  group('Module E: E01/E02 Header, Search, Plus Button, and Quarantine Layout', () {
    testWidgets('Header search opens, focuses, clears, closes, and restores unfiltered list', (tester) async {
      final fakeRepo = FakeChatRepository(
        primaryList: [
          ConversationItem(
            id: 'conv-1',
            peerId: 'peer-1',
            peerName: 'Zara India',
            peerHandle: '@zaraindia',
            peerRole: 'BRAND',
            peerAvatar: '',
            lastMessage: 'We reviewed your portfolio...',
            lastMessageTime: '10:42 AM',
            unreadCount: 2,
          ),
          ConversationItem(
            id: 'conv-2',
            peerId: 'peer-2',
            peerName: 'Kabir Sen',
            peerHandle: '@kabir',
            peerRole: 'CREATOR',
            peerAvatar: '',
            lastMessage: 'Draft edit v2 is rendering...',
            lastMessageTime: '9:15 AM',
            unreadCount: 0,
          ),
        ],
      );
      final fakeSocket = FakeChatSocketService();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            chatRepositoryProvider.overrideWithValue(fakeRepo),
            chatSocketServiceProvider.overrideWithValue(fakeSocket),
          ],
          child: const MaterialApp(
            home: E01ConversationsListScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Normal header
      expect(find.text('Messages'), findsOneWidget);
      expect(find.byKey(const Key('header-search-btn')), findsOneWidget);
      expect(find.byKey(const Key('header-plus-btn')), findsOneWidget);
      expect(find.text('Zara India'), findsOneWidget);
      expect(find.text('Kabir Sen'), findsOneWidget);

      // Open Search
      await tester.tap(find.byKey(const Key('header-search-btn')));
      await tester.pumpAndSettle();

      expect(find.byKey(const Key('inbox-search-field')), findsOneWidget);
      expect(find.byKey(const Key('inbox-search-cancel-btn')), findsOneWidget);

      // Type search query
      await tester.enterText(find.byKey(const Key('inbox-search-field')), 'Zara');
      await tester.pump(const Duration(milliseconds: 350));
      await tester.pumpAndSettle();

      // Clear button tap
      expect(find.byKey(const Key('inbox-search-clear-btn')), findsOneWidget);
      await tester.tap(find.byKey(const Key('inbox-search-clear-btn')));
      await tester.pumpAndSettle();

      // Close / Cancel search
      await tester.tap(find.byKey(const Key('inbox-search-cancel-btn')));
      await tester.pumpAndSettle();

      // Restored normal header
      expect(find.text('Messages'), findsOneWidget);
      expect(find.byKey(const Key('header-search-btn')), findsOneWidget);
    });

    testWidgets('Empty search state displays helpful recovery CTA when query matches nothing', (tester) async {
      final fakeRepo = FakeChatRepository(
        primaryList: [],
      );
      final fakeSocket = FakeChatSocketService();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            chatRepositoryProvider.overrideWithValue(fakeRepo),
            chatSocketServiceProvider.overrideWithValue(fakeSocket),
          ],
          child: const MaterialApp(
            home: E01ConversationsListScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Open Search and type non-existent name
      await tester.tap(find.byKey(const Key('header-search-btn')));
      await tester.pumpAndSettle();

      await tester.enterText(find.byKey(const Key('inbox-search-field')), 'NonExistentPeer');
      await tester.pump(const Duration(milliseconds: 350));
      await tester.pumpAndSettle();

      expect(find.text('No conversations found'), findsOneWidget);
      expect(find.text('Clear Search'), findsOneWidget);

      // Tap clear search
      await tester.tap(find.text('Clear Search'));
      await tester.pumpAndSettle();

      expect(find.text('Messages'), findsOneWidget);
    });

    testWidgets('Plus button opens recipient picker and strictly blocks self-targeting', (tester) async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            chatRepositoryProvider.overrideWithValue(fakeRepo),
            chatSocketServiceProvider.overrideWithValue(fakeSocket),
          ],
          child: const MaterialApp(
            home: E01ConversationsListScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Tap header plus button
      await tester.tap(find.byKey(const Key('header-plus-btn')));
      await tester.pumpAndSettle();

      expect(find.text('New Message Request'), findsOneWidget);
      expect(find.byKey(const Key('recipient-picker-field')), findsOneWidget);

      // Type query to search collaborators
      await tester.enterText(find.byKey(const Key('recipient-picker-field')), 'Pooja');
      await tester.pump(const Duration(milliseconds: 350));
      for (int i = 0; i < 5; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }

      expect(find.text('Pooja Brand Rep'), findsOneWidget);
      expect(find.text('BRAND'), findsOneWidget);
      expect(find.text('Request'), findsOneWidget);

      // Current user is blocked / not in result list
      expect(find.text('Current User'), findsNothing);
    });

    testWidgets('Primary and Requests pill tabs switch view, showing banner and subtabs', (tester) async {
      final fakeRepo = FakeChatRepository(
        primaryList: [
          ConversationItem(
            id: 'conv-1',
            peerId: 'peer-1',
            peerName: 'Zara India',
            peerHandle: '@zaraindia',
            peerRole: 'BRAND',
            peerAvatar: 'https://example.com/zara.png',
            lastMessage: 'Hello!',
            lastMessageTime: '10:42 AM',
            unreadCount: 2,
          ),
        ],
        requestList: [
          ConversationItem(
            id: 'req-1',
            peerId: 'peer-2',
            peerName: 'Ananya Sen',
            peerHandle: '@ananya',
            peerRole: 'Fashion Creator',
            peerAvatar: 'https://example.com/ananya.png',
            lastMessage: 'Collab inquiry',
            lastMessageTime: '2h ago',
            isRequest: true,
            isAccepted: false,
          ),
        ],
      );
      final fakeSocket = FakeChatSocketService();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            chatRepositoryProvider.overrideWithValue(fakeRepo),
            chatSocketServiceProvider.overrideWithValue(fakeSocket),
          ],
          child: const MaterialApp(
            home: E01ConversationsListScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Primary'), findsOneWidget);
      expect(find.text('Requests'), findsOneWidget);
      expect(find.text('Zara India'), findsOneWidget);

      // Tap Requests tab
      await tester.tap(find.text('Requests'));
      await tester.pumpAndSettle();

      // Explanatory banner appears
      expect(find.textContaining('Message Requests: People you aren\'t connected with'), findsOneWidget);
      expect(find.textContaining('Received (1)'), findsOneWidget);
      expect(find.textContaining('Sent (0)'), findsOneWidget);
      expect(find.text('Ananya Sen'), findsOneWidget);
      expect(find.text('Accept & Chat'), findsOneWidget);
      expect(find.text('Decline'), findsOneWidget);
    });
  });

  group('Module E: Two-Client Message Delivery & Socket Synchronization', () {
    test('Two-client message flow: sender sends, backend acknowledges, recipient receives message:created', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();

      // Client A (Sender)
      final clientASender = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-two-client');
      await clientASender.sendMessage('Hello from Client A');

      // Sender thread has 1 sent message, marked isMe: true
      expect(clientASender.state.messages.length, equals(1));
      expect(clientASender.state.messages.first.text, equals('Hello from Client A'));
      expect(clientASender.state.messages.first.isMe, isTrue);
      expect(clientASender.state.messages.first.status, equals(MessageStatus.sent));

      // Client B (Recipient) receives the authoritative outbox broadcast
      final clientBRecipient = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-two-client');
      fakeSocket.emitTestMessageCreated({
        'id': 'msg-ack-1',
        'conversationId': 'conv-two-client',
        'senderId': 'client-a-id',
        'sequence': '101',
        'clientMessageId': clientASender.state.messages.first.clientMessageId,
        'content': 'Hello from Client A',
        'createdAt': '2026-11-27T10:10:00Z',
      });
      await Future.delayed(const Duration(milliseconds: 50));

      // Recipient thread processes message: isMe: false, text intact
      expect(clientBRecipient.state.messages.length, equals(1));
      expect(clientBRecipient.state.messages.first.text, equals('Hello from Client A'));
      expect(clientBRecipient.state.messages.first.isMe, isFalse);
      expect(clientBRecipient.state.messages.first.sequence, equals('101'));
    });

    test('Interleaved message sequences from multiple senders sort canonically by BigInt sequence', () {
      final m1 = ChatMessage(id: '1', conversationId: 'c1', senderId: 'u1', sequence: '10', senderName: 'A', isMe: true, text: 'M1', timestamp: DateTime.now());
      final m2 = ChatMessage(id: '2', conversationId: 'c1', senderId: 'u2', sequence: '100', senderName: 'B', isMe: false, text: 'M2', timestamp: DateTime.now());
      final m3 = ChatMessage(id: '3', conversationId: 'c1', senderId: 'u1', sequence: '2', senderName: 'A', isMe: true, text: 'M3', timestamp: DateTime.now());
      final m4 = ChatMessage(id: '4', conversationId: 'c1', senderId: 'u2', sequence: '20', senderName: 'B', isMe: false, text: 'M4', timestamp: DateTime.now());

      final list = [m1, m2, m3, m4];
      list.sort(ChatMessage.compareMessages);

      // Order should be 2, 10, 20, 100
      expect(list.map((m) => m.sequence).toList(), equals(['2', '10', '20', '100']));
    });

    test('Duplicate live event reconciles in place without duplicate bubbles', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-dedup');

      fakeSocket.emitTestMessageCreated({
        'id': 'msg-dup-1',
        'conversationId': 'conv-dedup',
        'senderId': 'peer-1',
        'sequence': '200',
        'clientMessageId': 'client-dup-1',
        'content': 'First arrival',
        'createdAt': '2026-11-27T10:12:00Z',
      });
      await Future.delayed(const Duration(milliseconds: 50));

      expect(notifier.state.messages.length, equals(1));

      // Duplicate event arrives (e.g. outbox retry or multiple socket rooms)
      fakeSocket.emitTestMessageCreated({
        'id': 'msg-dup-1',
        'conversationId': 'conv-dedup',
        'senderId': 'peer-1',
        'sequence': '200',
        'clientMessageId': 'client-dup-1',
        'content': 'First arrival',
        'createdAt': '2026-11-27T10:12:00Z',
      });
      await Future.delayed(const Duration(milliseconds: 50));

      // Still exactly 1 message
      expect(notifier.state.messages.length, equals(1));
    });

    test('Send failure preserves message in pending status for retry', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      fakeSocket.onSendMessageHandler = ({required conversationId, required clientMessageId, required content, mediaAssetIds}) {
        throw Exception('Socket transport failure');
      };

      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-fail');
      await notifier.sendMessage('Retryable message');

      expect(notifier.state.messages.length, equals(1));
      expect(notifier.state.messages.first.status, equals(MessageStatus.pending));
    });
  });

  group('Module E: Ephemeral Typing Indicator', () {
    test('Peer typing start and stop updates isTyping without creating message bubbles, and auto-clears on timeout', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-typing');

      expect(notifier.state.isTyping, isFalse);
      expect(notifier.state.messages, isEmpty);

      // Peer starts typing
      fakeSocket.emitTestTyping({
        'conversationId': 'conv-typing',
        'userId': 'peer-1',
        'isTyping': true,
      });
      await Future.delayed(const Duration(milliseconds: 50));

      expect(notifier.state.isTyping, isTrue);
      // Typing does not add fake message
      expect(notifier.state.messages, isEmpty);

      // Peer stops typing
      fakeSocket.emitTestTyping({
        'conversationId': 'conv-typing',
        'userId': 'peer-1',
        'isTyping': false,
      });
      await Future.delayed(const Duration(milliseconds: 50));

      expect(notifier.state.isTyping, isFalse);
    });

    test('Own typing events are ignored by thread state', () {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-typing');

      // Own typing event emitted from another device
      fakeSocket.emitTestTyping({
        'conversationId': 'conv-typing',
        'userId': '', // matches default currentUserId
        'isTyping': true,
      });

      // Ignored
      expect(notifier.state.isTyping, isFalse);
    });
  });

  group('Module E: 0019/0020 Upgraded Contracts, Receipts, Presence & Block Isolation', () {
    test('ChatMessage separates content EDITED status from delivery READ status', () {
      final msg = ChatMessage.fromJson({
        'id': 'm-edit-1',
        'conversationId': 'c-1',
        'senderId': 'me-1',
        'sequence': '12',
        'clientMessageId': 'cid-12',
        'content': 'Updated proposal',
        'status': 'EDITED',
        'deliveryStatus': 'READ',
        'createdAt': '2026-12-20T06:00:00Z',
        'updatedAt': '2026-12-20T06:01:00Z',
      }, currentUserId: 'me-1');

      expect(msg.isMe, isTrue);
      expect(msg.isEdited, isTrue);
      expect(msg.status, equals(MessageStatus.read));
    });

    test('ConversationItem parses 0019 requestStatus, lastMessagePreview, peerPresence, and participants', () {
      final conv = ConversationItem.fromJson({
        'id': 'conv-0019',
        'requestStatus': 'REQUEST_PENDING',
        'initiatedById': 'user-a',
        'requestMessageCount': 1,
        'lastMessagePreview': 'Sent a photo',
        'lastMessageAt': '2026-12-20T07:00:00Z',
        'lastMessageSenderId': 'user-a',
        'currentSequence': '1',
        'unreadCount': 1,
        'peerPresence': {
          'userId': 'user-b',
          'isOnline': true,
          'lastSeenAt': null,
        },
        'participants': [
          {
            'userId': 'user-a',
            'lastReadSequence': '1',
            'profile': {'displayName': 'Sender Self', 'role': 'BRAND'},
          },
          {
            'userId': 'user-b',
            'lastReadSequence': '0',
            'profile': {
              'displayName': 'Riya Creator',
              'role': 'CREATOR',
              'isVerified': true,
            },
          },
        ],
      }, currentUserId: 'user-a');

      expect(conv.peerId, equals('user-b'));
      expect(conv.peerName, equals('Riya Creator'));
      expect(conv.isOnline, isTrue);
      expect(conv.lastMessage, equals('Sent a photo'));
      expect(conv.requestStatus, equals(ConversationRequestStatus.requestPending));
      expect(conv.isPendingRequest, isTrue);
      expect(conv.isInitiatedBy('user-a'), isTrue);
      expect(conv.requestMessageCount, equals(1));
    });

    test('Presence updates online badge without reordering inbox conversations', () async {
      final now = DateTime.now();
      final fakeRepo = FakeChatRepository(
        primaryList: [
          ConversationItem(
            id: 'conv-top',
            peerId: 'peer-top',
            peerName: 'Top Peer',
            peerHandle: '@top',
            peerRole: 'CREATOR',
            peerAvatar: '',
            lastMessage: 'Newest msg',
            lastMessageTime: '1m ago',
            lastMessageAt: now,
          ),
          ConversationItem(
            id: 'conv-second',
            peerId: 'peer-second',
            peerName: 'Second Peer',
            peerHandle: '@second',
            peerRole: 'BRAND',
            peerAvatar: '',
            lastMessage: 'Older msg',
            lastMessageTime: '10m ago',
            lastMessageAt: now.subtract(const Duration(minutes: 10)),
          ),
        ],
      );
      final fakeSocket = FakeChatSocketService();
      final notifier = ConversationsNotifier(fakeRepo, fakeSocket);
      await Future.delayed(const Duration(milliseconds: 50));

      expect(notifier.state.primaryConversations.map((c) => c.id).toList(),
          equals(['conv-top', 'conv-second']));

      fakeSocket.emitTestPresenceUpdated({
        'userId': 'peer-second',
        'isOnline': true,
        'lastSeenAt': null,
      });
      await Future.delayed(const Duration(milliseconds: 30));

      // Still ordered by lastMessageAt, only online flag updated on peer-second
      expect(notifier.state.primaryConversations.map((c) => c.id).toList(),
          equals(['conv-top', 'conv-second']));
      expect(notifier.state.primaryConversations[1].isOnline, isTrue);
    });

    test('conversation:request_updated moves accepted request to Primary and conversation:blocked evicts thread', () async {
      final fakeRepo = FakeChatRepository(
        requestList: [
          ConversationItem(
            id: 'conv-req-live',
            peerId: 'peer-live',
            peerName: 'Live Sender',
            peerHandle: '@live',
            peerRole: 'CREATOR',
            peerAvatar: '',
            lastMessage: 'Hey there!',
            lastMessageTime: 'Just now',
            requestStatus: ConversationRequestStatus.requestPending,
            initiatedById: 'peer-live',
            requestMessageCount: 1,
            isRequest: true,
            isAccepted: false,
          ),
        ],
      );
      final fakeSocket = FakeChatSocketService();
      final notifier = ConversationsNotifier(fakeRepo, fakeSocket);
      await Future.delayed(const Duration(milliseconds: 50));

      expect(notifier.state.requestConversations.length, equals(1));
      expect(notifier.state.primaryConversations.length, equals(0));

      fakeSocket.emitTestRequestUpdated({
        'conversationId': 'conv-req-live',
        'requestStatus': 'ACCEPTED',
      });
      await Future.delayed(const Duration(milliseconds: 30));

      expect(notifier.state.requestConversations.length, equals(0));
      expect(notifier.state.primaryConversations.length, equals(1));
      expect(notifier.state.primaryConversations.first.isPendingRequest, isFalse);

      fakeSocket.emitTestConversationBlocked({
        'conversationId': 'conv-req-live',
      });
      await Future.delayed(const Duration(milliseconds: 30));

      expect(notifier.state.primaryConversations, isEmpty);
    });

    test('Initiator 1-message pending cap & CHAT_REQUEST_PENDING locks composer cleanly', () async {
      SharedPreferences.setMockInitialValues({'cc_authenticated_user_id': 'me-1'});
      const pendingConv = ConversationItem(
        id: 'conv-cap-1',
        peerId: 'peer-1',
        peerName: 'Brand',
        peerHandle: '@brand',
        peerRole: 'BRAND',
        peerAvatar: '',
        lastMessage: 'First note',
        lastMessageTime: 'Just now',
        requestStatus: ConversationRequestStatus.requestPending,
        initiatedById: 'me-1',
        requestMessageCount: 0,
        isRequest: true,
        isAccepted: false,
      );
      final fakeRepo = FakeChatRepository(primaryList: [pendingConv])
        ..nextSendError = const ChatApiException(
          statusCode: 403,
          code: 'CHAT_REQUEST_PENDING',
          message: 'Wait for recipient to accept.',
        );
      final fakeSocket = FakeChatSocketService();
      fakeSocket.onSendMessageHandler = ({
        required conversationId,
        required clientMessageId,
        required content,
        mediaAssetIds,
      }) => null;

      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-cap-1');
      await Future.delayed(const Duration(milliseconds: 30));
      expect(notifier.state.isRequestInitiator, isTrue);
      expect(notifier.state.isComposerLocked, isFalse);

      await notifier.sendMessage('Second note');

      expect(notifier.state.messages, isEmpty);
      expect(notifier.state.conversation?.requestMessageCount, equals(1));
      expect(notifier.state.isInitiatorWaitingAcceptance, isTrue);
      expect(notifier.state.isComposerLocked, isTrue);
      expect(notifier.state.errorMessage, contains('Wait for recipient'));
      SharedPreferences.setMockInitialValues({});
    });

    test('retryMessage reuses identical clientMessageId for idempotency', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      var shouldFail = true;
      fakeSocket.onSendMessageHandler = ({
        required conversationId,
        required clientMessageId,
        required content,
        mediaAssetIds,
      }) {
        if (shouldFail) throw Exception('Offline');
        return null;
      };

      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-retry-1');
      await notifier.sendMessage('Retry payload');
      expect(notifier.state.messages.length, equals(1));
      final originalCid = notifier.state.messages.first.clientMessageId;
      expect(notifier.state.messages.first.status, equals(MessageStatus.pending));

      shouldFail = false;
      await notifier.retryMessage(notifier.state.messages.first);
      expect(fakeRepo.sentClientMessageIds, equals([originalCid]));
      expect(notifier.state.messages.length, equals(1));
      expect(notifier.state.messages.first.status, equals(MessageStatus.sent));
    });

    test('reportMessage forwards MESSAGE targetType, conversationId, and blockUser', () async {
      final fakeRepo = FakeChatRepository();
      final fakeSocket = FakeChatSocketService();
      final notifier = ChatThreadNotifier(fakeRepo, fakeSocket, 'conv-rep-1');
      notifier.setInitialConversation(
        const ConversationItem(
          id: 'conv-rep-1',
          peerId: 'peer-rep',
          peerName: 'Abuser',
          peerHandle: '@abuser',
          peerRole: 'CREATOR',
          peerAvatar: '',
          lastMessage: 'Spam link',
          lastMessageTime: 'Now',
        ),
      );

      await notifier.reportMessage(
        'msg-bad-1',
        'Off-platform payment soliciting',
        details: 'Asked to pay via WhatsApp outside escrow.',
        blockUser: true,
      );

      expect(fakeRepo.reportCallCount, equals(1));
      expect(fakeRepo.lastReportTargetType, equals('MESSAGE'));
      expect(fakeRepo.lastReportConversationId, equals('conv-rep-1'));
      expect(fakeRepo.lastReportBlockUser, isTrue);
      expect(notifier.state.conversation?.isBlocked, isTrue);
    });

    test('ChatLocalDataSource isolates cached messages by userId and clears on logout', () async {
      final local = ChatLocalDataSource();
      await local.clearAllCaches();
      final msgA = ChatMessage(
        id: 'm-a',
        conversationId: 'conv-shared',
        senderId: 'user-a',
        sequence: '1',
        senderName: 'A',
        isMe: true,
        text: 'Private A',
        timestamp: DateTime.now(),
      );

      await local.saveCachedMessages('conv-shared', [msgA], userId: 'user-a');
      expect((await local.getCachedMessages('conv-shared', userId: 'user-a'))?.length, equals(1));
      expect(await local.getCachedMessages('conv-shared', userId: 'user-b'), isNull);

      await local.clearAllCaches();
      expect(await local.getCachedMessages('conv-shared', userId: 'user-a'), isNull);
    });

    test('UTC ISO chat timestamps convert to device local time consistently', () {
      const utcIso = '2026-12-30T15:34:00.000Z';
      final expectedLocal = DateTime.parse(utcIso).toLocal();

      final msg = ChatMessage.fromJson({
        'id': 'm-tz-1',
        'conversationId': 'c-tz-1',
        'senderId': 'u-peer',
        'content': 'Testing timezone conversion',
        'createdAt': utcIso,
        'updatedAt': '2026-12-30T15:35:00',
      }, currentUserId: 'u-me');

      expect(msg.timestamp.isUtc, isFalse);
      expect(msg.timestamp.hour, equals(expectedLocal.hour));
      expect(msg.timestamp.minute, equals(expectedLocal.minute));
      expect(msg.updatedAt?.isUtc, isFalse);
      expect(
        msg.updatedAt?.hour,
        equals(DateTime.parse('2026-12-30T15:35:00Z').toLocal().hour),
      );

      final conv = ConversationItem.fromJson({
        'id': 'c-tz-1',
        'lastMessageAt': utcIso,
        'lastSeenAt': utcIso,
        'respondedAt': utcIso,
      }, currentUserId: 'u-me');
      expect(conv.lastMessageAt?.isUtc, isFalse);
      expect(conv.lastMessageAt?.hour, equals(expectedLocal.hour));
      expect(conv.lastSeenAt?.isUtc, isFalse);
      expect(conv.respondedAt?.isUtc, isFalse);

      final presence = PeerPresence.fromJson({
        'userId': 'u-peer',
        'isOnline': false,
        'lastSeenAt': utcIso,
      });
      expect(presence.lastSeenAt?.isUtc, isFalse);
      expect(presence.lastSeenAt?.minute, equals(expectedLocal.minute));
    });
  });
}
