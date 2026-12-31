import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../../../../core/config/env_config.dart';
import '../../../../core/network/api_client.dart';

/// Structured Socket.IO ack result exposing server domain error codes (`USER_BLOCKED`, `CHAT_REQUEST_PENDING`, etc.)
class SocketAckResult {
  final bool success;
  final Map<String, dynamic>? data;
  final String? errorCode;
  final String? errorMessage;

  const SocketAckResult({
    required this.success,
    this.data,
    this.errorCode,
    this.errorMessage,
  });
}

/// Service managing real-time WebSocket communication via Socket.IO (`EnvironmentConfig.current.realtimeUrl`)
class ChatSocketService {
  static const String socketPath = '/socket.io';
  io.Socket? _socket;
  String? _currentToken;
  bool _isRefreshingAuth = false;
  final Set<String> _joinedRooms = <String>{};
  final Set<String> _subscribedPresenceUserIds = <String>{};
  Timer? _heartbeatTimer;
  bool _isAppActive = true;

  final _connectionStateController = StreamController<bool>.broadcast();
  final _messageCreatedController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _messageUpdatedController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _messageDeletedController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _messageDeliveredController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _messageReadController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _typingController = StreamController<Map<String, dynamic>>.broadcast();
  final _requestUpdatedController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _conversationBlockedController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _presenceUpdatedController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _messageRequestEventController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _notificationNewController =
      StreamController<Map<String, dynamic>>.broadcast();
  final _notificationUpdatedController =
      StreamController<Map<String, dynamic>>.broadcast();

  Stream<bool> get onConnectionChange => _connectionStateController.stream;
  Stream<Map<String, dynamic>> get onMessageCreated =>
      _messageCreatedController.stream;
  Stream<Map<String, dynamic>> get onMessageUpdated =>
      _messageUpdatedController.stream;
  Stream<Map<String, dynamic>> get onMessageDeleted =>
      _messageDeletedController.stream;
  Stream<Map<String, dynamic>> get onMessageDelivered =>
      _messageDeliveredController.stream;
  Stream<Map<String, dynamic>> get onMessageRead =>
      _messageReadController.stream;
  Stream<Map<String, dynamic>> get onTyping => _typingController.stream;
  Stream<Map<String, dynamic>> get onRequestUpdated =>
      _requestUpdatedController.stream;
  Stream<Map<String, dynamic>> get onConversationBlocked =>
      _conversationBlockedController.stream;
  Stream<Map<String, dynamic>> get onPresenceUpdated =>
      _presenceUpdatedController.stream;
  Stream<Map<String, dynamic>> get onMessageRequestEvent =>
      _messageRequestEventController.stream;
  Stream<Map<String, dynamic>> get onNotificationNew =>
      _notificationNewController.stream;
  Stream<Map<String, dynamic>> get onNotificationUpdated =>
      _notificationUpdatedController.stream;

  bool get isConnected => _socket?.connected ?? false;
  String? get currentRoom => _joinedRooms.isEmpty ? null : _joinedRooms.last;

  /// Updates app lifecycle state so presence heartbeat stops when backgrounded.
  void setAppActive(bool active) {
    _isAppActive = active;
    if (active && isConnected) {
      _startHeartbeat();
      emitPresenceHeartbeat();
    } else if (!active) {
      _stopHeartbeat();
    }
  }

