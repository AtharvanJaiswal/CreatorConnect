import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/search_requirements.dart';

class Ai08FilterBottomSheet extends StatefulWidget {
  final SearchRequirements initialRequirements;

  const Ai08FilterBottomSheet({
    super.key,
    required this.initialRequirements,
  });

  static Future<SearchRequirements?> show(
    BuildContext context, {
    required SearchRequirements initialRequirements,
  }) {
    return showModalBottomSheet<SearchRequirements>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => Ai08FilterBottomSheet(
        initialRequirements: initialRequirements,
      ),
    );
  }

  @override
  State<Ai08FilterBottomSheet> createState() => _Ai08FilterBottomSheetState();
}

class _Ai08FilterBottomSheetState extends State<Ai08FilterBottomSheet> {
  static const List<String> _categories = [
    'Technology',
    'Fashion',
    'Beauty',
    'Food',
    'Fitness',
    'Finance',
    'Lifestyle',
    'Gaming',
    'Travel',
    'Education',
  ];

  late final TextEditingController _cityCtrl;
  late final TextEditingController _minBudgetCtrl;
  late final TextEditingController _maxBudgetCtrl;
  late final TextEditingController _minAudienceCtrl;
  late final TextEditingController _maxAudienceCtrl;

  late String _role;
  String? _selectedCategory;
  late bool _cityStrict;
  late bool _isRemote;
  late Set<SocialPlatformTarget> _platforms;
  late AudienceMode _audienceMode;
  late RateUnit _budgetUnit;
  late bool _verifiedOnly;
  late bool _hasPortfolio;
  double? _minRating;
  String? _validationError;

  @override
  void initState() {
    super.initState();
    final r = widget.initialRequirements;
    _role = r.role;
    _selectedCategory = r.category;
    _cityCtrl = TextEditingController(text: r.city ?? '');
    _cityStrict = r.cityLevel == RequirementLevel.required;
    _isRemote = r.isRemote;
    _platforms = Set<SocialPlatformTarget>.from(r.platforms);
    _audienceMode = r.audience?.mode ?? AudienceMode.approximate;
    _minAudienceCtrl = TextEditingController(
      text: r.audience?.min?.toString() ?? r.audience?.target?.toString() ?? '',
    );
    _maxAudienceCtrl = TextEditingController(
      text: r.audience?.max?.toString() ?? '',
    );
    _budgetUnit = r.budget?.unit ?? RateUnit.perCreator;
    _minBudgetCtrl = TextEditingController(
      text: r.budget?.minAmount?.toString() ?? '',
    );
    _maxBudgetCtrl = TextEditingController(
      text: r.budget?.maxAmount?.toString() ?? '',
    );
    _verifiedOnly = r.requireVerified;
    _hasPortfolio = r.requirePortfolio;
    _minRating = r.minRating;
  }

  @override
  void dispose() {
    _cityCtrl.dispose();
    _minBudgetCtrl.dispose();
    _maxBudgetCtrl.dispose();
    _minAudienceCtrl.dispose();
    _maxAudienceCtrl.dispose();
    super.dispose();
  }

  void _apply() {
    final minB = int.tryParse(_minBudgetCtrl.text.trim());
    final maxB = int.tryParse(_maxBudgetCtrl.text.trim());
    if (_minBudgetCtrl.text.trim().isNotEmpty && (minB == null || minB < 0)) {
      setState(() => _validationError = 'Enter a valid minimum budget in ₹.');
      return;
    }
    if (_maxBudgetCtrl.text.trim().isNotEmpty && (maxB == null || maxB < 0)) {
      setState(() => _validationError = 'Enter a valid maximum budget in ₹.');
      return;
    }
    if (minB != null && maxB != null && minB > maxB) {
      setState(
        () => _validationError = 'Minimum budget cannot exceed maximum budget.',
      );
      return;
    }

    final minA = int.tryParse(_minAudienceCtrl.text.trim());
    final maxA = int.tryParse(_maxAudienceCtrl.text.trim());
    if (_minAudienceCtrl.text.trim().isNotEmpty && (minA == null || minA < 0)) {
      setState(() => _validationError = 'Audience size must be a whole number.');
      return;
    }
    if (_maxAudienceCtrl.text.trim().isNotEmpty && (maxA == null || maxA < 0)) {
      setState(() => _validationError = 'Max audience size must be a whole number.');
      return;
    }
    if (minA != null && maxA != null && minA > maxA) {
      setState(
        () => _validationError = 'Min audience cannot exceed max audience.',
      );
      return;
    }

    AudiencePreference? audiencePref;
    if (minA != null || maxA != null) {
      final effMode =
          (minA != null && maxA != null) ? AudienceMode.range : _audienceMode;
      audiencePref = AudiencePreference(
        target: minA ?? maxA,
        min: effMode == AudienceMode.range || effMode == AudienceMode.minimum
            ? minA
            : null,
        max: effMode == AudienceMode.range || effMode == AudienceMode.maximum
            ? maxA
            : null,
        mode: effMode,
        level: effMode == AudienceMode.approximate
            ? RequirementLevel.preferred
            : RequirementLevel.required,
      );
    }

    BudgetPreference? budgetPref;
    if (minB != null || maxB != null) {
      budgetPref = BudgetPreference(
        minAmount: minB,
        maxAmount: maxB,
        currency: 'INR',
        unit: _budgetUnit,
        level: RequirementLevel.required,
        needsUnitClarification: _budgetUnit == RateUnit.unknown,
      );
    }

    final cleanCity = _cityCtrl.text.trim();
    final updated = widget.initialRequirements.copyWith(
      role: _role,
      category: _selectedCategory,
      clearCategory: _selectedCategory == null,
      city: _isRemote ? null : (cleanCity.isNotEmpty ? cleanCity : null),
      clearCity: _isRemote || cleanCity.isEmpty,
      cityLevel:
          _cityStrict ? RequirementLevel.required : RequirementLevel.preferred,
      isRemote: _isRemote,
      platforms: _platforms.toList(),
      audience: audiencePref,
      clearAudience: audiencePref == null,
      budget: budgetPref,
      clearBudget: budgetPref == null,
      requireVerified: _verifiedOnly,
      requirePortfolio: _hasPortfolio,
      minRating: _minRating,
      clearMinRating: _minRating == null,
    );

    Navigator.pop(context, updated);
  }

