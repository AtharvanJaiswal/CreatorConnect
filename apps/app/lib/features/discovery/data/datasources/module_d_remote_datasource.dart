import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/network/api_client.dart';
import '../../domain/entities/discovery_entities.dart';
import '../../presentation/controllers/module_d_controllers.dart';

class DiscoverPageResult {
  final List<ProfileCardModel> items;
  final int totalCount;
  final String? nextCursor;
  final bool hasMore;

  const DiscoverPageResult({
    required this.items,
    required this.totalCount,
    this.nextCursor,
    this.hasMore = false,
  });
}

class NotificationPageResult {
  final List<NotificationItemModel> items;
  final int unreadCount;
  final String? nextCursor;
  final bool hasMore;

  const NotificationPageResult({
    required this.items,
    required this.unreadCount,
    this.nextCursor,
    this.hasMore = false,
  });
}

class ConnectionRequestResult {
  final bool success;
  final String? connectionId;
  final int? remainingQuota;
  final bool quotaExceeded;
  final String? errorMessage;

  const ConnectionRequestResult({
    required this.success,
    this.connectionId,
    this.remainingQuota,
    this.quotaExceeded = false,
    this.errorMessage,
  });
}

class ModuleDRemoteDataSource {
  final Dio _dio;

  ModuleDRemoteDataSource({Dio? dio}) : _dio = dio ?? ApiClient.createDio();

  // Connection quota cache synced from POST /api/v1/connections/request (5/day on Free tier)
  static const String _quotaRemainingKey = 'cc_connections_quota_remaining';
  static const String _quotaDateKey = 'cc_connections_quota_date';
  static int _dailyConnectionsRemaining = 5;
  static int get dailyConnectionsRemaining => _dailyConnectionsRemaining;

