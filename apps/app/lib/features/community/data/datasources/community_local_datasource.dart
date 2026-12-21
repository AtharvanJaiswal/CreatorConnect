import 'package:shared_preferences/shared_preferences.dart';

/// Account-scoped persistence for the user's selected community or city hub.
/// Keys include [userId] so selections never leak across account switches.
class CommunityLocalDataSource {
  static String _communityIdKey(String userId) =>
      'cc_community_selected_id_$userId';
  static String _hubCityKey(String userId) =>
      'cc_community_selected_city_$userId';

  final SharedPreferences? _prefs;

  CommunityLocalDataSource({SharedPreferences? prefs}) : _prefs = prefs;

  Future<SharedPreferences> _getPrefs() async {
    return _prefs ?? await SharedPreferences.getInstance();
  }

  Future<void> saveSelectedHub({
    required String userId,
    String? communityId,
    required String city,
  }) async {
    final uid = userId.trim();
    if (uid.isEmpty) return;
    try {
      final prefs = await _getPrefs();
      final cleanCity = city.trim();
      if (cleanCity.isNotEmpty) {
        await prefs.setString(_hubCityKey(uid), cleanCity);
      }
      final cleanId = communityId?.trim() ?? '';
      if (cleanId.isNotEmpty) {
        await prefs.setString(_communityIdKey(uid), cleanId);
      } else {
        await prefs.remove(_communityIdKey(uid));
      }
    } catch (_) {}
  }

  Future<({String? communityId, String? city})> getSelectedHub(
    String userId,
  ) async {
    final uid = userId.trim();
    if (uid.isEmpty) return (communityId: null, city: null);
    try {
      final prefs = await _getPrefs();
      final id = prefs.getString(_communityIdKey(uid));
      final city = prefs.getString(_hubCityKey(uid));
      return (
        communityId: (id != null && id.isNotEmpty) ? id : null,
        city: (city != null && city.isNotEmpty) ? city : null,
      );
    } catch (_) {
      return (communityId: null, city: null);
    }
  }

  Future<void> clearSelectedHub(String userId) async {
    final uid = userId.trim();
    if (uid.isEmpty) return;
    try {
      final prefs = await _getPrefs();
      await prefs.remove(_communityIdKey(uid));
      await prefs.remove(_hubCityKey(uid));
    } catch (_) {}
  }
}
