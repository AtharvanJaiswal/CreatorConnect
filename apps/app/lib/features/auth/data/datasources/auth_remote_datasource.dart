import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart' show kIsWeb, kReleaseMode;
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/config/env_config.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/logging/app_logger.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/utils/phone_utils.dart';

class IdentityConflictException implements Exception {
  final String message;
  const IdentityConflictException(this.message);

  @override
  String toString() => message;
}

class SessionInvalidException implements Exception {
  final String message;
  const SessionInvalidException([
    this.message = 'Your session has expired. Please sign in again.',
  ]);

  @override
  String toString() => message;
}

class AuthTransientConnectionException implements Exception {
  final String message;
  const AuthTransientConnectionException([
    this.message = "We couldn't connect right now. Please try again.",
  ]);

  @override
  String toString() => message;
}

class AuthRemoteDataSource {
  static const String mobileAuthRedirectUrl = 'creatorconnect://auth-callback';
  static const String mobileResetRedirectUrl =
      'creatorconnect://reset-callback';
  static const Duration _supabaseTimeout = Duration(seconds: 12);
  static const Duration _syncTimeout = Duration(milliseconds: 2500);

  static String? emailVerificationRedirectUrl({
    bool isWeb = kIsWeb,
    Uri? webUri,
  }) {
    if (!isWeb) return mobileAuthRedirectUrl;
    final uri = webUri ?? Uri.base;
    if ((uri.scheme == 'http' || uri.scheme == 'https') &&
        uri.host.isNotEmpty) {
      return uri.origin;
    }
    return null;
  }

  final SupabaseClient? _client;
  final http.Client _httpClient;
  final bool _hasCustomHttpClient;

  AuthRemoteDataSource({SupabaseClient? client, http.Client? httpClient})
    : _client = client,
      _httpClient = httpClient ?? http.Client(),
      _hasCustomHttpClient = httpClient != null;

  SupabaseClient get _supabase {
    if (_client != null) return _client;
    try {
      return Supabase.instance.client;
    } catch (_) {
      throw Exception(
        'Supabase client not initialized. Check EnvironmentConfig.',
      );
    }
  }

  /// Checks if a Supabase session object exists locally (validity/expiry checked via validateSessionToken)
  bool get hasActiveSession {
    try {
      if (_client != null) return _client.auth.currentSession != null;
      return Supabase.instance.client.auth.currentSession != null;
    } catch (_) {
      return false;
    }
  }

  /// Validates the current Supabase session, refreshing if expired.
  /// Returns null when signed out; throws [SessionInvalidException] only when
  /// Supabase confirms the session/refresh token is invalid/revoked; throws
  /// [AuthTransientConnectionException] on temporary network/timeout errors so
  /// a valid session is not cleared prematurely.
  Future<String?> validateOrRefreshSessionToken([String? customToken]) async {
    if (customToken != null && customToken.isNotEmpty) return customToken;
    final Session? session;
    try {
      session = _supabase.auth.currentSession;
    } catch (_) {
      return null;
    }
    if (session == null) return null;

    if (!session.isExpired) {
      return session.accessToken;
    }

    try {
      final refreshed = await _supabase.auth.refreshSession().timeout(
        _supabaseTimeout,
      );
      final token = refreshed.session?.accessToken;
      if (token != null && token.isNotEmpty) {
        return token;
      }
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.refreshSession', e, stackTrace: st);
      throw const AuthTransientConnectionException();
    } on SocketException catch (e, st) {
      AppLogger.logError('auth.refreshSession', e, stackTrace: st);
      throw const AuthTransientConnectionException();
    } on http.ClientException catch (e, st) {
      AppLogger.logError('auth.refreshSession', e, stackTrace: st);
      throw const AuthTransientConnectionException();
    } on AuthRetryableFetchException catch (e, st) {
      AppLogger.logError('auth.refreshSession', e, stackTrace: st);
      throw const AuthTransientConnectionException();
    } on AuthException catch (e, st) {
      AppLogger.logError('auth.refreshSession', e, stackTrace: st);
    } catch (e, st) {
      if (AppErrorHandler.isConnectivityError(e)) {
        AppLogger.logError('auth.refreshSession', e, stackTrace: st);
        throw const AuthTransientConnectionException();
      }
      AppLogger.logError('auth.refreshSession', e, stackTrace: st);
    }

    await signOut();
    throw const SessionInvalidException(
      'Your session has expired. Please sign in again.',
    );
  }

