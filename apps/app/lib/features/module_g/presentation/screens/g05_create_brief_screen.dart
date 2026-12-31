import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../domain/entities/module_g_entities.dart';
import '../controllers/module_g_controllers.dart';
import '../dialogs/module_g_dialogs.dart';
import '../theme/module_g_theme.dart';
import '../widgets/authorized_assignment_guard.dart';
import '../widgets/module_g_widgets.dart';
import 'g06_preview_publish_screen.dart';
import 'g07_manage_assignment_screen.dart';

/// Immutable snapshot passed from G05 Composer to G06 Preview & Publish.
@immutable
class BrandBriefComposerData {
  final String title;
  final String? categoryId;
  final String? categoryName;
  final List<AssignmentRequirementEntity> requirements;
  final ModuleGBudgetType budgetType;
  final int budgetMinRupees;
  final int budgetMaxRupees;
  final DateTime deadline;
  final bool isRemote;
  final String location;
  final String description;
  final String additionalTermsSummary;

  const BrandBriefComposerData({
    required this.title,
    this.categoryId,
    this.categoryName,
    required this.requirements,
    required this.budgetType,
    required this.budgetMinRupees,
    required this.budgetMaxRupees,
    required this.deadline,
    required this.isRemote,
    required this.location,
    required this.description,
    this.additionalTermsSummary = '',
  });

  String get fullDescriptionForApi {
    final trimmed = description.trim();
    if (additionalTermsSummary.trim().isEmpty) return trimmed;
    return '$trimmed\n\n[Additional Campaign Terms]\n${additionalTermsSummary.trim()}';
  }

  AssignmentEntity toPreviewAssignment(UserRoleContext? roleContext) {
    final minMinor = ModuleGMoney.rupeesToMinorUnits(budgetMinRupees);
    final maxMinor = budgetType == ModuleGBudgetType.fixed
        ? minMinor
        : ModuleGMoney.rupeesToMinorUnits(budgetMaxRupees);
    final now = DateTime.now();
    return AssignmentEntity(
      id: 'preview-draft',
      brandId: roleContext?.brandProfileId ?? '',
      categoryId: categoryId,
      categoryName: categoryName,
      title: title.trim().isEmpty ? 'Untitled Brief' : title.trim(),
      description: fullDescriptionForApi,
      budgetType: budgetType,
      budgetMinMinor: minMinor,
      budgetMaxMinor: maxMinor,
      currency: 'INR',
      deadline: deadline,
      isRemote: isRemote,
      location: location.trim().isEmpty ? null : location.trim(),
      status: ModuleGAssignmentStatus.published,
      version: 1,
      requirements: requirements,
      createdAt: now,
      updatedAt: now,
      brand: AssignmentBrandSummary(
        brandId: roleContext?.brandProfileId ?? '',
        companyName: roleContext?.brandName,
        avatarUrl: roleContext?.brandAvatarUrl,
        isVerified: roleContext?.isBrandVerified ?? false,
      ),
    );
  }
}

/// G05: Brand Paid Brief Composer (with Creator Collab -> Building state override).
class G05CreateBriefScreen extends ConsumerStatefulWidget {
  final String? initialCreatorCollabMode;

  const G05CreateBriefScreen({super.key, this.initialCreatorCollabMode});

  @override
  ConsumerState<G05CreateBriefScreen> createState() =>
      _G05CreateBriefScreenState();
}

class _G05CreateBriefScreenState extends ConsumerState<G05CreateBriefScreen> {
  final _titleCtrl = TextEditingController();
  final _budgetMinCtrl = TextEditingController();
  final _budgetMaxCtrl = TextEditingController();
  final _locationCtrl = TextEditingController();
  final _descriptionCtrl = TextEditingController();
  final _customReqCtrl = TextEditingController();
  final _giftingNoteCtrl = TextEditingController();
  final _languageCtrl = TextEditingController();

  String? _selectedCategoryId;
  String? _selectedCategoryName;
  ModuleGBudgetType _budgetType = ModuleGBudgetType.range;
  DateTime _deadline = DateTime.now().add(const Duration(days: 7));
  bool _isRemote = true;
  bool _hasProductGifting = false;
  final Set<String> _selectedDeliverableTypes = {};
  final List<AssignmentRequirementEntity> _requirements = [];
  final Set<String> _selectedUsageRights = {};
  String? _selectedCreatorTier;

