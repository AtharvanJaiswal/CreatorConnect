import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../chat/presentation/bottom_sheets/dlg_send_message_request_sheet.dart';
import '../../../chat/presentation/controllers/chat_controllers.dart';
import '../../../discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import '../../domain/entities/creator_match.dart';
import '../controllers/matchmaking_controller.dart';

class MatchmakingNavigationHelper {
  MatchmakingNavigationHelper._();

  static Future<void> openCreatorProfile(
    BuildContext context, {
    required String profileIdOrUserId,
    CreatorMatch? match,
  }) async {
    final reasons = <String>[
      ...?match?.reasons.map((r) => r.label),
      ...?match?.tradeoffs.map((t) => 'Note: ${t.label}'),
    ];
    final badge = match != null
        ? '${match.matchTier} · ${match.suitabilityScore.round()}% fit'
        : null;

    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => D09CreatorPublicProfileScreen(
          profileId: profileIdOrUserId,
          matchSummaryReasons: reasons,
          matchSummaryBadge: badge,
        ),
      ),
    );
  }

  static Future<void> openCreatorChat(
    BuildContext context,
    WidgetRef ref, {
    required String userId,
    required String name,
    String handle = '',
    String avatarUrl = '',
    String role = 'CREATOR',
    bool isVerified = false,
  }) async {
    final currentUserId =
        await AuthLocalDataSource().getAuthoritativeBackendUserId() ??
        await AuthLocalDataSource().getCurrentUserId() ??
        Supabase.instance.client.auth.currentUser?.id ??
        '';

    if (currentUserId.isNotEmpty && userId == currentUserId) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Self-messaging is not allowed.'),
          ),
        );
      }
      return;
    }

    try {
      final chatRepo = ref.read(chatRepositoryProvider);
      final conv = await chatRepo.createOrGetDirectConversation(userId);
      if (context.mounted) {
        await Navigator.pushNamed(context, '/chat', arguments: conv.id);
      }
    } catch (e) {
      if (!context.mounted) return;
      final lower = e.toString().toLowerCase();
      if (lower.contains('blocked') || lower.contains('declined')) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(e.toString().split('\n').first),
            backgroundColor: AppColors.error,
          ),
        );
        return;
      }
      await DlgSendMessageRequestSheet.show(
        context,
        recipientId: userId,
        recipientName: name,
        recipientHandle: handle,
        recipientAvatar: avatarUrl,
        recipientRole: role,
        isVerified: isVerified,
      );
    }
  }

  static Future<void> showAddToCollectionSheet(
    BuildContext context,
    WidgetRef ref, {
    required String creatorUserId,
    required String creatorName,
  }) async {
    final notifier = ref.read(brandShortlistProvider.notifier);
    await showModalBottomSheet<void>(
      context: context,
      backgroundColor: AppColors.backgroundPrimary,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => Consumer(
        builder: (ctx, modalRef, _) {
          final st = modalRef.watch(brandShortlistProvider);
          return SafeArea(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Add $creatorName to Shortlist',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 10),
                  if (st.collections.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 12),
                      child: Text(
                        'No shortlist collections created yet.',
                        style: TextStyle(
                          fontSize: 12.5,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    )
                  else
                    ...st.collections.map((col) {
                      final inList = col.memberCreatorIds.contains(creatorUserId);
                      return ListTile(
                        contentPadding: EdgeInsets.zero,
                        leading: Icon(
                          inList
                              ? Icons.check_circle_rounded
                              : Icons.playlist_add_rounded,
                          color: inList
                              ? AppColors.success
                              : AppColors.textPrimary,
                        ),
                        title: Text(
                          col.name,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        subtitle: Text('${col.memberCount} creator(s)'),
                        onTap: () async {
                          final ok = inList
                              ? await notifier.removeCreatorFromCollection(
                                  shortlistId: col.id,
                                  creatorUserId: creatorUserId,
                                )
                              : await notifier.addCreatorToCollection(
                                  shortlistId: col.id,
                                  creatorUserId: creatorUserId,
                                );
                          if (ctx.mounted) {
                            ScaffoldMessenger.of(ctx).showSnackBar(
                              SnackBar(
                                content: Text(
                                  ok
                                      ? (inList
                                          ? 'Removed from ${col.name}'
                                          : 'Added to ${col.name}')
                                      : 'Could not update shortlist collection.',
                                ),
                              ),
                            );
                          }
                        },
                      );
                    }),
                  const SizedBox(height: 8),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      onPressed: () async {
                        final nameCtrl = TextEditingController();
                        final createdName = await showDialog<String>(
                          context: ctx,
                          builder: (dCtx) => AlertDialog(
                            title: const Text('New Shortlist Collection'),
                            content: TextField(
                              controller: nameCtrl,
                              decoration: const InputDecoration(
                                hintText: 'e.g. Smartphone Launch Noida',
                              ),
                            ),
                            actions: [
                              TextButton(
                                onPressed: () => Navigator.pop(dCtx),
                                child: const Text('Cancel'),
                              ),
                              ElevatedButton(
                                onPressed: () =>
                                    Navigator.pop(dCtx, nameCtrl.text.trim()),
                                child: const Text('Create'),
                              ),
                            ],
                          ),
                        );
                        if (createdName != null && createdName.isNotEmpty) {
                          final created =
                              await notifier.createCollection(createdName);
                          if (created != null) {
                            await notifier.addCreatorToCollection(
                              shortlistId: created.id,
                              creatorUserId: creatorUserId,
                            );
                          }
                        }
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        elevation: 0,
                        shape: const StadiumBorder(),
                      ),
                      icon: const Icon(Icons.add_rounded),
                      label: const Text(
                        'Create New Shortlist',
                        style: TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
