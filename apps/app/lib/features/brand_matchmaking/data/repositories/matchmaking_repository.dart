import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import '../../../../core/network/api_client.dart';
import '../../../discovery/data/datasources/module_d_remote_datasource.dart';
import '../../../discovery/domain/entities/discovery_entities.dart';
import '../../domain/entities/creator_match.dart';
import '../../domain/entities/search_requirements.dart';
import '../services/discovery_query_builder.dart';
import '../services/matchmaking_ranking_service.dart';

class DiscoverySearchFetchResult {
  final List<ProfileCardModel> cards;
  final DiscoveryQuery query;
  final int totalFromApi;
  final bool cappedAtApiLimit;

  const DiscoverySearchFetchResult({
    required this.cards,
    required this.query,
    required this.totalFromApi,
    this.cappedAtApiLimit = false,
  });
}

abstract class MatchmakingRepository {
  Future<DiscoverySearchFetchResult> fetchCandidates({
    required SearchRequirements requirements,
    CancelToken? cancelToken,
  });

  Future<Map<String, PublicProfileModel>> enrichTopCandidates({
    required List<ProfileCardModel> candidates,
    required SearchRequirements requirements,
    required String ownerUserId,
    int maxToEnrich = 12,
    CancelToken? cancelToken,
  });

  Future<PublicProfileModel?> fetchPublicProfile(
    String userIdOrProfileId, {
    String? ownerUserId,
    String? roleHint,
  });

  Future<List<SavedCreatorRecord>> getSavedCreators();
  Future<bool> saveCreator(String creatorUserId);
  Future<bool> unsaveCreator(String creatorUserId);

  Future<List<ShortlistCollection>> getShortlists();
  Future<ShortlistCollection?> createShortlist({
    required String name,
    String? description,
  });
  Future<bool> addCreatorToShortlist({
    required String shortlistId,
    required String creatorUserId,
    String? note,
  });
  Future<bool> removeCreatorFromShortlist({
    required String shortlistId,
    required String creatorUserId,
  });
  Future<bool> deleteShortlist(String shortlistId);

  Future<List<SearchHistoryEntry>> loadSearchHistory(String ownerUserId);
  Future<void> saveSearchHistoryEntry(SearchHistoryEntry entry);
  Future<void> renameSearchHistoryEntry({
    required String ownerUserId,
    required String entryId,
    required String newTitle,
  });
  Future<void> deleteSearchHistoryEntry({
    required String ownerUserId,
    required String entryId,
  });

  void clearSessionCache();
}

class MatchmakingRepositoryImpl implements MatchmakingRepository {
  final Dio _dio;
  final ModuleDRemoteDataSource _moduleD;

  /// Session-scoped public profile cache keyed by `ownerUserId:profileId`.
  final Map<String, PublicProfileModel> _profileCache = {};
  final Map<String, List<SearchHistoryEntry>> _sessionHistoryByUser = {};
  String _cachedOwnerUserId = '';

  MatchmakingRepositoryImpl({
    Dio? dio,
    ModuleDRemoteDataSource? moduleD,
  }) : _dio = dio ?? ApiClient.createDio(),
       _moduleD = moduleD ?? ModuleDRemoteDataSource(dio: dio);

  @override
  void clearSessionCache() {
    _profileCache.clear();
    _sessionHistoryByUser.clear();
    _cachedOwnerUserId = '';
  }

  void _ensureOwnerScope(String ownerUserId) {
    if (ownerUserId.isNotEmpty && _cachedOwnerUserId != ownerUserId) {
      _profileCache.clear();
      _cachedOwnerUserId = ownerUserId;
    }
  }

