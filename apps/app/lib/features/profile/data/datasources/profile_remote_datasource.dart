import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart' show kReleaseMode;
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/config/env_config.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/logging/app_logger.dart';
import '../../../../core/network/api_client.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../domain/entities/taxonomy_data.dart';

class ProfileRemoteException implements Exception {
  final int? statusCode;
  final String? code;
  final String message;
  final bool isNetworkError;

  const ProfileRemoteException({
    this.statusCode,
    this.code,
    required this.message,
    this.isNetworkError = false,
  });

  bool get isUnauthorized => statusCode == 401;
  bool get isNotFound => statusCode == 404;

  @override
  String toString() => message;
}

class ProfileRemoteDataSource {
  static const Duration _requestTimeout = Duration(seconds: 10);

  final http.Client _httpClient;
  final bool _hasCustomHttpClient;

  ProfileRemoteDataSource({http.Client? httpClient})
    : _httpClient = httpClient ?? http.Client(),
      _hasCustomHttpClient = httpClient != null;

  Future<String?> _getValidToken([String? customToken]) async {
    if (customToken != null && customToken.isNotEmpty) return customToken;
    final token = await ApiClient.getValidAccessToken();
    if (token != null && token.isNotEmpty) return token;
    try {
      return Supabase.instance.client.auth.currentSession?.accessToken;
    } catch (_) {
      return null;
    }
  }

