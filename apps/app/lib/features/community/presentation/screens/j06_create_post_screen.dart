import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_67_post_type_picker.dart';
import '../dialogs/dlg_68_discard_draft_dialog.dart';
import '../dialogs/dlg_74_brand_promo_quota_dialog.dart';

/// J06: Create Community Post Composer (SCR-043)
class J06CreatePostScreen extends ConsumerStatefulWidget {
  final String city;
  final CommunityPostType? initialType;

  const J06CreatePostScreen({
    super.key,
    required this.city,
    this.initialType,
  });

  @override
  ConsumerState<J06CreatePostScreen> createState() => _J06CreatePostScreenState();
}

class _J06CreatePostScreenState extends ConsumerState<J06CreatePostScreen> {
  final TextEditingController _titleController = TextEditingController();
  final TextEditingController _bodyController = TextEditingController();
  final TextEditingController _tagInputController = TextEditingController();

  late CommunityPostType _selectedType;
  final List<String> _tags = [];
  bool _isSubmitting = false;

  @override
  void initState() {
    super.initState();
    _selectedType = widget.initialType ?? CommunityPostType.discussion;
  }

  @override
  void dispose() {
    _titleController.dispose();
    _bodyController.dispose();
    _tagInputController.dispose();
    super.dispose();
  }

  bool get _hasChanges =>
      _titleController.text.trim().isNotEmpty ||
      _bodyController.text.trim().isNotEmpty ||
      _tags.isNotEmpty;

  void _onCancel() async {
    if (_hasChanges) {
      final shouldDiscard = await Dlg68DiscardDraftDialog.show(context);
      if (shouldDiscard == true && mounted) {
        Navigator.pop(context);
      }
    } else {
      Navigator.pop(context);
    }
  }

  void _addTag(String raw) {
    final cleaned = raw.replaceAll('#', '').trim();
    if (cleaned.isNotEmpty && !_tags.contains(cleaned) && _tags.length < 5) {
      setState(() {
        _tags.add(cleaned);
      });
      _tagInputController.clear();
    }
  }

  void _removeTag(String tag) {
    setState(() {
      _tags.remove(tag);
    });
  }

  Future<void> _publishPost() async {
    final title = _titleController.text.trim();
    final body = _bodyController.text.trim();

    if (title.isEmpty || body.isEmpty || _isSubmitting) return;

    setState(() => _isSubmitting = true);

    try {
      final ds = ref.read(communityRemoteDataSourceProvider);
      final newPost = await ds.createPost(
        title: title,
        body: body,
        type: _selectedType.toApiString(),
        city: widget.city,
        tags: _tags.isNotEmpty ? _tags : null,
      );

      // Add to feed provider
      ref.read(communityFeedProvider.notifier).addPost(newPost);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Post published to ${widget.city} Hub!'),
            backgroundColor: AppColors.success,
            behavior: SnackBarBehavior.floating,
          ),
        );
        Navigator.pop(context, newPost);
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isSubmitting = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Failed to publish post: ${e.toString()}'),
            backgroundColor: AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isValid = _titleController.text.trim().isNotEmpty && _bodyController.text.trim().isNotEmpty;

