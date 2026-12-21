import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../controllers/module_d_controllers.dart';

class D14SearchPreSearchScreen extends ConsumerStatefulWidget {
  final ValueChanged<String> onSelectQuery;

  const D14SearchPreSearchScreen({
    super.key,
    required this.onSelectQuery,
  });

  @override
  ConsumerState<D14SearchPreSearchScreen> createState() =>
      _D14SearchPreSearchScreenState();
}

class _D14SearchPreSearchScreenState
    extends ConsumerState<D14SearchPreSearchScreen> {
  static const List<String> _suggestedSearches = [
    'Reels Creator',
    'Product Photographer',
    'Podcast Guest',
    'Video Editor',
    'Brand Collab',
  ];

  static const List<String> _cityShortcuts = [
    'Mumbai',
    'Delhi NCR',
    'Bengaluru',
    'Hyderabad',
  ];

  late final TextEditingController _searchController;
  List<String> _recentSearches = [];

  String get _scopedStorageKey {
    try {
      final uid = Supabase.instance.client.auth.currentUser?.id;
      if (uid != null && uid.isNotEmpty) {
        return 'cc_recent_searches_$uid';
      }
    } catch (_) {}
    return 'cc_recent_searches_guest';
  }

  @override
  void initState() {
    super.initState();
    _searchController = TextEditingController(
      text: ref.read(discoverSearchQueryProvider),
    );
    _loadRecents();
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadRecents() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final saved = prefs.getStringList(_scopedStorageKey) ?? const [];
      if (mounted) {
        setState(() => _recentSearches = List<String>.from(saved));
      }
    } catch (_) {}
  }

  Future<void> _persistRecents(List<String> updated) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setStringList(_scopedStorageKey, updated);
    } catch (_) {}
  }

  Future<void> _submitQuery(String raw) async {
    final cleaned = raw.trim().replaceAll(RegExp(r'\s+'), ' ');
    if (cleaned.isNotEmpty) {
      final updated = [
        cleaned,
        ..._recentSearches.where(
          (e) => e.toLowerCase() != cleaned.toLowerCase(),
        ),
      ].take(8).toList();
      if (mounted) {
        setState(() => _recentSearches = updated);
      }
      await _persistRecents(updated);
    }
    if (!mounted) return;
    ref.read(discoverSearchQueryProvider.notifier).state = cleaned;
    Navigator.pop(context);
    widget.onSelectQuery(cleaned);
  }

  Future<void> _submitCity(String city) async {
    ref.read(filterStateProvider.notifier).setCity(city);
    if (!mounted) return;
    Navigator.pop(context);
    widget.onSelectQuery(_searchController.text.trim());
  }

  @override
  Widget build(BuildContext context) {
    final hPad = MediaQuery.sizeOf(context).width <= 340 ? 16.0 : 20.0;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: Column(
          children: [
            // Search Input + Cancel Action (HTML D14)
            Padding(
              padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 10),
              child: Row(
                children: [
                  Expanded(
                    child: Container(
                      height: 44,
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: AppColors.textPrimary,
                          width: 1.5,
                        ),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.search_rounded,
                            size: 18,
                            color: AppColors.textPrimary,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: TextField(
                              controller: _searchController,
                              autofocus: true,
                              textInputAction: TextInputAction.search,
                              onSubmitted: _submitQuery,
                              style: const TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textPrimary,
                              ),
                              decoration: const InputDecoration(
                                hintText: 'Search creators, skills, city…',
                                hintStyle: TextStyle(
                                  color: AppColors.textMuted,
                                  fontSize: 13,
                                ),
                                border: InputBorder.none,
                                isDense: true,
                                contentPadding: EdgeInsets.zero,
                              ),
                            ),
                          ),
                          if (_searchController.text.isNotEmpty)
                            IconButton(
                              onPressed: () =>
                                  setState(() => _searchController.clear()),
                              icon: const Icon(
                                Icons.close_rounded,
                                size: 17,
                                color: AppColors.textSecondary,
                              ),
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(
                                minWidth: 32,
                                minHeight: 32,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  TextButton(
                    onPressed: () => Navigator.pop(context),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(0, 44),
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                    ),
                    child: const Text(
                      'Cancel',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            Expanded(
              child: SingleChildScrollView(
                padding: EdgeInsets.fromLTRB(hPad, 6, hPad, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Account-scoped Recent Searches
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'RECENT SEARCHES',
                          style: AppTypography.label(color: AppColors.textMuted),
                        ),
                        if (_recentSearches.isNotEmpty)
                          TextButton(
                            onPressed: () {
                              setState(() => _recentSearches.clear());
                              _persistRecents(const []);
                            },
                            child: const Text(
                              'Clear all',
                              style: TextStyle(
                                color: AppColors.textMuted,
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    Container(
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: AppColors.border, width: 1.5),
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 4,
                      ),
                      child: _recentSearches.isEmpty
                          ? const Padding(
                              padding: EdgeInsets.symmetric(vertical: 16),
                              child: Center(
                                child: Text(
                                  'Your recent searches for this account appear here.',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ),
                            )
                          : Column(
                              children: List.generate(
                                _recentSearches.length,
                                (index) {
                                  final term = _recentSearches[index];
                                  return Column(
                                    children: [
                                      if (index > 0)
                                        const Divider(
                                          height: 1,
                                          color: AppColors.divider,
                                        ),
                                      Row(
                                        children: [
                                          const Icon(
                                            Icons.history_rounded,
                                            size: 16,
                                            color: AppColors.textMuted,
                                          ),
                                          const SizedBox(width: 10),
                                          Expanded(
                                            child: InkWell(
                                              onTap: () => _submitQuery(term),
                                              child: Padding(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                  vertical: 12,
                                                ),
                                                child: Text(
                                                  term,
                                                  style: const TextStyle(
                                                    fontSize: 13,
                                                    fontWeight: FontWeight.w600,
                                                    color: AppColors.textPrimary,
                                                  ),
                                                ),
                                              ),
                                            ),
                                          ),
                                          IconButton(
                                            onPressed: () {
                                              final updated =
                                                  List<String>.from(
                                                    _recentSearches,
                                                  )..removeAt(index);
                                              setState(
                                                () => _recentSearches = updated,
                                              );
                                              _persistRecents(updated);
                                            },
                                            icon: const Icon(
                                              Icons.close_rounded,
                                              size: 16,
                                              color: AppColors.textMuted,
                                            ),
                                            constraints: const BoxConstraints(
                                              minWidth: 36,
                                              minHeight: 36,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ],
                                  );
                                },
                              ),
                            ),
                    ),
                    const SizedBox(height: 20),

                    // Suggested Searches (honest static examples — NOT fake analytics)
                    Text(
                      'SUGGESTED SEARCHES',
                      style: AppTypography.label(color: AppColors.textMuted),
                    ),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _suggestedSearches.map((tag) {
                        return ActionChip(
                          label: Text(tag),
                          backgroundColor: AppColors.surface,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                            side: const BorderSide(
                              color: AppColors.border,
                              width: 1.5,
                            ),
                          ),
                          labelStyle: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 12,
                            color: AppColors.textPrimary,
                          ),
                          onPressed: () => _submitQuery(tag),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 22),

                    // Quick City Hubs (applies city filter without requesting GPS)
                    Text(
                      'CITY SHORTCUTS',
                      style: AppTypography.label(color: AppColors.textMuted),
                    ),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _cityShortcuts.map((city) {
                        return ActionChip(
                          label: Text(city),
                          backgroundColor: AppColors.surface,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                            side: const BorderSide(
                              color: AppColors.border,
                              width: 1.5,
                            ),
                          ),
                          labelStyle: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 12,
                            color: AppColors.textPrimary,
                          ),
                          onPressed: () => _submitCity(city),
                        );
                      }).toList(),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
