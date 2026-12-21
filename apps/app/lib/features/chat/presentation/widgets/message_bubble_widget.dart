import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../data/services/chat_media_service.dart';
import '../../domain/entities/chat_entities.dart';

class MessageBubbleWidget extends StatelessWidget {
  final ChatMessage message;
  final VoidCallback? onLongPress;
  final ValueChanged<ChatMessage>? onRetry;
  final ValueChanged<MessageAttachment>? onOpenAttachment;
  final void Function(
    MessageAttachment attachment,
    List<MessageAttachment> gallery,
    int index,
  )? onOpenAttachmentGallery;
  final bool showAvatar;
  final bool showSenderName;
  final String? peerAvatar;
  final String? peerName;
  final bool isFirstInGroup;
  final bool isLastInGroup;

  const MessageBubbleWidget({
    super.key,
    required this.message,
    this.onLongPress,
    this.onRetry,
    this.onOpenAttachment,
    this.onOpenAttachmentGallery,
    this.showAvatar = true,
    this.showSenderName = true,
    this.peerAvatar,
    this.peerName,
    this.isFirstInGroup = true,
    this.isLastInGroup = true,
  });

  @override
  Widget build(BuildContext context) {
    final isMe = message.isMe;

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0.0, end: 1.0),
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOutCubic,
      builder: (context, value, child) {
        return Transform.translate(
          offset: Offset(0, 6 * (1.0 - value)),
          child: Opacity(
            opacity: value.clamp(0.0, 1.0),
            child: child,
          ),
        );
      },
      child: Padding(
        padding: EdgeInsets.only(
          left: 16,
          right: 16,
          top: isFirstInGroup ? 6 : 2,
          bottom: isLastInGroup ? 6 : 2,
        ),
        child: isMe ? _buildSentBubble(context) : _buildReceivedBubble(context),
      ),
    );
  }

  /// Sent Message (Current Logged-in User — RIGHT)
  Widget _buildSentBubble(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.end,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Flexible(
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxWidth: MediaQuery.of(context).size.width * 0.75,
            ),
            child: GestureDetector(
              onLongPress: onLongPress,
              child: Container(
                padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
                decoration: BoxDecoration(
                  color: AppColors.primary, // #FFD64A
                  borderRadius: BorderRadius.only(
                    topLeft: const Radius.circular(18),
                    topRight: Radius.circular(isFirstInGroup ? 18 : 6),
                    bottomLeft: const Radius.circular(18),
                    bottomRight: Radius.circular(isLastInGroup ? 4 : 6),
                  ),
                  border: Border.all(
                    color: const Color(0xFFE5BE32),
                    width: 1,
                  ),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withOpacity(0.04),
                      blurRadius: 4,
                      offset: const Offset(0, 1),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    // Attachment Preview (single or multiple)
                    if (message.attachments.isNotEmpty) ...[
                      _buildAttachmentsList(context, message.attachments),
                      const SizedBox(height: 6),
                    ] else if (message.attachment != null) ...[
                      _buildAttachmentsList(context, [message.attachment!]),
                      const SizedBox(height: 6),
                    ],

                    // Text Content
                    if (message.text.isNotEmpty || message.isDeleted)
                      Text(
                        message.displayText,
                        style: TextStyle(
                          fontSize: 14,
                          height: 1.4,
                          fontStyle: message.isDeleted ? FontStyle.italic : FontStyle.normal,
                          fontWeight: message.isDeleted ? FontWeight.w400 : FontWeight.w500,
                          color: message.isDeleted ? AppColors.textPrimary.withOpacity(0.6) : AppColors.textPrimary,
                        ),
                      ),

                    const SizedBox(height: 4),

                    // Timestamp & Read Receipt Tick marks
                    Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (message.isEdited &&
                            message.status != MessageStatus.edited &&
                            !message.isDeleted) ...[
                          Text(
                            'edited • ',
                            style: TextStyle(
                              fontSize: 9.5,
                              fontWeight: FontWeight.w500,
                              color: AppColors.textPrimary.withOpacity(0.65),
                            ),
                          ),
                        ],
                        Text(
                          _formatTime(message.timestamp),
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w500,
                            color: AppColors.textPrimary.withOpacity(0.7),
                          ),
                        ),
                        const SizedBox(width: 4),
                        _buildReceiptTicks(message.status),
                      ],
                    ),
                    if (message.sendError != null &&
                        (message.status == MessageStatus.pending ||
                            message.status == MessageStatus.failed)) ...[
                      const SizedBox(height: 4),
                      GestureDetector(
                        onTap: () => onRetry?.call(message),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.refresh_rounded,
                              size: 12,
                              color: AppColors.error,
                            ),
                            const SizedBox(width: 3),
                            Text(
                              'Not sent • Tap to retry',
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w700,
                                color: AppColors.error,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  /// Received Message (Other Participant — LEFT)
  Widget _buildReceivedBubble(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.start,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        // Avatar on the left alongside bubble group
        if (showAvatar)
          Padding(
            padding: const EdgeInsets.only(bottom: 2),
            child: CircleAvatar(
              radius: 14,
              backgroundColor: AppColors.backgroundSecondary,
              backgroundImage: safeNetworkImage(peerAvatar ?? message.senderAvatar),
              child: safeNetworkImage(peerAvatar ?? message.senderAvatar) == null
                  ? Text(
                      (peerName ?? message.senderName).isNotEmpty
                          ? (peerName ?? message.senderName)[0].toUpperCase()
                          : '?',
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    )
                  : null,
            ),
          )
        else
          const SizedBox(width: 28), // Maintain indentation for consecutive messages
        const SizedBox(width: 8),

        // Bubble Column with Sender Name above
        Flexible(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              if (showSenderName)
                Padding(
                  padding: const EdgeInsets.only(left: 4, bottom: 4),
                  child: Text(
                    peerName ?? message.senderName,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ),
              ConstrainedBox(
                constraints: BoxConstraints(
                  maxWidth: MediaQuery.of(context).size.width * 0.75,
                ),
                child: GestureDetector(
                  onLongPress: onLongPress,
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(14, 10, 14, 8),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.only(
                        topLeft: Radius.circular(isFirstInGroup ? 18 : 6),
                        topRight: const Radius.circular(18),
                        bottomRight: const Radius.circular(18),
                        bottomLeft: Radius.circular(isLastInGroup ? 4 : 6),
                      ),
                      border: Border.all(
                        color: AppColors.border,
                        width: 1,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withOpacity(0.03),
                          blurRadius: 4,
                          offset: const Offset(0, 1),
                        ),
                      ],
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        // Attachment Preview (single or multiple)
                        if (message.attachments.isNotEmpty) ...[
                          _buildAttachmentsList(context, message.attachments),
                          const SizedBox(height: 6),
                        ] else if (message.attachment != null) ...[
                          _buildAttachmentsList(context, [message.attachment!]),
                          const SizedBox(height: 6),
                        ],

                        // Text Content
                        if (message.text.isNotEmpty || message.isDeleted)
                          Text(
                            message.displayText,
                            style: TextStyle(
                              fontSize: 14,
                              height: 1.4,
                              fontStyle: message.isDeleted ? FontStyle.italic : FontStyle.normal,
                              fontWeight: message.isDeleted ? FontWeight.w400 : FontWeight.w500,
                              color: message.isDeleted ? AppColors.textSecondary : AppColors.textPrimary,
                            ),
                          ),

                        // Anti-circumvention notice badge
                        if (message.isSecurityShielded) ...[
                          const SizedBox(height: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                            decoration: BoxDecoration(
                              color: AppColors.backgroundSecondary,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: const Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.shield_outlined, size: 12, color: AppColors.warning),
                                SizedBox(width: 4),
                                Text(
                                  'Contact shielded until request accepted',
                                  style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.warning,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],

                        const SizedBox(height: 4),

                        // Timestamp
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (message.isEdited && !message.isDeleted) ...[
                              const Text(
                                'edited • ',
                                style: TextStyle(
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w500,
                                  color: AppColors.textMuted,
                                ),
                              ),
                            ],
                            Text(
                              _formatTime(message.timestamp),
                              style: const TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w500,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  void _triggerOpen(
    MessageAttachment att, {
    List<MessageAttachment>? gallery,
    int index = 0,
  }) {
    if (gallery != null && onOpenAttachmentGallery != null) {
      onOpenAttachmentGallery!(att, gallery, index);
      return;
    }
    onOpenAttachment?.call(att);
  }

  Widget _buildAttachmentsList(
    BuildContext context,
    List<MessageAttachment> items,
  ) {
    final images = items
        .where((a) => ChatMediaService.classify(a) == ChatAttachmentKind.image)
        .toList();
    final others = items
        .where((a) => ChatMediaService.classify(a) != ChatAttachmentKind.image)
        .toList();

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (images.length > 1) ...[
          _buildImageGrid(context, images),
          if (others.isNotEmpty) const SizedBox(height: 6),
        ] else if (images.length == 1) ...[
          _buildAttachmentPreview(context, images.first, gallery: images, index: 0),
          if (others.isNotEmpty) const SizedBox(height: 6),
        ],
        for (var i = 0; i < others.length; i++) ...[
          _buildAttachmentPreview(context, others[i]),
          if (i < others.length - 1) const SizedBox(height: 6),
        ],
      ],
    );
  }

  Widget _buildImageGrid(
    BuildContext context,
    List<MessageAttachment> images,
  ) {
    final visibleCount = images.length > 4 ? 4 : images.length;
    final overflowCount = images.length > 4 ? images.length - 4 : 0;

    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      padding: EdgeInsets.zero,
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 4,
        mainAxisSpacing: 4,
        childAspectRatio: 1,
      ),
      itemCount: visibleCount,
      itemBuilder: (context, idx) {
        final att = images[idx];
        final isLastOverflow = idx == 3 && overflowCount > 0;
        return ClipRRect(
          borderRadius: BorderRadius.circular(10),
          child: InkWell(
            onTap: () => _triggerOpen(att, gallery: images, index: idx),
            child: Stack(
              fit: StackFit.expand,
              children: [
                _buildImageThumbnailContent(att),
                if (isLastOverflow)
                  Container(
                    color: Colors.black.withValues(alpha: 0.56),
                    alignment: Alignment.center,
                    child: Text(
                      '+$overflowCount',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 20,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }

  String _bestThumbUrl(MessageAttachment att) {
    if (ChatMediaService.isValidHttpUrl(att.thumbnailUrl)) {
      return att.thumbnailUrl!;
    }
    if (ChatMediaService.isValidHttpUrl(att.previewUrl)) {
      return att.previewUrl!;
    }
    if (ChatMediaService.isValidHttpUrl(att.url)) {
      return att.url;
    }
    return '';
  }

  Widget _buildImageThumbnailContent(MessageAttachment att) {
    final thumbUrl = _bestThumbUrl(att);
    final isUploading = att.processingStage == AttachmentProcessingStage.uploading ||
        att.processingStage == AttachmentProcessingStage.scanning ||
        att.processingStage == AttachmentProcessingStage.processing;
    final isFailed = att.processingStage == AttachmentProcessingStage.failed ||
        att.processingStage == AttachmentProcessingStage.rejected;

    return Container(
      color: AppColors.backgroundSecondary,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (thumbUrl.isNotEmpty)
            Image.network(
              thumbUrl,
              fit: BoxFit.cover,
              gaplessPlayback: true,
              loadingBuilder: (context, child, loadingProgress) {
                if (loadingProgress == null) return child;
                return const Center(
                  child: SizedBox(
                    width: 22,
                    height: 22,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: AppColors.textPrimary,
                    ),
                  ),
                );
              },
              errorBuilder: (context, error, stackTrace) {
                return _buildImageFallback(att, isFailed: true);
              },
            )
          else
            _buildImageFallback(att, isFailed: isFailed),
          if (isUploading)
            Container(
              color: Colors.black.withValues(alpha: 0.35),
              alignment: Alignment.center,
              child: const SizedBox(
                width: 24,
                height: 24,
                child: CircularProgressIndicator(
                  strokeWidth: 2.4,
                  color: AppColors.primary,
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildImageFallback(MessageAttachment att, {required bool isFailed}) {
    return Container(
      color: AppColors.backgroundSecondary,
      padding: const EdgeInsets.all(10),
      alignment: Alignment.center,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            isFailed ? Icons.broken_image_rounded : Icons.image_outlined,
            size: 28,
            color: isFailed ? AppColors.error : AppColors.textMuted,
          ),
          const SizedBox(height: 4),
          Text(
            isFailed ? 'Tap to reload photo' : att.fileName,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildAttachmentPreview(
    BuildContext context,
    MessageAttachment att, {
    List<MessageAttachment>? gallery,
    int index = 0,
  }) {
    final kind = ChatMediaService.classify(att);

    if (kind == ChatAttachmentKind.image) {
      final hasDims =
          att.width != null &&
          att.height != null &&
          att.width! > 0 &&
          att.height! > 0;
      final ratio = hasDims
          ? (att.width! / att.height!).clamp(0.75, 1.85).toDouble()
          : 1.45;

      return InkWell(
        onTap: () => _triggerOpen(att, gallery: gallery, index: index),
        borderRadius: BorderRadius.circular(12),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: AspectRatio(
            aspectRatio: ratio,
            child: _buildImageThumbnailContent(att),
          ),
        ),
      );
    }

    if (kind == ChatAttachmentKind.video) {
      final thumbUrl = _bestThumbUrl(att);
      final durationText = ChatMediaService.formatDurationMs(att.durationMs);
      final showRealThumb =
          ChatMediaService.isValidHttpUrl(att.thumbnailUrl) ||
          ChatMediaService.isValidHttpUrl(att.previewUrl);

      return InkWell(
        onTap: () => _triggerOpen(att),
        borderRadius: BorderRadius.circular(12),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: Container(
            height: 164,
            width: double.infinity,
            color: const Color(0xFF14171F),
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (showRealThumb && thumbUrl.isNotEmpty)
                  Image.network(
                    thumbUrl,
                    fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                  ),
                Container(
                  color: Colors.black.withValues(alpha: showRealThumb ? 0.28 : 0.08),
                ),
                Center(
                  child: Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(
                      color: Colors.black.withValues(alpha: 0.65),
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white60, width: 1.5),
                    ),
                    child: const Icon(
                      Icons.play_arrow_rounded,
                      color: Colors.white,
                      size: 30,
                    ),
                  ),
                ),
                Positioned(
                  left: 10,
                  right: 10,
                  bottom: 8,
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          att.fileName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 7,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.68),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          durationText.isNotEmpty
                              ? '$durationText • ${att.fileSize}'
                              : att.fileSize,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                          ),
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

    if (kind == ChatAttachmentKind.pdf ||
        kind == ChatAttachmentKind.supportedDocument ||
        kind == ChatAttachmentKind.unsupported) {
      final isPdf = kind == ChatAttachmentKind.pdf;
      final badgeColor = isPdf ? AppColors.error : AppColors.primaryDark;
      final extBadge = ChatMediaService.resolvedExtension(att) ?? 'FILE';

      return InkWell(
        onTap: () => _triggerOpen(att),
        borderRadius: BorderRadius.circular(12),
        child: Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: AppColors.border),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: badgeColor.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(9),
                ),
                alignment: Alignment.center,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      isPdf
                          ? Icons.picture_as_pdf_rounded
                          : Icons.description_rounded,
                      color: badgeColor,
                      size: 18,
                    ),
                    Text(
                      extBadge,
                      maxLines: 1,
                      style: TextStyle(
                        fontSize: 8,
                        fontWeight: FontWeight.w900,
                        color: badgeColor,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      att.fileName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 13,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${att.fileSize}${att.pageCount != null ? ' • ${att.pageCount} Pages' : ''}',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(
                Icons.open_in_new_rounded,
                size: 18,
                color: AppColors.textPrimary,
              ),
            ],
          ),
        ),
      );
    }

    // Collaboration Brief reference link card
    return InkWell(
      onTap: () => _triggerOpen(att),
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(
          color: AppColors.backgroundSecondary,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.border),
        ),
        child: Row(
          children: [
            const Icon(Icons.link_rounded, size: 20, color: AppColors.textPrimary),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                att.fileName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildReceiptTicks(MessageStatus status) {
    switch (status) {
      case MessageStatus.pending:
        return const Icon(Icons.access_time_rounded, size: 12, color: AppColors.textPrimary);
      case MessageStatus.failed:
        return const Icon(Icons.error_outline_rounded, size: 13, color: AppColors.error);
      case MessageStatus.sent:
        return const Icon(Icons.check_rounded, size: 13, color: AppColors.textPrimary);
      case MessageStatus.delivered:
        return const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.done_all_rounded, size: 14, color: AppColors.textSecondary),
          ],
        );
      case MessageStatus.read:
        return const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(Icons.done_all_rounded, size: 14, color: Color(0xFF0284C7)),
          ],
        );
      case MessageStatus.edited:
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text('edited • ', style: TextStyle(fontSize: 9, color: AppColors.textPrimary.withOpacity(0.6))),
            const Icon(Icons.done_all_rounded, size: 14, color: Color(0xFF0284C7)),
          ],
        );
      case MessageStatus.deleted:
        return const SizedBox.shrink();
    }
  }

  String _formatTime(DateTime dt) {
    final hour = dt.hour > 12 ? dt.hour - 12 : (dt.hour == 0 ? 12 : dt.hour);
    final minute = dt.minute.toString().padLeft(2, '0');
    final period = dt.hour >= 12 ? 'PM' : 'AM';
    return '$hour:$minute $period';
  }
}
