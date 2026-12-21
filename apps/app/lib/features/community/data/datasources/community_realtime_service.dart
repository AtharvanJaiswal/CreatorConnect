import 'dart:async';
import 'dart:collection';
import 'package:flutter/foundation.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/config/env_config.dart';

enum CommunityLiveConnectionStatus {
  disconnected,
  connecting,
  connected,
  reconnecting,
  serverUnsupported,
}

@immutable
class CommunityRoomTarget {
  final String? communityId;
  final String normalizedCity;
  final String? postId;

  const CommunityRoomTarget({
    this.communityId,
    required this.normalizedCity,
    this.postId,
  });

  String get roomKey =>
      '${communityId ?? 'city:$normalizedCity'}|${postId ?? ''}';

  @override
  bool operator ==(Object other) {
    return other is CommunityRoomTarget &&
        other.communityId == communityId &&
        other.normalizedCity == normalizedCity &&
        other.postId == postId;
  }

  @override
  int get hashCode => Object.hash(communityId, normalizedCity, postId);
}

@immutable
class CommunityRealtimeEvent {
  final String eventId;
  final String eventType;
  final String? entityId;
  final String? communityId;
  final String? city;
  final String? actorId;
  final DateTime? timestamp;
  final Map<String, dynamic> payload;

  const CommunityRealtimeEvent({
    required this.eventId,
    required this.eventType,
    this.entityId,
    this.communityId,
    this.city,
    this.actorId,
    this.timestamp,
    this.payload = const {},
  });

  factory CommunityRealtimeEvent.fromSocket(
    String eventName,
    Map<String, dynamic> raw,
  ) {
    final payload = raw['payload'] is Map
        ? Map<String, dynamic>.from(raw['payload'] as Map)
        : raw;

    final rawEventType =
        (raw['eventType'] as String?)?.trim() ?? eventName.trim();

    final entityId =
        raw['entityId'] as String? ??
        raw['aggregateId'] as String? ??
        payload['postId'] as String? ??
        payload['commentId'] as String? ??
        payload['eventId'] as String? ??
        payload['id'] as String?;

    final rawTs =
        raw['timestamp'] ??
        raw['committedAt'] ??
        payload['updatedAt'] ??
        payload['createdAt'] ??
        payload['deletedAt'];
    final parsedTs = rawTs is String ? DateTime.tryParse(rawTs)?.toUtc() : null;

    final eventId = (raw['eventId'] as String?)?.trim().isNotEmpty == true
        ? (raw['eventId'] as String).trim()
        : '$rawEventType:${entityId ?? ''}:${parsedTs?.toIso8601String() ?? payload.hashCode}';

    return CommunityRealtimeEvent(
      eventId: eventId,
      eventType: rawEventType,
      entityId: entityId,
      communityId:
          raw['communityId'] as String? ?? payload['communityId'] as String?,
      city: raw['city'] as String? ?? payload['city'] as String?,
      actorId:
          raw['actorId'] as String? ??
          payload['actorId'] as String? ??
          payload['userId'] as String? ??
          payload['authorId'] as String?,
      timestamp: parsedTs,
      payload: payload,
    );
  }
}

/// Manages Socket.IO connection, room join/leave, idempotent event deduplication,
/// timestamp ordering, and reconnect reconciliation for Module J community feeds.
class CommunityRealtimeService {
  static const List<String> _supportedSocketEvents = [
    'community:post:created',
    'community:post:updated',
    'community:post:deleted',
    'community:post:moderated',
    'community:post:reaction_changed',
    'community:comment:created',
    'community:comment:updated',
    'community:comment:deleted',
    'community:comment:reaction_changed',
    'community:event:created',
    'community:event:updated',
    'community:event:cancelled',
    'community:event:rsvp_changed',
    'community:membership:updated',
  ];

  io.Socket? _socket;
  String? _currentToken;
  CommunityRoomTarget? _activeRoom;
  CommunityLiveConnectionStatus _status =
      CommunityLiveConnectionStatus.disconnected;
  bool _hasConnectedOnce = false;
  bool _disposed = false;

  // Bounded LRU cache of processed eventIds for idempotent delivery
  static const int _maxSeenEvents = 500;
  final LinkedHashSet<String> _seenEventIds = LinkedHashSet<String>();
  final Map<String, DateTime> _latestEntityTimestamps = <String, DateTime>{};

