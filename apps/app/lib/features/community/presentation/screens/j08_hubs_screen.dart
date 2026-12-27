import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../domain/entities/community_entities.dart';
import '../controllers/community_controllers.dart';
import '../dialogs/dlg_71_hub_limit_dialog.dart';
import '../widgets/community_feed_cards.dart';

/// J08: Managed Communities & City Topic Follows (SCR-045)
class J08HubsScreen extends ConsumerStatefulWidget {
  final bool autofocusSearch;

  const J08HubsScreen({super.key, this.autofocusSearch = false});

  @override
  ConsumerState<J08HubsScreen> createState() => _J08HubsScreenState();
}

class _J08HubsScreenState extends ConsumerState<J08HubsScreen> {
  final TextEditingController _searchController = TextEditingController();
  final TextEditingController _topicCityController = TextEditingController();
  Timer? _searchDebounce;

  @override
  void initState() {
    super.initState();
    final existing = ref.read(communitiesFilterProvider).search ?? '';
    _searchController.text = existing;
  }

  @override
  void dispose() {
    _searchDebounce?.cancel();
    _searchController.dispose();
    _topicCityController.dispose();
    super.dispose();
  }

  void _onSearchChanged(String val) {
    setState(() {});
    _searchDebounce?.cancel();
    _searchDebounce = Timer(const Duration(milliseconds: 300), () {
      if (!mounted) return;
      final trimmed = val.trim();
      final curr = ref.read(communitiesFilterProvider);
      ref.read(communitiesFilterProvider.notifier).state = curr.copyWith(
        search: trimmed.isEmpty ? null : trimmed,
        clearSearch: trimmed.isEmpty,
      );
    });
  }

  Future<void> _handleCommunityMembership(ManagedCommunity comm) async {
    final notifier = ref.read(hubSearchDirectoryProvider.notifier);

    if (comm.isActiveMember || comm.isPending) {
      final res = await notifier.leaveCommunity(comm.id);
      if (!mounted) return;
      _showToast(
        res.ok
            ? (comm.isPending
                  ? 'Cancelled join request.'
                  : 'Left ${comm.name}.')
            : (res.error ?? 'Could not leave community.'),
        isError: !res.ok,
      );
      return;
    }

    String? note;
    if (comm.joinPolicy == CommunityJoinPolicy.approvalRequired) {
      note = await _promptJoinNote(comm.name);
      if (note == null || !mounted) return;
    }

    final res = await notifier.joinCommunity(comm.id, note: note);
    if (!mounted) return;
    if (res.ok) {
      _showToast(
        res.status == CommunityMemberStatus.pending
            ? 'Join request submitted for ${comm.name}.'
            : 'Joined ${comm.name}!',
        isError: false,
      );
    } else {
      _showToast(res.error ?? 'Could not join community.', isError: true);
    }
  }

