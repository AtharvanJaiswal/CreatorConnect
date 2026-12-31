import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../auth/data/datasources/auth_local_datasource.dart';
import '../../../auth/data/datasources/auth_remote_datasource.dart';
import '../../../auth/domain/entities/user_role.dart';
import '../../data/datasources/module_d_remote_datasource.dart';
import '../../../profile/data/repositories/profile_repository_impl.dart';
import '../../../profile/domain/entities/profile_entities.dart';
import '../../domain/entities/dashboard_category_config.dart';
import '../../domain/entities/discovery_entities.dart';

// -----------------------------------------------------------------------------
// Core Remote DataSource & Local Storage Providers
// -----------------------------------------------------------------------------
final moduleDDataSourceProvider = Provider<ModuleDRemoteDataSource>((ref) {
  return ModuleDRemoteDataSource();
});

final authLocalDataSourceProvider = Provider<AuthLocalDataSource>((ref) {
  return AuthLocalDataSource();
});

// -----------------------------------------------------------------------------
// 1. Home Dashboard Controller
// -----------------------------------------------------------------------------
@immutable
class HomeDashboardState {
  final String? userId;
  final String role; // 'CREATOR', 'PROFESSIONAL', 'PODCASTER', 'BRAND', 'EMPTY'
  final String greeting;
  final String displayName;
  final String handle;
  final String avatarUrl;
  final bool isVerified;
  final bool isAvailable;
  final bool canEditAvailabilityServerSide;
  final bool isSavingAvailability;
  final String city;
  final String roleSpecialty;
  final List<String> selectedCategories;
  final String? activeCategoryFilter;
  final bool isOfflineFallback;
  final bool hasRealDashboardCache;
  final DateTime? lastSyncedAt;
  final int completionPercentage;
  final bool isCompletionAvailable;
  final bool profileFetchFailed;
  final bool isProfileComplete;
  final bool hasCachedProfile;
  final bool hasServerProfile;
  final bool statusBannerDismissed;
  final String? nextActionKey;
  final List<ProfileSectionItem> completionSections;
  final List<String> availableRoles;
  final Map<String, dynamic> stats;
  final List<ProfileCardModel> recommendedProfiles;
  final List<OpportunityBrief> nearbyOpportunities;
  final List<BrandBriefProgress> activeCampaigns;
  final List<ProfileCardModel> featuredCreators;
  final List<Map<String, dynamic>> activeProjects;
  final bool isLoading;
  final String? errorMessage;

  const HomeDashboardState({
    this.userId,
    this.role = 'CREATOR',
    this.greeting = 'Welcome back',
    this.displayName = '',
    this.handle = '',
    this.avatarUrl = '',
    this.isVerified = false,
    this.isAvailable = false,
    this.canEditAvailabilityServerSide = false,
    this.isSavingAvailability = false,
    this.city = '',
    this.roleSpecialty = '',
    this.selectedCategories = const [],
    this.activeCategoryFilter,
    this.isOfflineFallback = false,
    this.hasRealDashboardCache = false,
    this.lastSyncedAt,
    this.completionPercentage = 0,
    this.isCompletionAvailable = false,
    this.profileFetchFailed = false,
    this.isProfileComplete = false,
    this.hasCachedProfile = false,
    this.hasServerProfile = false,
    this.statusBannerDismissed = false,
    this.nextActionKey,
    this.completionSections = const [],
    this.availableRoles = const [],
    this.stats = const {},
    this.recommendedProfiles = const [],
    this.nearbyOpportunities = const [],
    this.activeCampaigns = const [],
    this.featuredCreators = const [],
    this.activeProjects = const [],
    this.isLoading = false,
    this.errorMessage,
  });

  DashboardPersonaConfig get persona =>
      DashboardCategoryCatalog.personaForRole(role);

  List<ProfileCardModel> get filteredRecommendations {
    if (activeCategoryFilter == null || activeCategoryFilter!.isEmpty) {
      return recommendedProfiles;
    }
    return recommendedProfiles
        .where(
          (p) => DashboardCategoryCatalog.matchesCategory(
            activeCategory: activeCategoryFilter,
            primaryNiche: p.niche,
            extraTags: p.deliverableTags,
            titleOrBio: '${p.name} ${p.bio}',
          ),
        )
        .toList();
  }

  List<OpportunityBrief> get filteredOpportunities {
    if (activeCategoryFilter == null || activeCategoryFilter!.isEmpty) {
      return nearbyOpportunities;
    }
    return nearbyOpportunities
        .where(
          (o) => DashboardCategoryCatalog.matchesCategory(
            activeCategory: activeCategoryFilter,
            primaryNiche: o.category,
            extraTags: [o.deliverableType, o.brandName],
            titleOrBio: o.title,
          ),
        )
        .toList();
  }

  List<BrandBriefProgress> get filteredCampaigns {
    if (activeCategoryFilter == null || activeCategoryFilter!.isEmpty) {
      return activeCampaigns;
    }
    return activeCampaigns
        .where(
          (c) => DashboardCategoryCatalog.matchesCategory(
            activeCategory: activeCategoryFilter,
            primaryNiche: c.category,
            titleOrBio: c.title,
          ),
        )
        .toList();
  }

  List<ProfileCardModel> get filteredFeaturedCreators {
    if (activeCategoryFilter == null || activeCategoryFilter!.isEmpty) {
      return featuredCreators;
    }
    return featuredCreators
        .where(
          (p) => DashboardCategoryCatalog.matchesCategory(
            activeCategory: activeCategoryFilter,
            primaryNiche: p.niche,
            extraTags: p.deliverableTags,
            titleOrBio: '${p.name} ${p.bio}',
          ),
        )
        .toList();
  }

