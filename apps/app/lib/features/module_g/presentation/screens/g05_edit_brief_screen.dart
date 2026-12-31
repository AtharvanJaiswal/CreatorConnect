import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/authorized_assignment_guard.dart';
import '../widgets/module_g_widgets.dart';

/// G05-EDIT: Edit Published / Live Brief with optimistic version locking.
class G05EditBriefScreen extends ConsumerStatefulWidget {
  final AssignmentEntity assignment;

  const G05EditBriefScreen({super.key, required this.assignment});

  @override
  ConsumerState<G05EditBriefScreen> createState() => _G05EditBriefScreenState();
}

class _G05EditBriefScreenState extends ConsumerState<G05EditBriefScreen> {
  late AssignmentEntity _current;
  late TextEditingController _titleCtrl;
  late TextEditingController _budgetMinCtrl;
  late TextEditingController _budgetMaxCtrl;
  late TextEditingController _locationCtrl;
  late TextEditingController _descriptionCtrl;
  final _addendumCtrl = TextEditingController();

  late DateTime _deadline;
  late bool _isRemote;
  bool _isSaving = false;
  bool _isDirty = false;
  String? _conflictNotice;

  @override
  void initState() {
    super.initState();
    _current = widget.assignment;
    _titleCtrl = TextEditingController(text: _current.title);
    _budgetMinCtrl = TextEditingController(
      text: ModuleGMoney.minorUnitsToRupeesInt(_current.budgetMinMinor)
          .toString(),
    );
    _budgetMaxCtrl = TextEditingController(
      text: ModuleGMoney.minorUnitsToRupeesInt(_current.budgetMaxMinor)
          .toString(),
    );
    _locationCtrl = TextEditingController(text: _current.location ?? '');
    _descriptionCtrl = TextEditingController(text: _current.description);
    _deadline = _current.deadline;
    _isRemote = _current.isRemote;

    for (final ctrl in [
      _titleCtrl,
      _budgetMinCtrl,
      _budgetMaxCtrl,
      _locationCtrl,
      _descriptionCtrl,
      _addendumCtrl,
    ]) {
      ctrl.addListener(_onFieldChanged);
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _budgetMinCtrl.dispose();
    _budgetMaxCtrl.dispose();
    _locationCtrl.dispose();
    _descriptionCtrl.dispose();
    _addendumCtrl.dispose();
    super.dispose();
  }

  void _onFieldChanged() {
    if (!_isDirty && mounted) {
      setState(() => _isDirty = true);
    }
  }

  Future<void> _pickDeadline() async {
    final now = DateTime.now();
    final initial = _deadline.isAfter(now)
        ? _deadline
        : now.add(const Duration(days: 3));
    final date = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: now,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(initial),
    );
    if (!mounted) return;
    final t = time ?? const TimeOfDay(hour: 23, minute: 59);
    setState(() {
      _isDirty = true;
      _deadline = DateTime(date.year, date.month, date.day, t.hour, t.minute);
    });
  }

