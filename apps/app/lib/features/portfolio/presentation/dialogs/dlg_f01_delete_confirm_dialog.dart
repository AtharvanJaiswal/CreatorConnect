import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

class DlgF01DeleteConfirmDialog extends StatefulWidget {
  final String projectTitle;
  final Future<void> Function() onConfirmDelete;

  const DlgF01DeleteConfirmDialog({
    super.key,
    required this.projectTitle,
    required this.onConfirmDelete,
  });

  static Future<bool?> show(
    BuildContext context, {
    required String projectTitle,
    required Future<void> Function() onConfirmDelete,
  }) {
    return showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => DlgF01DeleteConfirmDialog(
        projectTitle: projectTitle,
        onConfirmDelete: onConfirmDelete,
      ),
    );
  }

  @override
  State<DlgF01DeleteConfirmDialog> createState() =>
      _DlgF01DeleteConfirmDialogState();
}

class _DlgF01DeleteConfirmDialogState extends State<DlgF01DeleteConfirmDialog> {
  bool _isDeleting = false;
  String? _error;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: AppColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(22, 24, 22, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Destructive Trash Icon
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: AppColors.error.withOpacity(0.12),
                shape: BoxShape.circle,
                border: Border.all(
                  color: AppColors.error.withOpacity(0.25),
                  width: 1.5,
                ),
              ),
              child: const Center(
                child: Icon(
                  Icons.delete_outline_rounded,
                  color: AppColors.error,
                  size: 26,
                ),
              ),
            ),
            const SizedBox(height: 14),

            // Title
            Text(
              'Delete this project?',
              textAlign: TextAlign.center,
              style: AppTypography.headingMedium().copyWith(
                fontSize: 17,
                fontWeight: FontWeight.w800,
              ),
            ),
            const SizedBox(height: 8),

            // Item Name & Warning Text
            Text(
              '"${widget.projectTitle}"\n\nThe link, attached media, and metadata will be permanently removed from your portfolio. This cannot be undone.',
              textAlign: TextAlign.center,
              style: const TextStyle(
                fontSize: 12,
                color: AppColors.textSecondary,
                height: 1.45,
              ),
            ),
            if (_error != null) ...[
              const SizedBox(height: 10),
              Text(
                _error!,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 11.5,
                  color: AppColors.error,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
            const SizedBox(height: 20),

            // Delete Action Button
            SizedBox(
              width: double.infinity,
              height: 42,
              child: ElevatedButton(
                key: const Key('dlg-delete-confirm-btn'),
                onPressed: _isDeleting
                    ? null
                    : () async {
                        final navigator = Navigator.of(context);
                        setState(() {
                          _isDeleting = true;
                          _error = null;
                        });
                        try {
                          await widget.onConfirmDelete();
                          if (mounted) navigator.pop(true);
                        } catch (e) {
                          if (mounted) {
                            setState(() {
                              _isDeleting = false;
                              _error =
                                  'Failed to delete: ${e.toString().split('\n').first}';
                            });
                          }
                        }
                      },
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.error,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                child: _isDeleting
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Text(
                        'Delete Project',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          fontSize: 13,
                        ),
                      ),
              ),
            ),
            const SizedBox(height: 8),

            // Cancel Button
            SizedBox(
              width: double.infinity,
              height: 38,
              child: TextButton(
                key: const Key('dlg-delete-cancel-btn'),
                onPressed: _isDeleting
                    ? null
                    : () => Navigator.of(context).pop(false),
                child: const Text(
                  'Cancel',
                  style: TextStyle(
                    color: AppColors.textSecondary,
                    fontWeight: FontWeight.w700,
                    fontSize: 12.5,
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
