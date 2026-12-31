import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_69_delete_post_dialog.dart';
import '../dialogs/dlg_95_safety_report_dialog.dart';
import '../dialogs/dlg_a7_moderator_action_dialog.dart';
import '../widgets/community_feed_cards.dart';
import 'j07_event_detail_screen.dart';

/// J05: Post Detail & Discussion Thread (SCR-042)
class J05PostDetailScreen extends ConsumerStatefulWidget {
  final String postId;
  final CommunityPostItem? initialPost;

  const J05PostDetailScreen({
    super.key,
    required this.postId,
    this.initialPost,
  });

  @override
  ConsumerState<J05PostDetailScreen> createState() =>
      _J05PostDetailScreenState();
}

class _J05PostDetailScreenState extends ConsumerState<J05PostDetailScreen> {
  final TextEditingController _commentController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  final FocusNode _composerFocusNode = FocusNode();
  late final StateController<String?> _activePostCtrl;
  bool _isPostingComment = false;
  CommunityCommentItem? _replyingTo;

  @override
  void initState() {
    super.initState();
    _activePostCtrl = ref.read(activeDetailPostIdProvider.notifier);
    Future.microtask(() {
      if (mounted) {
        _activePostCtrl.state = widget.postId;
      }
    });
  }

  @override
  void dispose() {
    final postId = widget.postId;
    Future.microtask(() {
      if (_activePostCtrl.mounted && _activePostCtrl.state == postId) {
        _activePostCtrl.state = null;
      }
    });
    _commentController.dispose();
    _scrollController.dispose();
    _composerFocusNode.dispose();
    super.dispose();
  }

