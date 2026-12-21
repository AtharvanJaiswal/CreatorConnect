import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/feature_flags.dart';
import '../../../../core/theme/app_colors.dart';
import '../controllers/module_d_controllers.dart';
import 'd01_creator_home_screen.dart';
import 'd02_brand_home_screen.dart';
import 'd03_empty_home_screen.dart';
import 'd04_notification_center_screen.dart';
import 'd05_discover_home_screen.dart';
import 'd06_search_results_screen.dart';
import 'd09_creator_public_profile_screen.dart';
import 'd10_brand_public_profile_screen.dart';
import 'd14_search_presearch_screen.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../../profile/domain/entities/profile_entities.dart';
import '../../../profile/presentation/screens/user_profile_screen.dart';
import '../../../community/presentation/screens/j01_community_home_screen.dart';
import '../../../community/presentation/widgets/floating_plus_nav_bar.dart';
import '../../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../../module_g/presentation/screens/g03_assignment_detail_screen.dart';

/// Inherited shell scope letting child tabs (e.g., J01) coordinate with the
/// shared bottom navigation bar and floating '+' composer entry point.
class ModuleDShellScope extends InheritedWidget {
  final bool hasFloatingPlus;
  final VoidCallback openAlertsTab;
  final VoidCallback openCommunityTab;

  const ModuleDShellScope({
    super.key,
    required this.hasFloatingPlus,
    required this.openAlertsTab,
    required this.openCommunityTab,
    required super.child,
  });

  static ModuleDShellScope? maybeOf(BuildContext context) {
    return context.dependOnInheritedWidgetOfExactType<ModuleDShellScope>();
  }

  @override
  bool updateShouldNotify(covariant ModuleDShellScope oldWidget) {
    return hasFloatingPlus != oldWidget.hasFloatingPlus;
  }
}

class ModuleDShellScreen extends ConsumerStatefulWidget {
  const ModuleDShellScreen({super.key});

  @override
  ConsumerState<ModuleDShellScreen> createState() => _ModuleDShellScreenState();
}

