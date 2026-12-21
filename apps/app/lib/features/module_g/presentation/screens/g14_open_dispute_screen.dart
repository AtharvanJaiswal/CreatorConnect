import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../portfolio/data/datasources/media_upload_remote_datasource.dart';
import '../../../portfolio/domain/entities/portfolio_entities.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';
import 'g15_dispute_status_screen.dart';

class _UploadedDisputeEvidence {
  final String assetId;
  final String fileName;
  final MediaAssetStatus status;

  const _UploadedDisputeEvidence({
    required this.assetId,
    required this.fileName,
    required this.status,
  });
}

/// G14: Open a Dispute (`POST /api/v1/disputes`) with real media evidence uploads.
class G14OpenDisputeScreen extends ConsumerStatefulWidget {
  final ModuleGProjectEntity project;
  final String? deliverableId;

  const G14OpenDisputeScreen({
    super.key,
    required this.project,
    this.deliverableId,
  });

  @override
  ConsumerState<G14OpenDisputeScreen> createState() =>
      _G14OpenDisputeScreenState();
}

class _G14OpenDisputeScreenState extends ConsumerState<G14OpenDisputeScreen> {
  ModuleGDisputeReason _reason = ModuleGDisputeReason.deliverablePoorQuality;
  final _descriptionCtrl = TextEditingController();
  final List<_UploadedDisputeEvidence> _uploadedEvidence = [];
  bool _isUploading = false;
  double _uploadProgress = 0;
  bool _isSubmitting = false;
  String? _error;

  @override
  void dispose() {
    _descriptionCtrl.dispose();
    super.dispose();
  }

  MediaType _inferMediaType(String? ext) {
    final lower = (ext ?? '').toLowerCase();
    if (['png', 'jpg', 'jpeg', 'webp'].contains(lower)) return MediaType.image;
    if (['mp4', 'mov', 'webm'].contains(lower)) return MediaType.video;
    if (['mp3', 'wav', 'aac'].contains(lower)) return MediaType.audio;
    return MediaType.document;
  }

  String _inferMimeType(String? ext) {
    return switch ((ext ?? '').toLowerCase()) {
      'png' => 'image/png',
      'jpg' || 'jpeg' => 'image/jpeg',
      'webp' => 'image/webp',
      'mp4' => 'video/mp4',
      'mov' => 'video/quicktime',
      'pdf' => 'application/pdf',
      _ => 'application/octet-stream',
    };
  }

