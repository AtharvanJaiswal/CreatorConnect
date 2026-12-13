import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../../domain/entities/portfolio_entities.dart';
import '../controllers/portfolio_controllers.dart';

/// F04 & F05: Direct Media Upload & Progress Wizard matching Module F UI specification.
class F04DirectMediaUploadScreen extends ConsumerStatefulWidget {
  const F04DirectMediaUploadScreen({super.key});

  @override
  ConsumerState<F04DirectMediaUploadScreen> createState() => _F04DirectMediaUploadScreenState();
}

class _F04DirectMediaUploadScreenState extends ConsumerState<F04DirectMediaUploadScreen> {
  final _formKey = GlobalKey<FormState>();
  final _titleController = TextEditingController();
  final _descriptionController = TextEditingController();

  Uint8List? _pickedBytes;
  String? _pickedFileName;
  int _pickedByteSize = 0;
  String _pickedMimeType = 'image/jpeg';
  MediaType _category = MediaType.image;
  ItemVisibility _visibility = ItemVisibility.public;
  String? _validationError;

  @override
  void dispose() {
    _titleController.dispose();
    _descriptionController.dispose();
    super.dispose();
  }

  MediaType _detectMediaType(String ext) {
    final e = ext.toLowerCase();
    if (['mp4', 'mov', 'quicktime'].contains(e)) return MediaType.video;
    if (['jpg', 'jpeg', 'png', 'webp'].contains(e)) return MediaType.image;
    if (['mp3', 'wav', 'aac'].contains(e)) return MediaType.audio;
    if (['pdf'].contains(e)) return MediaType.document;
    return MediaType.image;
  }

  String _detectMimeType(String ext) {
    switch (ext.toLowerCase()) {
      case 'mp4':
        return 'video/mp4';
      case 'mov':
        return 'video/quicktime';
      case 'jpg':
      case 'jpeg':
        return 'image/jpeg';
      case 'png':
        return 'image/png';
      case 'webp':
        return 'image/webp';
      case 'mp3':
        return 'audio/mpeg';
      case 'wav':
        return 'audio/wav';
      case 'aac':
        return 'audio/aac';
      case 'pdf':
        return 'application/pdf';
      default:
        return 'application/octet-stream';
    }
  }

  int _maxBytesFor(MediaType type) {
    switch (type) {
      case MediaType.image:
        return 10 * 1024 * 1024; // 10MB
      case MediaType.video:
        return 500 * 1024 * 1024; // 500MB
      case MediaType.audio:
        return 50 * 1024 * 1024; // 50MB
      case MediaType.document:
        return 25 * 1024 * 1024; // 25MB
    }
  }

  Future<void> _pickFile() async {
    setState(() => _validationError = null);
    try {
      final result = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'mp3', 'wav', 'aac', 'pdf'],
        withData: true,
      );

