import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:pdfrx/pdfrx.dart';
import '../../../../core/theme/app_colors.dart';

class ChatPdfViewerView extends StatefulWidget {
  final Uint8List pdfBytes;
  final String fileName;
  final int? knownPageCount;
  final VoidCallback? onTapSurface;
  final VoidCallback? onSaveRequested;
  final Future<void> Function()? onOpenExternally;

  const ChatPdfViewerView({
    super.key,
    required this.pdfBytes,
    required this.fileName,
    this.knownPageCount,
    this.onTapSurface,
    this.onSaveRequested,
    this.onOpenExternally,
  });

  @override
  State<ChatPdfViewerView> createState() => _ChatPdfViewerViewState();
}

class _ChatPdfViewerViewState extends State<ChatPdfViewerView> {
  final PdfViewerController _controller = PdfViewerController();
  int _currentPage = 1;
  int _totalPages = 0;

  @override
  void initState() {
    super.initState();
    _totalPages = widget.knownPageCount ?? 0;
  }

  @override
  Widget build(BuildContext context) {
    final total = _totalPages > 0 ? _totalPages : (widget.knownPageCount ?? 0);

    return Stack(
      children: [
        PdfViewer.data(
          widget.pdfBytes,
          sourceName: widget.fileName,
          controller: _controller,
          params: PdfViewerParams(
            backgroundColor: const Color(0xFF14171F),
            margin: 10,
            useAlternativeFitScaleAsMinScale: false,
            onViewerReady: (document, controller) {
              if (!mounted) return;
              setState(() {
                _totalPages = document.pages.length;
                _currentPage = controller.pageNumber ?? 1;
              });
            },
            onPageChanged: (pageNumber) {
              if (!mounted || pageNumber == null) return;
              setState(() => _currentPage = pageNumber);
            },
            onGeneralTap: (context, controller, details) {
              widget.onTapSurface?.call();
              return false;
            },
            loadingBannerBuilder: (context, bytesDownloaded, totalBytes) {
              return const Center(
                child: CircularProgressIndicator(color: AppColors.primary),
              );
            },
            errorBannerBuilder: (context, error, stackTrace, documentRef) {
              return Center(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: const Color(0xFF1D222D),
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.picture_as_pdf_rounded,
                          color: Colors.white70,
                          size: 42,
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'Could not render this PDF inside the previewer.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 14),
                        Wrap(
                          spacing: 10,
                          runSpacing: 8,
                          alignment: WrapAlignment.center,
                          children: [
                            if (widget.onOpenExternally != null)
                              ElevatedButton.icon(
                                onPressed: widget.onOpenExternally,
                                icon: const Icon(Icons.open_in_new_rounded, size: 18),
                                label: const Text('Open Externally'),
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: AppColors.primary,
                                  foregroundColor: AppColors.textPrimary,
                                ),
                              ),
                            if (widget.onSaveRequested != null)
                              OutlinedButton.icon(
                                onPressed: widget.onSaveRequested,
                                icon: const Icon(Icons.download_rounded, size: 18),
                                label: const Text('Save Copy'),
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: Colors.white,
                                  side: const BorderSide(color: Colors.white38),
                                ),
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        if (total > 0)
          Positioned(
            bottom: 18,
            left: 0,
            right: 0,
            child: IgnorePointer(
              child: Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.72),
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: Colors.white12),
                  ),
                  child: Text(
                    'Page $_currentPage of $total',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}
