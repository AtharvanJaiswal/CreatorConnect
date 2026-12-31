import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../domain/entities/discovery_entities.dart';

enum FollowButtonState {
  follow,
  following,
  pending,
  loading,
  unavailable,
}

/// Instagram-style one-way Follow button backed by `/api/v1/users/:id/follow`.
/// When [isSupported] is false, renders a clean `unavailable` state.
class FollowButton extends StatefulWidget {
  final FollowButtonState state;
  final bool isSupported;
  final bool isOwnProfile;
  final String? targetName;
  final Future<void> Function()? onFollow;
  final Future<void> Function()? onUnfollow;
  final bool compact;

  const FollowButton({
    super.key,
    required this.state,
    this.isSupported = true,
    this.isOwnProfile = false,
    this.targetName,
    this.onFollow,
    this.onUnfollow,
    this.compact = false,
  });

  @override
  State<FollowButton> createState() => _FollowButtonState();
}

class _FollowButtonState extends State<FollowButton> {
  bool _inFlight = false;

  Future<void> _handlePressed() async {
    if (_inFlight || widget.isOwnProfile) return;

    if (!widget.isSupported || widget.state == FollowButtonState.unavailable) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Following creators requires backend user-follow support (coming soon).',
          ),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    if (widget.state == FollowButtonState.following ||
        widget.state == FollowButtonState.pending) {
      final confirm = await showModalBottomSheet<bool>(
        context: context,
        backgroundColor: AppColors.surface,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
        ),
        builder: (ctx) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 40,
                  height: 4,
                  decoration: BoxDecoration(
                    color: AppColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  widget.state == FollowButtonState.pending
                      ? 'Cancel follow request?'
                      : 'Unfollow ${widget.targetName ?? 'this user'}?',
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w900,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: ElevatedButton(
                    onPressed: () => Navigator.pop(ctx, true),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.error,
                      foregroundColor: Colors.white,
                      elevation: 0,
                      shape: const StadiumBorder(),
                    ),
                    child: Text(
                      widget.state == FollowButtonState.pending
                          ? 'Cancel Request'
                          : 'Unfollow',
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: const Text('Keep'),
                ),
              ],
            ),
          ),
        ),
      );
      if (confirm != true || !mounted) return;
      setState(() => _inFlight = true);
      try {
        await widget.onUnfollow?.call();
      } finally {
        if (mounted) setState(() => _inFlight = false);
      }
      return;
    }

    setState(() => _inFlight = true);
    try {
      await widget.onFollow?.call();
    } finally {
      if (mounted) setState(() => _inFlight = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (widget.isOwnProfile) return const SizedBox.shrink();

    final effectiveState =
        _inFlight
            ? FollowButtonState.loading
            : (!widget.isSupported ? FollowButtonState.unavailable : widget.state);

    final label = switch (effectiveState) {
      FollowButtonState.follow => 'Follow',
      FollowButtonState.following => 'Following',
      FollowButtonState.pending => 'Requested',
      FollowButtonState.loading => 'Updating',
      FollowButtonState.unavailable => 'Follow unavailable',
    };

    final isFilled = effectiveState == FollowButtonState.follow;
    final isUnavailable = effectiveState == FollowButtonState.unavailable;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);

    return AnimatedContainer(
      duration: reduceMotion ? Duration.zero : const Duration(milliseconds: 180),
      curve: Curves.easeOutCubic,
      constraints: BoxConstraints(
        minHeight: widget.compact ? 40 : 48,
      ),
      child: OutlinedButton(
        onPressed: effectiveState == FollowButtonState.loading
            ? null
            : _handlePressed,
        style: OutlinedButton.styleFrom(
          backgroundColor: isFilled
              ? AppColors.textPrimary
              : (isUnavailable
                    ? AppColors.backgroundSecondary
                    : AppColors.surface),
          foregroundColor: isFilled
              ? Colors.white
              : (isUnavailable
                    ? AppColors.textMuted
                    : AppColors.textPrimary),
          side: BorderSide(
            color: isFilled
                ? AppColors.textPrimary
                : (isUnavailable ? AppColors.border : AppColors.textPrimary),
            width: 1.4,
          ),
          minimumSize: Size(0, widget.compact ? 40 : 48),
          padding: EdgeInsets.symmetric(horizontal: widget.compact ? 12 : 16),
          shape: const StadiumBorder(),
        ),
        child: effectiveState == FollowButtonState.loading
            ? const SizedBox(
                width: 16,
                height: 16,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: widget.compact ? 12 : 13,
                  fontWeight: FontWeight.w800,
                ),
              ),
      ),
    );
  }
}

