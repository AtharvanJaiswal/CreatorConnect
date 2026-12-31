import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/painting.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../../core/errors/app_error_handler.dart';
import '../../../../core/logging/app_logger.dart';
import '../../../auth/domain/entities/user_role.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../domain/entities/profile_entities.dart';
import '../../domain/entities/taxonomy_data.dart';
import '../../domain/repositories/profile_repository.dart';
import '../datasources/profile_remote_datasource.dart';
import '../datasources/profile_local_datasource.dart';

class ProfileRepositoryImpl implements ProfileRepository {
  static ProfileRepositoryImpl? _sharedInstance;

  final ProfileRemoteDataSource _remoteDataSource;
  final AuthLocalDataSource _localDataSource;
  final ProfileLocalDataSource? _explicitProfileLocalDataSource;

  /// Broadcasts state changes (saves, role updates, reloads, failures) to shared UI listeners.
  static final ValueNotifier<int> stateRevision = ValueNotifier<int>(0);

  AuthLocalDataSource get localDataSource => _localDataSource;
  ProfileLocalDataSource get profileLocalDataSource => _scopedLocalDataSource;

  ProfileLoadOutcome _loadOutcome = ProfileLoadOutcome.idle;
  bool _hasCachedProfileData = false;
  DateTime? _lastTransientErrorAt;
  final List<Duration> _retryDelays;

  String? _activeBackendUserId;
  List<UserRole> _authoritativeRoles = [];
  final Set<UserRole> _serverExistingRoles = {};
  ProfileFetchStatus _fetchStatus = ProfileFetchStatus.idle;
  String? _lastFetchError;
  Map<String, dynamic>? _creatorCompletionBreakdown;
  String? _creatorCompletionError;

  // Working form/draft state (what screens display and edit)
  BasicInfoData _basicInfo = const BasicInfoData();
  List<UserSkillSelection> _userSkills = [];
  List<String> _selectedCategoryIds = [];
  CreatorDetailsData _creatorDetails = const CreatorDetailsData();
  ProfessionalDetailsData _professionalDetails = const ProfessionalDetailsData(
    professionalType: '',
    experience: '',
  );
  PodcastDetailsData _podcastDetails = const PodcastDetailsData(category: '');
  CompanyDetailsData _companyDetails = const CompanyDetailsData();
  List<SocialPlatformAccount> _socialAccounts = _defaultSocialAccounts();
  VerificationData _verificationData = const VerificationData();

  // Authoritative server-confirmed state (used for completion scoring so drafts never count)
  BasicInfoData _serverBasicInfo = const BasicInfoData();
  List<UserSkillSelection> _serverUserSkills = [];
  List<String> _serverCategoryIds = [];
  CreatorDetailsData _serverCreatorDetails = const CreatorDetailsData();
  ProfessionalDetailsData _serverProfessionalDetails =
      const ProfessionalDetailsData(professionalType: '', experience: '');
  PodcastDetailsData _serverPodcastDetails = const PodcastDetailsData(
    category: '',
  );
  CompanyDetailsData _serverCompanyDetails = const CompanyDetailsData();
  List<SocialPlatformAccount> _serverSocialAccounts = _defaultSocialAccounts();
  VerificationData _serverVerificationData = const VerificationData();

  bool _hasFetchedFromBackend = false;
  bool _serverBrandHasVerificationMarker = false;
  Future<void>? _loadLocalFuture;
  Future<void>? _inFlightSync;
  final Set<String> _unsyncedSections = {};

  static List<SocialPlatformAccount> _defaultSocialAccounts() => [
    const SocialPlatformAccount(
      platform: 'Instagram',
      status: SocialPlatformStatus.notConnected,
    ),
    const SocialPlatformAccount(
      platform: 'YouTube',
      status: SocialPlatformStatus.notConnected,
    ),
    const SocialPlatformAccount(
      platform: 'LinkedIn',
      status: SocialPlatformStatus.notConnected,
    ),
    const SocialPlatformAccount(
      platform: 'X',
      status: SocialPlatformStatus.notConnected,
    ),
  ];

  ProfileLocalDataSource get _scopedLocalDataSource {
    if (_explicitProfileLocalDataSource != null) {
      return _explicitProfileLocalDataSource;
    }
    final uid = _activeBackendUserId;
    if (uid != null && uid.isNotEmpty) {
      return ProfileLocalDataSource(userId: uid);
    }
    return ProfileLocalDataSource();
  }

  @override
  List<String> get selectedCategoryIds =>
      List.unmodifiable(_selectedCategoryIds);

  @override
  ProfileFetchStatus get fetchStatus => _fetchStatus;

  @override
  ProfileLoadOutcome get loadOutcome => _loadOutcome;

  @override
  bool get hasCachedProfileData => _hasCachedProfileData;

  @override
  String? get lastFetchError => _lastFetchError;

  @override
  Set<String> get unsyncedSections => Set.unmodifiable(_unsyncedSections);

  @override
  List<UserRole> get authoritativeRoles =>
      List.unmodifiable(_authoritativeRoles);

  bool get hasFetchedFromBackend => _hasFetchedFromBackend;

  String? get activeBackendUserId => _activeBackendUserId;

  bool hasServerProfileForRole(UserRole role) =>
      _serverExistingRoles.contains(role);

  /// Default singleton access so state stays shared across all screens
  static ProfileRepositoryImpl get instance {
    _sharedInstance ??= ProfileRepositoryImpl._internal();
    return _sharedInstance!;
  }

  static ProfileRepositoryImpl? get currentInstanceIfCreated => _sharedInstance;

  static void resetForTesting() {
    _sharedInstance = null;
    stateRevision.value++;
  }

  static void setMockInstanceForTesting(ProfileRepositoryImpl instance) {
    _sharedInstance = instance;
    stateRevision.value++;
  }

  void _notifyChanged() {
    stateRevision.value++;
  }

  void _clearInMemoryState() {
    _hasFetchedFromBackend = false;
    _serverBrandHasVerificationMarker = false;
    _fetchStatus = ProfileFetchStatus.idle;
    _loadOutcome = ProfileLoadOutcome.idle;
    _hasCachedProfileData = false;
    _lastTransientErrorAt = null;
    _lastFetchError = null;
    _inFlightSync = null;
    _loadLocalFuture = null;
    _creatorCompletionBreakdown = null;
    _creatorCompletionError = null;
    _authoritativeRoles = [];
    _serverExistingRoles.clear();
    _unsyncedSections.clear();

    _basicInfo = const BasicInfoData();
    _userSkills = [];
    _selectedCategoryIds = [];
    _creatorDetails = const CreatorDetailsData();
    _professionalDetails = const ProfessionalDetailsData(
      professionalType: '',
      experience: '',
    );
    _podcastDetails = const PodcastDetailsData(category: '');
    _companyDetails = const CompanyDetailsData();
    _socialAccounts = _defaultSocialAccounts();
    _verificationData = const VerificationData();

    _serverBasicInfo = const BasicInfoData();
    _serverUserSkills = [];
    _serverCategoryIds = [];
    _serverCreatorDetails = const CreatorDetailsData();
    _serverProfessionalDetails = const ProfessionalDetailsData(
      professionalType: '',
      experience: '',
    );
    _serverPodcastDetails = const PodcastDetailsData(category: '');
    _serverCompanyDetails = const CompanyDetailsData();
    _serverSocialAccounts = _defaultSocialAccounts();
    _serverVerificationData = const VerificationData();
  }

  @override
  Future<void> reloadFromBackend({
    bool throwOnError = false,
    String? backendUserId,
    List<UserRole>? knownRoles,
  }) async {
    final targetUid =
        backendUserId ?? await _localDataSource.getAuthoritativeBackendUserId();
    final sameUser = targetUid == null || targetUid == _activeBackendUserId;

    // Deduplicate if a sync for the same user is already in progress.
    if (_inFlightSync != null && sameUser) {
      if (knownRoles != null && knownRoles.isNotEmpty) {
        _authoritativeRoles = List.from(knownRoles);
      }
      await _inFlightSync;
      if (throwOnError && _fetchStatus == ProfileFetchStatus.error) {
        throw ProfileRemoteException(
          statusCode: _loadOutcome == ProfileLoadOutcome.unauthorized
              ? 401
              : null,
          message: _lastFetchError ?? 'Failed to load profile from server.',
        );
      }
      return;
    }

    if (!sameUser || !_hasCachedProfileData) {
      _clearInMemoryState();
    } else {
      _hasFetchedFromBackend = false;
      _creatorCompletionBreakdown = null;
      _creatorCompletionError = null;
      _lastTransientErrorAt = null;
    }
    _activeBackendUserId = targetUid;
    if (knownRoles != null && knownRoles.isNotEmpty) {
      _authoritativeRoles = List.from(knownRoles);
    }
    await _syncWithBackend(force: true, throwOnError: throwOnError);
  }

  factory ProfileRepositoryImpl({
    ProfileRemoteDataSource? remoteDataSource,
    AuthLocalDataSource? localDataSource,
    ProfileLocalDataSource? profileLocalDataSource,
    List<Duration>? retryDelays,
  }) {
    if (remoteDataSource != null ||
        localDataSource != null ||
        profileLocalDataSource != null ||
        retryDelays != null) {
      return ProfileRepositoryImpl._internal(
        remoteDataSource: remoteDataSource,
        localDataSource: localDataSource,
        profileLocalDataSource: profileLocalDataSource,
        retryDelays: retryDelays,
      );
    }
    return instance;
  }

  ProfileRepositoryImpl._internal({
    ProfileRemoteDataSource? remoteDataSource,
    AuthLocalDataSource? localDataSource,
    ProfileLocalDataSource? profileLocalDataSource,
    List<Duration>? retryDelays,
  }) : _remoteDataSource = remoteDataSource ?? ProfileRemoteDataSource(),
       _localDataSource = localDataSource ?? AuthLocalDataSource(),
       _explicitProfileLocalDataSource = profileLocalDataSource,
       _retryDelays =
           retryDelays ??
           const [Duration(milliseconds: 200), Duration(milliseconds: 450)];

  Future<void> _loadFromLocalStorage() {
    return _loadLocalFuture ??= _performLoadFromLocalStorage();
  }

