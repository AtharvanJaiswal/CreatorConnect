import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';

class D07FilterBottomSheet extends ConsumerStatefulWidget {
  const D07FilterBottomSheet({super.key});

  static Future<void> show(BuildContext context) {
    return showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => const D07FilterBottomSheet(),
    );
  }

  @override
  ConsumerState<D07FilterBottomSheet> createState() =>
      _D07FilterBottomSheetState();
}

class _D07FilterBottomSheetState extends ConsumerState<D07FilterBottomSheet> {
  late FilterState _tempFilter;
  late TextEditingController _cityController;
  int _activeSection = 0;

  static const List<String> _allCategories = [
    'Fashion',
    'Beauty',
    'Tech',
    'Food & Culinary',
    'Travel & Lifestyle',
    'Fitness & Health',
    'Film & Edit',
    'Gaming & Esports',
  ];

  static const List<String> _hubCities = [
    'Mumbai',
    'Delhi NCR',
    'Bengaluru',
    'Hyderabad',
    'Pune',
    'Noida',
  ];

  @override
  void initState() {
    super.initState();
    _tempFilter = ref.read(filterStateProvider);
    _cityController = TextEditingController(text: _tempFilter.city ?? '');
  }

  @override
  void dispose() {
    _cityController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final activeCount = _tempFilter.activeFilterCount;
    final bottomInset = MediaQuery.of(context).viewInsets.bottom;

    return Padding(
      padding: EdgeInsets.only(bottom: bottomInset),
      child: Container(
        height: MediaQuery.sizeOf(context).height * 0.86,
        decoration: const BoxDecoration(
          color: AppColors.backgroundPrimary,
          borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
          border: Border(
            top: BorderSide(color: AppColors.textPrimary, width: 1.5),
          ),
        ),
        child: SafeArea(
          top: false,
          child: Column(
            children: [
              // Handle & Header
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
                child: Column(
                  children: [
                    Center(
                      child: Container(
                        width: 40,
                        height: 4,
                        decoration: BoxDecoration(
                          color: AppColors.disabled,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            'Filter Creators & Brands',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTypography.headingLarge().copyWith(
                              fontSize: 18,
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        TextButton(
                          onPressed: () async {
                            final confirm =
                                await PopDialogs.showResetFiltersConfirmation(
                                  context,
                                );
                            if (confirm == true) {
                              setState(() {
                                _tempFilter = const FilterState();
                                _cityController.clear();
                              });
                            }
                          },
                          child: const Text(
                            'Reset All',
                            style: TextStyle(
                              color: AppColors.textSecondary,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),

              // Two-Part Tab Switcher
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 20,
                  vertical: 6,
                ),
                child: Container(
                  height: 40,
                  padding: const EdgeInsets.all(3),
                  decoration: BoxDecoration(
                    color: AppColors.backgroundSecondary,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: _sectionTab(
                          label: '1. Role, Niche & City',
                          selected: _activeSection == 0,
                          onTap: () => setState(() => _activeSection = 0),
                        ),
                      ),
                      Expanded(
                        child: _sectionTab(
                          label: '2. Budget & Trust',
                          selected: _activeSection == 1,
                          onTap: () => setState(() => _activeSection = 1),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // Scrollable Filter Body
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
                  child: _activeSection == 0
                      ? _buildPart1Section()
                      : _buildPart2Section(),
                ),
              ),

              // Sticky Apply CTA
              Container(
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
                decoration: const BoxDecoration(
                  color: AppColors.surface,
                  border: Border(top: BorderSide(color: AppColors.divider)),
                ),
                child: SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: ElevatedButton(
                    onPressed: () {
                      final trimmedCity = _cityController.text.trim();
                      final updated = _tempFilter.copyWith(
                        city: trimmedCity.isEmpty ? null : trimmedCity,
                        clearCity: trimmedCity.isEmpty,
                      );
                      ref.read(filterStateProvider.notifier).setFilter(updated);
                      Navigator.pop(context);
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    child: Text(
                      activeCount > 0
                          ? 'Show Results ($activeCount filters) →'
                          : 'Show Results →',
                      style: const TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _sectionTab({
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        decoration: BoxDecoration(
          color: selected ? AppColors.textPrimary : Colors.transparent,
          borderRadius: BorderRadius.circular(999),
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w800,
            color: selected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  Widget _buildPart1Section() {
    final apiCategories =
        ref.watch(taxonomyCategoriesProvider).valueOrNull ?? const [];
    final categoryNames = apiCategories.isNotEmpty
        ? apiCategories.map((c) => c.name).where((n) => n.isNotEmpty).toList()
        : _allCategories;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'ROLE',
          style: TextStyle(
            fontWeight: FontWeight.w800,
            fontSize: 10.5,
            letterSpacing: 0.8,
            color: AppColors.textMuted,
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: DiscoveryRole.values.map((role) {
            final isSelected = _tempFilter.role == role;
            return ChoiceChip(
              label: Text(role.displayName),
              selected: isSelected,
              onSelected: (sel) {
                if (sel) {
                  setState(() => _tempFilter = _tempFilter.copyWith(role: role));
                }
              },
              selectedColor: AppColors.textPrimary,
              backgroundColor: AppColors.surface,
              labelStyle: TextStyle(
                color: isSelected ? Colors.white : AppColors.textSecondary,
                fontWeight: FontWeight.w800,
                fontSize: 12,
              ),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(999),
                side: BorderSide(
                  color: isSelected ? AppColors.textPrimary : AppColors.border,
                ),
              ),
            );
          }).toList(),
        ),
        const SizedBox(height: 20),

        const Text(
          'NICHE / CATEGORY (PRIMARY)',
          style: TextStyle(
            fontWeight: FontWeight.w800,
            fontSize: 10.5,
            letterSpacing: 0.8,
            color: AppColors.textMuted,
          ),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: categoryNames.map((cat) {
            final isSelected = _tempFilter.categories.contains(cat);
            return ChoiceChip(
              label: Text(cat),
              selected: isSelected,
              onSelected: (sel) {
                setState(() {
                  _tempFilter = _tempFilter.copyWith(
                    categories: sel ? [cat] : const [],
                  );
                });
              },
              selectedColor: AppColors.textPrimary,
              backgroundColor: AppColors.surface,
              labelStyle: TextStyle(
                fontWeight: FontWeight.w700,
                fontSize: 12,
                color: isSelected ? Colors.white : AppColors.textSecondary,
              ),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(999),
                side: BorderSide(
                  color: isSelected ? AppColors.textPrimary : AppColors.border,
                ),
              ),
            );
          }).toList(),
        ),
        const SizedBox(height: 20),

        const Text(
          'CITY MATCH (EXACT CITY FILTER)',
          style: TextStyle(
            fontWeight: FontWeight.w800,
            fontSize: 10.5,
            letterSpacing: 0.8,
            color: AppColors.textMuted,
          ),
        ),
        const SizedBox(height: 8),
        Container(
          height: 42,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: AppColors.border, width: 1.5),
          ),
          child: Row(
            children: [
              const Icon(
                Icons.location_on_outlined,
                size: 16,
                color: AppColors.textMuted,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _cityController,
                  onChanged: (v) {
                    final cleaned = v.trim();
                    setState(() {
                      _tempFilter = _tempFilter.copyWith(
                        city: cleaned.isEmpty ? null : cleaned,
                        clearCity: cleaned.isEmpty,
                      );
                    });
                  },
                  style: const TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                  ),
                  decoration: const InputDecoration(
                    hintText: 'Enter city (e.g. Mumbai)…',
                    hintStyle: TextStyle(
                      fontSize: 12,
                      color: AppColors.textMuted,
                    ),
                    border: InputBorder.none,
                    isDense: true,
                    contentPadding: EdgeInsets.zero,
                  ),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: _hubCities.map((city) {
            final isSelected =
                _tempFilter.city?.toLowerCase() == city.toLowerCase();
            return ChoiceChip(
              label: Text(city),
              selected: isSelected,
              onSelected: (sel) {
                setState(() {
                  if (sel) {
                    _cityController.text = city;
                    _tempFilter = _tempFilter.copyWith(city: city);
                  } else {
                    _cityController.clear();
                    _tempFilter = _tempFilter.copyWith(clearCity: true);
                  }
                });
              },
              selectedColor: AppColors.textPrimary,
              backgroundColor: AppColors.surface,
              labelStyle: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: isSelected ? Colors.white : AppColors.textSecondary,
              ),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(999),
                side: BorderSide(
                  color: isSelected ? AppColors.textPrimary : AppColors.border,
                ),
              ),
            );
          }).toList(),
        ),
      ],
    );
  }

  Widget _buildPart2Section() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text(
              'RATE PER DELIVERABLE',
              style: TextStyle(
                fontWeight: FontWeight.w800,
                fontSize: 10.5,
                letterSpacing: 0.8,
                color: AppColors.textMuted,
              ),
            ),
            Text(
              '₹${_tempFilter.minBudget.toInt()} – ₹${_tempFilter.maxBudget.toInt()}${_tempFilter.maxBudget >= 100000 ? '+' : ''}',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
          ],
        ),
        const SizedBox(height: 6),
        RangeSlider(
          values: RangeValues(
            _tempFilter.minBudget.clamp(0.0, 100000.0),
            _tempFilter.maxBudget
                .clamp(_tempFilter.minBudget.clamp(0.0, 100000.0), 100000.0),
          ),
          min: 0.0,
          max: 100000.0,
          divisions: 20,
          activeColor: AppColors.textPrimary,
          inactiveColor: AppColors.border,
          onChanged: (values) {
            setState(() {
              _tempFilter = _tempFilter.copyWith(
                minBudget: values.start,
                maxBudget: values.end,
              );
            });
          },
        ),
        const SizedBox(height: 16),

        // Verified Accounts Only (supported on /api/v1/discover)
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.border, width: 1.5),
          ),
          child: Row(
            children: [
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Verified accounts only',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      'Confirmed platform KYC / business verification',
                      style: TextStyle(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              Switch.adaptive(
                value: _tempFilter.verifiedOnly,
                activeThumbColor: Colors.white,
                activeTrackColor: AppColors.textPrimary,
                onChanged: (val) {
                  setState(() {
                    _tempFilter = _tempFilter.copyWith(verifiedOnly: val);
                  });
                },
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),

        // Honest API contract note on unsupported facets
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.tintWarm,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: AppColors.border),
          ),
          child: const Text(
            'Note: Role, single primary category, exact city, verified status, and rate range are filtered by the server. Multi-category selection, follower range, availability, portfolio presence, and minimum star rating filters await backend /api/v1/discover support.',
            style: TextStyle(
              fontSize: 11.5,
              color: AppColors.textSecondary,
              height: 1.45,
            ),
          ),
        ),
      ],
    );
  }
}