  /// Connects to Socket.IO server with Bearer auth token
  void connect({required String token, String? url}) {
    if (_socket != null && _socket!.connected && _currentToken == token) {
      return;
    }

    disconnect(clearSubscriptions: false);

    _currentToken = token;
    final targetUrl = url ?? EnvironmentConfig.current.realtimeUrl;

    try {
      _socket = io.io(
        targetUrl,
        io.OptionBuilder()
            .setPath(socketPath)
            .setTransports(['websocket'])
            .disableAutoConnect()
            .setAuth({'token': token})
            .setExtraHeaders({'Authorization': 'Bearer $token'})
            .enableReconnection()
            .setReconnectionDelay(1000)
            .setReconnectionDelayMax(5000)
            .setReconnectionAttempts(15)
            .build(),
      );

      _socket!.onConnect((_) {
        debugPrint('[ChatSocketService] Connected to $targetUrl$socketPath');
        _connectionStateController.add(true);
        if (_isAppActive) {
          _startHeartbeat();
          emitPresenceHeartbeat();
        }
        // Rejoin active rooms and presence subscriptions after reconnect
        for (final roomId in _joinedRooms.toList()) {
          joinConversation(roomId);
        }
        if (_subscribedPresenceUserIds.isNotEmpty) {
          subscribePresence(_subscribedPresenceUserIds.toList());
        }
      });

      _socket!.onDisconnect((reason) {
        debugPrint('[ChatSocketService] Disconnected: $reason');
        _stopHeartbeat();
        _connectionStateController.add(false);
      });

      _socket!.onConnectError((err) {
        debugPrint('[ChatSocketService] Connection error: $err');
        _stopHeartbeat();
        _connectionStateController.add(false);
        unawaited(_refreshSocketAuthIfNeeded(targetUrl, err));
      });

      _socket!.onError((err) {
        debugPrint('[ChatSocketService] Socket error: $err');
      });

      _socket!.on('message:created', (data) {
        if (data is Map) {
          _messageCreatedController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('message:updated', (data) {
        if (data is Map) {
          _messageUpdatedController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('message:deleted', (data) {
        if (data is Map) {
          _messageDeletedController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('message:delivered', (data) {
        if (data is Map) {
          _messageDeliveredController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('message:read', (data) {
        if (data is Map) {
          _messageReadController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('conversation:typing', (data) {
        if (data is Map) {
          _typingController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('conversation:request_updated', (data) {
        if (data is Map) {
          _requestUpdatedController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('conversation:blocked', (data) {
        if (data is Map) {
          _conversationBlockedController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('presence:updated', (data) {
        if (data is Map) {
          _presenceUpdatedController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('notification:new', (data) {
        if (data is Map) {
          _notificationNewController.add(Map<String, dynamic>.from(data));
        }
      });

      _socket!.on('notification:updated', (data) {
        if (data is Map) {
          _notificationUpdatedController.add(Map<String, dynamic>.from(data));
        }
      });

      for (final event in [
        'message_request:created',
        'message_request:accepted',
        'message_request:declined',
        'message_request:cancelled',
        'message_request:expired',
      ]) {
        _socket!.on(event, (data) {
          if (data is Map) {
            final map = Map<String, dynamic>.from(data);
            map['eventType'] = event;
            _messageRequestEventController.add(map);
          }
        });
      }

      _socket!.connect();
    } catch (e) {
      debugPrint('[ChatSocketService] Failed to initialize socket: $e');
    }
  }

  Future<void> _refreshSocketAuthIfNeeded(String targetUrl, dynamic err) async {
    if (_isRefreshingAuth) return;
    final msg = err.toString().toLowerCase();
    final looksAuthError = msg.contains('token') ||
        msg.contains('unauthorized') ||
        msg.contains('expired') ||
        msg.contains('auth') ||
        msg.contains('401');
    if (!looksAuthError) return;
    _isRefreshingAuth = true;
    try {
      final freshToken =
          await ApiClient.refreshSessionSingleFlight() ??
          await ApiClient.getValidAccessToken();
      if (freshToken != null &&
          freshToken.isNotEmpty &&
          freshToken != _currentToken) {
        connect(token: freshToken, url: targetUrl);
      }
    } catch (_) {
    } finally {
      _isRefreshingAuth = false;
    }
  }

  void _startHeartbeat() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = Timer.periodic(
      const Duration(seconds: 25),
      (_) => emitPresenceHeartbeat(),
    );
  }

  void _stopHeartbeat() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
  }

  void emitPresenceHeartbeat() {
    if (_socket != null && _socket!.connected && _isAppActive) {
      _socket!.emit('presence:heartbeat', const <String, dynamic>{});
    }
  }

  Future<bool> subscribePresence(List<String> userIds) async {
    final cleaned = userIds.where((id) => id.trim().isNotEmpty).toSet();
    if (cleaned.isEmpty) return false;
    _subscribedPresenceUserIds
      ..clear()
      ..addAll(cleaned.take(50));

    if (_socket == null || !_socket!.connected) return false;

    final completer = Completer<bool>();
    _socket!.emitWithAck(
      'presence:subscribe',
      {'userIds': _subscribedPresenceUserIds.toList()},
      ack: (res) {
        if (res is Map && res['success'] == true) {
          completer.complete(true);
        } else {
          completer.complete(false);
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 5),
      onTimeout: () => false,
    );
  }

  /// Joins a conversation room: `conversation:<conversationId>`
  Future<bool> joinConversation(String conversationId) async {
    if (conversationId.trim().isEmpty) return false;
    _joinedRooms.add(conversationId);
    if (_socket == null || !_socket!.connected) return false;

    final completer = Completer<bool>();
    _socket!.emitWithAck(
      'conversation:join',
      {'conversationId': conversationId},
      ack: (res) {
        if (res is Map && res['success'] == true) {
          completer.complete(true);
        } else {
          completer.complete(false);
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 5),
      onTimeout: () => false,
    );
  }

  /// Leaves a conversation room
  Future<bool> leaveConversation(String conversationId) async {
    _joinedRooms.remove(conversationId);
    if (_socket == null || !_socket!.connected) return false;

    final completer = Completer<bool>();
    _socket!.emitWithAck(
      'conversation:leave',
      {'conversationId': conversationId},
      ack: (res) {
        if (res is Map && res['success'] == true) {
          completer.complete(true);
        } else {
          completer.complete(false);
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 5),
      onTimeout: () => false,
    );
  }

  /// Fetches new messages since a sequence number for reconnecting clients
  Future<Map<String, dynamic>?> syncConversation(
    String conversationId,
    String sinceSequence,
  ) async {
    if (_socket == null || !_socket!.connected) return null;

    final completer = Completer<Map<String, dynamic>?>();
    _socket!.emitWithAck(
      'conversation:sync',
      {
        'conversationId': conversationId,
        'sinceSequence': sinceSequence,
      },
      ack: (res) {
        if (res is Map && res['success'] == true && res['data'] is Map) {
          completer.complete(Map<String, dynamic>.from(res['data'] as Map));
        } else {
          completer.complete(null);
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 5),
      onTimeout: () => null,
    );
  }

  /// Sends a message via Socket.IO with structured ack error reporting
  Future<SocketAckResult> sendMessageDetailed({
    required String conversationId,
    required String clientMessageId,
    required String content,
    List<String>? mediaAssetIds,
  }) async {
    if (_socket == null || !_socket!.connected) {
      // Allow FakeChatSocketService subclasses in tests to intercept via sendMessage()
      final fallback = await sendMessage(
        conversationId: conversationId,
        clientMessageId: clientMessageId,
        content: content,
        mediaAssetIds: mediaAssetIds,
      );
      if (fallback != null) {
        return SocketAckResult(success: true, data: fallback);
      }
      return const SocketAckResult(
        success: false,
        errorCode: 'SOCKET_DISCONNECTED',
      );
    }

    final completer = Completer<SocketAckResult>();
    _socket!.emitWithAck(
      'message:send',
      {
        'conversationId': conversationId,
        'clientMessageId': clientMessageId,
        'content': content,
        if (mediaAssetIds != null && mediaAssetIds.isNotEmpty)
          'mediaAssetIds': mediaAssetIds,
      },
      ack: (res) {
        if (res is Map) {
          if (res['success'] == true && res['data'] is Map) {
            completer.complete(
              SocketAckResult(
                success: true,
                data: Map<String, dynamic>.from(res['data'] as Map),
              ),
            );
          } else {
            completer.complete(
              SocketAckResult(
                success: false,
                errorCode: res['code']?.toString(),
                errorMessage:
                    (res['error'] ?? res['message'])?.toString(),
              ),
            );
          }
        } else {
          completer.complete(const SocketAckResult(success: false));
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 8),
      onTimeout: () => const SocketAckResult(
        success: false,
        errorCode: 'SOCKET_TIMEOUT',
      ),
    );
  }

  /// Legacy helper delegating to [sendMessageDetailed]
  Future<Map<String, dynamic>?> sendMessage({
    required String conversationId,
    required String clientMessageId,
    required String content,
    List<String>? mediaAssetIds,
  }) async {
    final res = await sendMessageDetailed(
      conversationId: conversationId,
      clientMessageId: clientMessageId,
      content: content,
      mediaAssetIds: mediaAssetIds,
    );
    return res.success ? res.data : null;
  }

  /// Emits ephemeral typing indicator
  void sendTyping(String conversationId, bool isTyping) {
    if (_socket != null && _socket!.connected) {
      _socket!.emit('conversation:typing', {
        'conversationId': conversationId,
        'isTyping': isTyping,
      });
    }
  }

  /// Acknowledges message delivery up to sequence
  void markDelivered(String conversationId, String sequence) {
    if (_socket != null && _socket!.connected) {
      _socket!.emit('message:delivered', {
        'conversationId': conversationId,
        'sequence': sequence,
      });
    }
  }

  /// Acknowledges message read up to sequence
  void markRead(String conversationId, String sequence) {
    if (_socket != null && _socket!.connected) {
      _socket!.emit('message:read', {
        'conversationId': conversationId,
        'sequence': sequence,
      });
    }
  }

  /// Disconnects socket and optionally clears room/presence subscriptions (true on logout)
  void disconnect({bool clearSubscriptions = true}) {
    _stopHeartbeat();
    if (clearSubscriptions) {
      _joinedRooms.clear();
      _subscribedPresenceUserIds.clear();
    }
    _currentToken = null;
    try {
      _socket?.disconnect();
      _socket?.dispose();
    } catch (_) {}
    _socket = null;
  }

  void dispose() {
    disconnect();
    _connectionStateController.close();
    _messageCreatedController.close();
    _messageUpdatedController.close();
    _messageDeletedController.close();
    _messageDeliveredController.close();
    _messageReadController.close();
    _typingController.close();
    _requestUpdatedController.close();
    _conversationBlockedController.close();
    _presenceUpdatedController.close();
    _messageRequestEventController.close();
    _notificationNewController.close();
    _notificationUpdatedController.close();
  }
}

final chatSocketServiceProvider = Provider<ChatSocketService>((ref) {
  final service = ChatSocketService();
  ref.onDispose(() => service.dispose());
  return service;
});
