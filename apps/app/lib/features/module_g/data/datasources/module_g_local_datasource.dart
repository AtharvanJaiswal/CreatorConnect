import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../../domain/entities/module_g_entities.dart';

/// Local storage for Module G:
/// 1. Account-scoped local-only brief composer draft (since POST /api/v1/assignments creates PUBLISHED).
/// 2. Last-synced assignment feed snapshot for offline display.
/// 3. Session-scoped simulated payment receipt log (explicitly labeled local until backend payment history API ships).
class ModuleGLocalDataSource {
  static const String _localDraftPrefix = 'module_g_local_brief_draft_v1';
  static const String _cachedAssignmentsKey = 'module_g_cached_assignments_v1';
  static const String _cachedAssignmentsAtKey = 'module_g_cached_assignments_at_v1';
  static const String _paymentReceiptsPrefix = 'module_g_sim_payment_receipts_v1';

  String _draftKeyFor(String? userId) => (userId != null && userId.trim().isNotEmpty)
      ? '${_localDraftPrefix}_${userId.trim()}'
      : _localDraftPrefix;

  String _receiptKeyFor(String projectId, {String? userId}) =>
      (userId != null && userId.trim().isNotEmpty)
          ? '${_paymentReceiptsPrefix}_${userId.trim()}_$projectId'
          : '${_paymentReceiptsPrefix}_$projectId';

  Future<void> saveLocalBriefDraft(
    Map<String, dynamic> draft, {
    String? userId,
  }) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_draftKeyFor(userId), jsonEncode(draft));
    } catch (_) {}
  }

  Future<Map<String, dynamic>?> getLocalBriefDraft({String? userId}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_draftKeyFor(userId));
      if (raw == null || raw.isEmpty) return null;
      final decoded = jsonDecode(raw);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {}
    return null;
  }

  Future<void> clearLocalBriefDraft({String? userId}) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_draftKeyFor(userId));
      await prefs.remove(_localDraftPrefix);
    } catch (_) {}
  }

  Future<void> saveSimulatedPaymentReceipt(
    String projectId,
    Map<String, dynamic> receipt, {
    String? userId,
  }) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final key = _receiptKeyFor(projectId, userId: userId);
      final existing = await getSimulatedPaymentReceipts(projectId, userId: userId);
      final receiptId = (receipt['id'] ?? '').toString();
      final updated = [
        receipt,
        ...existing.where((r) => (r['id'] ?? '').toString() != receiptId),
      ].take(25).toList();
      await prefs.setString(key, jsonEncode(updated));
    } catch (_) {}
  }

  Future<List<Map<String, dynamic>>> getSimulatedPaymentReceipts(
    String projectId, {
    String? userId,
  }) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_receiptKeyFor(projectId, userId: userId));
      if (raw == null || raw.isEmpty) return const [];
      final decoded = jsonDecode(raw);
      if (decoded is List) {
        return decoded
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
    } catch (_) {}
    return const [];
  }

  Future<void> cacheDiscoveryAssignments(List<AssignmentEntity> items) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(
        _cachedAssignmentsKey,
        jsonEncode(items.map((e) => e.toJson()).toList()),
      );
      await prefs.setString(
        _cachedAssignmentsAtKey,
        DateTime.now().toUtc().toIso8601String(),
      );
    } catch (_) {}
  }

  Future<({List<AssignmentEntity> items, DateTime? cachedAt})>
      getCachedDiscoveryAssignments() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_cachedAssignmentsKey);
      final atRaw = prefs.getString(_cachedAssignmentsAtKey);
      final cachedAt = atRaw != null ? DateTime.tryParse(atRaw) : null;
      if (raw == null || raw.isEmpty) {
        return (items: const <AssignmentEntity>[], cachedAt: cachedAt);
      }
      final decoded = jsonDecode(raw);
      if (decoded is List) {
        final items = decoded
            .whereType<Map>()
            .map((e) => AssignmentEntity.fromJson(Map<String, dynamic>.from(e)))
            .toList();
        return (items: items, cachedAt: cachedAt);
      }
    } catch (_) {}
    return (items: const <AssignmentEntity>[], cachedAt: null);
  }

  Future<void> clearAllSessionCaches() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final keys = prefs.getKeys().where(
        (k) =>
            k.startsWith(_localDraftPrefix) ||
            k.startsWith(_paymentReceiptsPrefix) ||
            k == _cachedAssignmentsKey ||
            k == _cachedAssignmentsAtKey,
      ).toList();
      for (final k in keys) {
        await prefs.remove(k);
      }
    } catch (_) {}
  }
}
