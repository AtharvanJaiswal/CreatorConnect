import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:creatorconnect/main.dart';
import 'package:creatorconnect/features/profile/application/youtube_oauth_service.dart';
import 'package:creatorconnect/features/profile/data/datasources/profile_local_datasource.dart';
import 'package:creatorconnect/features/profile/data/datasources/profile_remote_datasource.dart';
import 'package:creatorconnect/features/profile/data/repositories/profile_repository_impl.dart';
import 'package:creatorconnect/features/profile/domain/entities/profile_entities.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c08_social_accounts_screen.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c09_connecting_social_screen.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c10_social_account_detail_screen.dart';
import 'package:creatorconnect/features/profile/presentation/screens/c11_connection_error_screen.dart';

class _FakeOAuthCallbackSession implements OAuthCallbackSession {
  @override
  final String redirectUri = 'http://127.0.0.1:43210/oauth/callback';
  final Completer<Uri> _completer = Completer<Uri>();
  bool _hasWaiter = false;
  bool closed = false;

  _FakeOAuthCallbackSession();

  void completeWith(Uri uri) {
    if (!_completer.isCompleted) {
      _completer.complete(uri);
    }
  }

  @override
  Future<Uri> waitForCallback({Duration timeout = const Duration(minutes: 5)}) {
    _hasWaiter = true;
    return _completer.future.timeout(timeout);
  }

  @override
  Future<void> close() async {
    closed = true;
    if (_hasWaiter && !_completer.isCompleted) {
      _completer.completeError(TimeoutException('Session closed'));
    }
  }
}

Map<String, dynamic> _youtubeAccountPayload({
  String id = 'sa-yt-1',
  String handle = '@priyacodes',
  String displayName = 'Priya Codes',
  String profileUrl = 'https://www.youtube.com/channel/UC_PRIYA_123',
  int followersCount = 12400,
  int mediaCount = 87,
  int? viewCount = 450123,
  String verificationStatus = 'VERIFIED',
  String? lastSyncedAt = '2026-12-10T10:30:00.000Z',
}) {
  return {
    'id': id,
    'platform': 'YOUTUBE',
    'platformUserId': 'UC_PRIYA_123',
    'displayName': displayName,
    'handle': handle,
    'profileUrl': profileUrl,
    'avatarUrl': null,
    'followersCount': followersCount,
    'mediaCount': mediaCount,
    'viewCount': viewCount,
    'verificationMethod': 'OAUTH',
    'verificationStatus': verificationStatus,
    'rejectionReason': null,
    'lastSyncedAt': lastSyncedAt,
    'tokenExpiresAt': DateTime.now()
        .toUtc()
        .add(const Duration(hours: 1))
        .toIso8601String(),
    'hasOAuthToken': true,
    'verifiedAt': '2026-12-10T10:30:00.000Z',
    'createdAt': '2026-12-10T10:30:00.000Z',
    'updatedAt': '2026-12-10T10:30:00.000Z',
  };
}

class _BackendHarness {
  List<Map<String, dynamic>> accounts = [];
  List<String> creatorSocialLinks = [];
  String lastState = 'state-yt-123';
  int initiateCalls = 0;
  int callbackCalls = 0;
  int getVerificationsCalls = 0;
  int deleteCalls = 0;
  String? lastInitiatedRedirectUri;
  Map<String, dynamic>? lastCallbackBody;
  int initiateStatusCode = 200;
  String? initiateErrorCode;
  int callbackStatusCode = 200;
  String? callbackErrorCode;
  String? callbackErrorMessage;
  int deleteStatusCode = 200;
  bool throwOnCallback = false;