  @override
  Future<DiscoverySearchFetchResult> fetchCandidates({
    required SearchRequirements requirements,
    CancelToken? cancelToken,
  }) async {
    final builtQuery = DiscoveryQueryBuilder.build(requirements);
    final queryParams = builtQuery.toQueryParameters();

    final response = await _dio.get(
      '/api/v1/discover',
      queryParameters: queryParams,
      cancelToken: cancelToken,
    );

    if (response.statusCode == 200 && response.data is Map) {
      final data = Map<String, dynamic>.from(response.data as Map);
      final rawItems = data['items'] as List<dynamic>? ?? const [];
      final parsed = rawItems
          .whereType<Map>()
          .map((e) => ProfileCardModel.fromJson(Map<String, dynamic>.from(e)))
          .where((card) {
            if (requirements.role == 'ALL') return true;
            return card.role.toUpperCase() == requirements.role.toUpperCase();
          })
          .toList();

      final totalFromApi = (data['totalCount'] as num?)?.toInt() ?? parsed.length;
      return DiscoverySearchFetchResult(
        cards: parsed,
        query: builtQuery,
        totalFromApi: totalFromApi,
        cappedAtApiLimit: parsed.length >= 50 || totalFromApi >= 50,
      );
    }

    throw DioException(
      requestOptions: response.requestOptions,
      response: response,
      error: 'Could not load creator discovery profiles.',
    );
  }

  @override
  Future<Map<String, PublicProfileModel>> enrichTopCandidates({
    required List<ProfileCardModel> candidates,
    required SearchRequirements requirements,
    required String ownerUserId,
    int maxToEnrich = 12,
    CancelToken? cancelToken,
  }) async {
    _ensureOwnerScope(ownerUserId);

    // Pre-rank with card-only data so we enrich only the highest-potential candidates.
    final preRanked = MatchmakingRankingService.rank(
      cards: candidates,
      enrichedProfiles: const {},
      req: requirements.copyWith(resultCount: maxToEnrich),
    ).combined;

    final orderedIds = <String>[];
    for (final m in preRanked) {
      final id = m.userId.isNotEmpty ? m.userId : m.profileId;
      if (id.isNotEmpty && !orderedIds.contains(id)) {
        orderedIds.add(id);
      }
      if (orderedIds.length >= maxToEnrich) break;
    }

    // Also include remaining candidates up to maxToEnrich if preRanked had fewer
    if (orderedIds.length < maxToEnrich) {
      for (final card in candidates) {
        final id = card.effectiveUserId;
        if (id.isNotEmpty && !orderedIds.contains(id)) {
          orderedIds.add(id);
        }
        if (orderedIds.length >= maxToEnrich) break;
      }
    }

    final result = <String, PublicProfileModel>{};
    final toFetch = <String>[];
    for (final id in orderedIds) {
      final cacheKey = '$ownerUserId:$id';
      if (_profileCache.containsKey(cacheKey)) {
        result[id] = _profileCache[cacheKey]!;
      } else {
        toFetch.add(id);
      }
    }

    // Bounded worker pool (max concurrency 3)
    var cursor = 0;
    Future<void> worker() async {
      while (cursor < toFetch.length) {
        if (cancelToken?.isCancelled ?? false) return;
        final id = toFetch[cursor++];
        try {
          final profile = await _moduleD.getPublicProfile(id, roleHint: 'CREATOR');
          if (cancelToken?.isCancelled ?? false) return;
          _profileCache['$ownerUserId:$id'] = profile;
          result[id] = profile;
        } catch (e) {
          if (e is DioException && CancelToken.isCancel(e)) return;
          debugPrint('MatchmakingRepository enrich ($id) skipped: $e');
        }
      }
    }

    final poolSize = toFetch.length < 3 ? toFetch.length : 3;
    if (poolSize > 0) {
      await Future.wait(List.generate(poolSize, (_) => worker()));
    }
    return result;
  }

