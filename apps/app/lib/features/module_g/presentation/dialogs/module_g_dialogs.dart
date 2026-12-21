import 'package:flutter/material.dart';
import '../../domain/entities/module_g_entities.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';

/// All Module G Dialogs & Bottom Sheets matching HTML Section 05 & Catalogue Spec.
abstract final class ModuleGDialogs {
  static Color get _barrierColor => ModuleGColors.ink.withValues(alpha: 0.48);

  static Future<bool> _showConfirmCenterDialog(
    BuildContext context, {
    required String code,
    required String title,
    required String message,
    required String confirmLabel,
    String cancelLabel = 'Cancel',
    bool isDestructive = false,
    bool isDarkConfirm = false,
  }) async {
    final res = await showDialog<bool>(
      context: context,
      barrierColor: _barrierColor,
      barrierDismissible: !isDestructive,
      builder: (ctx) => SafeArea(
        child: Dialog(
          backgroundColor: ModuleGColors.surface,
          surfaceTintColor: Colors.transparent,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(24),
          ),
          insetPadding: const EdgeInsets.symmetric(horizontal: 24),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 18, 18, 18),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 9,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: isDestructive
                        ? ModuleGColors.error
                        : ModuleGColors.ink,
                    borderRadius: BorderRadius.circular(7),
                  ),
                  child: Text(
                    code,
                    style: ModuleGTypography.mono(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w700,
                      color: isDestructive
                          ? Colors.white
                          : ModuleGColors.primary,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: ModuleGTypography.cardTitle().copyWith(fontSize: 17),
                ),
                const SizedBox(height: 8),
                Text(
                  message,
                  textAlign: TextAlign.center,
                  style: ModuleGTypography.body().copyWith(fontSize: 13),
                ),
                const SizedBox(height: 18),
                Row(
                  children: [
                    Expanded(
                      child: ModuleGPillButton(
                        label: cancelLabel,
                        style: ModuleGButtonStyle.outline,
                        compact: true,
                        onPressed: () => Navigator.pop(ctx, false),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ModuleGPillButton(
                        label: confirmLabel,
                        style: isDestructive
                            ? ModuleGButtonStyle.danger
                            : (isDarkConfirm
                                ? ModuleGButtonStyle.dark
                                : ModuleGButtonStyle.primary),
                        compact: true,
                        onPressed: () => Navigator.pop(ctx, true),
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
    return res == true;
  }

  /// DLG-07 — Discard Changes?
  static Future<bool> showDiscardChanges(BuildContext context) {
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-07',
      title: 'Discard Changes?',
      message:
          'You have unsaved edits in your brief. Leaving now will discard uncommitted changes.',
      cancelLabel: 'Keep Editing',
      confirmLabel: 'Discard Changes',
      isDestructive: true,
    );
  }

  /// DLG-20 — Profile Eligibility
  static Future<bool> showProfileEligibility(
    BuildContext context, {
    required String missingMessage,
  }) {
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-20',
      title: 'Complete Profile Setup',
      message: missingMessage,
      cancelLabel: 'Not Now',
      confirmLabel: 'Open Setup',
    );
  }

  /// DLG-21 — Verification Gate
  static Future<bool> showVerificationGate(
    BuildContext context, {
    required String statusLabel,
  }) {
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-21',
      title: 'Brand Verification',
      message:
          'Current verification status: $statusLabel. Verified brands display a trust badge on published briefs.',
      cancelLabel: 'Close',
      confirmLabel: 'Verification Centre',
    );
  }

  /// DLG-35 — Publish Assignment?
  static Future<bool> showPublishAssignment(
    BuildContext context, {
    required String locationLabel,
  }) {
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-35',
      title: 'Publish Assignment?',
      message:
          'Your paid brief will become immediately visible in Discovery ($locationLabel) and eligible creators can submit proposals.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Publish Now',
    );
  }

  /// DLG-37 — Close Brief to New Applicants?
  static Future<bool> showCloseBrief(
    BuildContext context, {
    int? applicantsCount,
  }) {
    final countText = applicantsCount != null
        ? 'You can still review and select from your existing $applicantsCount applicant(s).'
        : 'You can still review your existing applicants in Manage Brief.';
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-37',
      title: 'Close Brief to New Applicants?',
      message:
          'Closes this brief and removes it from Discovery (G01). $countText',
      cancelLabel: 'Keep Open',
      confirmLabel: 'Close Brief',
      isDarkConfirm: true,
    );
  }

  /// DLG-38 — Cancel Entire Assignment?
  static Future<bool> showCancelAssignment(
    BuildContext context, {
    int? applicantsCount,
  }) {
    final countNote = applicantsCount != null && applicantsCount > 0
        ? ' Existing $applicantsCount applicant(s) will lose access to this brief.'
        : '';
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-38',
      title: 'Cancel Entire Assignment?',
      message:
          'This permanently cancels and removes the assignment from your active briefs. This action cannot be undone.$countNote',
      cancelLabel: 'Go Back',
      confirmLabel: 'Cancel Brief',
      isDestructive: true,
    );
  }