  Future<void> _performLoadFromLocalStorage() async {
    try {
      _activeBackendUserId ??= await _localDataSource
          .getAuthoritativeBackendUserId();
      final ds = _scopedLocalDataSource;

      final unsynced = await ds.getUnsyncedSections();
      _unsyncedSections.addAll(unsynced);

      final savedBasic = await ds.getBasicInfo();
      if (savedBasic != null) {
        _basicInfo = savedBasic;
        if (savedBasic.displayName.trim().isNotEmpty ||
            savedBasic.bio.trim().isNotEmpty) {
          _hasCachedProfileData = true;
        }
      }

      final savedCatIds = await ds.getSelectedCategories();
      if (savedCatIds != null && savedCatIds.isNotEmpty) {
        _selectedCategoryIds = savedCatIds;
        _hasCachedProfileData = true;
      }

      final savedSkills = await ds.getUserSkills();
      if (savedSkills != null && savedSkills.isNotEmpty) {
        _userSkills = savedSkills;
        _hasCachedProfileData = true;
      }

      final savedCreator = await ds.getCreatorDetails();
      if (savedCreator != null) {
        _creatorDetails = savedCreator;
        if (savedCreator.tagline.trim().isNotEmpty ||
            savedCreator.minRate != null) {
          _hasCachedProfileData = true;
        }
      }

      final savedPro = await ds.getProfessionalDetails();
      if (savedPro != null) {
        _professionalDetails = savedPro;
        if (savedPro.professionalType.trim().isNotEmpty) {
          _hasCachedProfileData = true;
        }
      }

      final savedPod = await ds.getPodcastDetails();
      if (savedPod != null) {
        _podcastDetails = savedPod;
        if (savedPod.showName.trim().isNotEmpty) {
          _hasCachedProfileData = true;
        }
      }

      final savedCompany = await ds.getCompanyDetails();
      if (savedCompany != null) {
        _companyDetails = savedCompany;
        if (savedCompany.companyName.trim().isNotEmpty) {
          _hasCachedProfileData = true;
        }
      }

      final savedSocial = await ds.getSocialAccounts();
      if (savedSocial != null && savedSocial.isNotEmpty) {
        _socialAccounts = savedSocial
            .map(
              (a) => a.platform.toLowerCase() == 'youtube'
                  ? a.copyWith(isBackendConfirmed: false)
                  : a,
            )
            .toList();
      }

      final savedVerif = await ds.getVerificationData();
      if (savedVerif != null) {
        _verificationData = savedVerif;
      }

      if (_authoritativeRoles.isEmpty) {
        final cachedRoles = await _localDataSource.getBackendRoles(
          userId: _activeBackendUserId,
        );
        if (cachedRoles.isNotEmpty) {
          _authoritativeRoles = cachedRoles
              .map((r) => UserRole.fromString(r))
              .toList();
        }
      }
    } catch (e) {
      debugPrint('Notice: Error loading profile from local storage: $e');
    }
  }

  bool _shouldRetryError(Object e) {
    if (e is ProfileRemoteException) {
      if (e.isUnauthorized || e.isNotFound) return false;
      if (e.isNetworkError) return true;
      final code = e.statusCode;
      return code == null || code >= 500 || code == 429 || code == 408;
    }
    return AppErrorHandler.isConnectivityError(e);
  }

  /// True when the authenticated user has enough cached scoped fields on-device
  /// to keep their role dashboard usable during a transient API outage.
  bool hasCachedCompleteProfileForRole(UserRole role) {
    if (!_hasCachedProfileData) return false;
    if (role == UserRole.brand) {
      return _companyDetails.companyName.trim().isNotEmpty &&
          _companyDetails.description.trim().isNotEmpty;
    }
    final basicOk =
        _basicInfo.displayName.trim().isNotEmpty &&
        _basicInfo.bio.trim().isNotEmpty &&
        _basicInfo.city.trim().isNotEmpty;
    final taxonomyOk =
        _userSkills.isNotEmpty || _selectedCategoryIds.isNotEmpty;
    if (!basicOk || !taxonomyOk) return false;
    switch (role) {
      case UserRole.creator:
        return _creatorDetails.tagline.trim().isNotEmpty ||
            (_creatorDetails.minRate != null && _creatorDetails.minRate! > 0) ||
            _creatorDetails.contentTypes.isNotEmpty;
      case UserRole.professional:
        return _professionalDetails.professionalType.trim().isNotEmpty;
      case UserRole.podcaster:
        return _podcastDetails.showName.trim().isNotEmpty &&
            _podcastDetails.platformLinks.isNotEmpty;
      case UserRole.brand:
        return true;
    }
  }

  Future<void> _syncWithBackend({
    bool force = false,
    bool throwOnError = false,
  }) async {
    await _loadFromLocalStorage();
    if (!force && _hasFetchedFromBackend) {
      return;
    }

    if (_inFlightSync != null) {
      await _inFlightSync;
      if (throwOnError && _fetchStatus == ProfileFetchStatus.error) {
        throw ProfileRemoteException(
          statusCode: _loadOutcome == ProfileLoadOutcome.unauthorized
              ? 401
              : null,
          message: _lastFetchError ?? 'Failed to load profile from server.',
        );
      }
      return;
    }

    // Deduplicate passive error-state reads within a 3s UI rebuild/listener wave
    // while keeping explicit/manual retries (force: true) immediately retryable.
    if (!force &&
        _fetchStatus == ProfileFetchStatus.error &&
        _lastTransientErrorAt != null &&
        DateTime.now().difference(_lastTransientErrorAt!) <
            const Duration(seconds: 3)) {
      if (throwOnError) {
        throw ProfileRemoteException(
          statusCode: _loadOutcome == ProfileLoadOutcome.unauthorized
              ? 401
              : null,
          message: _lastFetchError ?? 'Failed to load profile from server.',
        );
      }
      return;
    }

    final completer = Completer<void>();
    _inFlightSync = completer.future;

    _fetchStatus = ProfileFetchStatus.loading;
    _loadOutcome = ProfileLoadOutcome.loading;
    _lastFetchError = null;

    try {
      final totalAttempts = 1 + _retryDelays.length;
      Object? lastError;

      for (var attempt = 0; attempt < totalAttempts; attempt++) {
        try {
          // 1. Authoritative user identity (/users/me) if available
          Map<String, dynamic>? meUser;
          try {
            meUser = await _remoteDataSource.getCurrentUser();
          } on ProfileRemoteException catch (e) {
            if (e.isUnauthorized) rethrow;
            if (e.isNetworkError ||
                (e.statusCode != null && e.statusCode! >= 500)) {
              rethrow;
            }
          }

          // 2. Authoritative aggregated profiles (/profiles/me)
          final me = await _remoteDataSource.getMeProfiles();

          // Switch local cache scope if backend user ID became known/changed
          final resolvedBackendId =
              meUser?['id']?.toString() ??
              (me['user'] is Map
                  ? (me['user'] as Map)['id']?.toString()
                  : null);
          if (resolvedBackendId != null &&
              resolvedBackendId.isNotEmpty &&
              resolvedBackendId != _activeBackendUserId) {
            _activeBackendUserId = resolvedBackendId;
            await _localDataSource.saveCurrentUserId(resolvedBackendId);
            final scopedDs = _scopedLocalDataSource;
            final scopedUnsynced = await scopedDs.getUnsyncedSections();
            _unsyncedSections.addAll(scopedUnsynced);
          }

          // Hydrate authoritative backend roles
          final rawRoles = meUser?['roles'] as List<dynamic>?;
          if (rawRoles != null && rawRoles.isNotEmpty) {
            _authoritativeRoles = rawRoles
                .map((r) => UserRole.fromString(r.toString()))
                .toList();
            await _localDataSource.saveBackendRoles(
              rawRoles.map((e) => e.toString()).toList(),
              userId: _activeBackendUserId,
            );
          }

          final activeRoleHint = await resolveActiveRole();
          await _hydrateFromServerPayloads(
            meUser: meUser,
            me: me,
            activeRoleHint: activeRoleHint,
          );

          // 3. Authoritative verification status & OAuth social verifications
          try {
            final status = await _remoteDataSource.getVerificationStatus();
            if (status != null) {
              _applyVerificationPayload(status);
            }
          } catch (e, st) {
            AppLogger.logError('profile.verificationStatus', e, stackTrace: st);
          }

          try {
            final svPayload = await _remoteDataSource.getSocialVerifications();
            await _applyAuthoritativeSocialVerifications(svPayload);
          } on ProfileRemoteException catch (e) {
            if (e.isUnauthorized) rethrow;
            // Ignore missing/unimplemented route on legacy minimal test mocks;
            // on transient failures, avoid pretending stale YouTube cache is verified.
            if (!e.isNotFound && e.statusCode != 400) {
              AppLogger.logError('profile.socialVerifications', e);
            }
          } catch (e, st) {
            AppLogger.logError(
              'profile.socialVerifications',
              e,
              stackTrace: st,
            );
          }

          // 4. Authoritative Creator completion breakdown when Creator role is relevant
          if (_authoritativeRoles.contains(UserRole.creator) ||
              _serverExistingRoles.contains(UserRole.creator) ||
              activeRoleHint == UserRole.creator) {
            await _refreshCreatorCompletion(throwOnError: false);
          }

          _hasFetchedFromBackend = true;
          _fetchStatus = ProfileFetchStatus.loaded;
          _lastTransientErrorAt = null;
          _loadOutcome =
              me['_notFound'] == true ||
                  !_serverExistingRoles.contains(activeRoleHint)
              ? ProfileLoadOutcome.missingProfile
              : ProfileLoadOutcome.loaded;
          _lastFetchError = null;
          lastError = null;
          break;
        } catch (e) {
          lastError = e;
          if (attempt < totalAttempts - 1 && _shouldRetryError(e)) {
            await Future<void>.delayed(_retryDelays[attempt]);
            continue;
          }
          rethrow;
        }
      }

      if (lastError == null) {
        if (!completer.isCompleted) {
          completer.complete();
        }
        _inFlightSync = null;
        _notifyChanged();
      }
    } catch (e, st) {
      _hasFetchedFromBackend = false;
      _fetchStatus = ProfileFetchStatus.error;
      _lastTransientErrorAt = DateTime.now();
      final isUnauth = e is ProfileRemoteException && e.isUnauthorized;
      _loadOutcome = isUnauth
          ? ProfileLoadOutcome.unauthorized
          : ProfileLoadOutcome.transientError;
      _lastFetchError = AppErrorHandler.friendlyMessage(
        e,
        context: ErrorUiContext.profileLoad,
        operation: 'profile.sync',
        log: false,
      );
      AppLogger.logError(
        'profile.sync',
        e,
        stackTrace: st,
        statusCode: e is ProfileRemoteException ? e.statusCode : null,
      );
      if (!completer.isCompleted) {
        completer.complete();
      }
      _inFlightSync = null;
      _notifyChanged();
      if (throwOnError) {
        rethrow;
      }
    } finally {
      if (!completer.isCompleted) {
        completer.complete();
      }
      _inFlightSync = null;
    }
  }

