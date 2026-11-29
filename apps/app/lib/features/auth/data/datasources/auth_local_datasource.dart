import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Local data source managing device-level auth and onboarding flags
class AuthLocalDataSource {
  static const String _onboardingCompleteKey = 'cc_has_completed_onboarding';
  static const String _savedRoleKey = 'cc_saved_user_role';
  static const String _userIdKey = 'cc_authenticated_user_id';
  static const String _userStatusKey = 'cc_authenticated_user_status';

  final SharedPreferences? _prefs;

  AuthLocalDataSource({SharedPreferences? prefs}) : _prefs = prefs;

  Future<SharedPreferences> _getPrefs() async {
    return _prefs ?? await SharedPreferences.getInstance();
  }

  /// Checks if the user has already seen and completed the onboarding carousel
  Future<bool> hasCompletedOnboarding() async {
    try {
      final prefs = await _getPrefs();
      return prefs.getBool(_onboardingCompleteKey) ?? false;
    } catch (_) {
      return false;
    }
  }

  /// Sets the onboarding completion flag so returning users bypass onboarding
  Future<void> setOnboardingCompleted({bool completed = true}) async {
    try {
      final prefs = await _getPrefs();
      await prefs.setBool(_onboardingCompleteKey, completed);
    } catch (_) {}
  }

  /// Clears onboarding state (useful for testing or profile reset)
  Future<void> clearOnboarding() async {
    try {
      final prefs = await _getPrefs();
      await prefs.remove(_onboardingCompleteKey);
    } catch (_) {}
  }

  /// Saves the last selected persona role
  Future<void> saveSelectedRole(String roleApiValue) async {
    try {
      final prefs = await _getPrefs();
      await prefs.setString(_savedRoleKey, roleApiValue);
    } catch (_) {}
  }

  /// Retrieves the last selected persona role
  Future<String?> getSelectedRole() async {
    try {
      final prefs = await _getPrefs();
      return prefs.getString(_savedRoleKey);
    } catch (_) {
      return null;
    }
  }

  /// Saves the authenticated user's authoritative PostgreSQL ID
  Future<void> saveCurrentUserId(String userId) async {
    try {
      final prefs = await _getPrefs();
      await prefs.setString(_userIdKey, userId);
    } catch (_) {}
  }

  /// Retrieves the authoritative user ID (PostgreSQL UUID or Supabase Auth ID)
  Future<String?> getCurrentUserId() async {
    try {
      final prefs = await _getPrefs();
      final id = prefs.getString(_userIdKey);
      if (id != null && id.isNotEmpty) return id;
      try {
        return Supabase.instance.client.auth.currentUser?.id;
      } catch (_) {
        return null;
      }
    } catch (_) {
      return null;
    }
  }

  /// Retrieves ONLY the authoritative PostgreSQL user ID (null if not yet synced)
  Future<String?> getAuthoritativeBackendUserId() async {
    try {
      final prefs = await _getPrefs();
      final id = prefs.getString(_userIdKey);
      if (id != null && id.isNotEmpty) return id;
      return null;
    } catch (_) {
      return null;
    }
  }

  /// Saves the user account status (ACTIVE, SUSPENDED, DEACTIVATED)
  Future<void> saveUserStatus(String status) async {
    try {
      final prefs = await _getPrefs();
      await prefs.setString(_userStatusKey, status);
    } catch (_) {}
  }

  /// Retrieves the saved user account status
  Future<String?> getUserStatus() async {
    try {
      final prefs = await _getPrefs();
      return prefs.getString(_userStatusKey);
    } catch (_) {
      return null;
    }
  }

  /// Clears only user-specific session state (user ID, role, status) without wiping onboarding-completed flag
  Future<void> clearUserSession() async {
    try {
      final prefs = await _getPrefs();
      await prefs.remove(_userIdKey);
      await prefs.remove(_savedRoleKey);
      await prefs.remove(_userStatusKey);
    } catch (_) {}
  }
}
