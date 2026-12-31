import 'dart:async';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'features/auth/application/auth_bootstrap_service.dart';
import 'features/auth/presentation/screens/auth_bootstrap_screen.dart';
import 'features/notifications/application/push_notification_service.dart';
import 'core/config/env_config.dart';
import 'core/config/feature_flags.dart';
import 'core/network/api_client.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/domain/entities/user_role.dart';
import 'features/auth/presentation/screens/splash_screen.dart';
import 'features/auth/presentation/screens/onboarding_screen.dart';
import 'features/auth/presentation/screens/account_type_screen.dart';
import 'features/auth/presentation/screens/mobile_register_screen.dart';
import 'features/auth/presentation/screens/email_register_screen.dart';
import 'features/auth/presentation/screens/login_screen.dart';
import 'features/auth/presentation/screens/forgot_password_screen.dart';
import 'features/auth/presentation/screens/reset_password_screen.dart';
import 'features/auth/presentation/dialogs/session_expired_dialog.dart';
import 'features/auth/data/repositories/auth_repository_impl.dart';

// Profile Setup & Verification (Module C)
import 'features/profile/domain/entities/profile_entities.dart';
import 'features/profile/domain/repositories/profile_repository.dart';
import 'features/profile/presentation/screens/c01_profile_completion_screen.dart';
import 'features/profile/presentation/screens/c02_basic_information_screen.dart';
import 'features/profile/presentation/screens/c03_category_and_skills_screen.dart';
import 'features/profile/presentation/screens/c04_creator_details_screen.dart';
import 'features/profile/presentation/screens/c05_professional_details_screen.dart';
import 'features/profile/presentation/screens/c06_podcast_details_screen.dart';
import 'features/profile/presentation/screens/c07_company_details_screen.dart';
import 'features/profile/presentation/screens/c08_social_accounts_screen.dart';
import 'features/profile/presentation/screens/c09_connecting_social_screen.dart';
import 'features/profile/presentation/screens/c10_social_account_detail_screen.dart';
import 'features/profile/presentation/screens/c11_connection_error_screen.dart';
import 'features/profile/presentation/screens/c12_verification_centre_screen.dart';
import 'features/profile/presentation/screens/c13_verification_request_screen.dart';
import 'features/profile/presentation/screens/c14_verification_result_screen.dart';
import 'features/profile/presentation/screens/c15_add_another_role_screen.dart';
import 'features/profile/presentation/screens/user_profile_screen.dart';

// Module E: Briefs, Campaigns & Applications
import 'features/campaigns/presentation/screens/e08_submit_application_screen.dart';
import 'features/campaigns/presentation/screens/e11_application_detail_screen.dart';
import 'features/campaigns/presentation/screens/e14_accept_applicant_screen.dart';
import 'features/discovery/presentation/controllers/module_d_controllers.dart';
import 'features/discovery/presentation/screens/module_d_shell_screen.dart';
import 'features/discovery/presentation/screens/d04_notification_center_screen.dart';
import 'features/discovery/presentation/screens/d06_search_results_screen.dart';
import 'features/discovery/presentation/screens/d09_creator_public_profile_screen.dart';
import 'features/discovery/presentation/screens/d10_brand_public_profile_screen.dart';
import 'features/discovery/presentation/screens/d12_recommendations_screen.dart';
import 'features/discovery/presentation/screens/request_details_screen.dart';
import 'features/discovery/domain/entities/discovery_entities.dart';
import 'features/chat/presentation/screens/e01_conversations_list_screen.dart';
import 'features/chat/presentation/screens/e04_chat_thread_screen.dart';
import 'features/campaigns/domain/entities/campaign_entities.dart';

// Module F: Creator Portfolio & Showcase
import 'features/portfolio/presentation/screens/f01_portfolio_grid_screen.dart';
import 'features/portfolio/presentation/screens/f03_add_cloud_link_screen.dart';
import 'features/portfolio/presentation/screens/f04_direct_media_upload_screen.dart';
import 'features/portfolio/presentation/screens/f06_portfolio_item_detail_screen.dart';
import 'features/portfolio/presentation/screens/f07_edit_project_screen.dart';
import 'features/portfolio/presentation/screens/f08_public_portfolio_showcase_screen.dart';
import 'features/portfolio/presentation/screens/f09_portfolio_banner_screen.dart';

// Module H: Applications & Direct Invites (Screens H01-H07 & Dialogs DLG-48-DLG-55)
import 'features/applications_invites/data/repositories/applications_invites_repository.dart';
import 'features/applications_invites/presentation/screens/h03_application_detail_screen.dart';
import 'features/applications_invites/presentation/screens/h04_send_invite_screen.dart';
import 'features/applications_invites/presentation/screens/h05_invites_inbox_screen.dart';
import 'features/applications_invites/presentation/screens/h06_invite_detail_screen.dart';
import 'features/applications_invites/presentation/screens/h07_sent_invites_screen.dart';

// Module G: Complete Brand Assignments, Applications, Projects & Disputes
import 'features/module_g/presentation/screens/g02_assignment_search_screen.dart';
import 'features/module_g/presentation/screens/g03_assignment_detail_screen.dart';
import 'features/module_g/presentation/screens/g04_my_briefs_screen.dart';
import 'features/module_g/presentation/screens/g04b_my_applications_screen.dart';
import 'features/module_g/presentation/screens/g05_create_brief_screen.dart';
import 'features/module_g/presentation/screens/g08_applicants_screen.dart';
import 'features/module_g/presentation/screens/g10_project_workspace_screen.dart';
import 'features/creator_collaboration/presentation/screens/collab_detail_screen.dart';
import 'features/creator_collaboration/presentation/screens/create_collab_request_screen.dart';
import 'features/creator_collaboration/presentation/screens/my_collab_interests_screen.dart';
import 'features/creator_collaboration/presentation/screens/my_collab_posts_screen.dart';
import 'features/reviews/domain/entities/review_entities.dart';
import 'features/reviews/presentation/screens/k01_write_review_screen.dart';
import 'features/reviews/presentation/screens/k02_my_reviews_screen.dart';
import 'features/reviews/presentation/screens/k03_review_detail_screen.dart';

