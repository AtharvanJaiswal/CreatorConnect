import 'package:flutter/material.dart';
import '../../../../core/errors/app_error_handler.dart';

/// Reusable status banner for profile screens displaying server fetch errors,
/// save failures, and unsaved local draft warnings with explicit retry actions.
class ProfileSyncStatusBanner extends StatelessWidget {
  final bool fetchFailed;
  final bool hasUnsyncedDraft;
  final String? errorMessage;
  final VoidCallback? onRetryLoad;
  final VoidCallback? onRetrySave;
  final VoidCallback? onDismiss;

  const ProfileSyncStatusBanner({
    super.key,
    this.fetchFailed = false,
    this.hasUnsyncedDraft = false,
    this.errorMessage,
    this.onRetryLoad,
    this.onRetrySave,
    this.onDismiss,
  });

  @override
  Widget build(BuildContext context) {
    if (!fetchFailed && !hasUnsyncedDraft && errorMessage == null) {
      return const SizedBox.shrink();
    }

    final isError = fetchFailed || errorMessage != null;
    final bgColor = isError ? const Color(0xFFFFEBEE) : const Color(0xFFFFF8E1);
    final borderColor = isError
        ? const Color(0xFFEF9A9A)
        : const Color(0xFFFFE082);
    final fgColor = isError ? const Color(0xFFC62828) : const Color(0xFF8D6E00);
    final icon = isError ? Icons.cloud_off_rounded : Icons.edit_note_rounded;

    final String message;
    if (errorMessage != null && errorMessage!.trim().isNotEmpty) {
      message = AppErrorHandler.isSafeUserText(errorMessage!)
          ? errorMessage!.trim()
          : (onRetrySave != null
                ? "Your changes haven't been saved yet. Retry."
                : "Your profile couldn't be loaded. Retry or continue later.");
    } else if (fetchFailed) {
      message = "Your profile couldn't be loaded. Retry or continue later.";
    } else {
      message = 'Unsaved local changes — tap Save to persist to your account.';
    }

    final actionLabel = errorMessage != null && onRetrySave != null
        ? 'Retry Save'
        : (fetchFailed && onRetryLoad != null ? 'Retry' : null);
    final onAction = errorMessage != null && onRetrySave != null
        ? onRetrySave
        : (fetchFailed ? onRetryLoad : null);

    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: borderColor),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Icon(icon, size: 20, color: fgColor),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: fgColor,
                height: 1.35,
              ),
            ),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(width: 8),
            TextButton(
              onPressed: onAction,
              style: TextButton.styleFrom(
                foregroundColor: fgColor,
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 6,
                ),
                minimumSize: Size.zero,
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: Text(
                actionLabel,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 12,
                ),
              ),
            ),
          ],
          if (onDismiss != null) ...[
            const SizedBox(width: 4),
            IconButton(
              onPressed: onDismiss,
              icon: Icon(Icons.close_rounded, size: 16, color: fgColor),
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(minWidth: 24, minHeight: 24),
              visualDensity: VisualDensity.compact,
            ),
          ],
        ],
      ),
    );
  }
}
