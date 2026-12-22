import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/creator_match.dart';
import '../controllers/matchmaking_controller.dart';
import '../widgets/matchmaking_navigation_helper.dart';
import 'ai10_compare_creators_screen.dart';

class Ai09ShortlistScreen extends ConsumerWidget {
  const Ai09ShortlistScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(brandShortlistProvider);
    final notifier = ref.read(brandShortlistProvider.notifier);

    return DefaultTabController(
      length: 2,
      child: Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        appBar: AppBar(
          backgroundColor: AppColors.backgroundPrimary,
          elevation: 0,
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Shortlisted Creators',
                style: AppTypography.headingMedium().copyWith(
                  fontSize: 17,
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(
                '${state.savedCreators.length} saved · ${state.collections.length} list(s)',
                style: AppTypography.caption().copyWith(
                  fontSize: 11.5,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
          actions: [
            IconButton(
              onPressed: notifier.refresh,
              icon: const Icon(Icons.refresh_rounded),
              tooltip: 'Refresh shortlists',
            ),
          ],
          bottom: const TabBar(
            labelColor: AppColors.textPrimary,
            unselectedLabelColor: AppColors.textSecondary,
            indicatorColor: AppColors.textPrimary,
            tabs: [
              Tab(text: 'Saved Creators'),
              Tab(text: 'Collections'),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            _SavedCreatorsTab(state: state),
            _CollectionsTab(state: state),
          ],
        ),
      ),
    );
  }
}

class _SavedCreatorsTab extends ConsumerWidget {
  final BrandShortlistState state;

  const _SavedCreatorsTab({required this.state});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notifier = ref.read(brandShortlistProvider.notifier);
    if (state.isLoading && state.savedCreators.isEmpty) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.textPrimary),
      );
    }

    if (state.errorMessage != null && state.savedCreators.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, size: 42, color: AppColors.error),
              const SizedBox(height: 8),
              Text(state.errorMessage!, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              ElevatedButton(
                onPressed: notifier.refresh,
                child: const Text('Retry'),
              ),
            ],
          ),
        ),
      );
    }

    if (state.savedCreators.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(22),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.bookmark_border_rounded,
                  size: 42,
                  color: AppColors.textMuted,
                ),
                const SizedBox(height: 10),
                const Text(
                  'No shortlisted creators yet',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 5),
                const Text(
                  'Tap Shortlist on any match card in AI Matchmaking to save creators here.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 12.5, color: AppColors.textSecondary),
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
                  child: const Text(
                    'Back to Matchmaking',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
      children: [
        if (state.savedCreators.length >= 2)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: ElevatedButton.icon(
              onPressed: () {
                final comparable = state.savedCreators.take(4).map((c) {
                  return CreatorMatch(
                    profileId: c.userId,
                    userId: c.userId,
                    name: c.name,
                    handle: c.handle,
                    avatarUrl: c.avatarUrl,
                    isVerified: c.isVerified,
                    role: 'CREATOR',
                    category: c.tagline,
                    city: c.city,
                    priceInfo: PriceInfo(amountInr: c.startingRate),
                    matchTier: 'Shortlisted',
                  );
                }).toList();
                Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) =>
                        Ai10CompareCreatorsScreen(creators: comparable),
                  ),
                );
              },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: AppColors.textPrimary,
                elevation: 0,
                minimumSize: const Size(double.infinity, 46),
                shape: const StadiumBorder(),
              ),
              icon: const Icon(Icons.compare_arrows_rounded),
              label: Text(
                'Compare ${state.savedCreators.length.clamp(2, 4)} Shortlisted',
                style: const TextStyle(fontWeight: FontWeight.w800),
              ),
            ),
          ),
        ...state.savedCreators.map((c) {
          final price = c.startingRate != null && c.startingRate! > 0
              ? PriceInfo(amountInr: c.startingRate).displayLabel
              : 'Quote required';
          return Container(
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 48,
                      height: 48,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: AppColors.tintLavender,
                        border: Border.all(color: AppColors.border),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: c.avatarUrl.isNotEmpty
                          ? SafeImage(
                              url: c.avatarUrl,
                              width: 48,
                              height: 48,
                              fit: BoxFit.cover,
                            )
                          : Center(
                              child: Text(
                                c.name.isNotEmpty
                                    ? c.name.substring(0, 1).toUpperCase()
                                    : 'C',
                                style: const TextStyle(
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            c.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          Text(
                            [
                              if (c.tagline.isNotEmpty) c.tagline,
                              if (c.city.isNotEmpty) c.city,
                            ].join(' · '),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          Text(
                            price,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: ElevatedButton(
                        onPressed: () =>
                            MatchmakingNavigationHelper.openCreatorProfile(
                          context,
                          profileIdOrUserId: c.userId,
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(0, 40),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Profile',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: ElevatedButton(
                        onPressed: () =>
                            MatchmakingNavigationHelper.openCreatorChat(
                          context,
                          ref,
                          userId: c.userId,
                          name: c.name,
                          handle: c.handle,
                          avatarUrl: c.avatarUrl,
                          isVerified: c.isVerified,
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.textPrimary,
                          foregroundColor: Colors.white,
                          elevation: 0,
                          minimumSize: const Size(0, 40),
                          shape: const StadiumBorder(),
                        ),
                        child: const Text(
                          'Message',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    OutlinedButton(
                      onPressed: () async {
                        final ok = await notifier.toggleSavedCreator(
                          CreatorMatch(
                            profileId: c.userId,
                            userId: c.userId,
                            name: c.name,
                            handle: c.handle,
                            avatarUrl: c.avatarUrl,
                            isVerified: c.isVerified,
                            role: 'CREATOR',
                            category: c.tagline,
                            city: c.city,
                          ),
                        );
                        if (!ok && context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text('Could not remove saved creator.'),
                            ),
                          );
                        }
                      },
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.error,
                        side: const BorderSide(color: AppColors.border),
                        minimumSize: const Size(0, 40),
                        shape: const StadiumBorder(),
                      ),
                      child: const Text('Remove'),
                    ),
                  ],
                ),
              ],
            ),
          );
        }),
      ],
    );
  }
}

