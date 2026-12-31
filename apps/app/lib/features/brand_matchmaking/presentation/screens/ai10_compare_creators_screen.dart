import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/user_avatar.dart';
import '../../domain/entities/creator_match.dart';
import '../../domain/entities/search_requirements.dart';
import '../controllers/matchmaking_controller.dart';
import '../widgets/matchmaking_navigation_helper.dart';

class Ai10CompareCreatorsScreen extends ConsumerStatefulWidget {
  final List<CreatorMatch> creators;

  const Ai10CompareCreatorsScreen({
    super.key,
    required this.creators,
  });

  @override
  ConsumerState<Ai10CompareCreatorsScreen> createState() =>
      _Ai10CompareCreatorsScreenState();
}

class _Ai10CompareCreatorsScreenState
    extends ConsumerState<Ai10CompareCreatorsScreen> {
  late List<CreatorMatch> _items;

  @override
  void initState() {
    super.initState();
    _items = List<CreatorMatch>.from(widget.creators.take(4));
  }

  void _remove(CreatorMatch match) {
    setState(() {
      _items.removeWhere((m) => m.userId == match.userId);
    });
    final ctrl = ref.read(matchmakingControllerProvider.notifier);
    if (ref.read(matchmakingControllerProvider).selectedCompareIds.contains(match.userId)) {
      ctrl.toggleCompareSelection(match.userId);
    }
  }

  String _audienceSummary(CreatorMatch m) {
    final parts = <String>[];
    for (final p in m.audienceMetrics) {
      parts.add(
        p.isKnown
            ? '${p.platform.displayName}: ${p.formattedCount}'
            : '${p.platform.displayName}: Linked',
      );
    }
    return parts.isNotEmpty ? parts.join('\n') : 'Not available';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.backgroundPrimary,
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Compare Creators',
              style: AppTypography.headingMedium().copyWith(
                fontSize: 17,
                fontWeight: FontWeight.w800,
              ),
            ),
            Text(
              '${_items.length} selected (2–4 supported)',
              style: AppTypography.caption().copyWith(
                fontSize: 11.5,
                color: AppColors.textSecondary,
              ),
            ),
          ],
        ),
      ),
      body: _items.length < 2
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(
                      Icons.compare_arrows_rounded,
                      size: 44,
                      color: AppColors.textMuted,
                    ),
                    const SizedBox(height: 10),
                    const Text(
                      'Select 2 to 4 creators to compare side by side.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 14),
                    ElevatedButton(
                      onPressed: () => Navigator.pop(context),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        elevation: 0,
                        shape: const StadiumBorder(),
                      ),
                      child: const Text('Back to Matches'),
                    ),
                  ],
                ),
              ),
            )
          : SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Missing profile fields are displayed honestly as "Not available".',
                    style: TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 12),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Container(
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(color: AppColors.border),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Table(
                        defaultVerticalAlignment:
                            TableCellVerticalAlignment.middle,
                        columnWidths: {
                          0: const FixedColumnWidth(110),
                          for (var i = 0; i < _items.length; i++)
                            i + 1: const FixedColumnWidth(155),
                        },
                        border: TableBorder.symmetric(
                          inside: const BorderSide(color: AppColors.border),
                        ),
                        children: [
                          TableRow(
                            decoration: const BoxDecoration(
                              color: AppColors.tintWarm,
                            ),
                            children: [
                              const Padding(
                                padding: EdgeInsets.all(10),
                                child: Text(
                                  'Creator',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                              for (final m in _items)
                                Padding(
                                  padding: const EdgeInsets.all(10),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      UserAvatar(
                                        imageUrl: m.avatarUrl,
                                        name: m.name,
                                        radius: 16,
                                        backgroundColor: AppColors.tintLavender,
                                        border: Border.all(
                                          color: AppColors.border,
                                          width: 1.2,
                                        ),
                                      ),
                                      const SizedBox(height: 6),
                                      Text(
                                        m.name,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 13,
                                        ),
                                      ),
                                      if (m.handle.isNotEmpty)
                                        Text(
                                          m.handle.startsWith('@')
                                              ? m.handle
                                              : '@${m.handle}',
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(
                                            fontSize: 11,
                                            color: AppColors.textSecondary,
                                          ),
                                        ),
                                      const SizedBox(height: 4),
                                      InkWell(
                                        onTap: () => _remove(m),
                                        child: const Text(
                                          'Remove',
                                          style: TextStyle(
                                            fontSize: 11,
                                            fontWeight: FontWeight.w700,
                                            color: AppColors.error,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                            ],
                          ),
                          _buildDataRow(
                            'Match Fit',
                            _items
                                .map(
                                  (m) =>
                                      '${m.matchTier} (${m.suitabilityScore.round()}%)',
                                )
                                .toList(),
                          ),
                          _buildDataRow(
                            'Category',
                            _items
                                .map(
                                  (m) => m.category.isNotEmpty
                                      ? m.category
                                      : 'Not available',
                                )
                                .toList(),
                          ),
                          _buildDataRow(
                            'Location',
                            _items
                                .map(
                                  (m) => m.city.isNotEmpty
                                      ? m.city
                                      : 'Not available',
                                )
                                .toList(),
                          ),
                          _buildDataRow(
                            'Platforms & Audience',
                            _items.map(_audienceSummary).toList(),
                          ),
                          _buildDataRow(
                            'Pricing',
                            _items.map((m) => m.priceInfo.displayLabel).toList(),
                          ),
                          _buildDataRow(
                            'Rating',
                            _items
                                .map(
                                  (m) => m.hasValidRating
                                      ? '${m.rating!.toStringAsFixed(1)}★ (${m.reviewCount})'
                                      : 'Not available',
                                )
                                .toList(),
                          ),
                          _buildDataRow(
                            'Portfolio',
                            _items
                                .map(
                                  (m) => m.portfolioCount > 0
                                      ? '${m.portfolioCount} sample(s)'
                                      : 'Not available',
                                )
                                .toList(),
                          ),
                          _buildDataRow(
                            'Top Reason',
                            _items
                                .map(
                                  (m) => m.reasons.isNotEmpty
                                      ? m.reasons.first.label
                                      : 'Not available',
                                )
                                .toList(),
                          ),
                          TableRow(
                            children: [
                              const Padding(
                                padding: EdgeInsets.all(10),
                                child: Text(
                                  'Actions',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w800,
                                    fontSize: 12,
                                  ),
                                ),
                              ),
                              for (final m in _items)
                                Padding(
                                  padding: const EdgeInsets.all(8),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.stretch,
                                    children: [
                                      ElevatedButton(
                                        onPressed: () =>
                                            MatchmakingNavigationHelper
                                                .openCreatorProfile(
                                              context,
                                              profileIdOrUserId: m.userId,
                                              match: m,
                                            ),
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: AppColors.primary,
                                          foregroundColor: AppColors.textPrimary,
                                          elevation: 0,
                                          minimumSize: const Size(0, 36),
                                          shape: const StadiumBorder(),
                                        ),
                                        child: const Text(
                                          'Profile',
                                          style: TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(height: 5),
                                      ElevatedButton(
                                        onPressed: () =>
                                            MatchmakingNavigationHelper
                                                .openCreatorChat(
                                              context,
                                              ref,
                                              userId: m.userId,
                                              name: m.name,
                                              handle: m.handle,
                                              avatarUrl: m.avatarUrl,
                                              role: m.role,
                                              isVerified: m.isVerified,
                                            ),
                                        style: ElevatedButton.styleFrom(
                                          backgroundColor: AppColors.textPrimary,
                                          foregroundColor: Colors.white,
                                          elevation: 0,
                                          minimumSize: const Size(0, 36),
                                          shape: const StadiumBorder(),
                                        ),
                                        child: const Text(
                                          'Message',
                                          style: TextStyle(
                                            fontSize: 11.5,
                                            fontWeight: FontWeight.w800,
                                          ),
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
                  ),
                ],
              ),
            ),
    );
  }

  TableRow _buildDataRow(String label, List<String> cells) {
    return TableRow(
      children: [
        Padding(
          padding: const EdgeInsets.all(10),
          child: Text(
            label,
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              fontSize: 12,
              color: AppColors.textSecondary,
            ),
          ),
        ),
        for (final value in cells)
          Padding(
            padding: const EdgeInsets.all(10),
            child: Text(
              value,
              style: TextStyle(
                fontSize: 12,
                color: value == 'Not available'
                    ? AppColors.textMuted
                    : AppColors.textPrimary,
                fontWeight: value == 'Not available'
                    ? FontWeight.w500
                    : FontWeight.w600,
              ),
            ),
          ),
      ],
    );
  }
}
