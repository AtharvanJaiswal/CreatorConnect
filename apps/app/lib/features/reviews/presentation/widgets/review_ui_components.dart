import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../data/datasources/reviews_remote_datasource.dart';
import '../../domain/entities/review_entities.dart';
import '../controllers/reviews_controllers.dart';

class ReviewPalette {
  ReviewPalette._();

  static const Color bg = AppColors.backgroundPrimary;
  static const Color bgSecondary = AppColors.backgroundSecondary;
  static const Color surface = AppColors.surface;
  static const Color primary = AppColors.primary;
  static const Color primaryHover = AppColors.primaryPressed;
  static const Color ink = Color(0xFF161311);
  static const Color inkSoft = Color(0xFF2E2925);
  static const Color textSecondary = Color(0xFF6B635A);
  static const Color textMuted = Color(0xFF9A9187);
  static const Color border = AppColors.border;
  static const Color divider = AppColors.divider;
  static const Color success = Color(0xFF1F8A59);
  static const Color successBg = Color(0xFFEAF6F0);
  static const Color warning = Color(0xFFA86F0A);
  static const Color warningBg = Color(0xFFFCF4E3);
  static const Color error = Color(0xFFC94236);
  static const Color errorBg = Color(0xFFFCECEB);
  static const Color lavenderSoft = Color(0xFFF5F2FD);
  static const Color lavenderInk = Color(0xFF4B3985);
  static const Color starActive = Color(0xFFF2B000);
  static const Color starInactive = Color(0xFFE1D9CE);
}

String formatReviewDate(DateTime dt) {
  final local = dt.toLocal();
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  return '${months[local.month - 1]} ${local.day.toString().padLeft(2, '0')}, ${local.year}';
}

String _initialsFor(String name) {
  final parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first[0].toUpperCase();
  return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
}

class ReviewAvatar extends StatelessWidget {
  final String? url;
  final String name;
  final double size;

  const ReviewAvatar({
    super.key,
    required this.url,
    required this.name,
    this.size = 42,
  });

  @override
  Widget build(BuildContext context) {
    final hasName = name.trim().isNotEmpty;
    final fallback = Container(
      width: size,
      height: size,
      color: ReviewPalette.bgSecondary,
      alignment: Alignment.center,
      child: hasName
          ? Text(
              _initialsFor(name),
              style: TextStyle(
                fontSize: size * 0.36,
                fontWeight: FontWeight.w800,
                color: ReviewPalette.ink,
              ),
            )
          : Icon(
              Icons.person_rounded,
              size: (size * 0.5).clamp(14.0, 26.0),
              color: ReviewPalette.ink,
            ),
    );

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        border: Border.all(color: ReviewPalette.border, width: 1.2),
      ),
      child: ClipOval(
        child: (url != null && url!.trim().isNotEmpty)
            ? SafeImage(
                url: url,
                width: size,
                height: size,
                fit: BoxFit.cover,
                errorWidget: fallback,
              )
            : fallback,
      ),
    );
  }
}

class StarRatingRow extends StatelessWidget {
  final int rating;
  final double size;

  const StarRatingRow({
    super.key,
    required this.rating,
    this.size = 15,
  });

  @override
  Widget build(BuildContext context) {
    final clamped = rating.clamp(0, 5);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: List.generate(
        5,
        (i) => Icon(
          i < clamped ? Icons.star_rounded : Icons.star_border_rounded,
          size: size,
          color: i < clamped
              ? ReviewPalette.starActive
              : ReviewPalette.starInactive,
        ),
      ),
    );
  }
}

class ReviewStatusPill extends StatelessWidget {
  final String label;
  final Color bgColor;
  final Color fgColor;
  final IconData? icon;

  const ReviewStatusPill({
    super.key,
    required this.label,
    required this.bgColor,
    required this.fgColor,
    this.icon,
  });

  factory ReviewStatusPill.forReviewStatus(ReviewStatus status) {
    switch (status) {
      case ReviewStatus.published:
        return const ReviewStatusPill(
          label: 'Published',
          bgColor: ReviewPalette.successBg,
          fgColor: ReviewPalette.success,
          icon: Icons.verified_rounded,
        );
      case ReviewStatus.flagged:
        return const ReviewStatusPill(
          label: 'Under review',
          bgColor: ReviewPalette.warningBg,
          fgColor: ReviewPalette.warning,
          icon: Icons.flag_outlined,
        );
      case ReviewStatus.hidden:
      case ReviewStatus.removed:
        return const ReviewStatusPill(
          label: 'Moderation locked',
          bgColor: ReviewPalette.lavenderSoft,
          fgColor: ReviewPalette.lavenderInk,
          icon: Icons.lock_outline_rounded,
        );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: bgColor,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: fgColor),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w700,
              color: fgColor,
            ),
          ),
        ],
      ),
    );
  }
}

