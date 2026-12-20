import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../theme/module_g_theme.dart';
import '../widgets/module_g_widgets.dart';

/// Shared bottom sheet for creating the Project Workspace & initial Milestones
/// right after an application reaches ACCEPTED status.
class CreateProjectSheet extends ConsumerStatefulWidget {
  final AssignmentEntity assignment;
  final ModuleGApplicationEntity application;

  const CreateProjectSheet({
    super.key,
    required this.assignment,
    required this.application,
  });

  static Future<ModuleGProjectEntity?> show(
    BuildContext context, {
    required AssignmentEntity assignment,
    required ModuleGApplicationEntity application,
  }) {
    return showModalBottomSheet<ModuleGProjectEntity?>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CreateProjectSheet(
        assignment: assignment,
        application: application,
      ),
    );
  }

  @override
  ConsumerState<CreateProjectSheet> createState() => _CreateProjectSheetState();
}

class _MilestoneDraftRow {
  final TextEditingController titleCtrl;
  final TextEditingController descCtrl;
  final TextEditingController amountCtrl;
  DateTime dueDate;

  _MilestoneDraftRow({
    required String title,
    String desc = '',
    required int amountRupees,
    required this.dueDate,
  })  : titleCtrl = TextEditingController(text: title),
        descCtrl = TextEditingController(text: desc),
        amountCtrl = TextEditingController(text: amountRupees.toString());

  void dispose() {
    titleCtrl.dispose();
    descCtrl.dispose();
    amountCtrl.dispose();
  }
}

class _CreateProjectSheetState extends ConsumerState<CreateProjectSheet> {
  late TextEditingController _titleCtrl;
  late TextEditingController _descCtrl;
  final List<_MilestoneDraftRow> _milestones = [];
  bool _isSubmitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _titleCtrl = TextEditingController(text: widget.assignment.title);
    _descCtrl = TextEditingController(text: widget.assignment.description);
    final totalRupees = ModuleGMoney.minorUnitsToRupeesInt(
      widget.application.proposedRateMinor,
    );
    final reqs = widget.assignment.requirements;
    if (reqs.isNotEmpty) {
      final count = reqs.length;
      final base = totalRupees ~/ count;
      final remainder = totalRupees - (base * count);
      for (var i = 0; i < count; i++) {
        _milestones.add(
          _MilestoneDraftRow(
            title: reqs[i].title,
            amountRupees: i == 0 ? base + remainder : base,
            dueDate: widget.assignment.deadline,
          ),
        );
      }
    } else {
      _milestones.add(
        _MilestoneDraftRow(
          title: 'Final Campaign Deliverables',
          amountRupees: totalRupees,
          dueDate: widget.assignment.deadline,
        ),
      );
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    for (final m in _milestones) {
      m.dispose();
    }
    super.dispose();
  }

  void _addMilestone() {
    setState(() {
      _milestones.add(
        _MilestoneDraftRow(
          title: 'Milestone ${_milestones.length + 1}',
          amountRupees: 0,
          dueDate: widget.assignment.deadline,
        ),
      );
    });
  }

