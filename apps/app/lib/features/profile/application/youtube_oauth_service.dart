import 'dart:async';
import 'dart:io';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:url_launcher/url_launcher.dart';
import '../../../core/errors/app_error_handler.dart';
import '../../../core/logging/app_logger.dart';
import '../data/datasources/profile_remote_datasource.dart';
import '../domain/entities/profile_entities.dart';
import '../domain/repositories/profile_repository.dart';

enum YouTubeOAuthStep {
  starting,
  openingBrowser,
  awaitingCallback,
  verifyingWithServer,
  completed,
  failed,
  cancelled,
}

enum YouTubeOAuthErrorKind {
  cancelled,
  permissionDenied,
  invalidState,
  conflict,
  notConfigured,
  networkUnavailable,
  providerError,
}

class YouTubeOAuthOutcome {
  final bool isSuccess;
  final SocialPlatformAccount? account;
  final YouTubeOAuthErrorKind? errorKind;
  final String? message;

  const YouTubeOAuthOutcome._({
    required this.isSuccess,
    this.account,
    this.errorKind,
    this.message,
  });

  factory YouTubeOAuthOutcome.success(SocialPlatformAccount account) =>
      YouTubeOAuthOutcome._(isSuccess: true, account: account);

  factory YouTubeOAuthOutcome.failure({
    required YouTubeOAuthErrorKind kind,
    required String message,
  }) => YouTubeOAuthOutcome._(
    isSuccess: false,
    errorKind: kind,
    message: message,
  );
}

typedef OAuthUrlLauncherFn = Future<bool> Function(Uri url);

abstract class OAuthCallbackSession {
  String? get redirectUri;
  Future<Uri> waitForCallback({Duration timeout});
  Future<void> close();
}

class LoopbackOAuthCallbackSession implements OAuthCallbackSession {
  final HttpServer _server;
  @override
  final String redirectUri;
  final Completer<Uri> _completer = Completer<Uri>();
  bool _hasWaiter = false;
  bool _closed = false;

  LoopbackOAuthCallbackSession._(this._server)
    : redirectUri = 'http://127.0.0.1:${_server.port}/oauth/callback' {
    _listen();
  }

  static Future<LoopbackOAuthCallbackSession> start({int port = 0}) async {
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, port);
    return LoopbackOAuthCallbackSession._(server);
  }

  void _listen() {
    _server.listen(
      (HttpRequest request) async {
        final uri = request.requestedUri;
        if (uri.path == '/favicon.ico') {
          request.response.statusCode = HttpStatus.notFound;
          await request.response.close();
          return;
        }

        final hasError = uri.queryParameters.containsKey('error');
        request.response
          ..statusCode = HttpStatus.ok
          ..headers.contentType = ContentType.html
          ..write(
            hasError
                ? '<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1">'
                      '<body style="font-family:sans-serif;text-align:center;padding:48px 24px;background:#FAF6EE;color:#14110F;">'
                      '<h2>YouTube Connection Cancelled</h2>'
                      '<p>Returning to CreatorPeep...</p>'
                      '<p style="margin-top:24px;"><a href="creatorconnect://youtube-callback" '
                      'style="display:inline-block;padding:14px 28px;background:#F7C948;color:#14110F;font-weight:700;text-decoration:none;border-radius:999px;">Return to CreatorPeep</a></p>'
                      '<script>setTimeout(function(){window.location.replace("creatorconnect://youtube-callback");},150);setTimeout(function(){try{window.close();}catch(e){}},400);</script></body></html>'
                : '<!doctype html><html><meta name="viewport" content="width=device-width,initial-scale=1">'
                      '<body style="font-family:sans-serif;text-align:center;padding:48px 24px;background:#FAF6EE;color:#14110F;">'
                      '<h2>Authorization Received</h2>'
                      '<p>Returning to CreatorPeep to verify your YouTube channel...</p>'
                      '<p style="margin-top:24px;"><a href="creatorconnect://youtube-callback" '
                      'style="display:inline-block;padding:14px 28px;background:#F7C948;color:#14110F;font-weight:700;text-decoration:none;border-radius:999px;">Return to CreatorPeep</a></p>'
                      '<script>setTimeout(function(){window.location.replace("creatorconnect://youtube-callback");},150);setTimeout(function(){try{window.close();}catch(e){}},400);</script></body></html>',
          );
        await request.response.close();

        if (!_completer.isCompleted) {
          _completer.complete(uri);
        }
        await close();
      },
      onError: (Object error, StackTrace st) {
        if (!_completer.isCompleted) {
          _completer.completeError(error, st);
        }
      },
    );
  }

  @override
  Future<Uri> waitForCallback({Duration timeout = const Duration(minutes: 5)}) {
    _hasWaiter = true;
    return _completer.future.timeout(timeout);
  }

  @override
  Future<void> close() async {
    if (_closed) return;
    _closed = true;
    if (_hasWaiter && !_completer.isCompleted) {
      _completer.completeError(const _OAuthCancelledException());
    }
    try {
      await _server.close(force: true);
    } catch (_) {}
  }
}