  /// Sends a 6-digit SMS OTP via Supabase GoTrue Auth
  Future<void> sendPhoneOtp(String fullPhoneNumber, {String? role}) async {
    final normalized = PhoneUtils.toE164(fullPhoneNumber) ?? fullPhoneNumber;
    try {
      await _supabase.auth
          .signInWithOtp(
            phone: normalized,
            data: role != null ? {'role': role} : null,
          )
          .timeout(_supabaseTimeout);
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.sendPhoneOtp', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } on AuthException catch (e) {
      throw AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.connection,
        operation: 'auth.sendPhoneOtp',
      );
    } catch (e, st) {
      AppLogger.logError('auth.sendPhoneOtp', e, stackTrace: st);
      throw 'Unable to send OTP. Please check your phone number and try again.';
    }
  }

  /// Verifies the 6-digit SMS OTP code
  Future<AuthResponse> verifyPhoneOtp({
    required String fullPhoneNumber,
    required String token,
    String? role,
  }) async {
    final normalized = PhoneUtils.toE164(fullPhoneNumber) ?? fullPhoneNumber;
    try {
      final response = await _supabase.auth
          .verifyOTP(phone: normalized, token: token, type: OtpType.sms)
          .timeout(_supabaseTimeout);
      if (role != null) {
        try {
          await _supabase.auth
              .updateUser(UserAttributes(data: {'role': role}))
              .timeout(_syncTimeout);
        } catch (_) {}
      }
      return response;
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.verifyPhoneOtp', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } on AuthException catch (e) {
      throw AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.signIn,
        operation: 'auth.verifyPhoneOtp',
      );
    } catch (e, st) {
      AppLogger.logError('auth.verifyPhoneOtp', e, stackTrace: st);
      throw 'That code is incorrect or expired. Please check and try again.';
    }
  }

  /// Registers user with Email & Password
  Future<AuthResponse> signUpWithEmail({
    required String email,
    required String password,
    String? role,
  }) async {
    try {
      final response = await _supabase.auth
          .signUp(
            email: email,
            password: password,
            emailRedirectTo: emailVerificationRedirectUrl(),
            data: role != null ? {'role': role} : null,
          )
          .timeout(_supabaseTimeout);
      return response;
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.signUpWithEmail', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } on AuthException catch (e) {
      throw AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.signUp,
        operation: 'auth.signUpWithEmail',
      );
    } catch (e, st) {
      AppLogger.logError('auth.signUpWithEmail', e, stackTrace: st);
      throw 'Could not create account. Please check your details and try again.';
    }
  }

  /// Synchronizes the Supabase user identity to internal PostgreSQL backend
  /// via POST /api/v1/auth/sync
  Future<Map<String, dynamic>> syncBackendUser({
    required String preferredRole,
    String? customToken,
    bool allowHostFailover = true,
  }) async {
    final token = customToken ?? _supabase.auth.currentSession?.accessToken;
    if (token == null || token.isEmpty) {
      AppLogger.info(
        'auth.sync',
        'No active session token available for backend sync',
      );
      return {'isNewUser': true, 'synced': false};
    }

    final url = EnvironmentConfig.normalizeApiUri('/auth/sync');

    final http.Response response;
    try {
      response = await _httpClient
          .post(
            url,
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer $token',
            },
            body: jsonEncode({'preferredRole': preferredRole}),
          )
          .timeout(_syncTimeout);
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.sync', e, stackTrace: st);
      throw const AuthTransientConnectionException();
    } on SocketException catch (e, st) {
      if (allowHostFailover &&
          !kReleaseMode &&
          !_hasCustomHttpClient &&
          EnvironmentConfig.currentEnv == AppEnvironment.local) {
        final prevHost = EnvironmentConfig.activeHost;
        await ApiClient.probeBestLocalHost();
        if (EnvironmentConfig.activeHost != prevHost) {
          return syncBackendUser(
            preferredRole: preferredRole,
            customToken: customToken,
            allowHostFailover: false,
          );
        }
      }
      AppLogger.logError('auth.sync', e, stackTrace: st);
      throw const AuthTransientConnectionException();
    } on http.ClientException catch (e, st) {
      if (allowHostFailover &&
          !kReleaseMode &&
          !_hasCustomHttpClient &&
          EnvironmentConfig.currentEnv == AppEnvironment.local) {
        final prevHost = EnvironmentConfig.activeHost;
        await ApiClient.probeBestLocalHost();
        if (EnvironmentConfig.activeHost != prevHost) {
          return syncBackendUser(
            preferredRole: preferredRole,
            customToken: customToken,
            allowHostFailover: false,
          );
        }
      }
      AppLogger.logError('auth.sync', e, stackTrace: st);
      throw const AuthTransientConnectionException();
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (response.body.isEmpty) return {'synced': true};
      return jsonDecode(response.body) as Map<String, dynamic>;
    } else if (response.statusCode == 401) {
      throw const SessionInvalidException(
        'Your session has expired. Please sign in again.',
      );
    } else if (response.statusCode == 409) {
      AppLogger.logError(
        'auth.sync',
        'Identity conflict during account sync',
        statusCode: 409,
        errorCode: 'CONFLICT',
      );
      throw const IdentityConflictException(
        'An account with this email already exists under another login method.',
      );
    } else {
      AppLogger.logError(
        'auth.sync',
        'Account sync failed',
        statusCode: response.statusCode,
      );
      throw const AuthTransientConnectionException();
    }
  }

  /// Initiates Google OAuth Sign-in
  Future<bool> signInWithGoogle() async {
    try {
      final res = await _supabase.auth
          .signInWithOAuth(
            OAuthProvider.google,
            redirectTo: kIsWeb ? null : mobileAuthRedirectUrl,
          )
          .timeout(_supabaseTimeout);
      return res;
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.googleOAuth', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } catch (e, st) {
      AppLogger.logError('auth.googleOAuth', e, stackTrace: st);
      throw 'Google sign-in could not be completed. Please try again.';
    }
  }

  /// Unified Login accepting email or mobile
  Future<AuthResponse> signInWithPassword({
    required String emailOrPhone,
    required String password,
  }) async {
    final trimmed = emailOrPhone.trim();
    final isEmail = trimmed.contains('@');

    try {
      if (isEmail) {
        return await _supabase.auth
            .signInWithPassword(email: trimmed, password: password)
            .timeout(_supabaseTimeout);
      } else {
        final fullPhone =
            PhoneUtils.toE164(trimmed) ??
            (trimmed.startsWith('+') ? trimmed : '+$trimmed');
        return await _supabase.auth
            .signInWithPassword(phone: fullPhone, password: password)
            .timeout(_supabaseTimeout);
      }
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.signInWithPassword', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } on AuthException catch (e) {
      throw AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.signIn,
        operation: 'auth.signInWithPassword',
      );
    } catch (e, st) {
      AppLogger.logError('auth.signInWithPassword', e, stackTrace: st);
      throw "We couldn't sign you in. Check your details and try again.";
    }
  }

  /// Resends signup confirmation email via Supabase GoTrue Auth
  Future<void> resendEmailVerification(String email) async {
    try {
      await _supabase.auth
          .resend(
            type: OtpType.signup,
            email: email.trim(),
            emailRedirectTo: emailVerificationRedirectUrl(),
          )
          .timeout(_supabaseTimeout);
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.resendEmail', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } on AuthException catch (e) {
      throw AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.connection,
        operation: 'auth.resendEmail',
      );
    } catch (e, st) {
      AppLogger.logError('auth.resendEmail', e, stackTrace: st);
      throw 'Unable to resend verification email. Please try again later.';
    }
  }

  /// Sends password recovery link to email
  Future<void> sendPasswordResetEmail(String email) async {
    try {
      await _supabase.auth
          .resetPasswordForEmail(
            email.trim(),
            redirectTo: kIsWeb ? null : mobileResetRedirectUrl,
          )
          .timeout(_supabaseTimeout);
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.resetPasswordEmail', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } on AuthException catch (e) {
      throw AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.connection,
        operation: 'auth.resetPasswordEmail',
      );
    } catch (e, st) {
      AppLogger.logError('auth.resetPasswordEmail', e, stackTrace: st);
      throw 'Unable to send reset email. Please try again later.';
    }
  }

  /// Updates current user's password
  Future<UserResponse> updatePassword(String newPassword) async {
    try {
      final res = await _supabase.auth
          .updateUser(UserAttributes(password: newPassword))
          .timeout(_supabaseTimeout);
      return res;
    } on TimeoutException catch (e, st) {
      AppLogger.logError('auth.updatePassword', e, stackTrace: st);
      throw "We couldn't connect right now. Please try again.";
    } on AuthException catch (e) {
      throw AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.general,
        operation: 'auth.updatePassword',
      );
    } catch (e, st) {
      AppLogger.logError('auth.updatePassword', e, stackTrace: st);
      throw 'Could not update password. Please try again.';
    }
  }

  /// Signs out user and clears session
  Future<void> signOut() async {
    try {
      await _supabase.auth.signOut();
    } catch (e, st) {
      AppLogger.logError('auth.signOut', e, stackTrace: st);
    }
  }
}
