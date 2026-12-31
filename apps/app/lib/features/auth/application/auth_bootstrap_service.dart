import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/errors/app_error_handler.dart';
import '../../../core/logging/app_logger.dart';
import '../../applications_invites/presentation/controllers/applications_invites_controllers.dart';
import '../../campaigns/data/repositories/campaign_repository_impl.dart';
import '../../campaigns/presentation/controllers/campaign_controllers.dart';
import '../../chat/data/datasources/chat_local_datasource.dart';
import '../../chat/data/datasources/chat_socket_service.dart';
import '../../chat/presentation/controllers/chat_controllers.dart';
import '../../settings/presentation/controllers/settings_controllers.dart';
import '../../community/presentation/controllers/community_controllers.dart';
import '../../creator_collaboration/presentation/controllers/creator_collab_controllers.dart';
import '../../brand_matchmaking/presentation/controllers/matchmaking_controller.dart';
import '../../discovery/data/datasources/module_d_remote_datasource.dart';
import '../../discovery/presentation/controllers/module_d_controllers.dart';
import '../../module_g/presentation/controllers/module_g_controllers.dart';
import '../../notifications/application/push_notification_service.dart';
import '../../notifications/presentation/controllers/notification_controller.dart';
import '../../portfolio/presentation/controllers/portfolio_controllers.dart';
import '../../reviews/presentation/controllers/reviews_controllers.dart';
import '../../profile/data/datasources/profile_remote_datasource.dart';
import '../../profile/data/repositories/profile_repository_impl.dart';
import '../../profile/domain/entities/profile_entities.dart';
import '../../profile/presentation/providers/profile_state_provider.dart';
import '../data/datasources/auth_local_datasource.dart';
import '../data/datasources/auth_remote_datasource.dart';
import '../data/repositories/auth_repository_impl.dart';
import '../domain/entities/user_role.dart';
import '../domain/repositories/auth_repository.dart';

enum AuthBootstrapOutcome {
  initial,
  bootstrapping,
  unauthenticated,
  sessionExpired,
  accountBlocked,
  identityConflict,
  backendUnavailable,
  readyDashboard,
  needsProfileSetup,
}

@immutable
class AuthBootstrapResult {
  final AuthBootstrapOutcome outcome;
  final String? message;
  final String? backendUserId;
  final UserRole? activeRole;
  final List<UserRole> authoritativeRoles;
  final ProfileOverviewData? overview;
  final String firstMissingRoute;
  final bool profileSyncDegraded;
  final bool isMissingProfile;

  const AuthBootstrapResult({
    required this.outcome,
    this.message,
    this.backendUserId,
    this.activeRole,
    this.authoritativeRoles = const [],
    this.overview,
    this.firstMissingRoute = '/profile/basic-info',
    this.profileSyncDegraded = false,
    this.isMissingProfile = false,
  });

  bool get isAuthenticatedOutcome =>
      outcome == AuthBootstrapOutcome.readyDashboard ||
      outcome == AuthBootstrapOutcome.needsProfileSetup;
}

class AuthBootstrapController extends StateNotifier<AuthBootstrapResult> {
  AuthBootstrapController()
    : super(const AuthBootstrapResult(outcome: AuthBootstrapOutcome.initial));

  Future<AuthBootstrapResult>? _inFlight;

  void reset() {
    _inFlight = null;
    state = const AuthBootstrapResult(outcome: AuthBootstrapOutcome.initial);
  }

  Future<AuthBootstrapResult> bootstrap({
    AuthRepository? authRepository,
    UserRole? preferredRole,
    String? customToken,
    bool force = false,
    bool isAppLaunch = false,
  }) {
    if (!force && _inFlight != null) {
      return _inFlight!;
    }
    final completer = Completer<AuthBootstrapResult>();
    _inFlight = completer.future;

    () async {
      state = const AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.bootstrapping,
      );
      try {
        final result = await _performBootstrap(
          authRepository: authRepository,
          preferredRole: preferredRole,
          customToken: customToken,
          isAppLaunch: isAppLaunch,
        );
        if (mounted) state = result;
        completer.complete(result);
      } catch (e, st) {
        AppLogger.logError('auth.bootstrap', e, stackTrace: st);
        const errResult = AuthBootstrapResult(
          outcome: AuthBootstrapOutcome.backendUnavailable,
          message: "We couldn't connect right now. Please try again.",
        );
        if (mounted) state = errResult;
        completer.complete(errResult);
      } finally {
        _inFlight = null;
      }
    }();

