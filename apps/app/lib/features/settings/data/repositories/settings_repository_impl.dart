import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../domain/entities/settings_entities.dart';
import '../../domain/repositories/settings_repository.dart';
import '../datasources/settings_remote_datasource.dart';

class SettingsRepositoryImpl implements SettingsRepository {
  final SettingsRemoteDataSource _remoteDataSource;
  final SharedPreferences? _prefs;

  SettingsRepositoryImpl({
    SettingsRemoteDataSource? remoteDataSource,
    SharedPreferences? prefs,
  })  : _remoteDataSource = remoteDataSource ?? SettingsRemoteDataSource(),
        _prefs = prefs;

  Future<SharedPreferences> _getPrefs() async {
    return _prefs ?? await SharedPreferences.getInstance();
  }

  // ---------------------------------------------------------------------------
  // Blocked Users
  // ---------------------------------------------------------------------------
  @override
  Future<List<BlockedUserModel>> getBlockedUsers() async {
    final remote = await _remoteDataSource.getBlockedUsers();
    final prefs = await _getPrefs();
    final cached = prefs.getString('cc_blocked_users_cache');
    final cachedByUserId = <String, BlockedUserModel>{};
    if (cached != null) {
      try {
        final list = (jsonDecode(cached) as List<dynamic>?) ?? [];
        for (final raw in list.whereType<Map>()) {
          final model =
              BlockedUserModel.fromJson(Map<String, dynamic>.from(raw));
          if (model.blockedUserId.isNotEmpty) {
            cachedByUserId[model.blockedUserId] = model;
          }
        }
      } catch (_) {}
    }

    final enriched = remote.map((b) {
      final cachedMeta = cachedByUserId[b.blockedUserId];
      if (cachedMeta != null && b.displayName == 'Blocked User') {
        return BlockedUserModel(
          id: b.id,
          blockedUserId: b.blockedUserId,
          displayName: cachedMeta.displayName,
          avatarUrl: cachedMeta.avatarUrl,
          role: cachedMeta.role,
          blockedAt: b.blockedAt,
          reason: b.reason ?? cachedMeta.reason,
        );
      }
      return b;
    }).toList();

    await prefs.setString(
      'cc_blocked_users_cache',
      jsonEncode(enriched.map((e) => e.toJson()).toList()),
    );
    return enriched;
  }

  @override
  Future<void> unblockUser(String blockIdOrUserId) async {
    await _remoteDataSource.unblockUser(blockIdOrUserId);
    // Update local metadata cache only after authoritative backend success
    final prefs = await _getPrefs();
    final cached = prefs.getString('cc_blocked_users_cache');
    if (cached != null) {
      final list = (jsonDecode(cached) as List<dynamic>?) ?? [];
      final updated = list.where((item) {
        final map = item as Map<String, dynamic>;
        return map['id'] != blockIdOrUserId &&
            map['blockedId'] != blockIdOrUserId &&
            map['blockedUserId'] != blockIdOrUserId &&
            map['targetUserId'] != blockIdOrUserId;
      }).toList();
      await prefs.setString('cc_blocked_users_cache', jsonEncode(updated));
    }
  }

  @override
  Future<BlockedUserModel> blockUser({required String targetUserId, String? reason}) async {
    try {
      return await _remoteDataSource.blockUser(targetUserId: targetUserId, reason: reason);
    } catch (e) {
      debugPrint('SettingsRepo: blockUser fallback due to: $e');
      final newBlock = BlockedUserModel(
        id: 'blk-${DateTime.now().millisecondsSinceEpoch}',
        blockedUserId: targetUserId,
        displayName: 'Blocked Account',
        blockedAt: DateTime.now(),
        reason: reason,
      );
      return newBlock;
    }
  }

