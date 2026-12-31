import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

enum PushImportanceLevel { defaultImportance, high }

/// Declarative Android 8+ NotificationChannel specification.
class AndroidChannelSpec {
  final String id;
  final String name;
  final String description;
  final PushImportanceLevel importance;
  final bool enableVibration;
  final bool playSound;

  const AndroidChannelSpec({
    required this.id,
    required this.name,
    required this.description,
    required this.importance,
    this.enableVibration = true,
    this.playSound = true,
  });
}

class NotificationChannels {
  NotificationChannels._();

  static const AndroidChannelSpec chats = AndroidChannelSpec(
    id: 'chats',
    name: 'Messages & Mentions',
    description: 'Real-time direct chat messages and mentions',
    importance: PushImportanceLevel.high,
    enableVibration: true,
    playSound: true,
  );

  static const AndroidChannelSpec social = AndroidChannelSpec(
    id: 'social',
    name: 'Social & Community',
    description: 'Followers, community likes, comments, replies, and new posts',
    importance: PushImportanceLevel.defaultImportance,
    enableVibration: false,
    playSound: true,
  );

  static const AndroidChannelSpec collabs = AndroidChannelSpec(
    id: 'collabs',
    name: 'Collabs & Payouts',
    description: 'Collaboration invites, project updates, and payout alerts',
    importance: PushImportanceLevel.high,
    enableVibration: true,
    playSound: true,
  );

  static const List<AndroidChannelSpec> all = [chats, social, collabs];

  static AndroidChannelSpec byId(String id) {
    switch (id) {
      case 'chats':
        return chats;
      case 'collabs':
        return collabs;
      case 'social':
      default:
        return social;
    }
  }
}

/// Resolved route target emitted by OCP type-to-route builders & NotificationRouter.
@immutable
class NotificationRouteTarget {
  final String routeName;
  final Object? arguments;

  const NotificationRouteTarget(this.routeName, {this.arguments});

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is NotificationRouteTarget &&
          routeName == other.routeName &&
          arguments == other.arguments;

  @override
  int get hashCode => Object.hash(routeName, arguments);
}

typedef NotificationRouteBuilder =
    NotificationRouteTarget Function(NotificationPushPayload payload);

/// Declarative per-type channel, icon, accent color, category, and route resolver (OCP).
class NotificationTypeConfig {
  final String channelId;
  final String uiCategory; // 'APPLICATION', 'CONNECTION', 'REVIEW', 'SYSTEM'
  final IconData icon;
  final Color accentColor;
  final Color badgeBgColor;
  final NotificationRouteBuilder routeBuilder;

  const NotificationTypeConfig({
    required this.channelId,
    required this.uiCategory,
    required this.icon,
    required this.accentColor,
    required this.badgeBgColor,
    required this.routeBuilder,
  });
}

/// Normalized push / realtime notification payload across FCM + Socket.IO + REST.
@immutable
class NotificationPushPayload {
  final String? id;
  final String type;
  final String title;
  final String body;
  final String? entityType;
  final String? entityId;
  final String? deepLink;
  final String? groupKey;
  final int actorCount;
  final String? latestActorId;
  final Map<String, dynamic> data;

  const NotificationPushPayload({
    this.id,
    required this.type,
    required this.title,
    required this.body,
    this.entityType,
    this.entityId,
    this.deepLink,
    this.groupKey,
    this.actorCount = 1,
    this.latestActorId,
    this.data = const {},
  });

  String? get conversationId {
    final raw =
        data['conversationId']?.toString().trim() ??
        (entityType?.toUpperCase() == 'CONVERSATION' ? entityId : null) ??
        ((type == 'CHAT_MESSAGE' ||
                type == 'CHAT_MENTION' ||
                type == 'MESSAGE_RECEIVED')
            ? entityId
            : null);
    return (raw != null && raw.isNotEmpty) ? raw : null;
  }