  bool _isDirty = false;
  bool _loadedDraft = false;
  bool _navigatingToPreview = false;
  String? _validationError;

  static const List<String> _deliverableChips = [
    'Reels',
    'Stories',
    'YouTube',
    'UGC Raw',
    'Carousel',
  ];

  static const List<String> _usageChips = [
    'Paid Ads 30d',
    'Organic Only',
    '15d Exclusivity',
  ];

  static const List<String> _tierChips = ['Nano', 'Micro', 'Macro'];

  @override
  void initState() {
    super.initState();
    _restoreLocalDraft();
    for (final ctrl in [
      _titleCtrl,
      _budgetMinCtrl,
      _budgetMaxCtrl,
      _locationCtrl,
      _descriptionCtrl,
      _giftingNoteCtrl,
      _languageCtrl,
    ]) {
      ctrl.addListener(_markDirty);
    }
  }

  @override
  void dispose() {
    _titleCtrl.dispose();
    _budgetMinCtrl.dispose();
    _budgetMaxCtrl.dispose();
    _locationCtrl.dispose();
    _descriptionCtrl.dispose();
    _customReqCtrl.dispose();
    _giftingNoteCtrl.dispose();
    _languageCtrl.dispose();
    super.dispose();
  }

  void _markDirty() {
    if (_loadedDraft && !_isDirty && mounted) {
      setState(() => _isDirty = true);
    }
  }

  Future<void> _restoreLocalDraft() async {
    final userId = ref.read(moduleGRoleContextProvider).valueOrNull?.userId;
    final draft = await ref
        .read(moduleGLocalDataSourceProvider)
        .getLocalBriefDraft(userId: userId);
    if (!mounted) return;
    if (draft != null && draft.isNotEmpty) {
      setState(() {
        _titleCtrl.text = (draft['title'] ?? '').toString();
        _selectedCategoryId = draft['categoryId'] as String?;
        _selectedCategoryName = draft['categoryName'] as String?;
        _budgetType = ModuleGBudgetType.fromString(
          draft['budgetType'] as String?,
        );
        final minR = draft['budgetMinRupees']?.toString() ?? '';
        final maxR = draft['budgetMaxRupees']?.toString() ?? '';
        _budgetMinCtrl.text = minR;
        _budgetMaxCtrl.text = maxR;
        final savedDeadline = DateTime.tryParse(
          (draft['deadline'] ?? '').toString(),
        );
        if (savedDeadline != null && savedDeadline.isAfter(DateTime.now())) {
          _deadline = savedDeadline;
        }
        _isRemote = draft['isRemote'] as bool? ?? true;
        _locationCtrl.text = (draft['location'] ?? '').toString();
        _descriptionCtrl.text = (draft['description'] ?? '').toString();
        final reqs = draft['requirements'] as List<dynamic>? ?? const [];
        _requirements
          ..clear()
          ..addAll(
            reqs.whereType<Map>().map(
              (m) => AssignmentRequirementEntity(
                id: 'draft-${_requirements.length}',
                title: (m['title'] ?? '').toString(),
                isMandatory: m['isMandatory'] as bool? ?? true,
              ),
            ),
          );
        _hasProductGifting = draft['hasProductGifting'] as bool? ?? false;
        _giftingNoteCtrl.text = (draft['giftingNote'] ?? '').toString();
        _languageCtrl.text = (draft['language'] ?? '').toString();
        _selectedCreatorTier = draft['creatorTier'] as String?;
        final usage = draft['usageRights'] as List<dynamic>? ?? const [];
        _selectedUsageRights
          ..clear()
          ..addAll(usage.map((e) => e.toString()));
      });
    }
    _loadedDraft = true;
  }