  Future<void> _hydrateFromServerPayloads({
    Map<String, dynamic>? meUser,
    required Map<String, dynamic> me,
    required UserRole activeRoleHint,
  }) async {
    final ds = _scopedLocalDataSource;
    final cachedBasic = await ds.getBasicInfo();
    final cachedCreator = await ds.getCreatorDetails();
    final cachedPro = await ds.getProfessionalDetails();
    final cachedPod = await ds.getPodcastDetails();
    final cachedCompany = await ds.getCompanyDetails();

    // Derive display name + avatar + banner from /users/me first, then Supabase metadata
    String serverName = _serverBasicInfo.displayName;
    String? serverAvatar = _serverBasicInfo.photoUrl;
    String? serverBanner = _serverBasicInfo.bannerUrl;

    if (meUser != null) {
      final first = (meUser['firstName'] as String?)?.trim() ?? '';
      final last = (meUser['lastName'] as String?)?.trim() ?? '';
      final joined = [first, last].where((s) => s.isNotEmpty).join(' ');
      if (joined.isNotEmpty) serverName = joined;
      final av = meUser['avatarUrl'] as String?;
      if (av != null && av.trim().isNotEmpty) {
        serverAvatar = av.trim();
      } else if (meUser.containsKey('avatarUrl') && av == null) {
        serverAvatar = null;
      }
      final bv = meUser['bannerUrl'] as String?;
      if (bv != null && bv.trim().isNotEmpty) {
        serverBanner = bv.trim();
      } else if (meUser.containsKey('bannerUrl') && bv == null) {
        serverBanner = null;
      }
    }

    if (serverName.isEmpty) {
      try {
        final user = Supabase.instance.client.auth.currentUser;
        final meta = user?.userMetadata;
        final metaName =
            meta?['full_name'] as String? ?? meta?['name'] as String?;
        if (metaName != null && metaName.trim().isNotEmpty) {
          serverName = metaName.trim();
        } else if (user?.email != null && user!.email!.contains('@')) {
          serverName = user.email!.split('@').first;
        }
        serverAvatar ??= meta?['avatar_url'] as String?;
      } catch (_) {}
    }

    String serverBio = _serverBasicInfo.bio;
    String serverCity = _serverBasicInfo.city;

    _serverExistingRoles.clear();

    // --- Creator ---
    if (me['creator'] is Map) {
      _serverExistingRoles.add(UserRole.creator);
      final c = Map<String, dynamic>.from(me['creator'] as Map);
      final cBio = (c['bio'] as String?)?.trim();
      final cCity = (c['locationCity'] as String?)?.trim();
      final cTagline = (c['tagline'] as String?)?.trim();

      if (cBio != null &&
          cBio.isNotEmpty &&
          (activeRoleHint == UserRole.creator || serverBio.isEmpty)) {
        serverBio = cBio;
      }
      if (cCity != null &&
          cCity.isNotEmpty &&
          (activeRoleHint == UserRole.creator || serverCity.isEmpty)) {
        serverCity = cCity;
      }

      final startRate = (c['startingRate'] as num?)?.toInt();
      final isRemote = c['isRemote'] as bool? ?? true;
      final serverCreator = CreatorDetailsData(
        tagline: cTagline ?? '',
        contentTypes: cachedCreator?.contentTypes ?? const [],
        minRate: startRate,
        maxRate: cachedCreator?.maxRate,
        rateUnit: cachedCreator?.rateUnit ?? RateUnit.perProject,
        showRateOnProfile: cachedCreator?.showRateOnProfile ?? true,
        availability: isRemote
            ? (cachedCreator?.availability == AvailabilityStatus.withinAWeek
                  ? AvailabilityStatus.withinAWeek
                  : AvailabilityStatus.availableNow)
            : AvailabilityStatus.busy,
      );
      _serverCreatorDetails = serverCreator;
      if (!_unsyncedSections.contains('creator')) {
        _creatorDetails = serverCreator;
        await ds.saveCreatorDetails(_creatorDetails);
      }

      // Categories from creator profile
      if (c['categories'] is List) {
        final cats = (c['categories'] as List)
            .whereType<Map>()
            .map((m) => m['id']?.toString() ?? '')
            .where((id) => id.isNotEmpty)
            .toList();
        _serverCategoryIds = cats;
        if (!_unsyncedSections.contains('categories')) {
          _selectedCategoryIds = List.from(cats);
          await ds.saveSelectedCategories(_selectedCategoryIds);
        }
      }

      // Social links (handles both standard List and verification Map override bug)
      final rawSocials = c['socialLinks'];
      final nextServerSocials = _defaultSocialAccounts();
      if (rawSocials is List) {
        for (final link in rawSocials) {
          if (link is Map) {
            final p = link['platform']?.toString();
            final u = link['url']?.toString();
            if (p != null && p.isNotEmpty) {
              for (var i = 0; i < nextServerSocials.length; i++) {
                if (nextServerSocials[i].platform.toLowerCase() ==
                    p.toLowerCase()) {
                  nextServerSocials[i] = nextServerSocials[i].copyWith(
                    status: (c['isVerified'] == true)
                        ? SocialPlatformStatus.verified
                        : SocialPlatformStatus.connected,
                    handle: _extractHandleFromUrl(u),
                    profileUrl: u,
                  );
                }
              }
            }
          }
        }
      } else if (rawSocials is Map && rawSocials['verification'] is Map) {
        final v = Map<String, dynamic>.from(rawSocials['verification'] as Map);
        final p = v['platform']?.toString();
        final h = v['handle']?.toString();
        if (p != null && p.isNotEmpty && h != null && h.isNotEmpty) {
          final clean = h.trim().replaceFirst(RegExp(r'^@+'), '');
          for (var i = 0; i < nextServerSocials.length; i++) {
            if (nextServerSocials[i].platform.toLowerCase() ==
                p.toLowerCase()) {
              nextServerSocials[i] = nextServerSocials[i].copyWith(
                status: (c['isVerified'] == true)
                    ? SocialPlatformStatus.verified
                    : SocialPlatformStatus.connected,
                handle: clean,
                profileUrl: _normalizeHttpsUrl(
                  _buildSocialProfileUrl(p, clean),
                ),
              );
            }
          }
        }
      }
      // Never infer YouTube OAuth ownership from generic creator.socialLinks URLs;
      // YouTube is hydrated authoritatively from /api/v1/social-verifications.
      for (var i = 0; i < nextServerSocials.length; i++) {
        if (nextServerSocials[i].platform.toLowerCase() == 'youtube') {
          nextServerSocials[i] = const SocialPlatformAccount(
            platform: 'YouTube',
            status: SocialPlatformStatus.notConnected,
          );
        }
      }
      _serverSocialAccounts = nextServerSocials;
      if (!_unsyncedSections.contains('social')) {
        _socialAccounts = List.from(nextServerSocials);
        await ds.saveSocialAccounts(_socialAccounts);
      }
    } else {
      _serverCreatorDetails = const CreatorDetailsData();
      _serverCategoryIds = [];
      _serverSocialAccounts = _defaultSocialAccounts();
      if (!_unsyncedSections.contains('creator')) {
        _creatorDetails = const CreatorDetailsData();
      }
    }

    // --- Professional ---
    if (me['professional'] is Map) {
      _serverExistingRoles.add(UserRole.professional);
      final p = Map<String, dynamic>.from(me['professional'] as Map);
      final pBio = (p['bio'] as String?)?.trim();
      final pCity = (p['locationCity'] as String?)?.trim();
      if (pBio != null &&
          pBio.isNotEmpty &&
          (activeRoleHint == UserRole.professional || serverBio.isEmpty)) {
        serverBio = pBio;
      }
      if (pCity != null &&
          pCity.isNotEmpty &&
          (activeRoleHint == UserRole.professional || serverCity.isEmpty)) {
        serverCity = pCity;
      }

      final years = (p['yearsExperience'] as num?)?.toInt();
      final toolsList =
          (p['equipmentList'] as List<dynamic>?)
              ?.map((e) => e.toString())
              .where((e) => e.isNotEmpty)
              .toList() ??
          const <String>[];

      final serverPro = ProfessionalDetailsData(
        professionalType: (p['headline'] as String?) ?? '',
        experience: (cachedPro?.experience.isNotEmpty == true)
            ? cachedPro!.experience
            : (years != null ? _yearsToExperienceLabel(years) : ''),
        tools: toolsList.isNotEmpty
            ? toolsList
            : (cachedPro?.tools ?? const []),
        minRate: (p['dayRate'] as num?)?.toInt(),
        maxRate: cachedPro?.maxRate,
        rateUnit: cachedPro?.rateUnit ?? RateUnit.perProject,
        hasPortfolioSample: cachedPro?.hasPortfolioSample ?? false,
      );
      _serverProfessionalDetails = serverPro;
      if (!_unsyncedSections.contains('professional')) {
        _professionalDetails = serverPro;
        await ds.saveProfessionalDetails(_professionalDetails);
      }
    } else {
      _serverProfessionalDetails = const ProfessionalDetailsData(
        professionalType: '',
        experience: '',
      );
      if (!_unsyncedSections.contains('professional')) {
        _professionalDetails = const ProfessionalDetailsData(
          professionalType: '',
          experience: '',
        );
      }
    }

    // --- Podcaster ---
    if (me['podcaster'] is Map) {
      _serverExistingRoles.add(UserRole.podcaster);
      final pod = Map<String, dynamic>.from(me['podcaster'] as Map);
      final desc = (pod['description'] as String?) ?? '';
      if (desc.trim().isNotEmpty &&
          (activeRoleHint == UserRole.podcaster || serverBio.isEmpty)) {
        serverBio = desc.trim();
      }
      final rss = (pod['rssFeedUrl'] as String?)?.trim();
      final serverLinks = <String>[
        if (rss != null && rss.isNotEmpty) rss,
        ...?cachedPod?.platformLinks.where(
          (u) => u.trim().isNotEmpty && u.trim() != rss,
        ),
      ];
      final serverPod = PodcastDetailsData(
        showName: (pod['podcastName'] as String?) ?? '',
        category: cachedPod?.category ?? '',
        description: desc,
        platformLinks: serverLinks,
        frequency: cachedPod?.frequency ?? ReleaseFrequency.weekly,
      );
      _serverPodcastDetails = serverPod;
      if (!_unsyncedSections.contains('podcast')) {
        _podcastDetails = serverPod;
        await ds.savePodcastDetails(_podcastDetails);
      }
    } else {
      _serverPodcastDetails = const PodcastDetailsData(category: '');
      if (!_unsyncedSections.contains('podcast')) {
        _podcastDetails = const PodcastDetailsData(category: '');
      }
    }

    // --- Brand / Company ---
    if (me['brand'] is Map) {
      _serverExistingRoles.add(UserRole.brand);
      final b = Map<String, dynamic>.from(me['brand'] as Map);
      final rawBio = (b['bio'] as String?) ?? '';
      final hasVerificationMarker = rawBio.startsWith('[VERIFICATION_PENDING]');
      _serverBrandHasVerificationMarker = hasVerificationMarker;
      final cleanBrandBio = hasVerificationMarker
          ? (cachedCompany?.description ?? '')
          : rawBio;
      if (cleanBrandBio.trim().isNotEmpty &&
          (activeRoleHint == UserRole.brand || serverBio.isEmpty)) {
        serverBio = cleanBrandBio.trim();
      }
      final serverBrand = CompanyDetailsData(
        companyName: (b['companyName'] as String?) ?? '',
        description: cleanBrandBio,
        businessCategory: (b['industry'] as String?) ?? '',
        city: cachedCompany?.city ?? '',
        teamSize: (b['companySize'] as String?) ?? '',
        websiteUrl: (b['websiteUrl'] as String?) ?? '',
        gstNumber: cachedCompany?.gstNumber,
      );
      _serverCompanyDetails = serverBrand;
      if (!_unsyncedSections.contains('company')) {
        _companyDetails = serverBrand;
        await ds.saveCompanyDetails(_companyDetails);
      }
    } else {
      _serverBrandHasVerificationMarker = false;
      _serverCompanyDetails = const CompanyDetailsData();
      if (!_unsyncedSections.contains('company')) {
        _companyDetails = const CompanyDetailsData();
      }
    }

    // --- Basic Info ---
    final hydratedBasic = BasicInfoData(
      photoUrl: serverAvatar,
      bannerUrl: serverBanner,
      displayName: serverName,
      bio: serverBio,
      city: serverCity,
      hubName: cachedBasic?.hubName ?? '',
      languages: cachedBasic?.languages ?? const [],
      cityLastChangedAt: cachedBasic?.cityLastChangedAt,
    );
    _serverBasicInfo = hydratedBasic;
    if (!_unsyncedSections.contains('basic')) {
      _basicInfo = hydratedBasic;
      await ds.saveBasicInfo(_basicInfo);
    }

    // --- Skills ---
    if (me['skills'] is List) {
      final skList = me['skills'] as List;
      final serverSkills = skList.whereType<Map>().map((item) {
        return UserSkillSelection(
          skillId: item['skillId']?.toString() ?? item['id']?.toString() ?? '',
          name:
              item['name']?.toString() ??
              ((item['skill'] is Map)
                  ? item['skill']['name']?.toString()
                  : null) ??
              'Skill',
          proficiency: SkillProficiencyLevel.fromString(
            item['proficiency']?.toString(),
          ),
        );
      }).toList();
      _serverUserSkills = serverSkills;
      if (!_unsyncedSections.contains('skills')) {
        _userSkills = List.from(serverSkills);
        await ds.saveUserSkills(_userSkills);
      }
    }
  }