  HomeDashboardState copyWith({
    String? userId,
    bool clearUserId = false,
    String? role,
    String? greeting,
    String? displayName,
    String? handle,
    String? avatarUrl,
    bool? isVerified,
    bool? isAvailable,
    bool? canEditAvailabilityServerSide,
    bool? isSavingAvailability,
    String? city,
    String? roleSpecialty,
    List<String>? selectedCategories,
    String? activeCategoryFilter,
    bool clearActiveCategoryFilter = false,
    bool? isOfflineFallback,
    bool? hasRealDashboardCache,
    DateTime? lastSyncedAt,
    int? completionPercentage,
    bool? isCompletionAvailable,
    bool? profileFetchFailed,
    bool? isProfileComplete,
    bool? hasCachedProfile,
    bool? hasServerProfile,
    bool? statusBannerDismissed,
    String? nextActionKey,
    List<ProfileSectionItem>? completionSections,
    List<String>? availableRoles,
    Map<String, dynamic>? stats,
    List<ProfileCardModel>? recommendedProfiles,
    List<OpportunityBrief>? nearbyOpportunities,
    List<BrandBriefProgress>? activeCampaigns,
    List<ProfileCardModel>? featuredCreators,
    List<Map<String, dynamic>>? activeProjects,
    bool? isLoading,
    String? errorMessage,
    bool clearErrorMessage = false,
  }) {
    return HomeDashboardState(
      userId: clearUserId ? null : (userId ?? this.userId),
      role: role ?? this.role,
      greeting: greeting ?? this.greeting,
      displayName: displayName ?? this.displayName,
      handle: handle ?? this.handle,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      isVerified: isVerified ?? this.isVerified,
      isAvailable: isAvailable ?? this.isAvailable,
      canEditAvailabilityServerSide:
          canEditAvailabilityServerSide ?? this.canEditAvailabilityServerSide,
      isSavingAvailability: isSavingAvailability ?? this.isSavingAvailability,
      city: city ?? this.city,
      roleSpecialty: roleSpecialty ?? this.roleSpecialty,
      selectedCategories: selectedCategories ?? this.selectedCategories,
      activeCategoryFilter: clearActiveCategoryFilter
          ? null
          : (activeCategoryFilter ?? this.activeCategoryFilter),
      isOfflineFallback: isOfflineFallback ?? this.isOfflineFallback,
      hasRealDashboardCache:
          hasRealDashboardCache ?? this.hasRealDashboardCache,
      lastSyncedAt: lastSyncedAt ?? this.lastSyncedAt,
      completionPercentage: completionPercentage ?? this.completionPercentage,
      isCompletionAvailable:
          isCompletionAvailable ?? this.isCompletionAvailable,
      profileFetchFailed: profileFetchFailed ?? this.profileFetchFailed,
      isProfileComplete: isProfileComplete ?? this.isProfileComplete,
      hasCachedProfile: hasCachedProfile ?? this.hasCachedProfile,
      hasServerProfile: hasServerProfile ?? this.hasServerProfile,
      statusBannerDismissed:
          statusBannerDismissed ?? this.statusBannerDismissed,
      nextActionKey: nextActionKey ?? this.nextActionKey,
      completionSections: completionSections ?? this.completionSections,
      availableRoles: availableRoles ?? this.availableRoles,
      stats: stats ?? this.stats,
      recommendedProfiles: recommendedProfiles ?? this.recommendedProfiles,
      nearbyOpportunities: nearbyOpportunities ?? this.nearbyOpportunities,
      activeCampaigns: activeCampaigns ?? this.activeCampaigns,
      featuredCreators: featuredCreators ?? this.featuredCreators,
      activeProjects: activeProjects ?? this.activeProjects,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearErrorMessage ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class _UserDashboardProfileContext {
  final String? userId;
  final String displayName;
  final String handle;
  final String avatarUrl;
  final bool isVerified;
  final bool isAvailable;
  final bool canEditAvailabilityServerSide;
  final String city;
  final String roleSpecialty;
  final List<String> selectedCategories;
  final int completionPercentage;
  final bool isCompletionAvailable;
  final bool profileFetchFailed;
  final bool isLevel1;
  final bool hasCachedProfile;
  final bool hasServerProfile;
  final String? nextActionKey;
  final List<ProfileSectionItem> completionSections;
  final List<String> availableRoles;

  const _UserDashboardProfileContext({
    this.userId,
    required this.displayName,
    this.handle = '',
    this.avatarUrl = '',
    this.isVerified = false,
    this.isAvailable = false,
    this.canEditAvailabilityServerSide = false,
    required this.city,
    required this.roleSpecialty,
    required this.selectedCategories,
    required this.completionPercentage,
    this.isCompletionAvailable = false,
    this.profileFetchFailed = false,
    this.isLevel1 = false,
    this.hasCachedProfile = false,
    this.hasServerProfile = false,
    this.nextActionKey,
    this.completionSections = const [],
    this.availableRoles = const [],
  });
}

class HomeDashboardNotifier extends StateNotifier<HomeDashboardState> {
  final ModuleDRemoteDataSource _dataSource;
  final AuthLocalDataSource _localDataSource;
  final ProfileRepositoryImpl? _profileRepository;
  Future<void>? _inFlightInit;
  late final VoidCallback _profileRevisionListener;

  HomeDashboardNotifier(
    this._dataSource, [
    AuthLocalDataSource? localDataSource,
    ProfileRepositoryImpl? profileRepository,
  ]) : _localDataSource = localDataSource ?? AuthLocalDataSource(),
       _profileRepository = profileRepository ?? ProfileRepositoryImpl.instance,
       super(const HomeDashboardState()) {
    _profileRevisionListener = () {
      if (mounted && _profileRepository != null) {
        _syncOverviewOnly();
      }
    };
    ProfileRepositoryImpl.stateRevision.addListener(_profileRevisionListener);
    initDashboard();
  }

  @override
  void dispose() {
    ProfileRepositoryImpl.stateRevision.removeListener(
      _profileRevisionListener,
    );
    super.dispose();
  }

  Future<void> _syncOverviewOnly() async {
    if (!mounted) return;
    var effectiveRole = state.role;
    try {
      final repo = _profileRepository;
      if (repo != null && repo.authoritativeRoles.isNotEmpty) {
        final active = await repo.resolveActiveRole(
          fallback: UserRole.fromString(state.role),
        );
        effectiveRole = active.apiValue;
      }
    } catch (_) {}

    final ctx = await _loadProfileContext(effectiveRole);
    if (!mounted) return;

    final roleChanged = effectiveRole != state.role;
    final unlockedFullDashboard = !state.isProfileComplete && ctx.isLevel1;
    final persona = DashboardCategoryCatalog.personaForRole(effectiveRole);
    final updatedGreeting = ctx.displayName.isNotEmpty
        ? '${persona.defaultGreetingPrefix}, ${ctx.displayName} 👋'
        : state.greeting;
    state = state.copyWith(
      role: effectiveRole,
      displayName: ctx.displayName,
      handle: ctx.handle,
      avatarUrl: ctx.avatarUrl,
      isVerified: ctx.isVerified,
      isAvailable: ctx.isAvailable,
      canEditAvailabilityServerSide: ctx.canEditAvailabilityServerSide,
      greeting: updatedGreeting,
      city: ctx.city,
      roleSpecialty: ctx.roleSpecialty,
      selectedCategories: ctx.selectedCategories,
      completionPercentage: ctx.completionPercentage,
      isCompletionAvailable: ctx.isCompletionAvailable,
      profileFetchFailed: ctx.profileFetchFailed,
      isProfileComplete: ctx.isLevel1,
      hasCachedProfile: ctx.hasCachedProfile,
      hasServerProfile: ctx.hasServerProfile,
      statusBannerDismissed: ctx.profileFetchFailed
          ? state.statusBannerDismissed
          : false,
      nextActionKey: ctx.nextActionKey,
      completionSections: ctx.completionSections,
      availableRoles: ctx.availableRoles,
    );

    if ((roleChanged || unlockedFullDashboard) && !state.isLoading) {
      unawaited(loadDashboard(effectiveRole, ctx.userId));
    }
  }

  String? _currentAuthUserId() {
    try {
      return Supabase.instance.client.auth.currentUser?.id;
    } catch (_) {
      return null;
    }
  }

  Future<void> initDashboard() {
    if (_inFlightInit != null) return _inFlightInit!;
    final future = _runInitDashboard();
    _inFlightInit = future;
    return future.whenComplete(() => _inFlightInit = null);
  }

  Future<void> _runInitDashboard() async {
    state = state.copyWith(isLoading: true);
    String? resolvedRole;
    try {
      final repo = _profileRepository;
      if (repo != null) {
        if (!repo.hasFetchedFromBackend &&
            AuthRemoteDataSource().hasActiveSession) {
          await repo.getBasicInfo().catchError((_) => const BasicInfoData());
        }
        if (repo.authoritativeRoles.isNotEmpty) {
          final active = await repo.resolveActiveRole(
            fallback: repo.authoritativeRoles.first,
          );
          resolvedRole = active.apiValue;
        }
      }
    } catch (_) {}

    final uid = _currentAuthUserId() ?? _profileRepository?.activeBackendUserId;
    if (resolvedRole == null || resolvedRole.isEmpty) {
      try {
        resolvedRole = await _localDataSource.getSelectedRole(userId: uid);
      } catch (_) {}
    }

    if (resolvedRole == null || resolvedRole.isEmpty) {
      try {
        final meta = Supabase.instance.client.auth.currentUser?.userMetadata;
        resolvedRole = meta?['role'] as String?;
      } catch (_) {}
    }

    await loadDashboard(resolvedRole, uid);
  }

  Future<String> _resolveEffectiveRole(String? targetRole) async {
    final repo = _profileRepository;
    final allowedRoles = repo?.authoritativeRoles ?? const <UserRole>[];
    final uid = _currentAuthUserId() ?? repo?.activeBackendUserId;

    String? roleToUse = targetRole;
    if (roleToUse == null || roleToUse.isEmpty) {
      try {
        roleToUse = await _localDataSource.getSelectedRole(userId: uid);
      } catch (_) {}
    }
    if (roleToUse == null || roleToUse.isEmpty) {
      try {
        final meta = Supabase.instance.client.auth.currentUser?.userMetadata;
        roleToUse = meta?['role'] as String?;
      } catch (_) {}
    }

    final normalized = (roleToUse != null && roleToUse.trim().isNotEmpty)
        ? roleToUse.trim().toUpperCase()
        : null;

    if (allowedRoles.isNotEmpty) {
      if (normalized != null &&
          normalized != 'EMPTY' &&
          allowedRoles.any((r) => r.apiValue == normalized)) {
        return normalized;
      }
      return allowedRoles.first.apiValue;
    }

    return normalized ?? 'CREATOR';
  }

  Future<_UserDashboardProfileContext> _loadProfileContext(
    String roleKey,
  ) async {
    final currentUid = _currentAuthUserId();
    var displayName = '';
    var handle = '';
    var avatarUrl = '';
    var isVerified = false;
    var isAvailable = false;
    final canEditAvailabilityServerSide = roleKey.toUpperCase() == 'PROFESSIONAL';
    var city = '';
    var specialty = '';
    var completion = 0;
    var isCompletionAvailable = false;
    var profileFetchFailed = false;
    var isLevel1 = false;
    var hasCachedProfile = false;
    var hasServerProfile = false;
    String? nextActionKey;
    var sections = <ProfileSectionItem>[];
    var availableRoles = <String>[];
    CreatorDetailsData? creatorDetails;
    ProfessionalDetailsData? proDetails;
    PodcastDetailsData? podcastDetails;
    CompanyDetailsData? companyDetails;
    var selectedCatIds = <String>[];

    try {
      final repo = _profileRepository;
      if (repo != null) {
        final roleEnum = UserRole.fromString(roleKey);
        final overview = await repo.getProfileOverview(role: roleEnum);
        completion = overview.completionPercentage;
        isCompletionAvailable = overview.isScoreAvailable;
        profileFetchFailed = overview.fetchFailed;
        hasCachedProfile = overview.hasCachedData || repo.hasCachedProfileData;
        hasServerProfile = overview.hasServerProfile;
        isVerified = overview.isLevel2;
        final cachedComplete = repo.hasCachedCompleteProfileForRole(roleEnum);
        isLevel1 = overview.fetchFailed ? cachedComplete : overview.isLevel1;
        nextActionKey = overview.nextActionKey;
        sections = [
          ...overview.requiredSections,
          ...overview.verificationSections,
        ];
        availableRoles = repo.authoritativeRoles
            .map((r) => r.apiValue)
            .toList();
        final basic = await repo.getBasicInfo();
        displayName = basic.displayName.trim();
        avatarUrl = basic.photoUrl?.trim() ?? '';
        if (basic.city.trim().isNotEmpty) {
          city = basic.city.trim();
        }
        selectedCatIds = List<String>.from(repo.selectedCategoryIds);

        try {
          final socials = await repo.getSocialAccounts();
          for (final acc in socials) {
            final h = (acc.handle ?? '').trim();
            if (h.isNotEmpty) {
              handle = h.startsWith('@') ? h : '@$h';
              break;
            }
          }
        } catch (_) {}

        switch (roleKey) {
          case 'PROFESSIONAL':
            proDetails = await repo.getProfessionalDetails();
            specialty = proDetails.professionalType.trim();
            isAvailable = true;
            break;
          case 'PODCASTER':
            podcastDetails = await repo.getPodcastDetails();
            specialty = podcastDetails.showName.trim().isNotEmpty
                ? podcastDetails.showName.trim()
                : podcastDetails.category.trim();
            break;
          case 'BRAND':
            companyDetails = await repo.getCompanyDetails();
            if (companyDetails.companyName.trim().isNotEmpty) {
              displayName = companyDetails.companyName.trim();
            }
            if (companyDetails.city.trim().isNotEmpty) {
              city = companyDetails.city.trim();
            }
            specialty = companyDetails.businessCategory.trim();
            break;
          default:
            creatorDetails = await repo.getCreatorDetails();
            if (creatorDetails.contentTypes.isNotEmpty) {
              specialty = creatorDetails.contentTypes.take(2).join(' · ');
            }
            break;
        }
      }
    } catch (_) {
      // Safe fallback in isolated unit/widget tests without shared preferences.
    }

    if (displayName.isEmpty || handle.isEmpty) {
      try {
        final user = Supabase.instance.client.auth.currentUser;
        final meta = user?.userMetadata;
        final metaName =
            (meta?['full_name'] as String?) ?? (meta?['name'] as String?);
        if (displayName.isEmpty) {
          if (metaName != null && metaName.trim().isNotEmpty) {
            displayName = metaName.trim();
          } else if (user?.email != null && user!.email!.contains('@')) {
            displayName = user.email!.split('@').first;
          }
        }
        if (handle.isEmpty && user?.email != null && user!.email!.contains('@')) {
          handle = '@${user.email!.split('@').first}';
        }
      } catch (_) {}
    }

    final resolvedCats = DashboardCategoryCatalog.resolveUserCategories(
      roleKey: roleKey,
      selectedCategoryIds: selectedCatIds,
      creatorDetails: creatorDetails,
      professionalDetails: proDetails,
      podcastDetails: podcastDetails,
      companyDetails: companyDetails,
    );

    if (specialty.isEmpty && resolvedCats.isNotEmpty) {
      specialty = resolvedCats.first;
    }

    return _UserDashboardProfileContext(
      userId: currentUid,
      displayName: displayName,
      handle: handle,
      avatarUrl: avatarUrl,
      isVerified: isVerified,
      isAvailable: isAvailable,
      canEditAvailabilityServerSide: canEditAvailabilityServerSide,
      city: city,
      roleSpecialty: specialty,
      selectedCategories: resolvedCats,
      completionPercentage: completion,
      isCompletionAvailable: isCompletionAvailable,
      profileFetchFailed: profileFetchFailed,
      isLevel1: isLevel1,
      hasCachedProfile: hasCachedProfile,
      hasServerProfile: hasServerProfile,
      nextActionKey: nextActionKey,
      completionSections: sections,
      availableRoles: availableRoles,
    );
  }

  Future<void> loadDashboard([String? targetRole, String? userId]) async {
    var requestedRole = await _resolveEffectiveRole(targetRole);
    if (!mounted) return;
    final currentUid = userId ?? _currentAuthUserId();
    final accountChanged =
        state.userId != null && currentUid != null && state.userId != currentUid;

    state = state.copyWith(
      userId: currentUid ?? state.userId,
      role: requestedRole,
      isLoading: true,
      clearErrorMessage: true,
      recommendedProfiles: accountChanged ? const [] : null,
      nearbyOpportunities: accountChanged ? const [] : null,
      activeCampaigns: accountChanged ? const [] : null,
      featuredCreators: accountChanged ? const [] : null,
      activeProjects: accountChanged ? const [] : null,
      stats: accountChanged ? const {} : null,
      hasRealDashboardCache: accountChanged ? false : null,
    );

    var profileCtx = await _loadProfileContext(requestedRole);
    if (!mounted) return;

    // Clamp requestedRole to authoritative backend roles once profile sync completes
    // so a Creator can never receive a Brand setup/dashboard or vice versa.
    if (profileCtx.availableRoles.isNotEmpty &&
        requestedRole != 'EMPTY' &&
        !profileCtx.availableRoles.contains(requestedRole)) {
      String clampedRole = profileCtx.availableRoles.first;
      try {
        if (_profileRepository != null) {
          clampedRole = (await _profileRepository.resolveActiveRole()).apiValue;
        }
      } catch (_) {}
      requestedRole = clampedRole;
      state = state.copyWith(role: requestedRole);
      profileCtx = await _loadProfileContext(requestedRole);
    }

    try {
      final results = await Future.wait<dynamic>([
        _dataSource.getHomeDashboard(
          role: requestedRole,
          userId: currentUid,
        ),
        _dataSource.getMyProjects(),
      ]);
      final data = results[0] as Map<String, dynamic>;
      final projects = results[1] as List<Map<String, dynamic>>;

      final rawRecs =
          (data['recommendedProfiles'] ?? data['recommendations'])
              as List<dynamic>? ??
          const [];
      final rawOpps =
          (data['nearbyOpportunities'] ?? data['opportunities'])
              as List<dynamic>? ??
          const [];
      final rawCampaigns =
          (data['activeCampaigns'] ?? data['campaignPipeline'])
              as List<dynamic>? ??
          const [];
      final rawFeatured = data['featuredCreators'] as List<dynamic>? ?? const [];

      final apiRole = (data['role'] as String?)?.toUpperCase();
      // Preserve PROFESSIONAL / PODCASTER / EMPTY persona even when backend falls back to 'CREATOR',
      // and never allow API echo to switch to a role the user does not hold.
      var resolvedRole =
          (requestedRole == 'PROFESSIONAL' ||
              requestedRole == 'PODCASTER' ||
              requestedRole == 'EMPTY')
          ? requestedRole
          : (apiRole ?? requestedRole);
      if (profileCtx.availableRoles.isNotEmpty &&
          resolvedRole != 'EMPTY' &&
          !profileCtx.availableRoles.contains(resolvedRole)) {
        resolvedRole = requestedRole;
      }

      if (resolvedRole != 'EMPTY') {
        try {
          await _localDataSource.saveSelectedRole(resolvedRole);
        } catch (_) {}
      }

      final persona = DashboardCategoryCatalog.personaForRole(resolvedRole);
      final fallbackGreeting = profileCtx.displayName.isNotEmpty
          ? '${persona.defaultGreetingPrefix}, ${profileCtx.displayName}'
          : persona.defaultGreetingPrefix;

      final parsedRecs = rawRecs.map((e) {
        if (e is ProfileCardModel) return e;
        return ProfileCardModel.fromJson(Map<String, dynamic>.from(e as Map));
      }).toList();

      final parsedOpps = rawOpps
          .map(
            (e) => OpportunityBrief.fromJson(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList();

      final parsedCampaigns = rawCampaigns
          .map(
            (e) => BrandBriefProgress.fromJson(
              Map<String, dynamic>.from(e as Map),
            ),
          )
          .toList();

      final parsedFeatured = rawFeatured.map((e) {
        if (e is ProfileCardModel) return e;
        return ProfileCardModel.fromJson(Map<String, dynamic>.from(e as Map));
      }).toList();

      final apiGreeting = data['greeting'] as String?;
      final effectiveGreeting =
          (resolvedRole == 'CREATOR' || resolvedRole == 'BRAND') &&
              apiGreeting != null &&
              apiGreeting.trim().isNotEmpty
          ? apiGreeting
          : (apiGreeting != null && profileCtx.displayName.isEmpty
                ? apiGreeting
                : fallbackGreeting);

      state = state.copyWith(
        userId: profileCtx.userId ?? currentUid,
        role: resolvedRole,
        greeting: effectiveGreeting,
        displayName: profileCtx.displayName,
        handle: profileCtx.handle,
        avatarUrl: profileCtx.avatarUrl,
        isVerified: profileCtx.isVerified,
        isAvailable: profileCtx.isAvailable,
        canEditAvailabilityServerSide: profileCtx.canEditAvailabilityServerSide,
        city: profileCtx.city,
        roleSpecialty: profileCtx.roleSpecialty,
        selectedCategories: profileCtx.selectedCategories,
        isOfflineFallback: false,
        hasRealDashboardCache: true,
        lastSyncedAt: DateTime.now(),
        completionPercentage: profileCtx.completionPercentage,
        isCompletionAvailable: profileCtx.isCompletionAvailable,
        profileFetchFailed: profileCtx.profileFetchFailed,
        isProfileComplete: profileCtx.isLevel1,
        hasCachedProfile: profileCtx.hasCachedProfile,
        hasServerProfile: profileCtx.hasServerProfile,
        nextActionKey: profileCtx.nextActionKey,
        completionSections: profileCtx.completionSections,
        availableRoles: profileCtx.availableRoles,
        stats:
            (data['stats'] as Map<String, dynamic>?) ??
            (data['metrics'] as Map<String, dynamic>?) ??
            const {},
        recommendedProfiles: parsedRecs,
        nearbyOpportunities: parsedOpps,
        activeCampaigns: parsedCampaigns,
        featuredCreators: parsedFeatured,
        activeProjects: projects,
        isLoading: false,
        clearErrorMessage: true,
      );
    } catch (e, st) {
      debugPrint('ModuleD Dashboard Error: $e\n$st');
      final persona = DashboardCategoryCatalog.personaForRole(requestedRole);
      final greeting = profileCtx.displayName.isNotEmpty
          ? '${persona.defaultGreetingPrefix}, ${profileCtx.displayName}'
          : persona.defaultGreetingPrefix;

      final canReuseSameAccountRealCache =
          state.hasRealDashboardCache &&
          (currentUid == null || state.userId == currentUid);

      state = state.copyWith(
        userId: profileCtx.userId ?? currentUid,
        role: requestedRole,
        greeting: greeting,
        displayName: profileCtx.displayName,
        handle: profileCtx.handle,
        avatarUrl: profileCtx.avatarUrl,
        isVerified: profileCtx.isVerified,
        isAvailable: profileCtx.isAvailable,
        canEditAvailabilityServerSide: profileCtx.canEditAvailabilityServerSide,
        city: profileCtx.city,
        roleSpecialty: profileCtx.roleSpecialty,
        selectedCategories: profileCtx.selectedCategories,
        isOfflineFallback: true,
        hasRealDashboardCache: canReuseSameAccountRealCache,
        completionPercentage: profileCtx.completionPercentage,
        isCompletionAvailable: profileCtx.isCompletionAvailable,
        profileFetchFailed: profileCtx.profileFetchFailed,
        isProfileComplete: profileCtx.isLevel1,
        hasCachedProfile: profileCtx.hasCachedProfile,
        hasServerProfile: profileCtx.hasServerProfile,
        nextActionKey: profileCtx.nextActionKey,
        completionSections: profileCtx.completionSections,
        availableRoles: profileCtx.availableRoles,
        stats: canReuseSameAccountRealCache ? state.stats : const {},
        recommendedProfiles:
            canReuseSameAccountRealCache ? state.recommendedProfiles : const [],
        nearbyOpportunities:
            canReuseSameAccountRealCache ? state.nearbyOpportunities : const [],
        activeCampaigns:
            canReuseSameAccountRealCache ? state.activeCampaigns : const [],
        featuredCreators:
            canReuseSameAccountRealCache ? state.featuredCreators : const [],
        activeProjects:
            canReuseSameAccountRealCache ? state.activeProjects : const [],
        isLoading: false,
        errorMessage: canReuseSameAccountRealCache
            ? 'Offline — showing your last synced dashboard.'
            : 'We could not load your dashboard right now. Please try again.',
      );
    }
  }

  Future<({bool ok, String? message})> toggleAvailability(bool nextValue) async {
    if (!state.canEditAvailabilityServerSide) {
      return (
        ok: false,
        message:
            'Availability toggle is currently supported by the backend for Production Pro accounts only.',
      );
    }
    if (state.isSavingAvailability) {
      return (ok: false, message: null);
    }
    final previous = state.isAvailable;
    state = state.copyWith(isSavingAvailability: true, isAvailable: nextValue);
    try {
      final saved = await _dataSource.updateProfessionalAvailability(nextValue);
      if (!mounted) return (ok: saved, message: null);
      if (saved) {
        state = state.copyWith(
          isSavingAvailability: false,
          isAvailable: nextValue,
        );
        return (
          ok: true,
          message: nextValue
              ? 'Availability set to Open for Collaborations.'
              : 'Availability paused.',
        );
      }
      state = state.copyWith(
        isSavingAvailability: false,
        isAvailable: previous,
      );
      return (
        ok: false,
        message: 'Could not update availability. Restored previous state.',
      );
    } catch (_) {
      if (!mounted) return (ok: false, message: null);
      state = state.copyWith(
        isSavingAvailability: false,
        isAvailable: previous,
      );
      return (
        ok: false,
        message: 'Network error updating availability. Previous state restored.',
      );
    }
  }

  void selectCategoryFilter(String? category) {
    if (category == null ||
        category.trim().isEmpty ||
        category.trim().toLowerCase() == 'all') {
      state = state.copyWith(clearActiveCategoryFilter: true);
    } else {
      state = state.copyWith(activeCategoryFilter: category.trim());
    }
  }

  void dismissStatusBanner() {
    state = state.copyWith(statusBannerDismissed: true);
  }

  Future<void> retryProfileAndDashboard() async {
    state = state.copyWith(statusBannerDismissed: false, isLoading: true);
    await _profileRepository?.reloadFromBackend();
    await loadDashboard(state.role);
  }

  void switchRole(String newRole) {
    state = state.copyWith(clearActiveCategoryFilter: true);
    loadDashboard(newRole);
  }
}

final homeDashboardProvider =
    StateNotifierProvider<HomeDashboardNotifier, HomeDashboardState>((ref) {
      final ds = ref.watch(moduleDDataSourceProvider);
      final localDs = ref.watch(authLocalDataSourceProvider);
      return HomeDashboardNotifier(ds, localDs);
    });

// -----------------------------------------------------------------------------
// 2. Filter State Controller (D07)
// -----------------------------------------------------------------------------
class FilterStateNotifier extends StateNotifier<FilterState> {
  FilterStateNotifier() : super(const FilterState());

  void setFilter(FilterState filter) {
    state = filter;
  }

  void setRole(DiscoveryRole role) {
    state = state.copyWith(role: role);
  }

  void setRoleAndSingleCategory(DiscoveryRole role, String? categoryKeyword) {
    state = state.copyWith(
      role: role,
      categories: categoryKeyword == null ? const [] : <String>[categoryKeyword],
    );
  }

  void clearAllFilters() {
    state = const FilterState();
  }

  void toggleCategory(String category) {
    final list = List<String>.from(state.categories);
    if (list.contains(category)) {
      list.remove(category);
    } else {
      list.add(category);
    }
    state = state.copyWith(categories: list);
  }

  void setCity(String? city) {
    final trimmed = city?.trim();
    if (trimmed == null || trimmed.isEmpty) {
      state = state.copyWith(clearCity: true);
    } else {
      state = state.copyWith(city: trimmed);
    }
  }

  void setIncludeNearby(bool value) {
    state = state.copyWith(includeNearby: value);
  }

  void setBudgetRange(double min, double max) {
    state = state.copyWith(minBudget: min, maxBudget: max);
  }

  void setFollowerRange(double min, double max) {
    state = state.copyWith(minFollowers: min, maxFollowers: max);
  }

  void toggleVerifiedOnly() {
    state = state.copyWith(verifiedOnly: !state.verifiedOnly);
  }

  void toggleAvailableImmediately() {
    state = state.copyWith(availableImmediately: !state.availableImmediately);
  }

  void toggleHasPortfolio() {
    state = state.copyWith(hasPortfolio: !state.hasPortfolio);
  }

  void setMinRating(double rating) {
    state = state.copyWith(minRating: rating);
  }

  void setSortOption(String sort) {
    state = state.copyWith(sortOption: sort);
  }

  void reset() {
    state = FilterState(role: state.role);
  }
}

final filterStateProvider =
    StateNotifierProvider<FilterStateNotifier, FilterState>((ref) {
      return FilterStateNotifier();
    });

final discoverSearchQueryProvider = StateProvider<String>((ref) => '');

// -----------------------------------------------------------------------------
// 3. Discovery Feed Controller with 350ms Debounce & CancelToken (D05, D06)
// -----------------------------------------------------------------------------
final discoveryTotalCountProvider = StateProvider<int>((ref) => 0);

class DiscoveryFeedNotifier
    extends StateNotifier<AsyncValue<List<ProfileCardModel>>> {
  final ModuleDRemoteDataSource _dataSource;
  final FilterState _filterState;
  final void Function(int total)? _onTotalCountUpdated;
  Timer? _debounceTimer;
  CancelToken? _cancelToken;
  String _currentQuery;

  DiscoveryFeedNotifier(
    this._dataSource,
    this._filterState, {
    String initialQuery = '',
    void Function(int total)? onTotalCountUpdated,
  }) : _currentQuery = initialQuery,
       _onTotalCountUpdated = onTotalCountUpdated,
       super(const AsyncValue.loading()) {
    fetchFeed();
  }

  void searchWithDebounce(String query) {
    _currentQuery = query;
    _debounceTimer?.cancel();
    _debounceTimer = Timer(const Duration(milliseconds: 350), () {
      fetchFeed();
    });
  }

  Future<void> fetchFeed() async {
    _cancelToken?.cancel('Cancelled by new request');
    _cancelToken = CancelToken();

    state = const AsyncValue.loading();
    try {
      final result = await _dataSource.getDiscoverPaged(
        filter: _filterState,
        query: _currentQuery.isEmpty ? null : _currentQuery,
        cancelToken: _cancelToken,
      );
      if (!mounted) return;
      _onTotalCountUpdated?.call(result.totalCount);
      state = AsyncValue.data(result.items);
    } catch (e, st) {
      if (e is DioException && CancelToken.isCancel(e)) return;
      if (!mounted) return;
      state = AsyncValue.error(e, st);
    }
  }

  void removeProfile(String targetId) {
    final current = state.valueOrNull;
    if (current == null) return;
    final updated = current
        .where((p) => p.id != targetId && p.userId != targetId)
        .toList();
    state = AsyncValue.data(updated);
    _onTotalCountUpdated?.call(updated.length);
  }

  @override
  void dispose() {
    _debounceTimer?.cancel();
    _cancelToken?.cancel();
    super.dispose();
  }
}

final discoveryFeedProvider =
    StateNotifierProvider<
      DiscoveryFeedNotifier,
      AsyncValue<List<ProfileCardModel>>
    >((ref) {
      final ds = ref.watch(moduleDDataSourceProvider);
      final filter = ref.watch(filterStateProvider);
      final initialQuery = ref.read(discoverSearchQueryProvider);
      return DiscoveryFeedNotifier(
        ds,
        filter,
        initialQuery: initialQuery,
        onTotalCountUpdated: (count) {
          Future.microtask(() {
            ref.read(discoveryTotalCountProvider.notifier).state = count;
          });
        },
      );
    });

// -----------------------------------------------------------------------------
// 4. Autocomplete Suggestions Controller (D06, D14)
// -----------------------------------------------------------------------------
class AutocompleteNotifier extends StateNotifier<List<AutocompleteSuggestion>> {
  final ModuleDRemoteDataSource _dataSource;
  Timer? _timer;
  CancelToken? _cancelToken;

  AutocompleteNotifier(this._dataSource) : super([]);

  void onQueryChanged(String query) {
    _timer?.cancel();
    if (query.trim().isEmpty) {
      state = [];
      return;
    }
    _timer = Timer(const Duration(milliseconds: 200), () async {
      _cancelToken?.cancel();
      _cancelToken = CancelToken();
      try {
        final res = await _dataSource.getAutocomplete(
          query,
          cancelToken: _cancelToken,
        );
        state = res;
      } catch (_) {}
    });
  }

  void clear() {
    state = [];
  }

  @override
  void dispose() {
    _timer?.cancel();
    _cancelToken?.cancel();
    super.dispose();
  }
}

final autocompleteProvider =
    StateNotifierProvider<AutocompleteNotifier, List<AutocompleteSuggestion>>((
      ref,
    ) {
      final ds = ref.watch(moduleDDataSourceProvider);
      return AutocompleteNotifier(ds);
    });

// -----------------------------------------------------------------------------
// 5. Notification Center Controller (D04)
// -----------------------------------------------------------------------------
enum NotificationTab { all, applications, system }

@immutable
class NotificationCenterState {
  final NotificationTab selectedTab;
  final List<NotificationItemModel> items;
  final bool isLoading;
  final bool isLoadingMore;
  final bool hasMore;
  final String? nextCursor;
  final int? serverUnreadCount;
  final String? errorMessage;

  const NotificationCenterState({
    this.selectedTab = NotificationTab.all,
    this.items = const [],
    this.isLoading = false,
    this.isLoadingMore = false,
    this.hasMore = false,
    this.nextCursor,
    this.serverUnreadCount,
    this.errorMessage,
  });

  int get unreadCount {
    final localUnread = items.where((it) => it.isUnread).length;
    if (serverUnreadCount != null && items.isEmpty) {
      return serverUnreadCount!;
    }
    if (serverUnreadCount != null && hasMore) {
      return serverUnreadCount!;
    }
    return localUnread;
  }

  List<NotificationItemModel> get filteredItems {
    final visible = items
        .where((it) => it.rawType.toUpperCase() != 'CHAT_MESSAGE')
        .toList();
    switch (selectedTab) {
      case NotificationTab.all:
        return visible;
      case NotificationTab.applications:
        return visible
            .where((it) => it.type == 'APPLICATION' || it.type == 'CONNECTION')
            .toList();
      case NotificationTab.system:
        return visible
            .where((it) => it.type == 'SYSTEM' || it.type == 'REVIEW')
            .toList();
    }
  }

  NotificationCenterState copyWith({
    NotificationTab? selectedTab,
    List<NotificationItemModel>? items,
    bool? isLoading,
    bool? isLoadingMore,
    bool? hasMore,
    String? nextCursor,
    bool clearNextCursor = false,
    int? serverUnreadCount,
    String? errorMessage,
    bool clearErrorMessage = false,
  }) {
    return NotificationCenterState(
      selectedTab: selectedTab ?? this.selectedTab,
      items: items ?? this.items,
      isLoading: isLoading ?? this.isLoading,
      isLoadingMore: isLoadingMore ?? this.isLoadingMore,
      hasMore: hasMore ?? this.hasMore,
      nextCursor: clearNextCursor ? null : (nextCursor ?? this.nextCursor),
      serverUnreadCount: serverUnreadCount ?? this.serverUnreadCount,
      errorMessage: clearErrorMessage ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

class NotificationCenterNotifier
    extends StateNotifier<NotificationCenterState> {
  final ModuleDRemoteDataSource _dataSource;
  final Set<String> _markingIds = <String>{};
  bool _markingAll = false;

  NotificationCenterNotifier(this._dataSource)
    : super(const NotificationCenterState()) {
    loadNotifications();
  }

  Future<void> loadNotifications() async {
    state = state.copyWith(isLoading: true, clearErrorMessage: true);
    try {
      final page = await _dataSource.getNotificationsPage();
      if (!mounted) return;
      final visibleItems = page.items
          .where((it) => it.rawType.toUpperCase() != 'CHAT_MESSAGE')
          .toList();
      state = state.copyWith(
        items: visibleItems,
        serverUnreadCount: page.unreadCount,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoading: false,
        clearErrorMessage: true,
      );
    } catch (e) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Could not load notifications right now.',
      );
    }
  }

  Future<void> loadMoreNotifications() async {
    if (state.isLoadingMore || !state.hasMore || state.nextCursor == null) {
      return;
    }
    state = state.copyWith(isLoadingMore: true);
    try {
      final page = await _dataSource.getNotificationsPage(
        cursor: state.nextCursor,
      );
      if (!mounted) return;
      final existingIds = state.items.map((e) => e.id).toSet();
      final merged = [
        ...state.items,
        ...page.items.where(
          (e) =>
              e.rawType.toUpperCase() != 'CHAT_MESSAGE' &&
              !existingIds.contains(e.id),
        ),
      ];
      state = state.copyWith(
        items: merged,
        serverUnreadCount: page.unreadCount,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        isLoadingMore: false,
      );
    } catch (_) {
      if (!mounted) return;
      state = state.copyWith(isLoadingMore: false);
    }
  }

  void setTab(NotificationTab tab) {
    state = state.copyWith(selectedTab: tab);
  }

  Future<bool> markAllAsRead() async {
    if (_markingAll) return false;
    final previous = state;
    final hasAnyUnread = state.items.any((it) => it.isUnread) || state.unreadCount > 0;
    if (!hasAnyUnread) return true;

    _markingAll = true;
    final updated = state.items
        .map((it) => it.copyWith(isUnread: false))
        .toList();
    state = state.copyWith(items: updated, serverUnreadCount: 0);

    final ok = await _dataSource.markAllNotificationsRead();
    _markingAll = false;
    if (!ok && mounted) {
      state = previous;
    }
    return ok;
  }

  Future<bool> markSingleAsRead(String id) async {
    if (id.isEmpty || _markingIds.contains(id)) return false;
    final targetIndex = state.items.indexWhere((it) => it.id == id);
    if (targetIndex == -1 || !state.items[targetIndex].isUnread) return true;

    _markingIds.add(id);
    final previous = state;
    final prevUnread = state.unreadCount;
    final updated = state.items
        .map((it) => it.id == id ? it.copyWith(isUnread: false) : it)
        .toList();
    state = state.copyWith(
      items: updated,
      serverUnreadCount: (prevUnread - 1).clamp(0, 9999),
    );

    final ok = await _dataSource.markNotificationRead(id);
    _markingIds.remove(id);
    if (!ok && mounted) {
      state = previous;
    }
    return ok;
  }

  /// Inserts or updates a notification received over Socket.IO (`notification:new`
  /// / `notification:updated`) or foreground FCM arrival and increments badge cleanly.
  /// Chat message push events (`CHAT_MESSAGE`) stay out of the In-App Bell & list.
  void ingestRealtimeNotification(
    Map<String, dynamic> raw, {
    bool isUpdateOnly = false,
  }) {
    final incoming = NotificationItemModel.fromJson(raw);
    if (incoming.id.isEmpty) return;
    if (incoming.rawType.toUpperCase() == 'CHAT_MESSAGE') return;

    final existingIdx = state.items.indexWhere(
      (it) =>
          it.id == incoming.id ||
          (incoming.groupKey != null &&
              incoming.groupKey!.isNotEmpty &&
              it.groupKey == incoming.groupKey),
    );

    final nextItems = List<NotificationItemModel>.from(state.items);
    final rawUnread = raw['unreadCount'];
    int nextUnread = rawUnread is num
        ? rawUnread.toInt().clamp(0, 9999)
        : state.unreadCount;

    if (existingIdx >= 0) {
      final prevWasUnread = nextItems[existingIdx].isUnread;
      nextItems.removeAt(existingIdx);
      nextItems.insert(0, incoming);
      if (rawUnread is! num && !prevWasUnread && incoming.isUnread) {
        nextUnread = (nextUnread + 1).clamp(0, 9999);
      } else if (rawUnread is! num && prevWasUnread && !incoming.isUnread) {
        nextUnread = (nextUnread - 1).clamp(0, 9999);
      }
    } else if (!isUpdateOnly) {
      nextItems.insert(0, incoming);
      if (rawUnread is! num && incoming.isUnread) {
        nextUnread = (nextUnread + 1).clamp(0, 9999);
      }
    }

    state = state.copyWith(
      items: nextItems,
      serverUnreadCount: nextUnread,
    );
  }
}

final notificationCenterProvider =
    StateNotifierProvider<NotificationCenterNotifier, NotificationCenterState>((
      ref,
    ) {
      final ds = ref.watch(moduleDDataSourceProvider);
      return NotificationCenterNotifier(ds);
    });

// -----------------------------------------------------------------------------
// 6. Quota & Relationship Tracker Controllers
// -----------------------------------------------------------------------------
final requestedConnectionIdsProvider = StateProvider<Set<String>>(
  (ref) => <String>{},
);

@immutable
class FollowOverrideEntry {
  final bool isFollowing;
  final int? followersCount;
  final int? followingCount;

  const FollowOverrideEntry({
    required this.isFollowing,
    this.followersCount,
    this.followingCount,
  });
}

@immutable
class FollowToggleResult {
  final bool ok;
  final bool isFollowing;
  final int? followersCount;
  final int? followingCount;
  final String? errorMessage;

  const FollowToggleResult({
    required this.ok,
    required this.isFollowing,
    this.followersCount,
    this.followingCount,
    this.errorMessage,
  });
}

class FollowStateNotifier
    extends StateNotifier<Map<String, FollowOverrideEntry>> {
  final ModuleDRemoteDataSource _dataSource;
  final Ref _ref;
  final Set<String> _inFlightUserIds = <String>{};

  FollowStateNotifier(this._dataSource, this._ref) : super(const {});

  bool isUpdating(String userId) => _inFlightUserIds.contains(userId.trim());

  Future<FollowToggleResult> toggleFollow({
    required String targetUserId,
    required bool currentFollowing,
    int? currentFollowersCount,
    int? currentFollowingCount,
  }) async {
    final cleanId = targetUserId.trim();
    if (cleanId.isEmpty) {
      return FollowToggleResult(
        ok: false,
        isFollowing: currentFollowing,
        followersCount: currentFollowersCount,
        followingCount: currentFollowingCount,
        errorMessage: 'Invalid user identifier.',
      );
    }
    if (isCurrentUserId(cleanId)) {
      return FollowToggleResult(
        ok: false,
        isFollowing: currentFollowing,
        followersCount: currentFollowersCount,
        followingCount: currentFollowingCount,
        errorMessage: 'You cannot follow yourself.',
      );
    }
    if (_inFlightUserIds.contains(cleanId)) {
      return FollowToggleResult(
        ok: false,
        isFollowing: currentFollowing,
        followersCount: currentFollowersCount,
        followingCount: currentFollowingCount,
      );
    }

    _inFlightUserIds.add(cleanId);
    final previousMap = Map<String, FollowOverrideEntry>.from(state);
    final prevEntry = previousMap[cleanId];
    final nextFollowing = !currentFollowing;
    final optimisticFollowers = currentFollowersCount != null
        ? (currentFollowersCount + (nextFollowing ? 1 : -1)).clamp(0, 1 << 30)
        : null;

    state = {
      ...state,
      cleanId: FollowOverrideEntry(
        isFollowing: nextFollowing,
        followersCount: optimisticFollowers,
        followingCount: currentFollowingCount,
      ),
    };

    try {
      final result = nextFollowing
          ? await _dataSource.followUser(cleanId)
          : await _dataSource.unfollowUser(cleanId);
      if (!mounted) {
        return FollowToggleResult(
          ok: true,
          isFollowing: result.following,
          followersCount: result.followersCount ?? optimisticFollowers,
          followingCount: result.followingCount ?? currentFollowingCount,
        );
      }

      final settledFollowers = result.followersCount ?? optimisticFollowers;
      final settledFollowing = result.followingCount ?? currentFollowingCount;
      state = {
        ...state,
        cleanId: FollowOverrideEntry(
          isFollowing: result.following,
          followersCount: settledFollowers,
          followingCount: settledFollowing,
        ),
      };
      if (_ref.exists(recommendationsProvider)) {
        _ref.invalidate(recommendationsProvider);
      }
      if (_ref.exists(homeDashboardProvider)) {
        _ref.invalidate(homeDashboardProvider);
      }

      return FollowToggleResult(
        ok: true,
        isFollowing: result.following,
        followersCount: settledFollowers,
        followingCount: settledFollowing,
      );
    } catch (e) {
      if (mounted) {
        final rolledBack = Map<String, FollowOverrideEntry>.from(state);
        if (prevEntry != null) {
          rolledBack[cleanId] = prevEntry;
        } else {
          rolledBack.remove(cleanId);
        }
        state = rolledBack;
      }
      final msg = e.toString().trim();
      return FollowToggleResult(
        ok: false,
        isFollowing: currentFollowing,
        followersCount: currentFollowersCount,
        followingCount: currentFollowingCount,
        errorMessage: msg.isNotEmpty
            ? msg
            : 'Could not update follow status. Please try again.',
      );
    } finally {
      _inFlightUserIds.remove(cleanId);
    }
  }
}

final followStateProvider = StateNotifierProvider<
  FollowStateNotifier,
  Map<String, FollowOverrideEntry>
>((ref) {
  final ds = ref.watch(moduleDDataSourceProvider);
  return FollowStateNotifier(ds, ref);
});

final savedCreatorIdsProvider = StateProvider<Set<String>>(
  (ref) => <String>{},
);

final blockedUserIdsProvider = StateProvider<Set<String>>(
  (ref) => <String>{},
);

/// Incremented whenever any account block or unblock mutation completes across
/// Chat, Settings, or Public Profiles so open threads revalidate promptly.
final blockSyncRevisionProvider = StateProvider<int>((ref) => 0);

bool isCurrentUserId(String? targetId) {
  if (targetId == null || targetId.trim().isEmpty) return false;
  final trimmed = targetId.trim();
  if (trimmed == 'self' || trimmed == 'me') return true;
  final cachedBackendId =
      ProfileRepositoryImpl.instance.activeBackendUserId ??
      AuthLocalDataSource.cachedBackendUserId;
  if (cachedBackendId != null &&
      cachedBackendId.isNotEmpty &&
      cachedBackendId == trimmed) {
    return true;
  }
  try {
    final current = Supabase.instance.client.auth.currentUser?.id;
    return current != null && current.isNotEmpty && current == trimmed;
  } catch (_) {
    return false;
  }
}

class ConnectionQuotaNotifier extends StateNotifier<int> {
  final ModuleDRemoteDataSource _dataSource;
  final Ref _ref;

  ConnectionQuotaNotifier(this._dataSource, this._ref)
    : super(ModuleDRemoteDataSource.dailyConnectionsRemaining) {
    _init();
  }

  Future<void> _init() async {
    await ModuleDRemoteDataSource.initQuota();
    if (mounted) {
      state = ModuleDRemoteDataSource.dailyConnectionsRemaining;
    }
  }

  Future<ConnectionRequestResult> requestConnectionWithResult(
    String targetUserId, {
    String? note,
  }) async {
    final cleanTargetId = targetUserId.trim();
    if (cleanTargetId.isEmpty) {
      return const ConnectionRequestResult(
        success: false,
        errorMessage: 'Invalid user identifier.',
      );
    }
    if (isCurrentUserId(cleanTargetId)) {
      return const ConnectionRequestResult(
        success: false,
        errorMessage: 'You cannot send a connection request to yourself.',
      );
    }
    if (state <= 0) {
      return const ConnectionRequestResult(
        success: false,
        remainingQuota: 0,
        quotaExceeded: true,
        errorMessage: 'Daily connection limit reached.',
      );
    }
    final result = await _dataSource.sendConnectionRequestWithResult(
      cleanTargetId,
      note: note,
    );
    if (!mounted) return result;
    if (result.remainingQuota != null) {
      state = result.remainingQuota!;
    } else if (result.success) {
      state = ModuleDRemoteDataSource.dailyConnectionsRemaining;
    }
    if (result.success) {
      final currentRequested = _ref.read(requestedConnectionIdsProvider);
      if (!currentRequested.contains(cleanTargetId)) {
        _ref.read(requestedConnectionIdsProvider.notifier).state = {
          ...currentRequested,
          cleanTargetId,
        };
      }
    }
    return result;
  }

  Future<bool> requestConnection(String targetUserId, {String? note}) async {
    final result = await requestConnectionWithResult(
      targetUserId,
      note: note,
    );
    return result.success;
  }

  void resetQuotaForTesting() {
    state = 5;
  }
}

final connectionQuotaProvider =
    StateNotifierProvider<ConnectionQuotaNotifier, int>((ref) {
      final ds = ref.watch(moduleDDataSourceProvider);
      return ConnectionQuotaNotifier(ds, ref);
    });

// -----------------------------------------------------------------------------
// 7. Public Profile Controller (Family Provider - D09, D10)
// -----------------------------------------------------------------------------
final publicProfileProvider = FutureProvider.family<PublicProfileModel, String>(
  (ref, profileId) async {
    final ds = ref.watch(moduleDDataSourceProvider);
    return ds.getPublicProfile(profileId);
  },
);

// -----------------------------------------------------------------------------
// 8. Rule-based Recommendations Controller (D12 - SOW §13)
// -----------------------------------------------------------------------------
final recommendationsProvider = FutureProvider<List<ProfileCardModel>>((
  ref,
) async {
  final ds = ref.watch(moduleDDataSourceProvider);
  final dashState = ref.watch(homeDashboardProvider);
  return ds.getRecommendations(
    role: dashState.role.isNotEmpty ? dashState.role : 'CREATOR',
  );
});
