import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/logging/app_logger.dart';
import '../../../notifications/application/push_notification_service.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../application/auth_bootstrap_service.dart';
import '../../domain/entities/user_role.dart';
import '../../domain/repositories/auth_repository.dart';
import '../datasources/auth_local_datasource.dart';
import '../datasources/auth_remote_datasource.dart';

class AuthRepositoryImpl implements AuthRepository {
  final AuthRemoteDataSource _dataSource;
  final AuthLocalDataSource _localDataSource;

  AuthRepositoryImpl({
    AuthRemoteDataSource? dataSource,
    AuthLocalDataSource? localDataSource,
  }) : _dataSource = dataSource ?? AuthRemoteDataSource(),
       _localDataSource = localDataSource ?? AuthLocalDataSource();

  AuthRemoteDataSource get remoteDataSource => _dataSource;
  AuthLocalDataSource get localDataSource => _localDataSource;

  /// Persists authoritative identity fields returned by /auth/sync or /users/me.
  Future<Map<String, dynamic>> _persistSyncedUser(
    Map<String, dynamic> syncData, {
    String? preferredRole,
  }) async {
    final userObj = syncData['user'] as Map<String, dynamic>?;
    final backendId = userObj?['id']?.toString();
    if (backendId != null && backendId.isNotEmpty) {
      await _localDataSource.saveCurrentUserId(backendId);
    }
    final statusVal = userObj?['status'] as String?;
    if (statusVal != null && statusVal.isNotEmpty) {
      await _localDataSource.saveUserStatus(statusVal.toUpperCase());
    }
    final rolesList = userObj?['roles'] as List<dynamic>?;
    if (rolesList != null && rolesList.isNotEmpty) {
      final normalizedRoles = rolesList
          .map((e) => e.toString().toUpperCase())
          .toList();
      await _localDataSource.saveBackendRoles(
        normalizedRoles,
        userId: backendId,
      );

      final existingScopedRole = await _localDataSource.getSelectedRole(
        userId: backendId,
      );
      final requestedUpper = preferredRole?.trim().toUpperCase();
      String chosenRole;
      if (existingScopedRole != null &&
          normalizedRoles.contains(existingScopedRole.toUpperCase())) {
        chosenRole = existingScopedRole.toUpperCase();
      } else if (requestedUpper != null &&
          normalizedRoles.contains(requestedUpper)) {
        chosenRole = requestedUpper;
      } else {
        chosenRole = normalizedRoles.first;
      }
      await _localDataSource.saveSelectedRole(chosenRole, userId: backendId);
    } else if (preferredRole != null && preferredRole.trim().isNotEmpty) {
      await _localDataSource.saveSelectedRole(
        preferredRole.trim().toUpperCase(),
        userId: backendId,
      );
    }
    return syncData;
  }

  /// Strict session validation + /auth/sync (throws on invalid token, 409 conflict, or backend outage).
  Future<Map<String, dynamic>> syncSessionStrict({
    String? preferredRole,
    String? customToken,
  }) async {
    final validToken = await _dataSource.validateOrRefreshSessionToken(
      customToken,
    );
    if (validToken == null || validToken.isEmpty) {
      throw const SessionInvalidException('No active session found.');
    }

    final explicitRole =
        (preferredRole != null && preferredRole.trim().isNotEmpty)
        ? preferredRole.trim().toUpperCase()
        : null;
    final scopedRole = explicitRole ?? await _localDataSource.getSelectedRole();
    final effectiveRole = (scopedRole != null && scopedRole.trim().isNotEmpty)
        ? scopedRole.trim().toUpperCase()
        : UserRole.creator.apiValue;

    final syncData = await _dataSource.syncBackendUser(
      preferredRole: effectiveRole,
      customToken: validToken,
    );
    return _persistSyncedUser(syncData, preferredRole: explicitRole);
  }

  Future<void> _syncBackendBestEffort({
    required String preferredRole,
    String? persistPreferredRole,
    String? customToken,
  }) async {
    try {
      final syncData = await _dataSource.syncBackendUser(
        preferredRole: preferredRole,
        customToken: customToken,
      );
      await _persistSyncedUser(syncData, preferredRole: persistPreferredRole);
    } on IdentityConflictException {
      rethrow;
    } on SessionInvalidException {
      rethrow;
    } catch (e, st) {
      AppLogger.logError('auth.syncBestEffort', e, stackTrace: st);
    }
  }