  String _extractHandleFromUrl(String? url) {
    if (url == null || url.trim().isEmpty) return '';
    final last = url
        .trim()
        .split('/')
        .lastWhere((s) => s.isNotEmpty, orElse: () => '');
    return last.replaceFirst(RegExp(r'^@+'), '');
  }

  String _yearsToExperienceLabel(int years) {
    if (years <= 1) return 'Less than 1 year';
    if (years <= 3) return '1–3 years';
    if (years <= 5) return '3–5 years';
    return '5+ years';
  }

  int? _experienceLabelToYears(String exp) {
    final trimmed = exp.trim();
    if (trimmed.isEmpty) return null;
    if (trimmed.startsWith('Less')) return 0;
    if (trimmed.startsWith('1')) return 2;
    if (trimmed.startsWith('3')) return 4;
    if (trimmed.startsWith('5')) return 5;
    return int.tryParse(trimmed);
  }

  void _applyVerificationPayload(Map<String, dynamic> status) {
    final isVerified = status['isVerified'] as bool? ?? false;
    final stateStr =
        status['state'] as String? ?? (isVerified ? 'APPROVED' : 'NOT_STARTED');
    final upper = stateStr.toUpperCase().replaceAll('_', '');
    VerificationState st;
    switch (upper) {
      case 'APPROVED':
        st = VerificationState.approved;
        break;
      case 'UNDERREVIEW':
        st = VerificationState.underReview;
        break;
      case 'CHANGESNEEDED':
      case 'REJECTED':
        st = VerificationState.changesNeeded;
        break;
      default:
        st = isVerified
            ? VerificationState.approved
            : VerificationState.notStarted;
    }
    final subAcct =
        status['submittedAccount'] as String? ??
        status['handle'] as String? ??
        status['businessName'] as String? ??
        _serverVerificationData.submittedAccount;
    final nextVerif = _serverVerificationData.copyWith(
      state: st,
      submittedAccount: subAcct,
      oneTimeCode:
          status['oneTimeCode'] as String? ??
          _serverVerificationData.oneTimeCode,
      attemptsRemaining:
          (status['attemptsRemaining'] as num?)?.toInt() ??
          _serverVerificationData.attemptsRemaining,
    );
    _serverVerificationData = nextVerif;
    if (!_unsyncedSections.contains('verification')) {
      _verificationData = nextVerif;
      unawaited(_scopedLocalDataSource.saveVerificationData(_verificationData));
    }
  }

  Future<void> _refreshCreatorCompletion({bool throwOnError = false}) async {
    try {
      final breakdown = await _remoteDataSource.getCreatorCompletion();
      _creatorCompletionBreakdown = breakdown;
      _creatorCompletionError = null;
    } catch (e) {
      _creatorCompletionBreakdown = null;
      _creatorCompletionError = e.toString();
      if (throwOnError) rethrow;
    }
  }

  // ==============================================================================
  // Draft Saving (Client-only until explicit save succeeds)
  // ==============================================================================

  Future<void> _markUnsynced(String section) async {
    _unsyncedSections.add(section);
    await _scopedLocalDataSource.saveUnsyncedSections(_unsyncedSections);
    _notifyChanged();
  }

  Future<void> _markSynced(String section) async {
    _unsyncedSections.remove(section);
    await _scopedLocalDataSource.saveUnsyncedSections(_unsyncedSections);
    _notifyChanged();
  }

  @override
  Future<void> saveBasicInfoDraft(BasicInfoData data) async {
    _basicInfo = data;
    await _scopedLocalDataSource.saveBasicInfo(data);
    await _markUnsynced('basic');
  }

  @override
  Future<void> saveCategorySelection(List<String> categoryIds) async {
    _selectedCategoryIds = List.from(categoryIds);
    await _scopedLocalDataSource.saveSelectedCategories(_selectedCategoryIds);
    await _markUnsynced('categories');
  }

  @override
  Future<void> saveSkillSelection(List<UserSkillSelection> skills) async {
    _userSkills = List.from(skills);
    await _scopedLocalDataSource.saveUserSkills(_userSkills);
    await _markUnsynced('skills');
  }

  @override
  Future<void> saveCreatorDetailsDraft(CreatorDetailsData data) async {
    _creatorDetails = data;
    await _scopedLocalDataSource.saveCreatorDetails(data);
    await _markUnsynced('creator');
  }

  @override
  Future<void> saveProfessionalDetailsDraft(
    ProfessionalDetailsData data,
  ) async {
    _professionalDetails = data;
    await _scopedLocalDataSource.saveProfessionalDetails(data);
    await _markUnsynced('professional');
  }

  @override
  Future<void> savePodcastDetailsDraft(PodcastDetailsData data) async {
    _podcastDetails = data;
    await _scopedLocalDataSource.savePodcastDetails(data);
    await _markUnsynced('podcast');
  }

  @override
  Future<void> saveCompanyDetailsDraft(CompanyDetailsData data) async {
    _companyDetails = data;
    await _scopedLocalDataSource.saveCompanyDetails(data);
    await _markUnsynced('company');
  }

  @override
  Future<void> saveSocialAccountsDraft(
    List<SocialPlatformAccount> accounts,
  ) async {
    _socialAccounts = List.from(accounts);
    await _scopedLocalDataSource.saveSocialAccounts(_socialAccounts);
    await _markUnsynced('social');
  }

  @override
  Future<void> saveVerificationDraft(VerificationData data) async {
    _verificationData = data;
    await _scopedLocalDataSource.saveVerificationData(data);
    await _markUnsynced('verification');
  }

  // ==============================================================================
  // Role Resolution (Authoritative backend roles + account-scoped explicit choice)
  // ==============================================================================

  @override
  Future<UserRole> resolveActiveRole({UserRole? fallback}) async {
    final uid =
        _activeBackendUserId ??
        await _localDataSource.getAuthoritativeBackendUserId();

    if (_authoritativeRoles.isNotEmpty) {
      final scopedSaved = await _localDataSource.getSelectedRole(userId: uid);
      if (scopedSaved != null && scopedSaved.trim().isNotEmpty) {
        final parsed = UserRole.fromString(scopedSaved);
        if (_authoritativeRoles.contains(parsed)) {
          return parsed;
        }
      }
      if (fallback != null && _authoritativeRoles.contains(fallback)) {
        return fallback;
      }
      return _authoritativeRoles.first;
    }

    final savedRole = await _localDataSource.getSelectedRole(userId: uid);
    if (savedRole != null && savedRole.trim().isNotEmpty) {
      return UserRole.fromString(savedRole);
    }
    try {
      final user = Supabase.instance.client.auth.currentUser;
      final metaRole = user?.userMetadata?['role'] as String?;
      if (metaRole != null && metaRole.trim().isNotEmpty) {
        return UserRole.fromString(metaRole);
      }
    } catch (_) {}
    return fallback ?? UserRole.creator;
  }

  String? _normalizeHttpsUrl(String? raw) {
    if (raw == null) return null;
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return null;
    if (trimmed.startsWith('https://')) return trimmed;
    if (trimmed.startsWith('http://')) {
      return 'https://${trimmed.substring(7)}';
    }
    return 'https://$trimmed';
  }