  factory NotificationPushPayload.fromMap(
    Map<String, dynamic> rawMap, {
    String? fallbackTitle,
    String? fallbackBody,
  }) {
    final nestedData = rawMap['data'] is Map
        ? Map<String, dynamic>.from(rawMap['data'] as Map)
        : <String, dynamic>{};
    final merged = <String, dynamic>{...nestedData, ...rawMap};
    final rawActorCount = merged['actorCount'];
    final parsedActorCount = rawActorCount is num
        ? rawActorCount.toInt()
        : int.tryParse(rawActorCount?.toString() ?? '') ?? 1;

    return NotificationPushPayload(
      id: merged['notificationId']?.toString() ?? merged['id']?.toString(),
      type: (merged['type']?.toString() ?? 'SYSTEM_ALERT').trim().toUpperCase(),
      title: (merged['title']?.toString() ?? fallbackTitle ?? 'Notification')
          .trim(),
      body: (merged['body']?.toString() ??
              merged['message']?.toString() ??
              fallbackBody ??
              '')
          .trim(),
      entityType: merged['entityType']?.toString().trim(),
      entityId: merged['entityId']?.toString().trim(),
      deepLink:
          (merged['deepLink'] ?? merged['actionUrl'])?.toString().trim(),
      groupKey: merged['groupKey']?.toString().trim(),
      actorCount: parsedActorCount < 1 ? 1 : parsedActorCount,
      latestActorId: merged['latestActorId']?.toString().trim(),
      data: merged,
    );
  }

  Map<String, dynamic> toJson() => {
    if (id != null) 'id': id,
    'type': type,
    'title': title,
    'body': body,
    if (entityType != null) 'entityType': entityType,
    if (entityId != null) 'entityId': entityId,
    if (deepLink != null) 'deepLink': deepLink,
    if (groupKey != null) 'groupKey': groupKey,
    'actorCount': actorCount,
    if (latestActorId != null) 'latestActorId': latestActorId,
    ...data,
  };
}

String _firstNonEmpty(List<dynamic> candidates) {
  for (final c in candidates) {
    final s = c?.toString().trim() ?? '';
    if (s.isNotEmpty) return s;
  }
  return '';
}

NotificationRouteTarget _chatRouteBuilder(NotificationPushPayload p) {
  final convId = _firstNonEmpty([
    p.conversationId,
    p.data['conversationId'],
    p.entityId,
  ]);
  if (convId.isNotEmpty) {
    return NotificationRouteTarget('/chat', arguments: convId);
  }
  return const NotificationRouteTarget('/conversations');
}

NotificationRouteTarget _communityPostRouteBuilder(NotificationPushPayload p) {
  final postId = _firstNonEmpty([p.data['postId'], p.entityId]);
  if (postId.isNotEmpty) {
    return NotificationRouteTarget('/community/post', arguments: postId);
  }
  return const NotificationRouteTarget('/community');
}

NotificationRouteTarget _followRouteBuilder(NotificationPushPayload p) {
  final profileId = _firstNonEmpty([
    p.data['profileId'],
    p.latestActorId,
    p.data['actorId'],
    p.data['userId'],
    p.entityId,
  ]);
  if (profileId.isNotEmpty) {
    return NotificationRouteTarget('/profile/detail', arguments: profileId);
  }
  return const NotificationRouteTarget('/notifications');
}

NotificationRouteTarget _collabRouteBuilder(NotificationPushPayload p) {
  final collabId = _firstNonEmpty([
    p.data['collabRequestId'],
    p.data['requestId'],
    if ((p.entityType ?? '').toUpperCase().contains('COLLAB')) p.entityId,
  ]);
  if (collabId.isNotEmpty) {
    return NotificationRouteTarget('/collab/detail', arguments: collabId);
  }
  final projectId = _firstNonEmpty([
    p.data['projectId'],
    if ((p.entityType ?? '').toUpperCase() == 'PROJECT') p.entityId,
  ]);
  if (projectId.isNotEmpty) {
    return NotificationRouteTarget('/projects/workspace', arguments: projectId);
  }
  final inviteId = _firstNonEmpty([
    p.data['inviteId'],
    p.data['invitationId'],
    if ((p.entityType ?? '').toUpperCase().contains('INVIT')) p.entityId,
  ]);
  if (inviteId.isNotEmpty) {
    return NotificationRouteTarget('/requests/detail', arguments: inviteId);
  }
  if ((p.entityId ?? '').isNotEmpty) {
    return NotificationRouteTarget('/collab/detail', arguments: p.entityId);
  }
  return const NotificationRouteTarget('/notifications');
}