class _CollectionsTab extends ConsumerWidget {
  final BrandShortlistState state;

  const _CollectionsTab({required this.state});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final notifier = ref.read(brandShortlistProvider.notifier);

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
      children: [
        ElevatedButton.icon(
          onPressed: () async {
            final ctrl = TextEditingController();
            final name = await showDialog<String>(
              context: context,
              builder: (dCtx) => AlertDialog(
                title: const Text('New Shortlist Collection'),
                content: TextField(
                  controller: ctrl,
                  decoration: const InputDecoration(
                    hintText: 'e.g. Greater Noida Tech Launch',
                  ),
                ),
                actions: [
                  TextButton(
                    onPressed: () => Navigator.pop(dCtx),
                    child: const Text('Cancel'),
                  ),
                  ElevatedButton(
                    onPressed: () => Navigator.pop(dCtx, ctrl.text.trim()),
                    child: const Text('Create'),
                  ),
                ],
              ),
            );
            if (name != null && name.isNotEmpty) {
              await notifier.createCollection(name);
            }
          },
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: AppColors.textPrimary,
            elevation: 0,
            minimumSize: const Size(double.infinity, 46),
            shape: const StadiumBorder(),
          ),
          icon: const Icon(Icons.playlist_add_rounded),
          label: const Text(
            'Create Shortlist Collection',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
        const SizedBox(height: 12),
        if (state.collections.isEmpty)
          const Padding(
            padding: EdgeInsets.all(24),
            child: Text(
              'No named shortlist collections yet. Long-press Shortlist on any creator card to organize them into lists.',
              textAlign: TextAlign.center,
              style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
            ),
          )
        else
          ...state.collections.map((col) {
            return Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.border),
              ),
              child: Row(
                children: [
                  Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(
                      color: AppColors.tintSun,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(
                      Icons.folder_special_outlined,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          col.name,
                          style: const TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        Text(
                          '${col.memberCount} creator(s)',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: () => notifier.deleteCollection(col.id),
                    icon: const Icon(
                      Icons.delete_outline_rounded,
                      color: AppColors.error,
                    ),
                    tooltip: 'Delete shortlist',
                  ),
                ],
              ),
            );
          }),
      ],
    );
  }
}