  static Future<void> initQuota() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final todayStr = DateTime.now().toUtc().toIso8601String().substring(0, 10);
      final savedDate = prefs.getString(_quotaDateKey);
      if (savedDate != todayStr) {
        _dailyConnectionsRemaining = 5;
        await prefs.setString(_quotaDateKey, todayStr);
        await prefs.setInt(_quotaRemainingKey, 5);
      } else {
        _dailyConnectionsRemaining = prefs.getInt(_quotaRemainingKey) ?? 5;
      }
    } catch (_) {}
  }

  static Future<void> clearLocalQuotaCache() async {
    _dailyConnectionsRemaining = 5;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_quotaRemainingKey);
      await prefs.remove(_quotaDateKey);
    } catch (_) {}
  }

  // 1. Dashboard
  Future<Map<String, dynamic>> getHomeDashboard({
    String? role,
    String? userId,
  }) async {
    final response = await _dio.get(
      '/api/v1/home/dashboard',
      queryParameters: {
        if (role != null && role.isNotEmpty) 'role': role,
      },
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = Map<String, dynamic>.from(response.data as Map);
      if (data.containsKey('recommendations') &&
          !data.containsKey('recommendedProfiles')) {
        data['recommendedProfiles'] = data['recommendations'];
      }
      if (data.containsKey('opportunities') &&
          !data.containsKey('nearbyOpportunities')) {
        data['nearbyOpportunities'] = data['opportunities'];
      }
      if (data.containsKey('campaignPipeline') &&
          !data.containsKey('activeCampaigns')) {
        data['activeCampaigns'] = data['campaignPipeline'];
      }
      return data;
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load home dashboard from backend',
    );
  }

  // 2. Active user projects (used cleanly on D01/D02 when available; returns [] if none/404)
  Future<List<Map<String, dynamic>>> getMyProjects() async {
    try {
      final response = await _dio.get('/api/v1/projects');
      if (response.statusCode == 200 && response.data != null) {
        final raw = response.data is List
            ? response.data as List
            : ((response.data as Map)['items'] as List? ?? const []);
        return raw
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
    } catch (e) {
      debugPrint('ModuleDRemoteDataSource.getMyProjects error: $e');
    }
    return const [];
  }

  // 3. Professional availability persistence (only ProfessionalProfile supports isAvailable in backend)
  Future<bool> updateProfessionalAvailability(bool isAvailable) async {
    final response = await _dio.put(
      '/api/v1/profiles/professional',
      data: {'isAvailable': isAvailable},
    );
    return response.statusCode == 200;
  }

  // 4. Discover / Search with CancelToken & Filter params
  Future<DiscoverPageResult> getDiscoverPaged({
    required FilterState filter,
    String? query,
    String? cursor,
    CancelToken? cancelToken,
  }) async {
    final queryParams = <String, dynamic>{
      'role': filter.role.keyName,
      'sort': filter.sortOption,
    };
    if (filter.verifiedOnly) {
      queryParams['verifiedOnly'] = true;
    }
    if (filter.availableImmediately) {
      queryParams['availableNow'] = true;
    }
    if (filter.hasPortfolio) {
      queryParams['hasPortfolio'] = true;
    }
    if (filter.isRatingFiltered) {
      queryParams['minRating'] = filter.minRating;
    }
    if (filter.minBudget > 0) {
      queryParams['minRate'] = filter.minBudget.toInt();
    }
    if (filter.maxBudget > 0 && filter.maxBudget < 100000) {
      queryParams['maxRate'] = filter.maxBudget.toInt();
    }
    if (filter.minFollowers > 0) {
      queryParams['minFollowers'] = filter.minFollowers.toInt();
    }
    if (filter.maxFollowers > 0 && filter.maxFollowers < 500000) {
      queryParams['maxFollowers'] = filter.maxFollowers.toInt();
    }
    if (query != null && query.trim().isNotEmpty) {
      queryParams['q'] = query.trim();
    }
    if (filter.city != null && filter.city!.trim().isNotEmpty) {
      queryParams['city'] = filter.city!.trim();
    }
    if (filter.categories.isNotEmpty) {
      queryParams['category'] = filter.categories.first;
    }
    if (cursor != null && cursor.isNotEmpty) {
      queryParams['cursor'] = cursor;
    }

    final response = await _dio.get(
      '/api/v1/discover',
      queryParameters: queryParams,
      cancelToken: cancelToken,
    );

    if (response.statusCode == 200 && response.data != null) {
      final data = Map<String, dynamic>.from(response.data as Map);
      final rawItems = data['items'] as List<dynamic>? ?? const [];
      final targetRoleKey = filter.role.keyName.toUpperCase();

      final parsed = rawItems
          .whereType<Map>()
          .map((e) => ProfileCardModel.fromJson(Map<String, dynamic>.from(e)))
          .where((p) {
            if (isCurrentUserId(p.effectiveUserId) || p.isAdminOrStaff) {
              return false;
            }
            if (filter.role == DiscoveryRole.all) return true;
            return p.role.toUpperCase() == targetRoleKey;
          })
          .toList();

      return DiscoverPageResult(
        items: parsed,
        totalCount: (data['totalCount'] as num?)?.toInt() ?? parsed.length,
        nextCursor: data['nextCursor'] as String?,
        hasMore: data['hasMore'] as bool? ?? false,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to fetch discovery results from backend',
    );
  }

  Future<List<ProfileCardModel>> getDiscover({
    required FilterState filter,
    String? query,
    CancelToken? cancelToken,
  }) async {
    final res = await getDiscoverPaged(
      filter: filter,
      query: query,
      cancelToken: cancelToken,
    );
    return res.items;
  }

  // 5. Autocomplete
  Future<List<AutocompleteSuggestion>> getAutocomplete(
    String prefix, {
    CancelToken? cancelToken,
  }) async {
    if (prefix.trim().isEmpty) return [];
    try {
      final response = await _dio.get(
        '/api/v1/search/autocomplete',
        queryParameters: {'q': prefix.trim()},
        cancelToken: cancelToken,
      );
      if (response.statusCode == 200 && response.data != null) {
        final data = response.data as Map<String, dynamic>;
        if (data['suggestions'] is List) {
          final suggestions = data['suggestions'] as List<dynamic>;
          return suggestions
              .whereType<Map>()
              .map(
                (e) =>
                    AutocompleteSuggestion.fromJson(Map<String, dynamic>.from(e)),
              )
              .where(
                (s) =>
                    s.category.toLowerCase() != 'profile' ||
                    (!isCurrentUserId(s.profileId) && !s.isAdminOrStaff),
              )
              .toList();
        }
        final list = <AutocompleteSuggestion>[];
        if (data['profiles'] is List) {
          for (final p in (data['profiles'] as List)) {
            if (p is! Map) continue;
            final profileId = (p['userId'] ?? p['id'])?.toString();
            final role = p['role']?.toString();
            final isAdmin =
                p['isAdmin'] == true ||
                role?.toUpperCase() == 'ADMIN' ||
                role?.toUpperCase() == 'SUPER_ADMIN';
            if (isCurrentUserId(profileId) || isAdmin) continue;
            final handle = (p['handle'] ?? '').toString().trim();
            final name = (p['name'] ?? '').toString().trim();
            list.add(
              AutocompleteSuggestion(
                text: handle.isNotEmpty ? '$name ($handle)' : name,
                category: 'Profile',
                icon: '👤',
                avatarUrl: p['avatarUrl']?.toString(),
                profileId: profileId,
                role: role,
                isAdmin: isAdmin,
              ),
            );
          }
        }
        if (data['niches'] is List) {
          for (final n in (data['niches'] as List)) {
            list.add(
              AutocompleteSuggestion(
                text: n.toString(),
                category: 'Niche',
                icon: '🎨',
              ),
            );
          }
        }
        if (data['skills'] is List) {
          for (final s in (data['skills'] as List)) {
            list.add(
              AutocompleteSuggestion(
                text: s.toString(),
                category: 'Skill',
                icon: '⚡',
              ),
            );
          }
        }
        if (data['locations'] is List) {
          for (final l in (data['locations'] as List)) {
            list.add(
              AutocompleteSuggestion(
                text: l.toString(),
                category: 'Location',
                icon: '📍',
              ),
            );
          }
        }
        return list;
      }
    } catch (e) {
      if (e is DioException && CancelToken.isCancel(e)) {
        return [];
      }
      debugPrint('ModuleDRemoteDataSource.getAutocomplete error: $e');
    }
    return [];
  }

  // 6. Recommendations ("For You" - SOW §13)
  Future<List<ProfileCardModel>> getRecommendations({
    String? role,
    CancelToken? cancelToken,
  }) async {
    final response = await _dio.get(
      '/api/v1/discover/recommendations',
      queryParameters: {
        if (role != null && role.isNotEmpty) 'role': role,
      },
      cancelToken: cancelToken,
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data as Map<String, dynamic>;
      final rawItems = data['recommendations'] ?? data['items'] ?? const [];
      final items = rawItems as List<dynamic>;
      return items
          .whereType<Map>()
          .map((e) => ProfileCardModel.fromJson(Map<String, dynamic>.from(e)))
          .where((p) => !isCurrentUserId(p.effectiveUserId) && !p.isAdminOrStaff)
          .toList();
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to fetch recommendations from backend',
    );
  }

  // 7. Public Profile (visibility-enforced primary + real reputation/reviews/portfolio/saved enrichment)
  Future<PublicProfileModel> getPublicProfile(
    String id, {
    String? roleHint,
  }) async {
    final cleanId = id.trim();
    Map<String, dynamic> primaryJson;

    if (cleanId == 'self' || cleanId == 'me') {
      final selfResp = await _dio.get('/api/v1/profile/$cleanId');
      if (selfResp.statusCode != 200 || selfResp.data == null) {
        throw DioException(
          requestOptions: selfResp.requestOptions,
          response: selfResp,
          error: 'Failed to load profile',
        );
      }
      primaryJson = Map<String, dynamic>.from(selfResp.data as Map);
    } else {
      final preferBrand = roleHint?.toUpperCase() == 'BRAND';
      final firstPath = preferBrand
          ? '/api/v1/profiles/public/brand/$cleanId'
          : '/api/v1/profiles/public/creator/$cleanId';
      final secondPath = preferBrand
          ? '/api/v1/profiles/public/creator/$cleanId'
          : '/api/v1/profiles/public/brand/$cleanId';

      Response? response;
      bool usedModuleDFallback = false;
      try {
        response = await _dio.get(firstPath);
      } on DioException catch (e) {
        if (e.response?.statusCode == 404) {
          try {
            response = await _dio.get(secondPath);
          } on DioException catch (e2) {
            if (e2.response?.statusCode == 404) {
              response = await _dio.get('/api/v1/profile/$cleanId');
              usedModuleDFallback = true;
            } else {
              rethrow;
            }
          }
        } else {
          rethrow;
        }
      }
      if (response.statusCode != 200 || response.data == null) {
        throw DioException(
          requestOptions: response.requestOptions,
          response: response,
          error: 'Failed to fetch public profile for ID: $cleanId',
        );
      }
      primaryJson = Map<String, dynamic>.from(response.data as Map);

      // Optionally merge activeBriefs/userId/social/handle metadata from /api/v1/profile/:id
      if (!usedModuleDFallback) {
        final moduleDSummary = await _safeGetMap('/api/v1/profile/$cleanId');
        if (moduleDSummary != null) {
          primaryJson.putIfAbsent('userId', () => moduleDSummary['userId']);
          if ((primaryJson['handle'] as String? ?? '').isEmpty &&
              moduleDSummary['handle'] != null) {
            primaryJson['handle'] = moduleDSummary['handle'];
          }
          if (moduleDSummary['followersCount'] != null) {
            primaryJson.putIfAbsent(
              'followersCount',
              () => moduleDSummary['followersCount'],
            );
          }
          if (moduleDSummary['followersFormatted'] != null) {
            primaryJson.putIfAbsent(
              'followersFormatted',
              () => moduleDSummary['followersFormatted'],
            );
          }
          if (moduleDSummary['activeBriefs'] != null &&
              primaryJson['activeBriefs'] == null) {
            primaryJson['activeBriefs'] = moduleDSummary['activeBriefs'];
          }
          if (moduleDSummary['socialLinks'] != null &&
              (primaryJson['socialLinks'] as List?)?.isEmpty != false) {
            primaryJson['socialLinks'] = moduleDSummary['socialLinks'];
          }
          if (moduleDSummary['role'] != null && primaryJson['role'] == null) {
            primaryJson['role'] = moduleDSummary['role'];
          }
        }
      }
    }

    final resolvedUserId =
        (primaryJson['userId'] as String?)?.trim().isNotEmpty == true
        ? (primaryJson['userId'] as String).trim()
        : (primaryJson['id'] as String? ?? cleanId);

    // Enrich with real reviews, reputation, portfolio, shortlist, and follow status in parallel.
    final results = await Future.wait<dynamic>([
      _safeGetMap('/api/v1/users/$resolvedUserId/reputation'),
      _safeGetMap('/api/v1/users/$resolvedUserId/reviews', query: {'limit': 10}),
      _safeGetListOrItems('/api/v1/portfolio/users/$resolvedUserId'),
      _safeGetMap('/api/v1/saved-creators/check/$resolvedUserId'),
      _safeGetMap('/api/v1/users/$resolvedUserId/follow-status'),
    ]);

    final repMap = results[0] as Map<String, dynamic>?;
    if (repMap != null) {
      if (repMap['averageRating'] != null) {
        primaryJson['rating'] = repMap['averageRating'];
      }
      if (repMap['totalReviews'] != null) {
        primaryJson['reviewCount'] = repMap['totalReviews'];
      }
      if (repMap['completedProjectCount'] != null) {
        primaryJson['collabsCompleted'] = repMap['completedProjectCount'];
      }
    }

    final reviewsMap = results[1] as Map<String, dynamic>?;
    if (reviewsMap != null && reviewsMap['items'] is List) {
      final list = reviewsMap['items'] as List;
      primaryJson['reviews'] = list;
      if (list.isNotEmpty && primaryJson['latestReview'] == null && list.first is Map) {
        primaryJson['latestReview'] = Map<String, dynamic>.from(
          list.first as Map,
        );
      }
    }

    final portfolioList = results[2] as List<dynamic>;
    if (portfolioList.isNotEmpty &&
        ((primaryJson['portfolio'] as List?)?.isEmpty ?? true) &&
        ((primaryJson['portfolioItems'] as List?)?.isEmpty ?? true)) {
      primaryJson['portfolioItems'] = portfolioList;
    }

    final savedMap = results[3] as Map<String, dynamic>?;
    if (savedMap != null && savedMap['isSaved'] is bool) {
      primaryJson['isSaved'] = savedMap['isSaved'] as bool;
    }

    final followMap = results[4] as Map<String, dynamic>?;
    if (followMap != null) {
      if (followMap['following'] is bool) {
        primaryJson['isFollowing'] = followMap['following'] as bool;
      }
      if (followMap['followersCount'] is num) {
        primaryJson['followersCount'] = followMap['followersCount'];
      }
      if (followMap['followingCount'] is num) {
        primaryJson['followingCount'] = followMap['followingCount'];
      }
    }

    return PublicProfileModel.fromJson(primaryJson);
  }

  Future<Map<String, dynamic>?> _safeGetMap(
    String path, {
    Map<String, dynamic>? query,
  }) async {
    try {
      final r = await _dio.get(path, queryParameters: query);
      if (r.statusCode == 200 && r.data is Map) {
        return Map<String, dynamic>.from(r.data as Map);
      }
    } catch (_) {}
    return null;
  }

  Future<List<dynamic>> _safeGetListOrItems(String path) async {
    try {
      final r = await _dio.get(path);
      if (r.statusCode == 200 && r.data != null) {
        if (r.data is List) return r.data as List;
        if (r.data is Map && (r.data as Map)['items'] is List) {
          return (r.data as Map)['items'] as List;
        }
      }
    } catch (_) {}
    return const [];
  }

  // 8. Connect Request (Quota enforced by Redis/server + tracked locally per day)
  Future<ConnectionRequestResult> sendConnectionRequestWithResult(
    String targetUserId, {
    String? note,
  }) async {
    await initQuota();
    if (_dailyConnectionsRemaining <= 0) {
      return const ConnectionRequestResult(
        success: false,
        remainingQuota: 0,
        quotaExceeded: true,
        errorMessage: 'Daily connection limit reached.',
      );
    }

    try {
      final response = await _dio.post(
        '/api/v1/connections/request',
        data: {
          'targetUserId': targetUserId,
          'note': note ?? 'Hi, I would love to collaborate on upcoming campaigns!',
        },
      );
      if (response.statusCode == 200 || response.statusCode == 201) {
        final data = response.data as Map<String, dynamic>?;
        final quota = data?['remainingQuota'] is int
            ? data!['remainingQuota'] as int
            : (_dailyConnectionsRemaining - 1).clamp(0, 5);
        _dailyConnectionsRemaining = quota;
        final prefs = await SharedPreferences.getInstance();
        await prefs.setInt(_quotaRemainingKey, _dailyConnectionsRemaining);
        return ConnectionRequestResult(
          success: data?['success'] as bool? ?? true,
          connectionId: data?['connectionId'] as String?,
          remainingQuota: quota,
        );
      }
      return const ConnectionRequestResult(
        success: false,
        errorMessage: 'Could not send connection request.',
      );
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      if (status == 429) {
        _dailyConnectionsRemaining = 0;
        final prefs = await SharedPreferences.getInstance();
        await prefs.setInt(_quotaRemainingKey, 0);
        return const ConnectionRequestResult(
          success: false,
          remainingQuota: 0,
          quotaExceeded: true,
          errorMessage: 'Daily connection limit reached.',
        );
      }
      final detail = e.response?.data is Map
          ? ((e.response!.data as Map)['detail'] ??
                  (e.response!.data as Map)['message'])
              ?.toString()
          : null;
      return ConnectionRequestResult(
        success: false,
        errorMessage: detail ?? 'Could not send connection request right now.',
      );
    }
  }

  Future<bool> sendConnectionRequest(String targetUserId, {String? note}) async {
    final result = await sendConnectionRequestWithResult(
      targetUserId,
      note: note,
    );
    return result.success;
  }

  // 8b. Follow / Unfollow / Status / Lists (/api/v1/users/:id/follow*)
  Future<FollowActionResultModel> followUser(String targetUserId) async {
    final cleanId = targetUserId.trim();
    if (cleanId.isEmpty) {
      throw ArgumentError('Target user ID cannot be empty.');
    }
    try {
      final response = await _dio.post('/api/v1/users/$cleanId/follow');
      final data = response.data is Map
          ? Map<String, dynamic>.from(response.data as Map)
          : <String, dynamic>{};
      return FollowActionResultModel.fromJson({
        'following': true,
        'followingId': cleanId,
        ...data,
      });
    } on DioException catch (e) {
      throw AppErrorHandler.parse(e).message;
    }
  }

  Future<FollowActionResultModel> unfollowUser(String targetUserId) async {
    final cleanId = targetUserId.trim();
    if (cleanId.isEmpty) {
      throw ArgumentError('Target user ID cannot be empty.');
    }
    try {
      final response = await _dio.delete('/api/v1/users/$cleanId/follow');
      final data = response.data is Map
          ? Map<String, dynamic>.from(response.data as Map)
          : <String, dynamic>{};
      return FollowActionResultModel.fromJson({
        'following': false,
        'followingId': cleanId,
        ...data,
      });
    } on DioException catch (e) {
      throw AppErrorHandler.parse(e).message;
    }
  }

  Future<FollowStatusModel?> getFollowStatus(String targetUserId) async {
    final cleanId = targetUserId.trim();
    if (cleanId.isEmpty) return null;
    final map = await _safeGetMap('/api/v1/users/$cleanId/follow-status');
    if (map == null) return null;
    return FollowStatusModel.fromJson(map);
  }

  Future<FollowListPage> getFollowers(
    String targetUserId, {
    String? cursor,
    int limit = 20,
  }) async {
    final cleanId = targetUserId.trim();
    if (cleanId.isEmpty) return const FollowListPage(items: []);
    try {
      final response = await _dio.get(
        '/api/v1/users/$cleanId/followers',
        queryParameters: {
          'limit': limit,
          if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
        },
      );
      if (response.statusCode == 200 && response.data is Map) {
        return FollowListPage.fromJson(
          Map<String, dynamic>.from(response.data as Map),
        );
      }
      return const FollowListPage(items: []);
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) {
        return const FollowListPage(items: []);
      }
      throw AppErrorHandler.parse(e).message;
    }
  }

  Future<FollowListPage> getFollowing(
    String targetUserId, {
    String? cursor,
    int limit = 20,
  }) async {
    final cleanId = targetUserId.trim();
    if (cleanId.isEmpty) return const FollowListPage(items: []);
    try {
      final response = await _dio.get(
        '/api/v1/users/$cleanId/following',
        queryParameters: {
          'limit': limit,
          if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
        },
      );
      if (response.statusCode == 200 && response.data is Map) {
        return FollowListPage.fromJson(
          Map<String, dynamic>.from(response.data as Map),
        );
      }
      return const FollowListPage(items: []);
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) {
        return const FollowListPage(items: []);
      }
      throw AppErrorHandler.parse(e).message;
    }
  }

  // 9. Saved Creators / Shortlist (real /api/v1/saved-creators endpoints)
  Future<bool> saveCreator(String creatorUserId) async {
    final response = await _dio.post(
      '/api/v1/saved-creators',
      data: {'creatorId': creatorUserId},
    );
    return response.statusCode == 200 || response.statusCode == 201;
  }

  Future<bool> unsaveCreator(String creatorUserId) async {
    final response = await _dio.delete('/api/v1/saved-creators/$creatorUserId');
    return response.statusCode == 200 || response.statusCode == 204;
  }

  Future<List<Map<String, dynamic>>> getSavedCreators() async {
    final response = await _dio.get('/api/v1/saved-creators');
    if (response.statusCode == 200 && response.data is Map) {
      final items = (response.data as Map)['items'] as List? ?? const [];
      return items
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    return const [];
  }

  // 10. Block & Unblock User (POP-D04 -> authoritative /api/v1/blocks)
  Future<bool> blockUser(String targetUserId, {String? reason}) async {
    try {
      final response = await _dio.post(
        '/api/v1/blocks',
        data: {
          'targetUserId': targetUserId,
          if (reason != null && reason.trim().isNotEmpty)
            'reason': reason.trim(),
        },
      );
      return response.statusCode == 200 || response.statusCode == 201;
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) {
        final fallback = await _dio.post(
          '/api/v1/users/block',
          data: {
            'targetUserId': targetUserId,
            'reason': reason ?? 'Blocked via profile options',
          },
        );
        return fallback.statusCode == 200 || fallback.statusCode == 201;
      }
      return false;
    }
  }

  Future<bool> unblockUser(String targetUserIdOrBlockId) async {
    try {
      final response = await _dio.delete('/api/v1/blocks/$targetUserIdOrBlockId');
      return response.statusCode == 200 || response.statusCode == 204;
    } on DioException {
      return false;
    }
  }

  // 11. Report User (POP-D05 -> real POST /api/v1/reports)
  static String normalizeReportCategory(String rawReason) {
    final upper = rawReason.toUpperCase().trim();
    if (upper.contains('HARASS')) return 'HARASSMENT';
    if (upper.contains('ABUSE') || upper.contains('OFFENSIVE')) return 'ABUSE';
    if (upper.contains('SCAM') ||
        upper.contains('PAYMENT') ||
        upper.contains('FAKE') ||
        upper.contains('IMPERSONAT') ||
        upper.contains('PHISH')) {
      return 'SCAM';
    }
    if (upper.contains('INAPPROPRIATE')) return 'INAPPROPRIATE_CONTENT';
    if (upper.contains('SPAM') || upper.contains('MISLEADING')) return 'SPAM';
    if (const {
      'SPAM',
      'HARASSMENT',
      'ABUSE',
      'SCAM',
      'INAPPROPRIATE_CONTENT',
      'MALICIOUS_FILE',
      'OTHER',
    }.contains(upper)) {
      return upper;
    }
    return 'OTHER';
  }

  Future<bool> reportUser(
    String targetUserId,
    String reason,
    String details,
  ) async {
    final validCategory = normalizeReportCategory(reason);
    final trimmed = details.trim();
    final validDetails = trimmed.length >= 10
        ? trimmed
        : '$trimmed (Reason: $reason - submitted via app)';
    final response = await _dio.post(
      '/api/v1/reports',
      data: {
        'targetType': 'USER',
        'targetId': targetUserId,
        'category': validCategory,
        'details': validDetails,
      },
    );
    return response.statusCode == 200 || response.statusCode == 201;
  }

  // 12. Notifications (D04)
  Future<NotificationPageResult> getNotificationsPage({
    String? cursor,
    bool unreadOnly = false,
  }) async {
    final response = await _dio.get(
      '/api/v1/notifications',
      queryParameters: {
        if (cursor != null && cursor.isNotEmpty) 'cursor': cursor,
        if (unreadOnly) 'unreadOnly': true,
      },
    );
    if (response.statusCode == 200 && response.data != null) {
      final data = response.data;
      if (data is List) {
        final parsed = data
            .whereType<Map>()
            .map(
              (e) => NotificationItemModel.fromJson(Map<String, dynamic>.from(e)),
            )
            .toList();
        return NotificationPageResult(
          items: parsed,
          unreadCount: parsed.where((n) => n.isUnread).length,
        );
      }
      final map = Map<String, dynamic>.from(data as Map);
      final list = (map['items'] as List<dynamic>? ?? const []);
      final parsed = list
          .whereType<Map>()
          .map(
            (e) => NotificationItemModel.fromJson(Map<String, dynamic>.from(e)),
          )
          .toList();
      final unread = (map['unreadCount'] as num?)?.toInt() ??
          parsed.where((n) => n.isUnread).length;
      return NotificationPageResult(
        items: parsed,
        unreadCount: unread,
        nextCursor: map['nextCursor'] as String?,
        hasMore: map['hasMore'] as bool? ?? false,
      );
    }
    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Failed to load notifications',
    );
  }

  Future<List<NotificationItemModel>> getNotifications() async {
    try {
      final page = await getNotificationsPage();
      return page.items;
    } catch (e) {
      debugPrint('ModuleDRemoteDataSource.getNotifications error: $e');
      return [];
    }
  }

  Future<bool> markNotificationRead(String id) async {
    try {
      final response = await _dio.patch('/api/v1/notifications/$id/read');
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<bool> markAllNotificationsRead() async {
    try {
      final response = await _dio.post('/api/v1/notifications/read-all');
      return response.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  // 13. Collaboration Invitations / Requests Lifecycle
  Future<CollaborationRequestModel?> getInvitation(String id) async {
    try {
      final response = await _dio.get('/api/v1/invitations/$id');
      if (response.statusCode == 200 && response.data != null) {
        return CollaborationRequestModel.fromJson(
          Map<String, dynamic>.from(response.data as Map),
        );
      }
    } catch (e) {
      debugPrint('ModuleDRemoteDataSource.getInvitation error: $e');
    }
    return null;
  }

  Future<bool> acceptInvitation(String id) async {
    try {
      final response = await _dio.post('/api/v1/invitations/$id/accept');
      return response.statusCode == 200;
    } catch (e) {
      debugPrint('ModuleDRemoteDataSource.acceptInvitation error: $e');
      return false;
    }
  }

  Future<bool> declineInvitation(String id) async {
    try {
      final response = await _dio.post('/api/v1/invitations/$id/decline');
      return response.statusCode == 200;
    } catch (e) {
      debugPrint('ModuleDRemoteDataSource.declineInvitation error: $e');
      return false;
    }
  }
}