// Module N: Settings & Account Management
import 'features/settings/presentation/screens/settings_home_screen.dart';
import 'features/settings/presentation/screens/account_details_screen.dart';
import 'features/settings/presentation/screens/notification_preferences_screen.dart';
import 'features/settings/presentation/screens/privacy_visibility_screen.dart';
import 'features/settings/presentation/screens/blocked_users_screen.dart';
import 'features/settings/presentation/screens/manage_roles_screen.dart';
import 'features/settings/presentation/screens/security_devices_screen.dart';
import 'features/settings/presentation/screens/help_center_screen.dart';
import 'features/settings/presentation/screens/contact_support_screen.dart';
import 'features/settings/presentation/screens/my_support_tickets_screen.dart';
import 'features/settings/presentation/screens/legal_policies_screen.dart';
import 'features/settings/presentation/screens/about_creatorconnect_screen.dart';
import 'features/settings/presentation/screens/deactivate_account_screen.dart';
import 'features/settings/presentation/screens/delete_account_screen.dart';

// Module J: City Community, Collabs & Radar
import 'features/community/domain/entities/community_entities.dart';
import 'features/community/presentation/screens/j01_community_home_screen.dart';
import 'features/community/presentation/screens/j02_opportunities_screen.dart';
import 'features/community/presentation/screens/j03_events_screen.dart';
import 'features/community/presentation/screens/j04_member_directory_screen.dart';
import 'features/community/presentation/screens/j05_post_detail_screen.dart';
import 'features/community/presentation/screens/j06_create_post_screen.dart';
import 'features/community/presentation/screens/j07_event_detail_screen.dart';
import 'features/community/presentation/screens/j08_hubs_screen.dart';
import 'features/community/presentation/screens/j09_rules_screen.dart';
import 'features/community/presentation/screens/j10_moderator_queue_screen.dart';
import 'features/discovery/presentation/screens/d05_discover_home_screen.dart';
import 'features/discovery/presentation/screens/j13_connection_requests_screen.dart';
import 'features/brand_matchmaking/presentation/screens/ai01_matchmaking_screen.dart';
import 'features/brand_matchmaking/presentation/screens/ai09_shortlist_screen.dart';
import 'features/escrow/presentation/screens/escrow_quote_screen.dart';
import 'features/membership/models/membership_models.dart';
import 'features/membership/providers/membership_providers.dart';
import 'features/membership/screens/brand/boost_brief_screen.dart';
import 'features/membership/screens/brand/brand_billing_profile_screen.dart';
import 'features/membership/screens/brand/brand_plans_screen.dart';
import 'features/membership/screens/brand/brand_subscription_screen.dart';
import 'features/membership/screens/creator/boost_profile_screen.dart';
import 'features/membership/screens/creator/creator_plans_screen.dart';
import 'features/membership/screens/creator/creator_subscription_screen.dart';
import 'features/membership/screens/creator/creator_wallet_screen.dart';
import 'features/membership/screens/creator/payout_accounts_screen.dart';
import 'features/membership/screens/creator/withdraw_funds_screen.dart';
import 'features/membership/screens/shared/checkout_screen.dart';
import 'features/membership/screens/shared/payment_history_screen.dart';
import 'features/membership/widgets/module_l_dialogs.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Keep Android/iOS system status bar visible with dark icons over warm cream.
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.dark,
      statusBarBrightness: Brightness.light,
      systemNavigationBarColor: Colors.transparent,
      systemNavigationBarIconBrightness: Brightness.dark,
    ),
  );

  final configError = EnvironmentConfig.validateRequired();
  if (configError != null) {
    debugPrint('Environment configuration error: $configError');
    runApp(_ConfigurationErrorApp(message: configError));
    return;
  }

  // Fast auto-probe for live backend host ONLY when explicitly running with ENV=local
  await ApiClient.probeBestLocalHost();

  final config = EnvironmentConfig.current;
  try {
    await Supabase.initialize(
      url: config.supabaseUrl,
      publishableKey: config.supabaseAnonKey,
    );
  } catch (e) {
    debugPrint('Supabase initialization notice: $e');
  }

  await PushNotificationService.tryInitializeFirebase();
  try {
    FirebaseMessaging.onBackgroundMessage(firebaseMessagingBackgroundHandler);
  } catch (e) {
    debugPrint('FCM background handler registration notice: $e');
  }

  runApp(
    ProviderScope(
      overrides: [
        applicationsInvitesRepositoryProvider.overrideWithValue(
          RemoteApplicationsInvitesRepository(),
        ),
      ],
      child: const CreatorConnectApp(),
    ),
  );
}

class _ConfigurationErrorApp extends StatelessWidget {
  final String message;

