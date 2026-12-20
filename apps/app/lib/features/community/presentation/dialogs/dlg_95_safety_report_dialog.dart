import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../controllers/community_controllers.dart';

/// DLG-95: Safety & Content Report Dialog
/// Wired to real POST /api/v1/reports (supports COMMUNITY_POST, COMMUNITY_COMMENT,
/// COMMUNITY_EVENT, and COMMUNITY targets).
class Dlg95SafetyReportDialog extends ConsumerStatefulWidget {
  final String? postId;
  final String targetType;
  final String? targetId;
  final String? targetLabel;

  const Dlg95SafetyReportDialog({
    super.key,
    this.postId,
    this.targetType = 'COMMUNITY_POST',
    this.targetId,
    this.targetLabel,
  });

  String get resolvedTargetId => targetId ?? postId ?? '';

  static Future<bool?> show(
    BuildContext context, {
    String? postId,
    String targetType = 'COMMUNITY_POST',
    String? targetId,
    String? targetLabel,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => Dlg95SafetyReportDialog(
        postId: postId,
        targetType: targetType,
        targetId: targetId,
        targetLabel: targetLabel,
      ),
    );
  }

  @override
  ConsumerState<Dlg95SafetyReportDialog> createState() =>
      _Dlg95SafetyReportDialogState();
}

class _Dlg95SafetyReportDialogState
    extends ConsumerState<Dlg95SafetyReportDialog> {
  static const List<({String code, String label})> _categories = [
    (code: 'SPAM', label: 'Spam / Solicitation'),
    (code: 'HARASSMENT', label: 'Harassment'),
    (code: 'SCAM', label: 'Scam / Phishing'),
    (code: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate'),
    (code: 'ABUSE', label: 'Abuse'),
    (code: 'OTHER', label: 'Other'),
  ];

  final TextEditingController _detailsController = TextEditingController();
  String _selectedCategory = 'SPAM';
  bool _isSubmitting = false;
  String? _errorMessage;

  @override
  void dispose() {
    _detailsController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final targetId = widget.resolvedTargetId.trim();
    if (targetId.isEmpty) {
      setState(() => _errorMessage = 'Invalid target reference.');
      return;
    }

    final details = _detailsController.text.trim();
    if (details.length < 10) {
      setState(
        () => _errorMessage =
            'Please provide at least 10 characters explaining the issue.',
      );
      return;
    }

    if (_isSubmitting) return;
    setState(() {
      _isSubmitting = true;
      _errorMessage = null;
    });

    try {
      final ds = ref.read(communityRemoteDataSourceProvider);
      await ds.submitReport(
        targetType: widget.targetType,
        targetId: targetId,
        category: _selectedCategory,
        details: details,
      );
      if (mounted) {
        Navigator.pop(context, true);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Report submitted to Trust & Safety.'),
            backgroundColor: AppColors.success,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isSubmitting = false;
          _errorMessage = communityFriendlyError(
            e,
            fallback: 'Could not submit report right now.',
          );
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppColors.disabled,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    const Text('🚨 ', style: TextStyle(fontSize: 17)),
                    Expanded(
                      child: Text(
                        widget.targetLabel != null
                            ? 'Report ${widget.targetLabel}'
                            : 'Report Content',
                        style: const TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 16.5,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                const Text(
                  'Select a reason and describe the violation for Trust & Safety review.',
                  style: TextStyle(
                    fontSize: 12,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 14),
                const Text(
                  'Reason',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                ),
                const SizedBox(height: 8),
                Column(
                  children: _categories.map((cat) {
                    final selected = _selectedCategory == cat.code;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 7),
                      child: InkWell(
                        onTap: _isSubmitting
                            ? null
                            : () =>
                                  setState(() => _selectedCategory = cat.code),
                        borderRadius: BorderRadius.circular(14),
                        child: Container(
                          constraints: const BoxConstraints(minHeight: 44),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: selected
                                ? const Color(0xFFFFF9E4)
                                : AppColors.surface,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: selected
                                  ? AppColors.textPrimary
                                  : AppColors.border,
                              width: 1.5,
                            ),
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 17,
                                height: 17,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  color: selected
                                      ? AppColors.primary
                                      : Colors.transparent,
                                  border: Border.all(
                                    color: selected
                                        ? AppColors.textPrimary
                                        : AppColors.textMuted,
                                    width: 2,
                                  ),
                                ),
                                alignment: Alignment.center,
                                child: selected
                                    ? Container(
                                        width: 6,
                                        height: 6,
                                        decoration: const BoxDecoration(
                                          color: AppColors.textPrimary,
                                          shape: BoxShape.circle,
                                        ),
                                      )
                                    : null,
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  cat.label,
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Details *',
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                ),
                const SizedBox(height: 6),
                TextField(
                  controller: _detailsController,
                  maxLines: 3,
                  maxLength: 500,
                  enabled: !_isSubmitting,
                  style: const TextStyle(fontSize: 12.5),
                  decoration: InputDecoration(
                    hintText: 'Explain what happened (minimum 10 characters)...',
                    hintStyle: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textMuted,
                    ),
                    filled: true,
                    fillColor: AppColors.backgroundPrimary,
                    errorText: _errorMessage,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(color: AppColors.border),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(color: AppColors.border),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _isSubmitting
                            ? null
                            : () => Navigator.pop(context, false),
                        style: OutlinedButton.styleFrom(
                          backgroundColor: AppColors.backgroundSecondary,
                          side: const BorderSide(color: AppColors.border),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                          minimumSize: const Size(0, 48),
                        ),
                        child: const Text(
                          'Cancel',
                          style: TextStyle(
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 2,
                      child: ElevatedButton(
                        onPressed: _isSubmitting ? null : _submit,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.error,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                          minimumSize: const Size(0, 48),
                        ),
                        child: _isSubmitting
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Text(
                                'Submit Report',
                                style: TextStyle(fontWeight: FontWeight.w900),
                              ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
