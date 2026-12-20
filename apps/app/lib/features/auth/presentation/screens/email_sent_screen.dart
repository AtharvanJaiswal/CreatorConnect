import 'dart:async';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_button.dart';
import '../../application/auth_bootstrap_service.dart';
import '../../data/repositories/auth_repository_impl.dart';
import '../../domain/entities/user_role.dart';
import '../../domain/repositories/auth_repository.dart';
import 'email_register_screen.dart';

class EmailSentScreen extends StatefulWidget {
  final String email;
  final UserRole selectedRole;
  final AuthRepository? authRepository;

  const EmailSentScreen({
    super.key,
    required this.email,
    required this.selectedRole,
    this.authRepository,
  });

  @override
  State<EmailSentScreen> createState() => _EmailSentScreenState();
}

class _EmailSentScreenState extends State<EmailSentScreen>
    with WidgetsBindingObserver {
  Timer? _resendTimer;
  StreamSubscription<AuthState>? _authSub;
  int _secondsRemaining = 60;
  bool _isResending = false;
  bool _handledConfirmation = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _startCooldown();
    _listenForEmailConfirmation();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _checkExistingSession();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _checkExistingSession();
    }
  }

  Future<void> _handleConfirmedSession(Session session) async {
    if (_handledConfirmation || !mounted) return;
    _handledConfirmation = true;
    await AuthSessionCoordinator.navigateAfterAuth(
      context,
      authRepository: widget.authRepository,
      preferredRole: widget.selectedRole,
      customToken: session.accessToken,
    );
  }

  Future<void> _checkExistingSession() async {
    if (_handledConfirmation || !mounted) return;
    try {
      final session = Supabase.instance.client.auth.currentSession;
      if (session != null) {
        await _handleConfirmedSession(session);
      }
    } catch (_) {
      // Supabase may not be initialized in unit/widget tests
    }
  }

  void _listenForEmailConfirmation() {
    try {
      _authSub = Supabase.instance.client.auth.onAuthStateChange.listen((
        data,
      ) async {
        if ((data.event == AuthChangeEvent.signedIn ||
                data.event == AuthChangeEvent.tokenRefreshed) &&
            data.session != null) {
          await _handleConfirmedSession(data.session!);
        }
      });
    } catch (_) {
      // Supabase may not be initialized in unit/widget tests
    }
  }

  void _startCooldown() {
    setState(() => _secondsRemaining = 60);
    _resendTimer?.cancel();
    _resendTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_secondsRemaining > 0) {
        setState(() => _secondsRemaining--);
      } else {
        timer.cancel();
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _authSub?.cancel();
    _resendTimer?.cancel();
    super.dispose();
  }

  Future<void> _onOpenEmailApp() async {
    final mailUri = Uri(scheme: 'mailto');
    try {
      final launched = await launchUrl(
        mailUri,
        mode: LaunchMode.externalApplication,
      );
      if (launched || !mounted) return;
    } catch (_) {}

    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: AppColors.textPrimary,
        content: Text(
          'Please check inbox at ${widget.email}',
          style: AppTypography.caption(color: AppColors.surface),
        ),
      ),
    );
  }

  Future<void> _onResendEmail() async {
    if (_secondsRemaining > 0 || _isResending) return;

    setState(() => _isResending = true);
    try {
      final repo = widget.authRepository ?? AuthRepositoryImpl();
      await repo.resendEmailVerification(widget.email);

      if (!mounted) return;
      setState(() => _isResending = false);
      _startCooldown();

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: AppColors.textPrimary,
          content: Text(
            'New confirmation email sent to ${widget.email}',
            style: AppTypography.caption(color: AppColors.surface),
          ),
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _isResending = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: AppColors.error,
          content: Text(
            AppErrorHandler.friendlyMessage(
              e,
              context: ErrorUiContext.connection,
              operation: 'auth.resendEmail',
            ),
            style: AppTypography.caption(color: AppColors.surface),
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        leading: IconButton(
          icon: const Icon(Icons.close_rounded, size: 24),
          onPressed: () =>
              Navigator.of(context).popUntil((route) => route.isFirst),
        ),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const SizedBox(height: AppSpacing.md),

                  // Hero Floating Mail Icon
                  Container(
                    width: 72,
                    height: 72,
                    decoration: BoxDecoration(
                      color: AppColors.primary,
                      borderRadius: BorderRadius.circular(22),
                      boxShadow: const [
                        BoxShadow(
                          color: Color(0x14000000),
                          blurRadius: 18,
                          offset: Offset(0, 8),
                        ),
                      ],
                    ),
                    child: const Center(
                      child: Icon(
                        Icons.mark_email_unread_outlined,
                        size: 36,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ),

                  const SizedBox(height: AppSpacing.xl),

                  // Headline
                  Text(
                    'Check your email',
                    style: AppTypography.headingLarge(
                      color: AppColors.textPrimary,
                    ).copyWith(fontSize: 28),
                  ),
                  const SizedBox(height: AppSpacing.sm),

                  // Subtitle with Email
                  RichText(
                    text: TextSpan(
                      text: "We've sent a verification link to\n",
                      style: AppTypography.bodyMedium(
                        color: AppColors.textSecondary,
                      ),
                      children: [
                        TextSpan(
                          text: widget.email,
                          style: AppTypography.bodyMedium(
                            color: AppColors.textPrimary,
                          ).copyWith(fontWeight: FontWeight.w700),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),

                  // 24-Hour Expiry Badge
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: AppColors.backgroundSecondary,
                      borderRadius: BorderRadius.circular(AppRadii.chip),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Icon(
                          Icons.schedule_rounded,
                          size: 14,
                          color: AppColors.textSecondary,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          'Link expires in 24 hours',
                          style: AppTypography.caption(
                            color: AppColors.textSecondary,
                          ).copyWith(fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                  ),

                  const Spacer(),

                  // Primary Button: Open Email App
                  AppButton(
                    width: double.infinity,
                    text: 'Open Email App',
                    onPressed: _onOpenEmailApp,
                    variant: AppButtonVariant.primary,
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Resend email with cooldown
                  Center(
                    child: _secondsRemaining > 0
                        ? Text(
                            'Resend email in 00:${_secondsRemaining.toString().padLeft(2, '0')}',
                            style: AppTypography.caption(
                              color: AppColors.textSecondary,
                            ).copyWith(fontWeight: FontWeight.w600),
                          )
                        : TextButton(
                            onPressed: _isResending ? null : _onResendEmail,
                            child: Text(
                              'Resend email',
                              style:
                                  AppTypography.buttonLarge(
                                    color: AppColors.textPrimary,
                                  ).copyWith(
                                    fontSize: 14,
                                    decoration: TextDecoration.underline,
                                  ),
                            ),
                          ),
                  ),

                  // Wrong address? Change email
                  Center(
                    child: TextButton(
                      onPressed: () {
                        Navigator.of(context).pushReplacement(
                          MaterialPageRoute(
                            builder: (context) => EmailRegisterScreen(
                              selectedRole: widget.selectedRole,
                              authRepository: widget.authRepository,
                              initialEmail: widget.email,
                            ),
                          ),
                        );
                      },
                      child: Text(
                        'Wrong address? Change email',
                        style: AppTypography.caption(
                          color: AppColors.textSecondary,
                        ).copyWith(decoration: TextDecoration.underline),
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),

                  // Already verified? Log in to Dashboard
                  Center(
                    child: TextButton(
                      onPressed: () {
                        Navigator.of(
                          context,
                        ).pushNamedAndRemoveUntil('/login', (route) => false);
                      },
                      child: Text(
                        'Already verified? Log in to Dashboard',
                        style:
                            AppTypography.buttonLarge(
                              color: AppColors.textPrimary,
                            ).copyWith(
                              fontSize: 13,
                              decoration: TextDecoration.underline,
                            ),
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