  final _statusController =
      StreamController<CommunityLiveConnectionStatus>.broadcast();
  final _eventController = StreamController<CommunityRealtimeEvent>.broadcast();
  final _reconnectController = StreamController<void>.broadcast();

  Stream<CommunityLiveConnectionStatus> get onStatusChange =>
      _statusController.stream;
  Stream<CommunityRealtimeEvent> get onEvent => _eventController.stream;
  Stream<void> get onReconnected => _reconnectController.stream;

  CommunityLiveConnectionStatus get status => _status;
  CommunityRoomTarget? get activeRoom => _activeRoom;
  bool get isConnected => _socket?.connected ?? false;

  void _setStatus(CommunityLiveConnectionStatus next) {
    if (_disposed || _status == next) return;
    _status = next;
    _statusController.add(next);
  }

  /// Resolves the latest valid Supabase access token safely.
  String? Function()? _tokenResolver;

  String? _resolveAccessToken() {
    if (_tokenResolver != null) {
      return _tokenResolver!();
    }
    try {
      return Supabase.instance.client.auth.currentSession?.accessToken;
    } catch (_) {
      return null;
    }
  }

  void setTokenResolver(String? Function()? resolver) {
    _tokenResolver = resolver;
  }

  /// Connects (or reuses existing connection) to the realtime Socket.IO server.
  void connect({String? token, String? url}) {
    if (_disposed) return;
    final resolvedToken = token ?? _resolveAccessToken();
    if (resolvedToken == null || resolvedToken.isEmpty) {
      _setStatus(CommunityLiveConnectionStatus.disconnected);
      return;
    }

    if (_socket != null &&
        _socket!.connected &&
        _currentToken == resolvedToken) {
      if (_activeRoom != null &&
          _status != CommunityLiveConnectionStatus.serverUnsupported) {
        _joinRoom(_activeRoom!);
      }
      return;
    }

    disconnect(preserveRoom: true);
    _currentToken = resolvedToken;
    _hasConnectedOnce = false;
    _setStatus(CommunityLiveConnectionStatus.connecting);

    final targetUrl = url ?? EnvironmentConfig.current.realtimeUrl;
    try {
      final socket = io.io(
        targetUrl,
        io.OptionBuilder()
            .setTransports(['websocket'])
            .disableAutoConnect()
            .setAuth({'token': resolvedToken})
            .setExtraHeaders({'Authorization': 'Bearer $resolvedToken'})
            .enableReconnection()
            .setReconnectionDelay(1000)
            .setReconnectionDelayMax(6000)
            .setReconnectionAttempts(10)
            .build(),
      );

      socket.onConnect((_) {
        if (_disposed) return;
        final isReconnect = _hasConnectedOnce;
        _hasConnectedOnce = true;
        _setStatus(CommunityLiveConnectionStatus.connected);
        if (_activeRoom != null) {
          _joinRoom(_activeRoom!);
        }
        if (isReconnect) {
          _reconnectController.add(null);
        }
      });

      socket.onDisconnect((_) {
        if (_disposed) return;
        _setStatus(CommunityLiveConnectionStatus.reconnecting);
      });

      socket.onConnectError((err) {
        debugPrint('[CommunityRealtimeService] Connection error: $err');
        if (_disposed) return;
        _setStatus(CommunityLiveConnectionStatus.disconnected);
      });

      socket.onReconnectAttempt((_) {
        if (_disposed) return;
        final fresh = _resolveAccessToken();
        if (fresh != null && fresh.isNotEmpty) {
          _currentToken = fresh;
          socket.auth = {'token': fresh};
        }
        _setStatus(CommunityLiveConnectionStatus.reconnecting);
      });

      for (final eventName in _supportedSocketEvents) {
        socket.on(eventName, (data) {
          if (data is Map) {
            ingestRawSocketEvent(eventName, Map<String, dynamic>.from(data));
          }
        });
      }

      _socket = socket;
      socket.connect();
    } catch (e) {
      debugPrint('[CommunityRealtimeService] Socket init failed: $e');
      _setStatus(CommunityLiveConnectionStatus.disconnected);
    }
  }