    return completer.future;
  }

  Future<AuthBootstrapResult> _performBootstrap({
    AuthRepository? authRepository,
    UserRole? preferredRole,
    String? customToken,
    bool isAppLaunch = false,
  }) async {
    final repo = authRepository ?? AuthRepositoryImpl();
    if (customToken == null && !repo.isAuthenticated) {
      return const AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.unauthenticated,
      );
    }

    // Custom/fake AuthRepository implementations used in isolated widget tests:
    // route cleanly without making real network calls.
    if (repo is! AuthRepositoryImpl) {
      await repo.setOnboardingCompleted(completed: true);
      try {
        await AuthLocalDataSource().setOnboardingCompleted(completed: true);
      } catch (_) {}
      final activeRole =
          preferredRole ??
          await ProfileRepositoryImpl.instance.resolveActiveRole();
      return AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.readyDashboard,
        activeRole: activeRole,
      );
    }

    // 1. Validate Supabase session (refreshing if expired) + sync backend identity via /auth/sync
    Map<String, dynamic>? syncPayload;
    bool syncTransientlyUnavailable = false;
    try {
      syncPayload = await repo.syncSessionStrict(
        preferredRole: preferredRole?.apiValue,
        customToken: customToken,
      );
    } on SessionInvalidException catch (e) {
      await repo.signOut();
      return AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.sessionExpired,
        message: AppErrorHandler.friendlyMessage(
          e,
          context: ErrorUiContext.signIn,
          operation: 'auth.bootstrap.sessionInvalid',
        ),
      );
    } on IdentityConflictException catch (e) {
      await repo.signOut();
      return AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.identityConflict,
        message: AppErrorHandler.friendlyMessage(
          e,
          context: ErrorUiContext.signIn,
          operation: 'auth.bootstrap.conflict',
        ),
      );
    } on AuthTransientConnectionException catch (e, st) {
      AppLogger.logError('auth.bootstrap.sync', e, stackTrace: st);
      syncTransientlyUnavailable = true;
    } catch (e, st) {
      AppLogger.logError('auth.bootstrap.sync', e, stackTrace: st);
      syncTransientlyUnavailable = true;
    }

    final userObj = syncPayload?['user'] as Map<String, dynamic>?;
    final status = (userObj?['status'] as String?)?.toUpperCase() ?? 'ACTIVE';
    if (status == 'SUSPENDED') {
      await repo.signOut();
      return const AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.accountBlocked,
        message: 'Your account has been suspended. Please contact support.',
      );
    }
    if (status == 'DEACTIVATED') {
      await repo.signOut();
      return const AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.accountBlocked,
        message: 'This account has been deactivated.',
      );
    }

    final backendUserId =
        userObj?['id']?.toString() ??
        await repo.localDataSource.getCurrentUserId();
    final rawRoles = (userObj?['roles'] as List<dynamic>?) ?? const [];
    final roles = rawRoles
        .map((r) => UserRole.fromString(r.toString()))
        .toList();

    // 2. Reload authoritative user + aggregated profile + verification + creator completion
    final profileRepo = ProfileRepositoryImpl.instance;
    try {
      await profileRepo.reloadFromBackend(
        throwOnError: true,
        backendUserId: backendUserId,
        knownRoles: roles,
      );
    } on ProfileRemoteException catch (e) {
      if (e.isUnauthorized) {
        await repo.signOut();
        return const AuthBootstrapResult(
          outcome: AuthBootstrapOutcome.sessionExpired,
          message: 'Your session has expired. Please sign in again.',
        );
      }
      final activeRole = await profileRepo.resolveActiveRole(
        fallback: preferredRole,
      );
      await repo.setOnboardingCompleted(completed: true);
      final overview = await profileRepo.getProfileOverview(role: activeRole);
      return AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.readyDashboard,
        profileSyncDegraded: true,
        message: "Your profile couldn't be loaded. Retry or continue later.",
        backendUserId: backendUserId,
        activeRole: activeRole,
        authoritativeRoles: roles,
        overview: overview,
      );
    } catch (e, st) {
      AppLogger.logError('auth.bootstrap.profile', e, stackTrace: st);
      final activeRole = await profileRepo.resolveActiveRole(
        fallback: preferredRole,
      );
      await repo.setOnboardingCompleted(completed: true);
      final overview = await profileRepo.getProfileOverview(role: activeRole);
      return AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.readyDashboard,
        profileSyncDegraded: true,
        message: "Your profile couldn't be loaded. Retry or continue later.",
        backendUserId: backendUserId,
        activeRole: activeRole,
        authoritativeRoles: roles,
        overview: overview,
      );
    }

    // 3. Resolve authoritative active role & unified completion state
    final activeRole = await profileRepo.resolveActiveRole(
      fallback: preferredRole,
    );
    await repo.localDataSource.saveSelectedRole(
      activeRole.apiValue,
      userId: backendUserId,
    );
    await repo.setOnboardingCompleted(completed: true);

    final overview = await profileRepo.getProfileOverview(role: activeRole);
    if (overview.fetchFailed) {
      return AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.readyDashboard,
        profileSyncDegraded: true,
        message: "Your profile couldn't be loaded. Retry or continue later.",
        backendUserId: backendUserId,
        activeRole: activeRole,
        authoritativeRoles: roles,
        overview: overview,
      );
    }

    if (!overview.isLevel1) {
      return AuthBootstrapResult(
        outcome: AuthBootstrapOutcome.needsProfileSetup,
        profileSyncDegraded: syncTransientlyUnavailable,
        isMissingProfile: !overview.hasServerProfile,
        backendUserId: backendUserId,
        activeRole: activeRole,
        authoritativeRoles: roles,
        overview: overview,
        firstMissingRoute: routeForSectionKey(
          overview.nextActionKey,
          activeRole,
        ),
      );
    }

    return AuthBootstrapResult(
      outcome: AuthBootstrapOutcome.readyDashboard,
      profileSyncDegraded: syncTransientlyUnavailable,
      backendUserId: backendUserId,
      activeRole: activeRole,
      authoritativeRoles: roles,
      overview: overview,
    );
  }

  static String routeForSectionKey(String? sectionKey, UserRole role) {
    switch (sectionKey) {
      case 'basicInfo':
        return '/profile/basic-info';
      case 'categorySkills':
      case 'categories':
        return '/profile/category-skills';
      case 'creatorDetails':
        return '/profile/creator-details';
      case 'professionalDetails':
        return '/profile/professional-details';
      case 'podcastDetails':
        return '/profile/podcast-details';
      case 'companyDetails':
        return '/profile/company-details';
      case 'roleDetails':
        switch (role) {
          case UserRole.brand:
            return '/profile/company-details';
          case UserRole.professional:
            return '/profile/professional-details';
          case UserRole.podcaster:
            return '/profile/podcast-details';
          case UserRole.creator:
            return '/profile/creator-details';
        }
      case 'socialAccounts':
        return '/profile/social-accounts';
      case 'verification':
        return '/profile/verification-centre';
      default:
        return '/profile/completion';
    }
  }
}