  @override
  Future<PublicProfileModel?> fetchPublicProfile(
    String userIdOrProfileId, {
    String? ownerUserId,
    String? roleHint,
  }) async {
    final owner = ownerUserId ?? _cachedOwnerUserId;
    _ensureOwnerScope(owner);
    final key = '$owner:$userIdOrProfileId';
    if (_profileCache.containsKey(key)) return _profileCache[key];
    try {
      final profile = await _moduleD.getPublicProfile(
        userIdOrProfileId,
        roleHint: roleHint,
      );
      _profileCache[key] = profile;
      return profile;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<List<SavedCreatorRecord>> getSavedCreators() async {
    final items = await _moduleD.getSavedCreators();
    return items.map(SavedCreatorRecord.fromJson).toList();
  }

  @override
  Future<bool> saveCreator(String creatorUserId) =>
      _moduleD.saveCreator(creatorUserId);

  @override
  Future<bool> unsaveCreator(String creatorUserId) =>
      _moduleD.unsaveCreator(creatorUserId);

  @override
  Future<List<ShortlistCollection>> getShortlists() async {
    final response = await _dio.get('/api/v1/shortlists');
    if (response.statusCode == 200) {
      final data = response.data;
      final list = data is List
          ? data
          : (data is Map ? (data['items'] ?? data['shortlists'] ?? const []) : const []);
      return (list as List)
          .whereType<Map>()
          .map((e) => ShortlistCollection.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    }
    return const [];
  }

  @override
  Future<ShortlistCollection?> createShortlist({
    required String name,
    String? description,
  }) async {
    final response = await _dio.post(
      '/api/v1/shortlists',
      data: {
        'name': name.trim(),
        if (description != null && description.trim().isNotEmpty)
          'description': description.trim(),
      },
    );
    if ((response.statusCode == 200 || response.statusCode == 201) &&
        response.data is Map) {
      return ShortlistCollection.fromJson(
        Map<String, dynamic>.from(response.data as Map),
      );
    }
    return null;
  }

  @override
  Future<bool> addCreatorToShortlist({
    required String shortlistId,
    required String creatorUserId,
    String? note,
  }) async {
    final response = await _dio.post(
      '/api/v1/shortlists/$shortlistId/members',
      data: {
        'creatorId': creatorUserId,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
      },
    );
    return response.statusCode == 200 || response.statusCode == 201;
  }

  @override
  Future<bool> removeCreatorFromShortlist({
    required String shortlistId,
    required String creatorUserId,
  }) async {
    final response = await _dio.delete(
      '/api/v1/shortlists/$shortlistId/members/$creatorUserId',
    );
    return response.statusCode == 200 || response.statusCode == 204;
  }

  @override
  Future<bool> deleteShortlist(String shortlistId) async {
    final response = await _dio.delete('/api/v1/shortlists/$shortlistId');
    return response.statusCode == 200 || response.statusCode == 204;
  }

  // ===== In-Memory Session Search History (Backend search-history API not yet implemented) =====

  @override
  Future<List<SearchHistoryEntry>> loadSearchHistory(String ownerUserId) async {
    final entries = List<SearchHistoryEntry>.from(
      _sessionHistoryByUser[ownerUserId] ?? const [],
    )..sort((a, b) => b.updatedAt.compareTo(a.updatedAt));
    return entries;
  }

  @override
  Future<void> saveSearchHistoryEntry(SearchHistoryEntry entry) async {
    final current = List<SearchHistoryEntry>.from(
      _sessionHistoryByUser[entry.ownerUserId] ?? const [],
    );
    final idx = current.indexWhere((e) => e.id == entry.id);
    if (idx >= 0) {
      current[idx] = entry;
    } else {
      current.insert(0, entry);
    }
    _sessionHistoryByUser[entry.ownerUserId] = current.take(40).toList();
  }

  @override
  Future<void> renameSearchHistoryEntry({
    required String ownerUserId,
    required String entryId,
    required String newTitle,
  }) async {
    final current = _sessionHistoryByUser[ownerUserId];
    if (current == null) return;
    _sessionHistoryByUser[ownerUserId] = current.map((e) {
      if (e.id != entryId) return e;
      return e.copyWith(
        title: newTitle.trim().isEmpty ? e.title : newTitle.trim(),
        updatedAt: DateTime.now(),
      );
    }).toList();
  }

  @override
  Future<void> deleteSearchHistoryEntry({
    required String ownerUserId,
    required String entryId,
  }) async {
    final current = _sessionHistoryByUser[ownerUserId];
    if (current == null) return;
    _sessionHistoryByUser[ownerUserId] =
        current.where((e) => e.id != entryId).toList();
  }
}