  const _ConfigurationErrorApp({required this.message});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: Scaffold(
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.settings_suggest_outlined, size: 48),
                  const SizedBox(height: 14),
                  const Text(
                    'App Configuration Required',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    message,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 13.5, height: 1.45),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class CreatorConnectApp extends StatefulWidget {
  const CreatorConnectApp({super.key});

  static final GlobalKey<NavigatorState> navigatorKey =
      GlobalKey<NavigatorState>();

  static bool isInternalDeepLinkCallback(String? raw) {
    if (raw == null || raw.isEmpty) return false;
    final lower = raw.toLowerCase();
    return lower.contains('youtube-callback') ||
        lower.contains('auth-callback') ||
        lower.contains('reset-callback');
  }

  @override
  State<CreatorConnectApp> createState() => _CreatorConnectAppState();
}

class _CreatorConnectAppState extends State<CreatorConnectApp>
    with WidgetsBindingObserver {
  AppEnvironment _currentEnv = EnvironmentConfig.currentEnv;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _setupAuthListeners();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Future<bool> didPushRouteInformation(
    RouteInformation routeInformation,
  ) async {
    final uri = routeInformation.uri;
    if (CreatorConnectApp.isInternalDeepLinkCallback(uri.toString()) ||
        CreatorConnectApp.isInternalDeepLinkCallback(uri.host) ||
        CreatorConnectApp.isInternalDeepLinkCallback(uri.path)) {
      return true;
    }
    return super.didPushRouteInformation(routeInformation);
  }

  @override
  Future<bool> didPushRoute(String route) async {
    if (CreatorConnectApp.isInternalDeepLinkCallback(route)) {
      return true;
    }
    return super.didPushRoute(route);
  }

  bool _isSessionExpiredDialogOpen = false;
  bool _isFeatureLockedSheetOpen = false;

  void _setupAuthListeners() {
    unawaited(
      PushNotificationService.instance.initialize(
        navigatorKey: CreatorConnectApp.navigatorKey,
        onForegroundNotification: (payload) {
          final ctx = CreatorConnectApp.navigatorKey.currentContext;
          if (ctx == null || !ctx.mounted) return;
          try {
            ProviderScope.containerOf(ctx, listen: false)
                .read(notificationCenterProvider.notifier)
                .ingestRealtimeNotification(payload.toJson());
          } catch (_) {}
        },
      ),
    );

    // 0. Global Module L paywall listener on HTTP 403 ENTITLEMENT_REQUIRED / FEATURE_LOCKED / QUOTA_EXCEEDED
    ApiClient.onFeatureLocked = (payload) {
      if (_isFeatureLockedSheetOpen) return;
      final ctx = CreatorConnectApp.navigatorKey.currentContext;
      if (ctx == null || !ctx.mounted) return;
      _isFeatureLockedSheetOpen = true;
      FeatureLockedSheet.show(
        ctx,
        payload: payload,
        onUpgradeTap: () {
          CreatorConnectApp.navigatorKey.currentState?.pushNamed(
            '/membership/plans',
          );
        },
      ).whenComplete(() {
        _isFeatureLockedSheetOpen = false;
      });
    };

    // 1. Session expiry listener from ApiClient / ProfileRemoteDataSource (deduplicated)
    ApiClient.onSessionExpired = () {
      if (_isSessionExpiredDialogOpen ||
          AuthSessionCoordinator.isSignOutRedirectInFlight) {
        return;
      }
      final ctx = CreatorConnectApp.navigatorKey.currentContext;
      if (ctx != null) {
        _isSessionExpiredDialogOpen = true;
        SessionExpiredDialog.show(
          ctx,
          onLogin: () {
            _isSessionExpiredDialogOpen = false;
            AuthSessionCoordinator.signOutAndRedirect(ctx);
          },
        ).whenComplete(() {
          _isSessionExpiredDialogOpen = false;
        });
      }
    };

    // 2. Global auth listener for password recovery and explicit sign-out
    try {
      Supabase.instance.client.auth.onAuthStateChange.listen((data) {
        final ctx = CreatorConnectApp.navigatorKey.currentContext;
        if (data.event == AuthChangeEvent.passwordRecovery) {
          CreatorConnectApp.navigatorKey.currentState?.pushNamed(
            '/reset-password',
          );
        } else if (data.event == AuthChangeEvent.signedIn &&
            data.session != null) {
          final session = data.session!;
          Future<void>.delayed(const Duration(milliseconds: 50), () {
            final activeCtx = CreatorConnectApp.navigatorKey.currentContext;
            if (activeCtx == null || !activeCtx.mounted) return;
            if (AuthSessionCoordinator.isExplicitAuthInProgress ||
                AuthSessionCoordinator.isNavigationInFlight ||
                AuthSessionCoordinator.isSignOutRedirectInFlight) {
              return;
            }
            final container = ProviderScope.containerOf(
              activeCtx,
              listen: false,
            );
            final currentOutcome = container
                .read(authBootstrapProvider)
                .outcome;
            if (currentOutcome == AuthBootstrapOutcome.bootstrapping ||
                currentOutcome == AuthBootstrapOutcome.readyDashboard ||
                currentOutcome == AuthBootstrapOutcome.needsProfileSetup) {
              return;
            }
            final metaRole = session.user.userMetadata?['role'] as String?;
            final preferredRole =
                (metaRole != null && metaRole.trim().isNotEmpty)
                ? UserRole.fromString(metaRole)
                : null;
            AuthSessionCoordinator.navigateAfterAuth(
              activeCtx,
              preferredRole: preferredRole,
              customToken: session.accessToken,
            );
          });
        } else if (data.event == AuthChangeEvent.signedOut &&
            ctx != null &&
            ctx.mounted &&
            !AuthSessionCoordinator.isSignOutRedirectInFlight) {
          AuthSessionCoordinator.invalidateSessionProviders(
            ProviderScope.containerOf(ctx, listen: false),
          );
          CreatorConnectApp.navigatorKey.currentState?.pushNamedAndRemoveUntil(
            '/login',
            (route) => false,
            arguments: 'You have been signed out. Please log in again.',
          );
        }
      });
    } catch (_) {
      // Supabase may not be initialized in headless unit tests
    }
  }

  Widget _guarded(Widget child) => ProtectedRouteGuard(child: child);

  void _onEnvironmentChanged(AppEnvironment newEnv) {
    setState(() {
      _currentEnv = newEnv;
      EnvironmentConfig.setEnvironment(newEnv);
    });
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      navigatorKey: CreatorConnectApp.navigatorKey,
      title: 'CreatorPeep',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      builder: (context, child) {
        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: const SystemUiOverlayStyle(
            statusBarColor: Colors.transparent,
            statusBarIconBrightness: Brightness.dark,
            statusBarBrightness: Brightness.light,
            systemNavigationBarIconBrightness: Brightness.dark,
          ),
          child: child ?? const SizedBox.shrink(),
        );
      },
      home: const SplashScreen(),
      routes: {
        '/splash': (context) => const SplashScreen(),
        '/onboarding': (context) => const OnboardingScreen(),
        '/account-type': (context) => const AccountTypeScreen(),
        '/register-mobile': (context) {
          final args = ModalRoute.of(context)?.settings.arguments;
          final role = args is UserRole ? args : UserRole.creator;
          return MobileRegisterScreen(selectedRole: role);
        },
        '/register-email': (context) {
          final args = ModalRoute.of(context)?.settings.arguments;
          final role = args is UserRole ? args : UserRole.creator;
          return EmailRegisterScreen(selectedRole: role);
        },
        '/login': (context) {
          final args = ModalRoute.of(context)?.settings.arguments;
          return LoginScreen(
            initialStatusMessage: args is String ? args : null,
          );
        },
        '/bootstrap-error': (context) {
          final args = ModalRoute.of(context)?.settings.arguments;
          return AuthBootstrapRetryScreen(
            initialErrorMessage: args is String ? args : null,
          );
        },
        '/forgot-password': (context) => const ForgotPasswordScreen(),
        '/reset-password': (context) => const ResetPasswordScreen(),
        '/dev-home': (context) => AppTemplateHomeScreen(
          currentEnv: _currentEnv,
          onEnvironmentChanged: _onEnvironmentChanged,
        ),
        // Module C: Profile Setup, Social Accounts & Verification (all guarded)
        '/profile/basic-info': (context) =>
            _guarded(const C02BasicInformationScreen()),
        '/profile/category-skills': (context) =>
            _guarded(const C03CategoryAndSkillsScreen()),
        '/profile/creator-details': (context) =>
            _guarded(const C04CreatorDetailsScreen()),
        '/profile/professional-details': (context) =>
            _guarded(const C05ProfessionalDetailsScreen()),
        '/profile/podcast-details': (context) =>
            _guarded(const C06PodcastDetailsScreen()),
        '/profile/company-details': (context) =>
            _guarded(const C07CompanyDetailsScreen()),
        '/profile/social-accounts': (context) =>
            _guarded(const C08SocialAccountsScreen()),
        '/profile': (context) => _guarded(const UserProfileScreen()),

        // Module F: Creator Portfolio & Showcase
        '/portfolio': (context) => _guarded(const F01PortfolioGridScreen()),
        '/portfolio/add-link': (context) =>
            _guarded(const F03AddCloudLinkScreen()),
        '/portfolio/upload': (context) =>
            _guarded(const F04DirectMediaUploadScreen()),
        '/portfolio/banner': (context) =>
            _guarded(const F09PortfolioBannerScreen()),

        // Module E / G / H: Briefs & Campaigns (Gated to Phase 3 unless enabled)
        '/campaigns/brand-dashboard': (context) => _guarded(
          FeatureFlags.enableBrandDashboard
              ? const G04MyBriefsScreen()
              : const ModuleDShellScreen(),
        ),
        '/campaigns/create': (context) => _guarded(
          FeatureFlags.enableCorporateCampaigns
              ? const G05CreateBriefScreen()
              : const E01ConversationsListScreen(),
        ),
        '/campaigns/my-applications': (context) => _guarded(
          FeatureFlags.enableCorporateApplications
              ? const G04BMyApplicationsScreen()
              : const E01ConversationsListScreen(),
        ),
        '/campaigns/saved': (context) => _guarded(
          FeatureFlags.enableCorporateCampaigns
              ? const G02AssignmentSearchScreen()
              : const E01ConversationsListScreen(),
        ),
        '/home': (context) => _guarded(const ModuleDShellScreen()),
        '/discover': (context) => _guarded(const ModuleDShellScreen()),
        '/brand/matchmaking': (context) =>
            _guarded(const MatchmakingRootScreen()),
        '/brand/shortlist': (context) =>
            _guarded(const Ai09ShortlistScreen()),
        '/notifications': (context) =>
            _guarded(const D04NotificationCenterScreen()),
        '/conversations': (context) =>
            _guarded(const E01ConversationsListScreen()),
        '/recommendations': (context) => _guarded(
          D12RecommendationsScreen(
            onOpenProfile: (id) =>
                Navigator.pushNamed(context, '/profile/detail', arguments: id),
          ),
        ),

        // Module H: Applications & Direct Invites
        '/applications/my': (context) =>
            _guarded(const G04BMyApplicationsScreen()),
        '/invites/inbox': (context) => _guarded(const H05InvitesInboxScreen()),
        '/invites/sent': (context) => _guarded(const H07SentInvitesScreen()),

        // Module N: Settings & Account Management
        '/settings': (context) => _guarded(const SettingsHomeScreen()),
        '/settings/account-details': (context) =>
            _guarded(const AccountDetailsScreen()),
        '/settings/notifications': (context) =>
            _guarded(const NotificationPreferencesScreen()),
        '/settings/privacy': (context) =>
            _guarded(const PrivacyVisibilityScreen()),
        '/settings/blocked-users': (context) =>
            _guarded(const BlockedUsersScreen()),
        '/settings/roles': (context) => _guarded(const ManageRolesScreen()),
        '/settings/security': (context) =>
            _guarded(const SecurityDevicesScreen()),
        '/settings/help': (context) => _guarded(const HelpCenterScreen()),
        '/settings/support': (context) =>
            _guarded(const ContactSupportScreen()),
        '/settings/support/tickets': (context) =>
            _guarded(const MySupportTicketsScreen()),
        '/settings/legal': (context) => _guarded(const LegalPoliciesScreen()),
        '/settings/about': (context) =>
            _guarded(const AboutCreatorConnectScreen()),
        '/settings/deactivate': (context) =>
            _guarded(const DeactivateAccountScreen()),
        '/settings/delete-account': (context) =>
            _guarded(const DeleteAccountScreen()),

        // Module J: City Community, Collabs & Radar
        '/community': (context) => _guarded(const J01CommunityHomeScreen()),
        '/community/hubs': (context) => _guarded(const J08HubsScreen()),
        '/community/moderator': (context) =>
            _guarded(const J10ModeratorQueueScreen()),
        '/radar': (context) => _guarded(
          const D05DiscoverHomeScreen(initialMode: DiscoverMode.radar),
        ),
        '/requests': (context) => _guarded(const J13ConnectionRequestsScreen()),

        // Module L: Membership, Subscriptions, Checkout, Payouts & Escrow Quote
        '/membership/plans': (context) => _guarded(
          Consumer(
            builder: (context, ref, _) =>
                ref.watch(membershipRoleProvider) == MembershipRole.brand
                ? const BrandPlansScreen()
                : const CreatorPlansScreen(),
          ),
        ),
        '/membership/subscription': (context) => _guarded(
          Consumer(
            builder: (context, ref, _) =>
                ref.watch(membershipRoleProvider) == MembershipRole.brand
                ? const BrandSubscriptionScreen()
                : const CreatorSubscriptionScreen(),
          ),
        ),
        '/membership/checkout': (context) => _guarded(const CheckoutScreen()),
        '/membership/history': (context) =>
            _guarded(const PaymentHistoryScreen()),
        '/membership/boost': (context) => _guarded(
          Consumer(
            builder: (context, ref, _) =>
                ref.watch(membershipRoleProvider) == MembershipRole.brand
                ? const BoostBriefScreen()
                : const BoostProfileScreen(),
          ),
        ),
        '/membership/wallet': (context) =>
            _guarded(const CreatorWalletScreen()),
        '/membership/payout-accounts': (context) =>
            _guarded(const PayoutAccountsScreen()),
        '/membership/withdraw': (context) =>
            _guarded(const WithdrawFundsScreen()),
        '/membership/billing-profile': (context) =>
            _guarded(const BrandBillingProfileScreen()),
        '/escrow/quote': (context) => _guarded(const EscrowQuoteScreen()),
      },
      onGenerateRoute: (settings) {
        UserRole? extractRole(Object? rawArgs) {
          if (rawArgs is UserRole) return rawArgs;
          if (rawArgs is Map) {
            final roleVal = rawArgs['role'];
            if (roleVal is UserRole) return roleVal;
            if (roleVal is String && roleVal.isNotEmpty) {
              return UserRole.fromString(roleVal);
            }
          }
          return null;
        }

        if (settings.name == '/profile/completion') {
          final role = extractRole(settings.arguments);
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(
              C01ProfileCompletionScreen(initialRole: role ?? UserRole.creator),
            ),
          );
        }
        if (settings.name == '/profile/verification-centre') {
          final role = extractRole(settings.arguments);
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(
              C12VerificationCentreScreen(userRole: role ?? UserRole.creator),
            ),
          );
        }
        if (settings.name == '/profile/add-role') {
          final role = extractRole(settings.arguments);
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(
              C15AddAnotherRoleScreen(currentRole: role ?? UserRole.creator),
            ),
          );
        }
        if (settings.name == '/profile/detail') {
          final args = settings.arguments;
          String id = 'self';
          String? role;
          if (args is String) {
            id = args;
          } else if (args is Map) {
            id = args['id'] as String? ?? 'self';
            role = args['role'] as String?;
          }
          final isBrand =
              role?.toUpperCase() == 'BRAND' ||
              id.startsWith('b-') ||
              id == 'brand';
          if (isBrand) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                D10BrandPublicProfileScreen(brandId: id),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              D09CreatorPublicProfileScreen(profileId: id),
            ),
          );
        }
        if (settings.name == '/portfolio/detail') {
          final itemId = settings.arguments as String? ?? '';
          return MaterialPageRoute(
            builder: (_) => _guarded(F06PortfolioItemDetailScreen(itemId: itemId)),
          );
        }
        if (settings.name == '/portfolio/edit') {
          final itemId = settings.arguments as String? ?? '';
          return MaterialPageRoute(
            builder: (_) => _guarded(F07EditProjectScreen(itemId: itemId)),
          );
        }
        if (settings.name == '/portfolio/public') {
          final args = settings.arguments;
          if (args is Map) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                F08PublicPortfolioShowcaseScreen(
                  creatorIdOrUserId: args['creatorId']?.toString() ?? '',
                  creatorName: args['creatorName']?.toString() ?? 'Creator',
                  creatorAvatarUrl: args['avatarUrl']?.toString(),
                  creatorRole: args['role']?.toString(),
                  isVerified: args['isVerified'] == true,
                ),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              F08PublicPortfolioShowcaseScreen(
                creatorIdOrUserId: args?.toString() ?? '',
                creatorName: 'Creator',
              ),
            ),
          );
        }
        if (settings.name == '/requests/detail' ||
            settings.name == '/invitations/detail') {
          final args = settings.arguments;
          String reqId = '';
          CollaborationRequestModel? initialData;
          if (args is String) {
            reqId = args;
          } else if (args is CollaborationRequestModel) {
            reqId = args.id;
            initialData = args;
          } else if (args is Map) {
            reqId =
                (args['id'] as String?) ?? (args['requestId'] as String?) ?? '';
            if (args['model'] is CollaborationRequestModel) {
              initialData = args['model'] as CollaborationRequestModel;
            }
          }
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(
              RequestDetailsScreen(
                requestId: reqId,
                initialData: initialData,
              ),
            ),
          );
        }
        // Module J: Community onGenerateRoute handlers
        if (settings.name == '/community/opportunities') {
          final city = (settings.arguments is String)
              ? settings.arguments as String
              : 'Noida';
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => J02OpportunitiesScreen(city: city),
          );
        }
        if (settings.name == '/community/events') {
          final city = (settings.arguments is String)
              ? settings.arguments as String
              : 'Noida';
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => J03EventsScreen(city: city),
          );
        }
        if (settings.name == '/community/directory') {
          final city = (settings.arguments is String)
              ? settings.arguments as String
              : 'Noida';
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => J04MemberDirectoryScreen(city: city),
          );
        }
        if (settings.name == '/community/create-post') {
          final args = settings.arguments;
          String city = 'Noida';
          CommunityPostType? type;
          if (args is String) {
            city = args;
          } else if (args is Map) {
            city = (args['city'] as String?) ?? 'Noida';
            type = args['type'] as CommunityPostType?;
          }
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => J06CreatePostScreen(city: city, initialType: type),
          );
        }
        if (settings.name == '/community/post') {
          final args = settings.arguments;
          String postId = '';
          CommunityPostItem? initialPost;
          if (args is String) {
            postId = args;
          } else if (args is CommunityPostItem) {
            postId = args.id;
            initialPost = args;
          } else if (args is Map) {
            postId = (args['id'] as String?) ?? '';
            initialPost = args['post'] as CommunityPostItem?;
          }
          return MaterialPageRoute(
            settings: settings,
            builder: (_) =>
                J05PostDetailScreen(postId: postId, initialPost: initialPost),
          );
        }
        if (settings.name == '/community/event') {
          final event = settings.arguments as CommunityEventItem?;
          if (event != null) {
            return MaterialPageRoute(
              settings: settings,
              builder: (_) => J07EventDetailScreen(event: event),
            );
          }
        }
        if (settings.name == '/community/rules') {
          final city = (settings.arguments is String)
              ? settings.arguments as String
              : 'Noida';
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => J09HubRulesScreen(city: city),
          );
        }

        if (settings.name == '/search') {
          final query = settings.arguments as String?;
          return MaterialPageRoute(
            builder: (_) => D06SearchResultsScreen(
              initialQuery: query,
              onOpenProfile: (id) => Navigator.pushNamed(
                context,
                '/profile/detail',
                arguments: id,
              ),
            ),
          );
        }
        if (settings.name == '/collab/create') {
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(const CreateCollabRequestScreen()),
          );
        }
        if (settings.name == '/collab/mine') {
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(const MyCollabPostsScreen()),
          );
        }
        if (settings.name == '/collab/interests') {
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(const MyCollabInterestsScreen()),
          );
        }
        if (settings.name == '/collab/detail') {
          final id = (settings.arguments as String? ?? '').trim();
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(CollabDetailScreen(requestId: id)),
          );
        }
        if (settings.name == '/profile/connecting-social') {
          final args = settings.arguments as Map?;
          final platform = args?['platform'] as String? ?? 'Instagram';
          final handle = args?['handle'] as String?;
          final repo = args?['repository'] as ProfileRepository?;
          return MaterialPageRoute(
            settings: settings,
            builder: (_) => _guarded(
              C09ConnectingSocialScreen(
                platform: platform,
                handle: handle,
                repository: repo,
              ),
            ),
          );
        }
        if (settings.name == '/profile/social-account-detail') {
          final args = settings.arguments;
          SocialPlatformAccount? account;
          ProfileRepository? repo;
          if (args is SocialPlatformAccount) {
            account = args;
          } else if (args is Map) {
            account = args['account'] as SocialPlatformAccount?;
            repo = args['repository'] as ProfileRepository?;
          }
          account ??= const SocialPlatformAccount(
            platform: 'Instagram',
            handle: 'anjana.creates',
            status: SocialPlatformStatus.connected,
            followersCount: '24.6k',
            postsCount: 312,
          );
          return MaterialPageRoute(
            builder: (_) => _guarded(
              C10SocialAccountDetailScreen(account: account!, repository: repo),
            ),
          );
        }
        if (settings.name == '/profile/connection-error') {
          final args = settings.arguments as Map?;
          final platform = args?['platform'] as String? ?? 'Instagram';
          final handle = args?['handle'] as String?;
          final errorReason = args?['errorMessage'] as String?;
          final errorKind = args?['errorKind'] as String?;
          return MaterialPageRoute(
            builder: (_) => _guarded(
              C11ConnectionErrorScreen(
                platform: platform,
                handle: handle,
                errorReason: errorReason,
                errorKind: errorKind,
              ),
            ),
          );
        }
        if (settings.name == '/profile/verification-request') {
          final args = settings.arguments as Map<String, dynamic>?;
          final isBrand = args?['isBrand'] as bool? ?? false;
          return MaterialPageRoute(
            builder: (_) =>
                _guarded(C13VerificationRequestScreen(isBrand: isBrand)),
          );
        }
        if (settings.name == '/profile/verification-result') {
          VerificationData? data;
          if (settings.arguments is VerificationData) {
            data = settings.arguments as VerificationData;
          } else if (settings.arguments is Map) {
            data = const VerificationData(state: VerificationState.underReview);
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(C14VerificationResultScreen(data: data)),
          );
        }
        if (settings.name == '/chat') {
          final convId = settings.arguments as String? ?? '';
          return MaterialPageRoute(
            builder: (_) =>
                _guarded(E04ChatThreadScreen(conversationId: convId)),
          );
        }
        if (settings.name == '/campaigns/manage-applicants') {
          final briefId = (settings.arguments as String? ?? '').trim();
          if (briefId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                const Scaffold(
                  body: Center(child: Text('Brief ID is missing')),
                ),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              G08ApplicantsScreen(assignmentId: briefId),
            ),
          );
        }
        if (settings.name == '/campaigns/brief-detail') {
          final briefId = (settings.arguments as String? ?? '').trim();
          if (briefId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                const Scaffold(
                  body: Center(child: Text('Brief ID is missing')),
                ),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              G03AssignmentDetailScreen(assignmentId: briefId),
            ),
          );
        }
        if (settings.name == '/projects/workspace') {
          final projectId = (settings.arguments as String? ?? '').trim();
          if (projectId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                const Scaffold(
                  body: Center(child: Text('Project ID is missing')),
                ),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              G10ProjectWorkspaceScreen(projectId: projectId),
            ),
          );
        }
        if (settings.name == '/campaigns/apply') {
          final brief = settings.arguments as CampaignBrief?;
          if (brief == null || brief.id.trim().isEmpty) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                const Scaffold(
                  body: Center(child: Text('Invalid campaign brief specified')),
                ),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(E08SubmitApplicationScreen(brief: brief)),
          );
        }
        if (settings.name == '/campaigns/application-detail') {
          final app = settings.arguments as ApplicationItem?;
          if (app == null || app.id.trim().isEmpty) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                const Scaffold(
                  body: Center(child: Text('Invalid application specified')),
                ),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              E11ApplicationDetailScreen(application: app),
            ),
          );
        }
        if (settings.name == '/campaigns/accept-applicant') {
          final applicant = settings.arguments as ApplicationItem?;
          if (applicant == null ||
              applicant.id.trim().isEmpty ||
              applicant.assignmentId.trim().isEmpty) {
            return MaterialPageRoute(
              builder: (_) => _guarded(
                const Scaffold(
                  body: Center(child: Text('Invalid applicant specified')),
                ),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              E14AcceptApplicantScreen(applicant: applicant),
            ),
          );
        }

        // Module H: Applications & Direct Invites Dynamic Routes
        if (settings.name == '/applications/apply') {
          final args = settings.arguments as Map<String, dynamic>?;
          final assignmentId = (args?['assignmentId'] ?? '').toString();
          if (assignmentId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => const Scaffold(
                body: Center(child: Text('Assignment ID is missing')),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              G03AssignmentDetailScreen(assignmentId: assignmentId),
            ),
          );
        }
        if (settings.name == '/applications/detail') {
          final appId = settings.arguments as String? ?? '';
          if (appId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => const Scaffold(
                body: Center(child: Text('Application ID is missing')),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              H03ApplicationDetailScreen(applicationId: appId),
            ),
          );
        }
        if (settings.name == '/invites/send') {
          final args = settings.arguments as Map<String, dynamic>?;
          final recipientId = (args?['recipientId'] ?? '').toString();
          if (recipientId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => const Scaffold(
                body: Center(child: Text('Recipient ID is missing')),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              H04SendInviteScreen(
                recipientId: recipientId,
                recipientName: (args?['recipientName'] ?? 'Creator').toString(),
                recipientRole: (args?['recipientRole'] ?? 'Creator').toString(),
                recipientAvatarUrl: args?['recipientAvatarUrl'] as String?,
                followerCount: (args?['followerCount'] ?? '').toString(),
                initialProjectId: args?['projectId'] as String?,
              ),
            ),
          );
        }
        if (settings.name == '/invites/detail') {
          final invId = settings.arguments as String? ?? '';
          if (invId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => const Scaffold(
                body: Center(child: Text('Invitation ID is missing')),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(H06InviteDetailScreen(inviteId: invId)),
          );
        }
        if (settings.name == '/reviews' && FeatureFlags.enablePeerReviews) {
          final args = settings.arguments;
          final initialTab = args is MyReviewsTab
              ? args
              : MyReviewsTab.pending;
          return MaterialPageRoute(
            builder: (_) => _guarded(
              K02MyReviewsScreen(initialTab: initialTab),
            ),
          );
        }
        if (settings.name == '/reviews/write' &&
            FeatureFlags.enablePeerReviews) {
          final args = settings.arguments as Map<String, dynamic>?;
          final projectId = (args?['projectId'] ?? '').toString();
          if (projectId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => const Scaffold(
                body: Center(child: Text('Project ID is missing')),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              K01WriteReviewScreen(
                projectId: projectId,
                projectTitle:
                    (args?['projectTitle'] ?? 'Completed Project').toString(),
                counterpartyName:
                    (args?['counterpartyName'] ?? 'Collaborator').toString(),
                counterpartyRole:
                    (args?['counterpartyRole'] ?? 'COLLABORATOR').toString(),
                counterpartyAvatarUrl: args?['counterpartyAvatarUrl'] as String?,
                completedAt: args?['completedAt'] as DateTime?,
                existingReview: args?['existingReview'] as PeerReviewEntity?,
              ),
            ),
          );
        }
        if (settings.name == '/reviews/detail' &&
            FeatureFlags.enablePeerReviews) {
          final args = settings.arguments;
          String reviewId = '';
          PeerReviewEntity? initial;
          if (args is PeerReviewEntity) {
            reviewId = args.id;
            initial = args;
          } else if (args is Map<String, dynamic>) {
            reviewId = (args['reviewId'] ?? '').toString();
            initial = args['initialReview'] as PeerReviewEntity?;
          } else if (args is String) {
            reviewId = args;
          }
          if (reviewId.isEmpty) {
            return MaterialPageRoute(
              builder: (_) => const Scaffold(
                body: Center(child: Text('Review ID is missing')),
              ),
            );
          }
          return MaterialPageRoute(
            builder: (_) => _guarded(
              K03ReviewDetailScreen(
                reviewId: reviewId,
                initialReview: initial,
              ),
            ),
          );
        }
        return null;
      },
      onUnknownRoute: (_) =>
          MaterialPageRoute(builder: (_) => const SplashScreen()),
    );
  }
}