    return PopScope(
      canPop: !_hasChanges,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          _onCancel();
        }
      },
      child: Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        appBar: AppBar(
          backgroundColor: AppColors.surface,
          elevation: 0,
          leading: TextButton(
            onPressed: _onCancel,
            child: const Text('Cancel', style: TextStyle(color: AppColors.error, fontWeight: FontWeight.w700, fontSize: 13)),
          ),
          leadingWidth: 72,
          title: Text('New Post', style: AppTypography.headingLarge().copyWith(fontSize: 16)),
          actions: [
            Padding(
              padding: const EdgeInsets.only(right: 14),
              child: ElevatedButton(
                onPressed: (isValid && !_isSubmitting) ? _publishPost : null,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                  disabledBackgroundColor: AppColors.border,
                  disabledForegroundColor: AppColors.textMuted,
                  elevation: 0,
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                ),
                child: _isSubmitting
                    ? const SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(strokeWidth: 2, color: AppColors.textPrimary),
                      )
                    : const Text('Publish', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12)),
              ),
            ),
          ],
        ),
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Target Hub & Type Picker Card
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        const Text('🇮🇳', style: TextStyle(fontSize: 18)),
                        const SizedBox(width: 8),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Posting to ${widget.city} Hub',
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12.5),
                            ),
                            const Text('Local creators in this hub will see this', style: TextStyle(fontSize: 10, color: AppColors.textMuted)),
                          ],
                        ),
                      ],
                    ),
                    InkWell(
                      onTap: () async {
                        final picked = await Dlg67PostTypePicker.show(context, current: _selectedType);
                        if (picked != null && mounted) {
                          setState(() => _selectedType = picked);
                        }
                      },
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        decoration: BoxDecoration(
                          color: AppColors.backgroundSecondary,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              _selectedType.displayName,
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 11),
                            ),
                            const SizedBox(width: 4),
                            const Icon(Icons.keyboard_arrow_down_rounded, size: 16, color: AppColors.textMuted),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              if (_selectedType == CommunityPostType.opportunity) ...[
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  decoration: BoxDecoration(
                    color: const Color(0xFFF0FDF4),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: const Color(0xFF86EFAC)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.campaign_outlined, color: Color(0xFF166534), size: 16),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          'Brand Promo Quota: 1 of 2 weekly calls used for ${widget.city} Hub.',
                          style: const TextStyle(fontSize: 10.5, color: Color(0xFF166534), fontWeight: FontWeight.w700),
                        ),
                      ),
                      InkWell(
                        onTap: () => Dlg74BrandPromoQuotaDialog.show(context, city: widget.city),
                        child: const Padding(
                          padding: EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                          child: Text(
                            'Quota Info',
                            style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w900, color: Color(0xFF166534), decoration: TextDecoration.underline),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              // Amber Notice: Media Gap
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                decoration: BoxDecoration(
                  color: const Color(0xFFFFF9E6),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: const Color(0xFFFFE082)),
                ),
                child: const Row(
                  children: [
                    Text('⚠️ ', style: TextStyle(fontSize: 14)),
                    Expanded(
                      child: Text(
                        'Media Notice: The backend community post schema does not support media attachments yet. Posts are text-only.',
                        style: TextStyle(fontSize: 10.5, color: Color(0xFF7A5900), height: 1.3),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Title Field
              TextField(
                controller: _titleController,
                maxLength: 120,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: 'POST TITLE',
                  labelStyle: const TextStyle(fontWeight: FontWeight.w900, fontSize: 11, color: AppColors.textMuted, letterSpacing: 0.5),
                  hintText: 'e.g. Best natural-light studios near Sector 62?',
                  hintStyle: const TextStyle(fontSize: 14, color: AppColors.textMuted),
                  floatingLabelBehavior: FloatingLabelBehavior.always,
                  filled: true,
                  fillColor: AppColors.surface,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.border)),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.border)),
                  focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.textPrimary, width: 1.5)),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                ),
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
              ),
              const SizedBox(height: 14),

              // Body Field
              TextField(
                controller: _bodyController,
                minLines: 6,
                maxLines: 12,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: 'POST CONTENT',
                  labelStyle: const TextStyle(fontWeight: FontWeight.w900, fontSize: 11, color: AppColors.textMuted, letterSpacing: 0.5),
                  hintText: 'Share context, questions, requirements, or creative advice for your fellow creators...',
                  hintStyle: const TextStyle(fontSize: 13, color: AppColors.textMuted),
                  floatingLabelBehavior: FloatingLabelBehavior.always,
                  filled: true,
                  fillColor: AppColors.surface,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.border)),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.border)),
                  focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.textPrimary, width: 1.5)),
                  contentPadding: const EdgeInsets.all(16),
                ),
                style: const TextStyle(fontSize: 13.5, height: 1.4),
              ),
              const SizedBox(height: 14),

              // Tags Input
              TextField(
                controller: _tagInputController,
                onSubmitted: _addTag,
                decoration: InputDecoration(
                  labelText: 'TAGS (UP TO 5)',
                  labelStyle: const TextStyle(fontWeight: FontWeight.w900, fontSize: 11, color: AppColors.textMuted, letterSpacing: 0.5),
                  hintText: 'Type tag and press enter (e.g. lighting, video, studio)',
                  hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                  floatingLabelBehavior: FloatingLabelBehavior.always,
                  filled: true,
                  fillColor: AppColors.surface,
                  suffixIcon: IconButton(
                    icon: const Icon(Icons.add_circle_outline, color: AppColors.textPrimary),
                    onPressed: () => _addTag(_tagInputController.text),
                  ),
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.border)),
                  enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.border)),
                  focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AppColors.textPrimary, width: 1.5)),
                  contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                ),
                style: const TextStyle(fontSize: 13),
              ),

              if (_tags.isNotEmpty) ...[
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: _tags.map((tag) {
                    return Chip(
                      label: Text('#$tag', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                      backgroundColor: AppColors.surface,
                      deleteIcon: const Icon(Icons.close_rounded, size: 14),
                      onDeleted: () => _removeTag(tag),
                      side: const BorderSide(color: AppColors.border),
                    );
                  }).toList(),
                ),
              ],

              const SizedBox(height: 24),

              // Guidelines Reminder
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.border),
                ),
                child: const Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('🛡️ ', style: TextStyle(fontSize: 14)),
                    Expanded(
                      child: Text(
                        'By publishing, you agree to CreatorConnect Community Standards §23. Zero tolerance for spam, hate speech, or deceptive commercial schemes.',
                        style: TextStyle(fontSize: 10.5, color: AppColors.textSecondary, height: 1.4),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
