import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../domain/entities/discovery_entities.dart';
import '../bottom_sheets/d13_how_matching_works_sheet.dart';
import '../bottom_sheets/d15_profile_quick_view_sheet.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';

/// D12: Recommendations Feed
///
/// Consumes `/api/v1/discover/recommendations` honestly without fabricating
/// match reason scores that the backend does not currently compute.
class D12RecommendationsScreen extends ConsumerStatefulWidget {
  final ValueChanged<String> onOpenProfile;

  const D12RecommendationsScreen({super.key, required this.onOpenProfile});

  @override
  ConsumerState<D12RecommendationsScreen> createState() =>
      _D12RecommendationsScreenState();
}

class _D12RecommendationsScreenState
    extends ConsumerState<D12RecommendationsScreen> {
  DiscoveryRole _selectedRole = DiscoveryRole.all;
  final Set<String> _dismissedIds = <String>{};

  static const _roleTabs = <({DiscoveryRole role, String label})>[
    (role: DiscoveryRole.all, label: 'All'),
    (role: DiscoveryRole.creator, label: 'Creators'),
    (role: DiscoveryRole.brand, label: 'Brands'),
    (role: DiscoveryRole.professional, label: 'Pros'),
  ];

  @override
  Widget build(BuildContext context) {
    final recsAsync = ref.watch(recommendationsProvider);
    final remainingQuota = ref.watch(connectionQuotaProvider);
    final requestedIds = ref.watch(requestedConnectionIdsProvider);
    final blockedIds = ref.watch(blockedUserIdsProvider);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.dark,
      child: Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        body: SafeArea(
          child: Column(
            children: [
              // App Bar matching HTML D12
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 16, 6),
                child: Row(
                  children: [
                    IconButton(
                      icon: const Icon(
                        Icons.arrow_back_rounded,
                        color: AppColors.textPrimary,
                      ),
                      onPressed: () => Navigator.pop(context),
                      tooltip: 'Back',
                    ),
                    Expanded(
                      child: RichText(
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        text: TextSpan(
                          style: AppTypography.headingLarge().copyWith(
                            fontSize: 20,
                            fontWeight: FontWeight.w900,
                            color: AppColors.textPrimary,
                          ),
                          children: [
                            const TextSpan(text: 'Recommended '),
                            TextSpan(
                              text: 'for you',
                              style: AppTypography.editorialWord(
                                fontSize: 22,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () => D13HowMatchingWorksSheet.show(context),
                      style: TextButton.styleFrom(
                        foregroundColor: AppColors.textPrimary,
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                      ),
                      child: const Text(
                        'How it works',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          decoration: TextDecoration.underline,
                        ),
                      ),
                    ),
                  ],
                ),
              ),

              // Role Filter Chips
              SizedBox(
                height: 44,
                child: ListView.separated(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  scrollDirection: Axis.horizontal,
                  itemCount: _roleTabs.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (context, index) {
                    final tab = _roleTabs[index];
                    final selected = _selectedRole == tab.role;
                    return ChoiceChip(
                      label: Text(tab.label),
                      selected: selected,
                      showCheckmark: false,
                      selectedColor: AppColors.textPrimary,
                      backgroundColor: AppColors.surface,
                      labelStyle: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: selected
                            ? AppColors.primary
                            : AppColors.textPrimary,
                      ),
                      shape: StadiumBorder(
                        side: BorderSide(
                          color: selected
                              ? AppColors.textPrimary
                              : AppColors.border,
                        ),
                      ),
                      onSelected: (_) =>
                          setState(() => _selectedRole = tab.role),
                    );
                  },
                ),
              ),

              // Honest Backend Matching Info Banner
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
                child: Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: AppColors.tintWarm,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: AppColors.border),
                  ),
                  child: Row(
                    children: [
                      const Icon(
                        Icons.hub_rounded,
                        size: 18,
                        color: AppColors.gold,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Showing active profiles returned by the discovery service. Personalized niche scoring awaits backend ranking support.',
                          style: AppTypography.bodyMedium().copyWith(
                            fontSize: 11.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      GestureDetector(
                        onTap: () => D13HowMatchingWorksSheet.show(context),
                        child: const Text(
                          'Learn →',
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            fontSize: 12,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              // Feed Body
              Expanded(
                child: recsAsync.when(
                  data: (allProfiles) {
                    final profiles = allProfiles.where((p) {
                      if (_dismissedIds.contains(p.id) ||
                          blockedIds.contains(p.effectiveUserId) ||
                          isCurrentUserId(p.effectiveUserId)) {
                        return false;
                      }
                      if (_selectedRole == DiscoveryRole.all) return true;
                      final profileRole =
                          DiscoveryRoleExtension.fromString(p.role);
                      if (_selectedRole == DiscoveryRole.professional) {
                        return profileRole == DiscoveryRole.professional ||
                            profileRole == DiscoveryRole.podcaster;
                      }
                      return profileRole == _selectedRole;
                    }).toList();

                    if (profiles.isEmpty) {
                      return Center(
                        child: Padding(
                          padding: const EdgeInsets.all(28),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.people_outline_rounded,
                                size: 44,
                                color: AppColors.textMuted,
                              ),
                              const SizedBox(height: 12),
                              Text(
                                'No peer recommendations found',
                                style: AppTypography.headingMedium()
                                    .copyWith(fontSize: 16),
                              ),
                              const SizedBox(height: 6),
                              const Text(
                                'Try switching tabs or refreshing to see active creators and brands.',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.textSecondary,
                                  height: 1.45,
                                ),
                              ),
                            ],
                          ),
                        ),
                      );
                    }

                    return RefreshIndicator(
                      color: AppColors.primary,
                      onRefresh: () async {
                        setState(() => _dismissedIds.clear());
                        ref.invalidate(recommendationsProvider);
                        await ref.read(recommendationsProvider.future);
                      },
                      child: ListView.separated(
                        padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                        itemCount: profiles.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 12),
                        itemBuilder: (context, idx) {
                          final profile = profiles[idx];
                          final isRequested =
                              requestedIds.contains(profile.effectiveUserId);

                          return Dismissible(
                            key: ValueKey('rec-${profile.id}'),
                            direction: DismissDirection.endToStart,
                            background: Container(
                              alignment: Alignment.centerRight,
                              padding: const EdgeInsets.only(right: 20),
                              decoration: BoxDecoration(
                                color: AppColors.errorBg,
                                borderRadius: BorderRadius.circular(20),
                              ),
                              child: const Row(
                                mainAxisAlignment: MainAxisAlignment.end,
                                children: [
                                  Text(
                                    'Hide',
                                    style: TextStyle(
                                      color: AppColors.error,
                                      fontWeight: FontWeight.w800,
                                      fontSize: 12.5,
                                    ),
                                  ),
                                  SizedBox(width: 6),
                                  Icon(
                                    Icons.close_rounded,
                                    color: AppColors.error,
                                  ),
                                ],
                              ),
                            ),
                            onDismissed: (_) {
                              setState(() => _dismissedIds.add(profile.id));
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text(
                                    'Hid ${profile.name} from this session list',
                                  ),
                                  duration: const Duration(seconds: 2),
                                ),
                              );
                            },
                            child: _RecommendationCard(
                              profile: profile,
                              highlighted: idx == 0,
                              isRequested: isRequested,
                              onOpenProfile: () =>
                                  widget.onOpenProfile(profile.id),
                              onQuickView: () => D15ProfileQuickViewSheet.show(
                                context,
                                profile: profile,
                                isRequested: isRequested,
                                isOwnProfile:
                                    isCurrentUserId(profile.effectiveUserId),
                                onViewFullProfile: () =>
                                    widget.onOpenProfile(profile.id),
                                onConnect: () => _handleConnect(
                                  profile,
                                  remainingQuota,
                                ),
                              ),
                              onConnect: () => _handleConnect(
                                profile,
                                remainingQuota,
                              ),
                            ),
                          );
                        },
                      ),
                    );
                  },
                  loading: () => const Center(
                    child:
                        CircularProgressIndicator(color: AppColors.textPrimary),
                  ),
                  error: (err, _) => Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(
                            Icons.cloud_off_rounded,
                            size: 40,
                            color: AppColors.textMuted,
                          ),
                          const SizedBox(height: 12),
                          Text(
                            'Could not load recommendations',
                            style: AppTypography.headingMedium()
                                .copyWith(fontSize: 16),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            err.toString(),
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 12.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                          const SizedBox(height: 14),
                          ElevatedButton(
                            onPressed: () =>
                                ref.invalidate(recommendationsProvider),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.primary,
                              foregroundColor: AppColors.textPrimary,
                              elevation: 0,
                              shape: const StadiumBorder(),
                            ),
                            child: const Text(
                              'Retry',
                              style: TextStyle(fontWeight: FontWeight.w800),
                            ),
                          ),
                        ],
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

  Future<void> _handleConnect(
    ProfileCardModel profile,
    int remainingQuota,
  ) async {
    if (remainingQuota <= 0) {
      PopDialogs.showQuotaPaywall(context);
      return;
    }

    final result = await ref
        .read(connectionQuotaProvider.notifier)
        .requestConnectionWithResult(profile.effectiveUserId);
    if (!mounted) return;
    if (result.quotaExceeded) {
      PopDialogs.showQuotaPaywall(context);
      return;
    }
    if (result.success) {
      D16ConnectSentOverlay.show(
        context,
        handle: profile.handle,
        targetName: profile.name,
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            result.errorMessage ?? 'Could not send connection request.',
          ),
        ),
      );
    }
  }
}

class _RecommendationCard extends StatelessWidget {
  final ProfileCardModel profile;
  final bool highlighted;
  final bool isRequested;
  final VoidCallback onOpenProfile;
  final VoidCallback onQuickView;
  final VoidCallback onConnect;

  const _RecommendationCard({
    required this.profile,
    required this.highlighted,
    required this.isRequested,
    required this.onOpenProfile,
    required this.onQuickView,
    required this.onConnect,
  });

  @override
  Widget build(BuildContext context) {
    final subtitleParts = <String>[
      if (profile.category.isNotEmpty) profile.category,
      if (profile.city.isNotEmpty) profile.city,
      if (profile.reviewCount > 0) '★ ${profile.rating.toStringAsFixed(1)}',
    ];

    final isBrand = profile.role.toUpperCase() == 'BRAND';
    return Material(
      color: AppColors.surfacePure,
      borderRadius: BorderRadius.circular(24),
      child: InkWell(
        onTap: onOpenProfile,
        onLongPress: onQuickView,
        borderRadius: BorderRadius.circular(24),
        child: Container(
          padding: const EdgeInsets.all(15),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            border: Border.all(
              color: highlighted ? AppColors.textPrimary : const Color(0xFFEBE5D9),
              width: highlighted ? 1.4 : 1.0,
            ),
            boxShadow: [
              BoxShadow(
                color: AppColors.textPrimary.withValues(alpha: 0.045),
                blurRadius: 16,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  CreatorAvatarImage(
                    imageUrl: profile.avatarUrl,
                    name: profile.name,
                    size: 44,
                    borderRadius: isBrand ? 14 : 999,
                    backgroundColor:
                        isBrand ? AppColors.textPrimary : const Color(0xFFEAE3D4),
                    foregroundColor:
                        isBrand ? AppColors.primary : AppColors.textPrimary,
                    borderColor:
                        isBrand ? AppColors.textPrimary : const Color(0xFF2B2621),
                    borderWidth: isBrand ? 0 : 1.0,
                  ),
                  const SizedBox(width: 11),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                profile.name,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w900,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                            if (profile.isVerified) ...[
                              const SizedBox(width: 5),
                              Container(
                                width: 15,
                                height: 15,
                                decoration: const BoxDecoration(
                                  color: AppColors.textPrimary,
                                  shape: BoxShape.circle,
                                ),
                                child: const Icon(
                                  Icons.check_rounded,
                                  size: 10,
                                  color: AppColors.primary,
                                ),
                              ),
                            ],
                          ],
                        ),
                        if (subtitleParts.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(
                            subtitleParts.join(' · '),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
              if (profile.matchReasons.isNotEmpty ||
                  profile.matchReason.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: (profile.matchReasons.isNotEmpty
                          ? profile.matchReasons.map((r) => r.label)
                          : [profile.matchReason])
                      .where((label) => label.trim().isNotEmpty)
                      .map((label) {
                    return Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 9,
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: highlighted
                            ? AppColors.primary.withValues(alpha: 0.35)
                            : AppColors.tintSand,
                        borderRadius: BorderRadius.circular(8),
                        border: Border.all(color: AppColors.border),
                      ),
                      child: Text(
                        label,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ],
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      onPressed: onOpenProfile,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.textPrimary,
                        minimumSize: const Size(0, 40),
                        side: const BorderSide(
                          color: AppColors.textPrimary,
                          width: 1.5,
                        ),
                        shape: const StadiumBorder(),
                      ),
                      child: const Text(
                        'Profile',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: ElevatedButton(
                      onPressed: isRequested ? null : onConnect,
                      style: ElevatedButton.styleFrom(
                        backgroundColor: isRequested
                            ? AppColors.backgroundSecondary
                            : AppColors.primary,
                        foregroundColor: AppColors.textPrimary,
                        elevation: 0,
                        minimumSize: const Size(0, 40),
                        shape: const StadiumBorder(),
                      ),
                      child: Text(
                        isRequested ? 'Requested ✓' : 'Connect',
                        style: const TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
