import 'dart:async';
import 'dart:math';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../data/datasources/chat_local_datasource.dart';
import '../../data/datasources/chat_remote_datasource.dart';
import '../../data/datasources/chat_socket_service.dart';
import '../../data/repositories/chat_repository_impl.dart';
import '../../domain/entities/chat_entities.dart';
import '../../domain/repositories/chat_repository.dart';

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
  final String currentUserId;
  final ChatTab activeTab;
  final bool isLoading;
  final bool isLoadingMore;
  final String? primaryNextCursor;
  final bool primaryHasMore;
  final String? requestsNextCursor;
  final bool requestsHasMore;
  final String? searchQuery;
  final String? errorMessage;

  const ConversationsState({
    this.primaryConversations = const [],
    this.requestConversations = const [],
    this.outgoingRequests = const [],
    this.currentUserId = '',
    this.activeTab = ChatTab.primary,
    this.isLoading = false,
    this.isLoadingMore = false,
    this.primaryNextCursor,
    this.primaryHasMore = false,
    this.requestsNextCursor,
    this.requestsHasMore = false,
    this.searchQuery,
    this.errorMessage,
  });

  List<ConversationItem> get activeItems => activeTab == ChatTab.primary
      ? primaryConversations
      : requestConversations;

  bool get activeHasMore =>
      activeTab == ChatTab.primary ? primaryHasMore : requestsHasMore;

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
    String? currentUserId,
    ChatTab? activeTab,
    bool? isLoading,
    bool? isLoadingMore,
    String? primaryNextCursor,
    bool? primaryHasMore,
    String? requestsNextCursor,
    bool? requestsHasMore,
    String? searchQuery,
    bool clearSearchQuery = false,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ConversationsState(
      primaryConversations: primaryConversations ?? this.primaryConversations,
      requestConversations: requestConversations ?? this.requestConversations,
      outgoingRequests: outgoingRequests ?? this.outgoingRequests,
      currentUserId: currentUserId ?? this.currentUserId,
      activeTab: activeTab ?? this.activeTab,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      primaryNextCursor: primaryNextCursor ?? this.primaryNextCursor,
      primaryHasMore: primaryHasMore ?? this.primaryHasMore,
      requestsNextCursor: requestsNextCursor ?? this.requestsNextCursor,
      requestsHasMore: requestsHasMore ?? this.requestsHasMore,
      searchQuery: clearSearchQuery ? null : (searchQuery ?? this.searchQuery),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ConversationsNotifier extends StateNotifier<ConversationsState> {
  final ChatRepository _repo;
  final ChatSocketService _socketService;
  final List<StreamSubscription> _subs = [];
  int _loadGeneration = 0;

  ConversationsNotifier(this._repo, this._socketService)
      : super(const ConversationsState()) {
    _initSocketAndLoad();
  }

  Future<String> _resolveUserId() async {
    try {
      final authBackendId =
          await AuthLocalDataSource().getAuthoritativeBackendUserId();
      if (authBackendId != null && authBackendId.isNotEmpty) {
        return authBackendId;
      }
      final fallbackId = await AuthLocalDataSource().getCurrentUserId();
      if (fallbackId != null && fallbackId.isNotEmpty) {
        return fallbackId;
      }
    } catch (_) {}
    try {
      return Supabase.instance.client.auth.currentUser?.id ?? '';
    } catch (_) {
      return '';
    }
  }

  Future<void> _initSocketAndLoad() async {
    try {
      final token = Supabase.instance.client.auth.currentSession?.accessToken;
      if (token != null && token.isNotEmpty) {
        _socketService.connect(token: token);
      }
    } catch (_) {}

    _subs.add(
      _socketService.onMessageRequestEvent.listen((_) {
        loadInbox();
      }),
    );

    _subs.add(
      _socketService.onRequestUpdated.listen((payload) {
        _handleRequestUpdated(payload);
      }),
    );

    _subs.add(
      _socketService.onConversationBlocked.listen((payload) {
        final convId = payload['conversationId']?.toString() ?? '';
        if (convId.isEmpty || !mounted) return;
        state = state.copyWith(
          primaryConversations:
              state.primaryConversations.where((c) => c.id != convId).toList(),
          requestConversations:
              state.requestConversations.where((c) => c.id != convId).toList(),
          outgoingRequests: state.outgoingRequests
              .where((r) => r.id != convId && r.conversationId != convId)
              .toList(),
        );
      }),
    );

    _subs.add(
      _socketService.onPresenceUpdated.listen((payload) {
        _applyPresencePayload(payload);
      }),
    );

    _subs.add(
      _socketService.onMessageCreated.listen((payload) {
        _handleIncomingMessageForInbox(payload);
      }),
    );

    var hasSeenSocketDisconnectOrInitial = false;
    _subs.add(
      _socketService.onConnectionChange.listen((connected) {
        if (!connected) {
          hasSeenSocketDisconnectOrInitial = true;
        } else if (hasSeenSocketDisconnectOrInitial) {
          // Reconcile inbox via REST after socket reconnection
          loadInbox();
        }
      }),
    );

    await loadInbox();
  }

  @override
  void dispose() {
    for (final s in _subs) {
      s.cancel();
    }
    _subs.clear();
    super.dispose();
  }

  List<ConversationItem> _sortByLastMessage(List<ConversationItem> list) {
    final copy = List<ConversationItem>.from(list);
    copy.sort((a, b) {
      final aAt = a.lastMessageAt;
      final bAt = b.lastMessageAt;
      if (aAt != null && bAt != null) {
        final cmp = bAt.compareTo(aAt);
        if (cmp != 0) return cmp;
      } else if (aAt != null) {
        return -1;
      } else if (bAt != null) {
        return 1;
      }
      return b.id.compareTo(a.id);
    });
    return copy;
  }

  void _applyPresencePayload(Map<String, dynamic> payload) {
    if (!mounted) return;
    final userId = payload['userId']?.toString() ?? '';
    if (userId.isEmpty) return;
    final presence = PeerPresence.fromJson(payload);

    ConversationItem updateConv(ConversationItem c) {
      if (c.peerId != userId) return c;
      return c.copyWith(
        isOnline: presence.isOnline,
        lastSeenAt: presence.lastSeenAt,
        lastSeen: presence.formattedLastSeen,
      );
    }

    // Presence updates status indicators only — never resorts conversation order
    state = state.copyWith(
      primaryConversations: state.primaryConversations.map(updateConv).toList(),
      requestConversations: state.requestConversations.map(updateConv).toList(),
    );
  }

  void _handleRequestUpdated(Map<String, dynamic> payload) {
    if (!mounted) return;
    final convId = payload['conversationId']?.toString() ?? '';
    final status =
        ConversationRequestStatus.fromApi(payload['requestStatus']?.toString());
    if (convId.isEmpty) {
      loadInbox();
      return;
    }

    if (status == ConversationRequestStatus.accepted) {
      final inRequests =
          state.requestConversations.where((c) => c.id == convId).toList();
      if (inRequests.isNotEmpty) {
        final acceptedConv = inRequests.first.copyWith(
          requestStatus: ConversationRequestStatus.accepted,
          isRequest: false,
          isAccepted: true,
        );
        final updatedPrimary = _sortByLastMessage([
          acceptedConv,
          ...state.primaryConversations.where((c) => c.id != convId),
        ]);
        final updatedRequests =
            state.requestConversations.where((c) => c.id != convId).toList();
        state = state.copyWith(
          primaryConversations: updatedPrimary,
          requestConversations: updatedRequests,
        );
        return;
      }
    } else if (status == ConversationRequestStatus.declined) {
      state = state.copyWith(
        primaryConversations:
            state.primaryConversations.where((c) => c.id != convId).toList(),
        requestConversations:
            state.requestConversations.where((c) => c.id != convId).toList(),
        outgoingRequests: state.outgoingRequests
            .where((r) => r.id != convId && r.conversationId != convId)
            .toList(),
      );
      return;
    }
    loadInbox();
  }

  void _handleIncomingMessageForInbox(Map<String, dynamic> payload) {
    if (!mounted) return;
    final convId = payload['conversationId']?.toString() ?? '';
    if (convId.isEmpty) {
      loadInbox();
      return;
    }

    final senderId = payload['senderId']?.toString() ?? '';
    final createdAt = payload['createdAt'] != null
        ? DateTime.tryParse(payload['createdAt'].toString()) ?? DateTime.now()
        : DateTime.now();
    final preview =
        (payload['lastMessagePreview'] ?? payload['content'])?.toString() ?? '';
    final seq = payload['sequence']?.toString();
    final isOwn =
        state.currentUserId.isNotEmpty && senderId == state.currentUserId;

    bool updated = false;
    List<ConversationItem> patchList(List<ConversationItem> items) {
      return items.map((c) {
        if (c.id != convId) return c;
        updated = true;
        return c.copyWith(
          lastMessage: preview.isNotEmpty ? preview : c.lastMessage,
          lastMessageAt: createdAt,
          lastMessageTime: ConversationItem.formatRelativeTime(createdAt),
          lastMessageSenderId: senderId.isNotEmpty ? senderId : c.lastMessageSenderId,
          currentSequence: seq ?? c.currentSequence,
          unreadCount: isOwn ? c.unreadCount : c.unreadCount + 1,
        );
      }).toList();
    }

    final nextPrimary = patchList(state.primaryConversations);
    final nextRequests = patchList(state.requestConversations);

    if (!updated) {
      // New conversation or previously unseen request: reload from server
      loadInbox();
      return;
    }

    state = state.copyWith(
      primaryConversations: _sortByLastMessage(nextPrimary),
      requestConversations: _sortByLastMessage(nextRequests),
    );
  }

  Future<void> _hydratePresence(
    List<ConversationItem> primary,
    List<ConversationItem> requests,
  ) async {
    final peerIds = <String>{
      for (final c in primary)
        if (c.peerId.isNotEmpty) c.peerId,
      for (final c in requests)
        if (c.peerId.isNotEmpty) c.peerId,
    }.take(50).toList();

    if (peerIds.isEmpty) return;

    _socketService.subscribePresence(peerIds);
    try {
      final presences = await _repo.getBulkPresence(peerIds);
      if (!mounted || presences.isEmpty) return;
      final byId = {for (final p in presences) p.userId: p};
      ConversationItem applyP(ConversationItem c) {
        final p = byId[c.peerId];
        if (p == null) return c;
        return c.copyWith(
          isOnline: p.isOnline,
          lastSeenAt: p.lastSeenAt,
          lastSeen: p.formattedLastSeen,
        );
      }

      state = state.copyWith(
        primaryConversations: state.primaryConversations.map(applyP).toList(),
        requestConversations: state.requestConversations.map(applyP).toList(),
      );
    } catch (_) {}
  }

  Future<void> loadInbox() async {
    final gen = ++_loadGeneration;
    state = state.copyWith(isLoading: true, clearError: true);
    try {
      final uid = await _resolveUserId();
      final primaryPage = await _repo.getConversationsPage(
        tab: ChatTab.primary,
        query: state.searchQuery,
      );
      final requestsPage = await _repo.getConversationsPage(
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

      if (!mounted || _loadGeneration != gen) return;

      final sortedPrimary = _sortByLastMessage(primaryPage.items);
      final sortedRequests = _sortByLastMessage(requestsPage.items);

      state = state.copyWith(
        currentUserId: uid,
        primaryConversations: sortedPrimary,
        requestConversations: sortedRequests,
        outgoingRequests: outgoing,
        primaryNextCursor: primaryPage.nextCursor,
        primaryHasMore: primaryPage.hasMore,
        requestsNextCursor: requestsPage.nextCursor,
        requestsHasMore: requestsPage.hasMore,
        isLoading: false,
        clearError: true,
      );

      _hydratePresence(sortedPrimary, sortedRequests);
    } catch (e) {
      if (!mounted || _loadGeneration != gen) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage:
            'Unable to connect to messaging server: ${e.toString().split('\n').first}',
      );
    }
  }

  Future<void> loadMore() async {
    if (state.isLoading || state.isLoadingMore || !state.activeHasMore) return;
    final tab = state.activeTab;
    final cursor = tab == ChatTab.primary
        ? state.primaryNextCursor
        : state.requestsNextCursor;
    if (cursor == null || cursor.isEmpty) return;

    state = state.copyWith(isLoadingMore: true);
    try {
      final page = await _repo.getConversationsPage(
        tab: tab,
        cursor: cursor,
        query: state.searchQuery,
      );
      if (!mounted) return;
      if (tab == ChatTab.primary) {
        final merged = [
          ...state.primaryConversations,
          ...page.items.where(
            (n) => !state.primaryConversations.any((e) => e.id == n.id),
          ),
        ];
        state = state.copyWith(
          primaryConversations: _sortByLastMessage(merged),
          primaryNextCursor: page.nextCursor,
          primaryHasMore: page.hasMore,
          isLoadingMore: false,
        );
      } else {
        final merged = [
          ...state.requestConversations,
          ...page.items.where(
            (n) => !state.requestConversations.any((e) => e.id == n.id),
          ),
        ];
        state = state.copyWith(
          requestConversations: _sortByLastMessage(merged),
          requestsNextCursor: page.nextCursor,
          requestsHasMore: page.hasMore,
          isLoadingMore: false,
        );
      }
    } catch (_) {
      if (mounted) state = state.copyWith(isLoadingMore: false);
    }
  }

  void setTab(ChatTab tab) {
    state = state.copyWith(activeTab: tab);
  }

  void setSearchQuery(String? query) {
    if (query == null || query.trim().isEmpty) {
      state = state.copyWith(clearSearchQuery: true);
    } else {
      state = state.copyWith(searchQuery: query);
    }
    loadInbox();
  }

  Future<String> acceptRequest(String requestId) async {
    final newConversationId = await _repo.acceptRequest(requestId);
    await loadInbox();
    return newConversationId;
  }

  Future<void> declineRequest(
    String requestId, {
    String? reason,
    bool block = false,
  }) async {
    if (block) {
      await _repo.declineRequestWithOptions(
        requestId,
        reason: reason,
        block: true,
      );
    } else {
      await _repo.declineRequest(requestId, reason: reason);
    }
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

    final currentUserId = await _resolveUserId();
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
  final String currentUserId;
  final bool isLoading;
  final bool isLoadingOlder;
  final bool hasMoreOlder;
  final String? olderCursor;
  final bool isTyping;
  final bool isOfflineCached;
  final AttachmentProcessingStage? uploadingStage;
  final double? uploadingProgress;
  final String? errorMessage;

  const ChatThreadState({
    this.activeConversationId = '',
    this.activeRequestId,
    this.isPendingRequest = false,
    this.requestDetails,
    this.conversation,
    this.messages = const [],
    this.currentUserId = '',
    this.isLoading = false,
    this.isLoadingOlder = false,
    this.hasMoreOlder = false,
    this.olderCursor,
    this.isTyping = false,
    this.isOfflineCached = false,
    this.uploadingStage,
    this.uploadingProgress,
    this.errorMessage,
  });

  bool get isRequestInitiator =>
      conversation != null &&
      currentUserId.isNotEmpty &&
      conversation!.isInitiatedBy(currentUserId);

  bool get isInitiatorWaitingAcceptance =>
      conversation != null &&
      conversation!.isPendingRequest &&
      isRequestInitiator &&
      (conversation!.requestMessageCount >= 1 ||
          messages.any((m) => m.isMe && m.sequenceNumber > BigInt.zero));

  bool get isIncomingPendingRequest =>
      isPendingRequest ||
      (conversation != null &&
          conversation!.isPendingRequest &&
          !isRequestInitiator);

  bool get isComposerLocked =>
      (conversation?.isBlocked ?? false) ||
      (conversation?.isDeclined ?? false) ||
      isIncomingPendingRequest ||
      isInitiatorWaitingAcceptance;

  ChatThreadState copyWith({
    String? activeConversationId,
    String? activeRequestId,
    bool? isPendingRequest,
    MessageRequestItem? requestDetails,
    ConversationItem? conversation,
    List<ChatMessage>? messages,
    String? currentUserId,
    bool? isLoading,
    bool? isLoadingOlder,
    bool? hasMoreOlder,
    String? olderCursor,
    bool? isTyping,
    bool? isOfflineCached,
    AttachmentProcessingStage? uploadingStage,
    bool clearUploading = false,
    double? uploadingProgress,
    String? errorMessage,
    bool clearError = false,
    bool clearRequestId = false,
  }) {
    return ChatThreadState(
      activeConversationId: activeConversationId ?? this.activeConversationId,
      activeRequestId:
          clearRequestId ? null : (activeRequestId ?? this.activeRequestId),
      isPendingRequest: isPendingRequest ?? this.isPendingRequest,
      requestDetails: requestDetails ?? this.requestDetails,
      conversation: conversation ?? this.conversation,
      messages: messages ?? this.messages,
      currentUserId: currentUserId ?? this.currentUserId,
      isLoading: isLoading ?? this.isLoading,
      isLoadingOlder: isLoadingOlder ?? this.isLoadingOlder,
      hasMoreOlder: hasMoreOlder ?? this.hasMoreOlder,
      olderCursor: olderCursor ?? this.olderCursor,
      isTyping: isTyping ?? this.isTyping,
      isOfflineCached: isOfflineCached ?? this.isOfflineCached,
      uploadingStage:
          clearUploading ? null : (uploadingStage ?? this.uploadingStage),
      uploadingProgress: clearUploading
          ? null
          : (uploadingProgress ?? this.uploadingProgress),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class ChatThreadNotifier extends StateNotifier<ChatThreadState> {
  final ChatRepository _repo;
  final ChatSocketService _socketService;
  final ChatLocalDataSource _localCache;
  final void Function(String peerId, bool isBlocked)? onBlockStateChanged;
  String? _conversationId;
  String? _requestId;
  bool _isPendingRequest = false;
  String _currentUserId = '';
  int _syncGeneration = 0;

  final List<StreamSubscription> _subscriptions = [];
  Timer? _typingTimer;
  Timer? _selfTypingIdleTimer;
  bool _lastEmittedTyping = false;

  ChatThreadNotifier(
    this._repo,
    this._socketService,
    String id, {
    bool isRequest = false,
    ChatLocalDataSource? localCache,
    this.onBlockStateChanged,
  })  : _conversationId = isRequest ? null : id,
        _requestId = isRequest ? id : null,
        _isPendingRequest = isRequest,
        _localCache = localCache ?? ChatLocalDataSource(),
        super(
          ChatThreadState(
            activeConversationId: isRequest ? '' : id,
            activeRequestId: isRequest ? id : null,
            isPendingRequest: isRequest,
          ),
        ) {
    if (!isRequest && id.isNotEmpty) {
      _registerSocketListeners();
      _init();
    }
  }

  @override
  void dispose() {
    _typingTimer?.cancel();
    _selfTypingIdleTimer?.cancel();
    for (final sub in _subscriptions) {
      sub.cancel();
    }
    _subscriptions.clear();
    final convId = _conversationId;
    if (convId != null && convId.isNotEmpty) {
      if (_lastEmittedTyping) {
        _socketService.sendTyping(convId, false);
      }
      _socketService.leaveConversation(convId);
    }
    super.dispose();
  }

  Future<void> _resolveCurrentUserId() async {
    try {
      final authBackendId =
          await AuthLocalDataSource().getAuthoritativeBackendUserId();
      if (authBackendId != null && authBackendId.isNotEmpty) {
        _currentUserId = authBackendId;
        if (mounted) state = state.copyWith(currentUserId: _currentUserId);
        return;
      }
      _currentUserId = await AuthLocalDataSource().getCurrentUserId() ?? '';
    } catch (_) {}
    if (_currentUserId.isEmpty) {
      try {
        _currentUserId = Supabase.instance.client.auth.currentUser?.id ?? '';
      } catch (_) {}
    }
    if (mounted) {
      state = state.copyWith(currentUserId: _currentUserId);
    }
  }

  Future<void> _init() async {
    final convId = _conversationId;
    if (_isPendingRequest || convId == null || convId.isEmpty) return;

    if (_subscriptions.isEmpty) {
      _registerSocketListeners();
    }

    await _resolveCurrentUserId();

    try {
      final token = Supabase.instance.client.auth.currentSession?.accessToken;
      if (token != null && token.isNotEmpty) {
        _socketService.connect(token: token);
      }
    } catch (_) {}

    await _socketService.joinConversation(convId);
    await loadThread();
  }

  /// Initialize thread for an incoming pending message request.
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
        isMe: _currentUserId.isNotEmpty && req.senderId == _currentUserId,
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
        errorMessage:
            'Failed to load request: ${e.toString().split('\n').first}',
      );
    }
  }

  void _registerSocketListeners() {
    // A. Message Created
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

        if (newMsg.isMe &&
            state.conversation != null &&
            state.conversation!.isPendingRequest) {
          state = state.copyWith(
            conversation: state.conversation!.copyWith(
              requestMessageCount:
                  max(1, state.conversation!.requestMessageCount),
            ),
          );
        }

        final attachmentCount =
            (payload['attachmentCount'] as num?)?.toInt() ?? 0;
        final rawAttachments = payload['attachments'];
        if ((rawAttachments == null ||
                (rawAttachments is List && rawAttachments.isEmpty)) &&
            attachmentCount > 0) {
          _hydrateMessageAttachments(newMsg.id, newMsg.sequence);
        }

        // Only acknowledge delivery/read for accepted or active non-request threads
        final conv = state.conversation;
        final canAckRead = conv == null || !conv.isPendingRequest;
        if (!newMsg.isMe &&
            newMsg.sequence.isNotEmpty &&
            _conversationId != null &&
            canAckRead) {
          _socketService.markDelivered(_conversationId!, newMsg.sequence);
          _socketService.markRead(_conversationId!, newMsg.sequence);
        }
      }),
    );

    // B. Message Updated (edits preserve deliveryStatus ticks & mark isEdited)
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
              isEdited: true,
              updatedAt: updatedAt,
            );
          }
          return m;
        }).toList();

        state = state.copyWith(messages: updatedList);
      }),
    );

    // C. Message Deleted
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
              m.status != MessageStatus.deleted &&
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

    // G. Conversation Request Status Updated in real time
    _subscriptions.add(
      _socketService.onRequestUpdated.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        if (convId != _conversationId) return;
        final nextStatus = ConversationRequestStatus.fromApi(
          payload['requestStatus']?.toString(),
        );
        if (state.conversation != null) {
          state = state.copyWith(
            isPendingRequest:
                nextStatus == ConversationRequestStatus.requestPending,
            conversation: state.conversation!.copyWith(
              requestStatus: nextStatus,
              isRequest: nextStatus == ConversationRequestStatus.requestPending,
              isAccepted: nextStatus == ConversationRequestStatus.accepted,
            ),
          );
        }
      }),
    );

    // H. Symmetric Block Eviction in real time
    _subscriptions.add(
      _socketService.onConversationBlocked.listen((payload) {
        if (!mounted) return;
        final convId = payload['conversationId']?.toString();
        if (convId != _conversationId) return;
        state = state.copyWith(
          conversation: state.conversation?.copyWith(isBlocked: true),
          isTyping: false,
          errorMessage:
              'This conversation is no longer available due to a block.',
        );
      }),
    );

    // I. Peer Presence Updated
    _subscriptions.add(
      _socketService.onPresenceUpdated.listen((payload) {
        if (!mounted || state.conversation == null) return;
        final userId = payload['userId']?.toString();
        if (userId != state.conversation!.peerId) return;
        final presence = PeerPresence.fromJson(payload);
        state = state.copyWith(
          conversation: state.conversation!.copyWith(
            isOnline: presence.isOnline,
            lastSeenAt: presence.lastSeenAt,
            lastSeen: presence.formattedLastSeen,
          ),
        );
      }),
    );

    // J. Socket Reconnect: rejoin & sync missed messages across arbitrary gaps
    _subscriptions.add(
      _socketService.onConnectionChange.listen((isConnected) async {
        final convId = _conversationId;
        if (isConnected &&
            mounted &&
            convId != null &&
            convId.isNotEmpty &&
            !_isPendingRequest) {
          await _socketService.joinConversation(convId);
          await _syncMissedMessages();
        }
      }),
    );
  }

  /// Paginates realtime sync across arbitrary gaps (up to 100 per call).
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
        final syncData = await _socketService.syncConversation(
          convId,
          currentSince.toString(),
        );

        if (!mounted ||
            _syncGeneration != currentGen ||
            _conversationId != convId) {
          return;
        }

        if (syncData == null || syncData['messages'] is! List) {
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
        final batchLatestSeq =
            batchLatestSeqStr != null ? BigInt.tryParse(batchLatestSeqStr) : null;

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
      } else {
        await _persistCache();
      }
    } catch (_) {
      if (mounted &&
          _syncGeneration == currentGen &&
          _conversationId == convId) {
        await loadThread();
      }
    }
  }

  Future<void> _hydrateMessageAttachments(
    String messageId,
    String sequence,
  ) async {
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

    final existingIndex = currentList.indexWhere((m) {
      if (m.id.isNotEmpty && m.id == incoming.id) return true;
      if (incoming.clientMessageId.isNotEmpty &&
          m.clientMessageId.isNotEmpty) {
        return m.clientMessageId == incoming.clientMessageId;
      }
      return false;
    });

    if (existingIndex >= 0) {
      currentList[existingIndex] = incoming;
    } else {
      currentList.add(incoming);
    }

    currentList.sort(ChatMessage.compareMessages);
    state = state.copyWith(messages: currentList);
  }

  Future<void> _persistCache() async {
    final convId = _conversationId;
    if (convId == null || convId.isEmpty) return;
    await _localCache.saveCachedMessages(
      convId,
      state.messages.where((m) => m.sequenceNumber > BigInt.zero).toList(),
      userId: _currentUserId,
    );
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
      await _resolveCurrentUserId();
      final conv = await _repo.getConversation(convId);
      final page = await _repo.getMessagesPage(
        convId,
        limit: 50,
        direction: 'prev',
        currentUserId: _currentUserId,
        peerId: conv?.peerId ?? state.conversation?.peerId,
        peerName: conv?.peerName ?? state.conversation?.peerName,
        peerAvatar: conv?.peerAvatar ?? state.conversation?.peerAvatar,
      );

      final merged = List<ChatMessage>.from(page.items);
      for (final existing in state.messages) {
        if (existing.conversationId.isNotEmpty &&
            existing.conversationId != convId) {
          continue;
        }
        if (existing.id.startsWith('req-')) continue;
        final alreadyPresent = merged.any(
          (m) =>
              (m.id.isNotEmpty && m.id == existing.id) ||
              (existing.clientMessageId.isNotEmpty &&
                  m.clientMessageId == existing.clientMessageId),
        );
        if (!alreadyPresent) merged.add(existing);
      }
      merged.sort(ChatMessage.compareMessages);

      final isIncomingPending =
          conv != null &&
          conv.isPendingRequest &&
          !conv.isInitiatedBy(_currentUserId);

      state = state.copyWith(
        activeConversationId: convId,
        conversation: conv ?? state.conversation,
        messages: merged,
        hasMoreOlder: page.hasMore,
        olderCursor: page.nextCursor,
        isLoading: false,
        isOfflineCached: false,
        clearError: true,
      );

      if (conv != null && conv.peerId.isNotEmpty) {
        _socketService.subscribePresence([conv.peerId]);
      }

      await _persistCache();

      if (conv != null &&
          !isIncomingPending &&
          !conv.isPendingRequest &&
          merged.isNotEmpty) {
        final highestSeq = _getHighestConfirmedSequence();
        if (highestSeq > BigInt.zero) {
          final seqStr = highestSeq.toString();
          _socketService.markDelivered(convId, seqStr);
          _socketService.markRead(convId, seqStr);
          try {
            await _repo.markConversationRead(convId, sequence: seqStr);
          } catch (_) {}
        }
      }
    } catch (e) {
      // Attempt offline cache fallback scoped to current authenticated user
      final cached = await _localCache.getCachedMessages(
        convId,
        userId: _currentUserId,
      );
      if (cached != null && cached.isNotEmpty && state.messages.isEmpty) {
        cached.sort(ChatMessage.compareMessages);
        state = state.copyWith(
          messages: cached,
          isLoading: false,
          isOfflineCached: true,
          errorMessage:
              'Showing cached messages offline: ${e.toString().split('\n').first}',
        );
      } else if (e is ChatApiException && e.isUserBlocked) {
        state = state.copyWith(
          isLoading: false,
          conversation: state.conversation?.copyWith(isBlocked: true),
          errorMessage: e.message,
        );
      } else {
        state = state.copyWith(
          isLoading: false,
          errorMessage:
              'Failed to load thread: ${e.toString().split('\n').first}',
        );
      }
    }
  }

  /// Loads older messages using reverse cursor pagination (`direction=prev`).
  Future<void> loadOlderMessages() async {
    final convId = _conversationId;
    if (convId == null ||
        convId.isEmpty ||
        state.isLoadingOlder ||
        !state.hasMoreOlder ||
        state.olderCursor == null) {
      return;
    }

    state = state.copyWith(isLoadingOlder: true);
    try {
      final page = await _repo.getMessagesPage(
        convId,
        cursor: state.olderCursor,
        limit: 50,
        direction: 'prev',
        currentUserId: _currentUserId,
        peerId: state.conversation?.peerId,
        peerName: state.conversation?.peerName,
        peerAvatar: state.conversation?.peerAvatar,
      );

      final merged = List<ChatMessage>.from(state.messages);
      for (final m in page.items) {
        final exists = merged.any(
          (e) =>
              (e.id.isNotEmpty && e.id == m.id) ||
              (m.clientMessageId.isNotEmpty &&
                  e.clientMessageId == m.clientMessageId),
        );
        if (!exists) merged.add(m);
      }
      merged.sort(ChatMessage.compareMessages);

      state = state.copyWith(
        messages: merged,
        olderCursor: page.nextCursor,
        hasMoreOlder: page.hasMore,
        isLoadingOlder: false,
      );
    } catch (_) {
      if (mounted) state = state.copyWith(isLoadingOlder: false);
    }
  }

  Future<void> sendMessage(
    String text, {
    MessageAttachment? attachment,
    List<MessageAttachment>? attachments,
    String? retryClientMessageId,
  }) async {
    final convId = _conversationId;
    if (_isPendingRequest || convId == null || convId.isEmpty) return;
    if (state.isComposerLocked) return;

    final effectiveAttachments = <MessageAttachment>[
      if (attachments != null) ...attachments
      else if (attachment != null) attachment,
    ];
    final trimmed = text.trim();
    if (trimmed.isEmpty && effectiveAttachments.isEmpty) return;

    final clientMessageId =
        (retryClientMessageId != null && retryClientMessageId.isNotEmpty)
            ? retryClientMessageId
            : _generateUuidV4();
    final assetIds = effectiveAttachments
        .map((a) => a.mediaAssetId ?? a.id)
        .where((id) => id.isNotEmpty && !id.startsWith('brief-'))
        .toList();

    final optimisticMsg = ChatMessage(
      id: clientMessageId,
      conversationId: convId,
      senderId: _currentUserId,
      sequence: '',
      clientMessageId: clientMessageId,
      senderName: 'You',
      isMe: true,
      text: trimmed.isNotEmpty
          ? trimmed
          : (effectiveAttachments.isNotEmpty
              ? effectiveAttachments.first.fileName
              : ''),
      timestamp: DateTime.now(),
      status: MessageStatus.pending,
      attachments: effectiveAttachments,
      mediaAssetIds: assetIds,
      isSecurityShielded: false,
    );

    _reconcileMessage(optimisticMsg);

    try {
      ChatMessage? confirmedMsg;
      final socketResult = await _socketService.sendMessageDetailed(
        conversationId: convId,
        clientMessageId: clientMessageId,
        content: trimmed,
        mediaAssetIds: assetIds.isNotEmpty ? assetIds : null,
      );

      if (socketResult.success && socketResult.data != null) {
        final json = Map<String, dynamic>.from(socketResult.data!);
        json['isMe'] = true;
        confirmedMsg = ChatMessage.fromJson(
          json,
          currentUserId: _currentUserId,
        );
        if (!json.containsKey('deliveryStatus')) {
          confirmedMsg = confirmedMsg.copyWith(status: MessageStatus.sent);
        }
      } else if (socketResult.errorCode == 'CHAT_REQUEST_PENDING' ||
          socketResult.errorCode == 'CHAT_REQUEST_DECLINED' ||
          socketResult.errorCode == 'USER_BLOCKED') {
        throw ChatApiException(
          statusCode: 403,
          code: socketResult.errorCode!,
          message: socketResult.errorMessage ?? 'Message cannot be delivered.',
        );
      } else {
        // REST fallback (idempotent with identical clientMessageId)
        if (effectiveAttachments.length > 1) {
          confirmedMsg = await _repo.sendMessageMulti(
            convId,
            trimmed,
            clientMessageId: clientMessageId,
            attachments: effectiveAttachments,
          );
        } else {
          confirmedMsg = await _repo.sendMessage(
            convId,
            trimmed,
            clientMessageId: clientMessageId,
            attachment: effectiveAttachments.isNotEmpty
                ? effectiveAttachments.first
                : null,
          );
        }
      }

      final resolved = confirmedMsg.copyWith(
        isMe: true,
        status: confirmedMsg.status == MessageStatus.read
            ? MessageStatus.read
            : (confirmedMsg.status == MessageStatus.delivered
                ? MessageStatus.delivered
                : MessageStatus.sent),
      );

      _reconcileMessage(resolved);
      if (state.conversation != null && state.conversation!.isPendingRequest) {
        state = state.copyWith(
          conversation: state.conversation!.copyWith(
            requestMessageCount:
                max(1, state.conversation!.requestMessageCount),
          ),
        );
      }
      await _persistCache();
    } on ChatApiException catch (apiErr) {
      if (apiErr.isRequestPending && state.conversation != null) {
        final filtered = state.messages
            .where((m) => m.clientMessageId != clientMessageId)
            .toList();
        state = state.copyWith(
          messages: filtered,
          conversation: state.conversation!.copyWith(
            requestStatus: ConversationRequestStatus.requestPending,
            requestMessageCount: max(1, state.conversation!.requestMessageCount),
          ),
          errorMessage: apiErr.message,
        );
        return;
      }
      if (apiErr.isUserBlocked && state.conversation != null) {
        final filtered = state.messages
            .where((m) => m.clientMessageId != clientMessageId)
            .toList();
        state = state.copyWith(
          messages: filtered,
          conversation: state.conversation!.copyWith(isBlocked: true),
          errorMessage: apiErr.message,
        );
        return;
      }
      final updated = state.messages.map((m) {
        if (m.clientMessageId == clientMessageId || m.id == clientMessageId) {
          return m.copyWith(
            status: MessageStatus.pending,
            sendError: apiErr.message,
          );
        }
        return m;
      }).toList();
      state = state.copyWith(messages: updated, errorMessage: apiErr.message);
    } catch (e) {
      final updated = state.messages.map((m) {
        if (m.clientMessageId == clientMessageId || m.id == clientMessageId) {
          return m.copyWith(
            status: MessageStatus.pending,
            sendError: 'Tap to retry',
          );
        }
        return m;
      }).toList();
      state = state.copyWith(messages: updated);
    }
  }

  /// Retries sending an unsent message keeping the EXACT same `clientMessageId`.
  Future<void> retryMessage(ChatMessage msg) async {
    if (msg.clientMessageId.isEmpty && msg.id.isEmpty) return;
    await sendMessage(
      msg.text,
      attachments: msg.attachments,
      retryClientMessageId:
          msg.clientMessageId.isNotEmpty ? msg.clientMessageId : msg.id,
    );
  }

  /// Uploads a chat attachment reporting real processing stages before sending.
  Future<MessageAttachment?> uploadAndSendAttachment({
    required String filePath,
    required AttachmentType type,
    String? originalName,
    int? fileSize,
    Uint8List? fileBytes,
    String caption = '',
  }) async {
    state = state.copyWith(
      uploadingStage: AttachmentProcessingStage.uploading,
      uploadingProgress: 0.05,
      clearError: true,
    );
    try {
      final att = await _repo.uploadAttachmentWithProgress(
        filePath,
        type,
        originalName: originalName,
        fileSize: fileSize,
        fileBytes: fileBytes,
        onProgress: (stage, progress) {
          if (mounted) {
            state = state.copyWith(
              uploadingStage: stage,
              uploadingProgress: progress,
            );
          }
        },
      );
      if (mounted) {
        state = state.copyWith(clearUploading: true);
      }
      await sendMessage(caption, attachment: att);
      return att;
    } catch (e) {
      if (mounted) {
        state = state.copyWith(
          clearUploading: true,
          errorMessage: e.toString().split('\n').first,
        );
      }
      rethrow;
    }
  }

  void sendTyping(bool isTyping) {
    final convId = _conversationId;
    if (convId == null ||
        convId.isEmpty ||
        _isPendingRequest ||
        state.isComposerLocked) {
      return;
    }

    _selfTypingIdleTimer?.cancel();
    if (isTyping) {
      if (!_lastEmittedTyping) {
        _lastEmittedTyping = true;
        _socketService.sendTyping(convId, true);
      }
      _selfTypingIdleTimer = Timer(const Duration(seconds: 3), () {
        if (_lastEmittedTyping) {
          _lastEmittedTyping = false;
          _socketService.sendTyping(convId, false);
        }
      });
    } else if (_lastEmittedTyping) {
      _lastEmittedTyping = false;
      _socketService.sendTyping(convId, false);
    }
  }

  void setTyping(bool isTyping) => sendTyping(isTyping);

  @visibleForTesting
  Future<void> syncMissedMessagesForTest() => _syncMissedMessages();

  Future<String> acceptRequest() async {
    final reqId = _requestId ?? state.activeRequestId ?? _conversationId;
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
          requestStatus: ConversationRequestStatus.accepted,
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

  Future<void> declineRequest({String? reason, bool block = false}) async {
    final reqId = _requestId ?? state.activeRequestId ?? _conversationId;
    if (reqId == null || reqId.isEmpty) return;

    if (block) {
      await _repo.declineRequestWithOptions(reqId, reason: reason, block: true);
    } else {
      await _repo.declineRequest(reqId, reason: reason);
    }
    state = state.copyWith(
      messages: const [],
      clearRequestId: true,
      isPendingRequest: false,
      conversation: state.conversation?.copyWith(
        requestStatus: ConversationRequestStatus.declined,
        isAccepted: false,
        isBlocked: block || (state.conversation?.isBlocked ?? false),
      ),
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
    await _persistCache();
  }

  Future<void> editMessage(String messageId, String newContent) async {
    final convId = _conversationId;
    if (convId == null || convId.isEmpty) return;

    final edited = await _repo.editMessage(convId, messageId, newContent);
    _reconcileMessage(edited.copyWith(isEdited: true));
    await _persistCache();
  }

  Future<void> blockUser({String? reason}) async {
    final conv = state.conversation;
    if (conv != null) {
      await _repo.blockUser(conv.peerId, reason: reason);
      state = state.copyWith(
        conversation: conv.copyWith(isBlocked: true),
        isTyping: false,
      );
      onBlockStateChanged?.call(conv.peerId, true);
    }
  }

  Future<void> unblockUser() async {
    final conv = state.conversation;
    if (conv == null || conv.peerId.isEmpty) return;

    await _repo.unblockUser(conv.peerId);
    if (!mounted) return;
    state = state.copyWith(
      conversation: conv.copyWith(isBlocked: false),
      clearError: true,
    );
    onBlockStateChanged?.call(conv.peerId, false);
    await loadThread();
  }

  Future<void> syncAfterBlockChange({required bool peerBlockedByMe}) async {
    final conv = state.conversation;
    if (!mounted || conv == null) return;
    if (peerBlockedByMe) {
      if (!conv.isBlocked) {
        state = state.copyWith(
          conversation: conv.copyWith(isBlocked: true),
          isTyping: false,
        );
      }
      return;
    }

    state = state.copyWith(
      conversation: conv.copyWith(isBlocked: false),
      clearError: true,
    );
    await loadThread();
  }

  Future<void> reportUser(
    String reason, {
    String? details,
    bool blockUser = false,
  }) async {
    if (state.conversation != null && _conversationId != null) {
      await _repo.reportIncident(
        targetUserId: state.conversation!.peerId,
        reason: reason,
        details: details,
        conversationId: _conversationId!,
        targetType: 'USER',
        blockUser: blockUser,
      );
      if (blockUser) {
        final peerId = state.conversation!.peerId;
        state = state.copyWith(
          conversation: state.conversation!.copyWith(isBlocked: true),
          isTyping: false,
        );
        onBlockStateChanged?.call(peerId, true);
      }
    }
  }

  Future<void> reportMessage(
    String messageId,
    String reason, {
    String? details,
    bool blockUser = false,
  }) async {
    if (state.conversation != null && _conversationId != null) {
      await _repo.reportIncident(
        targetUserId: messageId,
        reason: reason,
        details: details,
        conversationId: _conversationId!,
        targetType: 'MESSAGE',
        blockUser: blockUser,
      );
      if (blockUser) {
        final peerId = state.conversation!.peerId;
        state = state.copyWith(
          conversation: state.conversation!.copyWith(isBlocked: true),
          isTyping: false,
        );
        onBlockStateChanged?.call(peerId, true);
      }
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
  return ChatThreadNotifier(
    repo,
    socketService,
    id,
    onBlockStateChanged: (peerId, isBlocked) {
      final current = Set<String>.from(ref.read(blockedUserIdsProvider));
      if (isBlocked) {
        current.add(peerId);
      } else {
        current.remove(peerId);
      }
      ref.read(blockedUserIdsProvider.notifier).state = current;
      ref.read(blockSyncRevisionProvider.notifier).state++;
      ref.invalidate(conversationsProvider);
    },
  );
});
