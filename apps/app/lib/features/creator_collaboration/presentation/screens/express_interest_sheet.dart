import 'dart:math';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../../portfolio/data/datasources/media_upload_remote_datasource.dart';
import '../../../portfolio/domain/entities/portfolio_entities.dart';
import '../../domain/entities/creator_collab_entities.dart';
import '../controllers/creator_collab_controllers.dart';

class ExpressInterestSheet extends ConsumerStatefulWidget {
  final CollabRequestEntity request;

  const ExpressInterestSheet({super.key, required this.request});

  static Future<CollabInterestEntity?> show(
    BuildContext context, {
    required CollabRequestEntity request,
  }) {
    return showModalBottomSheet<CollabInterestEntity>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => ExpressInterestSheet(request: request),
    );
  }

  @override
  ConsumerState<ExpressInterestSheet> createState() =>
      _ExpressInterestSheetState();
}

class _UploadedAttachment {
  final String assetId;
  final String fileName;

  const _UploadedAttachment({required this.assetId, required this.fileName});
}

class _ExpressInterestSheetState extends ConsumerState<ExpressInterestSheet> {
  final _formKey = GlobalKey<FormState>();
  final _pitchController = TextEditingController();
  final _linkController = TextEditingController();
  final List<String> _portfolioLinks = [];
  final List<_UploadedAttachment> _attachments = [];

  String? _selectedRoleId;
  bool _isUploading = false;
  double _uploadProgress = 0;
  bool _isSubmitting = false;
  String? _errorMessage;
  String? _pendingIdempotencyKey;
  String? _lastSubmittedFingerprint;
  CancelToken? _uploadCancel;

  @override
  void initState() {
    super.initState();
    final firstOpen = widget.request.roles
        .cast<CollabRoleRequirement?>()
        .firstWhere((r) => r != null && !r.isFilled, orElse: () => null);
    _selectedRoleId = firstOpen?.id;
  }

  @override
  void dispose() {
    _uploadCancel?.cancel();
    _pitchController.dispose();
    _linkController.dispose();
    super.dispose();
  }