  Future<void> _saveChanges(int? applicantsCount) async {
    if (_isSaving) return;
    final title = _titleCtrl.text.trim();
    if (title.isEmpty || title.length > 200) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Title is required (max 200 characters).')),
      );
      return;
    }

    final hasApplicants = (applicantsCount ?? 0) > 0;
    final minRupees = int.tryParse(_budgetMinCtrl.text.trim()) ??
        ModuleGMoney.minorUnitsToRupeesInt(_current.budgetMinMinor);
    final maxRupees = _current.budgetType == ModuleGBudgetType.fixed
        ? minRupees
        : (int.tryParse(_budgetMaxCtrl.text.trim()) ??
            ModuleGMoney.minorUnitsToRupeesInt(_current.budgetMaxMinor));

    if (!hasApplicants && (minRupees <= 0 || maxRupees < minRupees)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter valid positive budget bounds.')),
      );
      return;
    }

    final baseDesc = _descriptionCtrl.text.trim();
    final addendum = _addendumCtrl.text.trim();
    final nextDesc = addendum.isEmpty
        ? baseDesc
        : '$baseDesc\n\n[Addendum ${ModuleGDates.formatShortDate(DateTime.now())}]\n$addendum';

    setState(() {
      _isSaving = true;
      _conflictNotice = null;
    });

    try {
      final updated = await ref
          .read(moduleGRemoteDataSourceProvider)
          .updateAssignment(
            _current.id,
            version: _current.version,
            title: title,
            description: nextDesc,
            budgetMinMinor: hasApplicants
                ? null
                : ModuleGMoney.rupeesToMinorUnits(minRupees),
            budgetMaxMinor: hasApplicants
                ? null
                : ModuleGMoney.rupeesToMinorUnits(maxRupees),
            deadline: _deadline,
            isRemote: _isRemote,
            location: _locationCtrl.text,
          );

      ref.invalidate(assignmentDetailProvider(_current.id));
      ref.invalidate(brandMyBriefsProvider);
      ref.read(assignmentDiscoveryProvider.notifier).refresh();

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Changes saved.'),
          behavior: SnackBarBehavior.floating,
        ),
      );
      Navigator.pop(context, updated);
    } on DioException catch (e) {
      if (e.response?.statusCode == 409) {
        final fresh = await ref
            .read(moduleGRemoteDataSourceProvider)
            .getAssignmentById(_current.id);
        if (!mounted) return;
        setState(() {
          _isSaving = false;
          _current = fresh;
          _conflictNotice =
              'This brief changed on the server (v${fresh.version}). Latest version loaded — review your edits and save again.';
        });
        return;
      }
      if (!mounted) return;
      setState(() => _isSaving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppErrorHandler.friendlyMessage(e, operation: 'module_g.editBrief'),
          ),
          backgroundColor: ModuleGColors.error,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _isSaving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            AppErrorHandler.friendlyMessage(e, operation: 'module_g.editBrief'),
          ),
          backgroundColor: ModuleGColors.error,
        ),
      );
    }
  }

  Future<void> _closeBrief(int? applicantsCount) async {
    final confirm = await ModuleGDialogs.showCloseBrief(
      context,
      applicantsCount: applicantsCount,
    );
    if (!confirm || !mounted) return;
    try {
      final closed = await ref
          .read(moduleGRemoteDataSourceProvider)
          .closeAssignment(_current.id, version: _current.version);
      ref.invalidate(assignmentDetailProvider(_current.id));
      ref.invalidate(brandMyBriefsProvider);
      ref.read(assignmentDiscoveryProvider.notifier).refresh();
      if (!mounted) return;
      Navigator.pop(context, closed);
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.closeBrief',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    }
  }

  Future<void> _cancelBrief(int? applicantsCount) async {
    final confirm = await ModuleGDialogs.showCancelAssignment(
      context,
      applicantsCount: applicantsCount,
    );
    if (!confirm || !mounted) return;
    try {
      await ref
          .read(moduleGRemoteDataSourceProvider)
          .deleteAssignment(_current.id);
      ref.invalidate(brandMyBriefsProvider);
      ref.read(assignmentDiscoveryProvider.notifier).refresh();
      if (!mounted) return;
      Navigator.of(context).popUntil((route) => route.isFirst);
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppErrorHandler.friendlyMessage(
                e,
                operation: 'module_g.cancelBrief',
              ),
            ),
            backgroundColor: ModuleGColors.error,
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthorizedAssignmentGuard(
      assignmentId: widget.assignment.id,
      initialAssignment: widget.assignment,
      requireEditable: true,
      builder: (_, __) => _buildAuthorizedEditBody(context),
    );
  }

  Widget _buildAuthorizedEditBody(BuildContext context) {
    final applicantsState = ref.watch(
      assignmentApplicantsProvider(_current.id),
    );
    final applicantsCount = applicantsState.isLoading
        ? _current.applicantsCount
        : applicantsState.totalCount;
    final hasApplicants = (applicantsCount ?? 0) > 0;

    return PopScope(
      canPop: !_isDirty,
      onPopInvokedWithResult: (didPop, _) async {
        if (!didPop) {
          final discard = await ModuleGDialogs.showDiscardChanges(context);
          if (discard && context.mounted) {
            Navigator.pop(context);
          }
        }
      },
      child: Scaffold(
        backgroundColor: ModuleGColors.bgPrimary,
        body: SafeArea(
          child: Column(
            children: [
              ModuleGAppBar(
                leadingText: 'Edit Live',
                italicAccent: 'Brief',
                actions: [
                  ModuleGTag(
                    label: _current.status.label,
                    tone: ModuleGTagTone.mint,
                  ),
                ],
              ),
              Expanded(
                child: ListView(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                  children: [
                    if (hasApplicants)
                      ModuleGCard(
                        highlight: true,
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Icon(
                              Icons.lock_outline_rounded,
                              size: 18,
                              color: ModuleGColors.warning,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                '$applicantsCount applicant(s) have already pitched. Budget and deliverables are locked in this UI to protect creator trust; deadline and addendum remain editable.',
                                style: ModuleGTypography.body()
                                    .copyWith(fontSize: 12.5),
                              ),
                            ),
                          ],
                        ),
                      ),
                    if (_conflictNotice != null)
                      ModuleGCard(
                        danger: true,
                        child: Text(
                          _conflictNotice!,
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: ModuleGColors.error,
                          ),
                        ),
                      ),
                    Text('BRIEF TITLE', style: ModuleGTypography.sectionLabel()),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _titleCtrl,
                      maxLength: 200,
                      decoration: _inputDecoration('Brief title')
                          .copyWith(counterText: ''),
                    ),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'BUDGET (${_current.budgetType.label.toUpperCase()})',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                        ),
                        if (hasApplicants)
                          const ModuleGTag(
                            label: 'Locked',
                            tone: ModuleGTagTone.gray,
                          ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _budgetMinCtrl,
                            enabled: !hasApplicants,
                            keyboardType: TextInputType.number,
                            inputFormatters: [
                              FilteringTextInputFormatter.digitsOnly,
                            ],
                            decoration: _inputDecoration('Min ₹')
                                .copyWith(prefixText: '₹ '),
                          ),
                        ),
                        if (_current.budgetType !=
                            ModuleGBudgetType.fixed) ...[
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _budgetMaxCtrl,
                              enabled: !hasApplicants,
                              keyboardType: TextInputType.number,
                              inputFormatters: [
                                FilteringTextInputFormatter.digitsOnly,
                              ],
                              decoration: _inputDecoration('Max ₹')
                                  .copyWith(prefixText: '₹ '),
                            ),
                          ),
                        ],
                      ],
                    ),
                    if (_current.requirements.isNotEmpty) ...[
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'DELIVERABLES REQUIRED',
                              style: ModuleGTypography.sectionLabel(),
                            ),
                          ),
                          const ModuleGTag(
                            label: 'Locked After Publish',
                            tone: ModuleGTagTone.gray,
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      ModuleGCard(
                        padding: const EdgeInsets.all(12),
                        margin: EdgeInsets.zero,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: List.generate(
                            _current.requirements.length,
                            (i) => Padding(
                              padding: const EdgeInsets.only(bottom: 4),
                              child: Text(
                                '${i + 1}. ${_current.requirements[i].title}',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: ModuleGColors.textSecondary,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(height: 14),
                    Text('DEADLINE', style: ModuleGTypography.sectionLabel()),
                    const SizedBox(height: 6),
                    InkWell(
                      onTap: _pickDeadline,
                      borderRadius: BorderRadius.circular(13),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 12,
                        ),
                        decoration: BoxDecoration(
                          color: ModuleGColors.surface,
                          borderRadius: BorderRadius.circular(13),
                          border: Border.all(
                            color: ModuleGColors.border,
                            width: 1.5,
                          ),
                        ),
                        child: Row(
                          children: [
                            const Icon(
                              Icons.event_outlined,
                              size: 18,
                              color: ModuleGColors.ink,
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                ModuleGDates.formatDateTime(_deadline),
                                style: const TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                            const Text(
                              'Edit',
                              style: TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                color: ModuleGColors.yellowText,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'LOCATION & REMOTE',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 6),
                    SwitchListTile.adaptive(
                      contentPadding: EdgeInsets.zero,
                      value: _isRemote,
                      activeTrackColor: ModuleGColors.primary,
                      title: const Text(
                        'Remote Collaboration',
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      onChanged: (v) => setState(() {
                        _isDirty = true;
                        _isRemote = v;
                      }),
                    ),
                    TextField(
                      controller: _locationCtrl,
                      decoration: _inputDecoration('City / Location'),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'BRIEF DESCRIPTION',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _descriptionCtrl,
                      maxLines: 4,
                      decoration: _inputDecoration('Brief description'),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      'ADDENDUM NOTE (APPENDED TO DESCRIPTION)',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _addendumCtrl,
                      maxLines: 3,
                      decoration: _inputDecoration(
                        'Add clarification or schedule update (note: backend does not auto-notify applicants on edits)…',
                      ),
                    ),
                    const SizedBox(height: 16),
                    Row(
                      children: [
                        if (_current.status == ModuleGAssignmentStatus.published)
                          Expanded(
                            child: ModuleGPillButton(
                              label: 'Close Brief',
                              style: ModuleGButtonStyle.outline,
                              compact: true,
                              onPressed: () => _closeBrief(applicantsCount),
                            ),
                          ),
                        if (_current.status == ModuleGAssignmentStatus.published)
                          const SizedBox(width: 8),
                        Expanded(
                          child: ModuleGPillButton(
                            label: 'Cancel Brief',
                            style: ModuleGButtonStyle.danger,
                            compact: true,
                            onPressed: () => _cancelBrief(applicantsCount),
                          ),
                        ),
                      ],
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
                  label: 'Save Changes',
                  style: ModuleGButtonStyle.primary,
                  fullWidth: true,
                  isLoading: _isSaving,
                  onPressed:
                      _isSaving ? null : () => _saveChanges(applicantsCount),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  InputDecoration _inputDecoration(String hint) {
    return InputDecoration(
      hintText: hint,
      filled: true,
      fillColor: ModuleGColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.border, width: 1.5),
      ),
      disabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.divider, width: 1.5),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.ink, width: 1.5),
      ),
    );
  }
}