  Future<void> _submit() async {
    if (_isSubmitting) return;
    final title = _titleCtrl.text.trim();
    if (title.isEmpty) {
      setState(() => _error = 'Project title is required.');
      return;
    }

    final deliverablesPayload = <Map<String, dynamic>>[];
    var sumRupees = 0;
    for (var i = 0; i < _milestones.length; i++) {
      final m = _milestones[i];
      final mTitle = m.titleCtrl.text.trim();
      final mRupees = int.tryParse(m.amountCtrl.text.trim()) ?? -1;
      if (mTitle.isEmpty) {
        setState(() => _error = 'Milestone #${i + 1} needs a title.');
        return;
      }
      if (mRupees < 0) {
        setState(() => _error = 'Milestone #${i + 1} amount cannot be negative.');
        return;
      }
      sumRupees += mRupees;
      deliverablesPayload.add({
        'title': mTitle,
        if (m.descCtrl.text.trim().isNotEmpty)
          'description': m.descCtrl.text.trim(),
        'amount': ModuleGMoney.rupeesToMinorUnits(mRupees),
        'dueDate': m.dueDate.toUtc().toIso8601String(),
      });
    }

    final agreedRupees = ModuleGMoney.minorUnitsToRupeesInt(
      widget.application.proposedRateMinor,
    );
    if (deliverablesPayload.isNotEmpty && sumRupees > agreedRupees) {
      setState(
        () => _error =
            'Milestone sum (₹$sumRupees) exceeds agreed total (₹$agreedRupees).',
      );
      return;
    }

    setState(() {
      _isSubmitting = true;
      _error = null;
    });

    try {
      final project = await ref
          .read(moduleGRemoteDataSourceProvider)
          .createProject(
            assignmentId: widget.assignment.id,
            applicationId: widget.application.id,
            title: title,
            description: _descCtrl.text.trim(),
            totalAmountMinor: widget.application.proposedRateMinor,
            currency: widget.application.currency,
            deliverables: deliverablesPayload,
          );
      ref.invalidate(myProjectsProvider);
      ref.invalidate(assignmentDetailProvider(widget.assignment.id));
      ref.invalidate(brandMyBriefsProvider);
      if (!mounted) return;
      Navigator.pop(context, project);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isSubmitting = false;
        _error = AppErrorHandler.friendlyMessage(
          e,
          operation: 'module_g.createProject',
        );
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.85,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      expand: false,
      builder: (_, scrollCtrl) => SafeArea(
        top: false,
        child: Container(
          decoration: const BoxDecoration(
            color: ModuleGColors.surface,
            borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
          ),
          child: Column(
            children: [
              const SizedBox(height: 10),
              Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: ModuleGColors.border,
                  borderRadius: BorderRadius.circular(999),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Create Project Workspace',
                            style: ModuleGTypography.cardTitle(),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            'Agreed fee: ${widget.application.proposedRateFormatted}',
                            style: ModuleGTypography.metadata(),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
              ),
              const Divider(height: 1, color: ModuleGColors.divider),
              Expanded(
                child: ListView(
                  controller: scrollCtrl,
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                  children: [
                    if (_error != null) ...[
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: ModuleGColors.errorBg,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: ModuleGColors.dangerBorder),
                        ),
                        child: Text(
                          _error!,
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: ModuleGColors.error,
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                    ],
                    Text(
                      'PROJECT TITLE',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _titleCtrl,
                      decoration: _deco('Project title'),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            'MILESTONES & DELIVERABLES',
                            style: ModuleGTypography.sectionLabel(),
                          ),
                        ),
                        TextButton.icon(
                          onPressed: _addMilestone,
                          icon: const Icon(Icons.add_rounded, size: 16),
                          label: const Text('Add'),
                        ),
                      ],
                    ),
                    ...List.generate(_milestones.length, (i) {
                      final m = _milestones[i];
                      return Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(11),
                        decoration: BoxDecoration(
                          color: ModuleGColors.bgPrimary,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: ModuleGColors.border,
                            width: 1.5,
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Text(
                                  'Milestone #${i + 1}',
                                  style: ModuleGTypography.fieldLabel(),
                                ),
                                const Spacer(),
                                if (_milestones.length > 1)
                                  GestureDetector(
                                    onTap: () => setState(() {
                                      _milestones.removeAt(i).dispose();
                                    }),
                                    child: const Icon(
                                      Icons.delete_outline_rounded,
                                      size: 18,
                                      color: ModuleGColors.error,
                                    ),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            TextField(
                              controller: m.titleCtrl,
                              decoration: _deco('Deliverable title'),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: m.amountCtrl,
                                    keyboardType: TextInputType.number,
                                    inputFormatters: [
                                      FilteringTextInputFormatter.digitsOnly,
                                    ],
                                    decoration: _deco('Amount ₹')
                                        .copyWith(prefixText: '₹ '),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: OutlinedButton.icon(
                                    onPressed: () async {
                                      final d = await showDatePicker(
                                        context: context,
                                        initialDate: m.dueDate.isAfter(
                                          DateTime.now(),
                                        )
                                            ? m.dueDate
                                            : DateTime.now().add(
                                                const Duration(days: 7),
                                              ),
                                        firstDate: DateTime.now(),
                                        lastDate: DateTime.now().add(
                                          const Duration(days: 365),
                                        ),
                                      );
                                      if (d != null && mounted) {
                                        setState(() => m.dueDate = d);
                                      }
                                    },
                                    icon: const Icon(
                                      Icons.event_outlined,
                                      size: 16,
                                    ),
                                    label: Text(
                                      ModuleGDates.formatShortDate(m.dueDate),
                                      style: const TextStyle(fontSize: 11.5),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      );
                    }),
                  ],
                ),
              ),
              Padding(
                padding: EdgeInsets.fromLTRB(
                  16,
                  8,
                  16,
                  12 + MediaQuery.viewInsetsOf(context).bottom,
                ),
                child: ModuleGPillButton(
                  label: 'Initialize Workspace →',
                  style: ModuleGButtonStyle.primary,
                  fullWidth: true,
                  isLoading: _isSubmitting,
                  onPressed: _isSubmitting ? null : _submit,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  InputDecoration _deco(String hint) {
    return InputDecoration(
      hintText: hint,
      filled: true,
      fillColor: ModuleGColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 11, vertical: 10),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: ModuleGColors.border, width: 1.5),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: ModuleGColors.ink, width: 1.5),
      ),
    );
  }
}
