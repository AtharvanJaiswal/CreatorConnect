import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../chat/data/datasources/chat_remote_datasource.dart';

/// DLG-56: Say Hi / Message Request Action Sheet
class Dlg56SayHiDialog extends ConsumerStatefulWidget {
  final String recipientId;
  final String recipientName;
  final String? avatarUrl;
  final String? role;
  final String? city;

  const Dlg56SayHiDialog({
    super.key,
    required this.recipientId,
    required this.recipientName,
    this.avatarUrl,
    this.role,
    this.city,
  });

  static Future<bool?> show(
    BuildContext context, {
    required String recipientId,
    required String recipientName,
    String? avatarUrl,
    String? role,
    String? city,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Dlg56SayHiDialog(
        recipientId: recipientId,
        recipientName: recipientName,
        avatarUrl: avatarUrl,
        role: role,
        city: city,
      ),
    );
  }

  @override
  ConsumerState<Dlg56SayHiDialog> createState() => _Dlg56SayHiDialogState();
}

class _Dlg56SayHiDialogState extends ConsumerState<Dlg56SayHiDialog> {
  late final TextEditingController _controller;
  bool _isSending = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    final firstName = widget.recipientName.split(' ').first;
    _controller = TextEditingController(
      text: 'Hey $firstName! Saw your work on CreatorConnect — would love to connect and explore a potential collaboration.',
    );
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _handleSend() async {
    final text = _controller.text.trim();
    if (text.isEmpty) {
      setState(() => _errorMessage = 'Please enter an introductory message');
      return;
    }

    setState(() {
      _isSending = true;
      _errorMessage = null;
    });

    try {
      final remoteDs = ChatRemoteDataSource();
      await remoteDs.createMessageRequest(
        recipientId: widget.recipientId,
        initialMessage: text,
      );
      if (mounted) {
        Navigator.pop(context, true);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Message request sent to ${widget.recipientName}!'),
            backgroundColor: AppColors.success,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        String err = 'Failed to send message request. Please try again.';
        if (e is DioException) {
          final resData = e.response?.data;
          if (resData is Map && resData['detail'] is String) {
            err = resData['detail'] as String;
          } else if (resData is Map && resData['message'] is String) {
            err = resData['message'] as String;
          }
        }
        setState(() {
          _isSending = false;
          _errorMessage = err;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;
    final firstName = widget.recipientName.split(' ').first;

    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      padding: EdgeInsets.fromLTRB(20, 12, 20, 20 + bottomInset),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Sheet drag handle
            Center(
              child: Container(
                width: 38,
                height: 4,
                decoration: BoxDecoration(
                  color: AppColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
            ),
            const SizedBox(height: 14),

            // Profile summary header
            Row(
              children: [
                CircleAvatar(
                  radius: 22,
                  backgroundColor: AppColors.primary,
                  backgroundImage: widget.avatarUrl != null && widget.avatarUrl!.isNotEmpty
                      ? NetworkImage(widget.avatarUrl!)
                      : null,
                  child: widget.avatarUrl == null || widget.avatarUrl!.isEmpty
                      ? Text(
                          widget.recipientName.isNotEmpty ? widget.recipientName[0].toUpperCase() : '?',
                          style: const TextStyle(fontWeight: FontWeight.w900, color: AppColors.textPrimary),
                        )
                      : null,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        widget.recipientName,
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900),
                      ),
                      Text(
                        '${widget.role ?? 'Creator'} · ${widget.city ?? 'India'}',
                        style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),

            // Title
            Row(
              children: [
                const Text('👋 ', style: TextStyle(fontSize: 18)),
                Text(
                  'Say Hi to $firstName',
                  style: AppTypography.headingLarge().copyWith(fontSize: 16),
                ),
              ],
            ),
            const SizedBox(height: 4),
            const Text(
              'Introduce yourself. 1-on-1 chat unlocks once they accept your message request.',
              style: TextStyle(fontSize: 11.5, color: AppColors.textSecondary, height: 1.4),
            ),
            const SizedBox(height: 12),

            // Text input
            Container(
              decoration: BoxDecoration(
                color: AppColors.backgroundPrimary,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(
                  color: _errorMessage != null ? AppColors.error : AppColors.border,
                  width: 1.5,
                ),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              child: TextField(
                controller: _controller,
                maxLines: 4,
                maxLength: 500,
                style: const TextStyle(fontSize: 12, height: 1.4),
                decoration: InputDecoration(
                  border: InputBorder.none,
                  hintText: 'Write a friendly introductory message...',
                  hintStyle: const TextStyle(color: AppColors.textMuted, fontSize: 12),
                  counterStyle: const TextStyle(fontSize: 10, color: AppColors.textMuted),
                  errorText: _errorMessage,
                ),
              ),
            ),
            const SizedBox(height: 16),

            // Buttons
            Row(
              children: [
                Expanded(
                  flex: 1,
                  child: OutlinedButton(
                    onPressed: _isSending ? null : () => Navigator.pop(context),
                    style: OutlinedButton.styleFrom(
                      side: const BorderSide(color: AppColors.border, width: 1.5),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: const Text('Cancel', style: TextStyle(color: AppColors.textPrimary, fontWeight: FontWeight.w700)),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 2,
                  child: ElevatedButton(
                    onPressed: _isSending ? null : _handleSend,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      elevation: 0,
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: _isSending
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.textPrimary),
                          )
                        : const Text(
                            'Send Message Request',
                            style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                          ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
