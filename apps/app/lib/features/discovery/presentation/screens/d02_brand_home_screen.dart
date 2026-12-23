import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/animations/app_animations.dart';
import '../../../../core/network/connectivity_service.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/safe_image.dart';
import '../../../creator_collaboration/presentation/controllers/creator_collab_controllers.dart';
import '../../../creator_collaboration/presentation/screens/collab_detail_screen.dart';
import '../../../creator_collaboration/presentation/widgets/creator_collab_card.dart';
import '../../../module_g/presentation/screens/g10_project_workspace_screen.dart';
import '../../domain/entities/discovery_entities.dart';
import '../controllers/module_d_controllers.dart';
import '../dialogs/pop_dialogs.dart';
import '../widgets/d16_connect_sent_overlay.dart';
import '../widgets/offline_banner_widget.dart';

class D02BrandHomeScreen extends ConsumerStatefulWidget {
  final VoidCallback onNavigateToNotifications;
  final VoidCallback onNavigateToChat;
  final ValueChanged<String> onOpenProfile;
  final ValueChanged<String> onManageApplicants;
  final ValueChanged<String>? onQuickAction;
  final VoidCallback? onEditCategories;

  const D02BrandHomeScreen({
    super.key,
    required this.onNavigateToNotifications,
    required this.onNavigateToChat,
    required this.onOpenProfile,
    required this.onManageApplicants,
    this.onQuickAction,
    this.onEditCategories,
  });

  @override
  ConsumerState<D02BrandHomeScreen> createState() => _D02BrandHomeScreenState();
}

enum _CampaignFilterTab { all, active, closingSoon }

class _D02BrandHomeScreenState extends ConsumerState<D02BrandHomeScreen> {
  _CampaignFilterTab _pipelineTab = _CampaignFilterTab.all;