  Map<String, String> _buildHeaders(String? token) {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (token != null && token.isNotEmpty) 'Authorization': 'Bearer $token',
    };
  }

  Uri _buildUri(String path) {
    return EnvironmentConfig.normalizeApiUri(path);
  }

  ProfileRemoteException _toException(http.Response response, String fallback) {
    String? code;
    String? requestId;
    String message = fallback;
    try {
      if (response.body.isNotEmpty) {
        final decoded = jsonDecode(response.body);
        if (decoded is Map<String, dynamic>) {
          code = decoded['code'] as String? ?? decoded['error'] as String?;
          requestId = decoded['requestId']?.toString();
          final candidate =
              (decoded['detail'] as String?) ??
              (decoded['message'] as String?) ??
              (decoded['title'] as String?);
          if (candidate != null &&
              response.statusCode < 500 &&
              AppErrorHandler.isSafeUserText(candidate)) {
            message = candidate.trim();
          }
        }
      }
    } catch (_) {}
    if (response.statusCode == 401) {
      message = 'Your session has expired. Please sign in again.';
    } else if (response.statusCode >= 500) {
      message = fallback;
    }
    AppLogger.logError(
      'profile.api',
      'Request failed with status ${response.statusCode}',
      statusCode: response.statusCode,
      errorCode: code,
      requestId: requestId,
    );
    return ProfileRemoteException(
      statusCode: response.statusCode,
      code: code,
      message: message,
    );
  }

  Future<http.Response> _sendRequest(
    Future<http.Response> Function(Map<String, String> headers) requestFn, {
    String? customToken,
    Duration? timeout,
    bool allowHostFailover = true,
  }) async {
    final effectiveTimeout = timeout ?? _requestTimeout;
    try {
      var token = await _getValidToken(customToken);
      var response = await requestFn(
        _buildHeaders(token),
      ).timeout(effectiveTimeout);

      if (response.statusCode == 401 && customToken == null) {
        final bodyStr = response.body;
        if (bodyStr.contains('IDENTITY_NOT_SYNCED') &&
            token != null &&
            token.isNotEmpty) {
          try {
            final savedRole = await AuthLocalDataSource().getSelectedRole();
            await _httpClient
                .post(
                  _buildUri('/auth/sync'),
                  headers: _buildHeaders(token),
                  body: jsonEncode({
                    'preferredRole': (savedRole != null && savedRole.isNotEmpty)
                        ? savedRole.toUpperCase()
                        : 'CREATOR',
                  }),
                )
                .timeout(_requestTimeout);
            response = await requestFn(
              _buildHeaders(token),
            ).timeout(effectiveTimeout);
          } catch (_) {}
        } else {
          try {
            final newToken = await ApiClient.refreshSessionSingleFlight();
            if (newToken != null &&
                newToken.isNotEmpty &&
                newToken != token) {
              response = await requestFn(
                _buildHeaders(newToken),
              ).timeout(effectiveTimeout);
            }
          } catch (_) {}
        }

        if (response.statusCode == 401) {
          final bodyLower = response.body.toLowerCase();
          final isNotSynced =
              bodyLower.contains('identity_not_synced') ||
              bodyLower.contains('not synchronized');
          final isTokenInvalid =
              !isNotSynced &&
              (bodyLower.contains('auth_invalid_token') ||
                  bodyLower.contains('auth_token_expired') ||
                  bodyLower.contains('expired') ||
                  bodyLower.contains('invalid') ||
                  bodyLower.contains('unauthorized'));
          if (isTokenInvalid) {
            try {
              await AuthLocalDataSource().clearUserSession();
              await Supabase.instance.client.auth.signOut();
            } catch (_) {}
            ApiClient.onSessionExpired?.call();
          }
        }
      }

      return response;
    } on TimeoutException catch (e, st) {
      AppLogger.logError('profile.network', e, stackTrace: st);
      throw const ProfileRemoteException(
        message: "We couldn't connect right now. Please try again.",
        isNetworkError: true,
      );
    } on ProfileRemoteException {
      rethrow;
    } on SocketException catch (e, st) {
      if (allowHostFailover &&
          !kReleaseMode &&
          !_hasCustomHttpClient &&
          EnvironmentConfig.currentEnv == AppEnvironment.local) {
        final prevHost = EnvironmentConfig.activeHost;
        await ApiClient.probeBestLocalHost();
        if (EnvironmentConfig.activeHost != prevHost) {
          return _sendRequest(
            requestFn,
            customToken: customToken,
            timeout: timeout,
            allowHostFailover: false,
          );
        }
      }
      AppLogger.logError('profile.network', e, stackTrace: st);
      throw const ProfileRemoteException(
        message: "We couldn't connect right now. Please try again.",
        isNetworkError: true,
      );
    } on http.ClientException catch (e, st) {
      if (allowHostFailover &&
          !kReleaseMode &&
          !_hasCustomHttpClient &&
          EnvironmentConfig.currentEnv == AppEnvironment.local) {
        final prevHost = EnvironmentConfig.activeHost;
        await ApiClient.probeBestLocalHost();
        if (EnvironmentConfig.activeHost != prevHost) {
          return _sendRequest(
            requestFn,
            customToken: customToken,
            timeout: timeout,
            allowHostFailover: false,
          );
        }
      }
      AppLogger.logError('profile.network', e, stackTrace: st);
      throw const ProfileRemoteException(
        message: "We couldn't connect right now. Please try again.",
        isNetworkError: true,
      );
    } catch (e, st) {
      AppLogger.logError('profile.network', e, stackTrace: st);
      throw const ProfileRemoteException(
        message: "We couldn't connect right now. Please try again.",
        isNetworkError: true,
      );
    }
  }

  /// Direct Supabase Auth user metadata synchronization
  Future<void> syncWithSupabaseUserMetadata({
    String? displayName,
    String? avatarUrl,
    String? bio,
    String? city,
    Map<String, dynamic>? additionalData,
  }) async {
    try {
      final user = Supabase.instance.client.auth.currentUser;
      if (user != null) {
        final currentMeta = Map<String, dynamic>.from(user.userMetadata ?? {});
        if (displayName != null) {
          currentMeta['full_name'] = displayName;
          currentMeta['name'] = displayName;
        }
        if (avatarUrl != null) currentMeta['avatar_url'] = avatarUrl;
        if (bio != null) currentMeta['bio'] = bio;
        if (city != null) currentMeta['city'] = city;
        if (additionalData != null) currentMeta.addAll(additionalData);

        await Supabase.instance.client.auth.updateUser(
          UserAttributes(data: currentMeta),
        );
      }
    } catch (_) {
      // Supabase uninitialized or offline
    }
  }

  /// GET /api/v1/users/me - Authoritative authenticated backend user record & roles
  Future<Map<String, dynamic>?> getCurrentUser() async {
    final response = await _sendRequest(
      (headers) => _httpClient.get(_buildUri('/users/me'), headers: headers),
    );
    if (response.statusCode == 200) {
      if (response.body.isEmpty) return null;
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic> &&
          (decoded.containsKey('id') || decoded.containsKey('roles'))) {
        return decoded;
      }
      return null;
    }
    throw _toException(
      response,
      "Your profile couldn't be loaded. Retry or continue later.",
    );
  }

  /// GET /api/v1/profiles/me - Aggregated user profile across all roles
  Future<Map<String, dynamic>> getMeProfiles() async {
    final response = await _sendRequest(
      (headers) => _httpClient.get(_buildUri('/profiles/me'), headers: headers),
    );
    if (response.statusCode == 404) {
      return const {
        'creator': null,
        'professional': null,
        'brand': null,
        'podcaster': null,
        'skills': <dynamic>[],
        '_notFound': true,
      };
    }
    if (response.statusCode == 200) {
      if (response.body.isEmpty) {
        throw const ProfileRemoteException(
          statusCode: 200,
          message: 'Server returned an empty profile response.',
        );
      }
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic>) {
        return decoded;
      }
      throw const ProfileRemoteException(
        statusCode: 200,
        message: 'Invalid profile response format from server.',
      );
    }
    throw _toException(
      response,
      "Your profile couldn't be loaded. Retry or continue later.",
    );
  }

  /// GET /api/v1/profiles/creator/completion - Authoritative Creator completion breakdown
  Future<Map<String, dynamic>?> getCreatorCompletion() async {
    final response = await _sendRequest(
      (headers) => _httpClient.get(
        _buildUri('/profiles/creator/completion'),
        headers: headers,
      ),
    );
    if (response.statusCode == 404) {
      return null;
    }
    if (response.statusCode == 200) {
      if (response.body.isEmpty) return null;
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic> &&
          decoded.containsKey('completionScore')) {
        return decoded;
      }
      return null;
    }
    throw _toException(
      response,
      "Your profile couldn't be loaded. Retry or continue later.",
    );
  }

  /// PATCH /api/v1/users/me - Updates basic user info (name, avatarMediaId)
  Future<Map<String, dynamic>?> updateUserInfo({
    String? firstName,
    String? lastName,
    String? avatarUrl,
    String? avatarMediaId,
  }) async {
    final cleanFirst = firstName?.trim();
    final cleanLast = lastName?.trim();
    final cleanAvatar = avatarUrl?.trim();
    final isRemoteAvatar =
        cleanAvatar != null &&
        (cleanAvatar.startsWith('http://') ||
            cleanAvatar.startsWith('https://'));

    final payload = <String, dynamic>{
      if (cleanFirst != null && cleanFirst.isNotEmpty) 'firstName': cleanFirst,
      if (cleanLast != null && cleanLast.isNotEmpty) 'lastName': cleanLast,
      if (avatarMediaId != null)
        'avatarMediaId': avatarMediaId
      else if (isRemoteAvatar)
        'avatarUrl': cleanAvatar,
    };
    if (payload.isEmpty) return null;

    final response = await _sendRequest(
      (headers) => _httpClient.patch(
        _buildUri('/users/me'),
        headers: headers,
        body: jsonEncode(payload),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  /// PATCH /api/v1/users/me - Binds an ACTIVE PROFILE_BANNER asset to the user profile
  Future<Map<String, dynamic>?> bindBannerMedia(String bannerMediaAssetId) async {
    final cleanBannerId = bannerMediaAssetId.trim();
    if (cleanBannerId.isEmpty) return null;

    final response = await _sendRequest(
      (headers) => _httpClient.patch(
        _buildUri('/users/me'),
        headers: headers,
        body: jsonEncode({'bannerMediaAssetId': cleanBannerId}),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        'Could not attach banner image right now. Retry.',
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  /// DELETE /api/v1/users/me/avatar - Idempotently clears the profile avatar
  Future<Map<String, dynamic>?> removeAvatar() async {
    final response = await _sendRequest(
      (headers) =>
          _httpClient.delete(_buildUri('/users/me/avatar'), headers: headers),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  /// POST /api/v1/profiles/banner/upload-url - Initiates PROFILE_BANNER S3 upload
  Future<Map<String, dynamic>> initiateBannerUpload({
    required String originalName,
    required String mimeType,
    required int byteSize,
    String? checksumSha256,
  }) async {
    final payload = <String, dynamic>{
      'originalName': originalName,
      'mimeType': mimeType,
      'byteSize': byteSize,
      if (checksumSha256 != null && checksumSha256.isNotEmpty)
        'checksumSha256': checksumSha256,
    };
    final response = await _sendRequest(
      (headers) => _httpClient.post(
        _buildUri('/profiles/banner/upload-url'),
        headers: headers,
        body: jsonEncode(payload),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        'Could not prepare banner upload right now. Please try again.',
      );
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  /// POST /api/v1/profiles/banner/:mediaId/confirm - Confirms uploaded banner
  Future<Map<String, dynamic>> confirmBannerUpload(
    String mediaId, {
    String? checksumSha256,
  }) async {
    final payload = <String, dynamic>{
      if (checksumSha256 != null && checksumSha256.isNotEmpty)
        'checksumSha256': checksumSha256,
    };
    final response = await _sendRequest(
      (headers) => _httpClient.post(
        _buildUri('/profiles/banner/$mediaId/confirm'),
        headers: headers,
        body: jsonEncode(payload),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        'Could not confirm banner upload. Please try again.',
      );
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  /// DELETE /api/v1/profiles/banner - Detaches and soft-deletes the profile banner
  Future<Map<String, dynamic>?> removeBanner() async {
    final response = await _sendRequest(
      (headers) =>
          _httpClient.delete(_buildUri('/profiles/banner'), headers: headers),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        'Could not remove profile banner right now. Retry.',
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  /// PUT /api/v1/profiles/creator - Updates creator details and social links
  Future<Map<String, dynamic>?> updateCreatorProfile(
    Map<String, dynamic> body,
  ) async {
    final response = await _sendRequest(
      (headers) => _httpClient.put(
        _buildUri('/profiles/creator'),
        headers: headers,
        body: jsonEncode(body),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  /// PUT /api/v1/profiles/professional - Updates pro details
  Future<Map<String, dynamic>?> updateProfessionalProfile(
    Map<String, dynamic> body,
  ) async {
    final response = await _sendRequest(
      (headers) => _httpClient.put(
        _buildUri('/profiles/professional'),
        headers: headers,
        body: jsonEncode(body),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  /// PUT /api/v1/profiles/brand - Updates brand company details
  Future<Map<String, dynamic>?> updateBrandProfile(
    Map<String, dynamic> body,
  ) async {
    final response = await _sendRequest(
      (headers) => _httpClient.put(
        _buildUri('/profiles/brand'),
        headers: headers,
        body: jsonEncode(body),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  /// PUT /api/v1/profiles/podcaster - Updates podcast details
  Future<Map<String, dynamic>?> updatePodcasterProfile(
    Map<String, dynamic> body,
  ) async {
    final response = await _sendRequest(
      (headers) => _httpClient.put(
        _buildUri('/profiles/podcaster'),
        headers: headers,
        body: jsonEncode(body),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }

  static final List<Map<String, dynamic>> _fallbackCategoriesJson = [
    {
      'id': '018f0001-0000-7000-8000-000000000001',
      'name': 'Fashion & Lifestyle',
      'slug': 'fashion-lifestyle',
      'subcategories': ['Reels', 'Styling', 'Lookbooks', 'Product shoots'],
    },
    {
      'id': '018f0001-0000-7000-8000-000000000002',
      'name': 'Food',
      'slug': 'food',
      'subcategories': [
        'Recipe reels',
        'Restaurant reviews',
        'Food styling',
        'Vlogs',
      ],
    },
    {
      'id': '018f0001-0000-7000-8000-000000000003',
      'name': 'Fitness',
      'slug': 'fitness',
      'subcategories': ['Workouts', 'Nutrition', 'Transformations', 'Wellness'],
    },
    {
      'id': '018f0001-0000-7000-8000-000000000004',
      'name': 'Tech',
      'slug': 'tech',
      'subcategories': ['Reviews', 'Unboxings', 'Tutorials', 'Comparisons'],
    },
    {
      'id': '018f0001-0000-7000-8000-000000000005',
      'name': 'Travel',
      'slug': 'travel',
      'subcategories': ['Vlogs', 'Itineraries', 'Hotel stays', 'Guides'],
    },
    {
      'id': '018f0001-0000-7000-8000-000000000006',
      'name': 'Education & Career',
      'slug': 'education-career',
      'subcategories': ['Explainers', 'Study tips', 'Career prep', 'Workshops'],
    },
    {
      'id': '018f0001-0000-7000-8000-000000000007',
      'name': 'Gaming & Esports',
      'slug': 'gaming-esports',
      'subcategories': ['Streams', 'Highlights', 'Game reviews', 'Tournaments'],
    },
    {
      'id': '018f0001-0000-7000-8000-000000000008',
      'name': 'Entertainment & Comedy',
      'slug': 'entertainment-comedy',
      'subcategories': ['Skits', 'Commentary', 'Reactions', 'Short films'],
    },
  ];

  static final List<Map<String, dynamic>> _fallbackSkillsJson = [
    {
      'id': '018f0002-0000-7000-8000-000000000001',
      'name': 'Video Editing',
      'slug': 'video-editing',
    },
    {
      'id': '018f0002-0000-7000-8000-000000000002',
      'name': 'Color Grading',
      'slug': 'color-grading',
    },
    {
      'id': '018f0002-0000-7000-8000-000000000003',
      'name': 'Motion Graphics',
      'slug': 'motion-graphics',
    },
    {
      'id': '018f0002-0000-7000-8000-000000000004',
      'name': 'Drone Operation',
      'slug': 'drone-operation',
    },
    {
      'id': '018f0002-0000-7000-8000-000000000005',
      'name': 'Sound Design & Mixing',
      'slug': 'sound-design-mixing',
    },
    {
      'id': '018f0002-0000-7000-8000-000000000006',
      'name': 'Lighting & Grip',
      'slug': 'lighting-grip',
    },
    {
      'id': '018f0002-0000-7000-8000-000000000007',
      'name': 'Scriptwriting',
      'slug': 'scriptwriting',
    },
    {
      'id': '018f0002-0000-7000-8000-000000000008',
      'name': 'Commercial Photography',
      'slug': 'commercial-photography',
    },
  ];

  /// GET /api/v1/discovery/categories - Returns live taxonomy categories from DB, falling back to canonical taxonomy offline
  Future<List<CategoryItem>> getCategories() async {
    try {
      final response = await _sendRequest(
        (headers) => _httpClient.get(
          _buildUri('/discovery/categories'),
          headers: headers,
        ),
      );
      if (response.statusCode == 200) {
        final list = jsonDecode(response.body) as List<dynamic>;
        final items = list
            .map((e) => CategoryItem.fromJson(e as Map<String, dynamic>))
            .toList();
        if (items.isNotEmpty) return items;
      }
    } catch (_) {
      // Fall back to canonical taxonomy when offline or API returns error.
    }
    return _fallbackCategoriesJson.map(CategoryItem.fromJson).toList();
  }

  /// GET /api/v1/discovery/skills - Returns live taxonomy skills from DB, falling back to canonical taxonomy offline
  Future<List<SkillItem>> getSkills() async {
    try {
      final response = await _sendRequest(
        (headers) =>
            _httpClient.get(_buildUri('/discovery/skills'), headers: headers),
      );
      if (response.statusCode == 200) {
        final list = jsonDecode(response.body) as List<dynamic>;
        final items = list
            .map((e) => SkillItem.fromJson(e as Map<String, dynamic>))
            .toList();
        if (items.isNotEmpty) return items;
      }
    } catch (_) {
      // Fall back to canonical taxonomy when offline or API returns error.
    }
    return _fallbackSkillsJson.map(SkillItem.fromJson).toList();
  }

  static final RegExp _uuidRegex = RegExp(
    r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
  );

  static String ensureValidSkillUuid(String skillId, String skillName) {
    if (_uuidRegex.hasMatch(skillId.trim())) return skillId.trim();
    final lowerName = skillName.trim().toLowerCase();
    for (final sk in _fallbackSkillsJson) {
      if (sk['name'].toString().toLowerCase() == lowerName ||
          sk['slug'].toString().toLowerCase() == lowerName) {
        return sk['id'] as String;
      }
    }
    return _fallbackSkillsJson.first['id'] as String;
  }

  /// PUT /api/v1/profiles/skills - Updates user skills with proficiency levels
  Future<void> updateUserSkills(List<UserSkillSelection> skills) async {
    final response = await _sendRequest(
      (headers) => _httpClient.put(
        _buildUri('/profiles/skills'),
        headers: headers,
        body: jsonEncode({
          'skills': skills
              .map(
                (s) => {
                  'skillId': ensureValidSkillUuid(s.skillId, s.name),
                  'proficiency': s.proficiency.apiValue,
                },
              )
              .toList(),
        }),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
  }

  /// POST /api/v1/profiles/verification/creator - Persists creator verification to PostgreSQL
  Future<void> submitCreatorVerification(
    String platform,
    String handle,
    String code,
  ) async {
    final response = await _sendRequest(
      (headers) => _httpClient.post(
        _buildUri('/profiles/verification/creator'),
        headers: headers,
        body: jsonEncode({
          'platform': platform,
          'handle': handle,
          'code': code,
        }),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
  }

  /// POST /api/v1/profiles/verification/brand - Persists brand verification to PostgreSQL
  Future<void> submitBrandVerification({
    required String businessName,
    required String regNumber,
    required String person,
    required List<String> documents,
  }) async {
    final response = await _sendRequest(
      (headers) => _httpClient.post(
        _buildUri('/profiles/verification/brand'),
        headers: headers,
        body: jsonEncode({
          'businessName': businessName,
          'regNumber': regNumber,
          'person': person,
          'documents': documents,
        }),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "Your changes haven't been saved yet. Retry.",
      );
    }
  }

  /// GET /api/v1/profiles/verification/status - Retrieves real verification state from PostgreSQL
  Future<Map<String, dynamic>?> getVerificationStatus() async {
    final response = await _sendRequest(
      (headers) => _httpClient.get(
        _buildUri('/profiles/verification/status'),
        headers: headers,
      ),
    );
    if (response.statusCode == 200) {
      if (response.body.isEmpty) return null;
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    throw _toException(
      response,
      "Your profile couldn't be loaded. Retry or continue later.",
    );
  }

  /// GET /api/v1/social-verifications - Authoritative OAuth & Bio-verified accounts
  Future<Map<String, dynamic>> getSocialVerifications() async {
    final response = await _sendRequest(
      (headers) =>
          _httpClient.get(_buildUri('/social-verifications'), headers: headers),
    );
    if (response.statusCode == 200) {
      if (response.body.isEmpty) {
        return const {
          'accounts': <dynamic>[],
          'verifications': <dynamic>[],
          'isCreatorVerified': false,
        };
      }
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic>) {
        return decoded;
      }
      throw const ProfileRemoteException(
        statusCode: 200,
        message: 'Unexpected social account response from server.',
      );
    }
    throw _toException(
      response,
      "We couldn't load your social accounts right now. Please try again.",
    );
  }

  /// POST /api/v1/social-verifications/oauth/initiate
  Future<Map<String, dynamic>> initiateSocialOAuth({
    required String platform,
    String? redirectUri,
  }) async {
    final response = await _sendRequest(
      (headers) => _httpClient.post(
        _buildUri('/social-verifications/oauth/initiate'),
        headers: headers,
        body: jsonEncode({
          'platform': platform.trim().toUpperCase(),
          if (redirectUri != null && redirectUri.trim().isNotEmpty)
            'redirectUri': redirectUri.trim(),
        }),
      ),
      timeout: const Duration(seconds: 20),
    );
    if (response.statusCode >= 200 && response.statusCode < 300) {
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic> &&
          decoded['authorizationUrl'] is String &&
          decoded['state'] is String) {
        return decoded;
      }
      throw const ProfileRemoteException(
        statusCode: 502,
        message: 'YouTube authorization could not be initialized.',
      );
    }
    throw _toException(
      response,
      "We couldn't start YouTube authorization right now. Please try again.",
    );
  }

  /// POST /api/v1/social-verifications/oauth/callback
  Future<Map<String, dynamic>> completeSocialOAuth({
    required String platform,
    required String code,
    required String state,
    String? redirectUri,
  }) async {
    final response = await _sendRequest(
      (headers) => _httpClient.post(
        _buildUri('/social-verifications/oauth/callback'),
        headers: headers,
        body: jsonEncode({
          'platform': platform.trim().toUpperCase(),
          'code': code,
          'state': state,
          if (redirectUri != null && redirectUri.trim().isNotEmpty)
            'redirectUri': redirectUri.trim(),
        }),
      ),
      timeout: const Duration(seconds: 20),
    );
    if (response.statusCode >= 200 && response.statusCode < 300) {
      final decoded = jsonDecode(response.body);
      if (decoded is Map<String, dynamic> && decoded['account'] is Map) {
        return decoded;
      }
      throw const ProfileRemoteException(
        statusCode: 502,
        message: 'Could not confirm YouTube channel connection.',
      );
    }
    throw _toException(
      response,
      "We couldn't complete YouTube connection. Please try again.",
    );
  }

  /// DELETE /api/v1/social-verifications/:id
  Future<Map<String, dynamic>?> disconnectSocialVerificationAccount(
    String accountId,
  ) async {
    final response = await _sendRequest(
      (headers) => _httpClient.delete(
        _buildUri('/social-verifications/$accountId'),
        headers: headers,
      ),
    );
    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (response.body.isEmpty) return null;
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    throw _toException(
      response,
      "Couldn't disconnect account right now. Please try again.",
    );
  }

  /// POST /api/v1/auth/sync - Synchronize secondary role
  Future<Map<String, dynamic>?> syncSecondaryRole(String roleApiValue) async {
    final response = await _sendRequest(
      (headers) => _httpClient.post(
        _buildUri('/auth/sync'),
        headers: headers,
        body: jsonEncode({'preferredRole': roleApiValue}),
      ),
    );
    if (response.statusCode >= 400) {
      throw _toException(
        response,
        "We couldn't switch your role right now. Please try again.",
      );
    }
    if (response.body.isNotEmpty) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return null;
  }
}