/// Shared paginated bottom sheet listing followers or following users.
class FollowUsersSheet extends StatefulWidget {
  final String title;
  final Future<FollowListPage> Function(String? cursor) loadPage;
  final void Function(FollowUserSummary user) onSelectUser;

  const FollowUsersSheet({
    super.key,
    required this.title,
    required this.loadPage,
    required this.onSelectUser,
  });

  static Future<void> show(
    BuildContext context, {
    required String title,
    required Future<FollowListPage> Function(String? cursor) loadPage,
    required void Function(FollowUserSummary user) onSelectUser,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (_) => FollowUsersSheet(
        title: title,
        loadPage: loadPage,
        onSelectUser: onSelectUser,
      ),
    );
  }

  @override
  State<FollowUsersSheet> createState() => _FollowUsersSheetState();
}

class _FollowUsersSheetState extends State<FollowUsersSheet> {
  final List<FollowUserSummary> _items = <FollowUserSummary>[];
  String? _nextCursor;
  bool _hasMore = false;
  bool _isLoading = true;
  bool _isLoadingMore = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadInitial();
  }

  Future<void> _loadInitial() async {
    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final page = await widget.loadPage(null);
      if (!mounted) return;
      setState(() {
        _items
          ..clear()
          ..addAll(page.items);
        _nextCursor = page.nextCursor;
        _hasMore = page.hasMore;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoading = false;
        _error = e.toString().trim().isNotEmpty
            ? e.toString().trim()
            : 'Could not load list right now.';
      });
    }
  }

  Future<void> _loadMore() async {
    if (_isLoadingMore || !_hasMore || _nextCursor == null) return;
    setState(() => _isLoadingMore = true);
    try {
      final page = await widget.loadPage(_nextCursor);
      if (!mounted) return;
      final existingIds = _items.map((u) => u.userId).toSet();
      setState(() {
        _items.addAll(
          page.items.where((u) => !existingIds.contains(u.userId)),
        );
        _nextCursor = page.nextCursor;
        _hasMore = page.hasMore;
        _isLoadingMore = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _isLoadingMore = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.65,
        child: Column(
          children: [
            const SizedBox(height: 10),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppColors.border,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 16, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      widget.title,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w900,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close_rounded),
                    tooltip: 'Close',
                  ),
                ],
              ),
            ),
            const Divider(height: 1, color: AppColors.divider),
            Expanded(
              child: _isLoading
                  ? const Center(
                      child: CircularProgressIndicator(
                        color: AppColors.textPrimary,
                      ),
                    )
                  : _error != null
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              _error!,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 13,
                              ),
                            ),
                            const SizedBox(height: 12),
                            OutlinedButton(
                              onPressed: _loadInitial,
                              child: const Text('Retry'),
                            ),
                          ],
                        ),
                      ),
                    )
                  : _items.isEmpty
                  ? const Center(
                      child: Text(
                        'No users to show yet.',
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 10, 16, 16),
                      itemCount: _items.length + (_hasMore ? 1 : 0),
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        if (index >= _items.length) {
                          return Center(
                            child: TextButton(
                              onPressed: _isLoadingMore ? null : _loadMore,
                              child: _isLoadingMore
                                  ? const SizedBox(
                                      width: 18,
                                      height: 18,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    )
                                  : const Text('Load more'),
                            ),
                          );
                        }
                        final user = _items[index];
                        return ListTile(
                          contentPadding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 2,
                          ),
                          leading: UserAvatar(
                            imageUrl: user.avatarUrl,
                            name: user.name,
                            radius: 22,
                          ),
                          title: Row(
                            children: [
                              Flexible(
                                child: Text(
                                  user.name,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 14,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ),
                              if (user.isVerified) ...[
                                const SizedBox(width: 4),
                                const Icon(
                                  Icons.verified_rounded,
                                  size: 14,
                                  color: AppColors.textPrimary,
                                ),
                              ],
                            ],
                          ),
                          subtitle: Text(
                            user.handle.isNotEmpty
                                ? '${user.handle} · ${user.role}'
                                : user.role,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          trailing: const Icon(
                            Icons.chevron_right_rounded,
                            color: AppColors.textMuted,
                          ),
                          onTap: () {
                            Navigator.pop(context);
                            widget.onSelectUser(user);
                          },
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
