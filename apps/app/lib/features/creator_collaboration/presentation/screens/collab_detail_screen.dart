import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../chat/domain/entities/chat_entities.dart';
import '../../../chat/presentation/screens/e07_attachment_viewer_screen.dart';
import '../../../community/presentation/dialogs/dlg_95_safety_report_dialog.dart';
import '../../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../../discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../data/datasources/creator_collab_remote_datasource.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../controllers/creator_collab_controllers.dart';
import 'collab_incoming_interests_screen.dart';
import 'create_collab_request_screen.dart';
import 'express_interest_sheet.dart';
import 'my_collab_interests_screen.dart';

class CollabDetailScreen extends ConsumerStatefulWidget {
  final String requestId;
  final CollabRequestEntity? initialRequest;

  const CollabDetailScreen({
    super.key,
    required this.requestId,
    this.initialRequest,
  });

  @override
  ConsumerState<CollabDetailScreen> createState() => _CollabDetailScreenState();
}

class _CollabDetailScreenState extends ConsumerState<CollabDetailScreen> {
  bool _isMutating = false;
  String? _pendingActionTag;
  String? _pendingIdempotencyKey;

  AttachmentType _mapAttachmentType(String mediaType) {
    return switch (mediaType.trim().toUpperCase()) {
      'IMAGE' => AttachmentType.image,
      'VIDEO' => AttachmentType.video,
      _ => AttachmentType.document,
    };
  }