class ConfiguredUriOAuthCallbackSession implements OAuthCallbackSession {
  @override
  final String redirectUri;
  final Stream<Uri> _callbackStream;
  final Completer<Uri> _completer = Completer<Uri>();
  StreamSubscription<Uri>? _sub;
  bool _hasWaiter = false;
  bool _closed = false;

  ConfiguredUriOAuthCallbackSession({
    required this.redirectUri,
    required Stream<Uri> callbackStream,
  }) : _callbackStream = callbackStream {
    _sub = _callbackStream.listen((uri) {
      if (!_completer.isCompleted) {
        _completer.complete(uri);
      }
    });
  }

  @override
  Future<Uri> waitForCallback({Duration timeout = const Duration(minutes: 5)}) {
    _hasWaiter = true;
    return _completer.future.timeout(timeout);
  }

  @override
  Future<void> close() async {
    if (_closed) return;
    _closed = true;
    await _sub?.cancel();
    if (_hasWaiter && !_completer.isCompleted) {
      _completer.completeError(const _OAuthCancelledException());
    }
  }
}

class _OAuthCancelledException implements Exception {
  const _OAuthCancelledException();
}

/// Manages a single-flight, state-validated YouTube OAuth 2.0 connection attempt.
class YouTubeOAuthService {
  static bool _globalInFlight = false;
  static final StreamController<Uri> _deepLinkCallbackController =
      StreamController<Uri>.broadcast();

  static void deliverDeepLinkCallback(Uri uri) {
    if (!_deepLinkCallbackController.isClosed) {
      _deepLinkCallbackController.add(uri);
    }
  }

  static void resetInFlightForTesting() {
    _globalInFlight = false;
  }

  final ProfileRepository _repository;
  final OAuthUrlLauncherFn _launchUrl;
  final Future<OAuthCallbackSession> Function()? _sessionFactory;
  final Duration _callbackTimeout;

  OAuthCallbackSession? _activeSession;
  String? _expectedState;
  bool _cancelled = false;

  YouTubeOAuthService({
    required ProfileRepository repository,
    OAuthUrlLauncherFn? urlLauncher,
    Future<OAuthCallbackSession> Function()? sessionFactory,
    Duration callbackTimeout = const Duration(minutes: 5),
  }) : _repository = repository,
       _launchUrl = urlLauncher ?? _defaultLaunchUrl,
       _sessionFactory = sessionFactory,
       _callbackTimeout = callbackTimeout;

  static Future<bool> _defaultLaunchUrl(Uri url) async {
    if (!kIsWeb && (Platform.isAndroid || Platform.isIOS)) {
      final openedInApp = await launchUrl(
        url,
        mode: LaunchMode.inAppBrowserView,
      );
      if (openedInApp) return true;
    }
    return launchUrl(url, mode: LaunchMode.externalApplication);
  }

  bool get isCancelled => _cancelled;
  bool get isWaitingForCallback => _activeSession != null && !_cancelled;

  Future<void> cancel() async {
    _cancelled = true;
    _expectedState = null;
    await _activeSession?.close();
    _activeSession = null;
  }

  Future<YouTubeOAuthOutcome> execute({
    required void Function(YouTubeOAuthStep step) onStep,
  }) async {
    if (_globalInFlight) {
      return YouTubeOAuthOutcome.failure(
        kind: YouTubeOAuthErrorKind.cancelled,
        message: 'A YouTube connection is already in progress.',
      );
    }

    _globalInFlight = true;
    _cancelled = false;
    _expectedState = null;

    try {
      onStep(YouTubeOAuthStep.starting);

      const configuredRedirect = String.fromEnvironment(
        'YOUTUBE_OAUTH_REDIRECT_URI',
        defaultValue: '',
      );

      final OAuthCallbackSession session;
      if (_sessionFactory != null) {
        session = await _sessionFactory();
      } else if (configuredRedirect.trim().isNotEmpty) {
        session = ConfiguredUriOAuthCallbackSession(
          redirectUri: configuredRedirect.trim(),
          callbackStream: _deepLinkCallbackController.stream,
        );
      } else if (!kIsWeb) {
        const configuredLoopbackPort = int.fromEnvironment(
          'YOUTUBE_OAUTH_LOOPBACK_PORT',
          defaultValue: 0,
        );
        session = await LoopbackOAuthCallbackSession.start(
          port: configuredLoopbackPort,
        );
      } else {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.notConfigured,
          message:
              'YouTube OAuth redirect URI is not configured for this build.',
        );
      }
      _activeSession = session;

      if (_cancelled) {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.cancelled,
          message: 'YouTube connection was cancelled.',
        );
      }

      final initiation = await _repository.initiateYouTubeOAuth(
        redirectUri: session.redirectUri,
      );
      _expectedState = initiation.state;

