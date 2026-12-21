import 'dart:async';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_button.dart';
import '../../application/auth_bootstrap_service.dart';
import '../../data/repositories/auth_repository_impl.dart';
import '../../domain/entities/user_role.dart';
import '../../domain/repositories/auth_repository.dart';

class GoogleAuthScreen extends StatefulWidget {
  final AuthRepository? authRepository;
  final UserRole selectedRole;

  const GoogleAuthScreen({
    super.key,
    this.authRepository,
    this.selectedRole = UserRole.creator,
  });

  @override
  State<GoogleAuthScreen> createState() => _GoogleAuthScreenState();
}

class _GoogleAuthScreenState extends State<GoogleAuthScreen> {
  StreamSubscription<AuthState>? _authSub;
  late final AuthRepository _authRepository;
  bool _navigated = false;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _authRepository = widget.authRepository ?? AuthRepositoryImpl();
    _listenForOAuthSession();
    _initiateGoogleOAuth();
  }

  @override
  void dispose() {
    _authSub?.cancel();
    super.dispose();
  }

  void _listenForOAuthSession() {
    try {
      final client = Supabase.instance.client;
      _authSub = client.auth.onAuthStateChange.listen((data) async {
        if (data.event == AuthChangeEvent.signedIn &&
            data.session != null &&
            !_navigated &&
            mounted) {
          _navigated = true;
          await AuthSessionCoordinator.navigateAfterAuth(
            context,
            authRepository: _authRepository,
            preferredRole: widget.selectedRole,
            customToken: data.session!.accessToken,
          );
        }
      });
    } catch (_) {
      // Supabase may not be initialized in isolated widget tests.
    }
  }

  Future<void> _initiateGoogleOAuth() async {
    if (mounted && _errorMessage != null) {
      setState(() => _errorMessage = null);
    }
    try {
      // In isolated widget tests with no injected authRepository and uninitialized Supabase, skip real launch.
      if (widget.authRepository == null) {
        try {
          Supabase.instance.client;
        } catch (_) {
          return;
        }
      }
      final started = await _authRepository.signInWithGoogle();
      if (!started && mounted) {
        setState(() {
          _errorMessage = 'Google sign-in was cancelled or could not start.';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = AppErrorHandler.friendlyMessage(
            e,
            context: ErrorUiContext.signIn,
            operation: 'auth.googleSignIn',
          );
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Spacer(),

                  // Google 'G' Mark Container
                  Container(
                    width: 64,
                    height: 64,
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      shape: BoxShape.circle,
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x10000000),
                          blurRadius: 18,
                          offset: Offset(0, 6),
                        ),
                      ],
                    ),
                    child: Center(
                      child: Text(
                        'G',
                        style: AppTypography.headingLarge(
                          color: const Color(0xFF4285F4),
                        ).copyWith(fontSize: 32, fontWeight: FontWeight.w900),
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xl),

                  // Headline
                  Text(
                    'Connecting to Google…',
                    style: AppTypography.headingLarge(
                      color: AppColors.textPrimary,
                    ).copyWith(fontSize: 24),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  // Subtitle
                  Text(
                    "You'll be returned to CreatorConnect\nonce you've signed in.",
                    style: AppTypography.bodyMedium(
                      color: AppColors.textSecondary,
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: AppSpacing.xl),

                  // 3-Dot Pulse Activity Indicator or Error State (SCR-10)
                  if (_errorMessage != null) ...[
                    Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFEBEE),
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: const Color(0xFFEF9A9A)),
                      ),
                      child: Text(
                        _errorMessage!,
                        style: AppTypography.caption(color: const Color(0xFFC62828)),
                        textAlign: TextAlign.center,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    AppButton(
                      width: double.infinity,
                      text: 'Retry Google Sign-In',
                      onPressed: _initiateGoogleOAuth,
                    ),
                  ] else
                    const _PulsingDotsIndicator(),

                  const Spacer(),

                  // Cancel Button
                  AppButton(
                    width: double.infinity,
                    text: 'Cancel',
                    variant: AppButtonVariant.outlined,
                    onPressed: () => Navigator.of(context).maybePop(),
                  ),
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _PulsingDotsIndicator extends StatefulWidget {
  const _PulsingDotsIndicator();

  @override
  State<_PulsingDotsIndicator> createState() => _PulsingDotsIndicatorState();
}

class _PulsingDotsIndicatorState extends State<_PulsingDotsIndicator>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1000),
    )..repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, child) {
        return Row(
          mainAxisSize: MainAxisSize.min,
          children: List.generate(3, (index) {
            final delay = index * 0.2;
            final progress = (_controller.value - delay) % 1.0;
            final opacity = (progress < 0.5 ? progress * 2 : (1.0 - progress) * 2).clamp(0.2, 1.0);
            return Container(
              margin: const EdgeInsets.symmetric(horizontal: 4),
              width: 8,
              height: 8,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: AppColors.textPrimary.withValues(alpha: opacity),
              ),
            );
          }),
        );
      },
    );
  }
}
