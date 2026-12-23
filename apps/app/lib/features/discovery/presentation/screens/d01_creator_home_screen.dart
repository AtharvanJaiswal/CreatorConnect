import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/network/connectivity_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../creator_collaboration/domain/entities/creator_collab_entities.dart';
import '../../../creator_collaboration/presentation/controllers/creator_collab_controllers.dart';
import '../../../creator_collaboration/presentation/screens/collab_detail_screen.dart';
import '../../../creator_collaboration/presentation/screens/express_interest_sheet.dart';
import '../../../creator_collaboration/presentation/widgets/creator_collab_card.dart';
import '../../../module_g/domain/entities/assignment_permissions.dart';
import '../../../module_g/domain/entities/module_g_entities.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../module_g/presentation/screens/g02_assignment_search_screen.dart';
import '../../../module_g/presentation/screens/g03_assignment_detail_screen.dart';
import '../../../module_g/presentation/screens/g03b_apply_pitch_screen.dart';
import '../../../module_g/presentation/screens/g10_project_workspace_screen.dart';
import '../../../module_g/presentation/theme/module_g_theme.dart';
import '../../../module_g/presentation/widgets/module_g_widgets.dart';
import '../../domain/entities/dashboard_category_config.dart';
import '../../domain/entities/discovery_entities.dart';
import '../bottom_sheets/d15_profile_quick_view_sheet.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';
import '../widgets/offline_banner_widget.dart';
import 'd10_brand_public_profile_screen.dart';

class D01CreatorHomeScreen extends ConsumerWidget {
  final VoidCallback onNavigateToNotifications;
  final VoidCallback onNavigateToChat;
  final ValueChanged<String> onOpenProfile;
  final ValueChanged<String> onApplyOpportunity;
  final VoidCallback? onEditCategories;
  final ValueChanged<String>? onQuickAction;
  final VoidCallback? onOpenDiscoverTab;