class AppTemplateHomeScreen extends StatelessWidget {
  final AppEnvironment currentEnv;
  final ValueChanged<AppEnvironment> onEnvironmentChanged;

  const AppTemplateHomeScreen({
    super.key,
    required this.currentEnv,
    required this.onEnvironmentChanged,
  });

  final List<Map<String, String>> _services = const [
    {
      'name': 'Auth Service',
      'path': 'lib/features/auth',
      'desc': 'Identity sync, JWT & Supabase auth',
    },
    {
      'name': 'Users & Profile',
      'path': 'lib/features/users',
      'desc': 'User preferences, profiles & roles',
    },
    {
      'name': 'Campaigns',
      'path': 'lib/features/campaigns',
      'desc': 'Brand briefs & applications',
    },
    {
      'name': 'Discovery',
      'path': 'lib/features/discovery',
      'desc': 'Creator search & talent catalog',
    },
    {
      'name': 'Escrow & Payments',
      'path': 'lib/features/escrow',
      'desc': 'Milestones & Razorpay checkout',
    },
    {
      'name': 'Realtime Chat',
      'path': 'lib/features/chat',
      'desc': 'Socket.IO direct messaging',
    },
    {
      'name': 'Media Vault',
      'path': 'lib/features/media',
      'desc': 'Cloudflare R2 presigned uploads',
    },
    {
      'name': 'Notifications',
      'path': 'lib/features/notifications',
      'desc': 'FCM mobile push & in-app alerts',
    },
  ];