NotificationRouteTarget _projectRouteBuilder(NotificationPushPayload p) {
  final projectId = _firstNonEmpty([p.data['projectId'], p.entityId]);
  if (projectId.isNotEmpty) {
    return NotificationRouteTarget('/projects/workspace', arguments: projectId);
  }
  return const NotificationRouteTarget('/notifications');
}

NotificationRouteTarget _disputeRouteBuilder(NotificationPushPayload p) {
  final disputeId = _firstNonEmpty([p.data['disputeId'], p.entityId]);
  if (disputeId.isNotEmpty) {
    return NotificationRouteTarget('/disputes/status', arguments: disputeId);
  }
  return const NotificationRouteTarget('/notifications');
}

NotificationRouteTarget _briefOrAppRouteBuilder(NotificationPushPayload p) {
  final briefId = _firstNonEmpty([
    p.data['assignmentId'],
    p.data['briefId'],
    p.entityId,
  ]);
  if (briefId.isNotEmpty) {
    return NotificationRouteTarget(
      '/campaigns/brief-detail',
      arguments: briefId,
    );
  }
  return const NotificationRouteTarget('/notifications');
}

NotificationRouteTarget _payoutRouteBuilder(NotificationPushPayload p) {
  return const NotificationRouteTarget('/membership/wallet');
}

NotificationRouteTarget _reviewRouteBuilder(NotificationPushPayload p) {
  final reviewId = _firstNonEmpty([p.data['reviewId'], p.entityId]);
  if (reviewId.isNotEmpty) {
    return NotificationRouteTarget('/reviews/detail', arguments: reviewId);
  }
  return const NotificationRouteTarget('/reviews');
}

NotificationRouteTarget _systemRouteBuilder(NotificationPushPayload p) {
  return const NotificationRouteTarget('/notifications');
}

const NotificationTypeConfig _defaultNotificationConfig =
    NotificationTypeConfig(
      channelId: 'social',
      uiCategory: 'SYSTEM',
      icon: Icons.notifications_outlined,
      accentColor: AppColors.textPrimary,
      badgeBgColor: AppColors.tintWarm,
      routeBuilder: _systemRouteBuilder,
    );

