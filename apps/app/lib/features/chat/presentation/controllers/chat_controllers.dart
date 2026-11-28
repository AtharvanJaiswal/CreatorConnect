import 'dart:async';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../domain/entities/chat_entities.dart';
import '../../domain/repositories/chat_repository.dart';
import '../../data/repositories/chat_repository_impl.dart';
import '../../data/datasources/chat_socket_service.dart';

String _generateUuidV4() {
  final rng = Random();
  final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // RFC 4122 version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}

final chatRepositoryProvider = Provider<ChatRepository>((ref) {
  return ChatRepositoryImpl();
});

// -----------------------------------------------------------------------------
// 1. Conversations Inbox Notifier (E01, E02, E03)
// -----------------------------------------------------------------------------

class ConversationsState {
  final List<ConversationItem> primaryConversations;
  final List<ConversationItem> requestConversations;
  final List<MessageRequestItem> outgoingRequests;
  final ChatTab activeTab;
  final bool isLoading;
  final String? searchQuery;
  final String? errorMessage;

  const ConversationsState({
    this.primaryConversations = const [],
    this.requestConversations = const [],
    this.outgoingRequests = const [],
    this.activeTab = ChatTab.primary,
    this.isLoading = false,
    this.searchQuery,
    this.errorMessage,
  });

  List<ConversationItem> get activeItems => activeTab == ChatTab.primary
      ? primaryConversations
      : requestConversations;

  int get primaryUnreadCount {
    int total = 0;
    for (final c in primaryConversations) {
      total += c.unreadCount;
    }
    return total;
  }

  ConversationsState copyWith({
    List<ConversationItem>? primaryConversations,
    List<ConversationItem>? requestConversations,
    List<MessageRequestItem>? outgoingRequests,
    ChatTab? activeTab,
    bool? isLoading,
    String? searchQuery,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ConversationsState(
      primaryConversations: primaryConversations ?? this.primaryConversations,
      requestConversations: requestConversations ?? this.requestConversations,
      outgoingRequests: outgoingRequests ?? this.outgoingRequests,
      activeTab: activeTab ?? this.activeTab,
      isLoading: isLoading ?? this.isLoading,
      searchQuery: searchQuery ?? this.searchQuery,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ConversationsNotifier extends StateNotifier<ConversationsState> {
  final ChatRepository _repo;
  final ChatSocketService _socketService;
  StreamSubscription? _requestEventsSub;
  StreamSubscription? _messageCreatedSub;

  ConversationsNotifier(this._repo, this._socketService)
    : super(const ConversationsState()) {
    _initSocketAndLoad();
  }

  Future<void> _initSocketAndLoad() async {
    // 1. Authenticate socket connection
    try {
      final token = Supabase.instance.client.auth.currentSession?.accessToken;
      if (token != null && token.isNotEmpty) {
        _socketService.connect(token: token);
      }
    } catch (_) {}

    // 2. Listen to real-time message request lifecycle events
    _requestEventsSub = _socketService.onMessageRequestEvent.listen((_) {
      loadInbox();
    });

    // 3. Listen to incoming messages across conversations to refresh inbox preview & unread counts
    _messageCreatedSub = _socketService.onMessageCreated.listen((_) {
      loadInbox();
    });

    await loadInbox();
  }

  @override
  void dispose() {
    _requestEventsSub?.cancel();
    _messageCreatedSub?.cancel();
    super.dispose();
  }

  Future<void> loadInbox() async {
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final primary = await _repo.getConversations(
        tab: ChatTab.primary,
        query: state.searchQuery,
      );
      final requests = await _repo.getConversations(
        tab: ChatTab.requests,
        query: state.searchQuery,
      );
      List<MessageRequestItem> outgoing = [];
      try {
        outgoing = await _repo.getMessageRequests(
          direction: 'outgoing',
          status: 'PENDING',
        );
      } catch (_) {}

      state = state.copyWith(
        primaryConversations: primary,
        requestConversations: requests,
        outgoingRequests: outgoing,
        isLoading: false,
        clearError: true,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage:
            'Unable to connect to messaging server: ${e.toString().split('\n').first}',
      );
    }
  }

  void setTab(ChatTab tab) {
    state = state.copyWith(activeTab: tab);
  }

  void setSearchQuery(String? query) {
    state = state.copyWith(searchQuery: query);
    loadInbox();
  }

  Future<String> acceptRequest(String requestId) async {
    final newConversationId = await _repo.acceptRequest(requestId);
    await loadInbox();
    return newConversationId;
  }

  Future<void> declineRequest(String requestId, {String? reason}) async {
    await _repo.declineRequest(requestId, reason: reason);
    await loadInbox();
  }

  Future<void> cancelRequest(String requestId) async {
    await _repo.cancelMessageRequest(requestId);
    await loadInbox();
  }

  Future<void> refresh() => loadInbox();

  Future<List<Map<String, dynamic>>> searchRecipients(String query) async {
    return _repo.searchRecipients(query);
  }

  Future<MessageRequestItem> getRequestDetails(String requestId) async {
    return _repo.getRequestDetails(requestId);
  }

  Future<MessageRequestItem> sendIntroductoryRequest({
    required String recipientId,
    required String initialMessage,
  }) async {
    if (recipientId.trim().isEmpty) {
      throw ArgumentError('Recipient ID cannot be empty.');
    }

    // Anti-Self-Messaging client guard
    String currentUserId = '';
    try {
      currentUserId = await AuthLocalDataSource().getCurrentUserId() ?? '';
    } catch (_) {}
    if (currentUserId.isEmpty) {
      try {
        currentUserId = Supabase.instance.client.auth.currentUser?.id ?? '';
      } catch (_) {}
    }
    if (currentUserId.isNotEmpty && recipientId == currentUserId) {
      throw ArgumentError('Self-messaging is strictly prohibited.');
    }

    final result = await _repo.createMessageRequest(
      recipientId: recipientId,
      initialMessage: initialMessage,
    );
    await loadInbox();
    return result;
  }
}

final conversationsProvider =
    StateNotifierProvider<ConversationsNotifier, ConversationsState>((ref) {
      final repo = ref.watch(chatRepositoryProvider);
      final socketService = ref.watch(chatSocketServiceProvider);
      return ConversationsNotifier(repo, socketService);
    });

// -----------------------------------------------------------------------------
// 2. Chat Thread Notifier (E04, E05, E06) with Real-Time Socket.IO
// -----------------------------------------------------------------------------

class ChatThreadState {
  final String activeConversationId;
  final String? activeRequestId;
  final bool isPendingRequest;
  final MessageRequestItem? requestDetails;
  final ConversationItem? conversation;
  final List<ChatMessage> messages;
  final bool isLoading;
  final bool isTyping;
  final String? errorMessage;

  const ChatThreadState({
    this.activeConversationId = '',
    this.activeRequestId,
    this.isPendingRequest = false,
    this.requestDetails,
    this.conversation,
    this.messages = const [],
    this.isLoading = false,
    this.isTyping = false,
    this.errorMessage,
  });

  ChatThreadState copyWith({
    String? activeConversationId,
    String? activeRequestId,
    bool? isPendingRequest,
    MessageRequestItem? requestDetails,
    ConversationItem? conversation,
    List<ChatMessage>? messages,
    bool? isLoading,
    bool? isTyping,
    String? errorMessage,
    bool clearError = false,
    bool clearRequestId = false,
  }) {
    return ChatThreadState(
      activeConversationId: activeConversationId ?? this.activeConversationId,
      activeRequestId: clearRequestId ? null : (activeRequestId ?? this.activeRequestId),
      isPendingRequest: isPendingRequest ?? this.isPendingRequest,
      requestDetails: requestDetails ?? this.requestDetails,
      conversation: conversation ?? this.conversation,
      messages: messages ?? this.messages,
      isLoading: isLoading ?? this.isLoading,
      isTyping: isTyping ?? this.isTyping,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ChatThreadNotifier extends StateNotifier<ChatThreadState> {
  final ChatRepository _repo;
  final ChatSocketService _socketService;
  String? _conversationId;
  String? _requestId;
  bool _isPendingRequest = false;
  String _currentUserId = '';
  int _syncGeneration = 0;

  final List<StreamSubscription> _subscriptions = [];
  Timer? _typingTimer;

  ChatThreadNotifier(
    this._repo,
    this._socketService,
    String id, {
    bool isRequest = false,
  })  : _conversationId = isRequest ? null : id,
        _requestId = isRequest ? id : null,
        _isPendingRequest = isRequest,
        super(ChatThreadState(
          activeConversationId: isRequest ? '' : id,
          activeRequestId: isRequest ? id : null,
          isPendingRequest: isRequest,
        )) {
    if (!isRequest && id.isNotEmpty) {
      _registerSocketListeners();
      _init();
    }
  }

  @override
  void dispose() {
    _typingTimer?.cancel();
    for (final sub in _subscriptions) {
      sub.cancel();
    }
    _subscriptions.clear();
    final convId = _conversationId;
    if (convId != null && convId.isNotEmpty) {
      _socketService.leaveConversation(convId);
    }
    super.dispose();
  }

  Future<void> _resolveCurrentUserId() async {
    try {
      _currentUserId = await AuthLocalDataSource().getCurrentUserId() ?? '';
    } catch (_) {}
    if (_currentUserId.isEmpty) {
      try {
        _currentUserId = Supabase.instance.client.auth.currentUser?.id ?? '';
      } catch (_) {}
    }
  }

  Future<void> _init() async {
    final convId = _conversationId;
    if (_isPendingRequest || convId == null || convId.isEmpty) return;

    if (_subscriptions.isEmpty) {
      _registerSocketListeners();
    }

    await _resolveCurrentUserId();

    // 1. Ensure socket connected with valid auth token
    try {
      final token = Supabase.instance.client.auth.currentSession?.accessToken;
      if (token != null && token.isNotEmpty) {
        _socketService.connect(token: token);
      }
    } catch (_) {}

    // 2. Join conversation room
    await _socketService.joinConversation(convId);

    // 3. Register real-time stream handlers
    if (_subscriptions.isEmpty) {
      _registerSocketListeners();
    }

    // 4. Initial history load via authoritative REST endpoint
    await loadThread();
  }

  /// Initialize thread for an incoming pending message request (distinct from conversation).
  /// Strictly avoids calling conversation endpoints or joining room with request ID.
  Future<void> initRequest(String requestId, {ConversationItem? peer}) async {
    _isPendingRequest = true;
    _requestId = requestId;
    _conversationId = null;

    state = state.copyWith(
      activeConversationId: '',
      activeRequestId: requestId,
      isPendingRequest: true,
      conversation: peer ?? state.conversation,
      isLoading: true,
      clearError: true,
    );

    await _resolveCurrentUserId();

    try {
      final req = await _repo.getRequestDetails(requestId);
      final initialMsg = ChatMessage(
        id: 'req-${req.id}',
        conversationId: '',
        senderId: req.senderId,
        sequence: '1',
        senderName: req.senderName,
        senderAvatar: req.senderAvatar,
        isMe: false,
        text: req.initialMessage,
        timestamp: req.createdAt ?? DateTime.now(),
        status: MessageStatus.sent,
        isSecurityShielded: true,
      );

      final peerConv = peer ?? ConversationItem.fromMessageRequest(req);
      state = state.copyWith(
        activeConversationId: '',
        activeRequestId: requestId,
        isPendingRequest: true,
        requestDetails: req,
        conversation: peerConv,
        messages: [initialMsg],
        isLoading: false,
        clearError: true,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Failed to load request: ${e.toString().split('\n').first}',
      );
    }
  }

  void _registerSocketListeners() {
    // A. Message Created (from peer or server confirmation)
    _subscriptions.add(
      _socketService.onMessageCreated.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        if (convId != _conversationId) return;

        final newMsg = ChatMessage.fromJson(
          payload,
          currentUserId: _currentUserId,
          peerId: state.conversation?.peerId ?? '',
          peerName: state.conversation?.peerName ?? '',
          peerAvatar: state.conversation?.peerAvatar ?? '',
        );

        _reconcileMessage(newMsg);

        // If payload only contains attachmentCount, hydrate from REST history
        final attachmentCount = (payload['attachmentCount'] as num?)?.toInt() ?? 0;
        final rawAttachments = payload['attachments'];
        if ((rawAttachments == null || (rawAttachments is List && rawAttachments.isEmpty)) &&
            attachmentCount > 0) {
          _hydrateMessageAttachments(newMsg.id, newMsg.sequence);
        }

        // Acknowledge read & delivery if message from peer
        if (!newMsg.isMe && newMsg.sequence.isNotEmpty && _conversationId != null) {
          _socketService.markDelivered(_conversationId!, newMsg.sequence);
          _socketService.markRead(_conversationId!, newMsg.sequence);
        }
      }),
    );

    // B. Message Updated (edits)
    _subscriptions.add(
      _socketService.onMessageUpdated.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        if (convId != _conversationId) return;

        final messageId =
            payload['messageId']?.toString() ?? payload['id']?.toString();
        final content = payload['content']?.toString() ?? '';
        final rawUpdatedAt = payload['updatedAt'];
        final updatedAt = rawUpdatedAt != null
            ? DateTime.tryParse(rawUpdatedAt.toString())
            : DateTime.now();

        final updatedList = state.messages.map((m) {
          if (m.id == messageId) {
            return m.copyWith(
              text: content,
              status: MessageStatus.edited,
              updatedAt: updatedAt,
            );
          }
          return m;
        }).toList();

        state = state.copyWith(messages: updatedList);
      }),
    );

    // C. Message Deleted (soft delete)
    _subscriptions.add(
      _socketService.onMessageDeleted.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        if (convId != _conversationId) return;

        final messageId =
            payload['messageId']?.toString() ?? payload['id']?.toString();
        final rawDeletedAt = payload['deletedAt'];
        final deletedAt = rawDeletedAt != null
            ? DateTime.tryParse(rawDeletedAt.toString())
            : DateTime.now();

        final updatedList = state.messages.map((m) {
          if (m.id == messageId) {
            return m.copyWith(
              status: MessageStatus.deleted,
              deletedAt: deletedAt,
            );
          }
          return m;
        }).toList();

        state = state.copyWith(messages: updatedList);
      }),
    );

    // D. Delivery Receipts
    _subscriptions.add(
      _socketService.onMessageDelivered.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        if (convId != _conversationId) return;

        final seqStr = payload['sequence']?.toString() ?? '0';
        final targetSeq = BigInt.tryParse(seqStr) ?? BigInt.zero;
        if (targetSeq <= BigInt.zero) return;

        final updatedList = state.messages.map((m) {
          if (m.isMe &&
              m.status == MessageStatus.sent &&
              m.sequenceNumber <= targetSeq &&
              m.sequenceNumber > BigInt.zero) {
            return m.copyWith(status: MessageStatus.delivered);
          }
          return m;
        }).toList();

        state = state.copyWith(messages: updatedList);
      }),
    );

    // E. Read Receipts
    _subscriptions.add(
      _socketService.onMessageRead.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        if (convId != _conversationId) return;

        final seqStr = payload['sequence']?.toString() ?? '0';
        final targetSeq = BigInt.tryParse(seqStr) ?? BigInt.zero;
        if (targetSeq <= BigInt.zero) return;

        final updatedList = state.messages.map((m) {
          if (m.isMe &&
              m.status != MessageStatus.read &&
              m.sequenceNumber <= targetSeq &&
              m.sequenceNumber > BigInt.zero) {
            return m.copyWith(status: MessageStatus.read);
          }
          return m;
        }).toList();

        state = state.copyWith(messages: updatedList);
      }),
    );

    // F. Ephemeral Typing Indicator
    _subscriptions.add(
      _socketService.onTyping.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        final userId = payload['userId']?.toString();
        if (convId != _conversationId || userId == _currentUserId) return;

        final isTyping = payload['isTyping'] == true;
        state = state.copyWith(isTyping: isTyping);

        if (isTyping) {
          _typingTimer?.cancel();
          _typingTimer = Timer(const Duration(seconds: 4), () {
            if (mounted) state = state.copyWith(isTyping: false);
          });
        }
      }),
    );

    // G. Socket Reconnect: sync missed messages across arbitrary gaps
    _subscriptions.add(
      _socketService.onConnectionChange.listen((isConnected) async {
        final convId = _conversationId;
        if (isConnected && mounted && convId != null && convId.isNotEmpty && !_isPendingRequest) {
          await _socketService.joinConversation(convId);
          await _syncMissedMessages();
        }
      }),
    );
  }

  /// Paginates realtime sync across arbitrary gaps (up to 100 per call)
  /// until latestSequence is reached or empty batch. Merges by ID/clientMessageId without duplicates.
  Future<void> _syncMissedMessages() async {
    final convId = _conversationId;
    if (convId == null || convId.isEmpty || _isPendingRequest) return;

    final currentGen = ++_syncGeneration;
    var currentSince = _getHighestConfirmedSequence();
    bool complete = false;
    int batchCount = 0;
    const maxBatches = 50;

    try {
      while (!complete && batchCount < maxBatches) {
        batchCount++;
        final syncData = await _socketService.syncConversation(convId, currentSince.toString());

        // Guard against race conditions: conversation changed or reconnected again
        if (!mounted || _syncGeneration != currentGen || _conversationId != convId) {
          return;
        }

        if (syncData == null || syncData['messages'] is! List) {
          // Sync failed or returned unexpected payload -> fallback to authoritative REST history
          await loadThread();
          return;
        }

        final rawList = syncData['messages'] as List;
        if (rawList.isEmpty) {
          complete = true;
          break;
        }

        for (final item in rawList) {
          if (item is Map) {
            final msg = ChatMessage.fromJson(
              Map<String, dynamic>.from(item),
              currentUserId: _currentUserId,
              peerId: state.conversation?.peerId ?? '',
              peerName: state.conversation?.peerName ?? '',
              peerAvatar: state.conversation?.peerAvatar ?? '',
            );
            _reconcileMessage(msg);
          }
        }

        final batchLatestSeqStr = syncData['latestSequence']?.toString();
        final batchLatestSeq = batchLatestSeqStr != null ? BigInt.tryParse(batchLatestSeqStr) : null;

        if (batchLatestSeq != null && batchLatestSeq > currentSince) {
          currentSince = batchLatestSeq;
        } else {
          complete = true;
          break;
        }

        if (rawList.length < 100) {
          complete = true;
        }
      }

      if (!complete && batchCount >= maxBatches) {
        await loadThread();
      }
    } catch (_) {
      if (mounted && _syncGeneration == currentGen && _conversationId == convId) {
        await loadThread();
      }
    }
  }

  /// Hydrates full message attachments from authoritative REST history when live event only has attachmentCount
  Future<void> _hydrateMessageAttachments(String messageId, String sequence) async {
    final convId = _conversationId;
    if (convId == null || convId.isEmpty) return;

    try {
      final messages = await _repo.getMessages(
        convId,
        currentUserId: _currentUserId,
        peerId: state.conversation?.peerId,
        peerName: state.conversation?.peerName,
        peerAvatar: state.conversation?.peerAvatar,
      );

      final found = messages.firstWhere(
        (m) =>
            (messageId.isNotEmpty && m.id == messageId) ||
            (sequence.isNotEmpty && m.sequence == sequence),
        orElse: () => ChatMessage(
          id: '',
          conversationId: '',
          senderId: '',
          senderName: '',
          isMe: false,
          text: '',
          timestamp: DateTime.now(),
        ),
      );

      if (found.id.isNotEmpty && found.attachments.isNotEmpty) {
        _reconcileMessage(found);
      }
    } catch (_) {}
  }

  BigInt _getHighestConfirmedSequence() {
    BigInt maxSeq = BigInt.zero;
    for (final m in state.messages) {
      if (m.sequenceNumber > maxSeq) {
        maxSeq = m.sequenceNumber;
      }
    }
    return maxSeq;
  }

  void _reconcileMessage(ChatMessage incoming) {
    final currentList = List<ChatMessage>.from(state.messages);

    // Look for exact ID match or clientMessageId match
    final existingIndex = currentList.indexWhere((m) {
      if (m.id.isNotEmpty && m.id == incoming.id) return true;
      if (incoming.clientMessageId.isNotEmpty && m.clientMessageId.isNotEmpty) {
        return m.clientMessageId == incoming.clientMessageId;
      }
      return false;
    });

    if (existingIndex >= 0) {
      currentList[existingIndex] = incoming;
    } else {
      currentList.add(incoming);
    }

    // Deterministic canonical sort: ascending sequence (34 before 35)
    currentList.sort(ChatMessage.compareMessages);
    state = state.copyWith(messages: currentList);
  }

  void setInitialConversation(ConversationItem? conv) {
    if (conv != null && state.conversation == null) {
      state = state.copyWith(conversation: conv);
    }
  }

  Future<void> loadThread() async {
    final convId = _conversationId;
    if (_isPendingRequest || convId == null || convId.isEmpty) return;

    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final conv = await _repo.getConversation(convId);
      final msgs = await _repo.getMessages(
        convId,
        currentUserId: _currentUserId,
        peerId: conv?.peerId ?? state.conversation?.peerId,
        peerName: conv?.peerName ?? state.conversation?.peerName,
        peerAvatar: conv?.peerAvatar ?? state.conversation?.peerAvatar,
      );

      // Merge fetched history with any messages that arrived via live socket or optimistic sends for this conversation
      final merged = List<ChatMessage>.from(msgs);
      for (final existing in state.messages) {
        if (existing.conversationId.isNotEmpty &&
            existing.conversationId != convId) {
          continue;
        }
        if (existing.id.startsWith('req-')) {
          continue;
        }
        final alreadyPresent = merged.any((m) =>
            (m.id.isNotEmpty && m.id == existing.id) ||
            (existing.clientMessageId.isNotEmpty &&
                m.clientMessageId == existing.clientMessageId));
        if (!alreadyPresent) {
          merged.add(existing);
        }
      }
      merged.sort(ChatMessage.compareMessages);

      state = state.copyWith(
        activeConversationId: convId,
        conversation: conv ?? state.conversation,
        messages: merged,
        isLoading: false,
        clearError: true,
      );

      // Auto-mark read up to highest peer sequence
      if (conv != null && !conv.isRequest && msgs.isNotEmpty) {
        final lastMsg = msgs.last;
        if (lastMsg.sequence.isNotEmpty) {
          _socketService.markRead(convId, lastMsg.sequence);
          try {
            await _repo.markConversationRead(convId, sequence: lastMsg.sequence);
          } catch (_) {}
        }
      }
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage:
            'Failed to load thread: ${e.toString().split('\n').first}',
      );
    }
  }

  Future<void> sendMessage(String text, {MessageAttachment? attachment}) async {
    final convId = _conversationId;
    if (_isPendingRequest || convId == null || convId.isEmpty) return;

    final trimmed = text.trim();
    if (trimmed.isEmpty && attachment == null) return;

    final clientMessageId = _generateUuidV4();
    final tempId = clientMessageId;

    // 1. Optimistic insertion on the RIGHT side immediately (yellow bubble, pending status)
    final optimisticMsg = ChatMessage(
      id: tempId,
      conversationId: convId,
      senderId: _currentUserId,
      sequence: '',
      clientMessageId: clientMessageId,
      senderName: 'You',
      isMe: true,
      text: trimmed.isNotEmpty
          ? trimmed
          : (attachment?.fileName ?? 'Attachment'),
      timestamp: DateTime.now(),
      status: MessageStatus.pending,
      attachment: attachment,
      mediaAssetIds: attachment != null ? [attachment.id] : const [],
      isSecurityShielded: false,
    );

    _reconcileMessage(optimisticMsg);

    try {
      // 2. Try real-time Socket.IO emission first
      ChatMessage? confirmedMsg;
      final socketRes = await _socketService.sendMessage(
        conversationId: convId,
        clientMessageId: clientMessageId,
        content: trimmed.isNotEmpty
            ? trimmed
            : (attachment?.fileName ?? 'Attachment'),
        mediaAssetIds: attachment != null ? [attachment.id] : null,
      );

      if (socketRes != null) {
        socketRes['isMe'] = true;
        confirmedMsg = ChatMessage.fromJson(
          socketRes,
          currentUserId: _currentUserId,
        );
      } else {
        // 3. Authoritative REST fallback if socket timeout or offline
        confirmedMsg = await _repo.sendMessage(
          convId,
          trimmed.isNotEmpty ? trimmed : (attachment?.fileName ?? 'Attachment'),
          clientMessageId: clientMessageId,
          attachment: attachment,
        );
      }

      final resolved = confirmedMsg.copyWith(
        isMe: true,
        status: MessageStatus.sent,
      );

      _reconcileMessage(resolved);
    } catch (e) {
      // Mark as failed/pending for retry
      final updated = state.messages.map((m) {
        if (m.clientMessageId == clientMessageId || m.id == tempId) {
          return m.copyWith(status: MessageStatus.pending);
        }
        return m;
      }).toList();
      state = state.copyWith(messages: updated);
    }
  }

  void sendTyping(bool isTyping) {
    final convId = _conversationId;
    if (convId != null && convId.isNotEmpty && !_isPendingRequest) {
      _socketService.sendTyping(convId, isTyping);
    }
  }

  void setTyping(bool isTyping) => sendTyping(isTyping);

  @visibleForTesting
  Future<void> syncMissedMessagesForTest() => _syncMissedMessages();

  Future<String> acceptRequest() async {
    final reqId = _requestId ?? state.activeRequestId;
    if (reqId == null || reqId.isEmpty) {
      return _conversationId ?? '';
    }

    final newConvId = await _repo.acceptRequest(reqId);
    if (newConvId.isNotEmpty) {
      _isPendingRequest = false;
      _requestId = null;
      _conversationId = newConvId;

      state = state.copyWith(
        activeConversationId: newConvId,
        clearRequestId: true,
        isPendingRequest: false,
        messages: const [],
        conversation: state.conversation?.copyWith(
          id: newConvId,
          isRequest: false,
          isAccepted: true,
        ),
      );

      await _socketService.joinConversation(newConvId);
      if (_subscriptions.isEmpty) {
        _registerSocketListeners();
      }
      await loadThread();
    }
    return newConvId;
  }

  Future<void> declineRequest({String? reason}) async {
    final reqId = _requestId ?? state.activeRequestId;
    if (reqId == null || reqId.isEmpty) return;

    await _repo.declineRequest(reqId, reason: reason);
    state = state.copyWith(
      messages: [],
      clearRequestId: true,
      isPendingRequest: false,
    );
  }

  Future<void> deleteMessage(
    String messageId, {
    required bool forEveryone,
  }) async {
    final convId = _conversationId;
    if (convId == null || convId.isEmpty) return;

    await _repo.deleteMessage(convId, messageId, forEveryone: forEveryone);
    final updated = state.messages.map((m) {
      if (m.id == messageId) {
        return m.copyWith(
          status: MessageStatus.deleted,
          deletedAt: DateTime.now(),
        );
      }
      return m;
    }).toList();
    state = state.copyWith(messages: updated);
  }

  Future<void> editMessage(String messageId, String newContent) async {
    final convId = _conversationId;
    if (convId == null || convId.isEmpty) return;

    final edited = await _repo.editMessage(convId, messageId, newContent);
    _reconcileMessage(edited);
  }

  Future<void> blockUser({String? reason}) async {
    if (state.conversation != null) {
      await _repo.blockUser(state.conversation!.peerId, reason: reason);
      state = state.copyWith(
        conversation: state.conversation!.copyWith(isBlocked: true),
      );
    }
  }

  Future<void> reportUser(String reason, {String? details}) async {
    if (state.conversation != null && _conversationId != null) {
      await _repo.reportUser(
        targetUserId: state.conversation!.peerId,
        reason: reason,
        details: details,
        conversationId: _conversationId!,
      );
    }
  }
}

final chatThreadProvider =
    StateNotifierProvider.family<ChatThreadNotifier, ChatThreadState, String>((
  ref,
  id,
) {
  final repo = ref.watch(chatRepositoryProvider);
  final socketService = ref.watch(chatSocketServiceProvider);
  return ChatThreadNotifier(repo, socketService, id);
});
