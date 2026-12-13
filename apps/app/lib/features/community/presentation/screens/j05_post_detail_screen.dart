import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_69_delete_post_dialog.dart';
import '../dialogs/dlg_70_content_hidden_dialog.dart';
import '../dialogs/dlg_95_safety_report_dialog.dart';
import '../dialogs/dlg_a7_moderator_action_dialog.dart';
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
  ConsumerState<J05PostDetailScreen> createState() => _J05PostDetailScreenState();
}

class _J05PostDetailScreenState extends ConsumerState<J05PostDetailScreen> {
  final TextEditingController _commentController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  bool _isPostingComment = false;

  @override
  void dispose() {
    _commentController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _submitComment() async {
    final text = _commentController.text.trim();
    if (text.isEmpty || _isPostingComment) return;

    setState(() => _isPostingComment = true);
    final success = await ref.read(postDetailProvider(widget.postId).notifier).addComment(text);
    if (mounted) {
      setState(() => _isPostingComment = false);
      if (success) {
        _commentController.clear();
        FocusScope.of(context).unfocus();
        // Scroll to bottom of comments
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (_scrollController.hasClients) {
            _scrollController.animateTo(
              _scrollController.position.maxScrollExtent,
              duration: const Duration(milliseconds: 300),
              curve: Curves.easeOut,
            );
          }
        });
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Failed to post reply. Please try again.'),
            backgroundColor: AppColors.error,
          ),
        );
      }
    }
  }

  void _showOverflowMenu(CommunityPostItem post) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        decoration: const BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(color: AppColors.border, borderRadius: BorderRadius.circular(999)),
            ),
            const SizedBox(height: 16),
            ListTile(
              leading: const Icon(Icons.flag_outlined, color: AppColors.error),
              title: const Text('Report Post to Trust & Safety', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
              subtitle: const Text('Community Standards §23', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
              onTap: () {
                Navigator.pop(ctx);
                Dlg95SafetyReportDialog.show(context, postId: post.id);
              },
            ),
            ListTile(
              leading: const Icon(Icons.info_outline_rounded, color: AppColors.warning),
              title: const Text('Post Status & Hidden Notice (DLG-70)', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
              subtitle: const Text('Review policy compliance and appeal status', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
              onTap: () {
                Navigator.pop(ctx);
                Dlg70ContentHiddenDialog.show(
                  context,
                  postTitle: post.title,
                  onAppeal: () => Dlg95SafetyReportDialog.show(context, postId: post.id),
                );
              },
            ),
            ListTile(
              leading: const Icon(Icons.admin_panel_settings_outlined, color: AppColors.textPrimary),
              title: const Text('Moderator Action (Admin)', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
              subtitle: const Text('Hide, unhide, or delete post with audit reason', style: TextStyle(fontSize: 11, color: AppColors.textMuted)),
              onTap: () {
                Navigator.pop(ctx);
                DlgA7ModeratorActionDialog.show(context, postId: post.id);
              },
            ),
            ListTile(
              leading: const Icon(Icons.delete_outline_rounded, color: AppColors.error),
              title: const Text('Delete Post', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: AppColors.error)),
              onTap: () async {
                Navigator.pop(ctx);
                final confirmed = await Dlg69DeletePostDialog.show(context);
                if (confirmed == true && mounted) {
                  try {
                    final ds = ref.read(communityRemoteDataSourceProvider);
                    await ds.deletePost(post.id);
                    ref.read(communityFeedProvider.notifier).removePost(post.id);
                    if (mounted) {
                      Navigator.pop(context);
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Post deleted successfully'), backgroundColor: AppColors.textPrimary),
                      );
                    }
                  } catch (_) {
                    if (mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Failed to delete post'), backgroundColor: AppColors.error),
                      );
                    }
                  }
                }
              },
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final detailAsync = ref.watch(postDetailProvider(widget.postId));

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        title: Text(
          widget.initialPost?.type.displayName ?? 'Discussion',
          style: AppTypography.headingLarge().copyWith(fontSize: 16),
        ),
        actions: [
          detailAsync.when(
            data: (state) => IconButton(
              icon: const Icon(Icons.more_vert_rounded, color: AppColors.textPrimary),
              onPressed: () => _showOverflowMenu(state.post),
            ),
            loading: () => widget.initialPost != null
                ? IconButton(
                    icon: const Icon(Icons.more_vert_rounded, color: AppColors.textPrimary),
                    onPressed: () => _showOverflowMenu(widget.initialPost!),
                  )
                : const SizedBox.shrink(),
            error: (_, __) => const SizedBox.shrink(),
          ),
        ],
      ),
      body: SafeArea(
        child: detailAsync.when(
          data: (state) => _buildContent(context, state.post, state.comments),
          loading: () => widget.initialPost != null
              ? _buildContent(context, widget.initialPost!, const [])
              : const Center(child: CircularProgressIndicator(color: AppColors.textPrimary)),
          error: (err, _) => widget.initialPost != null
              ? _buildContent(context, widget.initialPost!, const [])
              : Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text('⚠️', style: TextStyle(fontSize: 32)),
                      const SizedBox(height: 8),
                      const Text('Could not load discussion', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                      const SizedBox(height: 10),
                      OutlinedButton(
                        onPressed: () => ref.read(postDetailProvider(widget.postId).notifier).loadPostAndComments(),
                        child: const Text('Try Again'),
                      ),
                    ],
                  ),
                ),
        ),
      ),
    );
  }

  Widget _buildContent(BuildContext context, CommunityPostItem post, List<CommunityCommentItem> comments) {
    return Column(
      children: [
        Expanded(
          child: ListView(
            controller: _scrollController,
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
            children: [
              // Author Card
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  CircleAvatar(
                    radius: 20,
                    backgroundColor: AppColors.secondary,
                    backgroundImage: (post.author.avatarUrl != null && post.author.avatarUrl!.isNotEmpty)
                        ? NetworkImage(post.author.avatarUrl!)
                        : null,
                    child: (post.author.avatarUrl == null || post.author.avatarUrl!.isEmpty)
                        ? Text(
                            post.author.initials,
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: AppColors.textPrimary),
                          )
                        : null,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                post.author.name,
                                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            if (post.author.isVerified) ...[
                              const SizedBox(width: 4),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                decoration: BoxDecoration(
                                  color: AppColors.accentSky.withValues(alpha: 0.12),
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: const Text(
                                  'PRO',
                                  style: TextStyle(fontSize: 8.5, fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${post.author.role ?? 'Creator'} · ${post.city} Hub',
                          style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundSecondary,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Text(
                      post.type.displayName,
                      style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w800, color: AppColors.textPrimary),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),

              if (post.status == 'HIDDEN') ...[
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF9E6),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFFFFE082)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.visibility_off_rounded, color: Color(0xFF7A5900), size: 16),
                      const SizedBox(width: 8),
                      const Expanded(
                        child: Text(
                          'This post is currently hidden by moderator review under SOW §23.',
                          style: TextStyle(fontSize: 10.5, color: Color(0xFF7A5900), fontWeight: FontWeight.w700),
                        ),
                      ),
                      TextButton(
                        onPressed: () => Dlg70ContentHiddenDialog.show(
                          context,
                          postTitle: post.title,
                          onAppeal: () => Dlg95SafetyReportDialog.show(context, postId: post.id),
                        ),
                        child: const Text('Details', style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900)),
                      ),
                    ],
                  ),
                ),
              ],

              // Title
              Text(
                post.title,
                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 17, height: 1.3),
              ),
              const SizedBox(height: 10),

              // Body
              Text(
                post.body,
                style: const TextStyle(fontSize: 13, height: 1.5, color: AppColors.textSecondary),
              ),

              // Tags
              if (post.tags.isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: post.tags.map((tag) {
                    return Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(6),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Text('#$tag', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.textMuted)),
                    );
                  }).toList(),
                ),
              ],

              // Linked Assignment Box
              if (post.linkedAssignment != null) ...[
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0FDF4),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: const Color(0xFFBBF7D0)),
                  ),
                  child: Row(
                    children: [
                      const Text('💼', style: TextStyle(fontSize: 22)),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              post.linkedAssignment!.title,
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5),
                            ),
                            Text(
                              'Budget: ₹${post.linkedAssignment!.budgetMin} - ₹${post.linkedAssignment!.budgetMax}',
                              style: const TextStyle(fontSize: 11, color: Color(0xFF166534), fontWeight: FontWeight.w700),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              // Linked Event Box
              if (post.linkedEvent != null) ...[
                const SizedBox(height: 14),
                GestureDetector(
                  onTap: () {
                    Navigator.push(
                      context,
                      MaterialPageRoute(
                        builder: (_) => J07EventDetailScreen(
                          event: CommunityEventItem(
                            id: post.linkedEvent!.id,
                            organizerId: post.author.id,
                            title: post.linkedEvent!.title,
                            description: '',
                            venue: post.linkedEvent!.venue,
                            eventDate: post.linkedEvent!.eventDate ?? DateTime.now(),
                            rsvpCount: post.linkedEvent!.rsvpCount,
                            organizer: post.author,
                            city: post.city,
                            createdAt: DateTime.now(),
                          ),
                        ),
                      ),
                    );
                  },
                  child: Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFEFF6FF),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: const Color(0xFFBFDBFE)),
                    ),
                    child: Row(
                      children: [
                        const Text('🎉', style: TextStyle(fontSize: 22)),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(post.linkedEvent!.title, style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12.5)),
                              Text('📍 ${post.linkedEvent!.venue} · ${post.linkedEvent!.rsvpCount} attending', style: const TextStyle(fontSize: 11, color: Color(0xFF1E40AF))),
                            ],
                          ),
                        ),
                        const Icon(Icons.chevron_right_rounded, color: Color(0xFF1E40AF)),
                      ],
                    ),
                  ),
                ),
              ],

              const SizedBox(height: 16),

              // Engagement Bar
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      '${post.applaudsCount} Applause · ${post.commentsCount} Comments',
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 11.5, color: AppColors.textSecondary),
                    ),
                    InkWell(
                      onTap: () {
                        ref.read(postDetailProvider(widget.postId).notifier).toggleApplaud();
                        // Also update feed provider if loaded
                        ref.read(communityFeedProvider.notifier).toggleApplaud(post.id);
                      },
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(
                          color: post.hasApplauded ? const Color(0xFFFEF3C7) : AppColors.backgroundSecondary,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(
                            color: post.hasApplauded ? const Color(0xFFF59E0B) : AppColors.border,
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(post.hasApplauded ? '👏' : '👏', style: const TextStyle(fontSize: 13)),
                            const SizedBox(width: 4),
                            Text(
                              post.hasApplauded ? 'Applauded' : 'Applaud',
                              style: TextStyle(
                                fontWeight: FontWeight.w900,
                                fontSize: 11,
                                color: post.hasApplauded ? const Color(0xFFB45309) : AppColors.textPrimary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              const SizedBox(height: 20),
              const Divider(),
              const SizedBox(height: 8),

              // Comments Section Header
              Text(
                'Replies (${comments.length})',
                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
              ),
              const SizedBox(height: 12),

              if (comments.isEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(vertical: 24),
                  alignment: Alignment.center,
                  child: const Column(
                    children: [
                      Text('💬', style: TextStyle(fontSize: 26)),
                      SizedBox(height: 6),
                      Text('No replies yet', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5)),
                      SizedBox(height: 2),
                      Text(
                        'Start the conversation in this city thread below.',
                        style: TextStyle(fontSize: 11, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                )
              else
                ...comments.map((comment) => _buildCommentItem(comment, post.author.id)),
            ],
          ),
        ),

        // Bottom Reply Input Bar
        Container(
          padding: const EdgeInsets.fromLTRB(14, 8, 14, 10),
          decoration: BoxDecoration(
            color: AppColors.surface,
            border: Border(top: BorderSide(color: AppColors.border, width: 1.2)),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.04),
                blurRadius: 8,
                offset: const Offset(0, -2),
              ),
            ],
          ),
          child: Row(
            children: [
              Expanded(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  decoration: BoxDecoration(
                    color: AppColors.backgroundSecondary,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: TextField(
                    controller: _commentController,
                    minLines: 1,
                    maxLines: 4,
                    decoration: const InputDecoration(
                      hintText: 'Add to the discussion...',
                      hintStyle: TextStyle(fontSize: 12, color: AppColors.textMuted),
                      border: InputBorder.none,
                      isDense: true,
                      contentPadding: EdgeInsets.symmetric(vertical: 10),
                    ),
                    style: const TextStyle(fontSize: 12.5),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              InkWell(
                onTap: _isPostingComment ? null : _submitComment,
                borderRadius: BorderRadius.circular(999),
                child: Container(
                  width: 38,
                  height: 38,
                  decoration: const BoxDecoration(
                    color: AppColors.primary,
                    shape: BoxShape.circle,
                  ),
                  child: _isPostingComment
                      ? const Padding(
                          padding: EdgeInsets.all(10),
                          child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.textPrimary),
                        )
                      : const Icon(Icons.arrow_upward_rounded, size: 20, color: AppColors.textPrimary),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildCommentItem(CommunityCommentItem comment, String postAuthorId) {
    final isPostAuthor = comment.author.id == postAuthorId;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CircleAvatar(
            radius: 14,
            backgroundColor: AppColors.secondary,
            backgroundImage: (comment.author.avatarUrl != null && comment.author.avatarUrl!.isNotEmpty)
                ? NetworkImage(comment.author.avatarUrl!)
                : null,
            child: (comment.author.avatarUrl == null || comment.author.avatarUrl!.isEmpty)
                ? Text(
                    comment.author.initials,
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 9.5, color: AppColors.textPrimary),
                  )
                : null,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Container(
              padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
              decoration: BoxDecoration(
                color: isPostAuthor ? const Color(0xFFFFFDF5) : AppColors.surface,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: isPostAuthor ? AppColors.primary.withValues(alpha: 0.6) : AppColors.border,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          Text(
                            comment.author.name,
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 11.5),
                          ),
                          if (isPostAuthor) ...[
                            const SizedBox(width: 4),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                              decoration: BoxDecoration(
                                color: AppColors.primary,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Text('Author', style: TextStyle(fontSize: 8, fontWeight: FontWeight.w900)),
                            ),
                          ],
                        ],
                      ),
                      Text(
                        _formatTime(comment.createdAt),
                        style: const TextStyle(fontSize: 9.5, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    comment.content,
                    style: const TextStyle(fontSize: 11.5, height: 1.4, color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  String _formatTime(DateTime dt) {
    final diff = DateTime.now().difference(dt);
    if (diff.inMinutes < 60) {
      return '${diff.inMinutes}m';
    } else if (diff.inHours < 24) {
      return '${diff.inHours}h';
    } else {
      return '${diff.inDays}d';
    }
  }
}