  Future<void> _saveLocalDraft() async {
    final userId = ref.read(moduleGRoleContextProvider).valueOrNull?.userId;
    await ref.read(moduleGLocalDataSourceProvider).saveLocalBriefDraft(
      {
      'title': _titleCtrl.text,
      'categoryId': _selectedCategoryId,
      'categoryName': _selectedCategoryName,
      'budgetType': _budgetType.apiValue,
      'budgetMinRupees': _budgetMinCtrl.text,
      'budgetMaxRupees': _budgetMaxCtrl.text,
      'deadline': _deadline.toUtc().toIso8601String(),
      'isRemote': _isRemote,
      'location': _locationCtrl.text,
      'description': _descriptionCtrl.text,
      'requirements': _requirements
          .map((r) => {'title': r.title, 'isMandatory': r.isMandatory})
          .toList(),
      'hasProductGifting': _hasProductGifting,
      'giftingNote': _giftingNoteCtrl.text,
      'language': _languageCtrl.text,
      'creatorTier': _selectedCreatorTier,
      'usageRights': _selectedUsageRights.toList(),
      },
      userId: userId,
    );
    if (!mounted) return;
    setState(() => _isDirty = false);
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text(
          'Saved locally on this device. Publishing to backend happens from Preview & Publish.',
        ),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  Future<void> _confirmClose() async {
    if (!_isDirty) {
      if (mounted) Navigator.maybePop(context);
      return;
    }
    final discard = await ModuleGDialogs.showDiscardChanges(context);
    if (discard && mounted) {
      Navigator.pop(context);
    }
  }

  void _toggleDeliverableChip(String label) {
    setState(() {
      _isDirty = true;
      if (_selectedDeliverableTypes.contains(label)) {
        _selectedDeliverableTypes.remove(label);
        _requirements.removeWhere((r) => r.title == label);
      } else {
        _selectedDeliverableTypes.add(label);
        if (!_requirements.any((r) => r.title == label)) {
          _requirements.add(
            AssignmentRequirementEntity(
              id: 'req-${DateTime.now().microsecondsSinceEpoch}',
              title: label,
              isMandatory: true,
            ),
          );
        }
      }
    });
  }

  void _addCustomRequirement() {
    final text = _customReqCtrl.text.trim();
    if (text.isEmpty) return;
    setState(() {
      _isDirty = true;
      _requirements.add(
        AssignmentRequirementEntity(
          id: 'req-${DateTime.now().microsecondsSinceEpoch}',
          title: text,
          isMandatory: true,
        ),
      );
      _customReqCtrl.clear();
    });
  }

  Future<void> _pickDeadline() async {
    final now = DateTime.now();
    final initialDate = _deadline.isAfter(now)
        ? _deadline
        : now.add(const Duration(days: 3));
    final pickedDate = await showDatePicker(
      context: context,
      initialDate: initialDate,
      firstDate: now,
      lastDate: now.add(const Duration(days: 365)),
    );
    if (pickedDate == null || !mounted) return;
    final pickedTime = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(initialDate),
    );
    if (!mounted) return;
    final time = pickedTime ?? const TimeOfDay(hour: 23, minute: 59);
    setState(() {
      _isDirty = true;
      _deadline = DateTime(
        pickedDate.year,
        pickedDate.month,
        pickedDate.day,
        time.hour,
        time.minute,
      );
    });
  }

  String _buildAdditionalTermsSummary() {
    final lines = <String>[];
    if (_hasProductGifting) {
      final note = _giftingNoteCtrl.text.trim();
      lines.add(
        note.isEmpty
            ? '• Product Gifting / Kit included'
            : '• Product Gifting / Kit: $note',
      );
    }
    if (_selectedUsageRights.isNotEmpty) {
      lines.add('• Usage Rights & Exclusivity: ${_selectedUsageRights.join(', ')}');
    }
    if (_selectedCreatorTier != null) {
      lines.add('• Preferred Creator Tier: $_selectedCreatorTier');
    }
    if (_languageCtrl.text.trim().isNotEmpty) {
      lines.add('• Language: ${_languageCtrl.text.trim()}');
    }
    return lines.join('\n');
  }

  void _resetAllFormFields() {
    _loadedDraft = false;
    for (final ctrl in [
      _titleCtrl,
      _budgetMinCtrl,
      _budgetMaxCtrl,
      _locationCtrl,
      _descriptionCtrl,
      _customReqCtrl,
      _giftingNoteCtrl,
      _languageCtrl,
    ]) {
      ctrl.clear();
    }
    _selectedCategoryId = null;
    _selectedCategoryName = null;
    _budgetType = ModuleGBudgetType.range;
    _deadline = DateTime.now().add(const Duration(days: 7));
    _isRemote = true;
    _hasProductGifting = false;
    _selectedDeliverableTypes.clear();
    _requirements.clear();
    _selectedUsageRights.clear();
    _selectedCreatorTier = null;
    _isDirty = false;
    _validationError = null;
  }