  /// Updates the active community/city/post room subscription atomically.
  Future<bool> setActiveRoom(CommunityRoomTarget? nextRoom) async {
    final prev = _activeRoom;
    if (prev == nextRoom) {
      if (nextRoom != null &&
          isConnected &&
          _status != CommunityLiveConnectionStatus.serverUnsupported) {
        return _joinRoom(nextRoom);
      }
      return true;
    }

    if (prev != null && isConnected) {
      await _leaveRoom(prev);
    }
    _activeRoom = nextRoom;
    if (nextRoom == null || !isConnected) {
      return false;
    }
    return _joinRoom(nextRoom);
  }

  Future<bool> _joinRoom(CommunityRoomTarget target) async {
    final socket = _socket;
    if (socket == null || !socket.connected) return false;

    final completer = Completer<bool>();
    socket.emitWithAck(
      'community:join',
      {
        if (target.communityId != null) 'communityId': target.communityId,
        'city': target.normalizedCity,
        if (target.postId != null) 'postId': target.postId,
      },
      ack: (res) {
        if (completer.isCompleted) return;
        if (res is Map && res['success'] == true) {
          _setStatus(CommunityLiveConnectionStatus.connected);
          completer.complete(true);
        } else {
          final code = res is Map ? (res['error']?['code'] as String?) : null;
          if (code == 'UNSUPPORTED' || code == 'NOT_IMPLEMENTED') {
            _setStatus(CommunityLiveConnectionStatus.serverUnsupported);
          }
          completer.complete(false);
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 3),
      onTimeout: () {
        // Current backend realtime server only registers conversation:* handlers
        // and does not respond to community:join acks.
        _setStatus(CommunityLiveConnectionStatus.serverUnsupported);
        return false;
      },
    );
  }

  Future<void> _leaveRoom(CommunityRoomTarget target) async {
    final socket = _socket;
    if (socket == null || !socket.connected) return;
    try {
      socket.emit('community:leave', {
        if (target.communityId != null) 'communityId': target.communityId,
        'city': target.normalizedCity,
        if (target.postId != null) 'postId': target.postId,
      });
    } catch (_) {}
  }

  /// Parses, deduplicates by eventId, checks ordering, and dispatches an event.
  /// Exposed cleanly so both Socket.IO listeners and unit tests share one path.
  bool ingestRawSocketEvent(String eventName, Map<String, dynamic> raw) {
    final event = CommunityRealtimeEvent.fromSocket(eventName, raw);
    return ingestEvent(event);
  }

  bool ingestEvent(CommunityRealtimeEvent event) {
    if (_disposed) return false;
    if (_seenEventIds.contains(event.eventId)) {
      return false;
    }

    // Ordering protection: ignore out-of-order older state mutations per entity+category
    final entityKey = _orderingKeyFor(event);
    if (entityKey != null && event.timestamp != null) {
      final prevTs = _latestEntityTimestamps[entityKey];
      if (prevTs != null && event.timestamp!.isBefore(prevTs)) {
        return false;
      }
      _latestEntityTimestamps[entityKey] = event.timestamp!;
    }

    _recordSeenEvent(event.eventId);
    _eventController.add(event);
    return true;
  }

  String? _orderingKeyFor(CommunityRealtimeEvent event) {
    final id = event.entityId;
    if (id == null || id.isEmpty) return null;
    if (event.eventType.contains('reaction_changed')) {
      return 'reaction:$id';
    }
    if (event.eventType.startsWith('community:post:')) {
      return 'post:$id';
    }
    if (event.eventType.startsWith('community:comment:')) {
      return 'comment:$id';
    }
    if (event.eventType.startsWith('community:event:')) {
      return 'event:$id';
    }
    return null;
  }

  void _recordSeenEvent(String eventId) {
    _seenEventIds.add(eventId);
    if (_seenEventIds.length > _maxSeenEvents) {
      _seenEventIds.remove(_seenEventIds.first);
    }
  }

  /// Clears connection and caches across account switch / sign-out.
  void resetSession() {
    disconnect(preserveRoom: false);
    _seenEventIds.clear();
    _latestEntityTimestamps.clear();
  }

  void disconnect({bool preserveRoom = false}) {
    if (!preserveRoom) {
      _activeRoom = null;
    }
    _currentToken = null;
    try {
      _socket?.disconnect();
      _socket?.dispose();
    } catch (_) {}
    _socket = null;
    _setStatus(CommunityLiveConnectionStatus.disconnected);
  }

  void dispose() {
    _disposed = true;
    resetSession();
    _statusController.close();
    _eventController.close();
    _reconnectController.close();
  }
}
