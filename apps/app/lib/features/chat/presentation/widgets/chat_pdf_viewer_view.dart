import 'dart:typed_data';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';

class ChatPdfViewerView extends StatelessWidget {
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

  String _formatByteSize(int bytes) {
    if (bytes <= 0) return '';
    if (bytes < 1024) return '$bytes B';
    final kb = bytes / 1024;
    if (kb < 1024) return '${kb.toStringAsFixed(1)} KB';
    return '${(kb / 1024).toStringAsFixed(2)} MB';
  }

  @override
  Widget build(BuildContext context) {
    final sizeLabel = _formatByteSize(pdfBytes.length);
    final pages = knownPageCount ?? 0;
    final metaParts = <String>[
      'PDF Document',
      if (pages > 0) '$pages ${pages == 1 ? 'page' : 'pages'}',
      if (sizeLabel.isNotEmpty) sizeLabel,
    ];

    return GestureDetector(
      behavior: HitTestBehavior.translucent,
      onTap: onTapSurface,
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(24, 36, 24, 36),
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
                  child: const Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.picture_as_pdf_rounded,
                        color: AppColors.primary,
                        size: 30,
                      ),
                      SizedBox(height: 2),
                      Text(
                        'PDF',
                        style: TextStyle(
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
                  fileName,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 16,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  metaParts.join(' • '),
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Colors.white60,
                    fontSize: 12.5,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  kIsWeb
                      ? 'Save or download this PDF to open it in your browser or system viewer.'
                      : 'Open this PDF using your device\'s native PDF viewer or save a local copy.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: Colors.white70,
                    fontSize: 13,
                    height: 1.4,
                  ),
                ),
                const SizedBox(height: 20),
                if (!kIsWeb && onOpenExternally != null) ...[
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      onPressed: onOpenExternally,
                      icon: const Icon(Icons.open_in_new_rounded, size: 18),
                      label: const Text('Open PDF'),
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
                if (onSaveRequested != null)
                  SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      onPressed: onSaveRequested,
                      icon: const Icon(Icons.download_rounded, size: 18),
                      label: Text(kIsWeb ? 'Download PDF' : 'Save Copy'),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: Colors.white,
                        side: const BorderSide(color: Colors.white38),
                        padding: const EdgeInsets.symmetric(vertical: 13),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