  Future<void> _pickAndUploadEvidence() async {
    if (_isUploading) return;
    final result = await FilePicker.pickFiles(
      withData: true,
      type: FileType.custom,
      allowedExtensions: ['png', 'jpg', 'jpeg', 'webp', 'pdf', 'mp4', 'txt'],
    );
    if (result == null || result.files.isEmpty) return;
    final file = result.files.first;
    final bytes = file.bytes;
    if (bytes == null || bytes.isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not read the selected file.')),
        );
      }
      return;
    }

    setState(() {
      _isUploading = true;
      _uploadProgress = 0;
      _error = null;
    });

    try {
      final uploader = MediaUploadRemoteDataSource();
      final init = await uploader.initiateUpload(
        originalName: file.name,
        mimeType: _inferMimeType(file.extension),
        byteSize: bytes.length,
        mediaType: _inferMediaType(file.extension),
        purpose: 'GENERAL',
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
        bytes: bytes,
        mimeType: _inferMimeType(file.extension),
        requiredHeaders: headers,
        onProgress: (sent, total) {
          if (mounted && total > 0) {
            setState(() => _uploadProgress = sent / total);
          }
        },
      );
      await uploader.confirmUpload(uploadId);
      final asset = await uploader.pollUntilActive(assetId);
      if (!mounted) return;
      setState(() {
        _uploadedEvidence.add(
          _UploadedDisputeEvidence(
            assetId: asset.id,
            fileName: file.name,
            status: asset.status,
          ),
        );
        _isUploading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isUploading = false;
        _error = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.disputeEvidenceUpload',
        );
      });
    }
  }

  Future<void> _submitDispute() async {
    if (_isSubmitting || _isUploading) return;
    final desc = _descriptionCtrl.text.trim();
    if (desc.length < 10) {
      setState(
        () => _error = 'Please explain what happened (at least 10 characters).',
      );
      return;
    }

    final confirmed = await ModuleGDialogs.showSubmitDispute(
      context,
      reasonLabel: _reason.label,
      evidenceCount: _uploadedEvidence.length,
    );
    if (!confirmed || !mounted) return;

    setState(() {
      _isSubmitting = true;
      _error = null;
    });

    try {
      final dispute = await ref.read(moduleGRemoteDataSourceProvider).openDispute(
            projectId: widget.project.id,
            deliverableId: widget.deliverableId,
            reason: _reason,
            description: desc,
            evidenceMediaAssetIds:
                _uploadedEvidence.map((e) => e.assetId).toList(),
          );
      ref.invalidate(projectDetailProvider(widget.project.id));
      ref.invalidate(projectDisputesProvider(widget.project.id));
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (_) => G15DisputeStatusScreen(
            disputeId: dispute.id,
            initialDispute: dispute,
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _error = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.openDispute',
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
              leadingText: 'Open',
              italicAccent: 'Dispute',
              subtitle: widget.project.title,
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                children: [
                  if (_error != null) ...[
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
                  ],
                  Text(
                    'SELECT PRIMARY REASON',
                    style: ModuleGTypography.sectionLabel(),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: ModuleGDisputeReason.values.map((reason) {
                      return ModuleGChip(
                        label: reason.label,
                        yellowSelected: _reason == reason,
                        onTap: () => setState(() => _reason = reason),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'EXPLAIN WHAT HAPPENED',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                      ),
                      ValueListenableBuilder<TextEditingValue>(
                        valueListenable: _descriptionCtrl,
                        builder: (_, val, __) => Text(
                          '${val.text.length}/5000',
                          style: ModuleGTypography.mono(fontSize: 10.5),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  TextField(
                    controller: _descriptionCtrl,
                    maxLines: 5,
                    maxLength: 5000,
                    decoration: InputDecoration(
                      hintText:
                          'Provide factual timeline details, agreed deliverables, and specific issues…',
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
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'EVIDENCE (OPTIONAL)',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                      ),
                      ModuleGPillButton(
                        label: _isUploading ? 'Uploading…' : '+ Attach File',
                        style: ModuleGButtonStyle.outline,
                        compact: true,
                        onPressed:
                            _isUploading ? null : _pickAndUploadEvidence,
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  if (_isUploading) ...[
                    LinearProgressIndicator(
                      value: _uploadProgress > 0 ? _uploadProgress : null,
                      color: ModuleGColors.ink,
                      backgroundColor: ModuleGColors.bgSecondary,
                    ),
                    const SizedBox(height: 8),
                  ],
                  if (_uploadedEvidence.isEmpty)
                    ModuleGCard(
                      padding: const EdgeInsets.all(12),
                      margin: EdgeInsets.zero,
                      child: Text(
                        'No evidence attached yet. Supported screenshots, PDFs, or footage help Operations review fairly.',
                        style: ModuleGTypography.metadata(),
                      ),
                    )
                  else
                    ..._uploadedEvidence.map(
                      (ev) => ModuleGCard(
                        padding: const EdgeInsets.all(11),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.verified_outlined,
                              size: 18,
                              color: ModuleGColors.success,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                ev.fileName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            const ModuleGTag(
                              label: 'Ready',
                              tone: ModuleGTagTone.mint,
                            ),
                          ],
                        ),
                      ),
                    ),
                  const SizedBox(height: 14),
                  ModuleGCard(
                    highlight: true,
                    margin: EdgeInsets.zero,
                    child: Text(
                      'CreatorConnect Operations may review your project deliverables, timeline history, dispute evidence, and associated escrow state to adjudicate this case.',
                      style: ModuleGTypography.body().copyWith(fontSize: 12.5),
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
                label: 'Submit Dispute Case',
                style: ModuleGButtonStyle.danger,
                fullWidth: true,
                isLoading: _isSubmitting,
                onPressed: (_isSubmitting || _isUploading) ? null : _submitDispute,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