/// Declarative Open/Closed map from every backend `NotificationType` to its
/// Android channel, icon, accent palette, UI filter category, and route target.
final Map<String, NotificationTypeConfig> notificationChannelConfig = {
  'FOLLOW': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'CONNECTION',
    icon: Icons.person_add_alt_1_rounded,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _followRouteBuilder,
  ),
  'CHAT_MESSAGE': const NotificationTypeConfig(
    channelId: 'chats',
    uiCategory: 'CONNECTION',
    icon: Icons.chat_bubble_outline_rounded,
    accentColor: Color(0xFF1D4ED8),
    badgeBgColor: Color(0xFFEFF6FF),
    routeBuilder: _chatRouteBuilder,
  ),
  'CHAT_MENTION': const NotificationTypeConfig(
    channelId: 'chats',
    uiCategory: 'CONNECTION',
    icon: Icons.alternate_email_rounded,
    accentColor: Color(0xFF1D4ED8),
    badgeBgColor: Color(0xFFEFF6FF),
    routeBuilder: _chatRouteBuilder,
  ),
  'MESSAGE_RECEIVED': const NotificationTypeConfig(
    channelId: 'chats',
    uiCategory: 'CONNECTION',
    icon: Icons.chat_bubble_outline_rounded,
    accentColor: Color(0xFF1D4ED8),
    badgeBgColor: Color(0xFFEFF6FF),
    routeBuilder: _chatRouteBuilder,
  ),
  'MESSAGE_REQUEST_RECEIVED': const NotificationTypeConfig(
    channelId: 'chats',
    uiCategory: 'CONNECTION',
    icon: Icons.mark_chat_unread_outlined,
    accentColor: AppColors.textPrimary,
    badgeBgColor: AppColors.tintSun,
    routeBuilder: _chatRouteBuilder,
  ),
  'MESSAGE_REQUEST_ACCEPTED': const NotificationTypeConfig(
    channelId: 'chats',
    uiCategory: 'CONNECTION',
    icon: Icons.mark_chat_read_outlined,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _chatRouteBuilder,
  ),
  'MESSAGE_REQUEST_DECLINED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'CONNECTION',
    icon: Icons.speaker_notes_off_outlined,
    accentColor: AppColors.textSecondary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _systemRouteBuilder,
  ),
  'COMMUNITY_LIKE': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'SYSTEM',
    icon: Icons.favorite_rounded,
    accentColor: AppColors.error,
    badgeBgColor: Color(0xFFFEF2F2),
    routeBuilder: _communityPostRouteBuilder,
  ),
  'COMMUNITY_COMMENT': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'SYSTEM',
    icon: Icons.mode_comment_outlined,
    accentColor: Color(0xFF6D28D9),
    badgeBgColor: Color(0xFFF5F3FF),
    routeBuilder: _communityPostRouteBuilder,
  ),
  'COMMUNITY_REPLY': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'SYSTEM',
    icon: Icons.reply_rounded,
    accentColor: Color(0xFF6D28D9),
    badgeBgColor: Color(0xFFF5F3FF),
    routeBuilder: _communityPostRouteBuilder,
  ),
  'COMMUNITY_POST_NEW': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'SYSTEM',
    icon: Icons.campaign_outlined,
    accentColor: Color(0xFF8A6700),
    badgeBgColor: AppColors.tintSun,
    routeBuilder: _communityPostRouteBuilder,
  ),
  'COLLAB_REQUEST': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.handshake_outlined,
    accentColor: AppColors.primary,
    badgeBgColor: AppColors.textPrimary,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_ACCEPTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.verified_outlined,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_INTEREST_RECEIVED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.handshake_outlined,
    accentColor: AppColors.primary,
    badgeBgColor: AppColors.textPrimary,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_INTEREST_SHORTLISTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.star_outline_rounded,
    accentColor: AppColors.warning,
    badgeBgColor: AppColors.warningBg,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_INTEREST_SELECTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.check_circle_outline_rounded,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_INTEREST_DECLINED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'APPLICATION',
    icon: Icons.cancel_outlined,
    accentColor: AppColors.textSecondary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_REQUEST_FILLED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'APPLICATION',
    icon: Icons.group_add_outlined,
    accentColor: AppColors.textPrimary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_REQUEST_CLOSED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'APPLICATION',
    icon: Icons.lock_outline_rounded,
    accentColor: AppColors.textSecondary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _collabRouteBuilder,
  ),
  'COLLAB_REQUEST_CANCELLED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'APPLICATION',
    icon: Icons.event_busy_outlined,
    accentColor: AppColors.error,
    badgeBgColor: Color(0xFFFEF2F2),
    routeBuilder: _collabRouteBuilder,
  ),
  'APPLICATION_ACCEPTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.work_outline_rounded,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _briefOrAppRouteBuilder,
  ),
  'APPLICATION_REJECTED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'APPLICATION',
    icon: Icons.work_off_outlined,
    accentColor: AppColors.textSecondary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _briefOrAppRouteBuilder,
  ),
  'ASSIGNMENT_OFFER': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.assignment_turned_in_outlined,
    accentColor: AppColors.primary,
    badgeBgColor: AppColors.textPrimary,
    routeBuilder: _briefOrAppRouteBuilder,
  ),
  'INVITATION_RECEIVED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.mail_outline_rounded,
    accentColor: AppColors.primary,
    badgeBgColor: AppColors.textPrimary,
    routeBuilder: _collabRouteBuilder,
  ),
  'INVITATION_ACCEPTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.mark_email_read_outlined,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _collabRouteBuilder,
  ),
  'INVITATION_DECLINED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'APPLICATION',
    icon: Icons.unsubscribe_outlined,
    accentColor: AppColors.textSecondary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _collabRouteBuilder,
  ),
  'INVITATION_WITHDRAWN': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'APPLICATION',
    icon: Icons.cancel_schedule_send_outlined,
    accentColor: AppColors.textSecondary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _collabRouteBuilder,
  ),
  'PROJECT_CREATED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.rocket_launch_outlined,
    accentColor: AppColors.primary,
    badgeBgColor: AppColors.textPrimary,
    routeBuilder: _projectRouteBuilder,
  ),
  'DELIVERABLE_SUBMITTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.upload_file_outlined,
    accentColor: AppColors.textPrimary,
    badgeBgColor: AppColors.tintSun,
    routeBuilder: _projectRouteBuilder,
  ),
  'DELIVERABLE_APPROVED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.task_alt_rounded,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _projectRouteBuilder,
  ),
  'REVISION_REQUESTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.edit_note_rounded,
    accentColor: AppColors.warning,
    badgeBgColor: AppColors.warningBg,
    routeBuilder: _projectRouteBuilder,
  ),
  'PAYMENT_INTENT_SUCCEEDED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.payments_outlined,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _projectRouteBuilder,
  ),
  'PAYMENT_INTENT_FAILED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.money_off_rounded,
    accentColor: AppColors.error,
    badgeBgColor: Color(0xFFFEF2F2),
    routeBuilder: _projectRouteBuilder,
  ),
  'ESCROW_RELEASED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.account_balance_wallet_outlined,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _payoutRouteBuilder,
  ),
  'REFUND_PROCESSED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'SYSTEM',
    icon: Icons.currency_rupee_rounded,
    accentColor: AppColors.textPrimary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _projectRouteBuilder,
  ),
  'PAYOUT_UPDATED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'APPLICATION',
    icon: Icons.account_balance_outlined,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _payoutRouteBuilder,
  ),
  'DISPUTE_OPENED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'SYSTEM',
    icon: Icons.gavel_rounded,
    accentColor: AppColors.error,
    badgeBgColor: Color(0xFFFEF2F2),
    routeBuilder: _disputeRouteBuilder,
  ),
  'DISPUTE_STATUS_UPDATED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'SYSTEM',
    icon: Icons.gavel_rounded,
    accentColor: AppColors.warning,
    badgeBgColor: AppColors.warningBg,
    routeBuilder: _disputeRouteBuilder,
  ),
  'DISPUTE_RESOLVED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'SYSTEM',
    icon: Icons.balance_rounded,
    accentColor: AppColors.success,
    badgeBgColor: AppColors.successBg,
    routeBuilder: _disputeRouteBuilder,
  ),
  'CANCELLATION_REQUESTED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'SYSTEM',
    icon: Icons.event_busy_outlined,
    accentColor: AppColors.warning,
    badgeBgColor: AppColors.warningBg,
    routeBuilder: _projectRouteBuilder,
  ),
  'CANCELLATION_RESOLVED': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'SYSTEM',
    icon: Icons.check_circle_outline_rounded,
    accentColor: AppColors.textPrimary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _projectRouteBuilder,
  ),
  'REVIEW_RECEIVED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'REVIEW',
    icon: Icons.star_rounded,
    accentColor: AppColors.warning,
    badgeBgColor: AppColors.warningBg,
    routeBuilder: _reviewRouteBuilder,
  ),
  'REVIEW_REPORTED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'REVIEW',
    icon: Icons.flag_outlined,
    accentColor: AppColors.error,
    badgeBgColor: Color(0xFFFEF2F2),
    routeBuilder: _reviewRouteBuilder,
  ),
  'REVIEW_MODERATED': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'REVIEW',
    icon: Icons.shield_outlined,
    accentColor: AppColors.textPrimary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _reviewRouteBuilder,
  ),
  'SYSTEM_ALERT': const NotificationTypeConfig(
    channelId: 'collabs',
    uiCategory: 'SYSTEM',
    icon: Icons.warning_amber_rounded,
    accentColor: AppColors.warning,
    badgeBgColor: AppColors.warningBg,
    routeBuilder: _systemRouteBuilder,
  ),
  'SYSTEM_ANNOUNCEMENT': const NotificationTypeConfig(
    channelId: 'social',
    uiCategory: 'SYSTEM',
    icon: Icons.notifications_outlined,
    accentColor: AppColors.textPrimary,
    badgeBgColor: AppColors.tintWarm,
    routeBuilder: _systemRouteBuilder,
  ),
};

