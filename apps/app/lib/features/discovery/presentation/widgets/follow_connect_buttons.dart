import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

enum FollowButtonState {
  follow,
  following,
  pending,
  loading,
  unavailable,
}

/// Instagram-style one-way Follow button.
/// When [isSupported] is false (current backend lacks `/api/v1/users/:id/follow`),
/// renders an honest `unavailable` state without faking local persistence or counts.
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
    this.isSupported = false,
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