      if (result != null && result.files.isNotEmpty) {
        final file = result.files.first;
        final bytes = file.bytes;
        final name = file.name;
        final ext = file.extension ?? '';

        if (bytes == null || bytes.isEmpty) {
          setState(() => _validationError = 'Could not read file data. Please try another file.');
          return;
        }

        final detectedType = _detectMediaType(ext);
        final detectedMime = _detectMimeType(ext);
        final maxBytes = _maxBytesFor(detectedType);

        if (bytes.length > maxBytes) {
          final maxMb = (maxBytes / (1024 * 1024)).round();
          setState(() {
            _validationError = 'File exceeds maximum size of $maxMb MB for ${detectedType.value}';
          });
          return;
        }

        setState(() {
          _pickedBytes = bytes;
          _pickedFileName = name;
          _pickedByteSize = bytes.length;
          _category = detectedType;
          _pickedMimeType = detectedMime;
          if (_titleController.text.trim().isEmpty) {
            final baseName = name.contains('.') ? name.substring(0, name.lastIndexOf('.')) : name;
            _titleController.text = baseName.replaceAll('_', ' ').replaceAll('-', ' ');
          }
        });
      }
    } catch (e) {
      setState(
        () => _validationError = AppErrorHandler.friendlyMessage(
          e,
          context: ErrorUiContext.general,
          operation: 'portfolio.pickFile',
        ),
      );
    }
  }

  void _clearPickedFile() {
    setState(() {
      _pickedBytes = null;
      _pickedFileName = null;
      _pickedByteSize = 0;
      _validationError = null;
    });
  }

  Future<void> _startUpload() async {
    if (_pickedBytes == null) {
      setState(() => _validationError = 'Please select a media file to upload');
      return;
    }

    if (!_formKey.currentState!.validate()) return;

    final uploadNotifier = ref.read(directUploadProvider.notifier);
    final portfolioNotifier = ref.read(ownerPortfolioProvider.notifier);
    final repo = ref.read(portfolioRepositoryProvider);

    try {
      // Step 1 - 4: Upload and poll until ACTIVE
      final asset = await uploadNotifier.uploadAndProcessMedia(
        originalName: _pickedFileName!,
        mimeType: _pickedMimeType,
        bytes: _pickedBytes!,
        mediaType: _category,
      );

      // Step 5: Create Portfolio Item
      final itemDto = CreatePortfolioItemDto(
        title: _titleController.text.trim(),
        description: _descriptionController.text.trim().isNotEmpty ? _descriptionController.text.trim() : null,
        visibility: _visibility,
      );

      final created = await portfolioNotifier.createItem(itemDto);

      // Step 6: Attach Active Media Asset to Item
      await repo.attachMedia(created.id, mediaAssetId: asset.id);

      // Reload owner portfolio to show attached media
      await portfolioNotifier.loadPortfolio(forceRefresh: true);

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Media uploaded and attached to your portfolio!'),
            backgroundColor: AppColors.success,
          ),
        );
        Navigator.of(context).pop();
      }
    } catch (_) {
      // Error is stored in directUploadProvider state
    }
  }

  @override
  Widget build(BuildContext context) {
    final uploadState = ref.watch(directUploadProvider);
    final isProcessing = uploadState.isProcessing;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.backgroundPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_rounded, color: AppColors.textPrimary),
          onPressed: isProcessing ? null : () => Navigator.of(context).pop(),
        ),
        title: const Text(
          'Upload Media',
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w900,
            color: AppColors.textPrimary,
          ),
        ),
        centerTitle: true,
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Dropzone / File Picker or Selected File Box
                      if (_pickedBytes == null)
                        _buildPickerDropzone()
                      else
                        _buildPickedFilePreview(isProcessing),

                      if (_validationError != null) ...[
                        const SizedBox(height: 8),
                        Text(
                          _validationError!,
                          style: const TextStyle(fontSize: 11.5, color: AppColors.error, fontWeight: FontWeight.w700),
                        ),
                      ],

                      const SizedBox(height: 16),

                      // Upload Progress Section (F05)
                      if (uploadState.step != UploadStep.idle) ...[
                        _buildProgressSection(uploadState),
                        const SizedBox(height: 16),
                      ],

                      // Project Title
                      Row(
                        children: const [
                          Text(
                            'Project Title',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          SizedBox(width: 4),
                          Text('*', style: TextStyle(color: AppColors.error)),
                        ],
                      ),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _titleController,
                        enabled: !isProcessing,
                        maxLength: 160,
                        style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                        decoration: InputDecoration(
                          hintText: 'e.g. Holi Campaign Reel 2026',
                          hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          counterText: '',
                          filled: true,
                          fillColor: Colors.white,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.textPrimary, width: 2),
                          ),
                        ),
                        validator: (v) {
                          if (v == null || v.trim().isEmpty) {
                            return 'Please enter a project title';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 14),

                      // Media Category Chips
                      const Text(
                        'Media Category',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          _buildCategoryChip(MediaType.video, '🎞 Reel / Video'),
                          _buildCategoryChip(MediaType.image, '📸 Photo Series'),
                          _buildCategoryChip(MediaType.audio, '🎙 Audio'),
                          _buildCategoryChip(MediaType.document, '📄 Document'),
                        ],
                      ),
                      const SizedBox(height: 16),

                      // Visibility Selector
                      const Text(
                        'Visibility',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          _buildVisibilityChip(ItemVisibility.public, 'Public'),
                          const SizedBox(width: 8),
                          _buildVisibilityChip(ItemVisibility.unlisted, 'Unlisted'),
                          const SizedBox(width: 8),
                          _buildVisibilityChip(ItemVisibility.private, 'Private'),
                        ],
                      ),
                      const SizedBox(height: 16),

                      // Description
                      const Text(
                        'Description (optional)',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 6),
                      TextFormField(
                        controller: _descriptionController,
                        enabled: !isProcessing,
                        maxLines: 3,
                        maxLength: 5000,
                        style: const TextStyle(fontSize: 13, color: AppColors.textPrimary),
                        decoration: InputDecoration(
                          hintText: 'Add background, collaborators, or notes…',
                          hintStyle: const TextStyle(fontSize: 12, color: AppColors.textMuted),
                          counterText: '',
                          filled: true,
                          fillColor: Colors.white,
                          contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.border, width: 1.5),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: const BorderSide(color: AppColors.textPrimary, width: 2),
                          ),
                        ),
                      ),

                      const SizedBox(height: 24),
                    ],
                  ),
                ),
              ),
            ),

            // Bottom CTA
            Container(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: AppColors.border, width: 1)),
              ),
              child: SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton(
                  onPressed: isProcessing ? null : _startUpload,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.textPrimary,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                  ),
                  child: isProcessing
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                        )
                      : const Text(
                          'Start Upload',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900),
                        ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPickerDropzone() {
    return InkWell(
      onTap: _pickFile,
      borderRadius: BorderRadius.circular(22),
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(
            color: AppColors.border,
            width: 2,
            strokeAlign: BorderSide.strokeAlignInside,
          ),
        ),
        child: Column(
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: AppColors.backgroundSecondary,
                borderRadius: BorderRadius.circular(16),
              ),
              child: const Icon(
                Icons.file_upload_outlined,
                color: AppColors.textSecondary,
                size: 26,
              ),
            ),
            const SizedBox(height: 12),
            const Text(
              'Tap to pick from gallery or files',
              style: TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 4),
            const Text(
              'MP4 / MOV (max 500 MB) · JPG / PNG / WEBP (max 10 MB)\nMP3 / WAV (max 50 MB) · PDF (max 25 MB)',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 10.5,
                color: AppColors.textMuted,
                height: 1.4,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPickedFilePreview(bool isProcessing) {
    final sizeMb = (_pickedByteSize / (1024 * 1024)).toStringAsFixed(1);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border, width: 1.5),
      ),
      child: Row(
        children: [
          Container(
            width: 44,
            height: 44,
            decoration: BoxDecoration(
              color: AppColors.textPrimary,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(
              _category == MediaType.video
                  ? Icons.movie_outlined
                  : (_category == MediaType.image
                      ? Icons.image_outlined
                      : (_category == MediaType.audio ? Icons.mic_rounded : Icons.description_outlined)),
              color: Colors.white,
              size: 22,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _pickedFileName ?? 'Selected media',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '$sizeMb MB · ${_category.value}',
                  style: const TextStyle(fontSize: 10.5, color: AppColors.textMuted),
                ),
              ],
            ),
          ),
          if (!isProcessing)
            IconButton(
              icon: const Icon(Icons.close_rounded, color: AppColors.textMuted, size: 20),
              onPressed: _clearPickedFile,
            ),
        ],
      ),
    );
  }

  Widget _buildProgressSection(DirectUploadState uploadState) {
    final isErr = uploadState.isFailed;
    final isSuccess = uploadState.isSuccess;

    Color bg = Colors.white;
    Color border = AppColors.border;
    if (isErr) {
      bg = const Color(0xFFFDE8E6);
      border = AppColors.error.withValues(alpha: 0.3);
    } else if (isSuccess) {
      bg = AppColors.accentMint.withValues(alpha: 0.2);
      border = AppColors.success.withValues(alpha: 0.3);
    }

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: border, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  uploadState.stepDescription,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: isErr ? AppColors.error : (isSuccess ? AppColors.success : AppColors.textPrimary),
                  ),
                ),
              ),
              if (isErr)
                TextButton(
                  onPressed: _startUpload,
                  child: const Text('Retry', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800)),
                ),
            ],
          ),
          const SizedBox(height: 8),
          LinearProgressIndicator(
            value: isErr ? 1.0 : (isSuccess ? 1.0 : uploadState.progress),
            backgroundColor: AppColors.border,
            color: isErr ? AppColors.error : (isSuccess ? AppColors.success : AppColors.textPrimary),
            minHeight: 6,
            borderRadius: BorderRadius.circular(999),
          ),
        ],
      ),
    );
  }

  Widget _buildCategoryChip(MediaType cat, String label) {
    final isSelected = _category == cat;
    return InkWell(
      onTap: () => setState(() => _category = cat),
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.textPrimary : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: isSelected ? AppColors.textPrimary : AppColors.border,
            width: 1.2,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
            color: isSelected ? Colors.white : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }

  Widget _buildVisibilityChip(ItemVisibility vis, String label) {
    final isSelected = _visibility == vis;
    return InkWell(
      onTap: () => setState(() => _visibility = vis),
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
        decoration: BoxDecoration(
          color: isSelected ? AppColors.textPrimary : Colors.white,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: isSelected ? AppColors.textPrimary : AppColors.border,
            width: 1.2,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: isSelected ? FontWeight.w800 : FontWeight.w600,
            color: isSelected ? Colors.white : AppColors.textPrimary,
          ),
        ),
      ),
    );
  }
}
