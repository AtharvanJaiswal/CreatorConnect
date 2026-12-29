import 'dart:typed_data';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../portfolio/data/datasources/media_upload_remote_datasource.dart';
import '../../data/services/chat_media_service.dart';
import '../../domain/entities/chat_entities.dart';
import '../controllers/chat_controllers.dart';
import '../widgets/chat_pdf_viewer_view.dart';
import '../widgets/chat_video_player_view.dart';

/// SCR-E07: Full-screen WhatsApp-style Attachment Viewer
/// Renders actual content inline: pinch/double-tap zoomable images (+ swipeable
/// multi-image gallery), in-app video playback, scrollable PDF viewer, native
/// document opener for supported documents, and honest download / share actions.
class E07AttachmentViewerScreen extends ConsumerStatefulWidget {
  final MessageAttachment attachment;
  final List<MessageAttachment>? galleryAttachments;
  final int initialIndex;
  final String? sentBy;
  final String? timestamp;
  final String? conversationId;

  const E07AttachmentViewerScreen({
    super.key,
    required this.attachment,
    this.galleryAttachments,
    this.initialIndex = 0,
    this.sentBy,
    this.timestamp,
    this.conversationId,
  });

  @override
  ConsumerState<E07AttachmentViewerScreen> createState() =>
      _E07AttachmentViewerScreenState();
}

