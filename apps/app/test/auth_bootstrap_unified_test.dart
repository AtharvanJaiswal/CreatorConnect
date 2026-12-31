import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:creatorconnect/core/errors/app_error_handler.dart';
import 'package:creatorconnect/core/logging/app_logger.dart';
import 'package:creatorconnect/features/auth/application/auth_bootstrap_service.dart';
import 'package:creatorconnect/features/auth/data/datasources/auth_local_datasource.dart';
import 'package:creatorconnect/features/auth/data/datasources/auth_remote_datasource.dart';
import 'package:creatorconnect/features/auth/data/repositories/auth_repository_impl.dart';
import 'package:creatorconnect/features/auth/domain/entities/user_role.dart';
import 'package:creatorconnect/features/auth/domain/repositories/auth_repository.dart';
import 'package:creatorconnect/features/auth/presentation/screens/auth_bootstrap_screen.dart';
import 'package:creatorconnect/features/auth/presentation/screens/login_screen.dart';
import 'package:creatorconnect/features/auth/presentation/screens/onboarding_screen.dart';
import 'package:creatorconnect/features/auth/presentation/screens/otp_verification_screen.dart';
import 'package:creatorconnect/features/auth/presentation/screens/splash_screen.dart';
import 'package:creatorconnect/features/discovery/data/datasources/module_d_remote_datasource.dart';
import 'package:creatorconnect/features/discovery/presentation/controllers/module_d_controllers.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d01_creator_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/d03_empty_home_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/screens/module_d_shell_screen.dart';
import 'package:creatorconnect/features/discovery/presentation/widgets/offline_banner_widget.dart';
import 'package:creatorconnect/features/profile/data/datasources/profile_local_datasource.dart';
import 'package:creatorconnect/features/profile/data/datasources/profile_remote_datasource.dart';
import 'package:creatorconnect/features/profile/data/repositories/profile_repository_impl.dart';
import 'package:creatorconnect/features/profile/domain/entities/profile_entities.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c01_profile_completion_screen.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c04_creator_details_screen.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c05_professional_details_screen.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c06_podcast_details_screen.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c07_company_details_screen.dart';

class _StubAuthRepo implements AuthRepository {
  final bool _authenticated;
  final bool _onboardingCompleted;
  bool signedOut = false;

  _StubAuthRepo({bool authenticated = false, bool onboardingCompleted = false})
    : _authenticated = authenticated,
      _onboardingCompleted = onboardingCompleted;

  @override
  bool get isAuthenticated => _authenticated;

  @override
  Future<bool> hasCompletedOnboarding() async => _onboardingCompleted;

  @override
  Future<void> setOnboardingCompleted({bool completed = true}) async {}

  @override
  Future<void> clearOnboarding() async {}

  @override
  Future<void> sendPhoneOtp(String fullPhoneNumber) async {}

  @override
  Future<AuthResponse> verifyPhoneOtp({
    required String fullPhoneNumber,
    required String token,
    required UserRole selectedRole,
  }) async {
    final user = User(
      id: 'otp_uid',
      appMetadata: const {},
      userMetadata: {'role': selectedRole.apiValue},
      aud: 'authenticated',
      createdAt: '2026-10-19T00:00:00Z',
    );
    return AuthResponse(
      user: user,
      session: Session(accessToken: 'otp_jwt', tokenType: 'bearer', user: user),
    );
  }

  @override
  Future<AuthResponse> signUpWithEmail({
    required String email,
    required String password,
    required UserRole selectedRole,
  }) async => AuthResponse();

  @override
  Future<AuthResponse> signInWithPassword({
    required String emailOrPhone,
    required String password,
  }) async => AuthResponse();

  @override
  Future<bool> signInWithGoogle() async => true;

  @override
  Future<void> sendPasswordResetEmail(String email) async {}

  @override
  Future<void> resendEmailVerification(String email) async {}

  @override
  Future<UserResponse> updatePassword(String newPassword) async =>
      UserResponse.fromJson({'user': {}});

  @override
  Future<void> signOut() async {
    signedOut = true;
  }
}

class _FakeSessionRemote extends AuthRemoteDataSource {
  final String token;
  bool signedOut = false;

  _FakeSessionRemote({required super.httpClient, this.token = 'valid_jwt'});

  @override
  Future<String?> validateOrRefreshSessionToken([String? customToken]) async =>
      customToken ?? token;

  @override
  Future<void> signOut() async {
    signedOut = true;
  }
}