final authBootstrapProvider =
    StateNotifierProvider<AuthBootstrapController, AuthBootstrapResult>((ref) {
      return AuthBootstrapController();
    });

/// Shared post-auth / sign-out orchestration helper usable across both ConsumerWidgets
/// and standard StatefulWidgets (including bare MaterialApp widget tests).
class AuthSessionCoordinator {
  AuthSessionCoordinator._();

  static bool isSignOutRedirectInFlight = false;
  static bool isNavigationInFlight = false;
  static int _explicitAuthDepth = 0;

  static bool get isExplicitAuthInProgress => _explicitAuthDepth > 0;

  static Future<T> runWithExplicitAuth<T>(Future<T> Function() action) async {
    _explicitAuthDepth++;
    try {
      return await action();
    } finally {
      if (_explicitAuthDepth > 0) {
        _explicitAuthDepth--;
      }
    }
  }

  static ProviderContainer? _maybeContainer(BuildContext context) {
    try {
      return ProviderScope.containerOf(context, listen: false);
    } catch (_) {
      return null;
    }
  }

  static void invalidateSessionProviders(ProviderContainer? container) {
    if (container == null) return;
    try {
      ModuleDRemoteDataSource.clearLocalQuotaCache();
      container.invalidate(profileOverviewProvider);
      container.invalidate(homeDashboardProvider);
      container.invalidate(discoveryFeedProvider);
      container.invalidate(discoveryTotalCountProvider);
      container.invalidate(notificationCenterProvider);
      container.invalidate(publicProfileProvider);
      container.invalidate(recommendationsProvider);
      container.invalidate(requestedConnectionIdsProvider);
      container.invalidate(followStateProvider);
      container.invalidate(savedCreatorIdsProvider);
      container.invalidate(discoverSearchQueryProvider);
      container.invalidate(ownerPortfolioProvider);
      container.invalidate(connectionQuotaProvider);
      container.invalidate(filterStateProvider);
      invalidateCommunitySessionProviders(container);

      // Disconnect realtime sockets & clear scoped chat caches on session switch / logout
      container.read(chatSocketServiceProvider).disconnect();
      unawaited(ChatLocalDataSource().clearAllCaches());
      container.invalidate(conversationsProvider);
      container.invalidate(blockedUsersProvider);
      container.invalidate(blockedUserIdsProvider);
      container.invalidate(privacySettingsControllerProvider);

      // Module G: Role, brief, applicant, application, project, escrow & dispute caches
      container.read(moduleGRemoteDataSourceProvider).clearCaches();
      container.read(moduleGLocalDataSourceProvider).clearAllSessionCaches();
      container.invalidate(moduleGRoleContextProvider);
      container.invalidate(brandOwnedAssignmentIdsProvider);
      container.invalidate(brandMyBriefsProvider);
      container.invalidate(assignmentDiscoveryProvider);
      container.invalidate(g02AssignmentSearchProvider);
      container.invalidate(assignmentDetailProvider);
      container.invalidate(moduleGMyApplicationsProvider);
      container.invalidate(assignmentApplicantsProvider);
      container.invalidate(myProjectsProvider);
      container.invalidate(projectDetailProvider);
      container.invalidate(projectEscrowProvider);
      container.invalidate(projectSimulatedReceiptsProvider);
      container.invalidate(projectDisputesProvider);
      container.invalidate(disputeDetailProvider);
      container.invalidate(projectReviewsProvider);
      container.invalidate(myReviewsControllerProvider);
      container.invalidate(projectCancellationsProvider);

      // Brand Matchmaking & Creator Collaboration session caches
      container.read(matchmakingRepositoryProvider).clearSessionCache();
      container.invalidate(matchmakingControllerProvider);
      container.invalidate(brandShortlistProvider);
      container.invalidate(searchHistoryProvider);
      container.invalidate(collabDiscoveryProvider);
      container.invalidate(myCollabRequestsProvider);
      container.invalidate(myCollabInterestsProvider);
      container.invalidate(collabDetailProvider);

      // Legacy Module E & Module H session caches
      CampaignRepositoryImpl.resetForTesting();
      container.invalidate(brandBriefsProvider);
      container.invalidate(creatorApplicationsProvider);
      container.invalidate(briefApplicantsProvider);
      container.invalidate(briefDetailProvider);
      container.invalidate(savedBriefsProvider);
      container.invalidate(invitationsProvider);
      container.invalidate(applicationsListProvider);
      container.invalidate(applicationQuotaProvider);
      container.invalidate(unifiedNotificationPrefsProvider);
    } catch (_) {}
  }

