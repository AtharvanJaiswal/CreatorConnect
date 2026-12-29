import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../chat/domain/entities/chat_entities.dart';
import '../../../chat/presentation/screens/e07_attachment_viewer_screen.dart';
import '../../../discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../controllers/creator_collab_controllers.dart';
import 'collab_detail_screen.dart';

class CollabIncomingInterestsScreen extends ConsumerStatefulWidget {
  final String requestId;
  final CollabRequestEntity? initialRequest;

  const CollabIncomingInterestsScreen({
    super.key,
    required this.requestId,
    this.initialRequest,
  });

  @override
  ConsumerState<CollabIncomingInterestsScreen> createState() =>
      _CollabIncomingInterestsScreenState();
}

class _CollabIncomingInterestsScreenState
    extends ConsumerState<CollabIncomingInterestsScreen> {
  CollabInterestStatus? _statusFilter;
  String? _roleFilterId;
  List<CollabInterestEntity> _items = const [];
  String? _nextCursor;
  bool _hasMore = false;
  bool _isLoading = true;
  bool _isLoadingMore = false;
  String? _error;
  final Set<String> _busyInterestIds = {};
  CollabRequestEntity? _request;

  @override
  void initState() {
    super.initState();
    _request = widget.initialRequest;
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final repo = ref.read(creatorCollabRepositoryProvider);
      final reqFuture = repo.getById(widget.requestId);
      final listFuture = repo.listInterestsForRequest(
        widget.requestId,
        status: _statusFilter,
        roleRequirementId: _roleFilterId,
      );
      final req = await reqFuture;
      final page = await listFuture;
      if (!mounted) return;
      setState(() {
        _request = req;
        _items = page.items;
        _nextCursor = page.nextCursor;
        _hasMore = page.hasMore;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _error = e.toString();
      });
    }
  }

  Future<void> _loadMore() async {
    if (_isLoadingMore || !_hasMore || _nextCursor == null) return;
    setState(() => _isLoadingMore = true);
    try {
      final repo = ref.read(creatorCollabRepositoryProvider);
      final page = await repo.listInterestsForRequest(
        widget.requestId,
        status: _statusFilter,
        roleRequirementId: _roleFilterId,
        cursor: _nextCursor,
      );
      if (!mounted) return;
      final seen = _items.map((e) => e.id).toSet();
      setState(() {
        _items = [
          ..._items,
          ...page.items.where((e) => !seen.contains(e.id)),
        ];
        _nextCursor = page.nextCursor;
        _hasMore = page.hasMore;
        _isLoadingMore = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _isLoadingMore = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString())),
      );
    }
  }

  Future<String?> _promptDecisionNote({
    required String title,
    required String subtitle,
    required String confirmLabel,
    Color confirmColor = AppColors.primary,
    Color confirmTextColor = AppColors.textPrimary,
  }) async {
    final controller = TextEditingController();
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: ModuleGColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(
          title,
          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              subtitle,
              style: const TextStyle(
                fontSize: 13,
                color: ModuleGColors.textSecondary,
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: controller,
              maxLength: 500,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Optional note (max 500 chars)',
                hintText: 'Share context or next steps...',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: confirmColor,
              foregroundColor: confirmTextColor,
              elevation: 0,
            ),
            child: Text(confirmLabel),
          ),
        ],
      ),
    );
    final note = controller.text.trim();
    controller.dispose();
    if (confirm != true) return null;
    return note;
  }

  Future<void> _shortlist(CollabInterestEntity item) async {
    if (_busyInterestIds.contains(item.id)) return;
    setState(() => _busyInterestIds.add(item.id));
    try {
      final updated = await ref
          .read(creatorCollabRepositoryProvider)
          .shortlistInterest(widget.requestId, item.id);
      if (!mounted) return;
      _replaceInterest(updated);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Shortlisted ${item.responder.displayName}.'),
          backgroundColor: AppColors.success,
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString()), backgroundColor: AppColors.error),
      );
    } finally {
      if (mounted) setState(() => _busyInterestIds.remove(item.id));
    }
  }

  Future<void> _select(CollabInterestEntity item) async {
    if (_busyInterestIds.contains(item.id)) return;
    final note = await _promptDecisionNote(
      title: 'Select ${item.responder.displayName}?',
      subtitle:
          'Selecting fills 1 open slot in "${item.roleTitle}" and opens a collaboration chat when available.',
      confirmLabel: 'Confirm Selection',
    );
    if (note == null || !mounted) return;

    setState(() => _busyInterestIds.add(item.id));
    try {
      final res = await ref
          .read(creatorCollabRepositoryProvider)
          .selectInterest(
            widget.requestId,
            item.id,
            note: note.isEmpty ? null : note,
          );
      if (!mounted) return;
      setState(() {
        _request = res.request;
      });
      _replaceInterest(res.interest);
      ref.read(myCollabRequestsProvider.notifier).replaceItem(res.request);
      ref.read(collabDiscoveryProvider.notifier).upsertLocalRequest(res.request);
      ref.invalidate(collabDetailProvider(widget.requestId));

      final convId = res.conversationId;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            convId != null && convId.isNotEmpty
                ? '${item.responder.displayName} selected! Chat unlocked.'
                : '${item.responder.displayName} selected!',
          ),
          backgroundColor: AppColors.success,
          behavior: SnackBarBehavior.floating,
          action: convId != null && convId.isNotEmpty
              ? SnackBarAction(
                  label: 'Open Chat',
                  textColor: Colors.white,
                  onPressed: () =>
                      Navigator.pushNamed(context, '/chat', arguments: convId),
                )
              : null,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString()), backgroundColor: AppColors.error),
      );
      await _load();
    } finally {
      if (mounted) setState(() => _busyInterestIds.remove(item.id));
    }
  }

  Future<void> _decline(CollabInterestEntity item) async {
    if (_busyInterestIds.contains(item.id)) return;
    final note = await _promptDecisionNote(
      title: 'Decline ${item.responder.displayName}?',
      subtitle: 'This responder will be notified that this role moved forward.',
      confirmLabel: 'Decline',
      confirmColor: AppColors.error,
      confirmTextColor: Colors.white,
    );
    if (note == null || !mounted) return;

    setState(() => _busyInterestIds.add(item.id));
    try {
      final updated = await ref
          .read(creatorCollabRepositoryProvider)
          .declineInterest(
            widget.requestId,
            item.id,
            note: note.isEmpty ? null : note,
          );
      if (!mounted) return;
      _replaceInterest(updated);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Response declined.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(e.toString()), backgroundColor: AppColors.error),
      );
    } finally {
      if (mounted) setState(() => _busyInterestIds.remove(item.id));
    }
  }

  void _replaceInterest(CollabInterestEntity updated) {
    final idx = _items.indexWhere((e) => e.id == updated.id);
    if (idx >= 0) {
      final next = [..._items];
      next[idx] = updated;
      setState(() => _items = next);
    } else {
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final req = _request;
    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Incoming',
              italicAccent: 'Interests',
              subtitle: req?.title ?? 'Author review workspace',
            ),
            if (req != null && req.roles.isNotEmpty)
              SizedBox(
                height: 40,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  children: [
                    ModuleGChip(
                      label: 'All Roles (${req.totalOpenSlots} open)',
                      selected: _roleFilterId == null,
                      onTap: () {
                        setState(() => _roleFilterId = null);
                        _load();
                      },
                    ),
                    const SizedBox(width: 6),
                    for (final role in req.roles) ...[
                      ModuleGChip(
                        label: '${role.roleTitle} (${role.openSlots} open)',
                        selected: _roleFilterId == role.id,
                        onTap: () {
                          setState(() => _roleFilterId = role.id);
                          _load();
                        },
                      ),
                      const SizedBox(width: 6),
                    ],
                  ],
                ),
              ),
            const SizedBox(height: 6),
            SizedBox(
              height: 40,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                children: [
                  for (final s in const <(CollabInterestStatus?, String)>[
                    (null, 'All Statuses'),
                    (CollabInterestStatus.submitted, 'Submitted'),
                    (CollabInterestStatus.shortlisted, 'Shortlisted'),
                    (CollabInterestStatus.selected, 'Selected'),
                    (CollabInterestStatus.declined, 'Declined'),
                  ]) ...[
                    ModuleGChip(
                      label: s.$2,
                      selected: _statusFilter == s.$1,
                      onTap: () {
                        setState(() => _statusFilter = s.$1);
                        _load();
                      },
                    ),
                    const SizedBox(width: 6),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: RefreshIndicator(
                color: ModuleGColors.ink,
                backgroundColor: ModuleGColors.primary,
                onRefresh: _load,
                child: _isLoading && _items.isEmpty
                    ? const Padding(
                        padding: EdgeInsets.all(16),
                        child: ModuleGLoadingSkeleton(count: 3),
                      )
                    : _error != null && _items.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          ModuleGErrorState(
                            message: _error!,
                            onRetry: _load,
                          ),
                        ],
                      )
                    : _items.isEmpty
                    ? ListView(
                        padding: const EdgeInsets.all(16),
                        children: const [
                          ModuleGEmptyState(
                            icon: Icons.inbox_outlined,
                            title: 'No collaboration interests yet',
                            subtitle:
                                'When creators express interest in your roles, their pitches and portfolios appear here.',
                          ),
                        ],
                      )
                    : NotificationListener<ScrollNotification>(
                        onNotification: (notification) {
                          if (notification is ScrollUpdateNotification ||
                              notification is OverscrollNotification) {
                            final metrics = notification.metrics;
                            if (metrics.maxScrollExtent > 0 &&
                                metrics.pixels >=
                                    metrics.maxScrollExtent * 0.80) {
                              _loadMore();
                            }
                          }
                          return false;
                        },
                        child: ListView.builder(
                        padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
                        itemCount: _items.length + (_hasMore ? 1 : 0),
                        itemBuilder: (context, index) {
                          if (index >= _items.length) {
                            return Padding(
                              padding: const EdgeInsets.only(top: 6),
                              child: Center(
                                child: ModuleGPillButton(
                                  label: _isLoadingMore
                                      ? 'Loading...'
                                      : 'Load More',
                                  style: ModuleGButtonStyle.outline,
                                  compact: true,
                                  onPressed: _isLoadingMore ? null : _loadMore,
                                ),
                              ),
                            );
                          }
                          final item = _items[index];
                          final isBusy = _busyInterestIds.contains(item.id);
                          return ModuleGCard(
                            padding: const EdgeInsets.all(14),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                InkWell(
                                  onTap: () => Navigator.push(
                                    context,
                                    MaterialPageRoute<void>(
                                      builder: (_) =>
                                          D09CreatorPublicProfileScreen(
                                            profileId: item.responderUserId,
                                          ),
                                    ),
                                  ),
                                  child: Row(
                                    children: [
                                      CreatorAvatarImage(
                                        imageUrl: item.responder.avatarUrl,
                                        name: item.responder.displayName,
                                        size: 42,
                                      ),
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Flexible(
                                                  child: Text(
                                                    item.responder.displayName,
                                                    maxLines: 1,
                                                    overflow:
                                                        TextOverflow.ellipsis,
                                                    style: const TextStyle(
                                                      fontSize: 14.5,
                                                      fontWeight:
                                                          FontWeight.w900,
                                                    ),
                                                  ),
                                                ),
                                                if (item.responder.isVerified)
                                                  const Padding(
                                                    padding: EdgeInsets.only(
                                                      left: 4,
                                                    ),
                                                    child: Icon(
                                                      Icons.verified_rounded,
                                                      size: 14,
                                                      color:
                                                          AppColors.primaryDark,
                                                    ),
                                                  ),
                                              ],
                                            ),
                                            Text(
                                              '${item.roleTitle} · ${ModuleGDates.formatShortDate(item.createdAt)}',
                                              style: const TextStyle(
                                                fontSize: 12,
                                                color:
                                                    ModuleGColors.textSecondary,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      ModuleGTag(
                                        label: item.status.label,
                                        tone: switch (item.status) {
                                          CollabInterestStatus.selected =>
                                            ModuleGTagTone.mint,
                                          CollabInterestStatus.shortlisted =>
                                            ModuleGTagTone.yellow,
                                          CollabInterestStatus.declined =>
                                            ModuleGTagTone.red,
                                          _ => ModuleGTagTone.gray,
                                        },
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  item.pitch,
                                  style: ModuleGTypography.body().copyWith(
                                    fontSize: 13.5,
                                  ),
                                ),
                                if (item.portfolioLinks.isNotEmpty) ...[
                                  const SizedBox(height: 8),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      for (final link in item.portfolioLinks)
                                        ActionChip(
                                          avatar: const Icon(
                                            Icons.link_rounded,
                                            size: 15,
                                          ),
                                          label: Text(
                                            link,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                          onPressed: () =>
                                              launchExternalHttpLink(
                                                context,
                                                link,
                                              ),
                                        ),
                                    ],
                                  ),
                                ],
                                if (item.attachments.isNotEmpty) ...[
                                  const SizedBox(height: 8),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      for (final att in item.attachments)
                                        ActionChip(
                                          avatar: const Icon(
                                            Icons.attachment_rounded,
                                            size: 15,
                                          ),
                                          label: Text(
                                            att.originalName,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                          onPressed: () {
                                            if (att.downloadUrl == null) return;
                                            final mappedType = switch (
                                                att.mediaType
                                                    .trim()
                                                    .toUpperCase()) {
                                              'IMAGE' => AttachmentType.image,
                                              'VIDEO' => AttachmentType.video,
                                              _ => AttachmentType.document,
                                            };
                                            Navigator.push(
                                              context,
                                              MaterialPageRoute<void>(
                                                builder: (_) =>
                                                    E07AttachmentViewerScreen(
                                                      attachment:
                                                          MessageAttachment(
                                                            id: att
                                                                .mediaAssetId,
                                                            mediaAssetId: att
                                                                .mediaAssetId,
                                                            type: mappedType,
                                                            fileName: att
                                                                .originalName,
                                                            fileSize: '',
                                                            mimeType:
                                                                att.mimeType,
                                                            url: att
                                                                .downloadUrl!,
                                                            thumbnailUrl: att
                                                                .thumbnailUrl,
                                                          ),
                                                      sentBy: item
                                                          .responder
                                                          .displayName,
                                                    ),
                                              ),
                                            );
                                          },
                                        ),
                                    ],
                                  ),
                                ],
                                const SizedBox(height: 12),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    ModuleGPillButton(
                                      label: 'View Profile',
                                      style: ModuleGButtonStyle.outline,
                                      compact: true,
                                      onPressed: () => Navigator.push(
                                        context,
                                        MaterialPageRoute<void>(
                                          builder: (_) =>
                                              D09CreatorPublicProfileScreen(
                                                profileId: item.responderUserId,
                                              ),
                                        ),
                                      ),
                                    ),
                                    if (item.status.canShortlist)
                                      ModuleGPillButton(
                                        label: 'Shortlist',
                                        style: ModuleGButtonStyle.outline,
                                        compact: true,
                                        onPressed: isBusy
                                            ? null
                                            : () => _shortlist(item),
                                      ),
                                    if (item.status.canSelect)
                                      ModuleGPillButton(
                                        label: 'Select',
                                        style: ModuleGButtonStyle.primary,
                                        compact: true,
                                        isLoading: isBusy,
                                        onPressed:
                                            isBusy ? null : () => _select(item),
                                      ),
                                    if (item.status.canDecline)
                                      ModuleGPillButton(
                                        label: 'Decline',
                                        style: ModuleGButtonStyle.danger,
                                        compact: true,
                                        onPressed: isBusy
                                            ? null
                                            : () => _decline(item),
                                      ),
                                    if (item.conversationId != null &&
                                        item.conversationId!.isNotEmpty)
                                      ModuleGPillButton(
                                        label: 'Open Chat',
                                        style: ModuleGButtonStyle.dark,
                                        compact: true,
                                        onPressed: () => Navigator.pushNamed(
                                          context,
                                          '/chat',
                                          arguments: item.conversationId,
                                        ),
                                      ),
                                  ],
                                ),
                              ],
                            ),
                          );
                        },
                      ),
                    ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