NotificationTypeConfig resolveNotificationTypeConfig(String? rawType) {
  final key = (rawType ?? '').trim().toUpperCase();
  return notificationChannelConfig[key] ?? _defaultNotificationConfig;
}

/// Unified Notification Preferences matching `GET/PUT /api/v1/notifications/preferences`.
@immutable
class NotificationSettingsModel {
  final bool pushEnabled;
  final bool followsEnabled;
  final bool chatsEnabled;
  final bool communityEnabled;
  final bool collabsEnabled;
  final bool quietHoursEnabled;
  final int? quietHoursStart; // minutes from midnight (0..1439)
  final int? quietHoursEnd; // minutes from midnight (0..1439)
  final String timezone;
  final List<String> mutedConversations;

  const NotificationSettingsModel({
    this.pushEnabled = true,
    this.followsEnabled = true,
    this.chatsEnabled = true,
    this.communityEnabled = true,
    this.collabsEnabled = true,
    this.quietHoursEnabled = false,
    this.quietHoursStart,
    this.quietHoursEnd,
    this.timezone = 'Asia/Kolkata',
    this.mutedConversations = const [],
  });

  static int timeOfDayToMinutes(TimeOfDay tod) =>
      (tod.hour * 60 + tod.minute).clamp(0, 1439);

