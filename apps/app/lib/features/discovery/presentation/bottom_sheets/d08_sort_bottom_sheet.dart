import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';

class D08SortBottomSheet extends StatefulWidget {
  final String currentSort;
  final ValueChanged<String> onSelect;

  const D08SortBottomSheet({
    super.key,
    required this.currentSort,
    required this.onSelect,
  });

  static Future<String?> show(BuildContext context, String currentSort) {
    return showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => D08SortBottomSheet(
        currentSort: currentSort,
        onSelect: (val) => Navigator.pop(ctx, val),
      ),
    );
  }

  @override
  State<D08SortBottomSheet> createState() => _D08SortBottomSheetState();
}

class _D08SortBottomSheetState extends State<D08SortBottomSheet> {
  late String _selected;

  static const List<({String key, String label, String desc, bool supported})>
  _options = [
    (
      key: 'relevance',
      label: 'Relevance (Recommended)',
      desc: 'Default backend ranking (newest active profiles first)',
      supported: true,
    ),
    (
      key: 'rating',
      label: 'Rating: High to Low',
      desc: 'Requires backend /api/v1/discover sort support (unavailable)',
      supported: false,
    ),
    (
      key: 'followers',
      label: 'Followers: High to Low',
      desc: 'Requires backend follower metric persistence (unavailable)',
      supported: false,
    ),
    (
      key: 'active',
      label: 'Most Recently Active',
      desc: 'Requires backend activity timestamp sort (unavailable)',
      supported: false,
    ),
    (
      key: 'budget_low',
      label: 'Budget: Low to High',
      desc: 'Requires backend rate ordering support (unavailable)',
      supported: false,
    ),
  ];

  @override
  void initState() {
    super.initState();
    _selected = widget.currentSort;
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(30)),
        border: Border(
          top: BorderSide(color: AppColors.textPrimary, width: 1.5),
        ),
      ),
      child: SafeArea(
        top: false,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(18, 12, 18, 18),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 38,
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
                  Text(
                    'Sort Results By',
                    style: AppTypography.headingLarge().copyWith(fontSize: 18),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(
                      Icons.close_rounded,
                      size: 20,
                      color: AppColors.textPrimary,
                    ),
                    constraints: const BoxConstraints(
                      minWidth: 36,
                      minHeight: 36,
                    ),
                  ),
                ],
              ),
              const Divider(height: 16, color: AppColors.divider),
              ..._options.map((opt) {
                final isSelected = _selected == opt.key;
                final enabled = opt.supported;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 4),
                  child: InkWell(
                    onTap: enabled
                        ? () => setState(() => _selected = opt.key)
                        : null,
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        vertical: 11,
                        horizontal: 10,
                      ),
                      decoration: BoxDecoration(
                        color: isSelected
                            ? const Color(0xFFFFFBEB)
                            : Colors.transparent,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: isSelected
                              ? AppColors.textPrimary
                              : Colors.transparent,
                          width: 1.5,
                        ),
                      ),
                      child: Row(
                        children: [
                          Container(
                            width: 18,
                            height: 18,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: isSelected
                                  ? AppColors.primary
                                  : Colors.transparent,
                              border: Border.all(
                                color: !enabled
                                    ? AppColors.disabled
                                    : (isSelected
                                        ? AppColors.textPrimary
                                        : AppColors.border),
                                width: 2,
                              ),
                            ),
                            child: isSelected
                                ? Center(
                                    child: Container(
                                      width: 6,
                                      height: 6,
                                      decoration: const BoxDecoration(
                                        color: AppColors.textPrimary,
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                  )
                                : null,
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  opt.label,
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: isSelected
                                        ? FontWeight.w800
                                        : FontWeight.w600,
                                    color: enabled
                                        ? AppColors.textPrimary
                                        : AppColors.textMuted,
                                  ),
                                ),
                                const SizedBox(height: 1),
                                Text(
                                  opt.desc,
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: enabled
                                        ? AppColors.textSecondary
                                        : AppColors.textMuted,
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
              }),
              const SizedBox(height: 12),
              SizedBox(
                width: double.infinity,
                height: 46,
                child: ElevatedButton(
                  onPressed: () => widget.onSelect(_selected),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.textPrimary,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  child: const Text(
                    'Done',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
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