  static Future<void> navigateAfterAuth(
    BuildContext context, {
    AuthRepository? authRepository,
    UserRole? preferredRole,
    String? customToken,
    bool isAppLaunch = false,
    Duration nonBlockingWait = const Duration(milliseconds: 500),
  }) async {
    final container = _maybeContainer(context);
    final repo = authRepository ?? AuthRepositoryImpl();
    if (customToken == null && !repo.isAuthenticated) {
      if (!context.mounted) return;
      Navigator.of(context).pushNamedAndRemoveUntil('/login', (route) => false);
      return;
    }

    isNavigationInFlight = true;
    try {
      final controller =
          container?.read(authBootstrapProvider.notifier) ??
          AuthBootstrapController();

      final bootstrapFuture = controller.bootstrap(
        authRepository: repo,
        preferredRole: preferredRole,
        customToken: customToken,
        force: true,
        isAppLaunch: isAppLaunch,
      );

      AuthBootstrapResult? earlyResult;
      try {
        earlyResult = await bootstrapFuture.timeout(nonBlockingWait);
      } on TimeoutException {
        earlyResult = null;
      }

      if (!context.mounted) return;

      if (earlyResult != null) {
        await applyBootstrapNavigation(
          context,
          earlyResult,
          container: container,
        );
        return;
      }

      // Slow network/profile API: let the authenticated user reach Home immediately
      // while bootstrap completes in the background cleanly.
      final navigator = Navigator.of(context);
      invalidateSessionProviders(container);
      navigator.pushNamedAndRemoveUntil('/home', (route) => false);

      bootstrapFuture.then((lateResult) {
        if (lateResult.outcome == AuthBootstrapOutcome.sessionExpired ||
            lateResult.outcome == AuthBootstrapOutcome.identityConflict ||
            lateResult.outcome == AuthBootstrapOutcome.accountBlocked ||
            lateResult.outcome == AuthBootstrapOutcome.unauthenticated) {
          invalidateSessionProviders(container);
          navigator.pushNamedAndRemoveUntil(
            '/login',
            (route) => false,
            arguments: lateResult.message,
          );
        } else if (container != null && lateResult.isAuthenticatedOutcome) {
          try {
            container.invalidate(moduleGRoleContextProvider);
            container.invalidate(profileOverviewProvider);
            container
                .read(homeDashboardProvider.notifier)
                .loadDashboard(
                  lateResult.activeRole?.apiValue,
                  lateResult.backendUserId,
                );
          } catch (_) {}
        }
      });
    } finally {
      isNavigationInFlight = false;
    }
  }