  static TimeOfDay minutesToTimeOfDay(int? minutes, {int fallbackMinutes = 1320}) {
    final safe = (minutes ?? fallbackMinutes).clamp(0, 1439);
    return TimeOfDay(hour: safe ~/ 60, minute: safe % 60);
  }

  static String formatMinutes(int? minutes, {int fallbackMinutes = 1320}) {
    final tod = minutesToTimeOfDay(minutes, fallbackMinutes: fallbackMinutes);
    final hour12 = tod.hourOfPeriod == 0 ? 12 : tod.hourOfPeriod;
    final minStr = tod.minute.toString().padLeft(2, '0');
    final period = tod.period == DayPeriod.am ? 'AM' : 'PM';
    return '$hour12:$minStr $period';
  }

  NotificationSettingsModel copyWith({
    bool? pushEnabled,
    bool? followsEnabled,
    bool? chatsEnabled,
    bool? communityEnabled,
    bool? collabsEnabled,
    bool? quietHoursEnabled,
    int? quietHoursStart,
    int? quietHoursEnd,
    String? timezone,
    List<String>? mutedConversations,
  }) {
    return NotificationSettingsModel(
      pushEnabled: pushEnabled ?? this.pushEnabled,
      followsEnabled: followsEnabled ?? this.followsEnabled,
      chatsEnabled: chatsEnabled ?? this.chatsEnabled,
      communityEnabled: communityEnabled ?? this.communityEnabled,
      collabsEnabled: collabsEnabled ?? this.collabsEnabled,
      quietHoursEnabled: quietHoursEnabled ?? this.quietHoursEnabled,
      quietHoursStart: quietHoursStart ?? this.quietHoursStart,
      quietHoursEnd: quietHoursEnd ?? this.quietHoursEnd,
      timezone: timezone ?? this.timezone,
      mutedConversations: mutedConversations ?? this.mutedConversations,
    );
  }

  factory NotificationSettingsModel.fromJson(Map<String, dynamic> json) {
    final mutedRaw = json['mutedConversations'] as List<dynamic>? ?? const [];
    return NotificationSettingsModel(
      pushEnabled: json['pushEnabled'] as bool? ?? true,
      followsEnabled: json['followsEnabled'] as bool? ?? true,
      chatsEnabled: json['chatsEnabled'] as bool? ?? true,
      communityEnabled: json['communityEnabled'] as bool? ?? true,
      collabsEnabled: json['collabsEnabled'] as bool? ?? true,
      quietHoursEnabled: json['quietHoursEnabled'] as bool? ?? false,
      quietHoursStart: (json['quietHoursStart'] as num?)?.toInt(),
      quietHoursEnd: (json['quietHoursEnd'] as num?)?.toInt(),
      timezone: (json['timezone'] as String?)?.trim().isNotEmpty == true
          ? (json['timezone'] as String).trim()
          : 'Asia/Kolkata',
      mutedConversations: mutedRaw.map((e) => e.toString()).toList(),
    );
  }

  Map<String, dynamic> toUpdateJson() => {
    'pushEnabled': pushEnabled,
    'followsEnabled': followsEnabled,
    'chatsEnabled': chatsEnabled,
    'communityEnabled': communityEnabled,
    'collabsEnabled': collabsEnabled,
    'quietHoursEnabled': quietHoursEnabled,
    if (quietHoursEnabled) ...{
      'quietHoursStart': (quietHoursStart ?? 1320).clamp(0, 1439), // 10:00 PM
      'quietHoursEnd': (quietHoursEnd ?? 480).clamp(0, 1439), // 8:00 AM
    } else ...{
      'quietHoursStart': quietHoursStart,
      'quietHoursEnd': quietHoursEnd,
    },
    'timezone': timezone.trim().isEmpty ? 'Asia/Kolkata' : timezone.trim(),
  };
}
