import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Local data source managing device-level auth and onboarding flags
class AuthLocalDataSource {
  static const String _onboardingCompleteKey = 'cc_has_completed_onboarding';
  static const String _savedRoleKey = 'cc_saved_user_role';
  static const String _userIdKey = 'cc_authenticated_user_id';
  static const String _userStatusKey = 'cc_authenticated_user_status';
  static const String _backendRolesKey = 'cc_authenticated_user_roles';

  /// Synchronous in-memory cache of the authenticated backend user UUID
  /// populated on save/read so synchronous UI checks (e.g. `isCurrentUserId`)
  /// can exclude the caller's own profile without an async lookup.
  static String? cachedBackendUserId;

  static String _scopedRoleKey(String userId) => 'cc_saved_user_role_$userId';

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

  /// Saves the last selected persona role (and scopes it to userId when known)
  Future<void> saveSelectedRole(String roleApiValue, {String? userId}) async {
    try {
      final prefs = await _getPrefs();
      final normalized = roleApiValue.trim().toUpperCase();
      await prefs.setString(_savedRoleKey, normalized);
      final uid = userId ?? prefs.getString(_userIdKey);
      if (uid != null && uid.isNotEmpty) {
        await prefs.setString(_scopedRoleKey(uid), normalized);
      }
    } catch (_) {}
  }

  /// Retrieves the last selected persona role
  Future<String?> getSelectedRole({String? userId}) async {
    try {
      final prefs = await _getPrefs();
      final uid = userId ?? prefs.getString(_userIdKey);
      if (uid != null && uid.isNotEmpty) {
        final scoped = prefs.getString(_scopedRoleKey(uid));
        if (scoped != null && scoped.isNotEmpty) return scoped;
        // Do NOT trust global _savedRoleKey across different accounts when userId is known
        return null;
      }
      return prefs.getString(_savedRoleKey);
    } catch (_) {
      return null;
    }
  }

  /// Saves authoritative backend roles for the current session
  Future<void> saveBackendRoles(List<String> roles, {String? userId}) async {
    try {
      final prefs = await _getPrefs();
      final normalized = roles.map((r) => r.trim().toUpperCase()).where((r) => r.isNotEmpty).toList();
      await prefs.setStringList(_backendRolesKey, normalized);
      final uid = userId ?? prefs.getString(_userIdKey);
      if (uid != null && uid.isNotEmpty) {
        await prefs.setStringList('cc_backend_roles_$uid', normalized);
      }
    } catch (_) {}
  }

  /// Retrieves cached authoritative backend roles for the current account
  Future<List<String>> getBackendRoles({String? userId}) async {
    try {
      final prefs = await _getPrefs();
      final uid = userId ?? prefs.getString(_userIdKey);
      if (uid != null && uid.isNotEmpty) {
        return prefs.getStringList('cc_backend_roles_$uid') ??
            prefs.getStringList(_backendRolesKey) ??
            const [];
      }
      return prefs.getStringList(_backendRolesKey) ?? const [];
    } catch (_) {
      return const [];
    }
  }

  /// Saves the authenticated user's authoritative PostgreSQL ID
  Future<void> saveCurrentUserId(String userId) async {
    cachedBackendUserId = userId.trim().isNotEmpty ? userId.trim() : null;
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
      if (id != null && id.isNotEmpty) {
        cachedBackendUserId = id;
        return id;
      }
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
      if (id != null && id.isNotEmpty) {
        cachedBackendUserId = id;
        return id;
      }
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

  /// Clears only user-specific session pointers (user ID, active role, roles, status)
  /// without wiping onboarding flag or per-user saved profile drafts.
  Future<void> clearUserSession() async {
    try {
      final prefs = await _getPrefs();
      await prefs.remove(_userIdKey);
      await prefs.remove(_savedRoleKey);
      await prefs.remove(_userStatusKey);
      await prefs.remove(_backendRolesKey);
    } catch (_) {}
  }
}