  String _generateUuidV4() {
    final rng = Random.secure();
    final bytes = List<int>.generate(16, (_) => rng.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    String hex(int n) => n.toRadixString(16).padLeft(2, '0');
    final b = bytes.map(hex).join();
    return '${b.substring(0, 8)}-${b.substring(8, 12)}-${b.substring(12, 16)}-${b.substring(16, 20)}-${b.substring(20)}';
  }

  void _addPortfolioLink() {
    final raw = _linkController.text.trim();
    if (raw.isEmpty) return;
    if (_portfolioLinks.length >= 5) {
      setState(() => _errorMessage = 'Up to 5 portfolio links are allowed.');
      return;
    }
    if (!isValidHttpUrl(raw)) {
      setState(
        () => _errorMessage = 'Enter a valid HTTP or HTTPS portfolio URL.',
      );
      return;
    }
    if (!_portfolioLinks.contains(raw)) {
      setState(() {
        _portfolioLinks.add(raw);
        _linkController.clear();
        _errorMessage = null;
      });
    }
  }

  Future<void> _pickAndUploadAttachment() async {
    if (_attachments.length >= 5 || _isUploading) return;
    final picked = await FilePicker.pickFiles(
      withData: true,
      type: FileType.custom,
      allowedExtensions: const ['png', 'jpg', 'jpeg', 'webp', 'pdf', 'mp4'],
    );
    if (picked == null || picked.files.isEmpty) return;
    final file = picked.files.first;
    final bytes = file.bytes;
    if (bytes == null || bytes.isEmpty) {
      setState(() => _errorMessage = 'Could not read selected file bytes.');
      return;
    }
    final ext = (file.extension ?? '').toLowerCase();
    final (mime, mediaType) = switch (ext) {
      'png' => ('image/png', MediaType.image),
      'webp' => ('image/webp', MediaType.image),
      'jpg' || 'jpeg' => ('image/jpeg', MediaType.image),
      'mp4' => ('video/mp4', MediaType.video),
      _ => ('application/pdf', MediaType.document),
    };

    final cancelToken = CancelToken();
    _uploadCancel = cancelToken;
    setState(() {
      _isUploading = true;
      _uploadProgress = 0;
      _errorMessage = null;
    });

    try {
      final uploader = MediaUploadRemoteDataSource();
      final init = await uploader.initiateUpload(
        originalName: file.name,
        mimeType: mime,
        byteSize: bytes.length,
        mediaType: mediaType,
        purpose: 'COLLABORATION_ATTACHMENT',
      );
      final uploadId = (init['uploadId'] ?? '').toString();
      final assetId = (init['assetId'] ?? '').toString();
      final uploadUrl = (init['uploadUrl'] ?? '').toString();
      final headersRaw = init['requiredHeaders'] as Map?;
      final headers = headersRaw?.map(
        (k, v) => MapEntry(k.toString(), v.toString()),
      );

      await uploader.uploadBinaryBytes(
        uploadUrl: uploadUrl,
        bytes: Uint8List.fromList(bytes),
        mimeType: mime,
        requiredHeaders: headers,
        cancelToken: cancelToken,
        onProgress: (sent, total) {
          if (mounted && total > 0) {
            setState(() => _uploadProgress = sent / total);
          }
        },
      );
      await uploader.confirmUpload(uploadId);
      final asset = await uploader.pollUntilActive(
        assetId,
        cancelToken: cancelToken,
      );

      if (!mounted) return;
      if (asset.status != MediaAssetStatus.active) {
        setState(() {
          _isUploading = false;
          _errorMessage = 'Attachment is still processing or rejected.';
        });
        return;
      }
      setState(() {
        _attachments.add(
          _UploadedAttachment(assetId: asset.id, fileName: file.name),
        );
        _isUploading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isUploading = false;
        _errorMessage = AppErrorHandler.friendlyMessage(
          e,
          operation: 'creator_collaboration.attachmentUpload',
        );
      });
    }
  }

  Future<void> _submit() async {
    if (_isSubmitting || _isUploading) return;
    if (_selectedRoleId == null || _selectedRoleId!.isEmpty) {
      setState(() => _errorMessage = 'Select an open role to collaborate in.');
      return;
    }
    if (!(_formKey.currentState?.validate() ?? false)) return;

    final input = CreateCollabInterestInput(
      roleRequirementId: _selectedRoleId!,
      pitch: _pitchController.text.trim(),
      portfolioLinks: _portfolioLinks,
      attachmentIds: _attachments.map((e) => e.assetId).toList(),
    );
    final fingerprint = input.toJson().toString();
    if (_pendingIdempotencyKey == null ||
        _lastSubmittedFingerprint != fingerprint) {
      _pendingIdempotencyKey = _generateUuidV4();
      _lastSubmittedFingerprint = fingerprint;
    }

    setState(() {
      _isSubmitting = true;
      _errorMessage = null;
    });

    try {
      final repo = ref.read(creatorCollabRepositoryProvider);
      final created = await repo.submitInterest(
        widget.request.id,
        input,
        idempotencyKey: _pendingIdempotencyKey,
      );
      if (!mounted) return;
      ref.invalidate(collabDetailProvider(widget.request.id));
      ref.read(myCollabInterestsProvider.notifier).load();
      Navigator.pop(context, created);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _errorMessage = e.toString();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return SafeArea(
      top: false,
      child: Container(
        margin: EdgeInsets.only(top: 32, bottom: bottomInset),
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.90,
        ),
        decoration: const BoxDecoration(
          color: ModuleGColors.surface,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: Form(
          key: _formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const SizedBox(height: 10),
              Container(
                width: 42,
                height: 4,
                decoration: BoxDecoration(
                  color: ModuleGColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 12, 10),
                child: Row(
                  children: [
                    const Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Express Collaboration Interest',
                            style: TextStyle(
                              fontSize: 17,
                              fontWeight: FontWeight.w900,
                              color: ModuleGColors.ink,
                            ),
                          ),
                          SizedBox(height: 2),
                          Text(
                            'Non-paid creative collaboration pitch',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: ModuleGColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1, color: ModuleGColors.divider),
              Flexible(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (_errorMessage != null) ...[
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: ModuleGColors.errorBg,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: ModuleGColors.dangerBorder,
                            ),
                          ),
                          child: Text(
                            _errorMessage!,
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: ModuleGColors.error,
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                      ],
                      Text(
                        'SELECT ROLE',
                        style: ModuleGTypography.sectionLabel(),
                      ),
                      const SizedBox(height: 8),
                      for (final role in widget.request.roles)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: InkWell(
                            onTap: role.isFilled
                                ? null
                                : () => setState(
                                    () => _selectedRoleId = role.id,
                                  ),
                            borderRadius: BorderRadius.circular(14),
                            child: Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: _selectedRoleId == role.id
                                    ? ModuleGColors.tintYellow
                                    : (role.isFilled
                                          ? ModuleGColors.tintWarm
                                          : ModuleGColors.bgPrimary),
                                borderRadius: BorderRadius.circular(14),
                                border: Border.all(
                                  color: _selectedRoleId == role.id
                                      ? ModuleGColors.ink
                                      : ModuleGColors.border,
                                  width: _selectedRoleId == role.id ? 1.5 : 1,
                                ),
                              ),
                              child: Row(
                                children: [
                                  Icon(
                                    role.isFilled
                                        ? Icons.lock_outline_rounded
                                        : (_selectedRoleId == role.id
                                              ? Icons.radio_button_checked
                                              : Icons.radio_button_off),
                                    size: 18,
                                    color: role.isFilled
                                        ? ModuleGColors.textMuted
                                        : ModuleGColors.ink,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          role.roleTitle,
                                          style: TextStyle(
                                            fontSize: 13.5,
                                            fontWeight: FontWeight.w800,
                                            color: role.isFilled
                                                ? ModuleGColors.textMuted
                                                : ModuleGColors.ink,
                                          ),
                                        ),
                                        if ((role.description ?? '').isNotEmpty)
                                          Text(
                                            role.description!,
                                            style: const TextStyle(
                                              fontSize: 12,
                                              color:
                                                  ModuleGColors.textSecondary,
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                  ModuleGTag(
                                    label: role.isFilled
                                        ? 'Filled'
                                        : '${role.openSlots} open',
                                    tone: role.isFilled
                                        ? ModuleGTagTone.gray
                                        : ModuleGTagTone.mint,
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      const SizedBox(height: 10),
                      Text(
                        'YOUR CREATIVE PITCH',
                        style: ModuleGTypography.sectionLabel(),
                      ),
                      const SizedBox(height: 8),
                      TextFormField(
                        controller: _pitchController,
                        maxLines: 4,
                        maxLength: 3000,
                        decoration: InputDecoration(
                          hintText:
                              'Share your creative vision, availability, and relevant past work (min 10 characters)...',
                          filled: true,
                          fillColor: ModuleGColors.bgPrimary,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                          ),
                        ),
                        validator: (val) {
                          final trimmed = (val ?? '').trim();
                          if (trimmed.length < 10) {
                            return 'Pitch must be at least 10 characters.';
                          }
                          if (trimmed.length > 3000) {
                            return 'Pitch must be 3000 characters or fewer.';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'PORTFOLIO LINKS (${_portfolioLinks.length}/5)',
                        style: ModuleGTypography.sectionLabel(),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          Expanded(
                            child: TextField(
                              controller: _linkController,
                              keyboardType: TextInputType.url,
                              decoration: InputDecoration(
                                hintText: 'https://instagram.com/...',
                                filled: true,
                                fillColor: ModuleGColors.bgPrimary,
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(14),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          OutlinedButton(
                            onPressed: _addPortfolioLink,
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size(0, 48),
                              shape: const StadiumBorder(),
                            ),
                            child: const Text('Add'),
                          ),
                        ],
                      ),
                      if (_portfolioLinks.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            for (final link in _portfolioLinks)
                              Chip(
                                label: Text(
                                  link,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                onDeleted: () => setState(
                                  () => _portfolioLinks.remove(link),
                                ),
                              ),
                          ],
                        ),
                      ],
                      const SizedBox(height: 12),
                      Text(
                        'REFERENCE ATTACHMENTS (${_attachments.length}/5)',
                        style: ModuleGTypography.sectionLabel(),
                      ),
                      const SizedBox(height: 8),
                      if (_isUploading)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: LinearProgressIndicator(
                            value: _uploadProgress > 0 ? _uploadProgress : null,
                            color: AppColors.primary,
                            backgroundColor: ModuleGColors.border,
                          ),
                        ),
                      OutlinedButton.icon(
                        onPressed:
                            _attachments.length >= 5 || _isUploading
                            ? null
                            : _pickAndUploadAttachment,
                        icon: const Icon(Icons.attach_file_rounded, size: 18),
                        label: const Text('Upload Sample Work / Moodboard'),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(double.infinity, 46),
                          shape: const StadiumBorder(),
                        ),
                      ),
                      if (_attachments.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        for (final item in _attachments)
                          ListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(
                              Icons.check_circle_rounded,
                              color: AppColors.success,
                              size: 18,
                            ),
                            title: Text(
                              item.fileName,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            trailing: IconButton(
                              icon: const Icon(Icons.close_rounded, size: 18),
                              onPressed: () => setState(
                                () => _attachments.remove(item),
                              ),
                            ),
                          ),
                      ],
                    ],
                  ),
                ),
              ),
              const Divider(height: 1, color: ModuleGColors.divider),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
                child: ModuleGPillButton(
                  label: 'Submit Interest',
                  style: ModuleGButtonStyle.primary,
                  fullWidth: true,
                  isLoading: _isSubmitting,
                  onPressed: _isSubmitting || _isUploading ? null : _submit,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