      if (_cancelled) {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.cancelled,
          message: 'YouTube connection was cancelled.',
        );
      }

      final authUri = Uri.tryParse(initiation.authorizationUrl);
      if (authUri == null || !authUri.hasScheme) {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.providerError,
          message: 'Could not open Google authorization right now.',
        );
      }

      onStep(YouTubeOAuthStep.openingBrowser);
      final launched = await _launchUrl(authUri);
      if (!launched) {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.providerError,
          message: 'Could not open your browser for Google sign-in.',
        );
      }

      onStep(YouTubeOAuthStep.awaitingCallback);
      final Uri callbackUri;
      try {
        callbackUri = await session.waitForCallback(timeout: _callbackTimeout);
      } on _OAuthCancelledException {
        onStep(YouTubeOAuthStep.cancelled);
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.cancelled,
          message: 'YouTube connection was cancelled.',
        );
      } on TimeoutException {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.cancelled,
          message: 'YouTube authorization timed out before finishing.',
        );
      } finally {
        _activeSession = null;
        if (_sessionFactory == null &&
            !kIsWeb &&
            (Platform.isAndroid || Platform.isIOS)) {
          try {
            await closeInAppWebView();
          } catch (_) {}
        }
      }

      if (_cancelled) {
        onStep(YouTubeOAuthStep.cancelled);
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.cancelled,
          message: 'YouTube connection was cancelled.',
        );
      }

      final qp = callbackUri.queryParameters;
      final oauthError = qp['error']?.trim();
      if (oauthError != null && oauthError.isNotEmpty) {
        final lowerErr = oauthError.toLowerCase();
        if (lowerErr == 'access_denied' || lowerErr == 'consent_required') {
          return YouTubeOAuthOutcome.failure(
            kind: YouTubeOAuthErrorKind.permissionDenied,
            message:
                'YouTube permission was denied. Approve read-only channel access to connect.',
          );
        }
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.providerError,
          message: 'Google did not authorize your YouTube channel.',
        );
      }

      final returnedState = qp['state']?.trim();
      if (returnedState == null ||
          returnedState.isEmpty ||
          _expectedState == null ||
          returnedState != _expectedState) {
        AppLogger.logError(
          'youtube.oauth.stateMismatch',
          'Rejected YouTube OAuth callback with missing or mismatched state',
        );
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.invalidState,
          message:
              'Security check failed for the YouTube sign-in response. Please try again.',
        );
      }

      final code = qp['code']?.trim();
      if (code == null || code.isEmpty) {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.providerError,
          message: 'No authorization code was returned by Google.',
        );
      }

      onStep(YouTubeOAuthStep.verifyingWithServer);
      final verifiedAccount = await _repository.completeYouTubeOAuth(
        code: code,
        state: returnedState,
        redirectUri: session.redirectUri,
      );

      onStep(YouTubeOAuthStep.completed);
      return YouTubeOAuthOutcome.success(verifiedAccount);
    } on ProfileRemoteException catch (e, st) {
      AppLogger.logError(
        'youtube.oauth',
        e,
        stackTrace: st,
        statusCode: e.statusCode,
        errorCode: e.code,
      );
      onStep(YouTubeOAuthStep.failed);
      if (e.statusCode == 409) {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.conflict,
          message: AppErrorHandler.isSafeUserText(e.message)
              ? e.message
              : 'This YouTube channel is already connected to another account.',
        );
      }
      if (e.statusCode == 404 ||
          e.statusCode == 503 ||
          e.code == 'YOUTUBE_OAUTH_NOT_CONFIGURED' ||
          e.code == 'SOCIAL_ENCRYPTION_KEY_MISSING') {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.notConfigured,
          message:
              'YouTube authorization is temporarily unavailable on the server. Try again later.',
        );
      }
      if (e.isNetworkError || (e.statusCode != null && e.statusCode! >= 500)) {
        return YouTubeOAuthOutcome.failure(
          kind: YouTubeOAuthErrorKind.networkUnavailable,
          message: "We couldn't connect right now. Please try again.",
        );
      }
      return YouTubeOAuthOutcome.failure(
        kind: YouTubeOAuthErrorKind.providerError,
        message: AppErrorHandler.isSafeUserText(e.message)
            ? e.message
            : 'Could not verify your YouTube channel. Make sure your Google account owns a YouTube channel.',
      );
    } catch (e, st) {
      AppLogger.logError('youtube.oauth', e, stackTrace: st);
      onStep(YouTubeOAuthStep.failed);
      return YouTubeOAuthOutcome.failure(
        kind: YouTubeOAuthErrorKind.networkUnavailable,
        message: AppErrorHandler.friendlyMessage(
          e,
          context: ErrorUiContext.connection,
          operation: 'youtube.oauth',
          log: false,
        ),
      );
    } finally {
      _expectedState = null;
      await _activeSession?.close();
      _activeSession = null;
      _globalInFlight = false;
    }
  }
}