class _E07AttachmentViewerScreenState
    extends ConsumerState<E07AttachmentViewerScreen> {
  final ChatMediaService _mediaService = ChatMediaService();
  late final PageController _pageController;
  late List<MessageAttachment> _attachments;
  late int _currentIndex;

  bool _showOverlay = true;
  bool _isSaving = false;
  bool _isSharing = false;
  bool _isOpeningExternal = false;
  double? _downloadProgress;

  final Map<String, String> _resolvedUrls = {};
  final Map<String, bool> _isRefreshingUrl = {};
  final Map<String, String> _urlErrors = {};

  final Map<String, Uint8List> _cachedBytes = {};
  final Map<String, bool> _isLoadingDocument = {};
  final Map<String, double?> _documentProgress = {};
  final Map<String, String> _documentErrors = {};
  final Map<String, String> _savedLocalPaths = {};

  @override
  void initState() {
    super.initState();
    final gallery = widget.galleryAttachments;
    if (gallery != null && gallery.isNotEmpty) {
      _attachments = List<MessageAttachment>.from(gallery);
      _currentIndex = widget.initialIndex.clamp(0, _attachments.length - 1);
    } else {
      _attachments = [widget.attachment];
      _currentIndex = 0;
    }
    _pageController = PageController(initialPage: _currentIndex);

    WidgetsBinding.instance.addPostFrameCallback((_) {
      _prepareAttachment(_currentAttachment);
    });
  }

  @override
  void dispose() {
    _pageController.dispose();
    super.dispose();
  }

  MessageAttachment get _currentAttachment => _attachments[_currentIndex];

  String _effectiveUrlFor(MessageAttachment att) {
    final override = _resolvedUrls[att.id];
    if (override != null && override.isNotEmpty) return override;
    if (ChatMediaService.isValidHttpUrl(att.url)) return att.url;
    if (ChatMediaService.isValidHttpUrl(att.previewUrl)) return att.previewUrl!;
    if (ChatMediaService.isValidHttpUrl(att.thumbnailUrl)) {
      return att.thumbnailUrl!;
    }
    return '';
  }

  Future<void> _prepareAttachment(MessageAttachment att) async {
    final kind = ChatMediaService.classify(att);
    var url = _effectiveUrlFor(att);

    if (url.isEmpty &&
        widget.conversationId != null &&
        widget.conversationId!.isNotEmpty) {
      url = await _refreshAuthorizedUrl(att) ?? '';
    }

    if (!mounted) return;
    if (kind == ChatAttachmentKind.pdf ||
        kind == ChatAttachmentKind.supportedDocument) {
      if (!_cachedBytes.containsKey(att.id) && url.isNotEmpty) {
        await _fetchBytesForAttachment(att, forceRefreshOnExpiry: true);
      }
    }
  }

  Future<String?> _refreshAuthorizedUrl(MessageAttachment att) async {
    final convId = widget.conversationId;
    final assetId = att.mediaAssetId?.trim();
    if ((convId == null || convId.isEmpty) &&
        (assetId == null || assetId.isEmpty)) {
      if (mounted) {
        setState(() {
          _urlErrors[att.id] =
              'Unable to refresh authorization outside a conversation.';
        });
      }
      return null;
    }
    if (_isRefreshingUrl[att.id] == true) return _resolvedUrls[att.id];

    setState(() {
      _isRefreshingUrl[att.id] = true;
      _urlErrors.remove(att.id);
    });

    try {
      String? freshUrl;
      if (convId != null && convId.isNotEmpty) {
        final repo = ref.read(chatRepositoryProvider);
        freshUrl = await repo.getAttachmentDownloadUrl(
          conversationId: convId,
          attachmentId: att.id,
        );
      } else if (assetId != null && assetId.isNotEmpty) {
        final asset = await MediaUploadRemoteDataSource().getMediaAsset(assetId);
        freshUrl = asset.url ?? asset.previewUrl ?? asset.thumbnailUrl;
      }
      if (!mounted) return freshUrl;
      final resolved = freshUrl;
      if (resolved != null && resolved.isNotEmpty) {
        setState(() {
          _resolvedUrls[att.id] = resolved;
          _isRefreshingUrl[att.id] = false;
          _urlErrors.remove(att.id);
        });
        return resolved;
      }
      setState(() {
        _isRefreshingUrl[att.id] = false;
        _urlErrors[att.id] = 'This attachment link is no longer available.';
      });
      return null;
    } catch (e) {
      if (!mounted) return null;
      setState(() {
        _isRefreshingUrl[att.id] = false;
        _urlErrors[att.id] = e.toString().split('\n').first;
      });
      return null;
    }
  }

  Future<Uint8List?> _fetchBytesForAttachment(
    MessageAttachment att, {
    bool forceRefreshOnExpiry = true,
  }) async {
    if (_cachedBytes.containsKey(att.id)) {
      return _cachedBytes[att.id];
    }

    setState(() {
      _isLoadingDocument[att.id] = true;
      _documentErrors.remove(att.id);
      _documentProgress[att.id] = null;
    });

    try {
      var url = _effectiveUrlFor(att);
      if (url.isEmpty) {
        url = await _refreshAuthorizedUrl(att) ?? '';
      }
      if (url.isEmpty) {
        throw const ChatMediaHttpException(
          statusCode: 404,
          message: 'No authorized download URL available for this attachment.',
        );
      }

      try {
        final bytes = await _mediaService.downloadAuthorizedBytes(
          url,
          onProgress: (received, total) {
            if (!mounted) return;
            setState(() {
              final ratio = total > 0 ? (received / total).clamp(0.0, 1.0) : null;
              _documentProgress[att.id] = ratio;
              _downloadProgress = ratio;
            });
          },
        );
        if (!mounted) return bytes;
        setState(() {
          _cachedBytes[att.id] = bytes;
          _isLoadingDocument[att.id] = false;
          _documentProgress.remove(att.id);
        });
        return bytes;
      } on ChatMediaHttpException catch (e) {
        if (forceRefreshOnExpiry && e.isExpiredOrForbidden) {
          final freshUrl = await _refreshAuthorizedUrl(att);
          if (freshUrl != null && freshUrl.isNotEmpty) {
            final bytes = await _mediaService.downloadAuthorizedBytes(
              freshUrl,
              onProgress: (received, total) {
                if (!mounted) return;
                setState(() {
                  final ratio =
                      total > 0 ? (received / total).clamp(0.0, 1.0) : null;
                  _documentProgress[att.id] = ratio;
                  _downloadProgress = ratio;
                });
              },
            );
            if (!mounted) return bytes;
            setState(() {
              _cachedBytes[att.id] = bytes;
              _isLoadingDocument[att.id] = false;
              _documentProgress.remove(att.id);
            });
            return bytes;
          }
        }
        rethrow;
      }
    } catch (e) {
      if (!mounted) return null;
      setState(() {
        _isLoadingDocument[att.id] = false;
        _documentProgress.remove(att.id);
        _documentErrors[att.id] = e.toString().split('\n').first;
      });
      return null;
    }
  }

  Future<void> _handleSaveToDevice() async {
    if (_isSaving) return;
    final att = _currentAttachment;
    setState(() {
      _isSaving = true;
      _downloadProgress = null;
    });

    try {
      final bytes = await _fetchBytesForAttachment(att);
      if (bytes == null || bytes.isEmpty) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                _documentErrors[att.id] ??
                    'Could not download ${att.fileName}.',
              ),
              backgroundColor: AppColors.error,
            ),
          );
        }
        return;
      }

      final savedPath = await _mediaService.saveBytes(
        bytes: bytes,
        fileName: att.fileName,
        mimeType: att.mimeType,
      );
      if (!mounted) return;
      _savedLocalPaths[att.id] = savedPath;

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            kIsWeb
                ? 'Download started: ${att.fileName}'
                : 'Saved ${att.fileName}',
          ),
          backgroundColor: AppColors.success,
          action: !kIsWeb
              ? SnackBarAction(
                  label: 'Open',
                  textColor: Colors.white,
                  onPressed: () => _openFileAtPath(savedPath, att.mimeType),
                )
              : null,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Could not save file: ${e.toString().split('\n').first}',
          ),
          backgroundColor: AppColors.error,
        ),
      );
    } finally {
      if (mounted) {
        setState(() {
          _isSaving = false;
          _downloadProgress = null;
        });
      }
    }
  }

  Future<void> _handleShare() async {
    if (_isSharing) return;
    final att = _currentAttachment;
    setState(() => _isSharing = true);

    try {
      final bytes = await _fetchBytesForAttachment(att);
      if (bytes == null || bytes.isEmpty) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                _documentErrors[att.id] ??
                    'Could not download ${att.fileName} to share.',
              ),
              backgroundColor: AppColors.error,
            ),
          );
        }
        return;
      }

      await _mediaService.shareAttachment(
        bytes: bytes,
        fileName: att.fileName,
        mimeType: att.mimeType,
        savedPath: _savedLocalPaths[att.id],
        subject: att.fileName,
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Unable to share right now: ${e.toString().split('\n').first}',
          ),
          backgroundColor: AppColors.error,
        ),
      );
    } finally {
      if (mounted) setState(() => _isSharing = false);
    }
  }

  Future<void> _handleOpenDocumentExternally() async {
    if (_isOpeningExternal) return;
    final att = _currentAttachment;

    if (kIsWeb) {
      await _handleSaveToDevice();
      return;
    }

    setState(() => _isOpeningExternal = true);
    try {
      var savedPath = _savedLocalPaths[att.id];
      if (savedPath == null || savedPath.isEmpty) {
        final bytes = await _fetchBytesForAttachment(att);
        if (bytes == null || bytes.isEmpty) {
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(
                  _documentErrors[att.id] ?? 'Unable to download ${att.fileName}.',
                ),
                backgroundColor: AppColors.error,
              ),
            );
          }
          return;
        }
        savedPath = await _mediaService.saveBytes(
          bytes: bytes,
          fileName: att.fileName,
          mimeType: att.mimeType,
        );
        _savedLocalPaths[att.id] = savedPath;
      }

      await _openFileAtPath(savedPath, att.mimeType);
    } finally {
      if (mounted) setState(() => _isOpeningExternal = false);
    }
  }

  Future<void> _openFileAtPath(String path, String? mimeType) async {
    final result = await _mediaService.openLocalFile(path, mimeType: mimeType);
    if (!mounted) return;
    if (!result.opened) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            result.message ?? 'No compatible viewer app found on this device.',
          ),
          backgroundColor: AppColors.textPrimary,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final current = _currentAttachment;
    final kind = ChatMediaService.classify(current);
    final isImageGallery =
        kind == ChatAttachmentKind.image && _attachments.length > 1;
    final bgColor =
        kind == ChatAttachmentKind.pdf ? const Color(0xFF14171F) : const Color(0xFF0B0D12);

    return Scaffold(
      backgroundColor: bgColor,
      body: Stack(
        fit: StackFit.expand,
        children: [
          if (isImageGallery)
            PageView.builder(
              controller: _pageController,
              itemCount: _attachments.length,
              onPageChanged: (index) {
                setState(() => _currentIndex = index);
                _prepareAttachment(_attachments[index]);
              },
              itemBuilder: (context, index) {
                return _buildAttachmentBody(_attachments[index]);
              },
            )
          else
            _buildAttachmentBody(current),

          // Minimal auto-hiding top bar
          AnimatedPositioned(
            duration: const Duration(milliseconds: 200),
            top: _showOverlay ? 0 : -120,
            left: 0,
            right: 0,
            child: IgnorePointer(
              ignoring: !_showOverlay,
              child: Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [
                      Colors.black.withValues(alpha: 0.78),
                      Colors.black.withValues(alpha: 0.0),
                    ],
                  ),
                ),
                child: SafeArea(
                  bottom: false,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(6, 4, 8, 12),
                    child: Row(
                      children: [
                        IconButton(
                          icon: const Icon(
                            Icons.arrow_back_rounded,
                            color: Colors.white,
                          ),
                          tooltip: 'Back',
                          onPressed: () => Navigator.of(context).pop(),
                        ),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                current.fileName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w800,
                                  fontSize: 14.5,
                                ),
                              ),
                              if (widget.sentBy != null ||
                                  widget.timestamp != null ||
                                  isImageGallery)
                                Text(
                                  <String>[
                                    if (widget.sentBy != null &&
                                        widget.sentBy!.trim().isNotEmpty)
                                      widget.sentBy!.trim(),
                                    if (widget.timestamp != null &&
                                        widget.timestamp!.trim().isNotEmpty)
                                      widget.timestamp!.trim(),
                                    if (isImageGallery)
                                      '${_currentIndex + 1} / ${_attachments.length}',
                                  ].join(' • '),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: Colors.white70,
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w500,
                                  ),
                                ),
                            ],
                          ),
                        ),
                        if (_isSaving)
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 10),
                            child: SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.2,
                                value: _downloadProgress,
                                color: AppColors.primary,
                              ),
                            ),
                          )
                        else
                          IconButton(
                            icon: const Icon(
                              Icons.download_rounded,
                              color: Colors.white,
                            ),
                            tooltip: kIsWeb ? 'Download' : 'Save',
                            onPressed: _handleSaveToDevice,
                          ),
                        if (_isSharing)
                          const Padding(
                            padding: EdgeInsets.symmetric(horizontal: 10),
                            child: SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.2,
                                color: Colors.white,
                              ),
                            ),
                          )
                        else
                          IconButton(
                            icon: const Icon(
                              Icons.share_rounded,
                              color: Colors.white,
                            ),
                            tooltip: 'Share',
                            onPressed: _handleShare,
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAttachmentBody(MessageAttachment att) {
    final kind = ChatMediaService.classify(att);
    final url = _effectiveUrlFor(att);

    switch (kind) {
      case ChatAttachmentKind.image:
        return _ZoomableImageViewer(
          key: ValueKey('img_${att.id}_$url'),
          imageUrl: url,
          lowResUrl: ChatMediaService.isValidHttpUrl(att.thumbnailUrl)
              ? att.thumbnailUrl
              : (ChatMediaService.isValidHttpUrl(att.previewUrl)
                  ? att.previewUrl
                  : null),
          isRefreshing: _isRefreshingUrl[att.id] == true,
          errorMessage: _urlErrors[att.id],
          onTapOverlayToggle: () => setState(() => _showOverlay = !_showOverlay),
          onRefreshUrl: () => _refreshAuthorizedUrl(att),
        );

      case ChatAttachmentKind.video:
        if (_isRefreshingUrl[att.id] == true) {
          return const Center(
            child: CircularProgressIndicator(color: AppColors.primary),
          );
        }
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.only(top: 56),
            child: ChatVideoPlayerView(
              videoUrl: url,
              onTapSurface: () => setState(() => _showOverlay = !_showOverlay),
              onRequestRefreshUrl: () => _refreshAuthorizedUrl(att),
            ),
          ),
        );

      case ChatAttachmentKind.pdf:
        return _buildPdfBody(att);

      case ChatAttachmentKind.supportedDocument:
        return _buildDocumentActionBody(att, isSupported: true);

      case ChatAttachmentKind.unsupported:
      case ChatAttachmentKind.brief:
        return _buildDocumentActionBody(att, isSupported: false);
    }
  }

  Widget _buildPdfBody(MessageAttachment att) {
    final isLoading = _isLoadingDocument[att.id] == true;
    final bytes = _cachedBytes[att.id];
    final error = _documentErrors[att.id];

    if (isLoading) {
      return _buildDownloadProgressState(
        label: 'Opening PDF...',
        progress: _documentProgress[att.id],
      );
    }

    if (bytes == null) {
      return _buildErrorRetryState(
        icon: Icons.picture_as_pdf_rounded,
        message: error ?? 'Could not load this PDF document.',
        onRetry: () => _fetchBytesForAttachment(att, forceRefreshOnExpiry: true),
      );
    }

    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.only(top: 60),
        child: ChatPdfViewerView(
          pdfBytes: bytes,
          fileName: att.fileName,
          knownPageCount: att.pageCount,
          onTapSurface: () => setState(() => _showOverlay = !_showOverlay),
          onSaveRequested: _handleSaveToDevice,
          onOpenExternally: _handleOpenDocumentExternally,
        ),
      ),
    );
  }

  Widget _buildDocumentActionBody(
    MessageAttachment att, {
    required bool isSupported,
  }) {
    final isLoading = _isLoadingDocument[att.id] == true;
    final error = _documentErrors[att.id];
    final extBadge = ChatMediaService.resolvedExtension(att) ?? 'FILE';

    if (isLoading) {
      return _buildDownloadProgressState(
        label: 'Fetching ${att.fileName}...',
        progress: _documentProgress[att.id],
      );
    }

    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 96, 24, 32),
        child: Container(
          constraints: const BoxConstraints(maxWidth: 420),
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: const Color(0xFF171B24),
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: Colors.white12),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 72,
                height: 72,
                decoration: BoxDecoration(
                  color: AppColors.primary.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(
                    color: AppColors.primary.withValues(alpha: 0.45),
                  ),
                ),
                alignment: Alignment.center,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      isSupported
                          ? Icons.description_rounded
                          : Icons.insert_drive_file_rounded,
                      color: AppColors.primary,
                      size: 30,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      extBadge,
                      style: const TextStyle(
                        color: AppColors.primary,
                        fontSize: 10,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Text(
                att.fileName,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                <String>[
                  att.fileSize,
                  if (att.mimeType != null && att.mimeType!.isNotEmpty)
                    att.mimeType!,
                ].join(' • '),
                textAlign: TextAlign.center,
                style: const TextStyle(color: Colors.white60, fontSize: 12.5),
              ),
              const SizedBox(height: 12),
              Text(
                error ??
                    (isSupported
                        ? (kIsWeb
                            ? 'This document format cannot be rendered inside the web tab. Download it to view locally.'
                            : 'Open with your device document viewer or save a copy locally.')
                        : 'This file type cannot be previewed directly inside chat. You can download and save it instead.'),
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: error != null ? AppColors.error : Colors.white70,
                  fontSize: 13,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 20),
              if (error != null)
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: () =>
                        _fetchBytesForAttachment(att, forceRefreshOnExpiry: true),
                    icon: const Icon(Icons.refresh_rounded, size: 18),
                    label: const Text('Retry'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      padding: const EdgeInsets.symmetric(vertical: 13),
                    ),
                  ),
                )
              else ...[
                if (isSupported && !kIsWeb) ...[
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      onPressed:
                          _isOpeningExternal ? null : _handleOpenDocumentExternally,
                      icon: const Icon(Icons.open_in_new_rounded, size: 18),
                      label: Text(
                        _isOpeningExternal ? 'Opening...' : 'Open Document',
                      ),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        padding: const EdgeInsets.symmetric(vertical: 13),
                        textStyle: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                ],
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: _isSaving ? null : _handleSaveToDevice,
                    icon: const Icon(Icons.download_rounded, size: 18),
                    label: Text(_isSaving ? 'Downloading...' : 'Save to Device'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.white,
                      side: const BorderSide(color: Colors.white38),
                      padding: const EdgeInsets.symmetric(vertical: 13),
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildDownloadProgressState({
    required String label,
    double? progress,
  }) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          CircularProgressIndicator(
            value: progress,
            color: AppColors.primary,
          ),
          const SizedBox(height: 14),
          Text(
            progress != null
                ? '$label ${(progress * 100).round()}%'
                : label,
            style: const TextStyle(
              color: Colors.white70,
              fontSize: 13.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildErrorRetryState({
    required IconData icon,
    required String message,
    required VoidCallback onRetry,
  }) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 48, color: Colors.white54),
            const SizedBox(height: 12),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 14,
                fontWeight: FontWeight.w600,
              ),
            ),
            const SizedBox(height: 16),
            ElevatedButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh_rounded, size: 18),
              label: const Text('Retry'),
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ZoomableImageViewer extends StatefulWidget {
  final String imageUrl;
  final String? lowResUrl;
  final bool isRefreshing;
  final String? errorMessage;
  final VoidCallback onTapOverlayToggle;
  final Future<String?> Function() onRefreshUrl;

  const _ZoomableImageViewer({
    super.key,
    required this.imageUrl,
    this.lowResUrl,
    required this.isRefreshing,
    this.errorMessage,
    required this.onTapOverlayToggle,
    required this.onRefreshUrl,
  });

  @override
  State<_ZoomableImageViewer> createState() => _ZoomableImageViewerState();
}

