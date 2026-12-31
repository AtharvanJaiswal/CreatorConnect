import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../applications_invites/presentation/controllers/applications_invites_controllers.dart';
import '../../applications_invites/presentation/screens/h06_invite_detail_screen.dart';
import '../../creator_collaboration/presentation/screens/collab_detail_screen.dart';
import '../../discovery/presentation/screens/request_details_screen.dart';
import '../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../module_g/presentation/screens/g15_dispute_status_screen.dart';
import '../domain/entities/notification_entities.dart';

/// SRP deep-link parser & navigator mapping all `NotificationType` payloads
/// and server `deepLink` / `actionUrl` paths across terminated, background, and
/// foreground notification interactions.
class NotificationRouter {
  NotificationRouter._();

  static NotificationPushPayload? _pendingPayload;

  static NotificationPushPayload? get pendingPayload => _pendingPayload;

  static void deferPayload(NotificationPushPayload payload) {
    _pendingPayload = payload;
  }

  static void clearPending() {
    _pendingPayload = null;
  }

  /// Pure route resolver unit-testable for every `NotificationType` and `deepLink`.
  static NotificationRouteTarget resolveTarget(
    NotificationPushPayload payload,
  ) {
    final rawLink = (payload.deepLink ?? '').trim();
    if (rawLink.isNotEmpty) {
      final parsedFromLink = _resolveDeepLinkString(rawLink, payload);
      if (parsedFromLink != null) return parsedFromLink;
    }

    final cfg = resolveNotificationTypeConfig(payload.type);
    return cfg.routeBuilder(payload);
  }

  static NotificationRouteTarget? _resolveDeepLinkString(
    String rawLink,
    NotificationPushPayload payload,
  ) {
    final uri = Uri.tryParse(rawLink);
    final segments = (uri?.pathSegments.isNotEmpty == true
            ? uri!.pathSegments
            : rawLink.split('/').where((s) => s.isNotEmpty).toList())
        .where((s) => s.isNotEmpty)
        .toList();
    if (segments.isEmpty) return null;

    final first = segments.first.toLowerCase();
    final last = segments.last.trim();

    if ((first == 'chat' || first == 'messages' || first == 'conversations') &&
        segments.length >= 2) {
      return NotificationRouteTarget('/chat', arguments: last);
    }
    if (first == 'conversations') {
      return const NotificationRouteTarget('/conversations');
    }
    if ((first == 'communities' || first == 'community') &&
        segments.contains('posts') &&
        last != 'posts') {
      return NotificationRouteTarget('/community/post', arguments: last);
    }
    if (first == 'community' || first == 'communities') {
      return const NotificationRouteTarget('/community');
    }
    if ((first == 'collab' ||
            first == 'collabs' ||
            first == 'creator-collaboration') &&
        segments.length >= 2) {
      return NotificationRouteTarget('/collab/detail', arguments: last);
    }
    if ((first == 'profile' || first == 'profiles' || first == 'users') &&
        segments.length >= 2) {
      return NotificationRouteTarget('/profile/detail', arguments: last);
    }
    if (first == 'projects' && segments.length >= 2) {
      return NotificationRouteTarget('/projects/workspace', arguments: last);
    }
    if (first == 'disputes' && segments.length >= 2) {
      return NotificationRouteTarget('/disputes/status', arguments: last);
    }
    if (first == 'invitations' && segments.length >= 2) {
      return NotificationRouteTarget('/invitations/item', arguments: last);
    }
    if (first == 'requests' && segments.length >= 2) {
      return NotificationRouteTarget('/requests/detail', arguments: last);
    }
    if (first == 'assignments' && segments.length >= 2) {
      return NotificationRouteTarget(
        '/campaigns/brief-detail',
        arguments: last,
      );
    }
    if (first == 'payouts' || first == 'wallet' || first == 'earnings') {
      return const NotificationRouteTarget('/membership/wallet');
    }
    if (first == 'reviews' && segments.length >= 2) {
      return NotificationRouteTarget('/reviews/detail', arguments: last);
    }
    if (first == 'reviews') {
      return const NotificationRouteTarget('/reviews');
    }
    if (first == 'notifications') {
      return const NotificationRouteTarget('/notifications');
    }
    return null;
  }

  /// Flushes any cold-start notification payload queued while app was booting/logging in.
  static void flushPendingIfReady(
    GlobalKey<NavigatorState> navigatorKey, {
    WidgetRef? ref,
  }) {
    final pending = _pendingPayload;
    if (pending == null) return;
    final nav = navigatorKey.currentState;
    if (nav == null) return;
    _pendingPayload = null;
    navigate(nav, pending, ref: ref);
  }

  static void navigate(
    NavigatorState nav,
    NotificationPushPayload payload, {
    WidgetRef? ref,
  }) {
    if (ref != null) {
      try {
        ref.invalidate(moduleGMyApplicationsProvider);
        ref.invalidate(brandMyBriefsProvider);
        ref.invalidate(myProjectsProvider);
        ref.read(invitationsProvider.notifier).loadAll();
      } catch (_) {}
    }

    final target = resolveTarget(payload);
    switch (target.routeName) {
      case '/collab/detail':
        final id = target.arguments?.toString().trim() ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute<void>(
              builder: (_) => CollabDetailScreen(requestId: id),
            ),
          );
          return;
        }
        break;
      case '/disputes/status':
        final id = target.arguments?.toString().trim() ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute<void>(
              builder: (_) => G15DisputeStatusScreen(disputeId: id),
            ),
          );
          return;
        }
        break;
      case '/invitations/item':
        final id = target.arguments?.toString().trim() ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute<void>(
              builder: (_) => H06InviteDetailScreen(inviteId: id),
            ),
          );
          return;
        }
        break;
      case '/requests/detail':
        final id = target.arguments?.toString().trim() ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute<void>(
              builder: (_) => RequestDetailsScreen(requestId: id),
            ),
          );
          return;
        }
        break;
      default:
        break;
    }

    nav.pushNamed(target.routeName, arguments: target.arguments);
  }
}