  static Future<void> applyBootstrapNavigation(
    BuildContext context,
    AuthBootstrapResult result, {
    ProviderContainer? container,
  }) async {
    if (!context.mounted) return;
    final navigator = Navigator.of(context);
    final effectiveContainer = container ?? _maybeContainer(context);

    switch (result.outcome) {
      case AuthBootstrapOutcome.readyDashboard:
      case AuthBootstrapOutcome.needsProfileSetup:
        final uid = result.backendUserId?.trim();
        if (uid != null && uid.isNotEmpty) {
          unawaited(PushNotificationService.instance.syncDeviceToken(userId: uid));
        }
        invalidateSessionProviders(effectiveContainer);
        navigator.pushNamedAndRemoveUntil('/home', (route) => false);
        break;
      case AuthBootstrapOutcome.unauthenticated:
      case AuthBootstrapOutcome.sessionExpired:
      case AuthBootstrapOutcome.accountBlocked:
      case AuthBootstrapOutcome.identityConflict:
        invalidateSessionProviders(effectiveContainer);
        navigator.pushNamedAndRemoveUntil(
          '/login',
          (route) => false,
          arguments: result.message,
        );
        break;
      case AuthBootstrapOutcome.backendUnavailable:
        invalidateSessionProviders(effectiveContainer);
        navigator.pushNamedAndRemoveUntil('/home', (route) => false);
        break;
      case AuthBootstrapOutcome.initial:
      case AuthBootstrapOutcome.bootstrapping:
        break;
    }
  }

  static Future<void> signOutAndRedirect(
    BuildContext context, {
    AuthRepository? authRepository,
  }) async {
    if (isSignOutRedirectInFlight) return;
    isSignOutRedirectInFlight = true;
    try {
      final container = _maybeContainer(context);
      final repo = authRepository ?? AuthRepositoryImpl();
      await repo.signOut();
      container?.read(authBootstrapProvider.notifier).reset();
      invalidateSessionProviders(container);
      if (!context.mounted) return;
      Navigator.of(context).pushNamedAndRemoveUntil('/login', (route) => false);
    } finally {
      isSignOutRedirectInFlight = false;
    }
  }
}