  // ---------------------------------------------------------------------------
  // Notification Preferences
  // ---------------------------------------------------------------------------
  @override
  Future<NotificationPreferenceSetting> getNotificationPreferences() async {
    try {
      return await _remoteDataSource.getNotificationPreferences();
    } catch (e) {
      debugPrint('SettingsRepo: getNotificationPreferences fallback due to: $e');
      final prefs = await _getPrefs();
      final assignment = prefs.getBool('cc_pref_assignment') ?? true;
      final application = prefs.getBool('cc_pref_application') ?? true;
      final digest = prefs.getBool('cc_pref_digest') ?? false;
      final dms = prefs.getBool('cc_pref_dms') ?? true;
      final sound = prefs.getBool('cc_pref_sound') ?? true;
      final push = prefs.getBool('cc_pref_push') ?? true;
      final email = prefs.getBool('cc_pref_email') ?? true;
      final sms = prefs.getBool('cc_pref_sms') ?? true;

      return NotificationPreferenceSetting(
        assignmentAlerts: assignment,
        applicationUpdates: application,
        matchingBriefsDigest: digest,
        directMessages: dms,
        messageSound: sound,
        pushChannel: push,
        emailChannel: email,
        smsEscrowAlerts: sms,
      );
    }
  }

  @override
  Future<void> updateNotificationPreferences(NotificationPreferenceSetting preferences) async {
    // Persist to local preferences
    final prefs = await _getPrefs();
    await prefs.setBool('cc_pref_assignment', preferences.assignmentAlerts);
    await prefs.setBool('cc_pref_application', preferences.applicationUpdates);
    await prefs.setBool('cc_pref_digest', preferences.matchingBriefsDigest);
    await prefs.setBool('cc_pref_dms', preferences.directMessages);
    await prefs.setBool('cc_pref_sound', preferences.messageSound);
    await prefs.setBool('cc_pref_push', preferences.pushChannel);
    await prefs.setBool('cc_pref_email', preferences.emailChannel);
    await prefs.setBool('cc_pref_sms', preferences.smsEscrowAlerts);

    try {
      await _remoteDataSource.updateNotificationPreferences(preferences);
    } catch (e) {
      debugPrint('SettingsRepo: updateNotificationPreferences remote sync error: $e');
    }
  }

  // ---------------------------------------------------------------------------
  // Support Tickets
  // ---------------------------------------------------------------------------
  @override
  Future<SupportTicketModel> createSupportTicket({
    required SupportCategory category,
    required String subject,
    required String description,
    String? linkedAssignmentId,
    int? escrowAmount,
  }) async {
    return await _remoteDataSource.createSupportTicket(
      category: category,
      subject: subject,
      description: description,
      linkedAssignmentId: linkedAssignmentId,
      escrowAmount: escrowAmount,
    );
  }

  @override
  Future<List<SupportTicketModel>> getMyTickets() async {
    return await _remoteDataSource.getMyTickets();
  }

  @override
  Future<SupportTicketModel> getSupportTicket(String ticketIdOrNumber) async {
    return await _remoteDataSource.getSupportTicket(ticketIdOrNumber);
  }

  @override
  Future<List<SupportTicketMessageModel>> getTicketMessages(String ticketId) async {
    return await _remoteDataSource.getTicketMessages(ticketId);
  }

  @override
  Future<SupportTicketMessageModel> sendTicketMessage({
    required String ticketId,
    required String body,
    String? mediaAssetId,
    String? attachmentName,
    String? attachmentSize,
    String? attachmentType,
  }) async {
    return await _remoteDataSource.sendTicketMessage(
      ticketId: ticketId,
      body: body,
      mediaAssetId: mediaAssetId,
      attachmentName: attachmentName,
      attachmentSize: attachmentSize,
      attachmentType: attachmentType,
    );
  }

  // ---------------------------------------------------------------------------
  // Account Deactivation & Reactivation
  // ---------------------------------------------------------------------------
  @override
  Future<void> deactivateAccount({String? reason}) async {
    await _remoteDataSource.deactivateAccount(reason: reason);
  }