  /// Synchronizes current active Supabase session with PostgreSQL database.
  Future<void> syncSession([String? role]) async {
    final explicitRole = (role != null && role.trim().isNotEmpty)
        ? role.trim().toUpperCase()
        : null;
    final effectiveRole =
        explicitRole ?? await _localDataSource.getSelectedRole() ?? 'CREATOR';
    await _syncBackendBestEffort(
      preferredRole: effectiveRole,
      persistPreferredRole: explicitRole,
    );
  }

  @override
  bool get isAuthenticated => _dataSource.hasActiveSession;

  @override
  Future<bool> hasCompletedOnboarding() {
    return _localDataSource.hasCompletedOnboarding();
  }

  @override
  Future<void> setOnboardingCompleted({bool completed = true}) {
    return _localDataSource.setOnboardingCompleted(completed: completed);
  }

  @override
  Future<void> clearOnboarding() {
    return _localDataSource.clearOnboarding();
  }

  @override
  Future<void> sendPhoneOtp(String fullPhoneNumber) {
    return _dataSource.sendPhoneOtp(fullPhoneNumber);
  }

  @override
  Future<AuthResponse> verifyPhoneOtp({
    required String fullPhoneNumber,
    required String token,
    required UserRole selectedRole,
  }) {
    return AuthSessionCoordinator.runWithExplicitAuth(() async {
      await _localDataSource.clearUserSession();
      ProfileRepositoryImpl.resetForTesting();

      final response = await _dataSource.verifyPhoneOtp(
        fullPhoneNumber: fullPhoneNumber,
        token: token,
        role: selectedRole.apiValue,
      );

      await _localDataSource.saveSelectedRole(selectedRole.apiValue);
      await _localDataSource.setOnboardingCompleted(completed: true);

      return response;
    });
  }

  @override
  Future<AuthResponse> signUpWithEmail({
    required String email,
    required String password,
    required UserRole selectedRole,
  }) {
    return AuthSessionCoordinator.runWithExplicitAuth(() async {
      final response = await _dataSource.signUpWithEmail(
        email: email,
        password: password,
        role: selectedRole.apiValue,
      );

      await _localDataSource.setOnboardingCompleted(completed: true);

      if (response.session?.accessToken != null) {
        await _localDataSource.clearUserSession();
        ProfileRepositoryImpl.resetForTesting();
        await _localDataSource.saveSelectedRole(selectedRole.apiValue);
      } else {
        // Email confirmation pending: remember chosen role for after verification without polluting active session
        await _localDataSource.saveSelectedRole(selectedRole.apiValue);
      }

      return response;
    });
  }

  @override
  Future<bool> signInWithGoogle() async {
    // OAuth launches external browser; actual sync & bootstrap happen upon signedIn callback.
    return _dataSource.signInWithGoogle();
  }

  @override
  Future<AuthResponse> signInWithPassword({
    required String emailOrPhone,
    required String password,
  }) {
    return AuthSessionCoordinator.runWithExplicitAuth(() async {
      await _localDataSource.clearUserSession();
      ProfileRepositoryImpl.resetForTesting();

      final response = await _dataSource.signInWithPassword(
        emailOrPhone: emailOrPhone,
        password: password,
      );

      await _localDataSource.setOnboardingCompleted(completed: true);

      final metaRole = response.user?.userMetadata?['role'] as String?;
      final explicitMetaRole = (metaRole != null && metaRole.trim().isNotEmpty)
          ? metaRole.trim().toUpperCase()
          : null;
      if (explicitMetaRole != null) {
        await _localDataSource.saveSelectedRole(explicitMetaRole);
      }
      final effectiveRole = explicitMetaRole ?? UserRole.creator.apiValue;

      if (response.session?.accessToken != null) {
        await _syncBackendBestEffort(
          preferredRole: effectiveRole,
          persistPreferredRole: explicitMetaRole,
          customToken: response.session?.accessToken,
        );
      }

      return response;
    });
  }

  @override
  Future<void> sendPasswordResetEmail(String email) {
    return _dataSource.sendPasswordResetEmail(email);
  }

  @override
  Future<void> resendEmailVerification(String email) {
    return _dataSource.resendEmailVerification(email);
  }

  @override
  Future<UserResponse> updatePassword(String newPassword) {
    return _dataSource.updatePassword(newPassword);
  }

  @override
  Future<void> signOut() async {
    try {
      await PushNotificationService.instance.unregisterOnSignOut();
    } catch (_) {}
    await _localDataSource.clearUserSession();
    ProfileRepositoryImpl.resetForTesting();
    await _dataSource.signOut();
  }
}