class ReviewsLoadingSkeleton extends StatefulWidget {
  final int cardCount;
  const ReviewsLoadingSkeleton({super.key, this.cardCount = 3});

  @override
  State<ReviewsLoadingSkeleton> createState() => _ReviewsLoadingSkeletonState();
}

class _ReviewsLoadingSkeletonState extends State<ReviewsLoadingSkeleton>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1100),
    )..repeat(reverse: true);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final alpha = 0.45 + (_controller.value * 0.4);
        final barColor = ReviewPalette.border.withValues(alpha: alpha);
        return Column(
          children: List.generate(
            widget.cardCount,
            (i) => Container(
              width: double.infinity,
              margin: const EdgeInsets.only(bottom: 12),
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: ReviewPalette.surface,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: ReviewPalette.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: barColor,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              height: 12,
                              width: 140,
                              decoration: BoxDecoration(
                                color: barColor,
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                            const SizedBox(height: 6),
                            Container(
                              height: 9,
                              width: 90,
                              decoration: BoxDecoration(
                                color: barColor,
                                borderRadius: BorderRadius.circular(999),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Container(
                    height: 10,
                    width: double.infinity,
                    decoration: BoxDecoration(
                      color: barColor,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  const SizedBox(height: 7),
                  Container(
                    height: 10,
                    width: 210,
                    decoration: BoxDecoration(
                      color: barColor,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

class ReviewsEmptyState extends StatelessWidget {
  final String title;
  final String subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  const ReviewsEmptyState({
    super.key,
    required this.title,
    required this.subtitle,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 28),
      decoration: BoxDecoration(
        color: ReviewPalette.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: ReviewPalette.border),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: ReviewPalette.bgSecondary,
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Icon(
              Icons.star_rounded,
              color: AppColors.accentGold,
              size: 26,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: AppTypography.headingMedium().copyWith(fontSize: 16),
          ),
          const SizedBox(height: 6),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              color: ReviewPalette.textSecondary,
              height: 1.45,
            ),
          ),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            ElevatedButton(
              onPressed: onAction,
              style: ElevatedButton.styleFrom(
                backgroundColor: ReviewPalette.primary,
                foregroundColor: ReviewPalette.ink,
                elevation: 0,
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 11),
              ),
              child: Text(
                actionLabel!,
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class ReviewsErrorState extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const ReviewsErrorState({
    super.key,
    required this.message,
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 26),
      decoration: BoxDecoration(
        color: ReviewPalette.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: ReviewPalette.border),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 46,
            height: 46,
            decoration: BoxDecoration(
              color: ReviewPalette.errorBg,
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Icon(
              Icons.error_outline_rounded,
              color: ReviewPalette.error,
              size: 24,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            "Couldn't load reviews",
            textAlign: TextAlign.center,
            style: AppTypography.headingMedium().copyWith(fontSize: 16),
          ),
          const SizedBox(height: 6),
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              color: ReviewPalette.textSecondary,
              height: 1.45,
            ),
          ),
          const SizedBox(height: 16),
          OutlinedButton(
            onPressed: onRetry,
            style: OutlinedButton.styleFrom(
              foregroundColor: ReviewPalette.ink,
              side: const BorderSide(color: ReviewPalette.border, width: 1.4),
              shape: const StadiumBorder(),
              padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 10),
            ),
            child: const Text(
              'Retry',
              style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
            ),
          ),
        ],
      ),
    );
  }
}

class ReviewsOfflineBanner extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const ReviewsOfflineBanner({
    super.key,
    this.message = 'Offline — showing cached reviews',
    required this.onRetry,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: ReviewPalette.warningBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: ReviewPalette.warning.withValues(alpha: 0.25),
        ),
      ),
      child: Row(
        children: [
          const Icon(
            Icons.wifi_off_rounded,
            size: 16,
            color: ReviewPalette.warning,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: ReviewPalette.warning,
              ),
            ),
          ),
          TextButton(
            onPressed: onRetry,
            style: TextButton.styleFrom(
              minimumSize: Size.zero,
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
            child: const Text(
              'Retry',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w800,
                color: ReviewPalette.warning,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class Dlg76ReviewSentSheet {
  Dlg76ReviewSentSheet._();

  static Future<void> show(
    BuildContext context, {
    required String counterpartyName,
    required bool isEdit,
    VoidCallback? onDone,
  }) {
    return showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => SafeArea(
        top: false,
        child: Container(
          decoration: const BoxDecoration(
            color: ReviewPalette.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
          ),
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: ReviewPalette.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: ReviewPalette.successBg,
                  borderRadius: BorderRadius.circular(13),
                ),
                child: const Icon(
                  Icons.check_rounded,
                  color: ReviewPalette.success,
                  size: 24,
                ),
              ),
              const SizedBox(height: 14),
              Text(
                isEdit ? 'Review updated' : 'Review sent',
                style: AppTypography.headingMedium().copyWith(fontSize: 19),
              ),
              const SizedBox(height: 6),
              Text(
                isEdit
                    ? 'Your updated feedback for $counterpartyName has been saved.'
                    : 'Thanks for keeping CreatorConnect honest. Your review for $counterpartyName is now published.',
                style: const TextStyle(
                  fontSize: 13.5,
                  color: ReviewPalette.textSecondary,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: ReviewPalette.lavenderSoft,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: ReviewPalette.lavenderInk.withValues(alpha: 0.16),
                  ),
                ),
                child: const Text(
                  'You can edit your review within 48 hours of submitting from My Reviews.',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: ReviewPalette.lavenderInk,
                  ),
                ),
              ),
              const SizedBox(height: 18),
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton(
                  onPressed: () {
                    Navigator.pop(ctx);
                    onDone?.call();
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: ReviewPalette.primary,
                    foregroundColor: ReviewPalette.ink,
                    elevation: 0,
                    shape: const StadiumBorder(),
                  ),
                  child: const Text(
                    'Done',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class Dlg95ReportReviewSheet {
  Dlg95ReportReviewSheet._();

  static Future<bool?> show(
    BuildContext context,
    WidgetRef ref, {
    required PeerReviewEntity review,
    String? targetUserIdToBlock,
  }) {
    return showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => _Dlg95ReportReviewSheetBody(
        ref: ref,
        review: review,
        targetUserIdToBlock: targetUserIdToBlock,
      ),
    );
  }
}

class _Dlg95ReportReviewSheetBody extends StatefulWidget {
  final WidgetRef ref;
  final PeerReviewEntity review;
  final String? targetUserIdToBlock;

  const _Dlg95ReportReviewSheetBody({
    required this.ref,
    required this.review,
    this.targetUserIdToBlock,
  });

  @override
  State<_Dlg95ReportReviewSheetBody> createState() =>
      _Dlg95ReportReviewSheetBodyState();
}

class _Dlg95ReportReviewSheetBodyState
    extends State<_Dlg95ReportReviewSheetBody> {
  ReviewReportReason _selectedReason = ReviewReportReason.defamation;
  final TextEditingController _detailsCtrl = TextEditingController();
  bool _alsoBlock = false;
  bool _submitting = false;
  String? _errorMsg;

  @override
  void dispose() {
    _detailsCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final targetUserIdToBlock = widget.targetUserIdToBlock;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        top: false,
        child: Container(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(context).height * 0.88,
          ),
          decoration: const BoxDecoration(
            color: ReviewPalette.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
          ),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 22),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 36,
                    height: 4,
                    decoration: BoxDecoration(
                      color: ReviewPalette.border,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  'Report this review',
                  style: AppTypography.headingMedium().copyWith(fontSize: 18),
                ),
                const SizedBox(height: 4),
                const Text(
                  'Choose a reason so Trust & Safety moderators can review it.',
                  style: TextStyle(
                    fontSize: 13,
                    color: ReviewPalette.textSecondary,
                  ),
                ),
                const SizedBox(height: 12),
                ...ReviewReportReason.values.map(
                  (reason) => Container(
                    margin: const EdgeInsets.only(bottom: 7),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: _selectedReason == reason
                            ? ReviewPalette.ink
                            : ReviewPalette.border,
                        width: _selectedReason == reason ? 1.5 : 1,
                      ),
                    ),
                    child: RadioListTile<ReviewReportReason>(
                      value: reason,
                      groupValue: _selectedReason,
                      dense: true,
                      activeColor: ReviewPalette.ink,
                      title: Text(
                        reason.label,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: ReviewPalette.ink,
                        ),
                      ),
                      subtitle: Text(
                        reason.subtitle,
                        style: const TextStyle(
                          fontSize: 11.5,
                          color: ReviewPalette.textMuted,
                        ),
                      ),
                      onChanged: _submitting
                          ? null
                          : (val) {
                              if (val != null) {
                                setState(() => _selectedReason = val);
                              }
                            },
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Details',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: ReviewPalette.ink,
                      ),
                    ),
                    ValueListenableBuilder<TextEditingValue>(
                      valueListenable: _detailsCtrl,
                      builder: (_, value, __) => Text(
                        '${value.text.length} / ${PeerReviewEntity.maxReportDetailsLength}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: ReviewPalette.textMuted,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                TextField(
                  controller: _detailsCtrl,
                  maxLines: 3,
                  maxLength: PeerReviewEntity.maxReportDetailsLength,
                  buildCounter: (_, {required currentLength, required isFocused, maxLength}) =>
                      null,
                  decoration: InputDecoration(
                    hintText: 'Share why this review violates policy (min 10 chars)...',
                    filled: true,
                    fillColor: ReviewPalette.bg,
                    errorText: _errorMsg,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(color: ReviewPalette.border),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(color: ReviewPalette.border),
                    ),
                    focusedBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: const BorderSide(
                        color: ReviewPalette.ink,
                        width: 1.4,
                      ),
                    ),
                  ),
                ),
                if (targetUserIdToBlock != null &&
                    targetUserIdToBlock.trim().isNotEmpty) ...[
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: ReviewPalette.bg,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: ReviewPalette.border),
                    ),
                    child: SwitchListTile.adaptive(
                      contentPadding: EdgeInsets.zero,
                      dense: true,
                      activeTrackColor: ReviewPalette.ink,
                      title: const Text(
                        'Also block this user',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: ReviewPalette.ink,
                        ),
                      ),
                      value: _alsoBlock,
                      onChanged: _submitting
                          ? null
                          : (val) => setState(() => _alsoBlock = val),
                    ),
                  ),
                ],
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: SizedBox(
                        height: 46,
                        child: OutlinedButton(
                          onPressed:
                              _submitting ? null : () => Navigator.pop(context, false),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: ReviewPalette.ink,
                            side: const BorderSide(color: ReviewPalette.border),
                            shape: const StadiumBorder(),
                          ),
                          child: const Text(
                            'Cancel',
                            style: TextStyle(fontWeight: FontWeight.w700),
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: SizedBox(
                        height: 46,
                        child: ElevatedButton(
                          onPressed: _submitting
                              ? null
                              : () async {
                                  final validation =
                                      ReviewValidation.validateReportDetails(
                                    _detailsCtrl.text,
                                  );
                                  if (validation != null) {
                                    setState(() => _errorMsg = validation);
                                    return;
                                  }
                                  setState(() {
                                    _submitting = true;
                                    _errorMsg = null;
                                  });
                                  try {
                                    await widget.ref
                                        .read(reviewsRepositoryProvider)
                                        .reportReview(
                                          widget.review.id,
                                          reason: _selectedReason,
                                          details: _detailsCtrl.text.trim(),
                                          alsoBlockUserId: _alsoBlock
                                              ? targetUserIdToBlock
                                              : null,
                                        );
                                    if (context.mounted) {
                                      Navigator.pop(context, true);
                                    }
                                  } on ReviewsApiException catch (e) {
                                    if (!mounted) return;
                                    setState(() {
                                      _submitting = false;
                                      _errorMsg = e.message;
                                    });
                                  } catch (_) {
                                    if (!mounted) return;
                                    setState(() {
                                      _submitting = false;
                                      _errorMsg =
                                          'Could not submit report right now.';
                                    });
                                  }
                                },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: ReviewPalette.primary,
                            foregroundColor: ReviewPalette.ink,
                            elevation: 0,
                            shape: const StadiumBorder(),
                          ),
                          child: _submitting
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: ReviewPalette.ink,
                                  ),
                                )
                              : const Text(
                                  'Submit',
                                  style: TextStyle(fontWeight: FontWeight.w800),
                                ),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
