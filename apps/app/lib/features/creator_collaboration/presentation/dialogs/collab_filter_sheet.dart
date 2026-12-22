import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../module_g/domain/entities/module_g_entities.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../domain/entities/creator_collab_entities.dart';

class CollabFilterSheet extends StatefulWidget {
  final CollabDiscoveryFilter initialFilter;
  final List<TaxonomyCategory> categories;
  final List<TaxonomySkill> skills;

  const CollabFilterSheet({
    super.key,
    required this.initialFilter,
    required this.categories,
    required this.skills,
  });

  static Future<CollabDiscoveryFilter?> show(
    BuildContext context, {
    required CollabDiscoveryFilter currentFilter,
    List<TaxonomyCategory> categories = const [],
    List<TaxonomySkill> skills = const [],
  }) {
    return showModalBottomSheet<CollabDiscoveryFilter>(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => CollabFilterSheet(
        initialFilter: currentFilter,
        categories: categories,
        skills: skills,
      ),
    );
  }

  @override
  State<CollabFilterSheet> createState() => _CollabFilterSheetState();
}

class _CollabFilterSheetState extends State<CollabFilterSheet> {
  late CollabDiscoveryFilter _filter;
  late final TextEditingController _cityController;
  late final TextEditingController _countryController;
  late final TextEditingController _vibeController;

  @override
  void initState() {
    super.initState();
    _filter = widget.initialFilter;
    _cityController = TextEditingController(text: _filter.city ?? '');
    _countryController = TextEditingController(text: _filter.countryCode ?? '');
    _vibeController = TextEditingController(text: _filter.vibe ?? '');
  }

  @override
  void dispose() {
    _cityController.dispose();
    _countryController.dispose();
    _vibeController.dispose();
    super.dispose();
  }

  void _applyAndClose() {
    final city = _cityController.text.trim();
    final country = _countryController.text.trim().toUpperCase();
    final vibe = _vibeController.text.trim().toLowerCase().replaceAll(' ', '-');

    Navigator.pop(
      context,
      _filter.copyWith(
        city: city.isEmpty ? null : city,
        clearCity: city.isEmpty,
        countryCode: country.length == 2 ? country : null,
        clearCountry: country.length != 2,
        vibe: vibe.length >= 2 ? vibe : null,
        clearVibe: vibe.length < 2,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.viewInsetsOf(context).bottom;
    return SafeArea(
      top: false,
      child: Container(
        margin: EdgeInsets.only(top: 40, bottom: bottomInset),
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * 0.88,
        ),
        decoration: const BoxDecoration(
          color: ModuleGColors.surface,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 10),
            Container(
              width: 42,
              height: 4,
              decoration: BoxDecoration(
                color: ModuleGColors.border,
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 14, 10),
              child: Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Filter Collaborations',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w900,
                        color: ModuleGColors.ink,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: () {
                      setState(() {
                        _filter = const CollabDiscoveryFilter();
                        _cityController.clear();
                        _countryController.clear();
                        _vibeController.clear();
                      });
                    },
                    child: const Text(
                      'Reset All',
                      style: TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ),
                ],
              ),
            ),
            const Divider(height: 1, color: ModuleGColors.divider),
            Flexible(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('SORT BY', style: ModuleGTypography.sectionLabel()),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final sortOpt in CollabSortOption.values)
                          ModuleGChip(
                            label: sortOpt.label,
                            selected: _filter.sort == sortOpt,
                            onTap: () => setState(
                              () => _filter = _filter.copyWith(sort: sortOpt),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),

                    Text('WORK MODE', style: ModuleGTypography.sectionLabel()),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        ModuleGChip(
                          label: 'All Modes',
                          selected: _filter.workMode == null,
                          onTap: () => setState(
                            () => _filter = _filter.copyWith(clearWorkMode: true),
                          ),
                        ),
                        for (final mode in const [
                          CollabWorkMode.remote,
                          CollabWorkMode.hybrid,
                          CollabWorkMode.inPerson,
                        ])
                          ModuleGChip(
                            label: mode.label,
                            selected: _filter.workMode == mode,
                            onTap: () => setState(
                              () => _filter = _filter.copyWith(workMode: mode),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    SwitchListTile.adaptive(
                      contentPadding: EdgeInsets.zero,
                      title: const Text(
                        'Include remote collaborations',
                        style: TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      value: _filter.includeRemote,
                      activeColor: AppColors.textPrimary,
                      onChanged: (v) => setState(
                        () => _filter = _filter.copyWith(includeRemote: v),
                      ),
                    ),
                    const SizedBox(height: 10),

                    if (widget.categories.isNotEmpty) ...[
                      Text('CATEGORY', style: ModuleGTypography.sectionLabel()),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          ModuleGChip(
                            label: 'Any Category',
                            selected: _filter.categoryId == null,
                            onTap: () => setState(
                              () =>
                                  _filter = _filter.copyWith(clearCategory: true),
                            ),
                          ),
                          for (final cat in widget.categories)
                            ModuleGChip(
                              label: cat.name,
                              selected: _filter.categoryId == cat.id,
                              onTap: () => setState(
                                () => _filter = _filter.copyWith(categoryId: cat.id),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 16),
                    ],

                    if (widget.skills.isNotEmpty) ...[
                      Text(
                        'SKILLS (${_filter.skillIds.length}/10)',
                        style: ModuleGTypography.sectionLabel(),
                      ),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final skill in widget.skills.take(18))
                            ModuleGChip(
                              label: skill.name,
                              selected: _filter.skillIds.contains(skill.id),
                              onTap: () {
                                final next = [..._filter.skillIds];
                                if (next.contains(skill.id)) {
                                  next.remove(skill.id);
                                } else if (next.length < 10) {
                                  next.add(skill.id);
                                }
                                setState(
                                  () => _filter =
                                      _filter.copyWith(skillIds: next),
                                );
                              },
                            ),
                        ],
                      ),
                      const SizedBox(height: 16),
                    ],

                    Text(
                      'LOCATION & VIBE',
                      style: ModuleGTypography.sectionLabel(),
                    ),
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          flex: 2,
                          child: TextField(
                            controller: _cityController,
                            decoration: InputDecoration(
                              labelText: 'City (optional)',
                              hintText: 'e.g. Mumbai',
                              filled: true,
                              fillColor: ModuleGColors.bgPrimary,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(14),
                                borderSide: const BorderSide(
                                  color: ModuleGColors.border,
                                ),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: TextField(
                            controller: _countryController,
                            maxLength: 2,
                            textCapitalization: TextCapitalization.characters,
                            decoration: InputDecoration(
                              labelText: 'Country',
                              hintText: 'IN',
                              counterText: '',
                              filled: true,
                              fillColor: ModuleGColors.bgPrimary,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(14),
                                borderSide: const BorderSide(
                                  color: ModuleGColors.border,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _vibeController,
                      maxLength: 32,
                      decoration: InputDecoration(
                        labelText: 'Vibe tag (optional)',
                        hintText: 'e.g. editorial',
                        counterText: '',
                        filled: true,
                        fillColor: ModuleGColors.bgPrimary,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(
                            color: ModuleGColors.border,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const Divider(height: 1, color: ModuleGColors.divider),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
              child: ModuleGPillButton(
                label: 'Apply Filters',
                style: ModuleGButtonStyle.primary,
                fullWidth: true,
                onPressed: _applyAndClose,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
