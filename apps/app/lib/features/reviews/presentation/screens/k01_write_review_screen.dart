import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/feature_flags.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../data/datasources/reviews_remote_datasource.dart';
import '../../domain/entities/review_entities.dart';
import '../controllers/reviews_controllers.dart';
import '../widgets/review_ui_components.dart';

/// K01: Write or Edit Review Screen (reuses one form for both Create & 48h Edit Mode).
class K01WriteReviewScreen extends ConsumerStatefulWidget {
  final String projectId;
  final String projectTitle;
  final String counterpartyName;
  final String counterpartyRole;
  final String? counterpartyAvatarUrl;
  final DateTime? completedAt;
  final PeerReviewEntity? existingReview;

  const K01WriteReviewScreen({
    super.key,
    required this.projectId,
    required this.projectTitle,
    required this.counterpartyName,
    this.counterpartyRole = 'COLLABORATOR',
    this.counterpartyAvatarUrl,
    this.completedAt,
    this.existingReview,
  });

  bool get isEditMode => existingReview != null;

  @override
  ConsumerState<K01WriteReviewScreen> createState() =>
      _K01WriteReviewScreenState();
}

class _K01WriteReviewScreenState extends ConsumerState<K01WriteReviewScreen> {
  late final TextEditingController _feedbackCtrl;
  int? _rating;
  int? _communicationRating;
  int? _qualityRating;
  int? _adherenceRating;
  bool _showCategoryRatings = false;
  bool _submitting = false;
  String? _ratingError;
  String? _feedbackError;
  String? _submitError;
  Timer? _countdownTimer;

  @override
  void initState() {
    super.initState();
    final existing = widget.existingReview;
    _rating = existing?.rating;
    _communicationRating = existing?.communicationRating;
    _qualityRating = existing?.qualityRating;
    _adherenceRating = existing?.adherenceRating;
    _showCategoryRatings = existing?.communicationRating != null ||
        existing?.qualityRating != null ||
        existing?.adherenceRating != null;
    _feedbackCtrl = TextEditingController(text: existing?.feedback ?? '');
    if (widget.isEditMode) {
      _countdownTimer = Timer.periodic(const Duration(minutes: 1), (_) {
        if (mounted) setState(() {});
      });
    }
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    _feedbackCtrl.dispose();
    super.dispose();
  }

  bool get _isEditWindowExpired {
    final existing = widget.existingReview;
    if (existing == null) return false;
    return existing.remainingEditWindow() <= Duration.zero ||
        existing.isModerationLocked;
  }

  String get _headerPillText {
    final existing = widget.existingReview;
    if (existing != null) {
      return existing.remainingEditLabel();
    }
    if (widget.completedAt != null) {
      return 'Completed ${formatReviewDate(widget.completedAt!)}';
    }
    return '48h edit window';
  }