void main() {
  setUpAll(() {
    TestWidgetsFlutterBinding.ensureInitialized();
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    ProfileRepositoryImpl.resetForTesting();
  });

  group('Startup, Protected Route Guard, and Unified Bootstrap', () {
    testWidgets(
      'First launch (onboarding not completed) goes Splash -> Onboarding -> Login',
      (WidgetTester tester) async {
        final repo = _StubAuthRepo(
          authenticated: false,
          onboardingCompleted: false,
        );
        await tester.pumpWidget(
          MaterialApp(
            routes: {
              '/onboarding': (_) => const OnboardingScreen(),
              '/login': (_) => const LoginScreen(),
            },
            home: SplashScreen(authRepository: repo),
          ),
        );
        await tester.pump(const Duration(milliseconds: 200));
        await tester.tap(find.byType(SplashScreen));
        await tester.pumpAndSettle();

        expect(find.byType(OnboardingScreen), findsOneWidget);
        await tester.tap(find.text('Skip'));
        await tester.pumpAndSettle();

        expect(find.byType(LoginScreen), findsOneWidget);
        expect(find.textContaining('Create account'), findsOneWidget);
      },
    );

    testWidgets(
      'Returning signed-out user (onboarding completed, empty profile cache) goes Splash -> Login directly',
      (WidgetTester tester) async {
        final repo = _StubAuthRepo(
          authenticated: false,
          onboardingCompleted: true,
        );
        await tester.pumpWidget(
          MaterialApp(
            routes: {
              '/login': (_) => const LoginScreen(),
              '/onboarding': (_) => const OnboardingScreen(),
            },
            home: SplashScreen(authRepository: repo),
          ),
        );
        await tester.pump(const Duration(milliseconds: 200));
        await tester.tap(find.byType(SplashScreen));
        await tester.pumpAndSettle();

        expect(find.byType(LoginScreen), findsOneWidget);
        expect(find.byType(OnboardingScreen), findsNothing);
        expect(find.textContaining('Create account'), findsOneWidget);
      },
    );

    testWidgets(
      'ProtectedRouteGuard blocks unauthenticated Web/direct navigation and redirects to LoginScreen',
      (WidgetTester tester) async {
        final repo = _StubAuthRepo(authenticated: false);
        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              routes: {
                '/login': (ctx) => LoginScreen(
                  initialStatusMessage:
                      ModalRoute.of(ctx)?.settings.arguments as String?,
                ),
              },
              home: ProtectedRouteGuard(
                authRepository: repo,
                child: const Scaffold(body: Text('Protected Secret Dashboard')),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Protected Secret Dashboard'), findsNothing);
        expect(find.byType(LoginScreen), findsOneWidget);
      },
    );

    testWidgets(
      'OTP verification delegates through unified post-auth bootstrap routing',
      (WidgetTester tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });
        final repo = _StubAuthRepo(authenticated: true);
        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              routes: {
                '/home': (_) =>
                    const Scaffold(body: Text('Unified Home Destination')),
              },
              home: OtpVerificationScreen(
                fullPhoneNumber: '+919876543210',
                displayPhone: '+91 98765 43210',
                selectedRole: UserRole.creator,
                authRepository: repo,
              ),
            ),
          ),
        );

        await tester.enterText(find.byType(TextField).at(0), '1');
        await tester.enterText(find.byType(TextField).at(1), '2');
        await tester.enterText(find.byType(TextField).at(2), '3');
        await tester.enterText(find.byType(TextField).at(3), '4');
        await tester.enterText(find.byType(TextField).at(4), '5');
        await tester.enterText(find.byType(TextField).at(5), '6');
        await tester.pumpAndSettle();
        expect(find.text('Verified Successfully!'), findsOneWidget);
        await tester.tap(find.text('Go to Dashboard'));
        await tester.pumpAndSettle();

        expect(find.text('Unified Home Destination'), findsOneWidget);
      },
    );

    test(
      'AuthBootstrapController routes complete CREATOR server profile to readyDashboard',
      () async {
        final profileHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_creator_1',
                'roles': ['CREATOR'],
                'fullName': 'Maya Lin',
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response(
              jsonEncode({
                'user': {
                  'id': 'u_creator_1',
                  'fullName': 'Maya Lin',
                  'roles': ['CREATOR'],
                },
                'creator': {
                  'tagline': 'Short-form storyteller',
                  'bio': 'Creating cinematic brand films and reels in Mumbai.',
                  'locationCity': 'Mumbai',
                  'locationCountry': 'IN',
                  'startingRate': 18000,
                  'categories': ['018f0001-0000-7000-8000-000000000001'],
                  'socialLinks': [
                    {'platform': 'Instagram', 'handle': 'mayalin'},
                  ],
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/skills')) {
            return http.Response(
              jsonEncode({
                'skills': [
                  {
                    'skillId': '018f0002-0000-7000-8000-000000000001',
                    'name': 'Video Editing',
                    'proficiency': 'EXPERT',
                  },
                ],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/creator/completion')) {
            return http.Response(
              jsonEncode({
                'completionScore': 100,
                'isComplete': true,
                'completedSections': [
                  'tagline',
                  'bio',
                  'location',
                  'rate',
                  'categories',
                  'skills',
                  'socialLinks',
                ],
                'missingSections': [],
                'sectionBreakdown': {
                  'tagline': {'completed': true, 'weight': 15},
                  'bio': {'completed': true, 'weight': 20},
                  'location': {'completed': true, 'weight': 15},
                  'rate': {'completed': true, 'weight': 15},
                  'categories': {'completed': true, 'weight': 15},
                  'skills': {'completed': true, 'weight': 10},
                  'socialLinks': {'completed': true, 'weight': 10},
                },
                'validationTips': [],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(profileRepo);

        final authHttp = MockClient((req) async {
          return http.Response(
            jsonEncode({
              'user': {
                'id': 'u_creator_1',
                'roles': ['CREATOR'],
              },
            }),
            200,
          );
        });
        final authRepo = AuthRepositoryImpl(
          dataSource: _FakeSessionRemote(httpClient: authHttp),
          localDataSource: AuthLocalDataSource(),
        );

        final controller = AuthBootstrapController();
        final res = await controller.bootstrap(
          authRepository: authRepo,
          customToken: 'valid_jwt',
        );

        expect(res.outcome, AuthBootstrapOutcome.readyDashboard);
        expect(res.activeRole, UserRole.creator);
        expect(res.overview?.completionPercentage, 100);
        expect(
          res.overview?.scoreSource,
          CompletionScoreSource.serverAuthoritative,
        );
      },
    );

    test(
      'AuthBootstrapController routes genuinely incomplete CREATOR profile to first missing section',
      () async {
        final profileHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_inc_1',
                'roles': ['CREATOR'],
                'fullName': 'Maya',
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response(
              jsonEncode({
                'user': {
                  'id': 'u_inc_1',
                  'fullName': 'Maya',
                  'roles': ['CREATOR'],
                },
                'creator': {
                  'bio': 'Creating video ads for consumer brands daily.',
                  'locationCity': 'Mumbai',
                  'locationCountry': 'IN',
                  'categories': ['018f0001-0000-7000-8000-000000000001'],
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/skills')) {
            return http.Response(
              jsonEncode({
                'skills': [
                  {
                    'skillId': '018f0002-0000-7000-8000-000000000001',
                    'name': 'Video Editing',
                    'proficiency': 'EXPERT',
                  },
                ],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/creator/completion')) {
            return http.Response(
              jsonEncode({
                'completionScore': 60,
                'isComplete': false,
                'completedSections': [
                  'bio',
                  'location',
                  'categories',
                  'skills',
                ],
                'missingSections': ['tagline', 'rate', 'socialLinks'],
                'sectionBreakdown': {
                  'tagline': {'completed': false, 'weight': 15},
                  'bio': {'completed': true, 'weight': 20},
                  'location': {'completed': true, 'weight': 15},
                  'rate': {'completed': false, 'weight': 15},
                  'categories': {'completed': true, 'weight': 15},
                  'skills': {'completed': true, 'weight': 10},
                  'socialLinks': {'completed': false, 'weight': 10},
                },
                'validationTips': ['Add your rate card'],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(profileRepo);

        final authHttp = MockClient(
          (_) async => http.Response(
            jsonEncode({
              'user': {
                'id': 'u_inc_1',
                'roles': ['CREATOR'],
              },
            }),
            200,
          ),
        );
        final authRepo = AuthRepositoryImpl(
          dataSource: _FakeSessionRemote(httpClient: authHttp),
          localDataSource: AuthLocalDataSource(),
        );

        final controller = AuthBootstrapController();
        final res = await controller.bootstrap(
          authRepository: authRepo,
          customToken: 'valid_jwt',
        );

        expect(res.outcome, AuthBootstrapOutcome.needsProfileSetup);
        expect(res.overview?.completionPercentage, 60);
        expect(res.overview?.isLevel1, isFalse);
        expect(res.firstMissingRoute, '/profile/creator-details');
      },
    );

    test(
      'Expired session (401) clears auth session only while preserving user-scoped drafts',
      () async {
        final authLocal = AuthLocalDataSource();
        await authLocal.saveCurrentUserId('u_exp_1');
        await authLocal.saveSelectedRole('CREATOR', userId: 'u_exp_1');
        final profileLocal = ProfileLocalDataSource(userId: 'u_exp_1');
        await profileLocal.saveBasicInfo(
          const BasicInfoData(displayName: 'Saved Draft Name', city: 'Pune'),
        );

        final authHttp = MockClient(
          (_) async =>
              http.Response(jsonEncode({'error': 'AUTH_TOKEN_EXPIRED'}), 401),
        );
        final authRepo = AuthRepositoryImpl(
          dataSource: _FakeSessionRemote(
            httpClient: authHttp,
            token: 'stale_token',
          ),
          localDataSource: authLocal,
        );

        final controller = AuthBootstrapController();
        final res = await controller.bootstrap(
          authRepository: authRepo,
          customToken: 'stale_token',
        );

        expect(res.outcome, AuthBootstrapOutcome.sessionExpired);
        expect(await authLocal.getAuthoritativeBackendUserId(), isNull);
        // Account-scoped draft preserved for when user signs back in
        final preservedDraft = await profileLocal.getBasicInfo();
        expect(preservedDraft?.displayName, 'Saved Draft Name');
      },
    );

    test(
      'Valid session launch (Case A) keeps session intact and opens Home even if profile fetch times out',
      () async {
        final authLocal = AuthLocalDataSource();
        await authLocal.saveCurrentUserId('u_launch_1');
        await authLocal.saveSelectedRole('CREATOR', userId: 'u_launch_1');

        final profileHttp = MockClient((req) async {
          if (req.url.path.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_launch_1',
                'roles': ['CREATOR'],
              }),
              200,
            );
          }
          return http.Response('{"error":"upstream timeout"}', 504);
        });
        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(profileRepo);

        final authHttp = MockClient(
          (_) async => http.Response(
            jsonEncode({
              'user': {
                'id': 'u_launch_1',
                'roles': ['CREATOR'],
              },
            }),
            200,
          ),
        );
        final authRepo = AuthRepositoryImpl(
          dataSource: _FakeSessionRemote(
            httpClient: authHttp,
            token: 'valid_jwt',
          ),
          localDataSource: authLocal,
        );

        final controller = AuthBootstrapController();
        final res = await controller.bootstrap(
          authRepository: authRepo,
          customToken: 'valid_jwt',
          isAppLaunch: true,
        );

        expect(res.outcome, AuthBootstrapOutcome.readyDashboard);
        expect(await authLocal.getAuthoritativeBackendUserId(), 'u_launch_1');
      },
    );

    testWidgets(
      'Sign-out preserves onboarding completed flag while clearing session',
      (tester) async {
        final authLocal = AuthLocalDataSource();
        await authLocal.setOnboardingCompleted(completed: true);
        await authLocal.saveCurrentUserId('u_signout_1');
        await authLocal.saveSelectedRole('CREATOR', userId: 'u_signout_1');

        final repo = AuthRepositoryImpl(
          dataSource: _FakeSessionRemote(
            httpClient: MockClient((_) async => http.Response('{}', 200)),
          ),
          localDataSource: authLocal,
        );

        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              routes: {'/login': (_) => const LoginScreen()},
              home: Builder(
                builder: (context) => ElevatedButton(
                  onPressed: () => AuthSessionCoordinator.signOutAndRedirect(
                    context,
                    authRepository: repo,
                  ),
                  child: const Text('Sign Out'),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Sign Out'));
        await tester.pumpAndSettle();

        expect(find.byType(LoginScreen), findsOneWidget);
        expect(await authLocal.hasCompletedOnboarding(), isTrue);
        expect(await authLocal.getAuthoritativeBackendUserId(), isNull);
      },
    );

    testWidgets(
      'Friendly error dialog hides raw URIs/SocketException/HTTP codes while logging redacted diagnostics once',
      (tester) async {
        final capturedLogs = <AppLogEvent>[];
        AppLogger.onTelemetry = capturedLogs.add;
        addTearDown(() => AppLogger.onTelemetry = null);

        final rawError = http.ClientException(
          'SocketException: Connection refused (OS Error: Connection refused, errno = 111), address = 127.0.0.1, port = 44634, Bearer eyJhbGciOi.test.sig',
          Uri.parse('http://127.0.0.1:3000/api/v1/auth/sync'),
        );

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: Builder(
                builder: (context) => ElevatedButton(
                  onPressed: () => AppErrorHandler.showErrorDialog(
                    context,
                    rawError,
                    uiContext: ErrorUiContext.connection,
                    operation: 'auth.sync.dialogTest',
                    onRetry: () {},
                  ),
                  child: const Text('Trigger Error'),
                ),
              ),
            ),
          ),
        );

        await tester.tap(find.text('Trigger Error'));
        await tester.pumpAndSettle();

        expect(
          find.textContaining("couldn't connect right now"),
          findsOneWidget,
        );
        expect(find.textContaining('127.0.0.1'), findsNothing);
        expect(find.textContaining('http://'), findsNothing);
        expect(find.textContaining('SocketException'), findsNothing);
        expect(find.textContaining('ClientException'), findsNothing);
        expect(find.textContaining('HTTP Status'), findsNothing);

        expect(capturedLogs.length, 1);
        expect(
          capturedLogs.first.message,
          isNot(contains('eyJhbGciOi.test.sig')),
        );
        expect(capturedLogs.first.message, contains('[REDACTED'));
      },
    );
  });

  group('Server Profile Fetch Failure vs Verified Hydration & Score Consistency', () {
    testWidgets(
      'Profile fetch error marks overview unavailable/retryable and shows Retry UI on C01 without fake 0% or 100%',
      (WidgetTester tester) async {
        final failingHttp = MockClient(
          (_) async => http.Response('{"error":"upstream down"}', 503),
        );
        final failingRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: failingHttp),
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(failingRepo);

        await tester.pumpWidget(
          MaterialApp(
            home: C01ProfileCompletionScreen(repository: failingRepo),
          ),
        );
        await tester.pumpAndSettle();

        expect(failingRepo.fetchStatus, ProfileFetchStatus.error);
        expect(find.text('Completion unavailable'), findsOneWidget);
        expect(find.text('Retry Loading Profile'), findsOneWidget);
        expect(find.text('85% completed'), findsNothing);
        expect(find.text('100% completed'), findsNothing);
      },
    );

    testWidgets(
      'Server-returned Brand, Professional, Podcaster, and Creator data hydrate forms without resetting saved fields',
      (WidgetTester tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });
        final hydratedHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_multi',
                'roles': ['CREATOR', 'PROFESSIONAL', 'BRAND', 'PODCASTER'],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response(
              jsonEncode({
                'user': {
                  'id': 'u_multi',
                  'fullName': 'Rohan Kapoor',
                  'roles': ['CREATOR'],
                },
                'creator': {
                  'tagline': 'Tech Filmmaker & Reviewer',
                  'bio': 'Detailed gadgets and desk setups.',
                  'locationCity': 'Bengaluru',
                  'locationCountry': 'IN',
                  'startingRate': 25000,
                },
                'professional': {
                  'bio': 'Color grading and DaVinci Resolve pipeline.',
                  'locationCity': 'Mumbai',
                  'headline': 'Video Editor / Motion Designer',
                  'yearsExperience': 5,
                  'equipmentList': ['DaVinci Resolve'],
                  'dayRate': 40000,
                },
                'podcaster': {
                  'podcastName': 'Silicon Desi Podcast',
                  'description': 'Deep dives into Indian tech founders.',
                  'rssFeedUrl': 'https://feeds.example.com/silicondesi',
                },
                'brand': {
                  'companyName': 'PixelCraft Labs',
                  'bio': 'Hardware accessories & creator gear.',
                  'industry': 'Consumer Tech',
                  'companySize': '11-50',
                  'websiteUrl': 'https://pixelcraft.in',
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final repo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: hydratedHttp),
        );
        await repo.reloadFromBackend();

        await tester.pumpWidget(
          MaterialApp(home: C04CreatorDetailsScreen(repository: repo)),
        );
        await tester.pumpAndSettle();
        expect(find.text('Tech Filmmaker & Reviewer'), findsOneWidget);
        expect(find.text('25000'), findsOneWidget);

        await tester.pumpWidget(
          MaterialApp(home: C05ProfessionalDetailsScreen(repository: repo)),
        );
        await tester.pumpAndSettle();
        expect(find.text('40000'), findsOneWidget);
        expect(find.text('DaVinci Resolve'), findsOneWidget);

        await tester.pumpWidget(
          MaterialApp(home: C06PodcastDetailsScreen(repository: repo)),
        );
        await tester.pumpAndSettle();
        expect(find.text('Silicon Desi Podcast'), findsOneWidget);
        expect(
          find.text('https://feeds.example.com/silicondesi'),
          findsOneWidget,
        );

        await tester.pumpWidget(
          MaterialApp(home: C07CompanyDetailsScreen(repository: repo)),
        );
        await tester.pumpAndSettle();
        expect(find.text('PixelCraft Labs'), findsOneWidget);
        expect(find.text('https://pixelcraft.in'), findsOneWidget);
      },
    );

    test(
      'Client-only drafts do not count toward authoritative backend completion score',
      () async {
        final serverHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_score_1',
                'roles': ['CREATOR'],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response(
              jsonEncode({
                'user': {'id': 'u_score_1'},
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/creator/completion')) {
            return http.Response(
              jsonEncode({
                'completionScore': 15,
                'isComplete': false,
                'completedSections': ['tagline'],
                'missingSections': [
                  'bio',
                  'location',
                  'rate',
                  'categories',
                  'skills',
                  'socialLinks',
                ],
                'sectionBreakdown': {
                  'tagline': {'completed': true, 'weight': 15},
                  'bio': {'completed': false, 'weight': 20},
                  'location': {'completed': false, 'weight': 15},
                  'rate': {'completed': false, 'weight': 15},
                  'categories': {'completed': false, 'weight': 15},
                  'skills': {'completed': false, 'weight': 10},
                  'socialLinks': {'completed': false, 'weight': 10},
                },
                'validationTips': [],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final repo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: serverHttp),
        );
        await repo.reloadFromBackend();
        await repo.saveBasicInfoDraft(
          const BasicInfoData(
            displayName: 'Unsaved Draft User',
            bio: 'Long unsaved draft bio text that is not on server yet.',
            city: 'Mumbai',
          ),
        );

        final overview = await repo.getProfileOverview(role: UserRole.creator);
        expect(overview.completionPercentage, 15);
        expect(overview.scoreSource, CompletionScoreSource.serverAuthoritative);
        expect(overview.unsyncedSections, contains('basic'));
      },
    );

    test(
      'Account switch clears in-memory state and isolates cached user profiles',
      () async {
        final local = AuthLocalDataSource();
        await local.saveCurrentUserId('account_A');
        final profileLocalA = ProfileLocalDataSource(userId: 'account_A');
        await profileLocalA.saveBasicInfo(
          const BasicInfoData(displayName: 'User A Studio', city: 'Mumbai'),
        );

        await local.clearUserSession();
        ProfileRepositoryImpl.resetForTesting();

        await local.saveCurrentUserId('account_B');
        final profileLocalB = ProfileLocalDataSource(userId: 'account_B');
        await profileLocalB.saveBasicInfo(
          const BasicInfoData(displayName: 'User B Brand', city: 'Delhi NCR'),
        );

        final basicB = await profileLocalB.getBasicInfo();
        final basicA = await profileLocalA.getBasicInfo();
        expect(basicB?.displayName, 'User B Brand');
        expect(basicA?.displayName, 'User A Studio');
      },
    );

    test(
      'Bounded retry & deduplication: transient 503 retries 3 times cleanly without marking fetched, and recovers on manual retry',
      () async {
        int meCalls = 0;
        bool failRemote = true;
        final httpClient = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_retry_1',
                'roles': ['CREATOR'],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            meCalls++;
            if (failRemote) {
              return http.Response('{"error":"temporarily unavailable"}', 503);
            }
            return http.Response(
              jsonEncode({
                'user': {'id': 'u_retry_1', 'fullName': 'Nina Roy'},
                'creator': {
                  'tagline': 'Documentary Filmmaker',
                  'bio': 'Directing short docs across Mumbai and Pune.',
                  'locationCity': 'Mumbai',
                  'startingRate': 15000,
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final repo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: httpClient),
          retryDelays: const [Duration.zero, Duration.zero],
        );

        // Concurrent getters share one bounded-retry wave (3 attempts total).
        await Future.wait([
          repo.getBasicInfo(),
          repo.getCreatorDetails(),
          repo.getProfileOverview(role: UserRole.creator),
        ]);

        expect(meCalls, 3);
        expect(repo.fetchStatus, ProfileFetchStatus.error);
        expect(repo.loadOutcome, ProfileLoadOutcome.transientError);

        // Manual retry succeeds once backend recovers.
        failRemote = false;
        await repo.reloadFromBackend();
        expect(meCalls, 4);
        expect(repo.fetchStatus, ProfileFetchStatus.loaded);
        expect(repo.loadOutcome, ProfileLoadOutcome.loaded);
        final details = await repo.getCreatorDetails();
        expect(details.tagline, 'Documentary Filmmaker');
      },
    );

    test(
      'Genuine missing profile (404 / null role profile) yields missingProfile distinct from network error',
      () async {
        final missingHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_missing_1',
                'roles': ['CREATOR'],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response('{"error":"not found"}', 404);
          }
          if (p.endsWith('/profiles/creator/completion')) {
            return http.Response('{"error":"not found"}', 404);
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final repo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: missingHttp),
          retryDelays: const [],
        );
        await repo.reloadFromBackend();

        expect(repo.fetchStatus, ProfileFetchStatus.loaded);
        expect(repo.loadOutcome, ProfileLoadOutcome.missingProfile);
        final overview = await repo.getProfileOverview(role: UserRole.creator);
        expect(overview.fetchFailed, isFalse);
        expect(overview.hasServerProfile, isFalse);
        expect(overview.isLevel1, isFalse);
      },
    );

    testWidgets(
      'Valid session with slow profile API reaches Home cleanly without flashing Login or Onboarding',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        final profileCompleter = Completer<void>();
        final profileHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_slow_1',
                'roles': ['CREATOR'],
                'firstName': 'Aarav',
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            await profileCompleter.future;
            return http.Response(
              jsonEncode({
                'user': {'id': 'u_slow_1', 'fullName': 'Aarav Mehta'},
                'creator': {
                  'tagline': 'Motion Designer',
                  'bio': 'Crafting kinetic brand stories in Bengaluru.',
                  'locationCity': 'Bengaluru',
                  'startingRate': 12000,
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/creator/completion')) {
            return http.Response(
              jsonEncode({
                'completionScore': 100,
                'isComplete': true,
                'completedSections': [
                  'tagline',
                  'bio',
                  'location',
                  'rate',
                  'categories',
                  'skills',
                  'socialLinks',
                ],
                'missingSections': [],
                'sectionBreakdown': {
                  'tagline': {'completed': true},
                  'bio': {'completed': true},
                  'location': {'completed': true},
                  'rate': {'completed': true},
                  'categories': {'completed': true},
                  'skills': {'completed': true},
                  'socialLinks': {'completed': true},
                },
                'validationTips': [],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
          retryDelays: const [],
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(profileRepo);

        final authHttp = MockClient(
          (_) async => http.Response(
            jsonEncode({
              'user': {
                'id': 'u_slow_1',
                'roles': ['CREATOR'],
              },
            }),
            200,
          ),
        );
        final authRepo = _SlowSessionAuthRepo(
          dataSource: _FakeSessionRemote(httpClient: authHttp),
          localDataSource: AuthLocalDataSource(),
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              moduleDDataSourceProvider.overrideWithValue(
                _FakeSlowDashboardDataSource(),
              ),
            ],
            child: MaterialApp(
              routes: {
                '/login': (_) => const LoginScreen(),
                '/onboarding': (_) => const OnboardingScreen(),
                '/home': (_) => const ModuleDShellScreen(),
              },
              home: SplashScreen(authRepository: authRepo),
            ),
          ),
        );

        await tester.pump(const Duration(milliseconds: 200));
        await tester.tap(find.byType(SplashScreen));
        // Advance past nonBlockingWait (500ms) while /profiles/me is still pending
        await tester.pump(const Duration(milliseconds: 650));
        await tester.pump();

        expect(find.byType(ModuleDShellScreen), findsOneWidget);
        expect(find.byType(LoginScreen), findsNothing);
        expect(find.byType(OnboardingScreen), findsNothing);

        // Complete slow profile response and confirm creator dashboard hydrates cleanly
        profileCompleter.complete();
        await tester.pumpAndSettle();

        expect(find.byType(D01CreatorHomeScreen), findsOneWidget);
        expect(find.text('Could not load your profile'), findsNothing);
      },
    );

    testWidgets(
      'Home stays usable on profile 503 with dismissible retry banner and recovers on manual Retry',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        bool failRemote = true;
        final profileHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_banner_1',
                'roles': ['CREATOR'],
                'firstName': 'Kavya',
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            if (failRemote) {
              return http.Response('{"error":"db timeout"}', 503);
            }
            return http.Response(
              jsonEncode({
                'user': {'id': 'u_banner_1', 'fullName': 'Kavya Rao'},
                'creator': {
                  'tagline': 'Audio Producer',
                  'bio': 'Producing narrative podcasts in Mumbai.',
                  'locationCity': 'Mumbai',
                  'startingRate': 20000,
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/creator/completion')) {
            return http.Response(
              jsonEncode({
                'completionScore': 100,
                'isComplete': true,
                'completedSections': [
                  'tagline',
                  'bio',
                  'location',
                  'rate',
                  'categories',
                  'skills',
                  'socialLinks',
                ],
                'missingSections': [],
                'sectionBreakdown': {
                  'tagline': {'completed': true},
                  'bio': {'completed': true},
                  'location': {'completed': true},
                  'rate': {'completed': true},
                  'categories': {'completed': true},
                  'skills': {'completed': true},
                  'socialLinks': {'completed': true},
                },
                'validationTips': [],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(jsonEncode({'state': 'notStarted'}), 200);
          }
          return http.Response(jsonEncode([]), 200);
        });

        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
          retryDelays: const [],
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(profileRepo);
        await profileRepo.reloadFromBackend();

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              moduleDDataSourceProvider.overrideWithValue(
                _FakeSlowDashboardDataSource(),
              ),
            ],
            child: const MaterialApp(home: ModuleDShellScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(ModuleDShellScreen), findsOneWidget);
        expect(find.byType(OfflineBannerWidget), findsOneWidget);
        expect(find.text('Log in with a different account'), findsNothing);
        expect(find.text('Could not load your profile'), findsNothing);

        // Dismiss the non-blocking banner cleanly
        await tester.tap(find.byIcon(Icons.close_rounded));
        await tester.pumpAndSettle();
        expect(find.byType(OfflineBannerWidget), findsNothing);

        // Recover via manual retry button on D03 unavailability card
        failRemote = false;
        await tester.tap(find.text('Retry Loading Profile'));
        await tester.pumpAndSettle();

        expect(find.byType(D01CreatorHomeScreen), findsOneWidget);
        expect(find.byType(D03EmptyHomeScreen), findsNothing);
      },
    );

    testWidgets(
      'Creator with stale local BRAND role never sees Brand checklist or Brand dashboard and 100% Creator reaches D01CreatorHomeScreen',
      (tester) async {
        tester.view.physicalSize = const Size(1080, 2400);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        await AuthLocalDataSource().saveSelectedRole('BRAND');

        final profileHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_creator_nikhil',
                'roles': ['CREATOR'],
                'firstName': 'Nikhil',
                'lastName': 'kumar',
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response(
              jsonEncode({
                'user': {'id': 'u_creator_nikhil', 'fullName': 'Nikhil kumar'},
                'creator': {
                  'tagline': 'Lifestyle & Comedy Creator',
                  'bio': 'Creating daily lifestyle and comedy reels across India.',
                  'locationCity': 'Delhi',
                  'startingRate': 15000,
                },
                'skills': [
                  {'skillId': 'sk1', 'name': 'Reels', 'proficiency': 'EXPERT'},
                ],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/creator/completion')) {
            return http.Response(
              jsonEncode({
                'completionScore': 100,
                'isComplete': true,
                'completedSections': [
                  'tagline',
                  'bio',
                  'location',
                  'rates',
                  'categories',
                  'skills',
                  'socialLinks',
                ],
                'missingSections': [],
                'sectionBreakdown': [
                  {'section': 'tagline', 'isComplete': true},
                  {'section': 'bio', 'isComplete': true},
                  {'section': 'location', 'isComplete': true},
                  {'section': 'rates', 'isComplete': true},
                  {'section': 'categories', 'isComplete': true},
                  {'section': 'skills', 'isComplete': true},
                  {'section': 'socialLinks', 'isComplete': true},
                ],
                'validationTips': [],
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(
              jsonEncode({'state': 'APPROVED', 'isVerified': true}),
              200,
            );
          }
          return http.Response(jsonEncode([]), 200);
        });

        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
          retryDelays: const [],
        );
        ProfileRepositoryImpl.setMockInstanceForTesting(profileRepo);
        await profileRepo.reloadFromBackend();

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              moduleDDataSourceProvider.overrideWithValue(
                _FakeSlowDashboardDataSource(),
              ),
            ],
            child: const MaterialApp(home: ModuleDShellScreen()),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(D01CreatorHomeScreen), findsOneWidget);
        expect(find.byType(D03EmptyHomeScreen), findsNothing);
        expect(find.text('Company details'), findsNothing);
        expect(find.text('Business verification'), findsNothing);
      },
    );

    test(
      'Verified Brand with [VERIFICATION_PENDING] bio marker remains 100% Level 1 complete across fresh login',
      () async {
        final profileHttp = MockClient((req) async {
          final p = req.url.path;
          if (p.endsWith('/users/me')) {
            return http.Response(
              jsonEncode({
                'id': 'u_brand_verified',
                'roles': ['BRAND'],
                'firstName': 'Acme',
                'lastName': 'Studios',
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/me')) {
            return http.Response(
              jsonEncode({
                'user': {'id': 'u_brand_verified', 'fullName': 'Acme Studios'},
                'brand': {
                  'companyName': 'Acme Studios Pvt Ltd',
                  'industry': 'Media & Gaming',
                  'companySize': '11-50',
                  'websiteUrl': 'https://acme.example.com',
                  'bio': '[VERIFICATION_PENDING] Acme Studios | Reg: CIN123 | Contact: Ops',
                  'isVerified': true,
                },
              }),
              200,
            );
          }
          if (p.endsWith('/profiles/verification/status')) {
            return http.Response(
              jsonEncode({'state': 'APPROVED', 'isVerified': true}),
              200,
            );
          }
          return http.Response(jsonEncode([]), 200);
        });

        final profileRepo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: profileHttp),
          retryDelays: const [],
        );
        await profileRepo.reloadFromBackend();

        final overview = await profileRepo.getProfileOverview(
          role: UserRole.brand,
        );
        expect(overview.isLevel1, isTrue);
        expect(overview.isLevel2, isTrue);
        expect(overview.completionPercentage, 100);
      },
    );

    testWidgets(
      'Incomplete Brand on D03EmptyHomeScreen renders Brand onboarding copy instead of Creator copy',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            home: D03EmptyHomeScreen(
              displayName: 'Acme Labs',
              roleKey: 'BRAND',
              completionPercentage: 0,
              onContinueProfileSetup: () {},
              onExploreDiscovery: () {},
            ),
          ),
        );

        expect(
          find.text('Finish company setup to publish briefs and hire creators'),
          findsOneWidget,
        );
        expect(find.text('Verified Creators'), findsOneWidget);
        expect(find.text('Escrow Protection'), findsOneWidget);
        expect(find.text('Personalized briefs unlock as your setup progresses'), findsNothing);
      },
    );
  });
}

class _SlowSessionAuthRepo extends AuthRepositoryImpl {
  _SlowSessionAuthRepo({
    required super.dataSource,
    required super.localDataSource,
  });

  @override
  bool get isAuthenticated => true;
}

class _FakeSlowDashboardDataSource extends ModuleDRemoteDataSource {
  @override
  Future<Map<String, dynamic>> getHomeDashboard({
    String? role,
    String? userId,
  }) async {
    return {
      'role': role ?? 'CREATOR',
      'completionPercentage': 100,
      'greeting': 'Welcome back',
      'stats': {'profileViews': 12, 'rating': 4.8, 'openBriefsCount': 3},
      'recommendedProfiles': [],
      'nearbyOpportunities': [],
    };
  }
}
