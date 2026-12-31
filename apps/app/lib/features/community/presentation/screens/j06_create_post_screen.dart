import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../campaigns/data/datasources/campaign_remote_datasource.dart';
import '../../../campaigns/domain/entities/campaign_entities.dart';
import '../../../profile/presentation/bottom_sheets/photo_source_sheet.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_68_discard_draft_dialog.dart';
import '../dialogs/dlg_75_guidelines_sheet.dart';

/// J06: Create Community Post Composer (SCR-043)
class J06CreatePostScreen extends ConsumerStatefulWidget {
  final String city;
  final ManagedCommunity? community;
  final CommunityPostType? initialType;

  const J06CreatePostScreen({
    super.key,
    required this.city,
    this.community,
    this.initialType,
  });

  @override
  ConsumerState<J06CreatePostScreen> createState() =>
      _J06CreatePostScreenState();
}

class _J06CreatePostScreenState extends ConsumerState<J06CreatePostScreen> {
  final TextEditingController _titleController = TextEditingController();
  final TextEditingController _bodyController = TextEditingController();
  final TextEditingController _tagInputController = TextEditingController();

  late CommunityPostType _selectedType;
  late String _targetCity;
  ManagedCommunity? _targetCommunity;
  final List<String> _tags = [];
  bool _isSubmitting = false;

  Uint8List? _selectedImageBytes;
  String? _selectedImageName;
  double? _imageUploadProgress;
  String? _imageUploadStatus;
  CancelToken? _uploadCancelToken;

  String? _linkedAssignmentId;
  List<CampaignBrief> _availableAssignments = [];
  bool _loadingAssignments = false;

  String? _linkedEventId;
  List<CommunityEventItem> _availableEvents = [];
  bool _loadingEvents = false;

  @override
  void initState() {
    super.initState();
    _selectedType = widget.initialType ?? CommunityPostType.discussion;
    _targetCommunity = widget.community ?? ref.read(activeCommunityProvider);
    _targetCity = _targetCommunity?.city ?? widget.city;

    if (_selectedType == CommunityPostType.opportunity) {
      _loadLinkableAssignments();
    } else if (_selectedType == CommunityPostType.event) {
      _loadLinkableEvents();
    }
  }

  @override
  void dispose() {
    _uploadCancelToken?.cancel('Composer closed');
    _titleController.dispose();
    _bodyController.dispose();
    _tagInputController.dispose();
    super.dispose();
  }

  bool get _hasChanges =>
      _titleController.text.trim().isNotEmpty ||
      _bodyController.text.trim().isNotEmpty ||
      _tags.isNotEmpty ||
      _selectedImageBytes != null ||
      _linkedAssignmentId != null ||
      _linkedEventId != null;

