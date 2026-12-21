import 'dart:async';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../portfolio/data/datasources/media_upload_remote_datasource.dart';
import '../../../portfolio/domain/entities/portfolio_entities.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';

class _UploadedAssetInfo {
  final String assetId;
  final String fileName;
  final int byteSize;
  final MediaAssetStatus status;

  const _UploadedAssetInfo({
    required this.assetId,
    required this.fileName,
    required this.byteSize,
    required this.status,
  });
}

/// G11: Deliver Work (Creator/Talent-only deliverable submission with scanned media upload).
class G11DeliverWorkScreen extends ConsumerStatefulWidget {
  final ModuleGProjectEntity project;
  final ProjectDeliverableEntity deliverable;

  const G11DeliverWorkScreen({
    super.key,
    required this.project,
    required this.deliverable,
  });

  @override
  ConsumerState<G11DeliverWorkScreen> createState() =>
      _G11DeliverWorkScreenState();
}

class _G11DeliverWorkScreenState extends ConsumerState<G11DeliverWorkScreen> {
  final _notesCtrl = TextEditingController();
  late final String _idempotencyKey;
  bool _confirmDeliverableReady = false;
  bool _confirmRightsClear = false;
  bool _isUploading = false;
  double _uploadProgress = 0;
  _UploadedAssetInfo? _uploadedAsset;
  CancelToken? _uploadCancelToken;
  bool _isSubmitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _idempotencyKey =
        'sub-${widget.project.id}-${widget.deliverable.id}-${DateTime.now().microsecondsSinceEpoch}';
  }

  @override
  void dispose() {
    _uploadCancelToken?.cancel();
    _notesCtrl.dispose();
    super.dispose();
  }

  MediaType _inferMediaType(String ext) {
    final lower = ext.toLowerCase();
    if (['png', 'jpg', 'jpeg', 'webp'].contains(lower)) return MediaType.image;
    if (['mp4', 'mov', 'webm'].contains(lower)) return MediaType.video;
    if (['mp3', 'wav', 'aac'].contains(lower)) return MediaType.audio;
    return MediaType.document;
  }

  String _inferMimeType(String ext) {
    return switch (ext.toLowerCase()) {
      'png' => 'image/png',
      'jpg' || 'jpeg' => 'image/jpeg',
      'webp' => 'image/webp',
      'mp4' => 'video/mp4',
      'mov' => 'video/quicktime',
      'webm' => 'video/webm',
      'mp3' => 'audio/mpeg',
      'wav' => 'audio/wav',
      'pdf' => 'application/pdf',
      'zip' => 'application/zip',
      _ => 'application/octet-stream',
    };
  }

  Future<void> _showAttachmentSourceSheet() async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (ctx) => SafeArea(
        top: false,
        child: Container(
          decoration: const BoxDecoration(
            color: ModuleGColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const ModuleGTag(label: 'DLG-31', tone: ModuleGTagTone.dark),
              const SizedBox(height: 8),
              Text(
                'Attach Deliverable File',
                style: ModuleGTypography.cardTitle(),
              ),
              const SizedBox(height: 10),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.photo_library_outlined),
                title: const Text(
                  'Photo or Video from Gallery',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                onTap: () => Navigator.pop(ctx, 'gallery'),
              ),
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.upload_file_outlined),
                title: const Text(
                  'Browse Files (MP4, MOV, PDF, ZIP, PNG)',
                  style: TextStyle(fontWeight: FontWeight.w700),
                ),
                onTap: () => Navigator.pop(ctx, 'file'),
              ),
            ],
          ),
        ),
      ),
    );
    if (choice == 'gallery') {
      await _pickFromGallery();
    } else if (choice == 'file') {
      await _pickFromFiles();
    }
  }

  Future<void> _pickFromGallery() async {
    final picker = ImagePicker();
    final xfile = await picker.pickMedia();
    if (xfile == null) return;
    final bytes = await xfile.readAsBytes();
    final parts = xfile.name.split('.');
    final ext = parts.length > 1 ? parts.last : 'jpg';
    await _uploadBytes(name: xfile.name, ext: ext, bytes: bytes);
  }

  Future<void> _pickFromFiles() async {
    final result = await FilePicker.pickFiles(
      withData: true,
      type: FileType.custom,
      allowedExtensions: [
        'mp4',
        'mov',
        'webm',
        'png',
        'jpg',
        'jpeg',
        'webp',
        'pdf',
        'zip',
      ],
    );
    if (result == null || result.files.isEmpty) return;
    final f = result.files.first;
    final bytes = f.bytes;
    if (bytes == null || bytes.isEmpty) {
      if (mounted) {
        setState(() => _error = 'Could not read file bytes from picker.');
      }
      return;
    }
    await _uploadBytes(name: f.name, ext: f.extension ?? '', bytes: bytes);
  }

  Future<void> _uploadBytes({
    required String name,
    required String ext,
    required List<int> bytes,
  }) async {
    final token = CancelToken();
    _uploadCancelToken = token;
    setState(() {
      _isUploading = true;
      _uploadProgress = 0;
      _error = null;
    });

    try {
      final uploader = MediaUploadRemoteDataSource();
      final mime = _inferMimeType(ext);
      final init = await uploader.initiateUpload(
        originalName: name,
        mimeType: mime,
        byteSize: bytes.length,
        mediaType: _inferMediaType(ext),
        purpose: 'DELIVERABLE',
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
        cancelToken: token,
        onProgress: (sent, total) {
          if (mounted && total > 0) {
            setState(() => _uploadProgress = sent / total);
          }
        },
      );
      await uploader.confirmUpload(uploadId);
      final asset = await uploader.pollUntilActive(assetId, cancelToken: token);

      if (!mounted) return;
      setState(() {
        _uploadedAsset = _UploadedAssetInfo(
          assetId: asset.id,
          fileName: name,
          byteSize: bytes.length,
          status: asset.status,
        );
        _isUploading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isUploading = false;
        _error = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.deliverableUpload',
        );
      });
    }
  }

  Future<void> _submit() async {
    if (_isSubmitting || _isUploading) return;
    if (!_confirmDeliverableReady || !_confirmRightsClear) {
      setState(
        () => _error =
            'Please check both readiness items before submitting to the brand.',
      );
      return;
    }
    if (_uploadedAsset == null && _notesCtrl.text.trim().isEmpty) {
      setState(
        () => _error =
            'Attach an approved deliverable file or enter delivery notes.',
      );
      return;
    }
    if (_uploadedAsset != null &&
        _uploadedAsset!.status != MediaAssetStatus.active) {
      setState(
        () => _error = 'Wait for the uploaded asset scan to become ACTIVE.',
      );
      return;
    }

    final confirmed = await ModuleGDialogs.showMarkDelivered(
      context,
      deliverableTitle: widget.deliverable.title,
      attachmentName: _uploadedAsset?.fileName,
    );
    if (!confirmed || !mounted) return;

    setState(() {
      _isSubmitting = true;
      _error = null;
    });

    try {
      await ref.read(moduleGRemoteDataSourceProvider).submitDeliverable(
            widget.project.id,
            widget.deliverable.id,
            submittedAssetId: _uploadedAsset?.assetId,
            submissionNotes: _notesCtrl.text,
            idempotencyKey: _idempotencyKey,
          );
      ref.invalidate(projectDetailProvider(widget.project.id));
      ref.invalidate(myProjectsProvider);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Deliverable submitted for brand review!'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      Navigator.pop(context, true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _error = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.submitDeliverable',
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ModuleGColors.bgPrimary,
      body: SafeArea(
        child: Column(
          children: [
            ModuleGAppBar(
              leadingText: 'Deliver',
              italicAccent: 'Work',
              subtitle: widget.project.title,
              actions: const [
                ModuleGTag(label: 'Talent', tone: ModuleGTagTone.dark),
              ],
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                children: [
                  if (widget.deliverable.revisionNotes != null &&
                      widget.deliverable.revisionNotes!.trim().isNotEmpty)
                    ModuleGCard(
                      highlight: true,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const ModuleGTag(
                            label: 'REVISION REQUESTED BY BRAND',
                            tone: ModuleGTagTone.warn,
                          ),
                          const SizedBox(height: 6),
                          Text(
                            widget.deliverable.revisionNotes!,
                            style: ModuleGTypography.body()
                                .copyWith(fontSize: 13),
                          ),
                        ],
                      ),
                    ),
                  if (_error != null)
                    ModuleGCard(
                      danger: true,
                      child: Text(
                        _error!,
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: ModuleGColors.error,
                        ),
                      ),
                    ),
                  Text(
                    'DELIVERABLE CHECKLIST',
                    style: ModuleGTypography.sectionLabel(),
                  ),
                  const SizedBox(height: 8),
                  ModuleGCheckRow(
                    title: widget.deliverable.description != null &&
                            widget.deliverable.description!.trim().isNotEmpty
                        ? '${widget.deliverable.title} — ${widget.deliverable.description}'
                        : widget.deliverable.title,
                    checked: _confirmDeliverableReady,
                    onTap: () => setState(
                      () =>
                          _confirmDeliverableReady = !_confirmDeliverableReady,
                    ),
                  ),
                  const SizedBox(height: 8),
                  ModuleGCheckRow(
                    title: 'Final export & brief guidelines verified',
                    checked: _confirmRightsClear,
                    onTap: () => setState(
                      () => _confirmRightsClear = !_confirmRightsClear,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'ATTACHED FILE',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                      ),
                      ModuleGPillButton(
                        label: _isUploading
                            ? 'Uploading…'
                            : (_uploadedAsset == null
                                ? 'Attach File'
                                : 'Replace File'),
                        style: ModuleGButtonStyle.outline,
                        compact: true,
                        onPressed:
                            _isUploading ? null : _showAttachmentSourceSheet,
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (_isUploading) ...[
                    ModuleGCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Uploading & scanning media…',
                            style: ModuleGTypography.fieldLabel(),
                          ),
                          const SizedBox(height: 8),
                          LinearProgressIndicator(
                            value: _uploadProgress > 0 && _uploadProgress < 1
                                ? _uploadProgress
                                : null,
                            color: ModuleGColors.ink,
                            backgroundColor: ModuleGColors.bgSecondary,
                          ),
                        ],
                      ),
                    ),
                  ] else if (_uploadedAsset == null) ...[
                    ModuleGCard(
                      padding: const EdgeInsets.all(13),
                      child: Text(
                        'No file uploaded yet. Attach your final deliverable asset for secure cloud scanning and brand download.',
                        style: ModuleGTypography.metadata(),
                      ),
                    ),
                  ] else ...[
                    ModuleGCard(
                      highlight: true,
                      child: Row(
                        children: [
                          const Icon(
                            Icons.insert_drive_file_outlined,
                            color: ModuleGColors.ink,
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  _uploadedAsset!.fileName,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                Text(
                                  '${(_uploadedAsset!.byteSize / 1024).toStringAsFixed(1)} KB',
                                  style: ModuleGTypography.metadata(),
                                ),
                              ],
                            ),
                          ),
                          ModuleGTag(
                            label: _uploadedAsset!.status ==
                                    MediaAssetStatus.active
                                ? 'Ready'
                                : _uploadedAsset!.status.value,
                            tone: _uploadedAsset!.status ==
                                    MediaAssetStatus.active
                                ? ModuleGTagTone.mint
                                : ModuleGTagTone.warn,
                          ),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'DELIVERY NOTE',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                      ),
                      ValueListenableBuilder<TextEditingValue>(
                        valueListenable: _notesCtrl,
                        builder: (_, val, __) => Text(
                          '${val.text.length}/5000',
                          style: ModuleGTypography.mono(fontSize: 10.5),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _notesCtrl,
                    maxLines: 4,
                    maxLength: 5000,
                    decoration: InputDecoration(
                      hintText:
                          'Add delivery notes, caption copy, or review context for the brand…',
                      counterText: '',
                      filled: true,
                      fillColor: ModuleGColors.surface,
                      contentPadding: const EdgeInsets.all(12),
                      enabledBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(13),
                        borderSide: const BorderSide(
                          color: ModuleGColors.border,
                          width: 1.5,
                        ),
                      ),
                      focusedBorder: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(13),
                        borderSide: const BorderSide(
                          color: ModuleGColors.ink,
                          width: 1.5,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 12),
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                border: Border(
                  top: BorderSide(color: ModuleGColors.divider, width: 1.5),
                ),
              ),
              child: ModuleGPillButton(
                label: 'Mark as Delivered →',
                style: ModuleGButtonStyle.primary,
                fullWidth: true,
                isLoading: _isSubmitting,
                onPressed: (_isSubmitting || _isUploading) ? null : _submit,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
