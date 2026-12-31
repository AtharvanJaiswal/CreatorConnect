import 'package:flutter/foundation.dart' show kReleaseMode;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../../core/config/env_config.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../core/theme/app_typography.dart';
import '../../../../core/widgets/app_button.dart';
import '../../application/auth_bootstrap_service.dart';
import '../../data/repositories/auth_repository_impl.dart';
import '../../domain/repositories/auth_repository.dart';

/// Explicit retry/offline recovery UI shown whenever authenticated backend
/// identity sync or profile fetch fails (never misroutes to Register or blank setup).
class AuthBootstrapRetryScreen extends ConsumerStatefulWidget {
  final String? initialErrorMessage;
  final AuthRepository? authRepository;

  const AuthBootstrapRetryScreen({
    super.key,
    this.initialErrorMessage,
    this.authRepository,
  });

  @override
  ConsumerState<AuthBootstrapRetryScreen> createState() =>
      _AuthBootstrapRetryScreenState();
}

class _AuthBootstrapRetryScreenState
    extends ConsumerState<AuthBootstrapRetryScreen> {
  bool _isRetrying = false;

  Future<void> _onRetry() async {
    setState(() => _isRetrying = true);
    if (widget.authRepository == null &&
        !kReleaseMode &&
        EnvironmentConfig.currentEnv == AppEnvironment.local) {
      await ApiClient.probeBestLocalHost();
    }
    if (!mounted) return;
    await AuthSessionCoordinator.navigateAfterAuth(
      context,
      authRepository: widget.authRepository,
    );
    if (mounted) {
      setState(() => _isRetrying = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bootstrapState = ref.watch(authBootstrapProvider);
    final rawMsg = bootstrapState.message ?? widget.initialErrorMessage;
    final msg = (rawMsg != null && AppErrorHandler.isSafeUserText(rawMsg))
        ? rawMsg
        : "We couldn't connect right now. Your session is still safe — please try again.";

    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Container(
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 60,
                      height: 60,
                      decoration: BoxDecoration(
                        color: const Color(0xFFFFF3E0),
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: const Icon(
                        Icons.cloud_off_rounded,
                        size: 32,
                        color: Color(0xFFE65100),
                      ),
                    ),
                    const SizedBox(height: 18),
                    Text(
                      'Profile sync delayed',
                      style: AppTypography.headingLarge(),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      msg,
                      style: AppTypography.bodyMedium(
                        color: AppColors.textSecondary,
                      ),
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 24),
                    AppButton(
                      width: double.infinity,
                      text: _isRetrying ? 'Retrying...' : 'Retry Connection',
                      isLoading: _isRetrying,
                      onPressed: _isRetrying ? null : _onRetry,
                    ),
                    const SizedBox(height: 12),
                    TextButton(
                      onPressed: _isRetrying
                          ? null
                          : () {
                              Navigator.of(context).pushNamedAndRemoveUntil(
                                '/home',
                                (route) => false,
                              );
                            },
                      child: const Text(
                        'Continue to Home',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Route guard for authenticated routes so direct URLs / Flutter Web refreshes
/// cannot render profile or dashboard screens before session + profile bootstrap finish.
class ProtectedRouteGuard extends ConsumerStatefulWidget {
  final Widget child;
  final AuthRepository? authRepository;

  const ProtectedRouteGuard({
    super.key,
    required this.child,
    this.authRepository,
  });

  @override
  ConsumerState<ProtectedRouteGuard> createState() =>
      _ProtectedRouteGuardState();
}

class _ProtectedRouteGuardState extends ConsumerState<ProtectedRouteGuard> {
  bool _checking = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_ensureBootstrapped);
  }

  Future<void> _ensureBootstrapped() async {
    if (!mounted) return;
    final repo = widget.authRepository ?? AuthRepositoryImpl();
    if (!repo.isAuthenticated) {
      Navigator.of(context).pushNamedAndRemoveUntil(
        '/login',
        (route) => false,
        arguments: 'Please log in to continue.',
      );
      return;
    }

    final current = ref.read(authBootstrapProvider);
    if (current.isAuthenticatedOutcome) {
      return;
    }

    if (_checking) return;
    setState(() => _checking = true);
    final result = await ref
        .read(authBootstrapProvider.notifier)
        .bootstrap(authRepository: repo);

    if (!mounted) return;
    setState(() => _checking = false);

    if (!result.isAuthenticatedOutcome) {
      await AuthSessionCoordinator.applyBootstrapNavigation(
        context,
        result,
        container: ProviderScope.containerOf(context, listen: false),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final repo = widget.authRepository ?? AuthRepositoryImpl();
    if (!repo.isAuthenticated) {
      return const _BootstrapLoadingScaffold();
    }

    final bootstrapState = ref.watch(authBootstrapProvider);
    if (bootstrapState.outcome == AuthBootstrapOutcome.sessionExpired ||
        bootstrapState.outcome == AuthBootstrapOutcome.accountBlocked ||
        bootstrapState.outcome == AuthBootstrapOutcome.identityConflict ||
        bootstrapState.outcome == AuthBootstrapOutcome.unauthenticated) {
      return const _BootstrapLoadingScaffold();
    }

    return widget.child;
  }
}

class _BootstrapLoadingScaffold extends StatelessWidget {
  const _BootstrapLoadingScaffold();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.backgroundPrimary,
      body: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const CircularProgressIndicator(color: AppColors.primary),
            const SizedBox(height: 16),
            Text(
              'Loading your account & profile...',
              style: AppTypography.bodyMedium(color: AppColors.textSecondary),
            ),
          ],
        ),
      ),
    );
  }
}