  Future<void> _submitComment() async {
    final text = _commentController.text.trim();
    if (text.isEmpty || _isPostingComment) return;

    setState(() => _isPostingComment = true);
    final res = await ref
        .read(postDetailProvider(widget.postId).notifier)
        .addComment(text, parentCommentId: _replyingTo?.id);

    if (!mounted) return;
    setState(() => _isPostingComment = false);

    if (res.ok) {
      // Clear only after server confirmation; failure preserves typed text.
      _commentController.clear();
      setState(() => _replyingTo = null);
      FocusScope.of(context).unfocus();
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scrollController.hasClients) {
          final reduceMotion = MediaQuery.disableAnimationsOf(context);
          if (reduceMotion) {
            _scrollController.jumpTo(
              _scrollController.position.maxScrollExtent,
            );
          } else {
            _scrollController.animateTo(
              _scrollController.position.maxScrollExtent,
              duration: const Duration(milliseconds: 260),
              curve: Curves.easeOutCubic,
            );
          }
        }
      });
    } else {
      _showToast(res.error ?? 'Failed to post reply.', isError: true);
    }
  }

  Future<void> _openEditPostDialog(CommunityPostItem post) async {
    final titleCtrl = TextEditingController(text: post.title);
    final bodyCtrl = TextEditingController(text: post.body);
    String? errorMsg;

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocalState) => AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          title: const Text(
            'Edit Post',
            style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  maxLength: 200,
                  decoration: const InputDecoration(
                    labelText: 'Title (max 200 chars)',
                  ),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: bodyCtrl,
                  minLines: 4,
                  maxLines: 8,
                  decoration: const InputDecoration(
                    labelText: 'Body',
                  ),
                ),
                if (errorMsg != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    errorMsg!,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.error,
                    ),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: () {
                if (titleCtrl.text.trim().isEmpty ||
                    bodyCtrl.text.trim().isEmpty) {
                  setLocalState(() {
                    errorMsg = 'Title and content cannot be empty.';
                  });
                  return;
                }
                Navigator.pop(ctx, true);
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
              ),
              child: const Text(
                'Save',
                style: TextStyle(fontWeight: FontWeight.w900),
              ),
            ),
          ],
        ),
      ),
    );

    if (saved == true && mounted) {
      final res = await ref
          .read(postDetailProvider(widget.postId).notifier)
          .updatePost(
            title: titleCtrl.text.trim(),
            body: bodyCtrl.text.trim(),
          );
      if (!mounted) return;
      _showToast(
        res.ok ? 'Post updated.' : (res.error ?? 'Could not update post.'),
        isError: !res.ok,
      );
    }

    titleCtrl.dispose();
    bodyCtrl.dispose();
  }

  Future<void> _openEditCommentDialog(CommunityCommentItem comment) async {
    final ctrl = TextEditingController(text: comment.content);
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Edit Reply',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        content: TextField(
          controller: ctrl,
          minLines: 2,
          maxLines: 6,
          maxLength: 2000,
          decoration: const InputDecoration(hintText: 'Update your comment...'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: AppColors.textPrimary,
            ),
            child: const Text(
              'Save',
              style: TextStyle(fontWeight: FontWeight.w900),
            ),
          ),
        ],
      ),
    );
    if (saved == true && ctrl.text.trim().isNotEmpty && mounted) {
      final res = await ref
          .read(postDetailProvider(widget.postId).notifier)
          .editComment(comment.id, ctrl.text.trim());
      if (!mounted) return;
      _showToast(
        res.ok
            ? 'Comment updated.'
            : (res.error ?? 'Could not update comment.'),
        isError: !res.ok,
      );
    }
    ctrl.dispose();
  }

  Future<void> _sharePost(CommunityPostItem post) async {
    await Clipboard.setData(ClipboardData(text: post.effectiveShareUrl));
    if (mounted) {
      _showToast('Post link copied to clipboard.', isError: false);
    }
  }

  void _showOverflowMenu(CommunityPostItem post) {
    final currentUserId = ref.read(currentCommunityUserIdProvider);
    final activeCommunity = ref.read(activeCommunityProvider);
    final isAuthor = currentUserId != null && currentUserId == post.authorId;
    final canModerate =
        activeCommunity != null &&
        activeCommunity.id == post.communityId &&
        activeCommunity.canModerate;

    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => SafeArea(
        top: false,
        child: Container(
          decoration: const BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 38,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              const SizedBox(height: 16),
              ListTile(
                leading: const Icon(
                  Icons.share_outlined,
                  color: AppColors.textPrimary,
                ),
                title: const Text(
                  'Copy Post Link',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                ),
                subtitle: Text(
                  post.effectiveShareUrl,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.textMuted,
                  ),
                ),
                onTap: () async {
                  Navigator.pop(ctx);
                  await _sharePost(post);
                },
              ),
              if (!isAuthor)
                ListTile(
                  leading: const Icon(
                    Icons.flag_outlined,
                    color: AppColors.error,
                  ),
                  title: const Text(
                    'Report Post to Trust & Safety',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                  subtitle: const Text(
                    'Submit moderation report via /api/v1/reports',
                    style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                  ),
                  onTap: () {
                    Navigator.pop(ctx);
                    Dlg95SafetyReportDialog.show(
                      context,
                      targetType: 'COMMUNITY_POST',
                      targetId: post.id,
                      targetLabel: 'Post',
                    );
                  },
                ),
              if (isAuthor || canModerate)
                ListTile(
                  leading: const Icon(
                    Icons.edit_outlined,
                    color: AppColors.textPrimary,
                  ),
                  title: const Text(
                    'Edit Post',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                  onTap: () {
                    Navigator.pop(ctx);
                    _openEditPostDialog(post);
                  },
                ),
              if (canModerate)
                ListTile(
                  leading: const Icon(
                    Icons.admin_panel_settings_outlined,
                    color: AppColors.textPrimary,
                  ),
                  title: const Text(
                    'Moderator Action (Admin)',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                  ),
                  subtitle: const Text(
                    'Hide, unhide, or remove post with audit reason',
                    style: TextStyle(fontSize: 11.5, color: AppColors.textMuted),
                  ),
                  onTap: () async {
                    Navigator.pop(ctx);
                    final moderated = await DlgA7ModeratorActionDialog.show(
                      context,
                      postId: post.id,
                    );
                    if (moderated == true && mounted) {
                      ref
                          .read(postDetailProvider(widget.postId).notifier)
                          .loadPostAndComments();
                    }
                  },
                ),
              if (isAuthor || canModerate)
                ListTile(
                  leading: const Icon(
                    Icons.delete_outline_rounded,
                    color: AppColors.error,
                  ),
                  title: const Text(
                    'Delete Post',
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: 14,
                      color: AppColors.error,
                    ),
                  ),
                  onTap: () async {
                    Navigator.pop(ctx);
                    final confirmed = await Dlg69DeletePostDialog.show(context);
                    if (confirmed == true && mounted) {
                      final res = await ref
                          .read(postDetailProvider(widget.postId).notifier)
                          .deletePost();
                      if (!mounted) return;
                      if (res.ok) {
                        Navigator.pop(context);
                        _showToast('Post deleted successfully.', isError: false);
                      } else {
                        _showToast(
                          res.error ?? 'Failed to delete post.',
                          isError: true,
                        );
                      }
                    }
                  },
                ),
            ],
          ),
        ),
      ),
    );
  }

  void _showToast(String message, {required bool isError}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: isError ? AppColors.error : AppColors.success,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  void _openProfile(CommunityAuthorSummary author) {
    if (author.id.isEmpty) return;
    Navigator.pushNamed(
      context,
      '/profile/detail',
      arguments: {'id': author.id, 'role': author.role},
    );
  }

  @override
  Widget build(BuildContext context) {
    final detailAsync = ref.watch(postDetailProvider(widget.postId));
    final activePost = detailAsync.valueOrNull?.post ?? widget.initialPost;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      resizeToAvoidBottomInset: true,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        titleSpacing: 4,
        title: Text(
          activePost?.type.displayName ?? 'Discussion',
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: AppTypography.headingMedium().copyWith(
            fontSize: 17,
            fontWeight: FontWeight.w800,
          ),
        ),
        actions: [
          if (activePost != null)
            IconButton(
              icon: const Icon(
                Icons.ios_share_rounded,
                size: 20,
                color: AppColors.textPrimary,
              ),
              tooltip: 'Share post',
              onPressed: () => _sharePost(activePost),
            ),
          if (activePost != null)
            IconButton(
              icon: const Icon(
                Icons.more_horiz_rounded,
                color: AppColors.textPrimary,
              ),
              tooltip: 'More actions',
              onPressed: () => _showOverflowMenu(activePost),
            ),
        ],
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: detailAsync.when(
        data: (state) => _buildContent(
          context,
          state,
          isInitialLoadingComments: false,
        ),
        loading: () => widget.initialPost != null
            ? _buildContent(
                context,
                PostDetailState(post: widget.initialPost!),
                isInitialLoadingComments: true,
              )
            : const Padding(
                padding: EdgeInsets.all(16),
                child: CommunityFeedSkeleton(itemCount: 2),
              ),
        error: (err, _) => widget.initialPost != null
            ? _buildContent(
                context,
                PostDetailState(
                  post: widget.initialPost!,
                  refreshError: communityFriendlyError(
                    err,
                    fallback: 'Could not load latest replies.',
                  ),
                ),
                isInitialLoadingComments: false,
              )
            : Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Container(
                    padding: const EdgeInsets.all(22),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.error_outline_rounded,
                          size: 36,
                          color: AppColors.textMuted,
                        ),
                        const SizedBox(height: 10),
                        Text(
                          communityFriendlyError(
                            err,
                            fallback: 'Could not load discussion.',
                          ),
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 14,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 14),
                        OutlinedButton.icon(
                          onPressed: () => ref
                              .read(postDetailProvider(widget.postId).notifier)
                              .loadPostAndComments(),
                          icon: const Icon(Icons.refresh_rounded, size: 18),
                          label: const Text('Retry'),
                          style: OutlinedButton.styleFrom(
                            minimumSize: const Size(0, 48),
                            padding: const EdgeInsets.symmetric(horizontal: 20),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
      ),
    );
  }

  Widget _buildContent(
    BuildContext context,
    PostDetailState state, {
    required bool isInitialLoadingComments,
  }) {
    final post = state.post;
    final comments = state.comments;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    // Organize comments into top-level threads and replies map.
    final commentIds = comments.map((c) => c.id).toSet();
    final topLevel = <CommunityCommentItem>[];
    final repliesByParent = <String, List<CommunityCommentItem>>{};
    for (final c in comments) {
      if (c.parentCommentId != null && commentIds.contains(c.parentCommentId)) {
        repliesByParent.putIfAbsent(c.parentCommentId!, () => []).add(c);
      } else {
        topLevel.add(c);
      }
    }

    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            color: AppColors.textPrimary,
            backgroundColor: AppColors.primary,
            onRefresh: () => ref
                .read(postDetailProvider(widget.postId).notifier)
                .loadPostAndComments(),
            child: ListView(
              controller: _scrollController,
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
              children: [
                if (state.isRefreshing) ...[
                  const LinearProgressIndicator(
                    minHeight: 2,
                    color: AppColors.primary,
                    backgroundColor: AppColors.backgroundSecondary,
                  ),
                  const SizedBox(height: 12),
                ],

                if (state.refreshError != null) ...[
                  Container(
                    margin: const EdgeInsets.only(bottom: 12),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: const Color(0xFFFCA5A5)),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.cloud_off_rounded,
                          size: 16,
                          color: AppColors.error,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            state.refreshError!,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.error,
                            ),
                          ),
                        ),
                        TextButton(
                          onPressed: () => ref
                              .read(postDetailProvider(widget.postId).notifier)
                              .loadPostAndComments(),
                          child: const Text(
                            'Retry',
                            style: TextStyle(fontWeight: FontWeight.w800),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],

                // Post Content Card matching HTML J05
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: post.isPinned
                        ? const Color(0xFFFFFDF5)
                        : AppColors.surface,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(
                      color: post.isPinned
                          ? AppColors.primary
                          : AppColors.border,
                      width: 1.5,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Type & Pinned Badges
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          CommunityBadgePill.forPostType(post.type),
                          if (post.isPinned)
                            const CommunityBadgePill(
                              label: 'Pinned',
                              backgroundColor: AppColors.tintSun,
                              textColor: Color(0xFF7A5900),
                              borderColor: AppColors.primary,
                              icon: Icons.push_pin_rounded,
                            ),
                        ],
                      ),
                      const SizedBox(height: 12),

                      // Author Header
                      GestureDetector(
                        onTap: () => _openProfile(post.author),
                        child: Row(
                          children: [
                            CommunityAvatar(author: post.author, size: 44),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          post.author.name,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w900,
                                            fontSize: 15,
                                            color: AppColors.textPrimary,
                                          ),
                                        ),
                                      ),
                                      if (post.author.isVerified) ...[
                                        const SizedBox(width: 4),
                                        const Icon(
                                          Icons.verified_rounded,
                                          size: 16,
                                          color: AppColors.success,
                                        ),
                                      ],
                                      if (post.authorBadge != null) ...[
                                        const SizedBox(width: 6),
                                        CommunityAuthorRoleBadge(
                                          badge: post.authorBadge!,
                                        ),
                                      ],
                                    ],
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${post.author.role ?? 'Creator'} · ${post.city} · ${formatCommunityRelativeTime(post.createdAt)}'
                                    '${post.editedAt != null ? ' · Edited' : ''}',
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Title & Full Body
                      Text(
                        post.title,
                        style: AppTypography.headingMedium().copyWith(
                          fontSize: 19,
                          fontWeight: FontWeight.w900,
                          height: 1.28,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        post.body,
                        style: AppTypography.bodyMedium().copyWith(
                          fontSize: 15,
                          height: 1.55,
                          color: AppColors.textPrimary,
                        ),
                      ),

                      if (post.resolvedMedia.isNotEmpty) ...[
                        const SizedBox(height: 14),
                        CommunityPostMediaGallery(
                          media: post.resolvedMedia,
                          isDetail: true,
                        ),
                      ],

                      // Hashtags
                      if (post.tags.isNotEmpty) ...[
                        const SizedBox(height: 14),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: post.tags.map((tag) {
                            final display = tag.startsWith('#') ? tag : '#$tag';
                            return Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.backgroundPrimary,
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(color: AppColors.border),
                              ),
                              child: Text(
                                display,
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            );
                          }).toList(),
                        ),
                      ],

                      // Linked Assignment
                      if (post.linkedAssignment != null) ...[
                        const SizedBox(height: 16),
                        Material(
                          color: const Color(0xFFE6F4EC),
                          borderRadius: BorderRadius.circular(14),
                          child: InkWell(
                            onTap: () {
                              Navigator.pushNamed(
                                context,
                                '/campaigns/brief-detail',
                                arguments: post.linkedAssignment!.id,
                              );
                            },
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: const Color(0xFF9CD4B5),
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.work_outline_rounded,
                                    color: Color(0xFF1B5E20),
                                    size: 22,
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          post.linkedAssignment!.title,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w900,
                                            fontSize: 14,
                                            color: AppColors.textPrimary,
                                          ),
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          '${formatInrCurrency(post.linkedAssignment!.budgetMin, currency: post.linkedAssignment!.currency)} – ${formatInrCurrency(post.linkedAssignment!.budgetMax, currency: post.linkedAssignment!.currency)}',
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            color: Color(0xFF1B5E20),
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const Icon(
                                    Icons.chevron_right_rounded,
                                    color: Color(0xFF1B5E20),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],

                      // Linked Event
                      if (post.linkedEvent != null) ...[
                        const SizedBox(height: 16),
                        Material(
                          color: const Color(0xFFEAF4FF),
                          borderRadius: BorderRadius.circular(14),
                          child: InkWell(
                            onTap: () {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => J07EventDetailScreen(
                                    event: CommunityEventItem(
                                      id: post.linkedEvent!.id,
                                      communityId: post.communityId,
                                      organizerId: post.author.id,
                                      title: post.linkedEvent!.title,
                                      description: post.body,
                                      venue: post.linkedEvent!.venue,
                                      eventDate:
                                          post.linkedEvent!.eventDate ??
                                          DateTime.now(),
                                      rsvpCount: post.linkedEvent!.rsvpCount,
                                      organizer: post.author,
                                      city: post.city,
                                      createdAt: DateTime.now(),
                                    ),
                                  ),
                                ),
                              );
                            },
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: const Color(0xFFA6CCF7),
                                ),
                              ),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.event_available_rounded,
                                    color: Color(0xFF1E65B8),
                                    size: 22,
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          post.linkedEvent!.title,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w900,
                                            fontSize: 14,
                                            color: AppColors.textPrimary,
                                          ),
                                        ),
                                        const SizedBox(height: 2),
                                        Text(
                                          '${post.linkedEvent!.venue} · ${post.linkedEvent!.rsvpCount} attending',
                                          style: const TextStyle(
                                            fontSize: 12.5,
                                            color: Color(0xFF1E40AF),
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const Icon(
                                    Icons.chevron_right_rounded,
                                    color: Color(0xFF1E65B8),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],

                      const SizedBox(height: 16),
                      const Divider(height: 1, color: Color(0xFFEFE9DF)),
                      const SizedBox(height: 12),

                      // Applause & Comment Metrics Bar
                      SizedBox(
                        width: double.infinity,
                        child: Wrap(
                          spacing: 10,
                          runSpacing: 8,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          alignment: WrapAlignment.spaceBetween,
                          children: [
                            Text(
                              '${post.applaudsCount} Applause · ${state.displayCommentsCount} Comments',
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                fontSize: 13,
                                color: AppColors.textSecondary,
                              ),
                            ),
                            InkWell(
                              onTap: () async {
                                final res = await ref
                                    .read(postDetailProvider(widget.postId).notifier)
                                    .toggleApplaud();
                                if (!res.ok && res.error != null && mounted) {
                                  _showToast(res.error!, isError: true);
                                }
                              },
                              borderRadius: BorderRadius.circular(999),
                              child: Container(
                                constraints: const BoxConstraints(
                                  minHeight: 44,
                                ),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 14,
                                  vertical: 8,
                                ),
                                decoration: BoxDecoration(
                                  color: post.hasApplauded
                                      ? const Color(0xFFFFF5CC)
                                      : AppColors.backgroundPrimary,
                                  borderRadius: BorderRadius.circular(999),
                                  border: Border.all(
                                    color: post.hasApplauded
                                        ? AppColors.primary
                                        : AppColors.border,
                                    width: 1.4,
                                  ),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    if (reduceMotion)
                                      Icon(
                                        post.hasApplauded
                                            ? Icons.favorite_rounded
                                            : Icons.favorite_border_rounded,
                                        size: 16,
                                        color: post.hasApplauded
                                            ? AppColors.error
                                            : AppColors.textPrimary,
                                      )
                                    else
                                      SpringScaleBounce(
                                        trigger: post.hasApplauded,
                                        duration: const Duration(
                                          milliseconds: 360,
                                        ),
                                        child: Icon(
                                          post.hasApplauded
                                              ? Icons.favorite_rounded
                                              : Icons.favorite_border_rounded,
                                          size: 16,
                                          color: post.hasApplauded
                                              ? AppColors.error
                                              : AppColors.textPrimary,
                                        ),
                                      ),
                                    const SizedBox(width: 6),
                                    Text(
                                      post.hasApplauded ? 'Applauded' : 'Applaud',
                                      style: TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 12.5,
                                        color: post.hasApplauded
                                            ? const Color(0xFF8A6700)
                                            : AppColors.textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 20),
                Text(
                  'REPLIES (${state.displayCommentsCount})',
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 11.5,
                    letterSpacing: 0.8,
                    color: AppColors.textMuted,
                  ),
                ),
                const SizedBox(height: 12),

                if (isInitialLoadingComments && comments.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 16),
                    child: Center(
                      child: CircularProgressIndicator(
                        color: AppColors.primary,
                      ),
                    ),
                  )
                else if (comments.isEmpty)
                  Container(
                    padding: const EdgeInsets.symmetric(
                      vertical: 28,
                      horizontal: 16,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: const Column(
                      children: [
                        Text('💬', style: TextStyle(fontSize: 30)),
                        SizedBox(height: 8),
                        Text(
                          'No replies yet',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        SizedBox(height: 4),
                        Text(
                          'Start the conversation in this community thread below.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            fontSize: 12.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  )
                else ...[
                  for (final comment in topLevel) ...[
                    _buildCommentItem(comment, post.author.id, isReply: false),
                    for (final reply
                        in (repliesByParent[comment.id] ?? const []))
                      _buildCommentItem(reply, post.author.id, isReply: true),
                  ],
                  if (state.isLoadingMoreComments)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 12),
                      child: Center(
                        child: CircularProgressIndicator(
                          color: AppColors.primary,
                        ),
                      ),
                    )
                  else if (state.commentsError != null)
                    Container(
                      margin: const EdgeInsets.only(top: 6),
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFEF2F2),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: const Color(0xFFFCA5A5)),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              state.commentsError!,
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.error,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: () => ref
                                .read(postDetailProvider(widget.postId).notifier)
                                .loadMoreComments(),
                            child: const Text('Retry'),
                          ),
                        ],
                      ),
                    )
                  else if (state.hasMoreComments)
                    Center(
                      child: OutlinedButton(
                        onPressed: () => ref
                            .read(postDetailProvider(widget.postId).notifier)
                            .loadMoreComments(),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 48),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        child: const Text('Load More Replies'),
                      ),
                    ),
                ],
              ],
            ),
          ),
        ),

        // Reply-to target indicator
        if (_replyingTo != null)
          Container(
            width: double.infinity,
            color: const Color(0xFFFFF9E6),
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    'Replying to ${_replyingTo!.author.name}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF7A5900),
                    ),
                  ),
                ),
                IconButton(
                  tooltip: 'Cancel reply',
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(
                    minWidth: 36,
                    minHeight: 36,
                  ),
                  onPressed: () => setState(() => _replyingTo = null),
                  icon: const Icon(Icons.close_rounded, size: 18),
                ),
              ],
            ),
          ),

        // Keyboard-safe Bottom Composer
        Container(
          decoration: const BoxDecoration(
            color: AppColors.surface,
            border: Border(
              top: BorderSide(color: AppColors.border, width: 1.2),
            ),
          ),
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 8, 14, 10),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      decoration: BoxDecoration(
                        color: AppColors.backgroundPrimary,
                        borderRadius: BorderRadius.circular(24),
                        border: Border.all(color: AppColors.border, width: 1.2),
                      ),
                      child: TextField(
                        controller: _commentController,
                        focusNode: _composerFocusNode,
                        minLines: 1,
                        maxLines: 4,
                        maxLength: 2000,
                        textInputAction: TextInputAction.send,
                        onSubmitted: (_) => _submitComment(),
                        buildCounter:
                            (
                              _, {
                              required currentLength,
                              required isFocused,
                              maxLength,
                            }) => null,
                        decoration: InputDecoration(
                          hintText: _replyingTo != null
                              ? 'Write a reply to ${_replyingTo!.author.name}...'
                              : 'Add to the discussion...',
                          hintStyle: const TextStyle(
                            fontSize: 13.5,
                            color: AppColors.textMuted,
                          ),
                          border: InputBorder.none,
                          isDense: true,
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 12,
                          ),
                        ),
                        style: const TextStyle(fontSize: 14),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Semantics(
                    button: true,
                    label: 'Send reply',
                    child: Material(
                      color: AppColors.primary,
                      shape: const CircleBorder(),
                      child: InkWell(
                        onTap: _isPostingComment ? null : _submitComment,
                        customBorder: const CircleBorder(),
                        child: Container(
                          width: 48,
                          height: 48,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: AppColors.textPrimary,
                              width: 1.4,
                            ),
                          ),
                          child: _isPostingComment
                              ? const Padding(
                                  padding: EdgeInsets.all(13),
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: AppColors.textPrimary,
                                  ),
                                )
                              : const Icon(
                                  Icons.arrow_upward_rounded,
                                  size: 22,
                                  color: AppColors.textPrimary,
                                ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildCommentItem(
    CommunityCommentItem comment,
    String postAuthorId, {
    required bool isReply,
  }) {
    final isPostAuthor = comment.author.id == postAuthorId;
    final currentUserId = ref.watch(currentCommunityUserIdProvider);
    final isCommentAuthor =
        currentUserId != null && currentUserId == comment.authorId;

    return Container(
      key: ValueKey(comment.id),
      margin: EdgeInsets.only(bottom: 10, left: isReply ? 28 : 0),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GestureDetector(
            onTap: () => _openProfile(comment.author),
            child: CommunityAvatar(
              author: comment.author,
              size: isReply ? 30 : 34,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Container(
              padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
              decoration: BoxDecoration(
                color: isPostAuthor
                    ? const Color(0xFFFFFDF5)
                    : AppColors.surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: isPostAuthor
                      ? AppColors.primary
                      : AppColors.border,
                  width: 1.2,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            GestureDetector(
                              onTap: () => _openProfile(comment.author),
                              child: Text(
                                comment.author.name,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 13,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                            if (comment.authorBadge != null)
                              CommunityAuthorRoleBadge(
                                badge: comment.authorBadge!,
                              ),
                            if (isPostAuthor)
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 6,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: AppColors.primary,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: const Text(
                                  'Author',
                                  style: TextStyle(
                                    fontSize: 9.5,
                                    fontWeight: FontWeight.w900,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 8),
                      Text(
                        '${formatCommunityRelativeTime(comment.createdAt)}${comment.editedAt != null ? ' · Edited' : ''}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    comment.isDeleted ? '[Comment deleted]' : comment.content,
                    style: TextStyle(
                      fontSize: 13.5,
                      height: 1.45,
                      fontStyle: comment.isDeleted
                          ? FontStyle.italic
                          : FontStyle.normal,
                      color: comment.isDeleted
                          ? AppColors.textMuted
                          : AppColors.textPrimary,
                    ),
                  ),
                  if (!comment.isDeleted) ...[
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 12,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        InkWell(
                          onTap: () async {
                            final res = await ref
                                .read(postDetailProvider(widget.postId).notifier)
                                .toggleCommentApplaud(comment.id);
                            if (!res.ok && res.error != null && mounted) {
                              _showToast(res.error!, isError: true);
                            }
                          },
                          borderRadius: BorderRadius.circular(8),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              vertical: 6,
                              horizontal: 4,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  comment.hasApplauded
                                      ? Icons.favorite_rounded
                                      : Icons.favorite_border_rounded,
                                  size: 15,
                                  color: comment.hasApplauded
                                      ? AppColors.error
                                      : AppColors.textMuted,
                                ),
                                const SizedBox(width: 4),
                                Text(
                                  '${comment.applaudsCount}',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w700,
                                    color: comment.hasApplauded
                                        ? AppColors.error
                                        : AppColors.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        if (!isReply)
                          InkWell(
                            onTap: () {
                              setState(() => _replyingTo = comment);
                              _composerFocusNode.requestFocus();
                            },
                            borderRadius: BorderRadius.circular(8),
                            child: const Padding(
                              padding: EdgeInsets.symmetric(
                                vertical: 6,
                                horizontal: 4,
                              ),
                              child: Text(
                                'Reply',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                          ),
                        if (isCommentAuthor) ...[
                          InkWell(
                            onTap: () => _openEditCommentDialog(comment),
                            borderRadius: BorderRadius.circular(8),
                            child: const Padding(
                              padding: EdgeInsets.symmetric(
                                vertical: 6,
                                horizontal: 4,
                              ),
                              child: Text(
                                'Edit',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                          ),
                          InkWell(
                            onTap: () async {
                              final res = await ref
                                  .read(
                                    postDetailProvider(widget.postId).notifier,
                                  )
                                  .deleteComment(comment.id);
                              if (!res.ok && res.error != null && mounted) {
                                _showToast(res.error!, isError: true);
                              }
                            },
                            borderRadius: BorderRadius.circular(8),
                            child: const Padding(
                              padding: EdgeInsets.symmetric(
                                vertical: 6,
                                horizontal: 4,
                              ),
                              child: Text(
                                'Delete',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.error,
                                ),
                              ),
                            ),
                          ),
                        ] else
                          InkWell(
                            onTap: () => Dlg95SafetyReportDialog.show(
                              context,
                              targetType: 'COMMUNITY_COMMENT',
                              targetId: comment.id,
                              targetLabel: 'Comment',
                            ),
                            borderRadius: BorderRadius.circular(8),
                            child: const Padding(
                              padding: EdgeInsets.symmetric(
                                vertical: 6,
                                horizontal: 4,
                              ),
                              child: Text(
                                'Report',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.textMuted,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
