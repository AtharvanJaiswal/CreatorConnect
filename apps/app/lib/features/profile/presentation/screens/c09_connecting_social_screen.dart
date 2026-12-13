import 'dart:async';
import 'package:flutter/material.dart';
import '../../../../core/theme/app_colors.dart';
import '../../application/youtube_oauth_service.dart';
import '../../domain/entities/profile_entities.dart';
import '../../domain/repositories/profile_repository.dart';
import '../../data/repositories/profile_repository_impl.dart';

class C09ConnectingSocialScreen extends StatefulWidget {
  final ProfileRepository? repository;
  final YouTubeOAuthService? oauthService;
  final String platform;
  final String? handle;

  const C09ConnectingSocialScreen({
    super.key,
    this.repository,
    this.oauthService,
    this.platform = 'Instagram',
    this.handle,
  });

  @override
  State<C09ConnectingSocialScreen> createState() =>
      _C09ConnectingSocialScreenState();
}

class _C09ConnectingSocialScreenState extends State<C09ConnectingSocialScreen>
    with WidgetsBindingObserver {
  late final ProfileRepository _repo;
  YouTubeOAuthService? _youtubeOAuth;
  SocialPlatformAccount? _verifiedAccount;

  int _step = 0;
  bool _isSuccess = false;
  Timer? _timer;
  Timer? _resumeGraceTimer;
  bool _started = false;

  bool get _isYouTube => widget.platform.toLowerCase() == 'youtube';

  List<String> get _steps => _isYouTube
      ? const [
          'Requesting Google OAuth authorization...',
          'Sign in with Google to authorize YouTube...',
          'Confirming YouTube channel with server...',
          'Verifying persisted channel status...',
        ]
      : const [
          'Opening secure OAuth session...',
          'Verifying account permissions...',
          'Syncing audience metrics & media reach...',
          'Saving connection to CreatorPeep server...',
        ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _repo = widget.repository ?? ProfileRepositoryImpl();
    if (_isYouTube) {
      _startRealYouTubeOAuth();
    } else {
      _startNonYouTubeConnection();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        _isYouTube &&
        !_isSuccess &&
        (_youtubeOAuth?.isWaitingForCallback ?? false)) {
      _resumeGraceTimer?.cancel();
      _resumeGraceTimer = Timer(const Duration(milliseconds: 1500), () {
        if (mounted &&
            !_isSuccess &&
            (_youtubeOAuth?.isWaitingForCallback ?? false)) {
          _youtubeOAuth?.cancel();
        }
      });
    }
  }

  Future<void> _startRealYouTubeOAuth() async {
    if (_started) return;
    _started = true;
    _youtubeOAuth =
        widget.oauthService ?? YouTubeOAuthService(repository: _repo);

    final outcome = await _youtubeOAuth!.execute(
      onStep: (oauthStep) {
        if (!mounted) return;
        setState(() {
          switch (oauthStep) {
            case YouTubeOAuthStep.starting:
              _step = 0;
              break;
            case YouTubeOAuthStep.openingBrowser:
            case YouTubeOAuthStep.awaitingCallback:
              _step = 1;
              break;
            case YouTubeOAuthStep.verifyingWithServer:
              _step = 2;
              break;
            case YouTubeOAuthStep.completed:
              _step = 3;
              break;
            case YouTubeOAuthStep.failed:
            case YouTubeOAuthStep.cancelled:
              break;
          }
        });
      },
    );

    if (!mounted) return;
    if (outcome.isSuccess && outcome.account != null) {
      setState(() {
        _verifiedAccount = outcome.account;
        _isSuccess = true;
      });
      return;
    }

    if (outcome.errorKind == YouTubeOAuthErrorKind.cancelled) {
      Navigator.pop(context, false);
      return;
    }

    Navigator.pushReplacementNamed(
      context,
      '/profile/connection-error',
      arguments: {
        'platform': widget.platform,
        'errorKind': outcome.errorKind?.name,
        'errorMessage': outcome.message,
      },
    );
  }

  void _startNonYouTubeConnection() {
    if (_started) return;
    _started = true;
    final targetHandle =
        (widget.handle != null && widget.handle!.trim().isNotEmpty)
        ? widget.handle!.trim()
        : 'creator.handle';
    _timer = Timer.periodic(const Duration(milliseconds: 700), (t) async {
      if (!mounted) return;
      if (_step < _steps.length - 1) {
        setState(() => _step++);
      } else {
        t.cancel();
        try {
          await _repo.connectSocialAccount(widget.platform, targetHandle);
          if (mounted) {
            setState(() => _isSuccess = true);
          }
        } catch (_) {
          if (mounted) {
            Navigator.pushReplacementNamed(
              context,
              '/profile/connection-error',
              arguments: {'platform': widget.platform, 'handle': targetHandle},
            );
          }
        }
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    _resumeGraceTimer?.cancel();
    _youtubeOAuth?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final connectedTitle = _verifiedAccount?.displayName?.isNotEmpty == true
        ? '${_verifiedAccount!.displayName} Connected!'
        : '${widget.platform} Connected!';
    final resolvedHandle = _verifiedAccount?.handle ?? widget.handle;
    final subtitle = _isSuccess
        ? (resolvedHandle != null && resolvedHandle.isNotEmpty
              ? 'Verified @$resolvedHandle on CreatorPeep'
              : 'Verified with CreatorPeep server')
        : (_isYouTube
              ? 'Complete sign-in with your Google account in the browser.'
              : 'Please wait while we establish a secure read-only handshake.');

    return Scaffold(
      backgroundColor: AppColors.backgroundWarm,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Spacer(),
              Container(
                width: 88,
                height: 88,
                decoration: BoxDecoration(
                  color: _isSuccess
                      ? const Color(0xFFE8F5E9)
                      : const Color(0xFFFFF3CD),
                  shape: BoxShape.circle,
                  border: Border.all(
                    color: _isSuccess
                        ? const Color(0xFF2E7D32)
                        : AppColors.primary,
                    width: 3,
                  ),
                ),
                child: Icon(
                  _isSuccess ? Icons.check_circle_rounded : Icons.sync_rounded,
                  size: 44,
                  color: _isSuccess
                      ? const Color(0xFF2E7D32)
                      : AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 24),
              Text(
                _isSuccess
                    ? connectedTitle
                    : 'Connecting to ${widget.platform}',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontFamily: 'Archivo',
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                subtitle,
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 14,
                  color: AppColors.textSecondary,
                ),
              ),
              const SizedBox(height: 36),
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: AppColors.surfacePure,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.borderLight),
                ),
                child: Column(
                  children: List.generate(_steps.length, (index) {
                    final isDone = _isSuccess || _step > index;
                    final isCurrent = !_isSuccess && _step == index;

                    return Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Row(
                        children: [
                          if (isDone)
                            const Icon(
                              Icons.check_circle_rounded,
                              color: Color(0xFF2E7D32),
                              size: 20,
                            )
                          else if (isCurrent)
                            const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.primary,
                              ),
                            )
                          else
                            const Icon(
                              Icons.radio_button_unchecked,
                              color: AppColors.textTertiary,
                              size: 20,
                            ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Text(
                              _steps[index],
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: isCurrent
                                    ? FontWeight.w700
                                    : FontWeight.w500,
                                color: isDone || isCurrent
                                    ? AppColors.textPrimary
                                    : AppColors.textSecondary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    );
                  }),
                ),
              ),
              const Spacer(),
              if (_isSuccess)
                SizedBox(
                  width: double.infinity,
                  height: 52,
                  child: ElevatedButton(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppColors.primary,
                      elevation: 0,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                    onPressed: () => Navigator.pop(context, true),
                    child: const Text(
                      'Done',
                      style: TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),
                )
              else
                SizedBox(
                  width: double.infinity,
                  height: 48,
                  child: TextButton(
                    onPressed: () async {
                      _timer?.cancel();
                      _resumeGraceTimer?.cancel();
                      await _youtubeOAuth?.cancel();
                      if (context.mounted) {
                        Navigator.pop(context, false);
                      }
                    },
                    child: const Text(
                      'Cancel connection',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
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
