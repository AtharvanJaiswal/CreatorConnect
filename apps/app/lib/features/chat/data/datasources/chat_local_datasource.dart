import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../../domain/entities/chat_entities.dart';

class ChatLocalDataSource {
  static const String _messagesPrefix = 'cc_chat_msgs_';
  static const String _readPrefix = 'cc_chat_read_';

  final SharedPreferences? _prefs;

  ChatLocalDataSource({SharedPreferences? prefs}) : _prefs = prefs;

  Future<SharedPreferences> _getPrefs() async {
    return _prefs ?? await SharedPreferences.getInstance();
  }

  String _scopedMessagesKey(String conversationId, {String? userId}) {
    final uid = (userId ?? '').trim();
    return uid.isEmpty
        ? '$_messagesPrefix$conversationId'
        : '$_messagesPrefix${uid}_$conversationId';
  }

  Future<void> saveCachedMessages(
    String conversationId,
    List<ChatMessage> messages, {
    String? userId,
  }) async {
    try {
      final prefs = await _getPrefs();
      final list = messages.map((m) => m.toJson()).toList();
      await prefs.setString(
        _scopedMessagesKey(conversationId, userId: userId),
        jsonEncode(list),
      );
    } catch (_) {}
  }

  Future<List<ChatMessage>?> getCachedMessages(
    String conversationId, {
    String? userId,
  }) async {
    try {
      final prefs = await _getPrefs();
      final raw = prefs.getString(
        _scopedMessagesKey(conversationId, userId: userId),
      );
      if (raw != null && raw.isNotEmpty) {
        final list = jsonDecode(raw) as List<dynamic>;
        return list
            .whereType<Map>()
            .map((e) => ChatMessage.fromJson(Map<String, dynamic>.from(e)))
            .toList();
      }
    } catch (_) {}
    return null;
  }

  Future<void> markConversationRead(String conversationId) async {
    try {
      final prefs = await _getPrefs();
      await prefs.setBool('$_readPrefix$conversationId', true);
    } catch (_) {}
  }

  /// Clears all local chat caches on sign-out or account switch to prevent
  /// cross-account leakage of messages and read states.
  Future<void> clearAllCaches() async {
    try {
      final prefs = await _getPrefs();
      final keysToRemove = prefs
          .getKeys()
          .where(
            (k) =>
                k.startsWith(_messagesPrefix) ||
                k.startsWith(_readPrefix),
          )
          .toList();
      for (final key in keysToRemove) {
        await prefs.remove(key);
      }
    } catch (_) {}
  }
}