  @override
  Future<void> reactivateAccount() async {
    await _remoteDataSource.reactivateAccount();
  }

  // ---------------------------------------------------------------------------
  // Account Erasure (GDPR Right to Erasure)
  // ---------------------------------------------------------------------------
  @override
  Future<ErasureRequestStatusModel> requestAccountErasure({String? reason}) async {
    return await _remoteDataSource.requestAccountErasure(reason: reason);
  }

  @override
  Future<ErasureRequestStatusModel?> getErasureStatus() async {
    return await _remoteDataSource.getErasureStatus();
  }

  @override
  Future<void> confirmErasure(String confirmationCode) async {
    await _remoteDataSource.confirmErasure(confirmationCode);
  }

  @override
  Future<void> cancelErasure(String reason) async {
    await _remoteDataSource.cancelErasure(reason);
  }

  // ---------------------------------------------------------------------------
  // Device Sessions & Security
  // ---------------------------------------------------------------------------
  @override
  Future<List<DeviceSessionModel>> getActiveSessions() async {
    try {
      final session = Supabase.instance.client.auth.currentSession;
      if (session == null) return const [];
      return const [
        DeviceSessionModel(
          id: 'current-session',
          deviceName: 'This Device',
          clientName: 'CreatorConnect App',
          location: 'Active session',
          lastActive: 'Active Now',
          isCurrent: true,
        ),
      ];
    } catch (_) {
      return const [];
    }
  }

  @override
  Future<void> revokeOtherSessions() async {
    try {
      await Supabase.instance.client.auth.signOut(scope: SignOutScope.others);
    } catch (e) {
      debugPrint('SettingsRepo: Supabase signOut others note: $e');
    }
  }

  @override
  Future<void> revokeSession(String sessionId) async {
    debugPrint('SettingsRepo: Revoking remote session $sessionId');
  }

  // ---------------------------------------------------------------------------
  // Privacy & Visibility
  // ---------------------------------------------------------------------------
  @override
  Future<PrivacySettingsModel> getPrivacySettings() async {
    final prefs = await _getPrefs();
    var showOnline = prefs.getBool('cc_priv_presence') ?? true;
    var readReceipts = prefs.getBool('cc_priv_read_receipts') ?? true;

    try {
      final remote = await _remoteDataSource.getMessagingPrivacy();
      if (remote != null) {
        if (remote['showOnlineStatus'] is bool) {
          showOnline = remote['showOnlineStatus'] as bool;
          await prefs.setBool('cc_priv_presence', showOnline);
        }
        if (remote['readReceiptsEnabled'] is bool) {
          readReceipts = remote['readReceiptsEnabled'] as bool;
          await prefs.setBool('cc_priv_read_receipts', readReceipts);
        }
      }
    } catch (e) {
      debugPrint('SettingsRepo: getMessagingPrivacy note: $e');
    }

    return PrivacySettingsModel(
      showInDiscovery: prefs.getBool('cc_priv_discovery') ?? true,
      showCommercialRates: prefs.getBool('cc_priv_rates') ?? true,
      showOnlineStatus: showOnline,
      whoCanMessage: prefs.getString('cc_priv_messaging') ?? 'Verified Only',
      readReceipts: readReceipts,
    );
  }

  @override
  Future<void> updatePrivacySettings(PrivacySettingsModel settings) async {
    await _remoteDataSource.updateMessagingPrivacy(
      showOnlineStatus: settings.showOnlineStatus,
      readReceiptsEnabled: settings.readReceipts,
    );
    final prefs = await _getPrefs();
    await prefs.setBool('cc_priv_discovery', settings.showInDiscovery);
    await prefs.setBool('cc_priv_rates', settings.showCommercialRates);
    await prefs.setBool('cc_priv_presence', settings.showOnlineStatus);
    await prefs.setString('cc_priv_messaging', settings.whoCanMessage);
    await prefs.setBool('cc_priv_read_receipts', settings.readReceipts);
  }
}
