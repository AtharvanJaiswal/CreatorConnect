import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import '../../../../core/config/env_config.dart';

/// Service managing real-time WebSocket communication via Socket.IO with port 3001
class ChatSocketService {
  io.Socket? _socket;
  String? _currentToken;
  String? _currentRoom;

  final _connectionStateController = StreamController<bool>.broadcast();
  final _messageCreatedController = StreamController<Map<String, dynamic>>.broadcast();
  final _messageUpdatedController = StreamController<Map<String, dynamic>>.broadcast();
  final _messageDeletedController = StreamController<Map<String, dynamic>>.broadcast();
  final _messageDeliveredController = StreamController<Map<String, dynamic>>.broadcast();
  final _messageReadController = StreamController<Map<String, dynamic>>.broadcast();
  final _typingController = StreamController<Map<String, dynamic>>.broadcast();
  final _messageRequestEventController = StreamController<Map<String, dynamic>>.broadcast();

  Stream<bool> get onConnectionChange => _connectionStateController.stream;
  Stream<Map<String, dynamic>> get onMessageCreated => _messageCreatedController.stream;
  Stream<Map<String, dynamic>> get onMessageUpdated => _messageUpdatedController.stream;
  Stream<Map<String, dynamic>> get onMessageDeleted => _messageDeletedController.stream;
  Stream<Map<String, dynamic>> get onMessageDelivered => _messageDeliveredController.stream;
  Stream<Map<String, dynamic>> get onMessageRead => _messageReadController.stream;
  Stream<Map<String, dynamic>> get onTyping => _typingController.stream;
  Stream<Map<String, dynamic>> get onMessageRequestEvent => _messageRequestEventController.stream;

  bool get isConnected => _socket?.connected ?? false;
  String? get currentRoom => _currentRoom;

  /// Connects to Socket.IO server with Bearer auth token
  void connect({required String token, String? url}) {
    if (_socket != null && _socket!.connected && _currentToken == token) {
      return;
    }

    disconnect();

    _currentToken = token;
    final targetUrl = url ?? EnvironmentConfig.current.realtimeUrl;

    try {
      _socket = io.io(
        targetUrl,
        io.OptionBuilder()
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
        debugPrint('[ChatSocketService] Connected to $targetUrl');
        _connectionStateController.add(true);
        if (_currentRoom != null) {
          joinConversation(_currentRoom!);
        }
      });

      _socket!.onDisconnect((reason) {
        debugPrint('[ChatSocketService] Disconnected: $reason');
        _connectionStateController.add(false);
      });

      _socket!.onConnectError((err) {
        debugPrint('[ChatSocketService] Connection error: $err');
        _connectionStateController.add(false);
      });

      _socket!.onError((err) {
        debugPrint('[ChatSocketService] Socket error: $err');
      });

      // Register room & broadcast events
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

      // Message request notifications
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

  /// Joins a conversation room: `conversation:<conversationId>`
  Future<bool> joinConversation(String conversationId) async {
    _currentRoom = conversationId;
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
    if (_currentRoom == conversationId) {
      _currentRoom = null;
    }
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

  /// Sends a message via Socket.IO
  Future<Map<String, dynamic>?> sendMessage({
    required String conversationId,
    required String clientMessageId,
    required String content,
    List<String>? mediaAssetIds,
  }) async {
    if (_socket == null || !_socket!.connected) return null;

    final completer = Completer<Map<String, dynamic>?>();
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
        if (res is Map && res['success'] == true && res['data'] is Map) {
          completer.complete(Map<String, dynamic>.from(res['data'] as Map));
        } else {
          completer.complete(null);
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 8),
      onTimeout: () => null,
    );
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

  /// Disconnects socket and resets room tracking
  void disconnect() {
    _currentRoom = null;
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
    _messageRequestEventController.close();
  }
}

final chatSocketServiceProvider = Provider<ChatSocketService>((ref) {
  final service = ChatSocketService();
  ref.onDispose(() => service.dispose());
  return service;
});