  /// DLG-41 — Select [Creator Name]?
  static Future<bool> showSelectCreator(
    BuildContext context, {
    required String creatorName,
    required String quotedAmount,
    required bool needsAutoShortlist,
  }) {
    final shortlistNote = needsAutoShortlist
        ? ' This will shortlist and accept their proposal at $quotedAmount, auto-reject other pending applicants, and prepare your Project Workspace.'
        : ' Accepts their proposal at $quotedAmount, auto-rejects other pending applicants, and opens Project Workspace setup.';
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-41',
      title: 'Select $creatorName?',
      message: shortlistNote.trim(),
      cancelLabel: 'Cancel',
      confirmLabel: 'Confirm Selection',
    );
  }

  /// DLG-42 — Reject Applicant
  static Future<String?> showRejectApplicant(
    BuildContext context, {
    required String creatorName,
  }) async {
    final reasonCtrl = TextEditingController();
    final result = await showModalBottomSheet<String?>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
        child: SafeArea(
          top: false,
          child: Container(
            decoration: const BoxDecoration(
              color: ModuleGColors.surface,
              borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
            ),
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 36,
                    height: 4,
                    decoration: BoxDecoration(
                      color: ModuleGColors.border,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                const ModuleGTag(label: 'DLG-42', tone: ModuleGTagTone.red),
                const SizedBox(height: 8),
                Text(
                  'Reject $creatorName?',
                  style: ModuleGTypography.cardTitle(),
                ),
                const SizedBox(height: 4),
                Text(
                  'Optional reason (max 255 characters). This updates the proposal status to Rejected.',
                  style: ModuleGTypography.body().copyWith(fontSize: 13),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: reasonCtrl,
                  maxLength: 255,
                  maxLines: 2,
                  decoration: InputDecoration(
                    hintText: 'e.g., Selected another creator for this cycle',
                    filled: true,
                    fillColor: ModuleGColors.bgPrimary,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(13),
                      borderSide: const BorderSide(
                        color: ModuleGColors.border,
                        width: 1.5,
                      ),
                    ),
                    enabledBorder: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(13),
                      borderSide: const BorderSide(
                        color: ModuleGColors.border,
                        width: 1.5,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: ModuleGPillButton(
                        label: 'Cancel',
                        style: ModuleGButtonStyle.outline,
                        compact: true,
                        onPressed: () => Navigator.pop(ctx, null),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ModuleGPillButton(
                        label: 'Confirm Reject',
                        style: ModuleGButtonStyle.danger,
                        compact: true,
                        onPressed: () =>
                            Navigator.pop(ctx, reasonCtrl.text.trim()),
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
    reasonCtrl.dispose();
    return result;
  }

  /// DLG-43 — Mark Delivered
  static Future<bool> showMarkDelivered(
    BuildContext context, {
    required String deliverableTitle,
    String? attachmentName,
  }) {
    final fileNote = attachmentName != null && attachmentName.isNotEmpty
        ? 'Attached file: $attachmentName. '
        : '';
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-43',
      title: 'Submit Deliverable?',
      message:
          '${fileNote}Submitting "$deliverableTitle" sends it to the brand for review.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Mark Delivered',
    );
  }

  /// DLG-44 — Request Changes Bottom Sheet
  static Future<String?> showRequestChanges(BuildContext context) async {
    final notesCtrl = TextEditingController();
    String? validationError;

    final result = await showModalBottomSheet<String?>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => Padding(
          padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
          child: SafeArea(
            top: false,
            child: Container(
              decoration: const BoxDecoration(
                color: ModuleGColors.surface,
                borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
              ),
              padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Center(
                    child: Container(
                      width: 36,
                      height: 4,
                      decoration: BoxDecoration(
                        color: ModuleGColors.border,
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  const ModuleGTag(label: 'DLG-44', tone: ModuleGTagTone.dark),
                  const SizedBox(height: 8),
                  Text(
                    'Request Changes',
                    style: ModuleGTypography.cardTitle(),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Specify exact edits needed so the creator can resubmit.',
                    style: ModuleGTypography.body().copyWith(fontSize: 13),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: notesCtrl,
                    maxLines: 3,
                    maxLength: 5000,
                    decoration: InputDecoration(
                      hintText: 'Specify exact edits needed…',
                      errorText: validationError,
                      filled: true,
                      fillColor: ModuleGColors.bgPrimary,
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(13),
                        borderSide: const BorderSide(
                          color: ModuleGColors.border,
                          width: 1.5,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: ModuleGPillButton(
                          label: 'Cancel',
                          style: ModuleGButtonStyle.outline,
                          compact: true,
                          onPressed: () => Navigator.pop(ctx, null),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        flex: 2,
                        child: ModuleGPillButton(
                          label: 'Send Revision Request',
                          compact: true,
                          onPressed: () {
                            final text = notesCtrl.text.trim();
                            if (text.length < 5) {
                              setModalState(() {
                                validationError =
                                    'Please provide at least 5 characters of feedback.';
                              });
                              return;
                            }
                            Navigator.pop(ctx, text);
                          },
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
    notesCtrl.dispose();
    return result;
  }

  /// DLG-45 — Approve Delivery
  static Future<bool> showApproveDelivery(
    BuildContext context, {
    required String deliverableTitle,
  }) {
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-45',
      title: 'Approve Delivery?',
      message:
          'Marks "$deliverableTitle" as APPROVED. Escrow release is managed separately in the Project Workspace Payment section.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Approve',
    );
  }

  /// DLG-46 — Submit Dispute
  static Future<bool> showSubmitDispute(
    BuildContext context, {
    required String reasonLabel,
    required int evidenceCount,
  }) {
    return _showConfirmCenterDialog(
      context,
      code: 'DLG-46',
      title: 'Submit Dispute Case?',
      message:
          'Reason: $reasonLabel · $evidenceCount evidence item(s). Opening a dispute freezes project deliverable actions and escrow release while Operations reviews.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Submit Dispute Case',
      isDestructive: true,
    );
  }

  /// DLG-22 — Assignment Filters Bottom Sheet
  static Future<AssignmentSearchFilter?> showAssignmentFilters(
    BuildContext context, {
    required AssignmentSearchFilter currentFilter,
    required List<TaxonomyCategory> categories,
  }) async {
    var working = currentFilter;
    final cityCtrl = TextEditingController(text: working.location ?? '');
    final minCtrl = TextEditingController(
      text: working.budgetMinRupees?.toString() ?? '',
    );
    final maxCtrl = TextEditingController(
      text: working.budgetMaxRupees?.toString() ?? '',
    );
    String? budgetError;

    final result = await showModalBottomSheet<AssignmentSearchFilter?>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) => SafeArea(
          top: false,
          child: Container(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(ctx).height * 0.85,
            ),
            decoration: const BoxDecoration(
              color: ModuleGColors.surface,
              borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
            ),
            padding: EdgeInsets.fromLTRB(
              18,
              12,
              18,
              18 + MediaQuery.viewInsetsOf(ctx).bottom,
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 38,
                  height: 4,
                  decoration: BoxDecoration(
                    color: ModuleGColors.border,
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Filter Assignments',
                        style: ModuleGTypography.cardTitle().copyWith(
                          fontSize: 18,
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        setModalState(() {
                          working = AssignmentSearchFilter(
                            query: currentFilter.query,
                            sortBy: currentFilter.sortBy,
                          );
                          cityCtrl.clear();
                          minCtrl.clear();
                          maxCtrl.clear();
                          budgetError = null;
                        });
                      },
                      child: const Text(
                        'Reset All',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          color: ModuleGColors.ink,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Flexible(
                  child: SingleChildScrollView(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (categories.isNotEmpty) ...[
                          Text(
                            'CATEGORY',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              ModuleGChip(
                                label: 'All Categories',
                                selected: working.categoryId == null,
                                onTap: () => setModalState(() {
                                  working = working.copyWith(clearCategory: true);
                                }),
                              ),
                              ...categories.map(
                                (c) => ModuleGChip(
                                  label: c.name,
                                  selected: working.categoryId == c.id,
                                  onTap: () => setModalState(() {
                                    working = working.copyWith(
                                      categoryId: c.id,
                                      categoryName: c.name,
                                    );
                                  }),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 16),
                        ],
                        Text(
                          'WORK MODE',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            ModuleGChip(
                              label: 'Any',
                              selected: working.isRemote == null,
                              onTap: () => setModalState(() {
                                working = working.copyWith(clearRemote: true);
                              }),
                            ),
                            ModuleGChip(
                              label: 'Remote',
                              selected: working.isRemote == true,
                              onTap: () => setModalState(() {
                                working = working.copyWith(isRemote: true);
                              }),
                            ),
                            ModuleGChip(
                              label: 'On-Site',
                              selected: working.isRemote == false,
                              onTap: () => setModalState(() {
                                working = working.copyWith(isRemote: false);
                              }),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        Text(
                          'CITY / LOCATION',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                        const SizedBox(height: 6),
                        TextField(
                          controller: cityCtrl,
                          decoration: InputDecoration(
                            hintText: 'Exact city name (e.g. Mumbai)',
                            filled: true,
                            fillColor: ModuleGColors.bgPrimary,
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(13),
                              borderSide: const BorderSide(
                                color: ModuleGColors.border,
                                width: 1.5,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 16),
                        Text(
                          'BUDGET RANGE (INR ₹)',
                          style: ModuleGTypography.sectionLabel(),
                        ),
                        const SizedBox(height: 6),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: minCtrl,
                                keyboardType: TextInputType.number,
                                decoration: InputDecoration(
                                  prefixText: '₹ ',
                                  hintText: 'Min',
                                  filled: true,
                                  fillColor: ModuleGColors.bgPrimary,
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(13),
                                    borderSide: const BorderSide(
                                      color: ModuleGColors.border,
                                      width: 1.5,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: TextField(
                                controller: maxCtrl,
                                keyboardType: TextInputType.number,
                                decoration: InputDecoration(
                                  prefixText: '₹ ',
                                  hintText: 'Max',
                                  filled: true,
                                  fillColor: ModuleGColors.bgPrimary,
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(13),
                                    borderSide: const BorderSide(
                                      color: ModuleGColors.border,
                                      width: 1.5,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                        if (budgetError != null) ...[
                          const SizedBox(height: 6),
                          Text(
                            budgetError!,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: ModuleGColors.error,
                            ),
                          ),
                        ],
                        const SizedBox(height: 12),
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: ModuleGColors.tintWarm,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: ModuleGColors.border),
                          ),
                          child: const Text(
                            'Skills, deadline window, and usage rights filters are not yet supported by the assignment search API.',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: ModuleGColors.textSecondary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: ModuleGPillButton(
                        label: 'Cancel',
                        style: ModuleGButtonStyle.outline,
                        onPressed: () => Navigator.pop(ctx, null),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 2,
                      child: ModuleGPillButton(
                        label: 'Apply Filters',
                        onPressed: () {
                          final minText = minCtrl.text.trim();
                          final maxText = maxCtrl.text.trim();
                          final minVal = minText.isEmpty
                              ? null
                              : int.tryParse(minText);
                          final maxVal = maxText.isEmpty
                              ? null
                              : int.tryParse(maxText);
                          if ((minText.isNotEmpty && minVal == null) ||
                              (maxText.isNotEmpty && maxVal == null)) {
                            setModalState(() {
                              budgetError = 'Enter valid whole rupee amounts.';
                            });
                            return;
                          }
                          if (minVal != null &&
                              maxVal != null &&
                              maxVal < minVal) {
                            setModalState(() {
                              budgetError =
                                  'Maximum budget cannot be less than minimum.';
                            });
                            return;
                          }
                          final loc = cityCtrl.text.trim();
                          Navigator.pop(
                            ctx,
                            working.copyWith(
                              budgetMinRupees: minVal,
                              budgetMaxRupees: maxVal,
                              clearBudget: minVal == null && maxVal == null,
                              location: loc.isEmpty ? null : loc,
                              clearLocation: loc.isEmpty,
                            ),
                          );
                        },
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
    cityCtrl.dispose();
    minCtrl.dispose();
    maxCtrl.dispose();
    return result;
  }
}