  String _buildSocialProfileUrl(String platform, String cleanHandle) {
    switch (platform.toLowerCase()) {
      case 'instagram':
        return 'instagram.com/$cleanHandle';
      case 'youtube':
        return 'youtube.com/@$cleanHandle';
      case 'linkedin':
        return 'linkedin.com/in/$cleanHandle';
      case 'x':
      case 'twitter':
        return 'x.com/$cleanHandle';
      default:
        return '${platform.toLowerCase()}.com/$cleanHandle';
    }
  }

  // ==============================================================================
  // Unified Completion Calculation (Authoritative for Creator; Server-Derived elsewhere)
  // ==============================================================================

  @override
  Future<ProfileOverviewData> getProfileOverview({
    required UserRole role,
  }) async {
    await _syncWithBackend();

    if (_fetchStatus == ProfileFetchStatus.error && !_hasFetchedFromBackend) {
      return ProfileOverviewData(
        completionPercentage: 0,
        isLevel1: false,
        isLevel2: false,
        nextActionTitle: 'Retry profile sync',
        nextActionKey: 'retry',
        requiredSections: const [],
        verificationSections: const [],
        isScoreAvailable: false,
        scoreSource: CompletionScoreSource.unavailable,
        fetchFailed: true,
        errorMessage: _lastFetchError ?? "Your profile couldn't be loaded.",
        hasServerProfile: false,
        hasCachedData: _hasCachedProfileData,
        loadOutcome: _loadOutcome == ProfileLoadOutcome.idle
            ? ProfileLoadOutcome.transientError
            : _loadOutcome,
        unsyncedSections: Set.unmodifiable(_unsyncedSections),
      );
    }

    // Use ONLY server-confirmed state (never client-only drafts!) for completion
    if (role == UserRole.creator &&
        _creatorCompletionBreakdown != null &&
        _creatorCompletionBreakdown!.containsKey('completionScore')) {
      return _buildCreatorOverviewFromServerBreakdown(
        _creatorCompletionBreakdown!,
      );
    }

    if (role == UserRole.brand) {
      final isCompanyDone =
          _serverCompanyDetails.companyName.trim().isNotEmpty &&
          (_serverCompanyDetails.description.trim().isNotEmpty ||
              _serverBrandHasVerificationMarker ||
              _serverVerificationData.state == VerificationState.underReview ||
              _serverVerificationData.state == VerificationState.approved ||
              _serverCompanyDetails.businessCategory.trim().isNotEmpty);
      final isVerificationDone =
          _serverVerificationData.state == VerificationState.approved;

      int pct = 0;
      if (isCompanyDone) pct += 40;
      if (_serverVerificationData.state == VerificationState.underReview) {
        pct += 30;
      }
      if (isVerificationDone) pct += 60;

      return ProfileOverviewData(
        completionPercentage: pct.clamp(0, 100),
        isLevel1: isCompanyDone,
        isLevel2: isVerificationDone,
        nextActionTitle: isCompanyDone
            ? 'Business verification'
            : 'Company details',
        nextActionKey: isCompanyDone ? 'verification' : 'companyDetails',
        isScoreAvailable: true,
        scoreSource: CompletionScoreSource.clientDerivedFromServer,
        hasServerProfile: _serverExistingRoles.contains(UserRole.brand),
        hasCachedData: _hasCachedProfileData,
        loadOutcome: _serverExistingRoles.contains(UserRole.brand)
            ? ProfileLoadOutcome.loaded
            : ProfileLoadOutcome.missingProfile,
        unsyncedSections: Set.unmodifiable(_unsyncedSections),
        requiredSections: [
          ProfileSectionItem(
            key: 'companyDetails',
            title: 'Company details',
            subtitle: isCompanyDone
                ? [
                        _serverCompanyDetails.businessCategory,
                        _serverCompanyDetails.city,
                      ]
                      .where((s) => s.isNotEmpty)
                      .join(' · ')
                      .ifEmpty('Company details saved')
                : 'Company name and description missing',
            isRequired: true,
            isDone: isCompanyDone,
          ),
        ],
        verificationSections: [
          ProfileSectionItem(
            key: 'verification',
            title: 'Business verification',
            subtitle: isCompanyDone
                ? 'Upload documents for review'
                : 'Finish company details first',
            isRequired: false,
            isDone: isVerificationDone,
            isLocked: !isCompanyDone,
            lockReason: 'Finish company details first',
          ),
          const ProfileSectionItem(
            key: 'plan',
            title: 'Choose a plan',
            subtitle: 'Optional · you start on Free',
            isRequired: false,
            isDone: false,
          ),
        ],
      );
    }

    // Creator fallback (only when server breakdown isn't returned, e.g. minimal test mocks) /
    // Production Professional / Podcaster (no backend completion endpoint exists for these two)
    final isBasicDone =
        _serverBasicInfo.displayName.isNotEmpty &&
        _serverBasicInfo.bio.isNotEmpty &&
        _serverBasicInfo.city.isNotEmpty;
    final isTaxonomyDone =
        _serverUserSkills.isNotEmpty || _serverCategoryIds.isNotEmpty;

    bool isRoleDone = false;
    final String roleSectionKey;
    final String roleSectionTitle;

    if (role == UserRole.creator) {
      isRoleDone =
          _serverCreatorDetails.contentTypes.isNotEmpty ||
          (_serverCreatorDetails.minRate != null &&
              _serverCreatorDetails.minRate! > 0);
      roleSectionKey = 'creatorDetails';
      roleSectionTitle = 'Creator details';
    } else if (role == UserRole.professional) {
      isRoleDone = _serverProfessionalDetails.professionalType.isNotEmpty;
      roleSectionKey = 'professionalDetails';
      roleSectionTitle = 'Professional details';
    } else {
      isRoleDone =
          _serverPodcastDetails.showName.isNotEmpty &&
          _serverPodcastDetails.platformLinks.isNotEmpty;
      roleSectionKey = 'podcastDetails';
      roleSectionTitle = 'Podcast details';
    }

    final connectedAccounts = _serverSocialAccounts
        .where(
          (a) =>
              a.status == SocialPlatformStatus.connected ||
              a.status == SocialPlatformStatus.verified,
        )
        .toList();
    final isSocialConnected = connectedAccounts.isNotEmpty;
    final isLevel1 = isBasicDone && isTaxonomyDone && isRoleDone;
    final isVerified =
        _serverVerificationData.state == VerificationState.approved;

    int pct = 0;
    if (isBasicDone) pct += 30;
    if (isTaxonomyDone) pct += 25;
    if (isRoleDone) pct += 25;
    if (isSocialConnected) pct += 20;

    String nextKey = 'basicInfo';
    String nextTitle = 'Basic information';
    if (isBasicDone && !isTaxonomyDone) {
      nextKey = 'categorySkills';
      nextTitle = 'Category and skills';
    } else if (isBasicDone && isTaxonomyDone && !isRoleDone) {
      nextKey = roleSectionKey;
      nextTitle = roleSectionTitle;
    } else if (isLevel1 && !isSocialConnected) {
      nextKey = 'socialAccounts';
      nextTitle = 'Social accounts';
    } else if (isLevel1 && isSocialConnected && !isVerified) {
      nextKey = 'verification';
      nextTitle = 'Get verified';
    }

    final connectedSummary = connectedAccounts
        .map((a) => a.platform)
        .join(', ');
    final scoreUnavailableForCreator =
        role == UserRole.creator && _creatorCompletionError != null;

    return ProfileOverviewData(
      completionPercentage: scoreUnavailableForCreator ? 0 : pct.clamp(0, 100),
      isLevel1: isLevel1,
      isLevel2: isVerified,
      nextActionTitle: nextTitle,
      nextActionKey: nextKey,
      isScoreAvailable: !scoreUnavailableForCreator,
      scoreSource: scoreUnavailableForCreator
          ? CompletionScoreSource.unavailable
          : CompletionScoreSource.clientDerivedFromServer,
      errorMessage: _creatorCompletionError,
      hasServerProfile: _serverExistingRoles.contains(role),
      hasCachedData: _hasCachedProfileData,
      loadOutcome: _serverExistingRoles.contains(role)
          ? ProfileLoadOutcome.loaded
          : ProfileLoadOutcome.missingProfile,
      unsyncedSections: Set.unmodifiable(_unsyncedSections),
      requiredSections: [
        ProfileSectionItem(
          key: 'basicInfo',
          title: 'Basic information',
          subtitle: isBasicDone
              ? 'Photo, name, bio, city'
              : 'Display name, bio, or city missing',
          isRequired: true,
          isDone: isBasicDone,
        ),
        ProfileSectionItem(
          key: 'categorySkills',
          title: 'Category and skills',
          subtitle: isTaxonomyDone
              ? '${_serverUserSkills.length} skills, ${_serverCategoryIds.length} categories'
              : 'Pick category and skills',
          isRequired: true,
          isDone: isTaxonomyDone,
        ),
        ProfileSectionItem(
          key: roleSectionKey,
          title: roleSectionTitle,
          subtitle: isRoleDone
              ? 'Formats and details saved'
              : 'Add formats or role details',
          isRequired: true,
          isDone: isRoleDone,
        ),
      ],
      verificationSections: [
        ProfileSectionItem(
          key: 'socialAccounts',
          title: 'Social accounts',
          subtitle: isSocialConnected
              ? '$connectedSummary connected'
              : 'Connect a social account to start',
          isRequired: false,
          isDone: isSocialConnected,
        ),
        ProfileSectionItem(
          key: 'verification',
          title: 'Verification',
          subtitle: isSocialConnected
              ? 'Submit code in bio for review'
              : 'Connect a social account first',
          isRequired: false,
          isDone: isVerified,
          isLocked: !isSocialConnected,
          lockReason: 'Connect a social account first',
        ),
      ],
    );
  }