class _ZoomableImageViewerState extends State<_ZoomableImageViewer> {
  final TransformationController _transformCtrl = TransformationController();
  TapDownDetails? _doubleTapDetails;
  bool _attemptedAutoRefresh = false;

  @override
  void dispose() {
    _transformCtrl.dispose();
    super.dispose();
  }

  void _handleDoubleTap() {
    final currentScale = _transformCtrl.value.getMaxScaleOnAxis();
    if (currentScale > 1.2) {
      _transformCtrl.value = Matrix4.identity();
      return;
    }
    final pos = _doubleTapDetails?.localPosition ?? Offset.zero;
    const zoom = 2.5;
    _transformCtrl.value = Matrix4.identity()
      ..translateByDouble(-pos.dx * (zoom - 1), -pos.dy * (zoom - 1), 0, 1)
      ..scaleByDouble(zoom, zoom, 1, 1);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.isRefreshing) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.primary),
      );
    }

    if (widget.imageUrl.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.broken_image_rounded,
                size: 52,
                color: Colors.white54,
              ),
              const SizedBox(height: 12),
              Text(
                widget.errorMessage ?? 'Image could not be loaded.',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 16),
              ElevatedButton.icon(
                onPressed: () {
                  _attemptedAutoRefresh = true;
                  widget.onRefreshUrl();
                },
                icon: const Icon(Icons.refresh_rounded, size: 18),
                label: const Text('Retry'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
      );
    }

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: widget.onTapOverlayToggle,
      onDoubleTapDown: (d) => _doubleTapDetails = d,
      onDoubleTap: _handleDoubleTap,
      child: InteractiveViewer(
        transformationController: _transformCtrl,
        minScale: 1.0,
        maxScale: 4.0,
        clipBehavior: Clip.none,
        child: Center(
          child: Image.network(
            widget.imageUrl,
            fit: BoxFit.contain,
            gaplessPlayback: true,
            loadingBuilder: (context, child, loadingProgress) {
              if (loadingProgress == null) return child;
              final expected = loadingProgress.expectedTotalBytes;
              final value = expected != null && expected > 0
                  ? loadingProgress.cumulativeBytesLoaded / expected
                  : null;
              return Stack(
                alignment: Alignment.center,
                children: [
                  if (widget.lowResUrl != null && widget.lowResUrl!.isNotEmpty)
                    Image.network(
                      widget.lowResUrl!,
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                    ),
                  CircularProgressIndicator(
                    value: value,
                    color: AppColors.primary,
                  ),
                ],
              );
            },
            errorBuilder: (context, error, stackTrace) {
              if (!_attemptedAutoRefresh) {
                _attemptedAutoRefresh = true;
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (mounted) {
                    widget.onRefreshUrl();
                  }
                });
                return const Center(
                  child: CircularProgressIndicator(color: AppColors.primary),
                );
              }
              return Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.broken_image_rounded,
                      size: 52,
                      color: Colors.white54,
                    ),
                    const SizedBox(height: 12),
                    Text(
                      widget.errorMessage ??
                          'Image link expired or could not be loaded.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 14,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 16),
                    ElevatedButton.icon(
                      onPressed: widget.onRefreshUrl,
                      icon: const Icon(Icons.refresh_rounded, size: 18),
                      label: const Text('Retry'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