  List<BrandBriefProgress> _applyPipelineFilter(List<BrandBriefProgress> list) {
    switch (_pipelineTab) {
      case _CampaignFilterTab.all:
        return list;
      case _CampaignFilterTab.active:
        return list.where((c) {
          final st = c.status.toUpperCase();
          return st == 'ACTIVE' || st == 'PUBLISHED';
        }).toList();
      case _CampaignFilterTab.closingSoon:
        return list.where((c) {
          final dl = c.deadline.toLowerCase();
          return dl.contains('today') ||
              dl.contains('1 day') ||
              dl.contains('2 days') ||
              dl.contains('3 days') ||
              dl.contains('closing');
        }).toList();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(homeDashboardProvider);
    final notifier = ref.read(homeDashboardProvider.notifier);
    final unreadCount = ref.watch(notificationCenterProvider).unreadCount;
    final visibleCampaigns = _applyPipelineFilter(state.filteredCampaigns);
    final visibleFeatured = state.filteredFeaturedCreators;
    final collabState = ref.watch(collabDiscoveryProvider);
    final visibleCollabs = collabState.items.take(2).toList();
    final width = MediaQuery.sizeOf(context).width;
    final hPad = width <= 340 ? 16.0 : 20.0;

    final applicantsTotal =
        state.stats['totalApplicants'] ??
        state.stats['applicationsReceivedCount'] ??
        0;
    final activeBriefsTotal =
        state.stats['activeBriefs'] ??
        state.stats['openBriefsCount'] ??
        state.activeCampaigns.length;
    final hiredTotal = state.stats['hiredCount'] ?? 0;
    final pendingApprovalProjects = state.activeProjects.where((p) {
      final st = (p['status'] ?? '').toString().toUpperCase();
      return st == 'IN_REVIEW' || st == 'PENDING_APPROVAL';
    }).toList();

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: RefreshIndicator(
          color: AppColors.textPrimary,
          backgroundColor: AppColors.primary,
          onRefresh: () async {
            await notifier.loadDashboard('BRAND');
          },
          child: CustomScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            slivers: [
              // Offline Strip
              SliverToBoxAdapter(
                child: Consumer(
                  builder: (context, ref, _) {
                    final netStatus = ref.watch(networkConnectivityProvider);
                    final showOffline =
                        state.isOfflineFallback || !netStatus.isOnline;
                    if (!showOffline) return const SizedBox.shrink();
                    return OfflineBannerWidget(
                      message: state.hasRealDashboardCache
                          ? 'Offline — showing saved brand workspace'
                          : state.errorMessage ?? 'You are offline right now',
                      onRetry: () {
                        ref
                            .read(networkConnectivityProvider.notifier)
                            .retryConnectivity();
                        notifier.loadDashboard('BRAND');
                      },
                    );
                  },
                ),
              ),

              // 1. Brand Workspace Header (HTML D02)
              SliverToBoxAdapter(
                child: Padding(
                  padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 8),
                  child: Row(
                    children: [
                      InkWell(
                        onTap: () => widget.onOpenProfile('self'),
                        borderRadius: BorderRadius.circular(999),
                        child: CreatorAvatarImage(
                          imageUrl: state.avatarUrl,
                          name: state.displayName.isNotEmpty
                              ? state.displayName
                              : 'Brand',
                          size: 42,
                          borderRadius: 999,
                          backgroundColor: AppColors.textPrimary,
                          foregroundColor: AppColors.primary,
                          singleInitial: true,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    state.displayName.isNotEmpty
                                        ? state.displayName
                                        : 'Brand Workspace',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: AppTypography.headingMedium().copyWith(
                                      fontSize: 16,
                                      fontWeight: FontWeight.w900,
                                    ),
                                  ),
                                ),
                                if (state.isVerified) ...[
                                  const SizedBox(width: 4),
                                  const Icon(
                                    Icons.verified_rounded,
                                    size: 16,
                                    color: AppColors.success,
                                  ),
                                ],
                              ],
                            ),
                            const SizedBox(height: 1),
                            Text(
                              state.city.isNotEmpty
                                  ? 'Brand Workspace · ${state.city}'
                                  : 'Brand Workspace',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 6),
                      InkWell(
                        onTap: widget.onNavigateToNotifications,
                        borderRadius: BorderRadius.circular(999),
                        child: Stack(
                          clipBehavior: Clip.none,
                          children: [
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: AppColors.surface,
                                shape: BoxShape.circle,
                                border: Border.all(color: AppColors.border, width: 1.5),
                              ),
                              child: const Icon(
                                Icons.notifications_none_rounded,
                                size: 18,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            if (unreadCount > 0)
                              Positioned(
                                top: 6,
                                right: 6,
                                child: Container(
                                  width: 8,
                                  height: 8,
                                  decoration: BoxDecoration(
                                    color: AppColors.error,
                                    shape: BoxShape.circle,
                                    border: Border.all(
                                      color: AppColors.surface,
                                      width: 1.5,
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 6),
                      ElevatedButton(
                        onPressed: () {
                          if (widget.onQuickAction != null) {
                            widget.onQuickAction!('create_brief');
                          } else {
                            Navigator.pushNamed(context, '/campaigns/create');
                          }
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppColors.primary,
                          foregroundColor: AppColors.textPrimary,
                          elevation: 0,
                          minimumSize: const Size(0, 40),
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        child: const Text(
                          '+ Post Paid Brief',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

              if (state.isLoading && !state.hasRealDashboardCache)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.symmetric(horizontal: hPad, vertical: 8),
                    child: Column(
                      children: [
                        Row(
                          children: [
                            Expanded(child: SkeletonBox(width: double.infinity, height: 76, borderRadius: 16)),
                            SizedBox(width: 8),
                            Expanded(child: SkeletonBox(width: double.infinity, height: 76, borderRadius: 16)),
                            SizedBox(width: 8),
                            Expanded(child: SkeletonBox(width: double.infinity, height: 76, borderRadius: 16)),
                          ],
                        ),
                        SizedBox(height: 14),
                        SkeletonBox(width: double.infinity, height: 170, borderRadius: 20),
                      ],
                    ),
                  ),
                )
              else ...[
                // 2. AI Matchmaking Quick Shortcut Card (AI13)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 4, hPad, 12),
                    child: Container(
                      padding: const EdgeInsets.all(15),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [
                            Color(0xFFFFFDF7),
                            Color(0xFFF4EEFD),
                            Color(0xFFEDE2FC),
                          ],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(
                          color: AppColors.secondary,
                          width: 1.4,
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              const Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      '✦ AI SHORTCUT',
                                      style: TextStyle(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w800,
                                        letterSpacing: 0.7,
                                        color: Color(0xFF4A377D),
                                      ),
                                    ),
                                    SizedBox(height: 2),
                                    Text(
                                      'AI Matchmaking',
                                      style: TextStyle(
                                        fontSize: 17.5,
                                        fontWeight: FontWeight.w900,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                    SizedBox(height: 2),
                                    Text(
                                      'Describe your campaign and find suitable creators.',
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 10),
                              Container(
                                width: 42,
                                height: 42,
                                decoration: BoxDecoration(
                                  color: AppColors.textPrimary,
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                child: const Icon(
                                  Icons.auto_awesome_rounded,
                                  color: AppColors.primary,
                                  size: 20,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 11),
                          SizedBox(
                            width: double.infinity,
                            height: 44,
                            child: ElevatedButton(
                              onPressed: () {
                                if (widget.onQuickAction != null) {
                                  widget.onQuickAction!('matchmaking');
                                } else {
                                  Navigator.pushNamed(
                                    context,
                                    '/brand/matchmaking',
                                  );
                                }
                              },
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 0,
                                shape: const StadiumBorder(),
                              ),
                              child: const Text(
                                'Find Creators →',
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 13.5,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),

                // 3. Metrics Row (Applicants | Active Briefs | Hired So Far)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 4, hPad, 12),
                    child: Row(
                      children: [
                        Expanded(
                          child: _BrandStatBox(
                            value: '$applicantsTotal',
                            label: 'APPLICANTS',
                            sublabel: 'Total applied',
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _BrandStatBox(
                            value: '$activeBriefsTotal',
                            label: 'ACTIVE BRIEFS',
                            sublabel: 'Published',
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _BrandStatBox(
                            value: '$hiredTotal',
                            label: 'HIRED SO FAR',
                            sublabel: state.stats['totalSpendFormatted'] != null
                                ? state.stats['totalSpendFormatted'].toString()
                                : 'Confirmed',
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // 3. Campaign Pipeline Header + Status Filter Chips
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 6, hPad, 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Expanded(
                              child: Text(
                                'ACTIVE CAMPAIGN PIPELINE',
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 0.9,
                                  color: AppColors.textMuted,
                                ),
                              ),
                            ),
                            TextButton(
                              onPressed: () {
                                if (widget.onQuickAction != null) {
                                  widget.onQuickAction!('brand_dashboard');
                                } else {
                                  Navigator.pushNamed(
                                    context,
                                    '/campaigns/brand-dashboard',
                                  );
                                }
                              },
                              style: TextButton.styleFrom(
                                minimumSize: const Size(0, 36),
                              ),
                              child: Text(
                                'All (${state.filteredCampaigns.length})',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 6),
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              _PipelineChip(
                                label: 'All',
                                selected: _pipelineTab == _CampaignFilterTab.all,
                                onTap: () => setState(
                                  () => _pipelineTab = _CampaignFilterTab.all,
                                ),
                              ),
                              const SizedBox(width: 8),
                              _PipelineChip(
                                label: 'Active',
                                selected:
                                    _pipelineTab == _CampaignFilterTab.active,
                                onTap: () => setState(
                                  () => _pipelineTab = _CampaignFilterTab.active,
                                ),
                              ),
                              const SizedBox(width: 8),
                              _PipelineChip(
                                label: 'Closing soon',
                                selected:
                                    _pipelineTab == _CampaignFilterTab.closingSoon,
                                onTap: () => setState(
                                  () => _pipelineTab =
                                      _CampaignFilterTab.closingSoon,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),

                // 4. Campaign Pipeline Cards
                if (visibleCampaigns.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: hPad),
                      child: Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: AppColors.border, width: 1.5),
                        ),
                        child: Column(
                          children: [
                            const Icon(
                              Icons.work_outline_rounded,
                              size: 28,
                              color: AppColors.textMuted,
                            ),
                            const SizedBox(height: 8),
                            const Text(
                              'No campaigns in this filter',
                              style: TextStyle(
                                fontSize: 13.5,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 4),
                            const Text(
                              'Publish a new paid brief to receive applications from verified creators.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 11.5,
                                color: AppColors.textSecondary,
                              ),
                            ),
                            const SizedBox(height: 12),
                            ElevatedButton(
                              onPressed: () {
                                if (widget.onQuickAction != null) {
                                  widget.onQuickAction!('create_brief');
                                } else {
                                  Navigator.pushNamed(
                                    context,
                                    '/campaigns/create',
                                  );
                                }
                              },
                              style: ElevatedButton.styleFrom(
                                backgroundColor: AppColors.primary,
                                foregroundColor: AppColors.textPrimary,
                                elevation: 0,
                                minimumSize: const Size(0, 42),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(999),
                                ),
                              ),
                              child: const Text(
                                '+ Post Paid Brief',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w900,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  )
                else
                  SliverPadding(
                    padding: EdgeInsets.symmetric(horizontal: hPad),
                    sliver: SliverList.builder(
                      itemCount: visibleCampaigns.length,
                      itemBuilder: (context, index) {
                        final brief = visibleCampaigns[index];
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: _BrandCampaignPipelineCard(
                            brief: brief,
                            onManageApplicants: () =>
                                widget.onManageApplicants(brief.id),
                            onShare: () => PopDialogs.showShareBriefSheet(
                              context,
                              briefId: brief.id,
                              title: brief.title,
                            ),
                          ),
                        );
                      },
                    ),
                  ),

                // 5B. Creator Collaborations (read-only browse for brands)
                if (visibleCollabs.isNotEmpty) ...[
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 8),
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text(
                            'CREATOR COLLABORATIONS',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.9,
                              color: AppColors.textMuted,
                            ),
                          ),
                          Text(
                            'Browse only',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  SliverPadding(
                    padding: EdgeInsets.symmetric(horizontal: hPad),
                    sliver: SliverList.builder(
                      itemCount: visibleCollabs.length,
                      itemBuilder: (context, index) {
                        final req = visibleCollabs[index];
                        return CreatorCollabCard(
                          request: req,
                          compact: true,
                          canExpressInterest: false,
                          onTapCard: () => Navigator.push(
                            context,
                            MaterialPageRoute<void>(
                              builder: (_) => CollabDetailScreen(
                                requestId: req.id,
                                initialRequest: req,
                              ),
                            ),
                          ),
                          onTapAuthor: () =>
                              widget.onOpenProfile(req.authorUserId),
                        );
                      },
                    ),
                  ),
                ],

                // 5. Deliverables Awaiting Approval (ONLY when backend projects exist in IN_REVIEW)
                if (pendingApprovalProjects.isNotEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(hPad, 8, hPad, 6),
                      child: Container(
                        padding: const EdgeInsets.all(14),
                        decoration: BoxDecoration(
                          color: AppColors.tintWarm,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: AppColors.border, width: 1.5),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${pendingApprovalProjects.length} Deliverable(s) Awaiting Approval',
                                    style: const TextStyle(
                                      fontSize: 12.5,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    (pendingApprovalProjects.first['title'] ??
                                            'Submitted deliverable')
                                        .toString(),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            OutlinedButton(
                              onPressed: () {
                                final projId =
                                    (pendingApprovalProjects.first['id'] ?? '')
                                        .toString();
                                if (projId.isNotEmpty) {
                                  Navigator.push(
                                    context,
                                    MaterialPageRoute<void>(
                                      builder: (_) => G10ProjectWorkspaceScreen(
                                        projectId: projId,
                                      ),
                                    ),
                                  );
                                } else {
                                  Navigator.pushNamed(
                                    context,
                                    '/campaigns/brand-dashboard',
                                  );
                                }
                              },
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.textPrimary,
                                side: const BorderSide(color: AppColors.textPrimary),
                                minimumSize: const Size(0, 38),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(999),
                                ),
                              ),
                              child: const Text(
                                'Review',
                                style: TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),

                // 6. Verified Talent Ready to Hire
                SliverToBoxAdapter(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(hPad, 14, hPad, 8),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Expanded(
                          child: Text(
                            'VERIFIED TALENT READY TO HIRE',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              letterSpacing: 0.9,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ),
                        TextButton(
                          onPressed: () =>
                              widget.onQuickAction?.call('discover'),
                          style: TextButton.styleFrom(
                            minimumSize: const Size(0, 36),
                          ),
                          child: const Text(
                            'Explore',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w800,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (visibleFeatured.isEmpty)
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 24),
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: AppColors.border, width: 1.5),
                        ),
                        child: Row(
                          children: [
                            const Expanded(
                              child: Text(
                                'Search Discover to invite creators & pros matching your brief.',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: AppColors.textSecondary,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            OutlinedButton(
                              onPressed: () =>
                                  widget.onQuickAction?.call('discover'),
                              style: OutlinedButton.styleFrom(
                                foregroundColor: AppColors.textPrimary,
                                side: const BorderSide(
                                  color: AppColors.textPrimary,
                                  width: 1.5,
                                ),
                                minimumSize: const Size(0, 38),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(999),
                                ),
                              ),
                              child: const Text(
                                'Discover',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  )
                else
                  SliverPadding(
                    padding: EdgeInsets.fromLTRB(hPad, 0, hPad, 28),
                    sliver: SliverList.builder(
                      itemCount: visibleFeatured.length,
                      itemBuilder: (context, index) {
                        final creator = visibleFeatured[index];
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: _VerifiedTalentRowCard(
                            profile: creator,
                            onTap: () => widget.onOpenProfile(creator.id),
                            onConnect: () => _handleConnect(context, creator),
                          ),
                        );
                      },
                    ),
                  ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _handleConnect(
    BuildContext context,
    ProfileCardModel creator,
  ) async {
    final res = await ref
        .read(connectionQuotaProvider.notifier)
        .requestConnectionWithResult(creator.effectiveUserId);
    if (!context.mounted) return;
    if (res.quotaExceeded) {
      PopDialogs.showQuotaPaywall(context);
      return;
    }
    if (!res.success) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res.errorMessage ?? 'Could not send request right now.'),
          backgroundColor: AppColors.error,
          behavior: SnackBarBehavior.floating,
        ),
      );
      return;
    }
    final nextSet = Set<String>.from(ref.read(requestedConnectionIdsProvider))
      ..add(creator.id);
    ref.read(requestedConnectionIdsProvider.notifier).state = nextSet;
    D16ConnectSentOverlay.show(
      context,
      handle: creator.handle.isNotEmpty ? creator.handle : creator.name,
      targetName: creator.name,
    );
  }
}

class _BrandStatBox extends StatelessWidget {
  final String value;
  final String label;
  final String sublabel;

  const _BrandStatBox({
    required this.value,
    required this.label,
    required this.sublabel,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: AppTypography.headingMedium().copyWith(
              fontSize: 17,
              fontWeight: FontWeight.w900,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 9.5,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.4,
              color: AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            sublabel,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              color: AppColors.textSecondary,
            ),
          ),
        ],
      ),
    );
  }
}

class _PipelineChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _PipelineChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(999),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
        decoration: BoxDecoration(
          color: selected ? AppColors.textPrimary : AppColors.surface,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(
            color: selected ? AppColors.textPrimary : AppColors.border,
            width: 1.5,
          ),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11.5,
            fontWeight: FontWeight.w800,
            color: selected ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }
}

class _BrandCampaignPipelineCard extends StatelessWidget {
  final BrandBriefProgress brief;
  final VoidCallback onManageApplicants;
  final VoidCallback onShare;

  const _BrandCampaignPipelineCard({
    required this.brief,
    required this.onManageApplicants,
    required this.onShare,
  });

  @override
  Widget build(BuildContext context) {
    final isActive =
        brief.status == 'ACTIVE' || brief.status == 'PUBLISHED';
    final subParts = <String>[
      if (brief.category.isNotEmpty) brief.category,
      if (brief.deadline.isNotEmpty) brief.deadline,
      if (brief.location != null && brief.location!.isNotEmpty) brief.location!,
    ];

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.border, width: 1.5),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            alignment: WrapAlignment.spaceBetween,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(
                  color: isActive ? AppColors.successBg : AppColors.backgroundSecondary,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  isActive ? 'Active' : brief.status,
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w800,
                    color: isActive ? AppColors.success : AppColors.textSecondary,
                  ),
                ),
              ),
              if (brief.budgetFormatted != null &&
                  brief.budgetFormatted!.isNotEmpty)
                Text(
                  'Budget ${brief.budgetFormatted}',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textSecondary,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            brief.title,
            style: AppTypography.headingMedium().copyWith(
              fontSize: 15,
              fontWeight: FontWeight.w900,
            ),
          ),
          if (subParts.isNotEmpty) ...[
            const SizedBox(height: 2),
            Text(
              subParts.join(' · '),
              style: const TextStyle(
                fontSize: 11,
                color: AppColors.textMuted,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
          const SizedBox(height: 10),
          Container(
            padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
            decoration: BoxDecoration(
              color: AppColors.tintWarm,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: AppColors.divider),
            ),
            child: Row(
              children: [
                Expanded(
                  child: _FunnelMetric(
                    value: '${brief.applicantsCount}',
                    label: 'APPLIED',
                  ),
                ),
                Expanded(
                  child: _FunnelMetric(
                    value: brief.shortlistedCount > 0
                        ? '${brief.shortlistedCount}'
                        : '—',
                    label: 'SHORTLIST',
                  ),
                ),
                Expanded(
                  child: _FunnelMetric(
                    value: brief.hiredCount > 0 ? '${brief.hiredCount}' : '—',
                    label: 'HIRED',
                    valueColor: brief.hiredCount > 0
                        ? AppColors.success
                        : AppColors.textPrimary,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: SizedBox(
                  height: 44,
                  child: OutlinedButton(
                    onPressed: onManageApplicants,
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.textPrimary,
                      side: const BorderSide(
                        color: AppColors.textPrimary,
                        width: 1.4,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    child: const Text(
                      'Manage Applicants →',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              SizedBox(
                height: 44,
                child: ElevatedButton(
                  onPressed: onShare,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.textPrimary,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                  child: const Text(
                    'Share',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _FunnelMetric extends StatelessWidget {
  final String value;
  final String label;
  final Color valueColor;

  const _FunnelMetric({
    required this.value,
    required this.label,
    this.valueColor = AppColors.textPrimary,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(
          value,
          style: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w900,
            color: valueColor,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          style: const TextStyle(
            fontSize: 9,
            fontWeight: FontWeight.w800,
            color: AppColors.textMuted,
          ),
        ),
      ],
    );
  }
}

class _VerifiedTalentRowCard extends ConsumerWidget {
  final ProfileCardModel profile;
  final VoidCallback onTap;
  final VoidCallback onConnect;

  const _VerifiedTalentRowCard({
    required this.profile,
    required this.onTap,
    required this.onConnect,
  });

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final requested = ref
        .watch(requestedConnectionIdsProvider)
        .contains(profile.id);
    final isSelf = isCurrentUserId(profile.effectiveUserId);
    final meta = <String>[
      if (profile.niche.isNotEmpty) profile.niche,
      if (profile.followersFormatted.isNotEmpty) profile.followersFormatted,
      if (profile.startingRate > 0) '₹${profile.startingRate}',
      if (profile.city.isNotEmpty) profile.city,
    ].join(' · ');

    return Material(
      color: AppColors.surfacePure,
      borderRadius: BorderRadius.circular(22),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(22),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: const Color(0xFFEBE5D9), width: 1.0),
            boxShadow: [
              BoxShadow(
                color: AppColors.textPrimary.withValues(alpha: 0.045),
                blurRadius: 16,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          child: Row(
            children: [
              CreatorAvatarImage(
                imageUrl: profile.avatarUrl,
                name: profile.name,
                size: 44,
                borderRadius: 999,
                backgroundColor: const Color(0xFFEAE3D4),
                foregroundColor: AppColors.textPrimary,
                borderColor: const Color(0xFF2B2621),
                borderWidth: 1.0,
                showOnlineDot: profile.isAvailable,
              ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Flexible(
                        child: Text(
                          profile.name.isNotEmpty ? profile.name : 'Creator',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w900,
                            color: AppColors.textPrimary,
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
                  if (meta.isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Text(
                      meta,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ],
              ),
            ),
            if (!isSelf) ...[
              const SizedBox(width: 8),
              ElevatedButton(
                onPressed: requested ? null : onConnect,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primary,
                  foregroundColor: AppColors.textPrimary,
                  disabledBackgroundColor: const Color(0xFFF3EFE6),
                  disabledForegroundColor: AppColors.textSecondary,
                  elevation: 0,
                  minimumSize: const Size(0, 38),
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  shape: const StadiumBorder(),
                ),
                child: Text(
                  requested ? 'Sent ✓' : 'Connect',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ],
          ),
        ),
      ),
    );
  }
}