  ProfileOverviewData _buildCreatorOverviewFromServerBreakdown(
    Map<String, dynamic> payload,
  ) {
    final score = ((payload['completionScore'] as num?)?.toInt() ?? 0).clamp(
      0,
      100,
    );
    final rawBreakdown = payload['sectionBreakdown'];
    final tips = (payload['validationTips'] as List<dynamic>? ?? const [])
        .map((e) => e.toString())
        .toList();

    bool isSectionDone(String name) {
      if (rawBreakdown is Map) {
        final entry = rawBreakdown[name];
        if (entry is Map) {
          return entry['completed'] == true || entry['isComplete'] == true;
        }
        return false;
      }
      if (rawBreakdown is List) {
        for (final item in rawBreakdown.whereType<Map>()) {
          if (item['section']?.toString() == name) {
            return item['completed'] == true || item['isComplete'] == true;
          }
        }
      }
      return false;
    }

    final hasBio = isSectionDone('bio');
    final hasLocation = isSectionDone('location');
    final hasTagline = isSectionDone('tagline');
    final hasCategories = isSectionDone('categories');
    final hasSkills = isSectionDone('skills');
    final hasRates = isSectionDone('rate') || isSectionDone('rates');
    final hasSocial = isSectionDone('socialLinks');

    final isBasicComplete = hasBio && hasLocation;
    final isTaxonomyComplete = hasCategories && hasSkills;
    final isRoleComplete = hasRates && hasTagline;
    final isLevel1Complete =
        payload['isComplete'] == true ||
        (isBasicComplete && isTaxonomyComplete && isRoleComplete);

    final isVerified =
        _serverVerificationData.state == VerificationState.approved;

    final connectedAccounts = _serverSocialAccounts
        .where(
          (a) =>
              a.status == SocialPlatformStatus.connected ||
              a.status == SocialPlatformStatus.verified,
        )
        .toList();
    final connectedSummary = connectedAccounts
        .map((a) => a.platform)
        .join(', ');

    String nextKey = 'basicInfo';
    String nextTitle = 'Basic information';
    if (isBasicComplete && !isTaxonomyComplete) {
      nextKey = 'categorySkills';
      nextTitle = 'Category and skills';
    } else if (isBasicComplete && isTaxonomyComplete && !isRoleComplete) {
      nextKey = 'creatorDetails';
      nextTitle = 'Creator details';
    } else if (isBasicComplete &&
        isTaxonomyComplete &&
        isRoleComplete &&
        !hasSocial) {
      nextKey = 'socialAccounts';
      nextTitle = 'Social accounts';
    } else if (score == 100 && !isVerified) {
      nextKey = 'verification';
      nextTitle = 'Get verified';
    } else if (score == 100) {
      nextKey = 'dashboard';
      nextTitle = 'Launch Dashboard';
    }

    final missingBasicParts = <String>[
      if (!hasBio) 'bio (20+ chars)',
      if (!hasLocation) 'city',
    ];
    final missingRoleParts = <String>[
      if (!hasTagline) 'tagline (15%)',
      if (!hasRates) 'starting rate (15%)',
    ];

    return ProfileOverviewData(
      completionPercentage: score,
      isLevel1: isLevel1Complete,
      isLevel2: isVerified,
      nextActionTitle: nextTitle,
      nextActionKey: nextKey,
      isScoreAvailable: true,
      scoreSource: CompletionScoreSource.serverAuthoritative,
      validationTips: tips,
      hasServerProfile: _serverExistingRoles.contains(UserRole.creator),
      hasCachedData: _hasCachedProfileData,
      loadOutcome: _serverExistingRoles.contains(UserRole.creator)
          ? ProfileLoadOutcome.loaded
          : ProfileLoadOutcome.missingProfile,
      unsyncedSections: Set.unmodifiable(_unsyncedSections),
      requiredSections: [
        ProfileSectionItem(
          key: 'basicInfo',
          title: 'Basic information',
          subtitle: isBasicComplete
              ? 'Bio & city verified'
              : 'Missing ${missingBasicParts.join(' & ')}',
          isRequired: true,
          isDone: isBasicComplete,
        ),
        ProfileSectionItem(
          key: 'categorySkills',
          title: 'Category and skills',
          subtitle: isTaxonomyComplete
              ? '${_serverUserSkills.length} skills, ${_serverCategoryIds.length} categories'
              : 'Add categories & skills',
          isRequired: true,
          isDone: isTaxonomyComplete,
        ),
        ProfileSectionItem(
          key: 'creatorDetails',
          title: 'Creator details',
          subtitle: isRoleComplete
              ? 'Tagline & starting rate verified'
              : 'Missing ${missingRoleParts.join(' & ')}',
          isRequired: true,
          isDone: isRoleComplete,
        ),
      ],
      verificationSections: [
        ProfileSectionItem(
          key: 'socialAccounts',
          title: 'Social accounts',
          subtitle: hasSocial
              ? (connectedSummary.isNotEmpty
                    ? '$connectedSummary connected'
                    : 'Social links verified')
              : 'Connect a social account',
          isRequired: false,
          isDone: hasSocial,
        ),
        ProfileSectionItem(
          key: 'verification',
          title: 'Verification',
          subtitle: hasSocial
              ? 'Submit code in bio for review'
              : 'Connect a social account first',
          isRequired: false,
          isDone: isVerified,
          isLocked: !hasSocial,
          lockReason: 'Connect a social account first',
        ),
      ],
    );
  }

  // ==============================================================================
  // Section Reads & Server-Confirmed Updates
  // ==============================================================================

  @override
  Future<BasicInfoData> getBasicInfo() async {
    await _syncWithBackend();
    return _basicInfo;
  }

  static bool _isEphemeralPresignedMediaUrl(String? url) {
    if (url == null) return false;
    final clean = url.trim();
    if (clean.isEmpty) return false;
    if (clean.length > 500) return true;
    final lower = clean.toLowerCase();
    return lower.contains('x-amz-signature=') ||
        lower.contains('x-amz-security-token=') ||
        lower.contains('x-amz-credential=');
  }