  const D01CreatorHomeScreen({
    super.key,
    required this.onNavigateToNotifications,
    required this.onNavigateToChat,
    required this.onOpenProfile,
    required this.onApplyOpportunity,
    this.onEditCategories,
    this.onQuickAction,
    this.onOpenDiscoverTab,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(homeDashboardProvider);
    final notifier = ref.read(homeDashboardProvider.notifier);
    final unreadCount = ref.watch(notificationCenterProvider).unreadCount;
    final remainingQuota = ref.watch(connectionQuotaProvider);
    final persona = state.persona;
    final visibleRecs = state.filteredRecommendations;
    final moduleGBriefs = ref.watch(assignmentDiscoveryProvider);
    final moduleGApps = ref.watch(moduleGMyApplicationsProvider);
    final roleContextAsync = ref.watch(moduleGRoleContextProvider);
    final ownedIdsAsync = ref.watch(brandOwnedAssignmentIdsProvider);
    final roleContext = roleContextAsync.valueOrNull;
    final ownedIds = ownedIdsAsync.valueOrNull;
    final appliedIds = moduleGApps.items
        .where((a) => a.status != ModuleGApplicationStatus.withdrawn)
        .map((a) => a.assignmentId)
        .toSet();
    final visibleAssignments = moduleGBriefs.sortedItems.take(3).toList();
    final collabState = ref.watch(collabDiscoveryProvider);
    final visibleCollabs = collabState.items.take(3).toList();
    final canExpressCollab = roleContext == null
        ? true
        : CollabRolePolicy.hasEligibleRole(
            roleContext.roles,
            roleContext.activeRole,
          );
    final width = MediaQuery.sizeOf(context).width;
    final hPad = width <= 340 ? 16.0 : 20.0;

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            await Future.wait([
              notifier.loadDashboard(state.role),
              ref.read(assignmentDiscoveryProvider.notifier).refresh(),
              ref.read(collabDiscoveryProvider.notifier).refresh(),
              ref.read(moduleGMyApplicationsProvider.notifier).load(),
            ]);
          },
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // Offline / Transient Error Strip
              SliverToBoxAdapter(
                child: Consumer(
                  builder: (context, ref, _) {
                    final netStatus = ref.watch(networkConnectivityProvider);
                    final showOffline =
                        state.isOfflineFallback || !netStatus.isOnline;
                    if (!showOffline) return const SizedBox.shrink();
                    return OfflineBannerWidget(
                      message: state.hasRealDashboardCache
                          ? 'Offline — showing saved dashboard snapshot'
                          : state.errorMessage ?? 'You are offline right now',
                      onRetry: () {
                        ref
                            .read(networkConnectivityProvider.notifier)
                            .retryConnectivity();
                        notifier.loadDashboard(state.role);
                      },
                    );
                  },
                ),
              ),

              // 1. Creator / Pro / Podcaster Header (HTML D01)
              SliverToBoxAdapter(
                child: _D01HeaderBar(
                  state: state,
                  personaBadge: persona.roleBadgeLabel,
                  unreadCount: unreadCount,
                  horizontalPadding: hPad,
                  onTapAvatar: () => onOpenProfile('self'),
                  onNavigateToNotifications: onNavigateToNotifications,
                  onNavigateToChat: onNavigateToChat,
                ),
              ),

              // 2. Initial Skeleton when first load has no data yet
              if (state.isLoading && !state.hasRealDashboardCache)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.symmetric(horizontal: hPad, vertical: 8),
                    child: const _D01LoadingSkeleton(),
                  ),
                )
              else ...[
                // 4. Availability Toggle Card (truthful server persistence check)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 4, hPad, 12),
                    child: _AvailabilityCard(
                      state: state,
                      onChanged: (next) async {
                        final res = await notifier.toggleAvailability(next);
                        if (context.mounted && res.message != null) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(res.message!),
                              backgroundColor: res.ok
                                  ? AppColors.textPrimary
                                  : AppColors.error,
                              behavior: SnackBarBehavior.floating,
                            ),
                          );
                        }
                      },
                    ),
                  ),
                ),

                // 5. KPI Bento Row (2 cards: Earned + Rating, matching screenshot)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.symmetric(horizontal: hPad),
                    child: _CreatorStatsRow(
                      state: state,
                      persona: persona,
                      onTapEarned: () =>
                          _showPayoutsUnavailableDialog(context, ref),
                    ),
                  ),
                ),

                // 6. Quick Actions Row (Rate Card | Portfolio | Payouts)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 4),
                    child: _QuickActionsRow(
                      roleKey: state.role,
                      onRateCard: () {
                        if (onQuickAction != null) {
                          onQuickAction!('role_details');
                        } else {
                          Navigator.pushNamed(
                            context,
                            '/profile/creator-details',
                          );
                        }
                      },
                      onPortfolio: () {
                        if (onQuickAction != null) {
                          onQuickAction!('portfolio');
                        } else {
                          Navigator.pushNamed(context, '/portfolio');
                        }
                      },
                      onPayouts: () => _showPayoutsUnavailableDialog(context, ref),
                    ),
                  ),
                ),
                if (canExpressCollab)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(hPad, 8, hPad, 4),
                      child: Material(
                        color: AppColors.primary,
                        borderRadius: BorderRadius.circular(18),
                        child: InkWell(
                          onTap: () =>
                              Navigator.pushNamed(context, '/collab/create'),
                          borderRadius: BorderRadius.circular(18),
                          child: Container(
                            constraints: const BoxConstraints(minHeight: 56),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 14,
                              vertical: 11,
                            ),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(18),
                              border: Border.all(
                                color: AppColors.textPrimary,
                                width: 1.2,
                              ),
                            ),
                            child: Row(
                              children: [
                                Container(
                                  width: 36,
                                  height: 36,
                                  decoration: BoxDecoration(
                                    color: AppColors.textPrimary,
                                    borderRadius: BorderRadius.circular(11),
                                  ),
                                  child: const Icon(
                                    Icons.handshake_outlined,
                                    size: 19,
                                    color: AppColors.primary,
                                  ),
                                ),
                                const SizedBox(width: 11),
                                const Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text(
                                        'Post Collaboration',
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w900,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                      SizedBox(height: 1),
                                      Text(
                                        'Share a creative idea and find collaborators.',
                                        maxLines: 2,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w600,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(width: 6),
                                const Icon(
                                  Icons.arrow_forward_rounded,
                                  size: 18,
                                  color: AppColors.textPrimary,
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),

                // 6. Active Deliverable / Project Section (only from real GET /api/v1/projects)
                if (state.activeProjects.isNotEmpty)
                  SliverToBoxAdapter(
                    child: _ActiveDeliverablesSection(
                      projects: state.activeProjects,
                      horizontalPadding: hPad,
                    ),
                  )
                else
                  SliverToBoxAdapter(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _SectionHeader(
                          title: 'ACTIVE DELIVERABLE',
                          actionLabel: '',
                          horizontalPadding: hPad,
                          onAction: () {},
                        ),
                        Padding(
                          padding: EdgeInsets.symmetric(horizontal: hPad),
                          child: Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(16),
                            decoration: BoxDecoration(
                              color: AppColors.surface,
                              borderRadius: BorderRadius.circular(22),
                              border: Border.all(
                                color: const Color(0xFFEBE5D9),
                                width: 1,
                              ),
                              boxShadow: [
                                BoxShadow(
                                  color: AppColors.textPrimary.withValues(
                                    alpha: 0.04,
                                  ),
                                  blurRadius: 16,
                                  offset: const Offset(0, 6),
                                ),
                              ],
                            ),
                            child: const Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'No active deliverables',
                                        style: TextStyle(
                                          fontSize: 13.5,
                                          fontWeight: FontWeight.w900,
                                          color: AppColors.textPrimary,
                                        ),
                                      ),
                                      SizedBox(height: 2),
                                      Text(
                                        'Accepted brand briefs & milestones appear here',
                                        style: TextStyle(
                                          fontSize: 11,
                                          color: AppColors.textSecondary,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),

                // 9. Latest Paid Briefs (shared Module G AssignmentCard + minor-unit formatter)
                SliverToBoxAdapter(
                  child: _SectionHeader(
                    title: 'LATEST BRIEFS',
                    actionLabel: 'See all',
                    horizontalPadding: hPad,
                    onAction: () {
                      if (onOpenDiscoverTab != null) {
                        onOpenDiscoverTab!();
                      } else {
                        Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (_) => const G02AssignmentSearchScreen(),
                          ),
                        );
                      }
                    },
                  ),
                ),
                if (moduleGBriefs.isLoading && visibleAssignments.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: hPad),
                      child: const ModuleGLoadingSkeleton(count: 2),
                    ),
                  )
                else if (visibleAssignments.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: hPad),
                      child: _EmptySectionCard(
                        icon: Icons.campaign_outlined,
                        title: 'No published briefs right now',
                        subtitle:
                            'Browse Discovery to explore upcoming paid brand campaigns and creator opportunities.',
                        actionLabel: 'Browse Discovery',
                        onAction: () {
                          if (onOpenDiscoverTab != null) {
                            onOpenDiscoverTab!();
                          } else {
                            onQuickAction?.call('discover');
                          }
                        },
                      ),
                    ),
                  )
                else
                  SliverPadding(
                    padding: EdgeInsets.symmetric(horizontal: hPad),
                    sliver: SliverList.builder(
                      itemCount: visibleAssignments.length,
                      itemBuilder: (context, index) {
                        final raw = visibleAssignments[index];
                        final isApplied = appliedIds.contains(raw.id);
                        final brief = raw.copyWith(hasApplied: isApplied);
                        final perms = AssignmentPermissions.evaluate(
                          isAuthLoading: roleContextAsync.isLoading ||
                              (roleContext?.hasBrandRole == true &&
                                  ownedIdsAsync.isLoading),
                          roleContext: roleContext,
                          assignment: brief,
                          serverOwnedAssignmentIds: ownedIds,
                        );
                        final canApply = perms.canApply;
                        return AssignmentCard(
                          assignment: brief,
                          ctaLabel: isApplied ? 'Applied ✓' : 'Apply Now',
                          onTapCard: () async {
                            await Navigator.push(
                              context,
                              MaterialPageRoute<void>(
                                builder: (_) => G03AssignmentDetailScreen(
                                  assignmentId: brief.id,
                                  initialAssignment: brief,
                                ),
                              ),
                            );
                            ref
                                .read(moduleGMyApplicationsProvider.notifier)
                                .load();
                          },
                          onTapBrand: brief.brandId.isNotEmpty
                              ? () {
                                  Navigator.push(
                                    context,
                                    MaterialPageRoute<void>(
                                      builder: (_) =>
                                          D10BrandPublicProfileScreen(
                                        brandId: brief.brandId,
                                      ),
                                    ),
                                  );
                                }
                              : null,
                          onTapApply: () async {
                            if (canApply &&
                                !isApplied &&
                                brief.isOpenForApplications) {
                              await Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) =>
                                      G03BApplyPitchScreen(assignment: brief),
                                ),
                              );
                            } else {
                              await Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) => G03AssignmentDetailScreen(
                                    assignmentId: brief.id,
                                    initialAssignment: brief,
                                  ),
                                ),
                              );
                            }
                            ref
                                .read(moduleGMyApplicationsProvider.notifier)
                                .load();
                          },
                        );
                      },
                    ),
                  ),

                // 9B. Creative Collaborations (Peer Creator Collaboration Requests)
                SliverToBoxAdapter(
                  child: _SectionHeader(
                    title: 'CREATIVE COLLABORATIONS',
                    actionLabel: 'View All',
                    horizontalPadding: hPad,
                    onAction: () =>
                        Navigator.pushNamed(context, '/collab/mine'),
                  ),
                ),
                if (collabState.isLoading && visibleCollabs.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: hPad),
                      child: const ModuleGLoadingSkeleton(count: 1),
                    ),
                  )
                else if (visibleCollabs.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: hPad),
                      child: _EmptySectionCard(
                        icon: Icons.groups_outlined,
                        title: 'No peer collaborations posted yet',
                        subtitle:
                            'Share a creative idea and find collaborators for shoots, videos, or podcasts.',
                        actionLabel: 'Post Collaboration',
                        onAction: () =>
                            Navigator.pushNamed(context, '/collab/create'),
                      ),
                    ),
                  )
                else
                  SliverPadding(
                    padding: EdgeInsets.symmetric(horizontal: hPad),
                    sliver: SliverList.builder(
                      itemCount: visibleCollabs.length,
                      itemBuilder: (context, index) {
                        final collab = visibleCollabs[index];
                        return CreatorCollabCard(
                          request: collab,
                          compact: true,
                          currentUserId: roleContext?.userId,
                          canExpressInterest: canExpressCollab,
                          onTapCard: () => Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => CollabDetailScreen(
                                requestId: collab.id,
                                initialRequest: collab,
                              ),
                            ),
                          ),
                          onTapAuthor: () => onOpenProfile(collab.authorUserId),
                          onTapAction: () async {
                            if (canExpressCollab &&
                                !collab.isOwnedByUser(roleContext?.userId) &&
                                collab.effectiveStatus ==
                                    CollabRequestStatus.published &&
                                collab.totalOpenSlots > 0) {
                              await ExpressInterestSheet.show(
                                context,
                                request: collab,
                              );
                            } else {
                              await Navigator.push(
                                context,
                                MaterialPageRoute<void>(
                                  builder: (_) => CollabDetailScreen(
                                    requestId: collab.id,
                                    initialRequest: collab,
                                  ),
                                ),
                              );
                            }
                          },
                        );
                      },
                    ),
                  ),

                // 10. Recommended Profiles Carousel
                SliverToBoxAdapter(
                  child: _SectionHeader(
                    title: persona.recommendationsTitle,
                    actionLabel: 'See all',
                    horizontalPadding: hPad,
                    onAction: () =>
                        Navigator.pushNamed(context, '/recommendations'),
                  ),
                ),
                if (visibleRecs.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: hPad),
                      child: _EmptySectionCard(
                        icon: Icons.people_outline_rounded,
                        title: 'No recommendations loaded yet',
                        subtitle:
                            'Explore the directory to connect with creators, brands, and pros.',
                        actionLabel: 'Open Discover',
                        onAction: () {
                          if (onOpenDiscoverTab != null) {
                            onOpenDiscoverTab!();
                          } else {
                            onQuickAction?.call('discover');
                          }
                        },
                      ),
                    ),
                  )
                else
                  SliverToBoxAdapter(
                    child: SizedBox(
                      height: 164,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        padding: EdgeInsets.symmetric(horizontal: hPad),
                        itemCount: visibleRecs.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 12),
                        itemBuilder: (context, index) {
                          final profile = visibleRecs[index];
                          return _RecommendedProfileCard(
                            profile: profile,
                            onTap: () => onOpenProfile(profile.id),
                            onLongPress: () => _showQuickView(
                              context,
                              ref,
                              profile,
                            ),
                            onConnect: () => _handleConnect(
                              context,
                              ref,
                              profile,
                            ),
                          );
                        },
                      ),
                    ),
                  ),

                // 11. Profile Strength Card (server-authoritative completion score)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 16, hPad, 24),
                    child: InkWell(
                      onTap: () {
                        if (onQuickAction != null) {
                          onQuickAction!('profile_hub');
                        } else {
                          Navigator.pushNamed(context, '/profile/completion');
                        }
                      },
                      borderRadius: BorderRadius.circular(16),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 12,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.tintWarm,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(color: AppColors.border),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    state.isCompletionAvailable
                                        ? 'Profile Strength · ${state.completionPercentage}%'
                                        : 'Profile Strength · Not synced',
                                    style: AppTypography.bodyMedium().copyWith(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${state.city.isNotEmpty ? '${state.city} · ' : ''}$remainingQuota/5 daily connects left',
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: AppColors.textSecondary,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 5,
                              ),
                              decoration: BoxDecoration(
                                color: state.isCompletionAvailable &&
                                        state.completionPercentage >= 80
                                    ? AppColors.successBg
                                    : AppColors.warningBg,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                state.isCompletionAvailable &&
                                        state.completionPercentage >= 80
                                    ? 'Live'
                                    : 'Setup',
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w800,
                                  color: state.isCompletionAvailable &&
                                          state.completionPercentage >= 80
                                      ? AppColors.success
                                      : AppColors.warning,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),

                // Extra clearance for bottom navigation bar
                const SliverToBoxAdapter(child: SizedBox(height: 24)),
              ],
            ],
          ),
        ),
      ),
    );
  }

  void _showQuickView(
    BuildContext context,
    WidgetRef ref,
    ProfileCardModel profile,
  ) {
    showModalBottomSheet(
      context: context,
      backgroundColor: Colors.transparent,
      isScrollControlled: true,
      builder: (_) => D15ProfileQuickViewSheet(
        profile: profile,
        onViewFullProfile: () {
          Navigator.pop(context);
          onOpenProfile(profile.id);
        },
        onConnect: () {
          Navigator.pop(context);
          _handleConnect(context, ref, profile);
        },
      ),
    );
  }

  Future<void> _handleConnect(
    BuildContext context,
    WidgetRef ref,
    ProfileCardModel profile,
  ) async {
    final res = await ref
        .read(connectionQuotaProvider.notifier)
        .requestConnectionWithResult(profile.effectiveUserId);
    if (!context.mounted) return;
    if (res.quotaExceeded) {
      PopDialogs.showQuotaPaywall(
        context,
        onUpgrade: () => _showProUnavailableDialog(context),
      );
      return;
    }
    if (!res.success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.errorMessage ?? 'Could not send connection request right now.',
          ),
          backgroundColor: AppColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }
    final updated = Set<String>.from(ref.read(requestedConnectionIdsProvider))
      ..add(profile.id);
    ref.read(requestedConnectionIdsProvider.notifier).state = updated;

    D16ConnectSentOverlay.show(
      context,
      handle: profile.handle.isNotEmpty ? profile.handle : profile.name,
      targetName: profile.name,
    );
  }

  void _showPayoutsUnavailableDialog(BuildContext context, WidgetRef ref) {
    final projectsAsync = ref.read(myProjectsProvider('talent'));
    final projects = projectsAsync.valueOrNull ?? const <ModuleGProjectEntity>[];
    final completedProjects = projects
        .where((p) => p.status == ModuleGProjectStatus.completed)
        .toList();
    final activeProjects = projects
        .where((p) =>
            p.status != ModuleGProjectStatus.completed &&
            p.status != ModuleGProjectStatus.cancelled)
        .toList();
    final completedMinor = completedProjects.fold<int>(
      0,
      (sum, p) => sum + p.totalAmountMinor,
    );
    final activeMinor = activeProjects.fold<int>(
      0,
      (sum, p) => sum + p.totalAmountMinor,
    );

    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text(
          'Payouts & Invoices (Simulated)',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17),
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: ModuleGColors.bgSecondary,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Completed Projects (${completedProjects.length}): ${ModuleGMoney.formatMinorUnits(completedMinor)}',
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Active Projects (${activeProjects.length}): ${ModuleGMoney.formatMinorUnits(activeMinor)}',
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            const Text(
              'Payments run in Simulated Sandbox Mode only. Creator ledger payouts and transaction history endpoints (GET /api/v1/payments/mine) are still pending backend API release; inspect project escrow inside each Project Workspace.',
              style: TextStyle(fontSize: 12.5, color: AppColors.textSecondary, height: 1.45),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Got it', style: TextStyle(fontWeight: FontWeight.w800)),
          ),
        ],
      ),
    );
  }

  void _showProUnavailableDialog(BuildContext context) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: const Text(
          'Creator Pro Plan',
          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 17),
        ),
        content: const Text(
          'Subscription checkout is not enabled in this build yet. Free accounts allow up to 5 connection requests per UTC day.',
          style: TextStyle(fontSize: 13, color: AppColors.textSecondary, height: 1.45),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close', style: TextStyle(fontWeight: FontWeight.w800)),
          ),
        ],
      ),
    );
  }
}