  Future<void> _loadLinkableAssignments() async {
    if (_loadingAssignments || _availableAssignments.isNotEmpty) return;
    setState(() => _loadingAssignments = true);
    try {
      final list = await CampaignRemoteDataSource().getAssignments(
        status: 'PUBLISHED',
      );
      if (mounted) {
        setState(() {
          _availableAssignments = list;
          _loadingAssignments = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadingAssignments = false);
      }
    }
  }

  Future<void> _loadLinkableEvents() async {
    if (_loadingEvents) return;
    setState(() => _loadingEvents = true);
    try {
      final page = await ref.read(communityRemoteDataSourceProvider).listEventsPage(
        communityId: _targetCommunity?.id,
        city: _targetCommunity == null ? _targetCity : null,
        limit: 20,
      );
      if (mounted) {
        setState(() {
          _availableEvents = page.items;
          if (!_availableEvents.any((e) => e.id == _linkedEventId)) {
            _linkedEventId = null;
          }
          _loadingEvents = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadingEvents = false);
      }
    }
  }

  Future<void> _onCancel() async {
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
    if (cleaned.isNotEmpty &&
        cleaned.length <= 30 &&
        !_tags.contains(cleaned) &&
        _tags.length < 10) {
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

  void _selectPostType(CommunityPostType type) {
    setState(() => _selectedType = type);
    if (type == CommunityPostType.opportunity) {
      _loadLinkableAssignments();
    } else if (type == CommunityPostType.event) {
      _loadLinkableEvents();
    }
  }

  void _showHubSelector() {
    final dirCommunities =
        ref.read(communitiesDirectoryProvider).valueOrNull?.items ??
        const <ManagedCommunity>[];
    final followedCities =
        ref.read(followedHubsProvider).valueOrNull ?? const <String>[];

    if (dirCommunities.isEmpty && followedCities.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('No additional hubs available to switch to right now.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }

    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => SafeArea(
        top: false,
        child: Container(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(context).height * 0.65,
          ),
          decoration: const BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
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
              const Text(
                'Select Destination Hub',
                style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17),
              ),
              const SizedBox(height: 10),
              Flexible(
                child: ListView(
                  shrinkWrap: true,
                  children: [
                    for (final comm in dirCommunities)
                      ListTile(
                        leading: const Text('🇮🇳', style: TextStyle(fontSize: 18)),
                        title: Text(
                          comm.name,
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        subtitle: Text(
                          '${comm.city} · ${comm.membersCount} members',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textMuted,
                          ),
                        ),
                        trailing: _targetCommunity?.id == comm.id
                            ? const Icon(
                                Icons.check_circle_rounded,
                                color: AppColors.textPrimary,
                              )
                            : null,
                        onTap: () {
                          setState(() {
                            _targetCommunity = comm;
                            _targetCity = comm.city;
                            if (_selectedType ==
                                    CommunityPostType.announcement &&
                                !comm.canModerate) {
                              _selectedType = CommunityPostType.discussion;
                            }
                          });
                          Navigator.pop(ctx);
                          if (_selectedType == CommunityPostType.event) {
                            _loadLinkableEvents();
                          }
                        },
                      ),
                    for (final city in followedCities)
                      ListTile(
                        leading: const Text('📍', style: TextStyle(fontSize: 18)),
                        title: Text(
                          '$city Hub',
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14,
                          ),
                        ),
                        subtitle: const Text(
                          'City topic feed',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textMuted,
                          ),
                        ),
                        trailing:
                            _targetCommunity == null &&
                                _targetCity.toLowerCase() == city.toLowerCase()
                            ? const Icon(
                                Icons.check_circle_rounded,
                                color: AppColors.textPrimary,
                              )
                            : null,
                        onTap: () {
                          setState(() {
                            _targetCommunity = null;
                            _targetCity = city;
                            if (_selectedType ==
                                CommunityPostType.announcement) {
                              _selectedType = CommunityPostType.discussion;
                            }
                          });
                          Navigator.pop(ctx);
                          if (_selectedType == CommunityPostType.event) {
                            _loadLinkableEvents();
                          }
                        },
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

  Future<void> _pickPostImage() async {
    if (_isSubmitting) return;
    final action = await PhotoSourceSheet.show(
      context,
      hasExistingPhoto: _selectedImageBytes != null,
    );
    if (action == null || !mounted) return;
    if (action == PhotoSourceAction.remove) {
      setState(() {
        _selectedImageBytes = null;
        _selectedImageName = null;
      });
      return;
    }

    final picked = await ImagePicker().pickImage(
      source: action == PhotoSourceAction.camera
          ? ImageSource.camera
          : ImageSource.gallery,
      maxWidth: 2560,
      maxHeight: 2560,
      imageQuality: 92,
    );
    if (picked == null || !mounted) return;

    final bytes = await picked.readAsBytes();
    if (!mounted) return;
    setState(() {
      _selectedImageBytes = bytes;
      _selectedImageName = picked.name;
    });
  }

  Future<void> _publishPost() async {
    final title = _titleController.text.trim();
    final body = _bodyController.text.trim();
    if (title.isEmpty || body.isEmpty || _isSubmitting) return;

    setState(() {
      _isSubmitting = true;
      _imageUploadProgress = null;
      _imageUploadStatus = null;
    });

    try {
      final ds = ref.read(communityRemoteDataSourceProvider);
      String? uploadedMediaAssetId;
      if (_selectedImageBytes != null) {
        final cancelToken = CancelToken();
        _uploadCancelToken = cancelToken;
        final asset = await ds.uploadCommunityImage(
          rawBytes: _selectedImageBytes!,
          originalName: _selectedImageName,
          cancelToken: cancelToken,
          onProgress: (progress, status) {
            if (mounted) {
              setState(() {
                _imageUploadProgress = progress;
                _imageUploadStatus = status;
              });
            }
          },
        );
        uploadedMediaAssetId = asset.id;
      }

      final newPost = await ds.createPost(
        title: title,
        body: body,
        type: _selectedType.toApiString(),
        communityId: _targetCommunity?.id,
        city: _targetCommunity?.city ?? _targetCity,
        tags: _tags.isNotEmpty ? _tags : null,
        linkedAssignmentId: _selectedType == CommunityPostType.opportunity
            ? _linkedAssignmentId
            : null,
        linkedEventId: _selectedType == CommunityPostType.event
            ? _linkedEventId
            : null,
        mediaAssetId: uploadedMediaAssetId,
      );

      // Sync target hub so returning to J01 shows the confirmed post immediately.
      if (_targetCommunity != null) {
        await selectCommunityHub(
          ref,
          _targetCommunity!,
          resetFeedFilter: false,
        );
      } else if (_targetCity.toLowerCase() !=
          ref.read(currentHubCityProvider).trim().toLowerCase()) {
        await selectCityHub(ref, _targetCity, resetFeedFilter: false);
      }

      ref.read(communityFeedProvider.notifier).addPost(newPost);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Post published to ${_targetCommunity?.name ?? '$_targetCity Hub'}!',
            ),
            backgroundColor: AppColors.success,
            behavior: SnackBarBehavior.floating,
          ),
        );
        Navigator.pop(context, newPost);
      }
    } catch (e) {
      if (mounted) {
        // Preserve entire draft on failure.
        setState(() {
          _isSubmitting = false;
          _imageUploadProgress = null;
          _imageUploadStatus = null;
        });
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              communityFriendlyError(e, fallback: 'Failed to publish post.'),
            ),
            backgroundColor: AppColors.error,
            behavior: SnackBarBehavior.floating,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final titleLen = _titleController.text.trim().length;
    final bodyLen = _bodyController.text.trim().length;
    final isValid = titleLen >= 1 && titleLen <= 200 && bodyLen >= 1;
    final canPostAnnouncement = _targetCommunity?.canModerate ?? false;

    final postTypes = <(CommunityPostType, String)>[
      (CommunityPostType.discussion, '💬 Discussion'),
      (CommunityPostType.opportunity, '💼 Opportunity'),
      (CommunityPostType.event, '🎉 Event'),
      (CommunityPostType.question, '❓ Question'),
      if (canPostAnnouncement)
        (CommunityPostType.announcement, '📢 Announcement'),
    ];

    return PopScope(
      canPop: !_hasChanges,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) {
          _onCancel();
        }
      },
      child: Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        resizeToAvoidBottomInset: true,
        appBar: AppBar(
          backgroundColor: AppColors.surface,
          elevation: 0,
          surfaceTintColor: Colors.transparent,
          leadingWidth: 82,
          leading: TextButton(
            onPressed: _onCancel,
            style: TextButton.styleFrom(
              minimumSize: const Size(64, 48),
            ),
            child: const Text(
              'Cancel',
              style: TextStyle(
                color: AppColors.error,
                fontWeight: FontWeight.w800,
                fontSize: 13.5,
              ),
            ),
          ),
          centerTitle: true,
          title: Text.rich(
            TextSpan(
              style: AppTypography.headingMedium().copyWith(
                fontSize: 19,
                fontWeight: FontWeight.w900,
                color: AppColors.textPrimary,
              ),
              children: [
                const TextSpan(text: 'New '),
                TextSpan(
                  text: 'post',
                  style: AppTypography.editorialWord(
                    fontSize: 22,
                    color: AppColors.accentGold,
                  ),
                ),
              ],
            ),
          ),
          actions: [
            Padding(
              padding: const EdgeInsets.only(right: 12),
              child: ElevatedButton(
                onPressed: (isValid && !_isSubmitting) ? _publishPost : null,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                  disabledBackgroundColor: AppColors.border,
                  disabledForegroundColor: AppColors.textMuted,
                  elevation: 0,
                  minimumSize: const Size(0, 40),
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                child: _isSubmitting
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: AppColors.textPrimary,
                        ),
                      )
                    : const Text(
                        'Publish',
                        style: TextStyle(
                          fontWeight: FontWeight.w900,
                          fontSize: 13,
                        ),
                      ),
              ),
            ),
          ],
          bottom: const PreferredSize(
            preferredSize: Size.fromHeight(1),
            child: Divider(height: 1, color: AppColors.border),
          ),
        ),
        body: Column(
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                children: [
                  // Hub Selector Pill
                  Material(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(16),
                    child: InkWell(
                      onTap: _showHubSelector,
                      borderRadius: BorderRadius.circular(16),
                      child: Container(
                        constraints: const BoxConstraints(minHeight: 54),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: AppColors.border, width: 1.4),
                        ),
                        child: Row(
                          children: [
                            Text(
                              _targetCommunity?.isPrivate == true ? '🔒' : '🇮🇳',
                              style: const TextStyle(fontSize: 18),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                _targetCommunity != null
                                    ? 'Posting to ${_targetCommunity!.name}'
                                    : 'Posting to $_targetCity Hub',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13.5,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            const Text(
                              'Change',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textSecondary,
                              ),
                            ),
                            const Icon(
                              Icons.keyboard_arrow_down_rounded,
                              size: 18,
                              color: AppColors.textSecondary,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Post Type Selector
                  const Text(
                    'POST TYPE',
                    style: TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 11,
                      letterSpacing: 0.7,
                      color: AppColors.textMuted,
                    ),
                  ),
                  const SizedBox(height: 8),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (var i = 0; i < postTypes.length; i++) ...[
                          if (i > 0) const SizedBox(width: 8),
                          _PostTypeChip(
                            label: postTypes[i].$2,
                            selected: _selectedType == postTypes[i].$1,
                            onTap: () => _selectPostType(postTypes[i].$1),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  // Title Field
                  TextField(
                    controller: _titleController,
                    maxLength: 200,
                    textInputAction: TextInputAction.next,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: 'POST TITLE',
                      helperText: titleLen == 0
                          ? 'Required · max 200 characters'
                          : null,
                      labelStyle: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 11.5,
                        color: AppColors.textMuted,
                        letterSpacing: 0.5,
                      ),
                      hintText:
                          'e.g. Best natural-light studios near Sector 62?',
                      hintStyle: const TextStyle(
                        fontSize: 14,
                        color: AppColors.textMuted,
                      ),
                      floatingLabelBehavior: FloatingLabelBehavior.always,
                      filled: true,
                      fillColor: AppColors.surface,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(color: AppColors.border),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(
                          color: AppColors.border,
                          width: 1.4,
                        ),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(
                          color: AppColors.textPrimary,
                          width: 1.6,
                        ),
                      ),
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 14,
                      ),
                    ),
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 15.5,
                    ),
                  ),
                  const SizedBox(height: 14),

                  // Body Field
                  TextField(
                    controller: _bodyController,
                    minLines: 5,
                    maxLines: 12,
                    maxLength: 10000,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(
                      labelText: 'POST CONTENT',
                      helperText: bodyLen == 0
                          ? 'Required'
                          : null,
                      labelStyle: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 11.5,
                        color: AppColors.textMuted,
                        letterSpacing: 0.5,
                      ),
                      hintText:
                          'Share context, questions, requirements, or local advice...',
                      hintStyle: const TextStyle(
                        fontSize: 13.5,
                        color: AppColors.textMuted,
                      ),
                      floatingLabelBehavior: FloatingLabelBehavior.always,
                      filled: true,
                      fillColor: AppColors.surface,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(color: AppColors.border),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(
                          color: AppColors.border,
                          width: 1.4,
                        ),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(
                          color: AppColors.textPrimary,
                          width: 1.6,
                        ),
                      ),
                      contentPadding: const EdgeInsets.all(16),
                    ),
                    style: const TextStyle(fontSize: 14.5, height: 1.48),
                  ),
                  const SizedBox(height: 14),

                  // Optional Linked Assignment (for Opportunity posts)
                  if (_selectedType == CommunityPostType.opportunity) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.border, width: 1.4),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'LINK PLATFORM ASSIGNMENT (OPTIONAL)',
                            style: TextStyle(
                              fontWeight: FontWeight.w900,
                              fontSize: 11,
                              color: AppColors.textMuted,
                              letterSpacing: 0.5,
                            ),
                          ),
                          const SizedBox(height: 8),
                          if (_loadingAssignments)
                            const LinearProgressIndicator(
                              minHeight: 2,
                              color: AppColors.primary,
                            )
                          else
                            DropdownButtonFormField<String?>(
                              value: _linkedAssignmentId,
                              isExpanded: true,
                              decoration: const InputDecoration(
                                isDense: true,
                                border: OutlineInputBorder(),
                              ),
                              items: [
                                const DropdownMenuItem<String?>(
                                  value: null,
                                  child: Text(
                                    'No linked assignment',
                                    style: TextStyle(fontSize: 13),
                                  ),
                                ),
                                ..._availableAssignments.map(
                                  (a) => DropdownMenuItem<String?>(
                                    value: a.id,
                                    child: Text(
                                      '${a.title} (₹${a.budgetMax})',
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 13),
                                    ),
                                  ),
                                ),
                              ],
                              onChanged: (val) =>
                                  setState(() => _linkedAssignmentId = val),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                  ],

                  // Optional Linked Event (for Event posts)
                  if (_selectedType == CommunityPostType.event) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.border, width: 1.4),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'LINK UPCOMING EVENT (OPTIONAL)',
                            style: TextStyle(
                              fontWeight: FontWeight.w900,
                              fontSize: 11,
                              color: AppColors.textMuted,
                              letterSpacing: 0.5,
                            ),
                          ),
                          const SizedBox(height: 8),
                          if (_loadingEvents)
                            const LinearProgressIndicator(
                              minHeight: 2,
                              color: AppColors.primary,
                            )
                          else
                            DropdownButtonFormField<String?>(
                              value: _linkedEventId,
                              isExpanded: true,
                              decoration: const InputDecoration(
                                isDense: true,
                                border: OutlineInputBorder(),
                              ),
                              items: [
                                const DropdownMenuItem<String?>(
                                  value: null,
                                  child: Text(
                                    'No linked event',
                                    style: TextStyle(fontSize: 13),
                                  ),
                                ),
                                ..._availableEvents.map(
                                  (ev) => DropdownMenuItem<String?>(
                                    value: ev.id,
                                    child: Text(
                                      '${ev.title} (${ev.venue})',
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 13),
                                    ),
                                  ),
                                ),
                              ],
                              onChanged: (val) =>
                                  setState(() => _linkedEventId = val),
                            ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                  ],

                  // Tags Input
                  TextField(
                    controller: _tagInputController,
                    onSubmitted: _addTag,
                    decoration: InputDecoration(
                      labelText: 'TAGS (${_tags.length}/10)',
                      labelStyle: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 11.5,
                        color: AppColors.textMuted,
                      ),
                      hintText: 'Add tag and press Enter (e.g. noida, studio)',
                      hintStyle: const TextStyle(
                        fontSize: 13,
                        color: AppColors.textMuted,
                      ),
                      suffixIcon: IconButton(
                        tooltip: 'Add tag',
                        icon: const Icon(Icons.add_circle_outline_rounded),
                        onPressed: () => _addTag(_tagInputController.text),
                      ),
                      filled: true,
                      fillColor: AppColors.surface,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(color: AppColors.border),
                      ),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(16),
                        borderSide: const BorderSide(
                          color: AppColors.border,
                          width: 1.4,
                        ),
                      ),
                    ),
                    style: const TextStyle(fontSize: 13.5),
                  ),
                  if (_tags.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: _tags
                          .map(
                            (tag) => Chip(
                              label: Text(
                                '#$tag',
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              onDeleted: () => _removeTag(tag),
                              backgroundColor: AppColors.surface,
                              side: const BorderSide(color: AppColors.border),
                            ),
                          )
                          .toList(),
                    ),
                  ],
                  const SizedBox(height: 16),

                  // Photo Attachment Card
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.border, width: 1.4),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: double.infinity,
                          child: Wrap(
                            alignment: WrapAlignment.spaceBetween,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              const Text(
                                'IMAGE ATTACHMENT (OPTIONAL)',
                                style: TextStyle(
                                  fontWeight: FontWeight.w900,
                                  fontSize: 11,
                                  color: AppColors.textMuted,
                                  letterSpacing: 0.5,
                                ),
                              ),
                              OutlinedButton.icon(
                                onPressed: _isSubmitting ? null : _pickPostImage,
                                icon: const Icon(
                                  Icons.add_photo_alternate_outlined,
                                  size: 17,
                                ),
                                label: Text(
                                  _selectedImageBytes == null
                                      ? 'Add Image'
                                      : 'Replace Image',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 12.5,
                                  ),
                                ),
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: AppColors.textPrimary,
                                  side: const BorderSide(color: AppColors.border),
                                  minimumSize: const Size(0, 38),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        if (_selectedImageBytes != null) ...[
                          const SizedBox(height: 12),
                          SizedBox(
                            height: 116,
                            child: Stack(
                              children: [
                                ClipRRect(
                                  borderRadius: BorderRadius.circular(14),
                                  child: Image.memory(
                                    _selectedImageBytes!,
                                    width: 180,
                                    height: 116,
                                    fit: BoxFit.cover,
                                  ),
                                ),
                                Positioned(
                                  top: 6,
                                  right: 6,
                                  child: InkWell(
                                    onTap: _isSubmitting
                                        ? null
                                        : () => setState(() {
                                            _selectedImageBytes = null;
                                            _selectedImageName = null;
                                          }),
                                    borderRadius: BorderRadius.circular(999),
                                    child: Container(
                                      width: 26,
                                      height: 26,
                                      decoration: BoxDecoration(
                                        color: Colors.black.withValues(alpha: 0.72),
                                        shape: BoxShape.circle,
                                      ),
                                      child: const Icon(
                                        Icons.close_rounded,
                                        size: 16,
                                        color: Colors.white,
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ] else ...[
                          const SizedBox(height: 4),
                          const Text(
                            'Attach a JPEG, PNG, or WebP photo to showcase behind-the-scenes, gear, or work.',
                            style: TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                              height: 1.38,
                            ),
                          ),
                        ],
                        if (_isSubmitting && _imageUploadProgress != null) ...[
                          const SizedBox(height: 10),
                          LinearProgressIndicator(
                            value: _imageUploadProgress!.clamp(0.0, 1.0),
                            minHeight: 3,
                            color: AppColors.primary,
                            backgroundColor: AppColors.backgroundSecondary,
                          ),
                          if (_imageUploadStatus != null) ...[
                            const SizedBox(height: 4),
                            Text(
                              _imageUploadStatus!,
                              style: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),

            // Bottom Rules Strip (HTML J06 footer)
            Container(
              decoration: const BoxDecoration(
                color: AppColors.surface,
                border: Border(top: BorderSide(color: AppColors.border)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 10,
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(
                        child: Text(
                          'Community Guidelines',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textMuted,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      TextButton(
                        onPressed: () {
                          Dlg75GuidelinesSheet.show(
                            context,
                            city: _targetCity,
                            community: _targetCommunity,
                          );
                        },
                        style: TextButton.styleFrom(
                          minimumSize: const Size(48, 36),
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                        ),
                        child: const Text(
                          'Review →',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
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

class _PostTypeChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _PostTypeChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: Container(
          constraints: const BoxConstraints(minHeight: 38),
          padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 7),
          decoration: BoxDecoration(
            color: selected ? AppColors.textPrimary : AppColors.surface,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: selected ? AppColors.textPrimary : AppColors.border,
              width: 1.4,
            ),
          ),
          child: Center(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
                color: selected ? Colors.white : AppColors.textPrimary,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