  Future<void> _goToPreview(UserRoleContext? roleContext) async {
    if (_navigatingToPreview) return;
    final title = _titleCtrl.text.trim();
    final desc = _descriptionCtrl.text.trim();
    final minRupees = int.tryParse(_budgetMinCtrl.text.trim());
    final maxRupees = _budgetType == ModuleGBudgetType.fixed
        ? minRupees
        : int.tryParse(_budgetMaxCtrl.text.trim());

    String? error;
    if (roleContext != null && !roleContext.canCreateBrandAssignment) {
      error =
          'Only BRAND accounts with a completed Brand Profile can publish paid briefs.';
    } else if (title.isEmpty || title.length > 200) {
      error = 'Brief title is required (max 200 characters).';
    } else if (minRupees == null || minRupees <= 0) {
      error = 'Enter a valid positive budget amount in ₹.';
    } else if (maxRupees == null || maxRupees < minRupees) {
      error = 'Maximum budget must be greater than or equal to minimum budget.';
    } else if (!_isRemote && _locationCtrl.text.trim().isEmpty) {
      error = 'Enter a city/location for an on-site brief or enable Remote.';
    } else if (!_deadline.isAfter(DateTime.now())) {
      error = 'Deadline must be in the future.';
    } else if (desc.isEmpty) {
      error = 'Brief description is required.';
    }

    if (error != null) {
      setState(() => _validationError = error);
      return;
    }

    setState(() {
      _validationError = null;
      _navigatingToPreview = true;
    });

    final composerData = BrandBriefComposerData(
      title: title,
      categoryId: _selectedCategoryId,
      categoryName: _selectedCategoryName,
      requirements: List<AssignmentRequirementEntity>.from(_requirements),
      budgetType: _budgetType,
      budgetMinRupees: minRupees!,
      budgetMaxRupees: maxRupees!,
      deadline: _deadline,
      isRemote: _isRemote,
      location: _locationCtrl.text.trim(),
      description: desc,
      additionalTermsSummary: _buildAdditionalTermsSummary(),
    );

    final created = await Navigator.of(context).push<AssignmentEntity>(
      MaterialPageRoute<AssignmentEntity>(
        builder: (_) => G06PreviewPublishScreen(draft: composerData),
      ),
    );
    if (!mounted) return;
    if (created != null) {
      _resetAllFormFields();
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (_) => G07ManageAssignmentScreen(
            assignmentId: created.id,
            initialAssignment: created,
          ),
        ),
      );
      return;
    }
    setState(() => _navigatingToPreview = false);
  }

  @override
  Widget build(BuildContext context) {
    final categoriesAsync = ref.watch(taxonomyCategoriesProvider);

    return AuthorizedBrandWorkspaceGuard(
      builder: (roleContext) {
        return PopScope(
          canPop: !_isDirty,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop) _confirmClose();
          },
          child: Scaffold(
            backgroundColor: ModuleGColors.bgPrimary,
            body: SafeArea(
              child: Column(
                children: [
                  ModuleGAppBar(
                    leadingText: 'Post Paid',
                    italicAccent: 'Brief',
                    backIcon: Icons.close_rounded,
                    onBack: _confirmClose,
                    actions: [
                      TextButton(
                        onPressed: _saveLocalDraft,
                        child: const Text(
                          'Save Local',
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                            color: ModuleGColors.ink,
                          ),
                        ),
                      ),
                    ],
                  ),
                  Expanded(
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 20),
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 10,
                          ),
                          decoration: BoxDecoration(
                            color: ModuleGColors.tintYellow,
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: ModuleGColors.highlightBorder,
                              width: 1.5,
                            ),
                          ),
                          child: Row(
                            children: [
                              const ModuleGTag(
                                label: 'BRAND PAID BRIEF',
                                tone: ModuleGTagTone.yellow,
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  'Hiring brief published under your Brand Profile',
                                  style: ModuleGTypography.metadata().copyWith(
                                    color: ModuleGColors.ink,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 14),
                    if (_validationError != null) ...[
                      Container(
                        padding: const EdgeInsets.all(11),
                        decoration: BoxDecoration(
                          color: ModuleGColors.errorBg,
                          borderRadius: BorderRadius.circular(13),
                          border: Border.all(
                            color: ModuleGColors.dangerBorder,
                            width: 1.5,
                          ),
                        ),
                        child: Text(
                          _validationError!,
                          style: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: ModuleGColors.error,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],

                    // 1. Brief Title
                    _FieldBlock(
                      label: '1. BRIEF TITLE',
                      trailing: ValueListenableBuilder<TextEditingValue>(
                        valueListenable: _titleCtrl,
                        builder: (_, val, __) => Text(
                          '${val.text.length}/200',
                          style: ModuleGTypography.mono(fontSize: 10.5),
                        ),
                      ),
                      child: TextField(
                        controller: _titleCtrl,
                        maxLength: 200,
                        decoration: _inputDecoration(
                          'e.g. Summer Launch Reels + Story Sequence',
                        ).copyWith(counterText: ''),
                      ),
                    ),

                    // Category
                    _FieldBlock(
                      label: 'CATEGORY',
                      child: categoriesAsync.when(
                        loading: () => const LinearProgressIndicator(
                          color: ModuleGColors.ink,
                          backgroundColor: ModuleGColors.bgSecondary,
                        ),
                        error: (_, __) => Text(
                          'Categories unavailable right now (optional).',
                          style: ModuleGTypography.metadata(),
                        ),
                        data: (categories) => categories.isEmpty
                            ? Text(
                                'No categories available (optional).',
                                style: ModuleGTypography.metadata(),
                              )
                            : Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: categories.map((cat) {
                                  final selected = _selectedCategoryId == cat.id;
                                  return ModuleGChip(
                                    label: cat.name,
                                    yellowSelected: selected,
                                    onTap: () {
                                      setState(() {
                                        _isDirty = true;
                                        if (selected) {
                                          _selectedCategoryId = null;
                                          _selectedCategoryName = null;
                                        } else {
                                          _selectedCategoryId = cat.id;
                                          _selectedCategoryName = cat.name;
                                        }
                                      });
                                    },
                                  );
                                }).toList(),
                              ),
                      ),
                    ),

                    // 2. Deliverables Builder
                    _FieldBlock(
                      label: '2. DELIVERABLES',
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: _deliverableChips.map((chip) {
                              return ModuleGChip(
                                label: chip,
                                yellowSelected:
                                    _selectedDeliverableTypes.contains(chip),
                                onTap: () => _toggleDeliverableChip(chip),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: TextField(
                                  controller: _customReqCtrl,
                                  onSubmitted: (_) => _addCustomRequirement(),
                                  decoration: _inputDecoration(
                                    'Add specific deliverable (e.g. 2x 30s Reels)',
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              ModuleGPillButton(
                                label: 'Add',
                                style: ModuleGButtonStyle.dark,
                                compact: true,
                                onPressed: _addCustomRequirement,
                              ),
                            ],
                          ),
                          if (_requirements.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            ...List.generate(_requirements.length, (i) {
                              final req = _requirements[i];
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 6),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 11,
                                    vertical: 8,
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
                                      Text(
                                        '${i + 1}.',
                                        style: ModuleGTypography.mono(
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w700,
                                          color: ModuleGColors.ink,
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Expanded(
                                        child: Text(
                                          req.title,
                                          style: const TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w700,
                                            color: ModuleGColors.ink,
                                          ),
                                        ),
                                      ),
                                      GestureDetector(
                                        onTap: () {
                                          setState(() {
                                            _isDirty = true;
                                            _selectedDeliverableTypes
                                                .remove(req.title);
                                            _requirements.removeAt(i);
                                          });
                                        },
                                        child: const Icon(
                                          Icons.close_rounded,
                                          size: 18,
                                          color: ModuleGColors.textMuted,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            }),
                          ],
                        ],
                      ),
                    ),

                    // 3. Budget
                    _FieldBlock(
                      label: '3. BUDGET (INR)',
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: ModuleGBudgetType.values.map((t) {
                              return ModuleGChip(
                                label: t.label,
                                yellowSelected: _budgetType == t,
                                onTap: () {
                                  setState(() {
                                    _isDirty = true;
                                    _budgetType = t;
                                    if (t == ModuleGBudgetType.fixed) {
                                      _budgetMaxCtrl.text = _budgetMinCtrl.text;
                                    }
                                  });
                                },
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 10),
                          LayoutBuilder(
                            builder: (context, constraints) {
                              final stack = constraints.maxWidth < 300 ||
                                  _budgetType == ModuleGBudgetType.fixed;
                              final minField = TextField(
                                controller: _budgetMinCtrl,
                                keyboardType: TextInputType.number,
                                inputFormatters: [
                                  FilteringTextInputFormatter.digitsOnly,
                                ],
                                decoration: _inputDecoration(
                                  _budgetType == ModuleGBudgetType.fixed
                                      ? 'Amount (₹)'
                                      : 'Min (₹)',
                                ).copyWith(prefixText: '₹ '),
                              );
                              if (_budgetType == ModuleGBudgetType.fixed) {
                                return minField;
                              }
                              final maxField = TextField(
                                controller: _budgetMaxCtrl,
                                keyboardType: TextInputType.number,
                                inputFormatters: [
                                  FilteringTextInputFormatter.digitsOnly,
                                ],
                                decoration: _inputDecoration(
                                  'Max (₹)',
                                ).copyWith(prefixText: '₹ '),
                              );
                              if (stack) {
                                return Column(
                                  children: [
                                    minField,
                                    const SizedBox(height: 8),
                                    maxField,
                                  ],
                                );
                              }
                              return Row(
                                children: [
                                  Expanded(child: minField),
                                  const SizedBox(width: 8),
                                  Expanded(child: maxField),
                                ],
                              );
                            },
                          ),
                        ],
                      ),
                    ),

                    // 4-7. Optional Additional Terms (Explicitly appended to description due to backend schema limit)
                    ModuleGCard(
                      padding: const EdgeInsets.all(13),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  'CAMPAIGN TERMS (OPTIONAL)',
                                  style: ModuleGTypography.sectionLabel(),
                                ),
                              ),
                              const ModuleGTag(
                                label: 'Added to Brief Text',
                                tone: ModuleGTagTone.gray,
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Gifting, usage rights, creator tier, and language are stored inside the brief description until dedicated structured fields are added.',
                            style: ModuleGTypography.metadata(),
                          ),
                          const SizedBox(height: 10),
                          SwitchListTile.adaptive(
                            contentPadding: EdgeInsets.zero,
                            value: _hasProductGifting,
                            activeTrackColor: ModuleGColors.primary,
                            title: const Text(
                              'Includes Product Gifting / PR Kit',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w700,
                                color: ModuleGColors.ink,
                              ),
                            ),
                            onChanged: (val) => setState(() {
                              _isDirty = true;
                              _hasProductGifting = val;
                            }),
                          ),
                          if (_hasProductGifting) ...[
                            TextField(
                              controller: _giftingNoteCtrl,
                              decoration: _inputDecoration(
                                'Product kit overview (do not enter private addresses)',
                              ),
                            ),
                            const SizedBox(height: 10),
                          ],
                          Text(
                            'Usage Rights & Exclusivity',
                            style: ModuleGTypography.fieldLabel(),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: _usageChips.map((chip) {
                              final selected = _selectedUsageRights.contains(
                                chip,
                              );
                              return ModuleGChip(
                                label: chip,
                                yellowSelected: selected,
                                onTap: () {
                                  setState(() {
                                    _isDirty = true;
                                    if (selected) {
                                      _selectedUsageRights.remove(chip);
                                    } else {
                                      _selectedUsageRights.add(chip);
                                    }
                                  });
                                },
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 10),
                          Text(
                            'Preferred Creator Tier (Advisory)',
                            style: ModuleGTypography.fieldLabel(),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: _tierChips.map((tier) {
                              final selected = _selectedCreatorTier == tier;
                              return ModuleGChip(
                                label: tier,
                                yellowSelected: selected,
                                onTap: () {
                                  setState(() {
                                    _isDirty = true;
                                    _selectedCreatorTier =
                                        selected ? null : tier;
                                  });
                                },
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            controller: _languageCtrl,
                            decoration: _inputDecoration(
                              'Language preference (e.g. English, Hindi)',
                            ),
                          ),
                        ],
                      ),
                    ),

                    // 8-9. Deadline (Single backend field)
                    _FieldBlock(
                      label: 'APPLICATION & DELIVERY DEADLINE',
                      child: InkWell(
                        onTap: _pickDeadline,
                        borderRadius: BorderRadius.circular(13),
                        child: Container(
                          width: double.infinity,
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
                                    color: ModuleGColors.ink,
                                  ),
                                ),
                              ),
                              const Text(
                                'Change',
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
                    ),

                    // 10. City / Remote
                    _FieldBlock(
                      label: 'LOCATION & MODE',
                      child: Column(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: ModuleGColors.surface,
                              borderRadius: BorderRadius.circular(13),
                              border: Border.all(
                                color: ModuleGColors.border,
                                width: 1.5,
                              ),
                            ),
                            child: SwitchListTile.adaptive(
                              contentPadding: EdgeInsets.zero,
                              value: _isRemote,
                              activeTrackColor: ModuleGColors.primary,
                              title: const Text(
                                'Remote Opportunity',
                                style: TextStyle(
                                  fontSize: 13.5,
                                  fontWeight: FontWeight.w700,
                                  color: ModuleGColors.ink,
                                ),
                              ),
                              onChanged: (val) => setState(() {
                                _isDirty = true;
                                _isRemote = val;
                              }),
                            ),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _locationCtrl,
                            decoration: _inputDecoration(
                              _isRemote
                                  ? 'Optional city preference (e.g. Mumbai)'
                                  : 'Required shoot city (e.g. Mumbai, Delhi)',
                            ),
                          ),
                        ],
                      ),
                    ),

                    // 11. Brief & Moodboard Description
                    _FieldBlock(
                      label: 'BRIEF & REQUIREMENTS',
                      trailing: ValueListenableBuilder<TextEditingValue>(
                        valueListenable: _descriptionCtrl,
                        builder: (_, val, __) => Text(
                          '${val.text.trim().length} chars',
                          style: ModuleGTypography.mono(fontSize: 10),
                        ),
                      ),
                      child: TextField(
                        controller: _descriptionCtrl,
                        maxLines: 5,
                        minLines: 4,
                        maxLength: 5000,
                        decoration: _inputDecoration(
                          'Describe the campaign hook, aesthetic moodboard notes, talking points, and creator expectations…',
                        ).copyWith(counterText: ''),
                      ),
                    ),

                    // 12. Brief Attachments gap disclosure
                    ModuleGCard(
                      padding: const EdgeInsets.all(12),
                      margin: EdgeInsets.zero,
                      child: Row(
                        children: [
                          const Icon(
                            Icons.attach_file_rounded,
                            size: 18,
                            color: ModuleGColors.textMuted,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              'Brief moodboard file attachments on creation are pending backend API support; reference links can be placed in the brief text.',
                              style: ModuleGTypography.metadata(),
                            ),
                          ),
                        ],
                      ),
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
                  label: 'Preview & Publish →',
                  style: ModuleGButtonStyle.primary,
                  fullWidth: true,
                  isLoading: _navigatingToPreview,
                  onPressed: _navigatingToPreview
                      ? null
                      : () => _goToPreview(roleContext),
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

  InputDecoration _inputDecoration(String hint) {
    return InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(
        fontSize: 13.5,
        color: ModuleGColors.textMuted,
      ),
      filled: true,
      fillColor: ModuleGColors.surface,
      contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.border, width: 1.5),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(13),
        borderSide: const BorderSide(color: ModuleGColors.ink, width: 1.5),
      ),
    );
  }
}

class _FieldBlock extends StatelessWidget {
  final String label;
  final Widget? trailing;
  final Widget child;

  const _FieldBlock({
    required this.label,
    this.trailing,
    required this.child,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(label, style: ModuleGTypography.sectionLabel()),
              ),
              if (trailing != null) trailing!,
            ],
          ),
          const SizedBox(height: 6),
          child,
        ],
      ),
    );
  }
}