  void _evictImageFromCache(String? url) {
    final clean = url?.trim() ?? '';
    if (clean.isEmpty) return;
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) return;
    try {
      PaintingBinding.instance.imageCache.evict(NetworkImage(clean));
    } catch (_) {}
  }

  @override
  Future<void> syncUploadedAvatar({required String avatarUrl}) async {
    final clean = avatarUrl.trim();
    final previousUrl = _basicInfo.photoUrl;
    if (previousUrl != null && previousUrl.trim() != clean) {
      _evictImageFromCache(previousUrl);
    }

    _basicInfo = _basicInfo.copyWith(photoUrl: clean);
    _serverBasicInfo = _serverBasicInfo.copyWith(photoUrl: clean);
    await _scopedLocalDataSource.saveBasicInfo(_basicInfo);

    if (clean.isNotEmpty && !_isEphemeralPresignedMediaUrl(clean)) {
      try {
        await _remoteDataSource.syncWithSupabaseUserMetadata(avatarUrl: clean);
      } catch (_) {}
    }

    _hasFetchedFromBackend = true;
    _fetchStatus = ProfileFetchStatus.loaded;
    stateRevision.value++;
  }

  @override
  Future<void> clearUploadedAvatar() async {
    final previousUrl = _basicInfo.photoUrl;
    _evictImageFromCache(previousUrl);

    _basicInfo = _basicInfo.copyWith(photoUrl: '');
    _serverBasicInfo = _serverBasicInfo.copyWith(photoUrl: '');
    await _scopedLocalDataSource.saveBasicInfo(_basicInfo);
    try {
      await _remoteDataSource.syncWithSupabaseUserMetadata(avatarUrl: '');
    } catch (_) {}

    _hasFetchedFromBackend = true;
    _fetchStatus = ProfileFetchStatus.loaded;
    stateRevision.value++;
  }

  @override
  Future<void> syncUploadedBanner({required String bannerUrl}) async {
    final clean = bannerUrl.trim();
    final previousUrl = _basicInfo.bannerUrl;
    if (previousUrl != null && previousUrl.trim() != clean) {
      _evictImageFromCache(previousUrl);
    }

    _basicInfo = _basicInfo.copyWith(bannerUrl: clean);
    _serverBasicInfo = _serverBasicInfo.copyWith(bannerUrl: clean);
    await _scopedLocalDataSource.saveBasicInfo(_basicInfo);

    _hasFetchedFromBackend = true;
    _fetchStatus = ProfileFetchStatus.loaded;
    stateRevision.value++;
  }

  @override
  Future<void> clearUploadedBanner() async {
    final previousUrl = _basicInfo.bannerUrl;
    _evictImageFromCache(previousUrl);

    _basicInfo = _basicInfo.copyWith(bannerUrl: '');
    _serverBasicInfo = _serverBasicInfo.copyWith(bannerUrl: '');
    await _scopedLocalDataSource.saveBasicInfo(_basicInfo);

    _hasFetchedFromBackend = true;
    _fetchStatus = ProfileFetchStatus.loaded;
    stateRevision.value++;
  }

  @override
  Future<void> updateBasicInfo(BasicInfoData data) async {
    _basicInfo = data;
    await _scopedLocalDataSource.saveBasicInfo(data);
    await _markUnsynced('basic');

    final safeMetadataAvatar = _isEphemeralPresignedMediaUrl(data.photoUrl)
        ? null
        : data.photoUrl;

    // Best-effort Supabase Auth metadata mirror
    try {
      await _remoteDataSource.syncWithSupabaseUserMetadata(
        displayName: data.displayName,
        avatarUrl: safeMetadataAvatar,
        bio: data.bio,
        city: data.city,
      );
    } catch (_) {}

    // Persist to backend API — DO NOT swallow failures
    final nameParts = data.displayName.trim().split(RegExp(r'\s+'));
    final firstName = nameParts.isNotEmpty
        ? nameParts.first
        : data.displayName.trim();
    final lastName = nameParts.length > 1
        ? nameParts.sublist(1).join(' ')
        : null;

    // Never overwrite avatarMediaId-bound photos by sending an expiring presigned S3 URL
    // into PATCH /users/me `avatarUrl` (which enforces HttpUrlSchema maxLength 512).
    final photoChanged = (data.photoUrl ?? '').trim() !=
        (_serverBasicInfo.photoUrl ?? '').trim();
    final sendAvatarUrl = (photoChanged &&
            data.photoUrl != null &&
            data.photoUrl!.trim().isNotEmpty &&
            !_isEphemeralPresignedMediaUrl(data.photoUrl))
        ? data.photoUrl
        : null;

    await _remoteDataSource.updateUserInfo(
      firstName: firstName,
      lastName: lastName,
      avatarUrl: sendAvatarUrl,
    );

    final activeRole = await resolveActiveRole();
    if (activeRole == UserRole.creator) {
      await _remoteDataSource.updateCreatorProfile({
        'bio': data.bio,
        'locationCity': data.city,
        if (data.city.trim().isNotEmpty) 'locationCountry': 'IN',
      });
      _serverExistingRoles.add(UserRole.creator);
      await _refreshCreatorCompletion();
    } else if (activeRole == UserRole.professional) {
      await _remoteDataSource.updateProfessionalProfile({
        'bio': data.bio,
        'locationCity': data.city,
        if (data.city.trim().isNotEmpty) 'locationCountry': 'IN',
      });
      _serverExistingRoles.add(UserRole.professional);
    } else if (activeRole == UserRole.podcaster &&
        _companyDetails.companyName.isEmpty &&
        _podcastDetails.showName.trim().isNotEmpty) {
      await _remoteDataSource.updatePodcasterProfile({
        'podcastName': _podcastDetails.showName,
        'description': data.bio,
      });
      _serverExistingRoles.add(UserRole.podcaster);
    } else if (activeRole == UserRole.brand &&
        _companyDetails.companyName.isNotEmpty) {
      await _remoteDataSource.updateBrandProfile({
        'companyName': _companyDetails.companyName,
        'bio': data.bio,
      });
      _serverExistingRoles.add(UserRole.brand);
    }

    _serverBasicInfo = data;
    _hasFetchedFromBackend = true;
    _fetchStatus = ProfileFetchStatus.loaded;
    await _markSynced('basic');
  }

  @override
  Future<List<CategoryItem>> getCategories() =>
      _remoteDataSource.getCategories();

  @override
  Future<List<SkillItem>> getSkills() => _remoteDataSource.getSkills();

  @override
  Future<List<UserSkillSelection>> getUserSkills() async {
    await _syncWithBackend();
    return _userSkills;
  }

  @override
  Future<void> updateUserSkills(
    List<UserSkillSelection> skills,
    List<String> categoryIds,
  ) async {
    _userSkills = List.from(skills);
    _selectedCategoryIds = List.from(categoryIds);
    await _scopedLocalDataSource.saveUserSkills(_userSkills);
    await _scopedLocalDataSource.saveSelectedCategories(_selectedCategoryIds);
    await _markUnsynced('skills');
    await _markUnsynced('categories');

    await _remoteDataSource.updateUserSkills(skills);
    final currentRole = await resolveActiveRole();
    if (currentRole == UserRole.creator) {
      await _remoteDataSource.updateCreatorProfile({
        'categoryIds': categoryIds,
      });
      _serverExistingRoles.add(UserRole.creator);
      await _refreshCreatorCompletion();
    }

    _serverUserSkills = List.from(skills);
    _serverCategoryIds = List.from(categoryIds);
    await _markSynced('skills');
    await _markSynced('categories');
  }

  @override
  Future<CreatorDetailsData> getCreatorDetails() async {
    await _syncWithBackend();
    return _creatorDetails;
  }

  @override
  Future<void> updateCreatorDetails(CreatorDetailsData data) async {
    _creatorDetails = data;
    await _scopedLocalDataSource.saveCreatorDetails(data);
    await _markUnsynced('creator');

    final payload = <String, dynamic>{
      'isRemote': data.availability != AvailabilityStatus.busy,
      if (data.tagline.trim().isNotEmpty) 'tagline': data.tagline.trim(),
      if (data.minRate != null) 'startingRate': data.minRate,
    };
    await _remoteDataSource.updateCreatorProfile(payload);
    _serverExistingRoles.add(UserRole.creator);
    _serverCreatorDetails = data;
    await _refreshCreatorCompletion();
    await _markSynced('creator');
  }

  @override
  Future<ProfessionalDetailsData> getProfessionalDetails() async {
    await _syncWithBackend();
    return _professionalDetails;
  }

  @override
  Future<void> updateProfessionalDetails(ProfessionalDetailsData data) async {
    _professionalDetails = data;
    await _scopedLocalDataSource.saveProfessionalDetails(data);
    await _markUnsynced('professional');

    final years = _experienceLabelToYears(data.experience);
    final payload = <String, dynamic>{
      'headline': data.professionalType,
      'equipmentList': data.tools,
      if (years != null) 'yearsExperience': years,
      if (data.minRate != null) 'dayRate': data.minRate,
    };
    await _remoteDataSource.updateProfessionalProfile(payload);
    _serverExistingRoles.add(UserRole.professional);
    _serverProfessionalDetails = data;
    await _markSynced('professional');
  }

  @override
  Future<PodcastDetailsData> getPodcastDetails() async {
    await _syncWithBackend();
    return _podcastDetails;
  }

  @override
  Future<void> updatePodcastDetails(PodcastDetailsData data) async {
    _podcastDetails = data;
    await _scopedLocalDataSource.savePodcastDetails(data);
    await _markUnsynced('podcast');

    final firstLink = data.platformLinks.isNotEmpty
        ? _normalizeHttpsUrl(data.platformLinks.first)
        : null;
    await _remoteDataSource.updatePodcasterProfile({
      'podcastName': data.showName,
      'description': data.description,
      if (firstLink != null) 'rssFeedUrl': firstLink,
    });
    _serverExistingRoles.add(UserRole.podcaster);
    _serverPodcastDetails = data;
    await _markSynced('podcast');
  }

  @override
  Future<CompanyDetailsData> getCompanyDetails() async {
    await _syncWithBackend();
    return _companyDetails;
  }

  @override
  Future<void> updateCompanyDetails(CompanyDetailsData data) async {
    _companyDetails = data;
    await _scopedLocalDataSource.saveCompanyDetails(data);
    await _markUnsynced('company');

    final cleanWebsite = _normalizeHttpsUrl(data.websiteUrl);
    await _remoteDataSource.updateBrandProfile({
      'companyName': data.companyName,
      if (data.businessCategory.isNotEmpty) 'industry': data.businessCategory,
      if (data.teamSize.isNotEmpty) 'companySize': data.teamSize,
      if (cleanWebsite != null) 'websiteUrl': cleanWebsite,
      if (data.description.isNotEmpty) 'bio': data.description,
    });
    _serverExistingRoles.add(UserRole.brand);
    _serverCompanyDetails = data;
    await _markSynced('company');
  }

  String? _formatIntegerCount(num? raw) {
    if (raw == null) return null;
    final digits = raw.toInt().toString();
    if (digits.length <= 3) return digits;
    final buf = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      final remaining = digits.length - i;
      if (i > 0 && remaining % 3 == 0) buf.write(',');
      buf.write(digits[i]);
    }
    return buf.toString();
  }

  String? _formatSyncTimestamp(String? iso) {
    if (iso == null || iso.trim().isEmpty) return null;
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return iso;
    final y = dt.year.toString().padLeft(4, '0');
    final mo = dt.month.toString().padLeft(2, '0');
    final d = dt.day.toString().padLeft(2, '0');
    final h = dt.hour.toString().padLeft(2, '0');
    final m = dt.minute.toString().padLeft(2, '0');
    return '$y-$mo-$d $h:$m';
  }

  SocialPlatformAccount _mapSocialAccountDto(Map<String, dynamic> dto) {
    final rawPlatform = (dto['platform'] as String? ?? 'YOUTUBE').toUpperCase();
    final platformName = rawPlatform == 'YOUTUBE'
        ? 'YouTube'
        : (rawPlatform == 'INSTAGRAM' ? 'Instagram' : rawPlatform);

    final verificationStatus =
        (dto['verificationStatus'] as String? ?? 'UNVERIFIED').toUpperCase();
    final hasToken = dto['hasOAuthToken'] == true;
    final expiresIso = dto['tokenExpiresAt'] as String?;
    final expiresAt = expiresIso != null ? DateTime.tryParse(expiresIso) : null;
    final isTokenExpired =
        hasToken && expiresAt != null && expiresAt.isBefore(DateTime.now());

    SocialPlatformStatus mappedStatus;
    switch (verificationStatus) {
      case 'VERIFIED':
        mappedStatus = isTokenExpired
            ? SocialPlatformStatus.expired
            : SocialPlatformStatus.verified;
        break;
      case 'EXPIRED':
        mappedStatus = SocialPlatformStatus.expired;
        break;
      case 'REJECTED':
        mappedStatus = SocialPlatformStatus.permissionDenied;
        break;
      case 'CODE_ISSUED':
      case 'PENDING_REVIEW':
        mappedStatus = SocialPlatformStatus.connected;
        break;
      default:
        mappedStatus = hasToken
            ? SocialPlatformStatus.connected
            : SocialPlatformStatus.notConnected;
    }

    final rawFollowers = dto['followersCount'] as num?;
    final rawMedia = dto['mediaCount'] as num?;
    final rawViews = dto['viewCount']?.toString();
    final parsedViews = rawViews != null ? num.tryParse(rawViews) : null;
    final lastSyncedIso = dto['lastSyncedAt'] as String?;

    final rawHandle = dto['handle']?.toString().trim();
    final normalizedHandle = (rawHandle != null && rawHandle.isNotEmpty)
        ? rawHandle.replaceFirst(RegExp(r'^@+'), '')
        : null;

    return SocialPlatformAccount(
      platform: platformName,
      backendId: dto['id']?.toString(),
      platformUserId: dto['platformUserId']?.toString(),
      handle: normalizedHandle,
      displayName: dto['displayName']?.toString(),
      avatarUrl: dto['avatarUrl']?.toString(),
      status: mappedStatus,
      followersCount: _formatIntegerCount(rawFollowers),
      postsCount: rawMedia?.toInt(),
      viewCount: parsedViews != null
          ? _formatIntegerCount(parsedViews)
          : rawViews,
      lastSyncedAtIso: lastSyncedIso,
      lastSyncedText: _formatSyncTimestamp(lastSyncedIso),
      tokenExpiresAtIso: expiresIso,
      verificationMethod: dto['verificationMethod']?.toString(),
      backendVerificationStatus: verificationStatus,
      rejectionReason: dto['rejectionReason']?.toString(),
      hasOAuthToken: hasToken,
      isBackendConfirmed: true,
      profileUrl: dto['profileUrl']?.toString(),
    );
  }

  Future<void> _applyAuthoritativeSocialVerifications(
    Map<String, dynamic> payload,
  ) async {
    final rawAccounts = payload['accounts'];
    if (rawAccounts is! List) return;
    final accountsJson = rawAccounts;
    final byPlatform = <String, SocialPlatformAccount>{};
    for (final item in accountsJson.whereType<Map>()) {
      final mapped = _mapSocialAccountDto(Map<String, dynamic>.from(item));
      byPlatform[mapped.platform.toLowerCase()] = mapped;
    }

    // Reconcile YouTube strictly from backend social_accounts; keep existing
    // non-YouTube entries unless backend social_accounts also verified them.
    final nextAccounts = _serverSocialAccounts.map((existing) {
      final lower = existing.platform.toLowerCase();
      if (byPlatform.containsKey(lower)) {
        return byPlatform[lower]!;
      }
      if (lower == 'youtube') {
        return const SocialPlatformAccount(
          platform: 'YouTube',
          status: SocialPlatformStatus.notConnected,
          isBackendConfirmed: false,
        );
      }
      return existing;
    }).toList();

    for (final entry in byPlatform.entries) {
      if (!nextAccounts.any((a) => a.platform.toLowerCase() == entry.key)) {
        nextAccounts.add(entry.value);
      }
    }

    _serverSocialAccounts = nextAccounts;
    _socialAccounts = List.from(nextAccounts);
    await _scopedLocalDataSource.saveSocialAccounts(_socialAccounts);
  }

  @override
  Future<List<SocialPlatformAccount>> getSocialAccounts() async {
    await _syncWithBackend();
    return _socialAccounts;
  }

  @override
  Future<List<SocialPlatformAccount>> refreshSocialAccounts() async {
    await _loadFromLocalStorage();
    final svPayload = await _remoteDataSource.getSocialVerifications();
    await _applyAuthoritativeSocialVerifications(svPayload);
    if (_authoritativeRoles.contains(UserRole.creator) ||
        _serverExistingRoles.contains(UserRole.creator)) {
      await _refreshCreatorCompletion(throwOnError: false);
    }
    _notifyChanged();
    return _socialAccounts;
  }

  @override
  Future<YouTubeOAuthInitiation> initiateYouTubeOAuth({
    String? redirectUri,
  }) async {
    final res = await _remoteDataSource.initiateSocialOAuth(
      platform: 'YOUTUBE',
      redirectUri: redirectUri,
    );
    return YouTubeOAuthInitiation(
      platform: res['platform']?.toString() ?? 'YOUTUBE',
      authorizationUrl: res['authorizationUrl'] as String,
      state: res['state'] as String,
      expiresInSeconds: (res['expiresInSeconds'] as num?)?.toInt() ?? 600,
    );
  }

  @override
  Future<SocialPlatformAccount> completeYouTubeOAuth({
    required String code,
    required String state,
    String? redirectUri,
  }) async {
    const retryDelays = [
      Duration(milliseconds: 800),
      Duration(milliseconds: 1200),
    ];
    late Map<String, dynamic> res;
    for (var attempt = 0; attempt <= retryDelays.length; attempt++) {
      try {
        res = await _remoteDataSource.completeSocialOAuth(
          platform: 'YOUTUBE',
          code: code,
          state: state,
          redirectUri: redirectUri,
        );
        break;
      } on ProfileRemoteException catch (e) {
        if (!e.isNetworkError || attempt == retryDelays.length) {
          rethrow;
        }
        await Future<void>.delayed(retryDelays[attempt]);
      }
    }
    final rawAccount = Map<String, dynamic>.from(res['account'] as Map);
    final confirmedFromCallback = _mapSocialAccountDto(rawAccount);

    // Re-fetch authoritative backend list to confirm DB persistence.
    try {
      await refreshSocialAccounts();
    } catch (_) {
      final nextAccounts = _serverSocialAccounts.map((a) {
        return a.platform.toLowerCase() == 'youtube'
            ? confirmedFromCallback
            : a;
      }).toList();
      _serverSocialAccounts = nextAccounts;
      _socialAccounts = List.from(nextAccounts);
      await _scopedLocalDataSource.saveSocialAccounts(_socialAccounts);
      _notifyChanged();
    }

    return _socialAccounts.firstWhere(
      (a) => a.platform.toLowerCase() == 'youtube',
      orElse: () => confirmedFromCallback,
    );
  }

  @override
  Future<SocialPlatformAccount> connectSocialAccount(
    String platform,
    String handle,
  ) async {
    final cleanHandle = handle.trim().replaceFirst(RegExp(r'^@+'), '');
    final updated = SocialPlatformAccount(
      platform: platform,
      handle: cleanHandle,
      status: SocialPlatformStatus.connected,
      lastSyncedText: 'Just now',
      profileUrl: _buildSocialProfileUrl(platform, cleanHandle),
    );

    final exists = _socialAccounts.any(
      (a) => a.platform.toLowerCase() == platform.toLowerCase(),
    );
    if (exists) {
      _socialAccounts = _socialAccounts
          .map(
            (a) => a.platform.toLowerCase() == platform.toLowerCase()
                ? updated
                : a,
          )
          .toList();
    } else {
      _socialAccounts = [..._socialAccounts, updated];
    }

    await _scopedLocalDataSource.saveSocialAccounts(_socialAccounts);
    await _markUnsynced('social');

    final activeRole = await resolveActiveRole();
    if (activeRole == UserRole.creator) {
      await _remoteDataSource.updateCreatorProfile({
        'socialLinks': _socialAccounts
            .where(
              (a) =>
                  a.handle != null &&
                  a.profileUrl != null &&
                  a.profileUrl!.trim().isNotEmpty,
            )
            .map((a) {
              final cleanUrl = _normalizeHttpsUrl(a.profileUrl);
              return {
                'platform': a.platform,
                'url': cleanUrl ?? a.profileUrl!.trim(),
              };
            })
            .toList(),
      });
      _serverExistingRoles.add(UserRole.creator);
      await _refreshCreatorCompletion();
    }

    _serverSocialAccounts = List.from(_socialAccounts);
    await _markSynced('social');
    return updated;
  }

  @override
  Future<void> disconnectSocialAccount(String platform) async {
    final isYouTube = platform.toLowerCase() == 'youtube';
    final existingIndex = _socialAccounts.indexWhere(
      (a) => a.platform.toLowerCase() == platform.toLowerCase(),
    );
    final existing = existingIndex >= 0 ? _socialAccounts[existingIndex] : null;

    if (isYouTube &&
        existing?.backendId != null &&
        existing!.backendId!.isNotEmpty) {
      // Call authoritative backend delete FIRST; on error, preserve existing connected state.
      await _remoteDataSource.disconnectSocialVerificationAccount(
        existing.backendId!,
      );
      final updatedList = _socialAccounts.map((a) {
        if (a.platform.toLowerCase() == 'youtube') {
          return const SocialPlatformAccount(
            platform: 'YouTube',
            status: SocialPlatformStatus.notConnected,
            isBackendConfirmed: true,
          );
        }
        return a;
      }).toList();
      _socialAccounts = updatedList;
      _serverSocialAccounts = List.from(updatedList);
      await _scopedLocalDataSource.saveSocialAccounts(_socialAccounts);
      await _refreshCreatorCompletion(throwOnError: false);
      await _markSynced('social');
      return;
    }

    _socialAccounts = _socialAccounts.map((a) {
      if (a.platform.toLowerCase() == platform.toLowerCase()) {
        return SocialPlatformAccount(
          platform: platform,
          status: SocialPlatformStatus.notConnected,
        );
      }
      return a;
    }).toList();

    await _scopedLocalDataSource.saveSocialAccounts(_socialAccounts);
    await _markUnsynced('social');

    final activeRole = await resolveActiveRole();
    if (activeRole == UserRole.creator) {
      await _remoteDataSource.updateCreatorProfile({
        'socialLinks': _socialAccounts
            .where(
              (a) =>
                  a.handle != null &&
                  a.profileUrl != null &&
                  a.profileUrl!.trim().isNotEmpty,
            )
            .map((a) {
              final cleanUrl = _normalizeHttpsUrl(a.profileUrl);
              return {
                'platform': a.platform,
                'url': cleanUrl ?? a.profileUrl!.trim(),
              };
            })
            .toList(),
      });
      _serverExistingRoles.add(UserRole.creator);
      await _refreshCreatorCompletion();
    }

    _serverSocialAccounts = List.from(_socialAccounts);
    await _markSynced('social');
  }

  @override
  Future<VerificationData> getVerificationData() async {
    await _syncWithBackend();
    try {
      final status = await _remoteDataSource.getVerificationStatus();
      if (status != null) {
        _applyVerificationPayload(status);
      }
    } catch (_) {}
    return _verificationData;
  }

  String _formatCurrentTimestamp() {
    final now = DateTime.now();
    final h = now.hour.toString().padLeft(2, '0');
    final m = now.minute.toString().padLeft(2, '0');
    return 'Today, $h:$m';
  }

  @override
  Future<void> submitCreatorVerification(
    String platform,
    String handle,
    String code,
  ) async {
    final cleanHandle = handle.trim().replaceFirst(RegExp(r'^@+'), '');
    final updated = _verificationData.copyWith(
      state: VerificationState.underReview,
      submittedAccount: '$platform @$cleanHandle',
      oneTimeCode: code,
      submittedDate: _formatCurrentTimestamp(),
    );
    _verificationData = updated;
    await _scopedLocalDataSource.saveVerificationData(updated);
    await _markUnsynced('verification');

    await _remoteDataSource.submitCreatorVerification(
      platform,
      cleanHandle,
      code,
    );
    _serverVerificationData = updated;
    await _refreshCreatorCompletion();
    await _markSynced('verification');
  }

  @override
  Future<void> submitBrandVerification({
    required String businessName,
    required String regNumber,
    required String person,
    required List<String> documents,
  }) async {
    final updated = _verificationData.copyWith(
      state: VerificationState.underReview,
      submittedAccount: businessName,
      brandDocumentNames: documents,
      submittedDate: _formatCurrentTimestamp(),
    );
    _verificationData = updated;
    await _scopedLocalDataSource.saveVerificationData(updated);
    await _markUnsynced('verification');

    await _remoteDataSource.submitBrandVerification(
      businessName: businessName,
      regNumber: regNumber,
      person: person,
      documents: documents,
    );
    _serverVerificationData = updated;
    await _markSynced('verification');
  }

  @override
  Future<void> addSecondaryRole(UserRole role) async {
    final syncPayload = await _remoteDataSource.syncSecondaryRole(
      role.apiValue,
    );
    await _localDataSource.saveSelectedRole(
      role.apiValue,
      userId: _activeBackendUserId,
    );
    final userObj = syncPayload?['user'] as Map<String, dynamic>?;
    final rolesList = userObj?['roles'] as List<dynamic>?;
    if (rolesList != null && rolesList.isNotEmpty) {
      _authoritativeRoles = rolesList
          .map((r) => UserRole.fromString(r.toString()))
          .toList();
      await _localDataSource.saveBackendRoles(
        rolesList.map((e) => e.toString()).toList(),
        userId: _activeBackendUserId,
      );
    }
    _notifyChanged();
  }
}

extension _StringFallbackExt on String {
  String ifEmpty(String fallback) => trim().isEmpty ? fallback : this;
}