  void _resetAll() {
    setState(() {
      _role = 'CREATOR';
      _selectedCategory = null;
      _cityCtrl.clear();
      _cityStrict = false;
      _isRemote = false;
      _platforms.clear();
      _audienceMode = AudienceMode.approximate;
      _minAudienceCtrl.clear();
      _maxAudienceCtrl.clear();
      _minBudgetCtrl.clear();
      _maxBudgetCtrl.clear();
      _verifiedOnly = false;
      _hasPortfolio = false;
      _minRating = null;
      _validationError = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;

    return DraggableScrollableSheet(
      initialChildSize: 0.86,
      minChildSize: 0.5,
      maxChildSize: 0.94,
      builder: (context, scrollCtrl) => SafeArea(
        top: false,
        child: Container(
          padding: EdgeInsets.only(bottom: bottomInset),
          decoration: const BoxDecoration(
            color: AppColors.backgroundPrimary,
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 10, 16, 8),
                child: Column(
                  children: [
                    Container(
                      width: 42,
                      height: 4,
                      decoration: BoxDecoration(
                        color: AppColors.border,
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Search Filters',
                                style: AppTypography.headingMedium().copyWith(
                                  fontSize: 17,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              Text(
                                'Synced with your AI prompt & API capabilities',
                                style: AppTypography.caption().copyWith(
                                  color: AppColors.textSecondary,
                                  fontSize: 11.5,
                                ),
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
                  ],
                ),
              ),
              Expanded(
                child: ListView(
                  controller: scrollCtrl,
                  padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
                  children: [
                    if (_validationError != null) ...[
                      Container(
                        margin: const EdgeInsets.only(bottom: 12),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.errorBg,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: AppColors.error),
                        ),
                        child: Text(
                          _validationError!,
                          style: const TextStyle(
                            color: AppColors.error,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ],

                    const _FilterSectionLabel(
                      'Creator Type',
                      tag: 'Server filtered',
                    ),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: [
                        for (final opt in const [
                          ('CREATOR', 'Creators'),
                          ('PROFESSIONAL', 'Production Pros'),
                          ('PODCASTER', 'Podcasters'),
                          ('ALL', 'All Roles'),
                        ])
                          ChoiceChip(
                            label: Text(opt.$2),
                            selected: _role == opt.$1,
                            selectedColor: AppColors.primary,
                            onSelected: (_) => setState(() => _role = opt.$1),
                          ),
                      ],
                    ),
                    const SizedBox(height: 14),

                    const _FilterSectionLabel(
                      'Location',
                      tag: 'Strict = server · Nearby = ranked',
                    ),
                    TextField(
                      controller: _cityCtrl,
                      enabled: !_isRemote,
                      decoration: InputDecoration(
                        filled: true,
                        fillColor: AppColors.surface,
                        hintText: 'e.g. Greater Noida, Noida, Mumbai',
                        prefixIcon: const Icon(Icons.location_on_outlined),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                        ),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(
                          child: CheckboxListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            title: const Text(
                              'Strict city match',
                              style: TextStyle(fontSize: 12.5),
                            ),
                            value: _cityStrict,
                            onChanged: _isRemote
                                ? null
                                : (v) => setState(() => _cityStrict = v ?? false),
                          ),
                        ),
                        Expanded(
                          child: CheckboxListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            title: const Text(
                              'Remote / Pan-India',
                              style: TextStyle(fontSize: 12.5),
                            ),
                            value: _isRemote,
                            onChanged: (v) {
                              setState(() {
                                _isRemote = v ?? false;
                                if (_isRemote) _cityStrict = false;
                              });
                            },
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),

                    const _FilterSectionLabel(
                      'Category / Niche',
                      tag: 'Server filtered',
                    ),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: _categories.map((c) {
                        final selected = _selectedCategory == c;
                        return FilterChip(
                          label: Text(c),
                          selected: selected,
                          selectedColor: AppColors.textPrimary,
                          checkmarkColor: Colors.white,
                          labelStyle: TextStyle(
                            color: selected ? Colors.white : AppColors.textPrimary,
                            fontWeight: FontWeight.w700,
                            fontSize: 12,
                          ),
                          onSelected: (v) => setState(() {
                            _selectedCategory = v ? c : null;
                          }),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),

                    const _FilterSectionLabel(
                      'Platforms & Audience Fit',
                      tag: 'Verified from loaded profiles',
                    ),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: SocialPlatformTarget.values.map((p) {
                        final selected = _platforms.contains(p);
                        return FilterChip(
                          label: Text(p.displayName),
                          selected: selected,
                          selectedColor: AppColors.primary,
                          onSelected: (v) => setState(() {
                            if (v) {
                              _platforms.add(p);
                            } else {
                              _platforms.remove(p);
                            }
                          }),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: [
                        ChoiceChip(
                          label: const Text('Approx (±20%)'),
                          selected: _audienceMode == AudienceMode.approximate,
                          selectedColor: AppColors.primary,
                          onSelected: (_) => setState(
                            () => _audienceMode = AudienceMode.approximate,
                          ),
                        ),
                        ChoiceChip(
                          label: const Text('Minimum'),
                          selected: _audienceMode == AudienceMode.minimum,
                          selectedColor: AppColors.primary,
                          onSelected: (_) => setState(
                            () => _audienceMode = AudienceMode.minimum,
                          ),
                        ),
                        ChoiceChip(
                          label: const Text('Maximum'),
                          selected: _audienceMode == AudienceMode.maximum,
                          selectedColor: AppColors.primary,
                          onSelected: (_) => setState(
                            () => _audienceMode = AudienceMode.maximum,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _minAudienceCtrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              filled: true,
                              fillColor: AppColors.surface,
                              labelText: _audienceMode == AudienceMode.maximum
                                  ? 'Target'
                                  : 'Target / Min',
                              hintText: '10000',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextField(
                            controller: _maxAudienceCtrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              filled: true,
                              fillColor: AppColors.surface,
                              labelText: 'Max (optional)',
                              hintText: '50000',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),

                    const _FilterSectionLabel(
                      'Budget (₹ INR)',
                      tag: 'Filtered against starting rate',
                    ),
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _minBudgetCtrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              filled: true,
                              fillColor: AppColors.surface,
                              labelText: 'Min ₹',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: TextField(
                            controller: _maxBudgetCtrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              filled: true,
                              fillColor: AppColors.surface,
                              labelText: 'Max ₹',
                              hintText: '15000',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(14),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: [
                        RateUnit.perCreator,
                        RateUnit.perVideo,
                        RateUnit.perReel,
                        RateUnit.totalBudget,
                      ].map((u) {
                        return ChoiceChip(
                          label: Text(u.displayLabel),
                          selected: _budgetUnit == u,
                          selectedColor: AppColors.primary,
                          onSelected: (_) => setState(() => _budgetUnit = u),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),

                    const _FilterSectionLabel(
                      'Quality & Verification',
                      tag: 'Verification is server filtered',
                    ),
                    Wrap(
                      spacing: 7,
                      runSpacing: 7,
                      children: [
                        FilterChip(
                          label: const Text('Verified Only'),
                          selected: _verifiedOnly,
                          selectedColor: AppColors.primary,
                          onSelected: (v) => setState(() => _verifiedOnly = v),
                        ),
                        FilterChip(
                          label: const Text('With Portfolio'),
                          selected: _hasPortfolio,
                          selectedColor: AppColors.primary,
                          onSelected: (v) => setState(() => _hasPortfolio = v),
                        ),
                        FilterChip(
                          label: const Text('4.5★+ Rating'),
                          selected: (_minRating ?? 0) >= 4.5,
                          selectedColor: AppColors.primary,
                          onSelected: (v) =>
                              setState(() => _minRating = v ? 4.5 : null),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                child: Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        onPressed: _resetAll,
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 48),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text('Reset'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 2,
                      child: ElevatedButton(
                        onPressed: _apply,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(0, 48),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Apply Filters',
                          style: TextStyle(fontWeight: FontWeight.w800),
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
}

class _FilterSectionLabel extends StatelessWidget {
  final String title;
  final String tag;

  const _FilterSectionLabel(this.title, {required this.tag});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 7),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            title,
            style: const TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          Text(
            tag,
            style: const TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }
}