  ProfileRepositoryImpl createRepository() {
    final client = MockClient((request) async {
      final path = request.url.path;
      if (path.endsWith('/profiles/me')) {
        return http.Response(
          jsonEncode({
            'user': {'id': 'user-1', 'email': 'priya@example.com'},
            'creator': {
              'socialLinks': creatorSocialLinks,
              'isVerified': accounts.any(
                (a) => a['verificationStatus'] == 'VERIFIED',
              ),
            },
            'brand': null,
            'professional': null,
            'podcaster': null,
          }),
          200,
        );
      }
      if (path.endsWith('/social-verifications')) {
        getVerificationsCalls++;
        return http.Response(
          jsonEncode({
            'accounts': accounts,
            'verifications': const [],
            'isCreatorVerified': accounts.any(
              (a) => a['verificationStatus'] == 'VERIFIED',
            ),
          }),
          200,
        );
      }
      if (path.endsWith('/social-verifications/oauth/initiate')) {
        initiateCalls++;
        final body = request.body.isEmpty
            ? <String, dynamic>{}
            : jsonDecode(request.body) as Map<String, dynamic>;
        lastInitiatedRedirectUri = body['redirectUri'] as String?;
        if (initiateStatusCode != 200) {
          return http.Response(
            jsonEncode({
              'code': initiateErrorCode ?? 'YOUTUBE_OAUTH_NOT_CONFIGURED',
              'message': 'YouTube OAuth is not configured on this server.',
            }),
            initiateStatusCode,
          );
        }
        return http.Response(
          jsonEncode({
            'platform': 'YOUTUBE',
            'authorizationUrl':
                'https://accounts.google.com/o/oauth2/v2/auth?state=$lastState&scope=https://www.googleapis.com/auth/youtube.readonly',
            'state': lastState,
            'expiresInSeconds': 600,
          }),
          200,
        );
      }
      if (path.endsWith('/social-verifications/oauth/callback')) {
        callbackCalls++;
        if (throwOnCallback) {
          throw Exception('SocketException: Failed host lookup');
        }
        lastCallbackBody = request.body.isEmpty
            ? <String, dynamic>{}
            : jsonDecode(request.body) as Map<String, dynamic>;
        if (callbackStatusCode != 200) {
          return http.Response(
            jsonEncode({
              'code': callbackErrorCode ?? 'CONFLICT',
              'message':
                  callbackErrorMessage ??
                  'This YouTube channel is already connected to another CreatorConnect account.',
            }),
            callbackStatusCode,
          );
        }
        final created = _youtubeAccountPayload();
        accounts = [created];
        return http.Response(
          jsonEncode({
            'account': created,
            'verification': {
              'id': 'sv-1',
              'platform': 'YOUTUBE',
              'status': 'VERIFIED',
              'method': 'OAUTH',
              'requestedAt': '2026-12-10T10:30:00.000Z',
            },
            'isCreatorVerified': true,
            'message': 'YouTube channel connected and verified.',
          }),
          200,
        );
      }
      if (request.method == 'DELETE' &&
          path.contains('/social-verifications/')) {
        deleteCalls++;
        if (deleteStatusCode != 200) {
          return http.Response(
            jsonEncode({
              'code': 'INTERNAL_ERROR',
              'message': 'Failed to disconnect account',
            }),
            deleteStatusCode,
          );
        }
        final id = path.split('/').last;
        accounts = accounts.where((a) => a['id'] != id).toList();
        return http.Response(
          jsonEncode({'disconnected': true, 'isCreatorVerified': false}),
          200,
        );
      }
      if (path.contains('/discovery/categories') ||
          path.contains('/discovery/skills')) {
        return http.Response(jsonEncode(const []), 200);
      }
      return http.Response(jsonEncode({'status': 'ok'}), 200);
    });

    final remoteDs = ProfileRemoteDataSource(httpClient: client);
    return ProfileRepositoryImpl(remoteDataSource: remoteDs);
  }
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    ProfileRepositoryImpl.resetForTesting();
    YouTubeOAuthService.resetInFlightForTesting();
  });

  group('YouTube OAuth End-to-End Flow', () {
    testWidgets(
      '1 & 2. Connect launches backend authorizationUrl without manual handle prompt and sets Connected only after backend confirmation',
      (tester) async {
        final harness = _BackendHarness();
        final repo = harness.createRepository();
        ProfileRepositoryImpl.setMockInstanceForTesting(repo);

        final session = _FakeOAuthCallbackSession();
        Uri? launchedUrl;
        final service = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => session,
          urlLauncher: (uri) async {
            launchedUrl = uri;
            return true;
          },
        );

        await tester.pumpWidget(
          MaterialApp(
            home: C08SocialAccountsScreen(repository: repo),
            onGenerateRoute: (settings) {
              if (settings.name == '/profile/connecting-social') {
                final args = settings.arguments as Map?;
                return MaterialPageRoute(
                  builder: (_) => C09ConnectingSocialScreen(
                    platform: args?['platform'] as String? ?? 'YouTube',
                    handle: args?['handle'] as String?,
                    repository: repo,
                    oauthService: service,
                  ),
                );
              }
              if (settings.name == '/profile/connection-error') {
                final args = settings.arguments as Map?;
                return MaterialPageRoute(
                  builder: (_) => C11ConnectionErrorScreen(
                    platform: args?['platform'] as String? ?? 'YouTube',
                    errorReason: args?['errorMessage'] as String?,
                    errorKind: args?['errorKind'] as String?,
                  ),
                );
              }
              return null;
            },
          ),
        );
        await tester.pumpAndSettle();

        final youtubeConnectBtn = find.descendant(
          of: find.ancestor(
            of: find.text('YouTube'),
            matching: find.byType(Container),
          ),
          matching: find.text('Connect'),
        );
        expect(youtubeConnectBtn, findsWidgets);

        await tester.tap(youtubeConnectBtn.first);
        await tester.pumpAndSettle();

        // Permission explainer sheet opens — never a manual @handle dialog.
        expect(find.text('Enter YouTube handle'), findsNothing);
        expect(find.text('Connecting with YouTube'), findsOneWidget);

        final continueYtBtn = find.text('Continue to YouTube');
        await tester.ensureVisible(continueYtBtn);
        await tester.pumpAndSettle();
        await tester.tap(continueYtBtn);
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 50));

        expect(harness.initiateCalls, 1);
        expect(harness.lastInitiatedRedirectUri, session.redirectUri);
        expect(
          launchedUrl.toString(),
          startsWith('https://accounts.google.com/o/oauth2/v2/auth'),
        );
        expect(harness.callbackCalls, 0);

        // Deliver valid provider callback with matching state.
        session.completeWith(
          Uri.parse(
            'http://127.0.0.1:43210/oauth/callback?code=auth-code-999&state=state-yt-123',
          ),
        );
        await tester.pumpAndSettle();

        expect(harness.callbackCalls, 1);
        expect(harness.lastCallbackBody?['code'], 'auth-code-999');
        expect(harness.lastCallbackBody?['state'], 'state-yt-123');
        expect(harness.getVerificationsCalls, greaterThanOrEqualTo(1));

        // C09 shows confirmed channel details before Done returns to C08.
        expect(find.textContaining('@priyacodes'), findsOneWidget);
        expect(find.text('Done'), findsOneWidget);
        await tester.tap(find.text('Done'));
        await tester.pumpAndSettle();

        // C08 now shows verified channel handle & Verified badge from backend.
        expect(find.textContaining('@priyacodes'), findsOneWidget);
        expect(find.text('Verified'), findsWidgets);
      },
    );

    test(
      '3. Cancelled consent (access_denied) leaves YouTube Not connected',
      () async {
        final harness = _BackendHarness();
        final repo = harness.createRepository();
        final session = _FakeOAuthCallbackSession();

        final service = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => session,
          urlLauncher: (_) async {
            session.completeWith(
              Uri.parse(
                'http://127.0.0.1:43210/oauth/callback?error=access_denied&state=state-yt-123',
              ),
            );
            return true;
          },
        );

        final outcome = await service.execute(onStep: (_) {});
        expect(outcome.isSuccess, isFalse);
        expect(outcome.errorKind, YouTubeOAuthErrorKind.permissionDenied);
        expect(harness.callbackCalls, 0);

        final accounts = await repo.getSocialAccounts();
        final yt = accounts.firstWhere((a) => a.platform == 'YouTube');
        expect(yt.status, SocialPlatformStatus.notConnected);
      },
    );

    test(
      '4. Invalid or mismatched state is rejected and never connects account',
      () async {
        final harness = _BackendHarness();
        final repo = harness.createRepository();
        final session = _FakeOAuthCallbackSession();

        final service = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => session,
          urlLauncher: (_) async {
            session.completeWith(
              Uri.parse(
                'http://127.0.0.1:43210/oauth/callback?code=code-1&state=tampered-state',
              ),
            );
            return true;
          },
        );

        final outcome = await service.execute(onStep: (_) {});
        expect(outcome.isSuccess, isFalse);
        expect(outcome.errorKind, YouTubeOAuthErrorKind.invalidState);
        expect(harness.callbackCalls, 0);

        final accounts = await repo.getSocialAccounts();
        final yt = accounts.firstWhere((a) => a.platform == 'YouTube');
        expect(yt.status, SocialPlatformStatus.notConnected);
      },
    );

    test(
      '5. Backend 409 conflict & 503 unconfigured errors map to recoverable errors without success state',
      () async {
        final harness = _BackendHarness()
          ..callbackStatusCode = 409
          ..callbackErrorCode = 'CONFLICT'
          ..callbackErrorMessage =
              'This YouTube channel is already connected to another CreatorConnect account.';
        final repo = harness.createRepository();
        final session = _FakeOAuthCallbackSession();

        final service = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => session,
          urlLauncher: (_) async {
            session.completeWith(
              Uri.parse(
                'http://127.0.0.1:43210/oauth/callback?code=code-1&state=state-yt-123',
              ),
            );
            return true;
          },
        );

        final conflictOutcome = await service.execute(onStep: (_) {});
        expect(conflictOutcome.isSuccess, isFalse);
        expect(conflictOutcome.errorKind, YouTubeOAuthErrorKind.conflict);

        harness.initiateStatusCode = 503;
        final session2 = _FakeOAuthCallbackSession();
        final service2 = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => session2,
          urlLauncher: (_) async => true,
        );
        final unconfiguredOutcome = await service2.execute(onStep: (_) {});
        expect(unconfiguredOutcome.isSuccess, isFalse);
        expect(
          unconfiguredOutcome.errorKind,
          YouTubeOAuthErrorKind.notConfigured,
        );

        harness.initiateStatusCode = 404;
        final service3 = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => _FakeOAuthCallbackSession(),
          urlLauncher: (_) async => true,
        );
        final routeMissingOutcome = await service3.execute(onStep: (_) {});
        expect(routeMissingOutcome.isSuccess, isFalse);
        expect(
          routeMissingOutcome.errorKind,
          YouTubeOAuthErrorKind.notConfigured,
        );
        expect(routeMissingOutcome.message ?? '', isNot(contains('/api/')));
      },
    );

    test(
      '6. App restart reloads persisted YouTube connection from backend and ignores unverified socialLinks',
      () async {
        final harness = _BackendHarness()
          ..creatorSocialLinks = ['https://youtube.com/@unverified_profile_url']
          ..accounts = const [];

        final firstLaunchRepo = harness.createRepository();
        var accounts = await firstLaunchRepo.getSocialAccounts();
        var yt = accounts.firstWhere((a) => a.platform == 'YouTube');
        // Profile URL alone must NOT pretend OAuth connection.
        expect(yt.status, SocialPlatformStatus.notConnected);
        expect(yt.isBackendConfirmed, isFalse);

        // Simulate backend persisting verified OAuth connection, then app restart.
        harness.accounts = [_youtubeAccountPayload()];
        ProfileRepositoryImpl.resetForTesting();
        final restartedRepo = harness.createRepository();

        accounts = await restartedRepo.getSocialAccounts();
        yt = accounts.firstWhere((a) => a.platform == 'YouTube');
        expect(yt.status, SocialPlatformStatus.verified);
        expect(yt.isBackendConfirmed, isTrue);
        expect(yt.handle, 'priyacodes');
        expect(yt.displayName, 'Priya Codes');
      },
    );

    test(
      '7. Disconnect uses DELETE /social-verifications/:id and preserves connected state on failure',
      () async {
        final harness = _BackendHarness()
          ..accounts = [_youtubeAccountPayload()]
          ..deleteStatusCode = 500;
        final repo = harness.createRepository();

        var accounts = await repo.getSocialAccounts();
        expect(
          accounts.firstWhere((a) => a.platform == 'YouTube').status,
          SocialPlatformStatus.verified,
        );

        await expectLater(
          repo.disconnectSocialAccount('YouTube'),
          throwsException,
        );
        expect(harness.deleteCalls, 1);

        // Failed disconnect must preserve connected state.
        accounts = await repo.getSocialAccounts();
        expect(
          accounts.firstWhere((a) => a.platform == 'YouTube').status,
          SocialPlatformStatus.verified,
        );

        // Succeed when backend confirms deletion.
        harness.deleteStatusCode = 200;
        await repo.disconnectSocialAccount('YouTube');
        expect(harness.deleteCalls, 2);

        accounts = await repo.getSocialAccounts();
        expect(
          accounts.firstWhere((a) => a.platform == 'YouTube').status,
          SocialPlatformStatus.notConnected,
        );
      },
    );

    testWidgets(
      '8. C10 displays backend metrics verbatim and keeps unavailable fields as Unavailable without placeholders',
      (tester) async {
        final harness = _BackendHarness()
          ..accounts = [
            _youtubeAccountPayload(
              followersCount: 12400,
              mediaCount: 87,
              viewCount: null,
              lastSyncedAt: '2026-12-10T10:30:00.000Z',
            ),
          ];
        final repo = harness.createRepository();
        final accounts = await repo.getSocialAccounts();
        final yt = accounts.firstWhere((a) => a.platform == 'YouTube');

        await tester.pumpWidget(
          MaterialApp(
            home: C10SocialAccountDetailScreen(account: yt, repository: repo),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text('Priya Codes'), findsOneWidget);
        expect(find.text('@priyacodes'), findsOneWidget);
        expect(find.text('12,400'), findsOneWidget);
        expect(find.text('87'), findsOneWidget);
        expect(find.text('Unavailable'), findsWidgets);

        // Must never show old hardcoded placeholder metrics or 'Verify this account' CTA.
        expect(find.text('18,450'), findsNothing);
        expect(find.text('4.8%'), findsNothing);
        expect(find.text('Just now'), findsNothing);
        expect(find.text('Delhi NCR (44%)'), findsNothing);
        expect(find.text('Verify this account'), findsNothing);
      },
    );

    test(
      '9. Repeated execute calls do not launch parallel YouTube OAuth flows',
      () async {
        final harness = _BackendHarness();
        final repo = harness.createRepository();
        final session = _FakeOAuthCallbackSession();

        final service1 = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => session,
          urlLauncher: (_) async => true,
        );
        final service2 = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => _FakeOAuthCallbackSession(),
          urlLauncher: (_) async => true,
        );

        final future1 = service1.execute(onStep: (_) {});
        await Future<void>.delayed(const Duration(milliseconds: 20));
        final outcome2 = await service2.execute(onStep: (_) {});

        expect(outcome2.isSuccess, isFalse);
        expect(harness.initiateCalls, 1);

        session.completeWith(
          Uri.parse(
            'http://127.0.0.1:43210/oauth/callback?code=c1&state=state-yt-123',
          ),
        );
        final outcome1 = await future1;
        expect(outcome1.isSuccess, isTrue);
      },
    );

    test(
      '10. Account switch clears previous user YouTube connection state',
      () async {
        final prefs = await SharedPreferences.getInstance();
        final userADs = ProfileLocalDataSource(prefs: prefs, userId: 'user-a');
        final userBDs = ProfileLocalDataSource(prefs: prefs, userId: 'user-b');

        await userADs.saveSocialAccounts([
          const SocialPlatformAccount(
            platform: 'YouTube',
            handle: 'priyacodes',
            status: SocialPlatformStatus.verified,
            isBackendConfirmed: true,
          ),
        ]);

        final userBStored = await userBDs.getSocialAccounts();
        expect(userBStored, isNull);

        // Switching users wipes in-memory cache on ProfileRepositoryImpl.resetForTesting().
        final harnessA = _BackendHarness()
          ..accounts = [_youtubeAccountPayload()];
        final repoA = harnessA.createRepository();
        expect(
          (await repoA.getSocialAccounts())
              .firstWhere((a) => a.platform == 'YouTube')
              .status,
          SocialPlatformStatus.verified,
        );

        ProfileRepositoryImpl.resetForTesting();
        final harnessB = _BackendHarness()..accounts = const [];
        final repoB = harnessB.createRepository();
        expect(
          (await repoB.getSocialAccounts())
              .firstWhere((a) => a.platform == 'YouTube')
              .status,
          SocialPlatformStatus.notConnected,
        );
      },
    );

    testWidgets(
      '11. Non-YouTube flow (Instagram) continues using existing handle entry without regression',
      (tester) async {
        final harness = _BackendHarness();
        final repo = harness.createRepository();

        await tester.pumpWidget(
          MaterialApp(
            home: C08SocialAccountsScreen(repository: repo),
            onGenerateRoute: (settings) {
              if (settings.name == '/profile/connecting-social') {
                final args = settings.arguments as Map?;
                return MaterialPageRoute(
                  builder: (_) => C09ConnectingSocialScreen(
                    platform: args?['platform'] as String? ?? 'Instagram',
                    handle: args?['handle'] as String?,
                    repository: repo,
                  ),
                );
              }
              return null;
            },
          ),
        );
        await tester.pumpAndSettle();

        final igCard = find.ancestor(
          of: find.text('Instagram'),
          matching: find.byType(Container),
        );
        final igConnect = find.descendant(
          of: igCard,
          matching: find.text('Connect'),
        );
        await tester.tap(igConnect.first);
        await tester.pumpAndSettle();

        final continueIgBtn = find.text('Continue to Instagram');
        await tester.ensureVisible(continueIgBtn);
        await tester.pumpAndSettle();
        await tester.tap(continueIgBtn);
        await tester.pumpAndSettle();

        // Instagram still prompts for handle as before.
        expect(
          find.text('Enter your Instagram username/handle to link:'),
          findsOneWidget,
        );
        expect(harness.initiateCalls, 0);
      },
    );

    test(
      '12. Internal deep-link callback URLs are consumed without resetting app navigation',
      () {
        expect(
          CreatorConnectApp.isInternalDeepLinkCallback(
            'creatorconnect://youtube-callback',
          ),
          isTrue,
        );
        expect(
          CreatorConnectApp.isInternalDeepLinkCallback('/youtube-callback'),
          isTrue,
        );
        expect(
          CreatorConnectApp.isInternalDeepLinkCallback(
            'creatorpeep://auth-callback',
          ),
          isTrue,
        );
        expect(
          CreatorConnectApp.isInternalDeepLinkCallback('/profile/completion'),
          isFalse,
        );
      },
    );

    test(
      '13. Real LoopbackOAuthCallbackSession preserves redirectUri after closing socket on callback',
      () async {
        final harness = _BackendHarness();
        final repo = harness.createRepository();

        final service = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () => LoopbackOAuthCallbackSession.start(),
          urlLauncher: (authUri) async {
            final state = authUri.queryParameters['state']!;
            final initiatedRedirect = harness.lastInitiatedRedirectUri!;
            final target = Uri.parse(initiatedRedirect);
            final sock = await Socket.connect(
              InternetAddress.loopbackIPv4,
              target.port,
            );
            sock.write(
              'GET /oauth/callback?code=real-socket-code&state=$state HTTP/1.1\r\n'
              'Host: 127.0.0.1:${target.port}\r\n'
              'Connection: close\r\n\r\n',
            );
            await sock.flush();
            await sock.drain<void>();
            await sock.close();
            return true;
          },
        );

        final outcome = await service.execute(onStep: (_) {});
        expect(outcome.isSuccess, isTrue);
        expect(outcome.account?.status, SocialPlatformStatus.verified);
        expect(harness.callbackCalls, 1);
        expect(harness.lastCallbackBody?['code'], 'real-socket-code');
        expect(
          harness.lastCallbackBody?['redirectUri'],
          harness.lastInitiatedRedirectUri,
        );
      },
    );

    test(
      '14. Transient network error right after foreground resume retries completeYouTubeOAuth and succeeds',
      () async {
        final harness = _BackendHarness()..throwOnCallback = true;
        var calls = 0;
        final client = MockClient((request) async {
          final path = request.url.path;
          if (path.endsWith('/social-verifications/oauth/initiate')) {
            return http.Response(
              jsonEncode({
                'platform': 'YOUTUBE',
                'authorizationUrl':
                    'https://accounts.google.com/o/oauth2/v2/auth?state=state-retry-1',
                'state': 'state-retry-1',
                'expiresInSeconds': 600,
              }),
              200,
            );
          }
          if (path.endsWith('/social-verifications/oauth/callback')) {
            calls++;
            if (calls == 1) {
              throw Exception('SocketException: Failed host lookup');
            }
            final created = _youtubeAccountPayload();
            harness.accounts = [created];
            return http.Response(
              jsonEncode({
                'account': created,
                'verification': {
                  'id': 'sv-1',
                  'platform': 'YOUTUBE',
                  'status': 'VERIFIED',
                  'method': 'OAUTH',
                  'requestedAt': '2026-12-10T10:30:00.000Z',
                },
                'isCreatorVerified': true,
                'message': 'YouTube channel connected and verified.',
              }),
              200,
            );
          }
          if (path.endsWith('/social-verifications')) {
            return http.Response(
              jsonEncode({
                'accounts': harness.accounts,
                'verifications': const [],
                'isCreatorVerified': harness.accounts.isNotEmpty,
              }),
              200,
            );
          }
          return http.Response(jsonEncode({'status': 'ok'}), 200);
        });
        final repo = ProfileRepositoryImpl(
          remoteDataSource: ProfileRemoteDataSource(httpClient: client),
        );
        final session = _FakeOAuthCallbackSession();
        final service = YouTubeOAuthService(
          repository: repo,
          sessionFactory: () async => session,
          urlLauncher: (_) async {
            session.completeWith(
              Uri.parse(
                'http://127.0.0.1:43210/oauth/callback?code=c-retry&state=state-retry-1',
              ),
            );
            return true;
          },
        );

        final outcome = await service.execute(onStep: (_) {});
        expect(calls, 2);
        expect(outcome.isSuccess, isTrue);
        expect(outcome.account?.status, SocialPlatformStatus.verified);
      },
    );
  });
}