  Future<String?> _promptJoinNote(String communityName) async {
    final controller = TextEditingController();
    final result = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(
          'Request to Join $communityName',
          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 16),
        ),
        content: TextField(
          controller: controller,
          maxLines: 3,
          maxLength: 300,
          decoration: InputDecoration(
            hintText: 'Optional note for community moderators...',
            hintStyle: const TextStyle(
              fontSize: 12.5,
              color: AppColors.textMuted,
            ),
            filled: true,
            fillColor: AppColors.backgroundPrimary,
            border: OutlineInputBorder(
              borderRadius: BorderRadius.circular(12),
              borderSide: const BorderSide(color: AppColors.border),
            ),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, controller.text.trim()),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.primary,
              foregroundColor: AppColors.textPrimary,
            ),
            child: const Text(
              'Send Request',
              style: TextStyle(fontWeight: FontWeight.w900),
            ),
          ),
        ],
      ),
    );
    controller.dispose();
    return result;
  }

  Future<void> _followCityTopic(String city) async {
    final clean = city.trim();
    if (clean.length < 2) {
      _showToast('Enter at least 2 characters for a city name.', isError: true);
      return;
    }
    final res = await ref.read(followedHubsProvider.notifier).follow(clean);
    if (!mounted) return;
    if (res.ok) {
      _topicCityController.clear();
      _showToast('Following $clean city topic updates.', isError: false);
    } else {
      final err = res.error ?? 'Could not follow city hub.';
      final followed = ref.read(followedHubsProvider).valueOrNull ?? const [];
      if (followed.length >= 5 || err.toLowerCase().contains('limit')) {
        await Dlg71HubLimitDialog.show(
          context,
          followedHubs: followed,
          onUnfollow: _unfollowCityTopic,
        );
      } else {
        _showToast(err, isError: true);
      }
    }
  }

  Future<void> _unfollowCityTopic(String city) async {
    final res = await ref.read(followedHubsProvider.notifier).unfollow(city);
    if (!mounted) return;
    if (res.ok) {
      _showToast('Unfollowed $city city topic.', isError: false);
    } else {
      _showToast(res.error ?? 'Could not unfollow city hub.', isError: true);
    }
  }

  void _selectCommunity(ManagedCommunity comm) {
    selectCommunityHub(ref, comm);
    if (Navigator.canPop(context)) {
      Navigator.pop(context, comm);
    }
  }

  void _showToast(String msg, {required bool isError}) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError ? AppColors.error : AppColors.success,
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final dirAsync = ref.watch(hubSearchDirectoryProvider);
    final filter = ref.watch(communitiesFilterProvider);
    final activeCommunity = ref.watch(activeCommunityProvider);
    final followedHubsAsync = ref.watch(followedHubsProvider);
    final followedHubsRefreshError = ref.watch(
      followedHubsRefreshErrorProvider,
    );
    final activeCity = ref.watch(currentHubCityProvider);

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: AppColors.surface,
        elevation: 0,
        surfaceTintColor: Colors.transparent,
        title: Text.rich(
          TextSpan(
            style: AppTypography.headingMedium().copyWith(
              fontSize: 19,
              fontWeight: FontWeight.w900,
              color: AppColors.textPrimary,
            ),
            children: [
              const TextSpan(text: 'My city '),
              TextSpan(
                text: 'hubs',
                style: AppTypography.editorialWord(
                  fontSize: 22,
                  color: AppColors.accentGold,
                ),
              ),
            ],
          ),
        ),
        bottom: const PreferredSize(
          preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: AppColors.border),
        ),
      ),
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            await Future.wait([
              ref.read(hubSearchDirectoryProvider.notifier).fetchCommunities(),
              ref
                  .read(communitiesDirectoryProvider.notifier)
                  .fetchCommunities(),
              ref.read(followedHubsProvider.notifier).loadHubs(),
            ]);
          },
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              // Hub Follow Quota Card matching PDF Page 3 (#sc-j08)
              if (followedHubsAsync.hasValue) ...[
                _HubQuotaMeterCard(followedCount: followedHubsAsync.value!.length),
                const SizedBox(height: 14),
              ],

              // Search Bar (backed by GET /api/v1/communities?search=...)
              TextField(
                controller: _searchController,
                autofocus: widget.autofocusSearch,
                onChanged: _onSearchChanged,
                decoration: InputDecoration(
                  hintText: 'Search communities by name, slug, or city...',
                  hintStyle: const TextStyle(
                    fontSize: 13.5,
                    color: AppColors.textMuted,
                  ),
                  prefixIcon: const Icon(
                    Icons.search_rounded,
                    size: 20,
                    color: AppColors.textSecondary,
                  ),
                  suffixIcon: _searchController.text.isNotEmpty
                      ? IconButton(
                          tooltip: 'Clear search',
                          icon: const Icon(Icons.close_rounded, size: 18),
                          onPressed: () {
                            _searchController.clear();
                            _onSearchChanged('');
                          },
                        )
                      : null,
                  filled: true,
                  fillColor: AppColors.surface,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(16),
                    borderSide: const BorderSide(color: AppColors.border),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(16),
                    borderSide: const BorderSide(
                      color: AppColors.border,
                      width: 1.4,
                    ),
                  ),
                  focusedBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(16),
                    borderSide: const BorderSide(
                      color: AppColors.textPrimary,
                      width: 1.6,
                    ),
                  ),
                  contentPadding: const EdgeInsets.symmetric(vertical: 12),
                ),
                style: const TextStyle(fontSize: 14),
              ),
              const SizedBox(height: 12),

              // Filter Row (8dp gaps)
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _buildTypeFilterChip(
                      label: 'All',
                      selected:
                          filter.communityType == null && !filter.joinedOnly,
                      onTap: () {
                        ref
                            .read(communitiesFilterProvider.notifier)
                            .state = filter.copyWith(
                          clearCommunityType: true,
                          joinedOnly: false,
                        );
                      },
                    ),
                    const SizedBox(width: 8),
                    _buildTypeFilterChip(
                      label: 'My Communities',
                      selected: filter.joinedOnly,
                      onTap: () {
                        ref.read(communitiesFilterProvider.notifier).state =
                            filter.copyWith(joinedOnly: !filter.joinedOnly);
                      },
                    ),
                    for (final type in CommunityType.values) ...[
                      const SizedBox(width: 8),
                      _buildTypeFilterChip(
                        label: type.displayLabel,
                        selected: filter.communityType == type,
                        onTap: () {
                          ref
                              .read(communitiesFilterProvider.notifier)
                              .state = filter.communityType == type
                              ? filter.copyWith(clearCommunityType: true)
                              : filter.copyWith(communityType: type);
                        },
                      ),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 18),

              // Managed Communities Header
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Expanded(
                    child: Text(
                      'Managed Communities',
                      style: TextStyle(
                        fontWeight: FontWeight.w900,
                        fontSize: 16,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                  if (dirAsync.valueOrNull?.total != null)
                    Padding(
                      padding: const EdgeInsets.only(left: 8),
                      child: Text(
                        '${dirAsync.valueOrNull!.total} available',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),

              if (dirAsync.valueOrNull?.refreshError != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.cloud_off_rounded,
                        size: 16,
                        color: AppColors.error,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          dirAsync.valueOrNull!.refreshError!,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.error,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: () => ref
                            .read(hubSearchDirectoryProvider.notifier)
                            .fetchCommunities(),
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                ),

              dirAsync.when(
                data: (pageState) {
                  if (pageState.items.isEmpty) {
                    return Container(
                      padding: const EdgeInsets.all(24),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: const Column(
                        children: [
                          Text('🧭', style: TextStyle(fontSize: 32)),
                          SizedBox(height: 8),
                          Text(
                            'No matching communities found',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 14.5,
                            ),
                          ),
                          SizedBox(height: 4),
                          Text(
                            'Try clearing filters or searching a different city.',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    );
                  }

                  return Column(
                    children: [
                      if (activeCity.trim().isNotEmpty &&
                          !pageState.items.any(
                            (c) =>
                                !c.isNational &&
                                c.city.trim().toLowerCase() ==
                                    activeCity.trim().toLowerCase(),
                          ))
                        Container(
                          width: double.infinity,
                          margin: const EdgeInsets.only(bottom: 12),
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFFDF5),
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(color: AppColors.primary),
                          ),
                          child: Text(
                            'No local community has been created for $activeCity yet. You can still join PAN India (All-India) when active.',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                      ...pageState.items.map(
                        (comm) => _buildCommunityCard(
                          comm,
                          isSelected: activeCommunity?.id == comm.id,
                        ),
                      ),
                      if (pageState.isLoadingMore)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 12),
                          child: Center(
                            child: CircularProgressIndicator(
                              color: AppColors.primary,
                            ),
                          ),
                        )
                      else if (pageState.hasMore)
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: OutlinedButton(
                            onPressed: () => ref
                                .read(hubSearchDirectoryProvider.notifier)
                                .loadMore(),
                            style: OutlinedButton.styleFrom(
                              minimumSize: const Size(0, 48),
                            ),
                            child: const Text('Load More Communities'),
                          ),
                        ),
                    ],
                  );
                },
                loading: () => const CommunityFeedSkeleton(itemCount: 2),
                error: (e, _) => Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Column(
                    children: [
                      Text(
                        communityFriendlyError(
                          e,
                          fallback: 'Could not load communities.',
                        ),
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 13,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: () => ref
                            .read(hubSearchDirectoryProvider.notifier)
                            .fetchCommunities(),
                        icon: const Icon(Icons.refresh_rounded, size: 18),
                        label: const Text('Retry'),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 48),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 26),

              // Legacy City Topic Subscriptions (Truthfully labeled as city strings, not managed membership)
              const Text(
                'City Topic Follows',
                style: TextStyle(
                  fontWeight: FontWeight.w900,
                  fontSize: 16,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Follow city topic strings to switch your city-level feed. Joining a managed community above grants full membership.',
                style: TextStyle(
                  fontSize: 12.5,
                  color: AppColors.textSecondary,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 12),

              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _topicCityController,
                      onSubmitted: _followCityTopic,
                      decoration: InputDecoration(
                        hintText: 'Follow city hub (e.g. Pune)...',
                        hintStyle: const TextStyle(
                          fontSize: 13,
                          color: AppColors.textMuted,
                        ),
                        filled: true,
                        fillColor: AppColors.surface,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(color: AppColors.border),
                        ),
                        enabledBorder: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: const BorderSide(
                            color: AppColors.border,
                            width: 1.4,
                          ),
                        ),
                      ),
                      style: const TextStyle(fontSize: 13.5),
                    ),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: () =>
                        _followCityTopic(_topicCityController.text),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      foregroundColor: AppColors.textPrimary,
                      elevation: 0,
                      minimumSize: const Size(0, 48),
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    child: const Text(
                      'Follow city hub',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 12.5,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),

              if (followedHubsRefreshError != null) ...[
                Container(
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: const Color(0xFFFCA5A5)),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.warning_amber_rounded,
                        size: 16,
                        color: AppColors.error,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          followedHubsRefreshError,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.error,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: () =>
                            ref.read(followedHubsProvider.notifier).loadHubs(),
                        child: const Text(
                          'Retry',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ],

              followedHubsAsync.when(
                data: (followedHubs) {
                  if (followedHubs.isEmpty) {
                    return Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: const Text(
                        'You are not following any city topics yet.',
                        style: TextStyle(
                          fontSize: 13,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    );
                  }
                  return Column(
                    children: followedHubs.map((city) {
                      final isCurrent =
                          activeCommunity == null &&
                          city.toLowerCase() == activeCity.toLowerCase();
                      return Container(
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        decoration: BoxDecoration(
                          color: isCurrent
                              ? const Color(0xFFFFFDF5)
                              : AppColors.surface,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(
                            color: isCurrent
                                ? AppColors.primary
                                : AppColors.border,
                            width: 1.4,
                          ),
                        ),
                        child: SizedBox(
                          width: double.infinity,
                          child: Wrap(
                            alignment: WrapAlignment.spaceBetween,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Text(
                                    '🇮🇳',
                                    style: TextStyle(fontSize: 18),
                                  ),
                                  const SizedBox(width: 10),
                                  Flexible(
                                    child: Text(
                                      '$city City Topic',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 14,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              Wrap(
                                spacing: 6,
                                runSpacing: 6,
                                children: [
                                  if (!isCurrent)
                                    TextButton(
                                      onPressed: () {
                                        selectCityHub(ref, city);
                                        if (Navigator.canPop(context)) {
                                          Navigator.pop(context);
                                        }
                                      },
                                      style: TextButton.styleFrom(
                                        minimumSize: const Size(0, 40),
                                      ),
                                      child: const Text(
                                        'Switch Feed',
                                        style: TextStyle(
                                          fontWeight: FontWeight.w800,
                                          fontSize: 12,
                                        ),
                                      ),
                                    ),
                                  OutlinedButton(
                                    onPressed: () => _unfollowCityTopic(city),
                                    style: OutlinedButton.styleFrom(
                                      foregroundColor: AppColors.error,
                                      side: const BorderSide(
                                        color: AppColors.border,
                                      ),
                                      minimumSize: const Size(0, 40),
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 12,
                                      ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(
                                          999,
                                        ),
                                      ),
                                    ),
                                    child: const Text(
                                      'Unfollow',
                                      style: TextStyle(
                                        fontWeight: FontWeight.w700,
                                        fontSize: 12,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      );
                    }).toList(),
                  );
                },
                loading: () => const Center(
                  child: Padding(
                    padding: EdgeInsets.all(14),
                    child: CircularProgressIndicator(color: AppColors.primary),
                  ),
                ),
                error: (e, _) => Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: AppColors.surface,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          communityFriendlyError(
                            e,
                            fallback: 'Could not load followed city topics.',
                          ),
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: () =>
                            ref.read(followedHubsProvider.notifier).loadHubs(),
                        child: const Text('Retry'),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildTypeFilterChip({
    required String label,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return Material(
      color: Colors.transparent,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: Container(
          constraints: const BoxConstraints(minHeight: 38),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
          decoration: BoxDecoration(
            color: selected ? AppColors.textPrimary : AppColors.surface,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(
              color: selected ? AppColors.textPrimary : AppColors.border,
              width: 1.4,
            ),
          ),
          child: Center(
            child: Text(
              label,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
                color: selected ? Colors.white : AppColors.textPrimary,
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildCommunityCard(
    ManagedCommunity comm, {
    required bool isSelected,
  }) {
    final blockedByServer =
        comm.eligibleToJoin == false &&
        !comm.isActiveMember &&
        !comm.isPending;
    final actionLabel = comm.isBanned
        ? 'Restricted'
        : comm.isActiveMember
        ? 'Leave'
        : comm.isPending
        ? 'Pending'
        : blockedByServer
        ? 'Not Eligible'
        : (comm.joinPolicy == CommunityJoinPolicy.approvalRequired
              ? 'Request Join'
              : 'Join Community');

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: isSelected ? const Color(0xFFFFFDF5) : AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: isSelected ? AppColors.primary : AppColors.border,
          width: isSelected ? 1.6 : 1.4,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            comm.name,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontWeight: FontWeight.w900,
                              fontSize: 15.5,
                            ),
                          ),
                        ),
                        if (comm.isOfficial) ...[
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.verified_rounded,
                            size: 16,
                            color: AppColors.success,
                          ),
                        ],
                        if (comm.isPrivate) ...[
                          const SizedBox(width: 4),
                          const Icon(
                            Icons.lock_outline_rounded,
                            size: 15,
                            color: AppColors.textMuted,
                          ),
                        ],
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${comm.city} · ${comm.communityType.displayLabel} · ${comm.membersCount} members · ${comm.postsCount} posts',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textSecondary,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              TextButton(
                onPressed: () => _selectCommunity(comm),
                style: TextButton.styleFrom(minimumSize: const Size(0, 44)),
                child: Text(
                  isSelected ? 'Selected ✓' : 'Open',
                  style: const TextStyle(
                    fontWeight: FontWeight.w900,
                    fontSize: 13,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            comm.description,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 13.5,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
          if (comm.owner != null || comm.admins.isNotEmpty) ...[
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                if (comm.owner != null) ...[
                  const CommunityAuthorRoleBadge(
                    badge: CommunityAuthorBadge.owner,
                  ),
                  Text(
                    comm.owner!.name,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
                for (final admin in comm.admins.take(2)) ...[
                  const CommunityAuthorRoleBadge(
                    badge: CommunityAuthorBadge.admin,
                  ),
                  Text(
                    admin.name,
                    style: const TextStyle(
                      fontSize: 11.5,
                      color: AppColors.textSecondary,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ],
            ),
          ],
          if (blockedByServer &&
              comm.ineligibilityReason != null &&
              comm.ineligibilityReason!.trim().isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              comm.ineligibilityReason!,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: AppColors.error,
              ),
            ),
          ],
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 8,
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    CommunityBadgePill(
                      label: comm.isNational ? 'All-India' : 'Local City',
                      backgroundColor: comm.isNational
                          ? const Color(0xFFFFF5CC)
                          : AppColors.backgroundPrimary,
                      textColor: comm.isNational
                          ? const Color(0xFF7A5900)
                          : AppColors.textPrimary,
                      borderColor: comm.isNational
                          ? AppColors.primary
                          : AppColors.border,
                    ),
                    CommunityBadgePill(
                      label:
                          comm.joinPolicy ==
                              CommunityJoinPolicy.approvalRequired
                          ? 'Approval Required'
                          : 'Open Join',
                      backgroundColor: AppColors.backgroundPrimary,
                      textColor: AppColors.textSecondary,
                      borderColor: AppColors.border,
                    ),
                  ],
                ),
                ElevatedButton(
                  onPressed: (comm.isBanned || blockedByServer)
                      ? null
                      : () => _handleCommunityMembership(comm),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: comm.isActiveMember || comm.isPending
                        ? AppColors.surface
                        : AppColors.primary,
                    foregroundColor: comm.isActiveMember
                        ? AppColors.error
                        : AppColors.textPrimary,
                    side: comm.isActiveMember || comm.isPending
                        ? const BorderSide(color: AppColors.border)
                        : BorderSide.none,
                    elevation: 0,
                    minimumSize: const Size(0, 44),
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  child: Text(
                    actionLabel,
                    style: const TextStyle(
                      fontWeight: FontWeight.w900,
                      fontSize: 12.5,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HubQuotaMeterCard extends StatelessWidget {
  final int followedCount;

  const _HubQuotaMeterCard({required this.followedCount});

  static const int _maxHubs = 5;

  @override
  Widget build(BuildContext context) {
    final clamped = followedCount.clamp(0, _maxHubs);
    final progress = clamped / _maxHubs;
    final remaining = (_maxHubs - clamped).clamp(0, _maxHubs);

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border, width: 1.4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Flexible(
                child: Text(
                  'Hub Follow Quota',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              Text(
                '$clamped / $_maxHubs',
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w900,
                  color: AppColors.accentGold,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: Container(
              height: 8,
              color: AppColors.backgroundSecondary,
              alignment: Alignment.centerLeft,
              child: AnimatedFractionallySizedBox(
                duration: MediaQuery.disableAnimationsOf(context)
                    ? Duration.zero
                    : const Duration(milliseconds: 280),
                curve: Curves.easeOutCubic,
                widthFactor: progress,
                child: Container(
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      colors: [AppColors.primary, AppColors.accentGold],
                    ),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 6),
          Text(
            remaining == 0
                ? 'Quota full (5/5). Unfollow a hub before adding another.'
                : '$remaining slot${remaining == 1 ? '' : 's'} remaining (SOW §3 client & backend cap).',
            style: const TextStyle(
              fontSize: 11,
              color: AppColors.textMuted,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