class _ModuleDShellScreenState extends ConsumerState<ModuleDShellScreen> {
  final List<int> _tabHistory = <int>[0];
  int _currentIndex = 0;
  bool _hasVisitedCommunity = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(() {
      if (mounted) {
        ref.read(homeDashboardProvider.notifier).initDashboard();
      }
    });
  }

  void _selectTab(int index) {
    if (index == 2) {
      _hasVisitedCommunity = true;
    }
    if (_currentIndex == index) return;
    setState(() {
      _tabHistory.remove(index);
      _tabHistory.add(index);
      _currentIndex = index;
    });
  }

  void _handleShellBack() {
    if (_tabHistory.length <= 1) return;
    setState(() {
      _tabHistory.removeLast();
      _currentIndex = _tabHistory.last;
    });
  }

  @override
  Widget build(BuildContext context) {
    final dashboardState = ref.watch(homeDashboardProvider);
    final notifState = ref.watch(notificationCenterProvider);

    return ModuleDShellScope(
      hasFloatingPlus: true,
      openAlertsTab: () => _selectTab(3),
      openCommunityTab: () => _selectTab(2),
      child: PopScope(
        canPop: _tabHistory.length <= 1,
        onPopInvokedWithResult: (didPop, _) {
          if (!didPop && _tabHistory.length > 1) {
            _handleShellBack();
          }
        },
        child: Scaffold(
          backgroundColor: AppColors.backgroundPrimary,
          body: AnimatedSwitcher(
            duration: MediaQuery.disableAnimationsOf(context)
                ? Duration.zero
                : const Duration(milliseconds: 220),
            switchInCurve: Curves.easeOutCubic,
            switchOutCurve: Curves.easeInCubic,
            transitionBuilder: (child, animation) {
              return FadeTransition(opacity: animation, child: child);
            },
            child: KeyedSubtree(
              key: ValueKey<int>(_currentIndex),
              child: IndexedStack(
                index: _currentIndex,
                children: [
                  // Tab 0: Home (Routes role-specifically to D01, D02, or D03)
                  _buildHomeTab(dashboardState),

                  // Tab 1: Discover (D05)
                  D05DiscoverHomeScreen(
                    onOpenProfile: (id) => _navigateToProfile(context, id),
                    onOpenSearch: () {
                      Navigator.push(
                        context,
                        MaterialPageRoute(
                          builder: (_) => D14SearchPreSearchScreen(
                            onSelectQuery: (q) {
                              Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => D06SearchResultsScreen(
                                    initialQuery: q,
                                    onOpenProfile: (pid) =>
                                        _navigateToProfile(context, pid),
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
                      );
                    },
                  ),

                  // Tab 2: Community (opened via central '+' button; preserves selected hub & state)
                  _hasVisitedCommunity
                      ? const J01CommunityHomeScreen()
                      : const SizedBox.shrink(),

                  // Tab 3: Notifications / Alerts (D04)
                  const D04NotificationCenterScreen(),

                  // Tab 4: User Profile (Self Authenticated Profile)
                  const UserProfileScreen(),
                ],
              ),
            ),
          ),

          // Shared 5-Slot Navigation Bar: Home | Discover | + (Community) | Alerts | Profile
          bottomNavigationBar: FloatingPlusBottomNavBar(
            currentIndex: _currentIndex,
            unreadAlertsCount: notifState.unreadCount,
            onSelectTab: _selectTab,
            onTapPlus: () => _selectTab(2),
          ),
        ),
      ),
    );
  }

  Future<void> _handleQuickAction(
    String actionId,
    HomeDashboardState dashboardState,
  ) async {
    switch (actionId) {
      case 'edit_categories':
        await Navigator.pushNamed(context, '/profile/category-skills');
        if (mounted) {
          await ref
              .read(homeDashboardProvider.notifier)
              .loadDashboard(dashboardState.role);
        }
        break;
      case 'portfolio':
        await Navigator.pushNamed(context, '/portfolio');
        if (mounted) {
          await ref
              .read(homeDashboardProvider.notifier)
              .loadDashboard(dashboardState.role);
        }
        break;
      case 'profile_hub':
        await Navigator.pushNamed(context, '/profile');
        if (mounted) {
          await ref
              .read(homeDashboardProvider.notifier)
              .loadDashboard(dashboardState.role);
        }
        break;
      case 'role_details':
        final route = switch (dashboardState.role.toUpperCase()) {
          'BRAND' =>
            FeatureFlags.enableBrandDashboard
                ? '/profile/company-details'
                : '/profile/creator-details',
          'PROFESSIONAL' =>
            FeatureFlags.enableProfessionalRegistration
                ? '/profile/professional-details'
                : '/profile/creator-details',
          'PODCASTER' => '/profile/podcast-details',
          _ => '/profile/creator-details',
        };
        await Navigator.pushNamed(context, route);
        if (mounted) {
          await ref
              .read(homeDashboardProvider.notifier)
              .loadDashboard(dashboardState.role);
        }
        break;
      case 'open_chat':
        Navigator.pushNamed(context, '/conversations');
        break;
      case 'my_applications':
        await Navigator.pushNamed(
          context,
          FeatureFlags.enableCorporateApplications
              ? '/campaigns/my-applications'
              : '/conversations',
        );
        ref.invalidate(moduleGMyApplicationsProvider);
        break;
      case 'saved_briefs':
        await Navigator.pushNamed(
          context,
          FeatureFlags.enableCorporateCampaigns
              ? '/campaigns/saved'
              : '/conversations',
        );
        break;
      case 'create_brief':
        await Navigator.pushNamed(
          context,
          FeatureFlags.enableCorporateCampaigns
              ? '/campaigns/create'
              : '/conversations',
        );
        ref.invalidate(brandMyBriefsProvider);
        ref.read(assignmentDiscoveryProvider.notifier).refresh();
        break;
      case 'brand_dashboard':
        await Navigator.pushNamed(
          context,
          FeatureFlags.enableBrandDashboard
              ? '/campaigns/brand-dashboard'
              : '/home',
        );
        ref.invalidate(brandMyBriefsProvider);
        break;
      case 'discover':
        setState(() => _currentIndex = 1);
        break;
      default:
        break;
    }
  }

  Widget _buildHomeTab(HomeDashboardState dashboardState) {
    final fetchStatus = ProfileRepositoryImpl.instance.fetchStatus;
    if ((dashboardState.isLoading ||
            fetchStatus == ProfileFetchStatus.loading) &&
        !dashboardState.hasCachedProfile &&
        !dashboardState.profileFetchFailed) {
      return const Scaffold(
        backgroundColor: AppColors.backgroundPrimary,
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              CircularProgressIndicator(color: AppColors.primary),
              SizedBox(height: 14),
              Text(
                'Loading your profile...',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
      );
    }

    if (dashboardState.role == 'EMPTY' || !dashboardState.isProfileComplete) {
      return D03EmptyHomeScreen(
        displayName: dashboardState.displayName,
        previewProfiles: dashboardState.recommendedProfiles,
        onOpenProfile: (id) => _navigateToProfile(context, id),
        completionPercentage: dashboardState.completionPercentage,
        isCompletionAvailable: dashboardState.isCompletionAvailable,
        fetchFailed: dashboardState.profileFetchFailed,
        bannerDismissed: dashboardState.statusBannerDismissed,
        onDismissBanner: () =>
            ref.read(homeDashboardProvider.notifier).dismissStatusBanner(),
        checklistSections: dashboardState.completionSections,
        roleKey: dashboardState.role,
        selectedCategories: dashboardState.selectedCategories,
        onRetry: () async {
          await ref
              .read(homeDashboardProvider.notifier)
              .retryProfileAndDashboard();
        },
        onContinueProfileSetup: () async {
          final nextKey = dashboardState.nextActionKey;
          String route = '/profile';
          switch (nextKey) {
            case 'basicInfo':
              route = '/profile/basic-info';
              break;
            case 'categorySkills':
            case 'categories':
              route = '/profile/category-skills';
              break;
            case 'roleDetails':
              switch (dashboardState.role.toUpperCase()) {
                case 'PROFESSIONAL':
                  route = '/profile/professional-details';
                  break;
                case 'PODCASTER':
                  route = '/profile/podcast-details';
                  break;
                case 'BRAND':
                  route = '/profile/company-details';
                  break;
                default:
                  route = '/profile/creator-details';
              }
              break;
            case 'creatorDetails':
              route = '/profile/creator-details';
              break;
            case 'professionalDetails':
              route = '/profile/professional-details';
              break;
            case 'podcastDetails':
              route = '/profile/podcast-details';
              break;
            case 'companyDetails':
              route = '/profile/company-details';
              break;
            case 'socialAccounts':
              route = '/profile/social-accounts';
              break;
            case 'verification':
              route = '/profile/verification-centre';
              break;
            default:
              route = '/profile';
          }
          await Navigator.pushNamed(context, route);
          if (mounted) {
            ref
                .read(homeDashboardProvider.notifier)
                .loadDashboard(dashboardState.role);
          }
        },
        onPickCategories: () =>
            _handleQuickAction('edit_categories', dashboardState),
        onExploreDiscovery: () {
          setState(() => _currentIndex = 1);
        },
      );
    }

    if (dashboardState.role == 'BRAND') {
      return D02BrandHomeScreen(
        onNavigateToNotifications: () => setState(() => _currentIndex = 3),
        onNavigateToChat: () => Navigator.pushNamed(context, '/conversations'),
        onOpenProfile: (id) => _navigateToProfile(context, id),
        onManageApplicants: (briefId) {
          Navigator.pushNamed(
            context,
            '/campaigns/manage-applicants',
            arguments: briefId,
          );
        },
        onEditCategories: () =>
            _handleQuickAction('edit_categories', dashboardState),
        onQuickAction: (id) => _handleQuickAction(id, dashboardState),
      );
    }

    return D01CreatorHomeScreen(
      onNavigateToNotifications: () => setState(() => _currentIndex = 3),
      onNavigateToChat: () => Navigator.pushNamed(context, '/conversations'),
      onOpenProfile: (id) => _navigateToProfile(context, id),
      onApplyOpportunity: (oppId) {
        if (FeatureFlags.enableCorporateCampaigns &&
            FeatureFlags.enableCorporateApplications) {
          Navigator.push(
            context,
            MaterialPageRoute<void>(
              builder: (_) => G03AssignmentDetailScreen(assignmentId: oppId),
            ),
          );
        } else {
          Navigator.pushNamed(context, '/conversations');
        }
      },
      onEditCategories: () =>
          _handleQuickAction('edit_categories', dashboardState),
      onQuickAction: (id) => _handleQuickAction(id, dashboardState),
      onOpenDiscoverTab: () => setState(() => _currentIndex = 1),
    );
  }



  void _navigateToProfile(
    BuildContext context,
    String profileId, [
    String? role,
  ]) {
    final isBrand =
        role?.toUpperCase() == 'BRAND' ||
        profileId.startsWith('b-') ||
        profileId == 'brand';
    if (isBrand) {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => D10BrandPublicProfileScreen(brandId: profileId),
        ),
      );
    } else {
      Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => D09CreatorPublicProfileScreen(profileId: profileId),
        ),
      );
    }
  }
}