  @override
  Widget build(BuildContext context) {
    final activeConfig = EnvironmentConfig.current;
    final isSupabaseConfigured = activeConfig.supabaseAnonKey.isNotEmpty;

    return Scaffold(
      appBar: AppBar(
        title: const Text('CreatorPeep'),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 8.0),
            child: Chip(
              backgroundColor: const Color(0xFFFFCE38),
              label: Text(
                currentEnv.name.toUpperCase(),
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.bold,
                  color: Color(0xFF121212),
                ),
              ),
              padding: EdgeInsets.zero,
            ),
          ),
          PopupMenuButton<String>(
            icon: const Icon(Icons.more_vert),
            onSelected: (value) async {
              if (value == 'logout') {
                await AuthRepositoryImpl().signOut();
                if (context.mounted) {
                  Navigator.of(
                    context,
                  ).pushNamedAndRemoveUntil('/login', (route) => false);
                }
              } else if (value == 'reset_onboarding') {
                await AuthRepositoryImpl().clearOnboarding();
                if (context.mounted) {
                  Navigator.of(
                    context,
                  ).pushNamedAndRemoveUntil('/splash', (route) => false);
                }
              }
            },
            itemBuilder: (context) => [
              const PopupMenuItem(
                value: 'logout',
                child: Row(
                  children: [
                    Icon(Icons.logout, size: 18),
                    SizedBox(width: 8),
                    Text('Log Out'),
                  ],
                ),
              ),
              const PopupMenuItem(
                value: 'reset_onboarding',
                child: Row(
                  children: [
                    Icon(Icons.refresh, size: 18),
                    SizedBox(width: 8),
                    Text('Reset Onboarding (Dev)'),
                  ],
                ),
              ),
            ],
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16.0),
        children: [
          // Supabase Connection Status Card
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(
                color: isSupabaseConfigured
                    ? const Color(0xFF27AE60)
                    : const Color(0xFFE5A100),
                width: 1.5,
              ),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x06000000),
                  blurRadius: 6,
                  offset: Offset(0, 2),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Supabase Connection',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: Color(0xFF121212),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: isSupabaseConfigured
                            ? const Color(0xFFE8F7ED)
                            : const Color(0xFFFFF6D9),
                        borderRadius: BorderRadius.circular(99),
                      ),
                      child: Text(
                        isSupabaseConfigured
                            ? 'CONNECTED'
                            : 'URL SET • AWAITING ANON KEY',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.bold,
                          color: isSupabaseConfigured
                              ? const Color(0xFF27AE60)
                              : const Color(0xFF7A5B00),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Text(
                  'Project URL: ${activeConfig.supabaseUrl}',
                  style: const TextStyle(
                    fontSize: 12,
                    fontFamily: 'monospace',
                    color: Color(0xFF6E685F),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'Target Base API: ${activeConfig.apiBaseUrl}',
                  style: const TextStyle(
                    fontSize: 12,
                    fontFamily: 'monospace',
                    color: Color(0xFF6E685F),
                  ),
                ),
                const SizedBox(height: 12),
                const Text(
                  'Switch Environment:',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFF6E685F),
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: AppEnvironment.values.map((env) {
                    final isSelected = currentEnv == env;
                    return ChoiceChip(
                      label: Text(env.name.toUpperCase()),
                      selected: isSelected,
                      onSelected: (val) {
                        if (val) onEnvironmentChanged(env);
                      },
                      selectedColor: const Color(0xFFFFCE38),
                      backgroundColor: const Color(0xFFF3EFE6),
                      labelStyle: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.bold,
                        color: isSelected
                            ? const Color(0xFF121212)
                            : const Color(0xFF6E685F),
                      ),
                    );
                  }).toList(),
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),

          // Module D: Home, Discovery & Public Profiles
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFDF5),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFFFD64A), width: 2),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x0A000000),
                  blurRadius: 10,
                  offset: Offset(0, 4),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Module D: Home & Discovery',
                        style: TextStyle(
                          fontFamily: 'Archivo',
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF121212),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF9E6),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: const Color(0xFFFFD64A)),
                      ),
                      child: const Text(
                        '16 SCREENS & SHEETS · PROD',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF8C6A0A),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                const Text(
                  'D01–D16: Home (Creator & Brand), Discovery, Search & Autocomplete, Public Profiles, Rule-Based Matching, Quotas & Popups.',
                  style: TextStyle(
                    fontSize: 13,
                    color: Color(0xFF6E685F),
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFFFD64A),
                      foregroundColor: const Color(0xFF1A1815),
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    onPressed: () => Navigator.pushNamed(context, '/home'),
                    child: const Text(
                      'Launch Module D (Home & Discover)',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Module C: Profile Setup & Verification Feature Card
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFDF5),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFFFD64A), width: 2),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Module C: Profile & Verification',
                        style: TextStyle(
                          fontFamily: 'Archivo',
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF121212),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFE8F5E9),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Text(
                        '15 SCREENS · LIVE API',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF2E7D32),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                const Text(
                  'C01–C15: Checklist, Basic Info, Taxonomy, Rates, Social OAuth Handoff, Bio Code & Document Verification.',
                  style: TextStyle(
                    fontSize: 13,
                    color: Color(0xFF6E685F),
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFFFFD64A),
                      foregroundColor: const Color(0xFF1A1815),
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    onPressed: () =>
                        Navigator.pushNamed(context, '/profile/completion'),
                    child: const Text(
                      'Open Profile Setup (C01)',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),

          // Module H: Applications & Direct Invites Feature Card
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFDF5),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xFFFFD64A), width: 2),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Expanded(
                      child: Text(
                        'Module H: Applications & Invites',
                        style: TextStyle(
                          fontFamily: 'Archivo',
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF121212),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 8,
                        vertical: 3,
                      ),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF9E6),
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: const Color(0xFFFFD64A)),
                      ),
                      child: const Text(
                        '7 SCREENS · 8 DIALOGS',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF8C6A0A),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                const Text(
                  'H01–H07 & DLG-48–DLG-55: Proposals, Rate Quotes, 4-Tab Dashboard, Status Stepper Timeline, Direct Invites with 7-Day Auto-Expiry & Escrow Binding.',
                  style: TextStyle(
                    fontSize: 13,
                    color: Color(0xFF6E685F),
                    height: 1.3,
                  ),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFFFFD64A),
                          foregroundColor: const Color(0xFF1A1815),
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        onPressed: () =>
                            Navigator.pushNamed(context, '/applications/my'),
                        child: const Text(
                          'My Applications (H02)',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF14110F),
                          foregroundColor: Colors.white,
                          elevation: 0,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        onPressed: () =>
                            Navigator.pushNamed(context, '/invites/inbox'),
                        child: const Text(
                          'Invites Inbox (H05)',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: const Color(0xFF14110F),
                          side: const BorderSide(color: Color(0xFFE7E0D5)),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        onPressed: () =>
                            Navigator.pushNamed(context, '/applications/apply'),
                        child: const Text(
                          'Apply (H01)',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton(
                        style: OutlinedButton.styleFrom(
                          foregroundColor: const Color(0xFF14110F),
                          side: const BorderSide(color: Color(0xFFE7E0D5)),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(999),
                          ),
                        ),
                        onPressed: () =>
                            Navigator.pushNamed(context, '/invites/send'),
                        child: const Text(
                          'Send Invite (H04)',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 20),

          // Services & Folder Templates Header
          const Text(
            'Scaffolded Service Modules',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: Color(0xFF121212),
            ),
          ),
          const SizedBox(height: 4),
          const Text(
            'Clean Architecture subfolders ready: data, domain, presentation (screens, dialogs, bottom_sheets, widgets, controllers).',
            style: TextStyle(fontSize: 12, color: Color(0xFF6E685F)),
          ),
          const SizedBox(height: 12),

          // List of Services
          ..._services.map((service) {
            return Card(
              color: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: const BorderSide(color: Color(0xFFEDE7DE)),
              ),
              margin: const EdgeInsets.only(bottom: 8),
              child: ListTile(
                leading: const CircleAvatar(
                  backgroundColor: Color(0xFFF3EFE6),
                  child: Icon(
                    Icons.folder_outlined,
                    color: Color(0xFF121212),
                    size: 20,
                  ),
                ),
                title: Text(
                  service['name']!,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                subtitle: Text(
                  service['desc']!,
                  style: const TextStyle(
                    fontSize: 12,
                    color: Color(0xFF6E685F),
                  ),
                ),
                trailing: const Icon(
                  Icons.arrow_forward_ios_rounded,
                  color: Color(0xFF27AE60),
                  size: 14,
                ),
                onTap: () {
                  if (service['name'] == 'Discovery') {
                    Navigator.pushNamed(context, '/home');
                  } else if (service['name'] == 'Users & Profile') {
                    Navigator.pushNamed(context, '/profile/completion');
                  }
                },
              ),
            );
          }),
        ],
      ),
    );
  }
}