  Future<void> _submit() async {
    if (_submitting) return;
    if (_isEditWindowExpired) {
      setState(() {
        _submitError = 'The 48-hour edit window for this review has closed.';
      });
      return;
    }

    final ratingErr = ReviewValidation.validateRating(_rating);
    final feedbackErr = ReviewValidation.validateFeedback(_feedbackCtrl.text);

    if (ratingErr != null || feedbackErr != null) {
      setState(() {
        _ratingError = ratingErr;
        _feedbackError = feedbackErr;
        _submitError = null;
      });
      return;
    }

    setState(() {
      _ratingError = null;
      _feedbackError = null;
      _submitError = null;
      _submitting = true;
    });

    try {
      final repo = ref.read(reviewsRepositoryProvider);
      final PeerReviewEntity saved;
      if (widget.isEditMode) {
        saved = await repo.updateReview(
          widget.existingReview!.id,
          rating: _rating!,
          communicationRating: _communicationRating,
          qualityRating: _qualityRating,
          adherenceRating: _adherenceRating,
          feedback: _feedbackCtrl.text.trim(),
        );
        ref.read(myReviewsControllerProvider.notifier).recordUpdatedReview(saved);
      } else {
        saved = await repo.submitReview(
          widget.projectId,
          rating: _rating!,
          communicationRating: _communicationRating,
          qualityRating: _qualityRating,
          adherenceRating: _adherenceRating,
          feedback: _feedbackCtrl.text.trim(),
        );
        ref.read(myReviewsControllerProvider.notifier).recordSubmittedReview(saved);
      }

      if (!mounted) return;
      setState(() => _submitting = false);

      await Dlg76ReviewSentSheet.show(
        context,
        counterpartyName: widget.counterpartyName,
        isEdit: widget.isEditMode,
        onDone: () {
          if (mounted) Navigator.pop(context, saved);
        },
      );
    } on ReviewsApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitError = e.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _submitError = 'Unable to save review right now. Please try again.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!FeatureFlags.enablePeerReviews) {
      return Scaffold(
        backgroundColor: ReviewPalette.bg,
        appBar: AppBar(title: const Text('Reviews')),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Text('Peer reviews are currently disabled.'),
          ),
        ),
      );
    }

    final pillExpired = _isEditWindowExpired;

    return Scaffold(
      backgroundColor: ReviewPalette.bg,
      body: SafeArea(
        child: Column(
          children: [
            // Header
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 10),
              child: Row(
                children: [
                  InkWell(
                    onTap: () => Navigator.pop(context),
                    borderRadius: BorderRadius.circular(999),
                    child: Container(
                      width: 38,
                      height: 38,
                      decoration: BoxDecoration(
                        color: ReviewPalette.surface,
                        shape: BoxShape.circle,
                        border: Border.all(color: ReviewPalette.border),
                      ),
                      child: const Icon(
                        Icons.arrow_back_ios_new_rounded,
                        size: 16,
                        color: ReviewPalette.ink,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          widget.isEditMode ? 'Edit review' : 'Write review',
                          style: AppTypography.headingMedium().copyWith(
                            fontSize: 17,
                          ),
                        ),
                        Text(
                          widget.isEditMode
                              ? '48-hour edit window'
                              : 'Post-project feedback',
                          style: const TextStyle(
                            fontSize: 11.5,
                            color: ReviewPalette.textMuted,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: pillExpired
                          ? ReviewPalette.errorBg
                          : ReviewPalette.warningBg,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(
                        color: (pillExpired
                                ? ReviewPalette.error
                                : ReviewPalette.warning)
                            .withValues(alpha: 0.25),
                      ),
                    ),
                    child: Text(
                      _headerPillText,
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        fontFeatures: const [FontFeature.tabularFigures()],
                        color: pillExpired
                            ? ReviewPalette.error
                            : ReviewPalette.warning,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            // Form scroll
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                children: [
                  // Completed project summary card
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: ReviewPalette.surface,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: ReviewPalette.border),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                color: ReviewPalette.bgSecondary,
                                borderRadius: BorderRadius.circular(13),
                              ),
                              child: const Icon(
                                Icons.work_outline_rounded,
                                color: ReviewPalette.ink,
                                size: 22,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    widget.projectTitle,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w800,
                                      color: ReviewPalette.ink,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  const Text(
                                    'Completed collaboration',
                                    style: TextStyle(
                                      fontSize: 11.5,
                                      color: ReviewPalette.textMuted,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 9,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: ReviewPalette.successBg,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Text(
                                'Completed',
                                style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w700,
                                  color: ReviewPalette.success,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 12),
                          child: Divider(
                            height: 1,
                            color: ReviewPalette.divider,
                          ),
                        ),
                        Row(
                          children: [
                            ReviewAvatar(
                              url: widget.counterpartyAvatarUrl,
                              name: widget.counterpartyName,
                              size: 40,
                            ),
                            const SizedBox(width: 11),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    widget.counterpartyName,
                                    style: const TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w800,
                                      color: ReviewPalette.ink,
                                    ),
                                  ),
                                  Text(
                                    widget.counterpartyRole,
                                    style: const TextStyle(
                                      fontSize: 11.5,
                                      color: ReviewPalette.textMuted,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // Star Rating Card
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      color: ReviewPalette.surface,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(
                        color: _ratingError != null
                            ? ReviewPalette.error
                            : ReviewPalette.border,
                      ),
                    ),
                    child: Column(
                      children: [
                        const Text(
                          'How was working together?',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: ReviewPalette.ink,
                          ),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: List.generate(5, (i) {
                            final star = i + 1;
                            final selected = _rating != null && star <= _rating!;
                            return Semantics(
                              label: 'Rate $star stars',
                              button: true,
                              child: IconButton(
                                onPressed: pillExpired
                                    ? null
                                    : () {
                                        setState(() {
                                          _rating = star;
                                          _ratingError = null;
                                        });
                                      },
                                iconSize: 36,
                                padding: const EdgeInsets.symmetric(horizontal: 4),
                                icon: Icon(
                                  selected
                                      ? Icons.star_rounded
                                      : Icons.star_border_rounded,
                                  color: selected
                                      ? ReviewPalette.starActive
                                      : ReviewPalette.starInactive,
                                ),
                              ),
                            );
                          }),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          ReviewValidation.ratingDescriptor(_rating),
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            fontFeatures: const [FontFeature.tabularFigures()],
                            color: _rating == null
                                ? ReviewPalette.textMuted
                                : AppColors.gold,
                          ),
                        ),
                        if (_ratingError != null) ...[
                          const SizedBox(height: 6),
                          Text(
                            _ratingError!,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: ReviewPalette.error,
                            ),
                          ),
                        ],
                        const SizedBox(height: 10),
                        InkWell(
                          onTap: () => setState(
                            () => _showCategoryRatings = !_showCategoryRatings,
                          ),
                          borderRadius: BorderRadius.circular(999),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 4,
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  _showCategoryRatings
                                      ? Icons.expand_less_rounded
                                      : Icons.tune_rounded,
                                  size: 15,
                                  color: ReviewPalette.textSecondary,
                                ),
                                const SizedBox(width: 5),
                                Text(
                                  _showCategoryRatings
                                      ? 'Hide detailed ratings'
                                      : 'Add communication, quality & deadline ratings (optional)',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    color: ReviewPalette.textSecondary,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        if (_showCategoryRatings) ...[
                          const Divider(height: 20, color: ReviewPalette.divider),
                          _SubRatingRow(
                            label: 'Communication',
                            value: _communicationRating,
                            onChanged: pillExpired
                                ? null
                                : (v) => setState(() => _communicationRating = v),
                          ),
                          const SizedBox(height: 8),
                          _SubRatingRow(
                            label: 'Work quality',
                            value: _qualityRating,
                            onChanged: pillExpired
                                ? null
                                : (v) => setState(() => _qualityRating = v),
                          ),
                          const SizedBox(height: 8),
                          _SubRatingRow(
                            label: 'Schedule adherence',
                            value: _adherenceRating,
                            onChanged: pillExpired
                                ? null
                                : (v) => setState(() => _adherenceRating = v),
                          ),
                        ],
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // Feedback Card
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: ReviewPalette.surface,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(
                        color: _feedbackError != null
                            ? ReviewPalette.error
                            : ReviewPalette.border,
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Written feedback',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                                color: ReviewPalette.ink,
                              ),
                            ),
                            ValueListenableBuilder<TextEditingValue>(
                              valueListenable: _feedbackCtrl,
                              builder: (_, val, __) {
                                final len = val.text.length;
                                final nearLimit = len >=
                                    (PeerReviewEntity.maxFeedbackLength * 0.95);
                                return Text(
                                  '$len / ${PeerReviewEntity.maxFeedbackLength}',
                                  style: TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w600,
                                    fontFeatures: const [
                                      FontFeature.tabularFigures(),
                                    ],
                                    color: nearLimit
                                        ? ReviewPalette.error
                                        : ReviewPalette.textMuted,
                                  ),
                                );
                              },
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: _feedbackCtrl,
                          enabled: !pillExpired && !_submitting,
                          maxLines: 5,
                          maxLength: PeerReviewEntity.maxFeedbackLength,
                          buildCounter: (_, {required currentLength, required isFocused, maxLength}) =>
                              null,
                          onChanged: (_) {
                            if (_feedbackError != null) {
                              setState(() {
                                _feedbackError = ReviewValidation.validateFeedback(
                                  _feedbackCtrl.text,
                                );
                              });
                            }
                          },
                          decoration: InputDecoration(
                            hintText:
                                'Share specifics about communication, deliverables, and reliability (at least 10 characters)...',
                            filled: true,
                            fillColor: ReviewPalette.bg,
                            errorText: _feedbackError,
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(
                                color: ReviewPalette.border,
                              ),
                            ),
                            enabledBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(
                                color: ReviewPalette.border,
                              ),
                            ),
                            focusedBorder: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(16),
                              borderSide: const BorderSide(
                                color: ReviewPalette.ink,
                                width: 1.4,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                  const SizedBox(height: 12),

                  // Visibility & 48h Edit Notice
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: ReviewPalette.lavenderSoft,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(
                        color: ReviewPalette.lavenderInk.withValues(alpha: 0.16),
                      ),
                    ),
                    child: const Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.visibility_outlined,
                          size: 18,
                          color: ReviewPalette.lavenderInk,
                        ),
                        SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Published & 48-hour edit window',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w800,
                                  color: ReviewPalette.lavenderInk,
                                ),
                              ),
                              SizedBox(height: 2),
                              Text(
                                'Submitted reviews are published on the recipient\'s profile. You can update your rating or text within 48 hours of submitting.',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  color: ReviewPalette.lavenderInk,
                                  height: 1.45,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),

                  if (_submitError != null) ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: ReviewPalette.errorBg,
                        borderRadius: BorderRadius.circular(14),
                      ),
                      child: Text(
                        _submitError!,
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: ReviewPalette.error,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),

            // Sticky Bottom CTA
            Container(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
              decoration: const BoxDecoration(
                color: ReviewPalette.bg,
                border: Border(top: BorderSide(color: ReviewPalette.divider)),
              ),
              child: SizedBox(
                width: double.infinity,
                height: 50,
                child: ElevatedButton(
                  onPressed: (pillExpired || _submitting) ? null : _submit,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: ReviewPalette.primary,
                    disabledBackgroundColor: AppColors.disabled,
                    foregroundColor: ReviewPalette.ink,
                    elevation: 0,
                    shape: const StadiumBorder(),
                  ),
                  child: _submitting
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2.2,
                            color: ReviewPalette.ink,
                          ),
                        )
                      : Text(
                          pillExpired
                              ? 'Edit window closed'
                              : (widget.isEditMode
                                    ? 'Save changes'
                                    : 'Submit review'),
                          style: const TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 14.5,
                          ),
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

class _SubRatingRow extends StatelessWidget {
  final String label;
  final int? value;
  final ValueChanged<int>? onChanged;

  const _SubRatingRow({
    required this.label,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w700,
              color: ReviewPalette.inkSoft,
            ),
          ),
        ),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: List.generate(5, (i) {
            final star = i + 1;
            final active = value != null && star <= value!;
            return InkWell(
              onTap: onChanged == null ? null : () => onChanged!(star),
              borderRadius: BorderRadius.circular(999),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 2),
                child: Icon(
                  active ? Icons.star_rounded : Icons.star_border_rounded,
                  size: 22,
                  color: active
                      ? ReviewPalette.starActive
                      : ReviewPalette.starInactive,
                ),
              ),
            );
          }),
        ),
      ],
    );
  }
}