class _D01HeaderBar extends StatelessWidget {
  final HomeDashboardState state;
  final String personaBadge;
  final int unreadCount;
  final double horizontalPadding;
  final VoidCallback onTapAvatar;
  final VoidCallback onNavigateToNotifications;
  final VoidCallback onNavigateToChat;

  const _D01HeaderBar({
    required this.state,
    required this.personaBadge,
    required this.unreadCount,
    required this.horizontalPadding,
    required this.onTapAvatar,
    required this.onNavigateToNotifications,
    required this.onNavigateToChat,
  });

  @override
  Widget build(BuildContext context) {
    final displayTitle = state.displayName.isNotEmpty
        ? state.displayName
        : (state.roleSpecialty.isNotEmpty ? state.roleSpecialty : personaBadge);
    final metaParts = <String>[
      if (state.handle.isNotEmpty) state.handle,
      if (state.city.isNotEmpty) state.city,
    ];

    return Padding(
      padding: EdgeInsets.fromLTRB(horizontalPadding, 12, horizontalPadding, 8),
      child: Row(
        children: [
          Semantics(
            button: true,
            label: 'Open your public profile',
            child: InkWell(
              onTap: onTapAvatar,
              borderRadius: BorderRadius.circular(999),
              child: CreatorAvatarImage(
                imageUrl: state.avatarUrl,
                name: displayTitle,
                size: 44,
                borderRadius: 999,
                backgroundColor: const Color(0xFFFFF3C4),
                borderColor: AppColors.textPrimary,
                borderWidth: 2,
                showOnlineDot: state.isAvailable,
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: InkWell(
              onTap: onTapAvatar,
              borderRadius: BorderRadius.circular(10),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            displayTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: AppTypography.headingMedium().copyWith(
                              fontSize: 17,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                        if (state.isVerified) ...[
                          const SizedBox(width: 5),
                          const Icon(
                            Icons.verified_rounded,
                            size: 16,
                            color: AppColors.success,
                          ),
                        ],
                      ],
                    ),
                    if (metaParts.isNotEmpty) ...[
                      const SizedBox(height: 2),
                      Text(
                        metaParts.join(' · '),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w600,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(width: 8),
          _CircleIconButton(
            icon: Icons.notifications_none_rounded,
            tooltip: 'Notifications',
            showBadge: unreadCount > 0,
            onPressed: onNavigateToNotifications,
          ),
          const SizedBox(width: 8),
          _CircleIconButton(
            icon: Icons.chat_bubble_outline_rounded,
            tooltip: 'Messages',
            onPressed: onNavigateToChat,
          ),
        ],
      ),
    );
  }
}

class _CircleIconButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final bool showBadge;
  final VoidCallback onPressed;

  const _CircleIconButton({
    required this.icon,
    required this.tooltip,
    this.showBadge = false,
    required this.onPressed,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 44,
      height: 44,
      child: Material(
        color: AppColors.surface,
        shape: const CircleBorder(
          side: BorderSide(color: AppColors.border, width: 1.5),
        ),
        child: InkWell(
          onTap: onPressed,
          customBorder: const CircleBorder(),
          child: Tooltip(
            message: tooltip,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Icon(icon, size: 19, color: AppColors.textPrimary),
                if (showBadge)
                  Positioned(
                    top: 9,
                    right: 9,
                    child: Container(
                      width: 8,
                      height: 8,
                      decoration: BoxDecoration(
                        color: AppColors.error,
                        shape: BoxShape.circle,
                        border: Border.all(color: AppColors.surface, width: 1.5),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AvailabilityCard extends StatelessWidget {
  final HomeDashboardState state;
  final ValueChanged<bool> onChanged;

  const _AvailabilityCard({required this.state, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final canToggle = state.canEditAvailabilityServerSide;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFFEBE5D9), width: 1),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.04),
            blurRadius: 14,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Open for Collaborations',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  canToggle
                      ? (state.city.isNotEmpty
                          ? 'Visible to verified brands in ${state.city}'
                          : 'Visible to verified brands')
                      : 'Availability status sync is currently enabled for Production Pro profiles',
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppColors.textSecondary,
                    height: 1.3,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          if (state.isSavingAvailability)
            const SizedBox(
              width: 24,
              height: 24,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: AppColors.primary,
              ),
            )
          else
            Semantics(
              toggled: state.isAvailable,
              enabled: canToggle,
              label: 'Toggle availability',
              child: InkWell(
                onTap: canToggle ? () => onChanged(!state.isAvailable) : null,
                borderRadius: BorderRadius.circular(999),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 2,
                    vertical: 6,
                  ),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 180),
                    width: 40,
                    height: 24,
                    padding: const EdgeInsets.all(3),
                    decoration: BoxDecoration(
                      color: !canToggle
                          ? AppColors.disabled
                          : (state.isAvailable
                              ? AppColors.textPrimary
                              : AppColors.disabled),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: AnimatedAlign(
                      duration: const Duration(milliseconds: 180),
                      alignment: state.isAvailable
                          ? Alignment.centerRight
                          : Alignment.centerLeft,
                      child: Container(
                        width: 18,
                        height: 18,
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          shape: BoxShape.circle,
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.18),
                              blurRadius: 3,
                              offset: const Offset(0, 1),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _CreatorStatsRow extends StatelessWidget {
  final HomeDashboardState state;
  final DashboardPersonaConfig persona;
  final VoidCallback? onTapEarned;

  const _CreatorStatsRow({
    required this.state,
    required this.persona,
    this.onTapEarned,
  });

  static String _formatCompactCurrency(int minorUnits, String currency) {
    final symbol = ModuleGMoney.currencySymbol(currency);
    final major = ModuleGMoney.minorUnitsToMajor(minorUnits);
    if (major <= 0) return '${symbol}0';
    if (major >= 100000) {
      final l = major / 100000;
      final str = l.truncateToDouble() == l
          ? l.toStringAsFixed(0)
          : l.toStringAsFixed(1);
      return '$symbol${str}L';
    }
    if (major >= 1000) {
      final k = major / 1000;
      final str = k.truncateToDouble() == k
          ? k.toStringAsFixed(0)
          : k.toStringAsFixed(1);
      return '$symbol${str}K';
    }
    return ModuleGMoney.formatMinorUnits(minorUnits, currency: currency);
  }

  @override
  Widget build(BuildContext context) {
    final completedProjects = state.activeProjects.where((p) {
      final st = (p['status'] ?? '').toString().toUpperCase();
      return st == 'COMPLETED' || st == 'PAID';
    }).toList();
    final ongoingProjectsCount = state.activeProjects.where((p) {
      final st = (p['status'] ?? '').toString().toUpperCase();
      return st == 'IN_PROGRESS' || st == 'ACTIVE' || st == 'IN_REVIEW';
    }).length;

    var earnedMinor = 0;
    var currency = 'INR';
    for (final p in completedProjects) {
      final amt = (p['totalAmount'] as num?)?.toInt() ?? 0;
      if (amt > 0) earnedMinor += amt;
      final c = (p['currency'] ?? '').toString().trim();
      if (c.isNotEmpty) currency = c;
    }

    final statEarnedRaw =
        state.stats['totalEarnedMinor'] ??
        state.stats['earnedMinor'] ??
        state.stats['totalEarned'] ??
        state.stats['earnedAmount'];
    if (earnedMinor == 0 && statEarnedRaw is num && statEarnedRaw > 0) {
      // If backend dashboard returns minor units in totalEarnedMinor, use directly;
      // otherwise treat major units cleanly if explicitly keyed without Minor.
      earnedMinor = state.stats.containsKey('totalEarnedMinor') ||
              state.stats.containsKey('earnedMinor')
          ? statEarnedRaw.toInt()
          : ModuleGMoney.rupeesToMinorUnits(statEarnedRaw.toInt());
    }

    final paidCount =
        (state.stats['paidProjectsCount'] as num?)?.toInt() ??
        completedProjects.length;
    final earnedValue = _formatCompactCurrency(earnedMinor, currency);
    final earnedSub = paidCount > 0
        ? '$paidCount paid'
        : (ongoingProjectsCount > 0
            ? '$ongoingProjectsCount active'
            : '0 paid');
    final rawTrend = (state.stats['earningsTrend'] as String?)?.trim();
    final earnedBadge = (rawTrend != null && rawTrend.isNotEmpty)
        ? rawTrend
        : (paidCount > 0
            ? 'Paid'
            : (ongoingProjectsCount > 0 ? 'Escrow' : 'Sandbox'));

    final rawReviewCount = (state.stats['reviewCount'] as num?)?.toInt() ?? 0;
    final rawRating = (state.stats['rating'] as num?)?.toDouble() ?? 0.0;
    final hasReviews = rawReviewCount > 0 && rawRating > 0;
    final ratingDisplay = hasReviews ? rawRating.toStringAsFixed(1) : 'New';
    final reviewSub = hasReviews
        ? '$rawReviewCount ${rawReviewCount == 1 ? 'review' : 'reviews'}'
        : 'No reviews yet';
    final rawRankBadge =
        (state.stats['ratingPercentileLabel'] as String?)?.trim();
    final rawBriefs =
        state.stats['openBriefsCount'] ?? state.nearbyOpportunities.length;
    final briefsCount = rawBriefs is num ? rawBriefs.toInt() : 0;
    final ratingBadge = (rawRankBadge != null && rawRankBadge.isNotEmpty)
        ? rawRankBadge
        : (hasReviews && rawRating >= 4.5
            ? 'Top Rated'
            : (briefsCount > 0
                ? '$briefsCount briefs'
                : (state.isVerified ? 'Verified' : persona.roleBadgeLabel)));

    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: _EarnedBentoCard(
              value: earnedValue,
              subtitle: earnedSub,
              badgeText: earnedBadge,
              onTap: onTapEarned,
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: _RatingBentoCard(
              ratingDisplay: ratingDisplay,
              hasReviews: hasReviews,
              subtitle: reviewSub,
              badgeText: ratingBadge,
            ),
          ),
        ],
      ),
    );
  }
}

class _EarnedBentoCard extends StatelessWidget {
  final String value;
  final String subtitle;
  final String badgeText;
  final VoidCallback? onTap;

  const _EarnedBentoCard({
    required this.value,
    required this.subtitle,
    required this.badgeText,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.textPrimary,
      borderRadius: BorderRadius.circular(22),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(22),
        child: Stack(
          children: [
            Positioned(
              top: -28,
              right: -24,
              child: IgnorePointer(
                child: Container(
                  width: 112,
                  height: 112,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: RadialGradient(
                      colors: [
                        AppColors.primary.withValues(alpha: 0.22),
                        Colors.transparent,
                      ],
                    ),
                  ),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(15),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'EARNED',
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.8,
                          color: Color(0xFF9C9489),
                        ),
                      ),
                      Container(
                        width: 30,
                        height: 30,
                        decoration: BoxDecoration(
                          color: const Color(0xFF2B2413),
                          borderRadius: BorderRadius.circular(9),
                          border: Border.all(
                            color: const Color(0xFF6B531B),
                            width: 1,
                          ),
                        ),
                        child: const Icon(
                          Icons.credit_card_outlined,
                          size: 16,
                          color: AppColors.primary,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(
                    value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTypography.headingLarge().copyWith(
                      fontSize: 25,
                      fontWeight: FontWeight.w900,
                      color: Colors.white,
                      letterSpacing: -0.6,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          subtitle,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: Color(0xFF9C9489),
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: const Color(0xFF15291D),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          badgeText,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            color: Color(0xFF4ADE80),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RatingBentoCard extends StatelessWidget {
  final String ratingDisplay;
  final bool hasReviews;
  final String subtitle;
  final String badgeText;

  const _RatingBentoCard({
    required this.ratingDisplay,
    required this.hasReviews,
    required this.subtitle,
    required this.badgeText,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: const Color(0xFFEBE5D9), width: 1),
        boxShadow: [
          BoxShadow(
            color: AppColors.textPrimary.withValues(alpha: 0.04),
            blurRadius: 16,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Stack(
        children: [
          Positioned(
            top: -28,
            right: -24,
            child: IgnorePointer(
              child: Container(
                width: 112,
                height: 112,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: RadialGradient(
                    colors: [
                      AppColors.primary.withValues(alpha: 0.16),
                      Colors.transparent,
                    ],
                  ),
                ),
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(15),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'RATING',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.8,
                        color: Color(0xFF8C8479),
                      ),
                    ),
                    Container(
                      width: 30,
                      height: 30,
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF8DF),
                        borderRadius: BorderRadius.circular(9),
                        border: Border.all(
                          color: const Color(0xFFF3DF9B),
                          width: 1,
                        ),
                      ),
                      child: const Icon(
                        Icons.star_rounded,
                        size: 17,
                        color: Color(0xFFE5A910),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    Flexible(
                      child: Text(
                        ratingDisplay,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: AppTypography.headingLarge().copyWith(
                          fontSize: 25,
                          fontWeight: FontWeight.w900,
                          color: AppColors.textPrimary,
                          letterSpacing: -0.6,
                        ),
                      ),
                    ),
                    const SizedBox(width: 4),
                    Icon(
                      hasReviews
                          ? Icons.star_rounded
                          : Icons.star_outline_rounded,
                      size: 20,
                      color: const Color(0xFFF5B400),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        subtitle,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF8C8479),
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF8E1),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(
                          color: const Color(0xFFF3DF9B),
                          width: 1,
                        ),
                      ),
                      child: Text(
                        badgeText,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFFB37D00),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _QuickActionsRow extends StatelessWidget {
  final String roleKey;
  final VoidCallback onRateCard;
  final VoidCallback onPortfolio;
  final VoidCallback onPayouts;

  const _QuickActionsRow({
    required this.roleKey,
    required this.onRateCard,
    required this.onPortfolio,
    required this.onPayouts,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _ActionPillButton(
            label: roleKey.toUpperCase() == 'PODCASTER' ? 'Show Details' : 'Rate Card',
            onTap: onRateCard,
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _ActionPillButton(label: 'Portfolio', onTap: onPortfolio),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: _ActionPillButton(label: 'Payouts', onTap: onPayouts),
        ),
      ],
    );
  }
}

class _ActionPillButton extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  const _ActionPillButton({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 40,
      child: OutlinedButton(
        onPressed: onTap,
        style: OutlinedButton.styleFrom(
          backgroundColor: AppColors.surface,
          foregroundColor: AppColors.textPrimary,
          side: const BorderSide(color: AppColors.textPrimary, width: 1.15),
          minimumSize: const Size(0, 40),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 0),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          shape: const StadiumBorder(),
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w800,
            height: 1.15,
          ),
        ),
      ),
    );
  }
}

class _ActiveDeliverablesSection extends StatelessWidget {
  final List<Map<String, dynamic>> projects;
  final double horizontalPadding;

  const _ActiveDeliverablesSection({
    required this.projects,
    required this.horizontalPadding,
  });

  @override
  Widget build(BuildContext context) {
    final active = projects.where((p) {
      final st = (p['status'] ?? '').toString().toUpperCase();
      return st == 'IN_PROGRESS' || st == 'ACTIVE' || st == 'IN_REVIEW';
    }).take(2).toList();
    if (active.isEmpty) return const SizedBox.shrink();

    return Padding(
      padding: EdgeInsets.fromLTRB(horizontalPadding, 14, horizontalPadding, 4),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'ACTIVE WORK',
            style: TextStyle(
              fontSize: 10.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.9,
              color: AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 8),
          for (final proj in active)
            Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: const Color(0xFFEBE5D9), width: 1),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.textPrimary.withValues(alpha: 0.04),
                    blurRadius: 16,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (proj['title'] ?? 'Active Project').toString(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w900,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 3),
                        Text(
                          'Status: ${(proj['status'] ?? 'IN_PROGRESS').toString()}',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textSecondary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 8),
                  ElevatedButton(
                    onPressed: () {
                      final projId = (proj['id'] ?? '').toString();
                      if (projId.isNotEmpty) {
                        Navigator.push(
                          context,
                          MaterialPageRoute<void>(
                            builder: (_) =>
                                G10ProjectWorkspaceScreen(projectId: projId),
                          ),
                        );
                      } else {
                        Navigator.pushNamed(context, '/campaigns/my-applications');
                      }
                    },
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.textPrimary,
                      foregroundColor: Colors.white,
                      minimumSize: const Size(0, 38),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 0,
                      ),
                      tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      elevation: 0,
                      shape: const StadiumBorder(),
                    ),
                    child: const Text(
                      'Open',
                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800),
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

class _SectionHeader extends StatelessWidget {
  final String title;
  final String actionLabel;
  final double horizontalPadding;
  final VoidCallback onAction;

  const _SectionHeader({
    required this.title,
    required this.actionLabel,
    required this.horizontalPadding,
    required this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(horizontalPadding, 16, horizontalPadding, 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w800,
                letterSpacing: 0.9,
                color: AppColors.textMuted,
              ),
            ),
          ),
          TextButton(
            onPressed: onAction,
            style: TextButton.styleFrom(
              minimumSize: const Size(0, 36),
              padding: const EdgeInsets.symmetric(horizontal: 6),
            ),
            child: Text(
              actionLabel,
              style: const TextStyle(
                fontSize: 11.5,
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RecommendedProfileCard extends ConsumerStatefulWidget {
  final ProfileCardModel profile;
  final VoidCallback onTap;
  final VoidCallback onLongPress;
  final Future<void> Function() onConnect;

  const _RecommendedProfileCard({
    required this.profile,
    required this.onTap,
    required this.onLongPress,
    required this.onConnect,
  });

  @override
  ConsumerState<_RecommendedProfileCard> createState() =>
      _RecommendedProfileCardState();
}

class _RecommendedProfileCardState
    extends ConsumerState<_RecommendedProfileCard> {
  bool _isSubmitting = false;

  Future<void> _handleConnectTap() async {
    if (_isSubmitting) return;
    setState(() => _isSubmitting = true);
    try {
      await widget.onConnect();
    } finally {
      if (mounted) {
        setState(() => _isSubmitting = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final profile = widget.profile;
    final requestedIds = ref.watch(requestedConnectionIdsProvider);
    final requested = requestedIds.contains(profile.id) ||
        requestedIds.contains(profile.effectiveUserId);
    final isBrand = profile.role.toUpperCase() == 'BRAND';
    final isSelf = isCurrentUserId(profile.effectiveUserId);
    final roleLabel = profile.niche.isNotEmpty
        ? profile.niche
        : DiscoveryRoleExtension.fromString(profile.role).displayName;
    final secondaryParts = <String>[
      if (profile.city.isNotEmpty) profile.city,
      if (profile.reviewCount > 0 && profile.rating > 0)
        '★ ${profile.rating.toStringAsFixed(1)}',
    ];

    return Material(
      color: AppColors.surfacePure,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        onTap: widget.onTap,
        onLongPress: widget.onLongPress,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          width: 210,
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: const Color(0xFFEBE5D9), width: 1.0),
            boxShadow: [
              BoxShadow(
                color: AppColors.textPrimary.withValues(alpha: 0.045),
                blurRadius: 14,
                offset: const Offset(0, 5),
              ),
            ],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  CreatorAvatarImage(
                    imageUrl: profile.avatarUrl,
                    name: profile.name,
                    size: 48,
                    borderRadius: 999,
                    backgroundColor:
                        isBrand ? AppColors.textPrimary : const Color(0xFFEAE3D4),
                    foregroundColor:
                        isBrand ? AppColors.primary : AppColors.textPrimary,
                    borderColor:
                        isBrand ? AppColors.textPrimary : const Color(0xFF2B2621),
                    borderWidth: isBrand ? 0 : 1.0,
                    showOnlineDot: profile.isAvailable,
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                profile.name.isNotEmpty
                                    ? profile.name
                                    : 'Collaborator',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textPrimary,
                                  letterSpacing: -0.1,
                                ),
                              ),
                            ),
                            if (profile.isVerified) ...[
                              const SizedBox(width: 4),
                              const Icon(
                                Icons.verified_rounded,
                                size: 14,
                                color: AppColors.success,
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          roleLabel,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        if (secondaryParts.isNotEmpty) ...[
                          const SizedBox(height: 2),
                          Text(
                            secondaryParts.join(' · '),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w500,
                              color: Color(0xFF7D756B),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              if (!isSelf)
                SizedBox(
                  width: double.infinity,
                  height: 44,
                  child: (isBrand && !requested)
                      ? OutlinedButton(
                          onPressed: _isSubmitting ? null : _handleConnectTap,
                          style: OutlinedButton.styleFrom(
                            backgroundColor: AppColors.surfacePure,
                            foregroundColor: AppColors.textPrimary,
                            side: const BorderSide(
                              color: AppColors.textPrimary,
                              width: 1.15,
                            ),
                            elevation: 0,
                            minimumSize: const Size(0, 44),
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            shape: const StadiumBorder(),
                          ),
                          child: Text(
                            _isSubmitting ? 'Sending…' : 'Connect',
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        )
                      : ElevatedButton(
                          onPressed:
                              (requested || _isSubmitting) ? null : _handleConnectTap,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: requested
                                ? const Color(0xFFF3EFE6)
                                : AppColors.primary,
                            foregroundColor: AppColors.textPrimary,
                            disabledBackgroundColor: const Color(0xFFF3EFE6),
                            disabledForegroundColor: AppColors.textSecondary,
                            elevation: 0,
                            minimumSize: const Size(0, 44),
                            padding: const EdgeInsets.symmetric(horizontal: 12),
                            shape: const StadiumBorder(),
                          ),
                          child: Text(
                            requested
                                ? 'Request sent'
                                : (_isSubmitting ? 'Sending…' : 'Connect'),
                            style: const TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                )
              else
                SizedBox(
                  width: double.infinity,
                  height: 44,
                  child: OutlinedButton(
                    onPressed: widget.onTap,
                    style: OutlinedButton.styleFrom(
                      backgroundColor: AppColors.surfacePure,
                      foregroundColor: AppColors.textPrimary,
                      side: const BorderSide(color: Color(0xFFE0D9CC), width: 1),
                      minimumSize: const Size(0, 44),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      shape: const StadiumBorder(),
                    ),
                    child: const Text(
                      'View Profile',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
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
}

class _EmptySectionCard extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final String actionLabel;
  final VoidCallback onAction;

  const _EmptySectionCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.actionLabel,
    required this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border, width: 1.5),
      ),
      child: Column(
        children: [
          Icon(icon, size: 28, color: AppColors.textMuted),
          const SizedBox(height: 8),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13.5,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 11.5,
              color: AppColors.textSecondary,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: onAction,
            style: OutlinedButton.styleFrom(
              foregroundColor: AppColors.textPrimary,
              side: const BorderSide(color: AppColors.textPrimary),
              minimumSize: const Size(0, 40),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(999),
              ),
            ),
            child: Text(
              actionLabel,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }
}

class _D01LoadingSkeleton extends StatelessWidget {
  const _D01LoadingSkeleton();

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const SkeletonBox(width: double.infinity, height: 64, borderRadius: 18),
        const SizedBox(height: 12),
        const Row(
          children: [
            Expanded(child: SkeletonBox(width: double.infinity, height: 74, borderRadius: 16)),
            SizedBox(width: 8),
            Expanded(child: SkeletonBox(width: double.infinity, height: 74, borderRadius: 16)),
            SizedBox(width: 8),
            Expanded(child: SkeletonBox(width: double.infinity, height: 74, borderRadius: 16)),
          ],
        ),
        const SizedBox(height: 14),
        const SkeletonBox(width: double.infinity, height: 150, borderRadius: 20),
        const SizedBox(height: 12),
        const SkeletonBox(width: double.infinity, height: 130, borderRadius: 20),
      ],
    );
  }
}