  Future<void> _openMediaItem(
    CollabRequestEntity req,
    CollabMediaItem item,
    int index,
  ) async {
    final attachments = req.media
        .map(
          (m) => MessageAttachment(
            id: m.mediaAssetId,
            mediaAssetId: m.mediaAssetId,
            type: _mapAttachmentType(m.mediaType),
            fileName: m.originalName,
            fileSize: '',
            mimeType: m.mimeType,
            url: m.downloadUrl ?? m.previewUrl ?? m.thumbnailUrl ?? '',
            thumbnailUrl: m.thumbnailUrl,
            previewUrl: m.previewUrl,
          ),
        )
        .toList();

    if (item.downloadUrl != null || item.previewUrl != null) {
      await Navigator.push(
        context,
        MaterialPageRoute<void>(
          builder: (_) => E07AttachmentViewerScreen(
            attachment: attachments[index],
            galleryAttachments: attachments,
            initialIndex: index,
            sentBy: req.author.displayName,
          ),
        ),
      );
      if (mounted) {
        ref.invalidate(collabDetailProvider(widget.requestId));
      }
      return;
    }

    // Signed URL expired or missing -> refresh detail from server
    ref.invalidate(collabDetailProvider(widget.requestId));
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('Refreshing secure media link...'),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _runAuthorStatusAction({
    required CollabRequestEntity req,
    required String actionTag,
    required Future<CollabRequestEntity> Function(String idempotencyKey) action,
    required String successMessage,
  }) async {
    if (_isMutating) return;
    final tag = '$actionTag:${req.id}:${req.version}';
    if (_pendingActionTag != tag || _pendingIdempotencyKey == null) {
      _pendingActionTag = tag;
      _pendingIdempotencyKey = ApiClient.generateIdempotencyKey();
    }
    final key = _pendingIdempotencyKey!;

    setState(() => _isMutating = true);
    try {
      final updated = await action(key);
      _pendingActionTag = null;
      _pendingIdempotencyKey = null;
      if (!mounted) return;
      ref.read(myCollabRequestsProvider.notifier).replaceItem(updated);
      ref.read(collabDiscoveryProvider.notifier).upsertLocalRequest(updated);
      ref.invalidate(collabDetailProvider(widget.requestId));
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(successMessage),
          backgroundColor: AppColors.success,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      final isVersionConflict =
          (e is CollabApiException && e.isVersionConflict) ||
          e.toString().contains('updated elsewhere') ||
          e.toString().contains('COLLAB_VERSION_CONFLICT');
      if (isVersionConflict) {
        _pendingActionTag = null;
        _pendingIdempotencyKey = null;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            isVersionConflict
                ? 'This request was updated elsewhere — refreshing'
                : e.toString(),
          ),
          backgroundColor: AppColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
      ref.invalidate(collabDetailProvider(widget.requestId));
    } finally {
      if (mounted) setState(() => _isMutating = false);
    }
  }

  Future<void> _confirmCancel(CollabRequestEntity req) async {
    final reasonCtrl = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: ModuleGColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Cancel Collaboration Request?',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16.5),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Cancelling closes all open roles and notifies pending responders.',
              style: TextStyle(
                fontSize: 13,
                color: ModuleGColors.textSecondary,
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: reasonCtrl,
              maxLength: 500,
              decoration: const InputDecoration(
                labelText: 'Optional reason',
                hintText: 'e.g. Dates moved to next month',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.error,
              foregroundColor: Colors.white,
            ),
            child: const Text('Cancel Request'),
          ),
        ],
      ),
    );
    final reason = reasonCtrl.text.trim();
    reasonCtrl.dispose();
    if (confirm != true || !mounted) return;
    final repo = ref.read(creatorCollabRepositoryProvider);
    await _runAuthorStatusAction(
      req: req,
      actionTag: 'cancel:${reason.isEmpty ? '' : reason}',
      action: (key) => repo.cancelRequest(
        req.id,
        version: req.version,
        reason: reason.isEmpty ? null : reason,
        idempotencyKey: key,
      ),
      successMessage: 'Collaboration request cancelled.',
    );
  }

  @override
  Widget build(BuildContext context) {
    final detailAsync = ref.watch(collabDetailProvider(widget.requestId));
    final roleContext = ref.watch(moduleGRoleContextProvider).valueOrNull;
    final blockedIds = ref.watch(blockedUserIdsProvider);

    final req = detailAsync.valueOrNull ?? widget.initialRequest;
    if (detailAsync.isLoading && req == null) {
      return const Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: Center(child: CircularProgressIndicator(color: ModuleGColors.ink)),
      );
    }

    if (detailAsync.hasError && req == null) {
      return Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                const ModuleGAppBar(
                  leadingText: 'Collab',
                  italicAccent: 'Detail',
                ),
                const SizedBox(height: 16),
                ModuleGErrorState(
                  message: detailAsync.error.toString(),
                  onRetry: () =>
                      ref.invalidate(collabDetailProvider(widget.requestId)),
                ),
              ],
            ),
          ),
        ),
      );
    }

    if (req == null) {
      return const Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SizedBox.shrink(),
      );
    }

    final isAuthor = req.isOwnedByUser(roleContext?.userId);
    final isBlockedAuthor = blockedIds.contains(req.authorUserId);
    final isEligibleRole = roleContext == null
        ? true
        : CollabRolePolicy.hasEligibleRole(
            roleContext.roles,
            roleContext.activeRole,
          );
    final effectiveStatus = req.effectiveStatus;
    final viewer = req.viewerState;
    final hasResponded = viewer?.hasResponded == true;

    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Collab',
              italicAccent: 'Detail',
              subtitle: 'Non-paid peer collaboration',
              actions: [
                if (isAuthor)
                  ModuleGTag(
                    label: 'v${req.version}',
                    tone: ModuleGTagTone.gray,
                  )
                else
                  IconButton(
                    icon: const Icon(Icons.flag_outlined),
                    tooltip: 'Report collaboration',
                    onPressed: () {
                      Dlg95SafetyReportDialog.show(
                        context,
                        targetType: 'CREATOR_COLLABORATION_REQUEST',
                        targetId: req.id,
                        targetLabel: req.title,
                      );
                    },
                  ),
              ],
            ),
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                backgroundColor: ModuleGColors.primary,
                onRefresh: () async {
                  ref.invalidate(collabDetailProvider(widget.requestId));
                  await ref.read(collabDetailProvider(widget.requestId).future);
                },
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
                  children: [
                    // Status & Mode Badges
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: [
                        const ModuleGTag(
                          label: 'Creative Collaboration',
                          tone: ModuleGTagTone.yellow,
                        ),
                        ModuleGTag(
                          label: effectiveStatus.label,
                          tone: switch (effectiveStatus) {
                            CollabRequestStatus.published => ModuleGTagTone.mint,
                            CollabRequestStatus.paused ||
                            CollabRequestStatus.draft =>
                              ModuleGTagTone.yellow,
                            CollabRequestStatus.filled => ModuleGTagTone.dark,
                            _ => ModuleGTagTone.red,
                          },
                        ),
                        ModuleGTag(
                          label: req.workMode.label,
                          tone: ModuleGTagTone.gray,
                        ),
                        if (req.category != null)
                          ModuleGTag(
                            label: req.category!.name,
                            tone: ModuleGTagTone.gray,
                          ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Text(
                      req.title,
                      style: ModuleGTypography.appTitle().copyWith(
                        fontSize: 21,
                      ),
                    ),
                    const SizedBox(height: 12),

                    // Clickable Author Card -> D09
                    ModuleGCard(
                      padding: const EdgeInsets.all(13),
                      onTap: () {
                        Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (_) => D09CreatorPublicProfileScreen(
                              profileId: req.authorUserId,
                            ),
                          ),
                        );
                      },
                      child: Row(
                        children: [
                          CreatorAvatarImage(
                            imageUrl: req.author.avatarUrl,
                            name: req.author.displayName,
                            size: 46,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        req.author.displayName,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontSize: 14.5,
                                          fontWeight: FontWeight.w900,
                                          color: ModuleGColors.ink,
                                        ),
                                      ),
                                    ),
                                    if (req.author.isVerified) ...[
                                      const SizedBox(width: 4),
                                      const Icon(
                                        Icons.verified_rounded,
                                        size: 15,
                                        color: AppColors.primaryDark,
                                      ),
                                    ],
                                  ],
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  req.author.locationLabel.isNotEmpty
                                      ? req.author.locationLabel
                                      : (req.author.roles.isNotEmpty
                                            ? req.author.roles.join(' · ')
                                            : 'CreatorConnect Collaborator'),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 12,
                                    color: ModuleGColors.textSecondary,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const Icon(
                            Icons.chevron_right_rounded,
                            color: ModuleGColors.textMuted,
                          ),
                        ],
                      ),
                    ),

                    // Location / Deadline Overview Card
                    ModuleGCard(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _DetailMetaRow(
                            icon: Icons.location_on_outlined,
                            label: 'Location & Mode',
                            value:
                                '${req.workMode.label} · ${req.locationDisplay}'
                                '${req.timezone != null && req.timezone!.isNotEmpty ? ' (${req.timezone})' : ''}',
                          ),
                          if (req.responseDeadline != null) ...[
                            const SizedBox(height: 10),
                            _DetailMetaRow(
                              icon: Icons.event_outlined,
                              label: 'Response Deadline',
                              value: ModuleGDates.formatDateTime(
                                req.responseDeadline!,
                              ),
                            ),
                          ],
                          const SizedBox(height: 10),
                          _DetailMetaRow(
                            icon: Icons.people_outline_rounded,
                            label: 'Collaboration Slots',
                            value:
                                '${req.totalOpenSlots} of ${req.totalRequiredSlots} open · ${req.interestCount} interest${req.interestCount == 1 ? '' : 's'}',
                          ),
                        ],
                      ),
                    ),

                    // Collaboration Goal & Summary & Deliverables
                    ModuleGCard(
                      padding: const EdgeInsets.all(15),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'COLLABORATION GOAL',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            req.collaborationGoal,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                              color: ModuleGColors.ink,
                              height: 1.4,
                            ),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            'CREATIVE BRIEF',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                          const SizedBox(height: 6),
                          Text(req.summary, style: ModuleGTypography.body()),
                          if ((req.deliverableSummary ?? '').isNotEmpty) ...[
                            const SizedBox(height: 14),
                            Text(
                              'SHARED DELIVERABLES',
                              style: ModuleGTypography.sectionLabel(),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              req.deliverableSummary!,
                              style: ModuleGTypography.body(),
                            ),
                          ],
                        ],
                      ),
                    ),

                    // Roles Needed
                    ModuleGCard(
                      padding: const EdgeInsets.all(15),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'COLLABORATORS NEEDED (${req.roles.length})',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                          const SizedBox(height: 10),
                          for (final role in req.roles)
                            Container(
                              width: double.infinity,
                              margin: const EdgeInsets.only(bottom: 8),
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: ModuleGColors.bgPrimary,
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(color: ModuleGColors.border),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          role.roleTitle,
                                          style: const TextStyle(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ),
                                      ModuleGTag(
                                        label: role.isFilled
                                            ? 'Filled (${role.selectedCount}/${role.requiredCount})'
                                            : '${role.openSlots} open of ${role.requiredCount}',
                                        tone: role.isFilled
                                            ? ModuleGTagTone.gray
                                            : ModuleGTagTone.mint,
                                      ),
                                    ],
                                  ),
                                  if ((role.description ?? '').isNotEmpty) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      role.description!,
                                      style: const TextStyle(
                                        fontSize: 12.5,
                                        color: ModuleGColors.textSecondary,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),

                    // Skills & Vibe Tags
                    if (req.skills.isNotEmpty || req.vibeTags.isNotEmpty)
                      ModuleGCard(
                        padding: const EdgeInsets.all(15),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (req.skills.isNotEmpty) ...[
                              Text(
                                'SKILLS',
                                style: ModuleGTypography.sectionLabel(),
                              ),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: [
                                  for (final s in req.skills)
                                    ModuleGTag(
                                      label: s.name,
                                      tone: ModuleGTagTone.gray,
                                    ),
                                ],
                              ),
                            ],
                            if (req.skills.isNotEmpty &&
                                req.vibeTags.isNotEmpty)
                              const SizedBox(height: 12),
                            if (req.vibeTags.isNotEmpty) ...[
                              Text(
                                'VIBE TAGS',
                                style: ModuleGTypography.sectionLabel(),
                              ),
                              const SizedBox(height: 8),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: [
                                  for (final v in req.vibeTags)
                                    ModuleGTag(
                                      label: '#$v',
                                      tone: ModuleGTagTone.yellow,
                                    ),
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),

                    // Reference Media
                    if (req.media.isNotEmpty)
                      ModuleGCard(
                        padding: const EdgeInsets.all(15),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'REFERENCE MEDIA (${req.media.length})',
                              style: ModuleGTypography.sectionLabel(),
                            ),
                            const SizedBox(height: 10),
                            for (var i = 0; i < req.media.length; i++)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 8),
                                child: InkWell(
                                  onTap: () =>
                                      _openMediaItem(req, req.media[i], i),
                                  borderRadius: BorderRadius.circular(14),
                                  child: Container(
                                    padding: const EdgeInsets.all(10),
                                    decoration: BoxDecoration(
                                      color: ModuleGColors.bgPrimary,
                                      borderRadius: BorderRadius.circular(14),
                                      border: Border.all(
                                        color: ModuleGColors.border,
                                      ),
                                    ),
                                    child: Row(
                                      children: [
                                        if (req.media[i].isImage &&
                                            req.media[i].bestImageUrl != null)
                                          ClipRRect(
                                            borderRadius: BorderRadius.circular(
                                              10,
                                            ),
                                            child: SafeImage(
                                              url: req.media[i].bestImageUrl!,
                                              width: 48,
                                              height: 48,
                                              fit: BoxFit.cover,
                                            ),
                                          )
                                        else
                                          Container(
                                            width: 48,
                                            height: 48,
                                            decoration: BoxDecoration(
                                              color: ModuleGColors.surface,
                                              borderRadius:
                                                  BorderRadius.circular(10),
                                            ),
                                            child: Icon(
                                              req.media[i].isVideo
                                                  ? Icons.videocam_outlined
                                                  : Icons
                                                        .insert_drive_file_outlined,
                                              color: ModuleGColors.ink,
                                            ),
                                          ),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                req.media[i].originalName,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: const TextStyle(
                                                  fontSize: 13,
                                                  fontWeight: FontWeight.w800,
                                                ),
                                              ),
                                              Text(
                                                req.media[i].downloadUrl != null
                                                    ? '${req.media[i].mediaType} · Tap to view'
                                                    : 'Link expired · Tap to refresh',
                                                style: const TextStyle(
                                                  fontSize: 11.5,
                                                  color: ModuleGColors
                                                      .textSecondary,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const Icon(Icons.open_in_new_rounded,
                                            size: 18),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),

                    // Author Management Panel
                    if (isAuthor)
                      ModuleGCard(
                        highlight: true,
                        padding: const EdgeInsets.all(15),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'AUTHOR CONTROLS',
                              style: ModuleGTypography.sectionLabel(),
                            ),
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: [
                                if (effectiveStatus.canEdit)
                                  ModuleGPillButton(
                                    label: 'Edit Request',
                                    style: ModuleGButtonStyle.outline,
                                    compact: true,
                                    onPressed: _isMutating
                                        ? null
                                        : () async {
                                            await Navigator.push(
                                              context,
                                              MaterialPageRoute<void>(
                                                builder: (_) =>
                                                    CreateCollabRequestScreen(
                                                      initialRequest: req,
                                                    ),
                                              ),
                                            );
                                            if (mounted) {
                                              ref.invalidate(
                                                collabDetailProvider(req.id),
                                              );
                                            }
                                          },
                                  ),
                                if (effectiveStatus.canPublish)
                                  ModuleGPillButton(
                                    label: 'Publish',
                                    style: ModuleGButtonStyle.primary,
                                    compact: true,
                                    onPressed: _isMutating
                                        ? null
                                        : () => _runAuthorStatusAction(
                                            req: req,
                                            actionTag: 'publish',
                                            action: (key) => ref
                                                .read(
                                                  creatorCollabRepositoryProvider,
                                                )
                                                .publishRequest(
                                                  req.id,
                                                  req.version,
                                                  idempotencyKey: key,
                                                ),
                                            successMessage:
                                                'Collaboration published.',
                                          ),
                                  ),
                                if (effectiveStatus.canPause)
                                  ModuleGPillButton(
                                    label: 'Pause',
                                    style: ModuleGButtonStyle.outline,
                                    compact: true,
                                    onPressed: _isMutating
                                        ? null
                                        : () => _runAuthorStatusAction(
                                            req: req,
                                            actionTag: 'pause',
                                            action: (key) => ref
                                                .read(
                                                  creatorCollabRepositoryProvider,
                                                )
                                                .pauseRequest(
                                                  req.id,
                                                  req.version,
                                                  idempotencyKey: key,
                                                ),
                                            successMessage:
                                                'Collaboration paused.',
                                          ),
                                  ),
                                if (effectiveStatus.canClose)
                                  ModuleGPillButton(
                                    label: 'Close',
                                    style: ModuleGButtonStyle.outline,
                                    compact: true,
                                    onPressed: _isMutating
                                        ? null
                                        : () => _runAuthorStatusAction(
                                            req: req,
                                            actionTag: 'close',
                                            action: (key) => ref
                                                .read(
                                                  creatorCollabRepositoryProvider,
                                                )
                                                .closeRequest(
                                                  req.id,
                                                  req.version,
                                                  idempotencyKey: key,
                                                ),
                                            successMessage:
                                                'Collaboration closed.',
                                          ),
                                  ),
                                if (effectiveStatus.canCancel)
                                  ModuleGPillButton(
                                    label: 'Cancel',
                                    style: ModuleGButtonStyle.danger,
                                    compact: true,
                                    onPressed: _isMutating
                                        ? null
                                        : () => _confirmCancel(req),
                                  ),
                              ],
                            ),
                          ],
                        ),
                      ),
                  ],
                ),
              ),
            ),

            // Sticky Role-Aware Bottom Action Bar
            SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                decoration: const BoxDecoration(
                  color: ModuleGColors.surface,
                  border: Border(top: BorderSide(color: ModuleGColors.border)),
                ),
                child: isAuthor
                    ? ModuleGPillButton(
                        label:
                            'View Incoming Interests (${req.interestCount})',
                        style: ModuleGButtonStyle.primary,
                        fullWidth: true,
                        onPressed: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => CollabIncomingInterestsScreen(
                                requestId: req.id,
                                initialRequest: req,
                              ),
                            ),
                          );
                          if (mounted) {
                            ref.invalidate(collabDetailProvider(req.id));
                          }
                        },
                      )
                    : isBlockedAuthor
                    ? const Text(
                        'Interaction disabled because this user is blocked.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: ModuleGColors.textSecondary,
                        ),
                      )
                    : hasResponded
                    ? Row(
                        children: [
                          Expanded(
                            child: ModuleGPillButton(
                              label:
                                  'My Interest · ${viewer?.myInterestStatus?.label ?? 'Submitted'}',
                              style: ModuleGButtonStyle.outline,
                              compact: true,
                              onPressed: () => Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) =>
                                      const MyCollabInterestsScreen(),
                                ),
                              ),
                            ),
                          ),
                          if (viewer?.conversationId != null &&
                              viewer!.conversationId!.isNotEmpty) ...[
                            const SizedBox(width: 8),
                            Expanded(
                              child: ModuleGPillButton(
                                label: 'Open Chat',
                                style: ModuleGButtonStyle.primary,
                                compact: true,
                                onPressed: () => Navigator.pushNamed(
                                  context,
                                  '/chat',
                                  arguments: viewer.conversationId,
                                ),
                              ),
                            ),
                          ],
                        ],
                      )
                    : !isEligibleRole
                    ? const Text(
                        'Creator Collaboration requests are open to Creator, Professional, and Podcaster accounts.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: ModuleGColors.textSecondary,
                        ),
                      )
                    : effectiveStatus.isOpenForInterests &&
                          req.totalOpenSlots > 0
                    ? ModuleGPillButton(
                        label: 'Express Interest',
                        style: ModuleGButtonStyle.primary,
                        fullWidth: true,
                        onPressed: () async {
                          final submitted = await ExpressInterestSheet.show(
                            context,
                            request: req,
                          );
                          if (submitted != null && context.mounted) {
                            ref.invalidate(collabDetailProvider(req.id));
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text(
                                  'Submitted! The creator will review your pitch.',
                                ),
                                backgroundColor: AppColors.success,
                                behavior: SnackBarBehavior.floating,
                              ),
                            );
                          }
                        },
                      )
                    : ModuleGPillButton(
                        label: effectiveStatus.label,
                        style: ModuleGButtonStyle.outline,
                        fullWidth: true,
                        onPressed: null,
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DetailMetaRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _DetailMetaRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 17, color: ModuleGColors.ink),
        const SizedBox(width: 9),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                  color: ModuleGColors.textMuted,
                ),
              ),
              const SizedBox(height: 1),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w700,
                  color: ModuleGColors.ink,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

Future<void> launchExternalHttpLink(BuildContext context, String rawUrl) async {
  if (!isValidHttpUrl(rawUrl)) return;
  final uri = Uri.parse(rawUrl.trim());
  final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!launched && context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Could not open external link.')),
    );
  }
}
